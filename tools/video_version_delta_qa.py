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
import threading


def _execute(argv: list[str], *, limit=140_000_000) -> bytes:
    if type(limit) is not int or limit<1:
        raise ValueError("invalid decoder bound")
    data=bytearray();failure=[]
    try:
        with subprocess.Popen(argv,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as process:
            def stop():
                try:process.kill()
                except ProcessLookupError:pass
            def drain():
                try:
                    while True:
                        remaining=limit-len(data)
                        chunk=process.stdout.read(min(65536,remaining+1))
                        if not chunk:return
                        if len(chunk)>remaining:
                            failure.append("limit");stop();return
                        data.extend(chunk)
                except OSError:
                    failure.append("read");stop()
            # Read concurrently with the fixed deadline; never collect
            # arbitrary stderr or wait for an oversized raw decode to finish.
            reader=threading.Thread(target=drain,daemon=True)
            reader.start()
            try:process.wait(timeout=180)
            except subprocess.TimeoutExpired:
                stop();process.wait();reader.join()
                raise
            reader.join()
            if "limit" in failure:
                raise ValueError("decoded output over bounded limit")
            if failure or process.returncode!=0:
                raise RuntimeError("decoder failed: incomplete or unsuccessful output")
    except (OSError,subprocess.SubprocessError) as exc:
        raise RuntimeError(f"decoder failed: {type(exc).__name__}") from None
    return bytes(data)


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
        "-map", "0:v:0", "-vf",f"fps=1,scale={width}:{height}:flags=area", "-an", "-sn", "-dn",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
    stride = width * height * 3
    if not raw:
        raw = _execute(["ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
            "-map", "0:v:0", "-vf", f"scale={width}:{height}:flags=area", "-frames:v", "1",
            "-an", "-sn", "-dn", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], limit=stride)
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
    diffs = [frame_mae(x,y) for x,y in zip(a,b)]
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
            "max_pixel_mae":round(max(diffs), 5) if diffs else None}


def decoded_audio_hash(path:Path) -> dict:
    # Preserve every original audio stream, not only the primary soundtrack.
    probe=json.loads(_execute(["ffprobe","-v","error","-select_streams","a",
        "-show_entries","stream=index,channels","-of","json",str(path)],limit=1_000_000))
    streams=probe.get('streams') if isinstance(probe,dict) else None
    if not isinstance(streams,list) or len(streams)>8:
        raise ValueError("invalid audio stream metadata")
    if not streams:
        return {"pcm_sha256":None,"pcm_sample_count":0}
    tracks=[];remaining=100_000_000
    for index,stream in enumerate(streams):
        channels=stream.get("channels") if isinstance(stream,dict) else None
        if type(channels) is not int or not 1<=channels<=8 or remaining<=0:
            raise ValueError("invalid audio channels or bound")
        pcm=_execute(["ffmpeg","-nostdin","-v","error","-i",str(path),
                      "-map",f"0:a:{index}","-ar","16000",
                      "-f","s16le","pipe:1"],limit=remaining)
        if not pcm or len(pcm) % (2*channels):
            raise ValueError("invalid decoded PCM samples")
        remaining-=len(pcm)
        sample_count=len(pcm)//2;peak=sum_sq=0
        samples=(memoryview(pcm).cast('h') if sys.byteorder=='little' else
                 (int.from_bytes(pcm[i:i+2],byteorder='little',signed=True)
                 for i in range(0,len(pcm),2)))
        for sample in samples:
            peak=max(peak,abs(sample));sum_sq+=sample*sample
        tracks.append({"pcm_sha256":hashlib.sha256(pcm).hexdigest(),"pcm_sample_count":sample_count,"pcm_channels":channels,
                       "pcm_peak_abs":peak,"pcm_rms":(sum_sq/sample_count)**0.5})
    return tracks[0] if len(tracks)==1 else {"pcm_tracks":tracks}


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


def validate_report_destination(out:Path, before:Path, after:Path) -> None:
    # Never let the JSON report overwrite either original, including aliases.
    for source in (before, after):
        if out.resolve() == source.resolve() or (out.exists() and source.exists() and out.samefile(source)):
            raise ValueError("report destination aliases a video input; choose a separate file")


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--before',required=True,type=Path)
    p.add_argument('--after',required=True,type=Path)
    p.add_argument('--out',type=Path)
    p.add_argument('--threshold',type=float,default=0.1)
    p.add_argument('--skip-audio',action='store_true')
    a=p.parse_args(argv)
    if a.out:
        validate_report_destination(a.out,a.before,a.after)
    result=run(a.before,a.after,threshold=a.threshold,audio=not a.skip_audio)
    rendered=json.dumps(result,indent=2,sort_keys=True)+'\n'
    if a.out:
        validate_report_destination(a.out,a.before,a.after)
        a.out.write_text(rendered,encoding='utf-8')
    else:
        print(rendered,end='')
    return 0

if __name__=='__main__':
    sys.exit(main())