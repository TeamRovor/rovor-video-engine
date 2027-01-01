#!/usr/bin/env python3
"""Reproducible, read-only video-version delta QA for local review clips.

Requires ffmpeg and ffprobe. Processes explicitly supplied local files, never
modifies originals, never uploads media, and never claims artistic approval.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys


def _execute(argv: list[str], *, limit=140_000_000) -> bytes:
    try:
        p = subprocess.run(argv, check=True, capture_output=True, timeout=180)
    except (OSError, subprocess.SubprocessError) as exc:
        raise RuntimeError(f"decoder failed: {type(exc).__name__}") from None
    if len(p.stdout) > limit:
        raise ValueError("decoded output over bounded limit")
    return p.stdout


def inspect(path: Path) -> dict:
    if not path.is_file() or path.is_symlink():
        raise ValueError("video source missing or redirected")
    data = json.loads(_execute(["ffprobe", "-v", "error", "-show_streams",
                                "-show_format", "-of", "json", str(path)], limit=1_000_000))
    vs = next((s for s in data['streams'] if s['codec_type'] == 'video'), None)
    if not vs:
        raise ValueError("no video stream")
    digest=hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda:source.read(1024*1024),b''):
            digest.update(chunk)
    return {"filename":path.name, "sha256": digest.hexdigest(),
            "width":vs['width'], "height":vs['height'], "nominal_fps":vs['r_frame_rate'],
            "average_fps":vs['avg_frame_rate'],"frames":(int(vs['nb_frames']) if str(vs.get('nb_frames','')).isdigit() else None),
            "duration_seconds":float(vs['duration'] if vs.get('duration') not in (None,'','N/A') else data['format']['duration'])}


def decode_frames(path: Path, *, width=256, height=144) -> list[bytes]:
    if not (16 <= width <= 640 and 16 <= height <= 360):
        raise ValueError("review dimensions outside safe limit")
    # Sampling is deterministic at full-second presentation timestamps.
    raw = _execute(["ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
        "-vf",f"fps=1,scale={width}:{height}:flags=area", "-an", "-sn", "-dn",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
    stride = width * height * 3
    if not raw or len(raw) % stride:
        raise ValueError("invalid raw decoded frames")
    return [raw[i:i+stride] for i in range(0,len(raw),stride)]


def frame_mae(a: bytes, b: bytes) -> float:
    if len(a) != len(b) or not a:
        raise ValueError("mismatched decoded frame lengths")
    return sum(abs(x-y) for x,y in zip(a,b)) / len(a)


def compare(a: list[bytes], b: list[bytes], *, threshold=0.1) -> dict:
    if len(a) != len(b):
        raise ValueError("sample counts differ; review timeline before treating as unchanged")
    if not 0 < threshold < 255:
        raise ValueError("threshold must be positive and below 255")
    diffs = [round(frame_mae(x,y), 5) for x,y in zip(a,b)]
    changed = [i for i,d in enumerate(diffs) if d >= threshold]
    groups=[]
    for i in changed:
        if groups and i==groups[-1][-1]+1:
            groups[-1].append(i)
        else:
            groups.append([i])
    return {"samples_at_1fps":len(a), "threshold_mae_8bit":threshold,
            "near_identical_samples":len(a)-len(changed),
            "fraction_near_identical":round((len(a)-len(changed))/len(a),4),
            "changed_seconds":changed,
            "changed_intervals_inclusive":[[g[0],g[-1]] for g in groups],
            "max_pixel_mae":max(diffs) if diffs else None}


def decoded_audio_hash(path:Path) -> dict:
    # Absence is a valid media condition, unlike a failed/corrupt decode.
    probe=json.loads(_execute(["ffprobe","-v","error","-select_streams","a:0",
        "-show_entries","stream=index,channels","-of","json",str(path)],limit=1_000_000))
    streams=probe.get('streams') if isinstance(probe,dict) else None
    if not isinstance(streams,list):
        raise ValueError("invalid audio stream metadata")
    if not streams:
        return {"pcm_sha256":None,"pcm_sample_count":0}
    channels=streams[0].get("channels") if len(streams)==1 and isinstance(streams[0],dict) else None
    if type(channels) is not int or not 1<=channels<=8:
        raise ValueError("invalid audio channels")
    pcm=_execute(["ffmpeg","-nostdin","-v","error","-i",str(path),
                  "-map","0:a:0","-ar","16000",
                  "-f","s16le","pipe:1"],limit=100_000_000)
    if not pcm or len(pcm) % (2*channels):
        raise ValueError("invalid decoded PCM samples")
    sample_count = len(pcm) // 2
    peak = sum_sq = 0
    samples = (memoryview(pcm).cast('h') if sys.byteorder == 'little' else
               (int.from_bytes(pcm[i:i+2], byteorder='little', signed=True)
                for i in range(0, len(pcm), 2)))
    for sample in samples:
        peak = max(peak, abs(sample))
        sum_sq += sample * sample
    return {"pcm_sha256":hashlib.sha256(pcm).hexdigest(),"pcm_sample_count":sample_count,"pcm_channels":channels,
            "pcm_peak_abs":peak,"pcm_rms":(sum_sq / sample_count) ** 0.5}


def run(before:Path, after:Path, *, threshold=0.1, audio=True) -> dict:
    first,second=inspect(before),inspect(after)
    if first['width']!=second['width'] or first['height']!=second['height']:
        raise ValueError("different video dimensions; compare matched orientations")
    d1=first['duration_seconds']
    d2=second['duration_seconds']
    if not(0<d1<float('inf') and 0<d2<float('inf') and abs(d1-d2)<=0.05):
        raise ValueError('different durations; compare matched timelines')
    delta=compare(decode_frames(before), decode_frames(after), threshold=threshold)
    out={"status":"technical_comparison_only_not_artistic_approval",
         "before":first,"after":second,"frame_delta":delta}
    if audio:
        x,y=decoded_audio_hash(before),decoded_audio_hash(after)
        out['audio']={"first":x,"second":y,
                      "exact_decoded_pcm_match":x==y}
    return out


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--before',required=True,type=Path)
    p.add_argument('--after',required=True,type=Path)
    p.add_argument('--out',type=Path)
    p.add_argument('--threshold',type=float,default=0.1)
    p.add_argument('--skip-audio',action='store_true')
    a=p.parse_args(argv)
    result=run(a.before,a.after,threshold=a.threshold,audio=not a.skip_audio)
    rendered=json.dumps(result,indent=2,sort_keys=True)+'\n'
    if a.out:
        a.out.write_text(rendered,encoding='utf-8')
    else:
        print(rendered,end='')
    return 0

if __name__=='__main__':
    sys.exit(main())