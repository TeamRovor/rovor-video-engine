// Deterministic recognition only. The caller must first verify the private
// GitHub repository's immutable commit/tree, recent changed path membership,
// public-safe path authority and ordinary blob mode. This module does not fetch,
// execute source, admit assignments, or read/write persistent state.
const SHA=/^[a-f0-9]{40}$/;
const SOURCE_TYPE='deterministic_source_delta_v1';
const MAX_FILES=12, MAX_FILE_BYTES=65536, MAX_BATCH_BYTES=196608;
const encoder=new TextEncoder();
const count=(text,needle)=>text.split(needle).length-1;
const hash=async(algorithm,bytes)=>Array.from(new Uint8Array(await crypto.subtle.digest(algorithm,bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const sha256=async(text)=>hash('SHA-256',encoder.encode(text));
async function gitBlobSha(bytes){
 const header=encoder.encode(`blob ${bytes.length}\0`),input=new Uint8Array(header.length+bytes.length);
 input.set(header);input.set(bytes,header.length);
 return hash('SHA-1',input);
}

// Three explicitly reviewed creative adapters. Matching the entire known
// preflight-to-first-write contract prevents an isolated exists() expression
// in unrelated code from becoming a task. Unknown or newly guarded forms are
// intentionally not findings; a new shape requires another reviewed rule.
const audioBefore=' if any((out/n).exists() for n in names):raise SystemExit("Refusing to overwrite existing audio output")';
const studioBefore=' if out.exists() and any(out.iterdir()):raise SystemExit("Refusing to overwrite a nonempty campaign directory")';
const scoutBefore="if (out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'scout-poster.png').exists():raise SystemExit('Use a fresh output directory')";
const RULES=Object.freeze([
 Object.freeze({
  id:'marketing-audio-dangling-output-link-v1',path:'tools/rovor_marketing_audio.py',before:audioBefore,
  legacy_rule_id:'standing-product-marketing-audio-output-link-v1',tripleQuotes:2,
  entry:'from pathlib import Path',terminal:'if __name__=="__main__":main()',
  context:`def main():
 p=argparse.ArgumentParser(description="ROVOR original sample-free music and effects")
 p.add_argument("--output",type=Path,required=True);p.add_argument("--seed",type=int,default=42)
 p.add_argument("--style",choices=STYLES,default="studio");p.add_argument("--seconds",type=float,default=10)
 p.add_argument("--mp3",action="store_true")
 a=p.parse_args()
 if not 0<=a.seed<2**32 or not math.isfinite(a.seconds) or not 3<=a.seconds<=60:raise SystemExit("Use a 32-bit unsigned seed and 3–60-second clip")
 out=a.output;out.mkdir(parents=True,exist_ok=True)
 names=["ROVOR-Original-Backdrop.wav","ROVOR-Scout-SFX.wav","ROVOR-Scout-Original-Mix.wav","audio-manifest.json"]+["ROVOR-SFX-"+k+".wav" for k in ("whoosh","sparkle","impact","click","rise")]
 if a.mp3:names.append("ROVOR-Original-Backdrop.mp3")
${audioBefore}
 if a.mp3 and not shutil.which("ffmpeg"):raise SystemExit("MP3 export requires FFmpeg")
 rng=np.random.default_rng(a.seed)
 music=wave_write(out/names[0],build_bed(a.style,a.seconds,rng),.70)`,
  objective:'Reject every preexisting or dangling-symlink audio output before generation. Add (out/n).is_symlink() to the existing any(...) guard for all names. Preserve the refusal message and all ordinary empty-directory behavior; no new imports.',
  acceptance:'For each preexisting file or dangling symlink among named outputs (including optional MP3), abort before writing, leave target absent and link unchanged; a fresh ordinary directory still passes preflight.'
 }),
 Object.freeze({
  id:'marketing-studio-output-directory-link-v1',path:'tools/rovor_marketing_studio.py',before:studioBefore,tripleQuotes:4,
  entry:'from pathlib import Path',terminal:'if __name__=="__main__":main()',
  context:`def main():
 p=argparse.ArgumentParser(description="ROVOR offline marketing studio")
 p.add_argument("--brief",type=Path,default=ROOT/"rovor-marketing-brief.json")
 p.add_argument("--output",type=Path)
 p.add_argument("--motion",action="store_true")
 p.add_argument("--editable-only",action="store_true")
 p.add_argument("--audio-seed",type=int,default=42)
 p.add_argument("--audio-style",choices=["studio","ambient","cinematic","upbeat"],default="studio")
 p.add_argument("--doctor",action="store_true")
 args=p.parse_args()
 if args.doctor:
  print(json.dumps(doctor(),indent=2));return
 if args.output is None:raise SystemExit("Provide a fresh --output directory")
 if args.editable_only and args.motion:raise SystemExit("Motion requires the full renderer")
 required=([] if args.editable_only else ["inkscape"])+(["ffmpeg","ffprobe"] if args.motion else [])
 if any(not shutil.which(c) for c in required):raise SystemExit("Required creative tool missing: "+", ".join(c for c in required if not shutil.which(c)))
 b=load_brief(args.brief);out=args.output.resolve()
${studioBefore}
 out.mkdir(parents=True,exist_ok=True)
 for fmt,size in FORMATS.items():
  if args.editable_only:
   (out/f"ROVOR-{fmt}.svg").write_text(svg_for(b,fmt));continue`,
  objective:'Reject a symlink supplied as the marketing-studio output directory before creating or writing files. Extend the exact existing guard to args.output.is_symlink() or (out.exists() and any(out.iterdir())). Preserve the refusal message, brief validation and ordinary output behavior. No new imports.',
  acceptance:'An output symlink to an empty or missing directory is refused before mkdir or writes; the target stays unchanged or absent. Existing nonempty-folder refusal, --doctor and ordinary empty-directory export remain valid.'
 }),
 Object.freeze({
  id:'scout-2d-dangling-output-link-v1',path:'tools/build_rovor_2d_scout.py',before:scoutBefore,tripleQuotes:2,
  entry:'out=Path(sys.argv[sys.argv.index("--")+1])',
  context:`scene['ROVOR proof']='Original hand-drawn vector character; 11 editable Grease Pencil parts, independent motion controls; no external assets or audio.'
out.mkdir(parents=True,exist_ok=True)
${scoutBefore}
scene.frame_set(1);scene.render.filepath='//frames/scout_'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'ROVOR-Studio-Scout-2D.blend'))
scene.frame_set(32);scene.render.filepath=str(out/'scout-poster.png');bpy.ops.render.render(write_still=True)`,
  objective:'Reject both existing and dangling-symlink Scout outputs before saving or rendering. Extend the exact two-path guard with is_symlink() checks for both the .blend and poster .png. Keep the refusal message, relative frame path, native editable scene and render settings unchanged; no new imports.',
  acceptance:'Either preexisting output or dangling symlink aborts before save/render, leaves link and target unchanged; ordinary fresh output still preserves editable .blend and poster render paths.'
 })
]);
// Independently reproduced root-directory defects are distinct from the
// historical child-output guards. Require the exact already-repaired child
// guard and full surrounding contract. An arbitrary symlink check elsewhere
// must not turn a source shape into an assignment.
const AUDIO_CHILD_FIXED=' if any((out/n).exists() or (out/n).is_symlink() for n in names):raise SystemExit("Refusing to overwrite existing audio output")';
const SCOUT_CHILD_FIXED="if (out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'scout-poster.png').exists() or (out/'ROVOR-Studio-Scout-2D.blend').is_symlink() or (out/'scout-poster.png').is_symlink():raise SystemExit('Use a fresh output directory')";
const ROOT_RULES=Object.freeze([
 Object.freeze({
  ...RULES[0],id:'marketing-audio-output-directory-link-v1',legacy_rule_id:undefined,
  before:' out=a.output;out.mkdir(parents=True,exist_ok=True)',reviewedBlob:'a7ea4fbf5ac23c7671d89da2d75d179665a57622',
  siblingGuard:AUDIO_CHILD_FIXED,context:RULES[0].context.replace(audioBefore,AUDIO_CHILD_FIXED),
  requiredAfter:' out=a.output\n if out.is_symlink():raise SystemExit("Refusing to overwrite existing audio output")\n out.mkdir(parents=True,exist_ok=True)',
  objective:'Reject a symlink supplied as the marketing-audio output directory before mkdir. Split the existing assignment and mkdir, add if out.is_symlink():raise SystemExit("Refusing to overwrite existing audio output") between them. Preserve the existing child-output guard and ordinary directory behavior; no imports.',
  acceptance:'A supplied directory symlink to an existing empty or missing target aborts before mkdir; ordinary directories retain the existing child-output guard and normal behavior.'
 }),
 Object.freeze({
  ...RULES[2],id:'scout-2d-output-directory-link-v1',
  before:'out.mkdir(parents=True,exist_ok=True)',reviewedBlob:'4867936c32b0078600ddbb046810035871e3608c',
  siblingGuard:SCOUT_CHILD_FIXED,context:RULES[2].context.replace(scoutBefore,SCOUT_CHILD_FIXED),
  requiredAfter:"if out.is_symlink():raise SystemExit('Use a fresh output directory')\nout.mkdir(parents=True,exist_ok=True)",
  objective:"Reject a symlink supplied as the Scout 2D output directory before mkdir. Add if out.is_symlink():raise SystemExit('Use a fresh output directory') immediately before the existing out.mkdir call. Preserve the existing child-output guard, render settings and ordinary directory behavior; no imports.",
  acceptance:'A supplied directory symlink to an existing empty or missing target aborts before mkdir; ordinary directories retain the existing child-output guard and normal behavior.'
 })
]);
// These exact reviewed public JavaScript blobs exhibit independently
// reproduced native media defects. Their authorized replacements are fixed
// complete statements; no general JavaScript whitespace or grammar rewrite.
const SRT_BEFORE="  else if(vtt&&lines.some(line=>line.includes('-->')))problems.push(label+'payload contains timing delimiter.');";
const SRT_NEW=String.raw`  else if(!vtt&&lines.some((line,i)=>i>0&&/^\d{1,9}$/.test(lines[i-1])&&/^\d{2,4}:[0-5]\d:[0-5]\d,\d{3}[ \t]+-->[ \t]+\d{2,4}:[0-5]\d:[0-5]\d,\d{3}[ \t]*$/.test(line)))problems.push(label+'missing blank separator between SRT cues.');`;
const VOICE_STATE="  ready=result.ready===true;const j=result.job;busy=j?.state==='queued'||j?.state==='running';";
const VOICE_BRANCH="  if(j?.state==='complete'&&/^[a-f0-9]{32}$/.test(j.id)&&/^[a-f0-9]{64}$/.test(j.sha256)){";
const VOICE_VERIFIED="  const verified=j?.state==='complete'&&typeof j.id==='string'&&typeof j.sha256==='string'&&/^[a-f0-9]{32}$/.test(j.id)&&/^[a-f0-9]{64}$/.test(j.sha256);";
const VOICE_RESET="  if(!verified){if(player.getAttribute('src')){player.pause();player.removeAttribute('src');player.load();}player.hidden=true;download.hidden=true;download.href='#';download.download='';}";
const MEDIA_RULES=Object.freeze([
 Object.freeze({id:'srt-missing-blank-cue-separator-v1',path:'dashboard/command-center/native-v8-9/studio-video.mjs',reviewedBlob:'e8d48ff70073fda6dda91401b8824f99bf9356b8',language:'js',
  before:SRT_BEFORE,entry:'export function inspectCaptionTiming(text,format,durationMs=null){',
  context:"  if(!lines.some(line=>line.trim()))problems.push(label+'caption text is empty.');\n"+SRT_BEFORE+"\n  if(start<priorStart)problems.push(label+'starts out of sequence.');",
  requiredAfter:SRT_BEFORE+'\n'+SRT_NEW,
  alternates:[SRT_BEFORE+'\n'+SRT_NEW.replace('else if(','else if (').replace(')))problems.push','))) problems.push')],
  objective:'Keep VTT line; append '+SRT_NEW.trim()+' Preserve ordinary arrows and existing timing logic.',
  acceptance:'Malformed consecutive numeric SRT cues without a blank separator fail, even if later cue exceeds clip duration; legitimate payload arrows, valid SRT and VTT behavior unchanged.'
 }),
 Object.freeze({id:'voice-status-stale-saved-player-v1',path:'dashboard/command-center/native-v8-9/studio-audio.mjs',reviewedBlob:'026d128b9af84b27265a09195076b4116d26b87b',language:'js',
  before:VOICE_STATE+'\n'+VOICE_BRANCH,entry:'export function mountVoiceStudio({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){',
  context:' function show(result){\n'+VOICE_STATE+'\n'+VOICE_BRANCH+"\n   const p='/api/hud/tools/voice-preview/'+j.id+'/'+j.sha256,d='/api/hud/tools/voice-file/'+j.id+'/'+j.sha256;",
  requiredAfter:[VOICE_STATE,VOICE_VERIFIED,VOICE_RESET,'  if(verified){'].join('\n'),
  alternates:[[VOICE_STATE,VOICE_VERIFIED,"  if(!verified){\n   if(player.getAttribute('src')){player.pause();player.removeAttribute('src');player.load();}\n   player.hidden=true;download.hidden=true;download.href='#';download.download='';\n  }",'  if(verified){'].join('\n')],
  objective:"Keep ready/busy line. Define const verified from old predicate plus typeof j.id/j.sha256 string checks. Insert if(!verified){if(player.getAttribute('src')){player.pause();player.removeAttribute('src');player.load();}player.hidden=true;download.hidden=true;download.href='#';download.download='';} then if(verified){. Preserve polling/POST and IDs.",
  acceptance:'After a verified saved narration, later failed, queued, running, absent or invalid-complete GET clears previous media and download and stops playback; verified complete GET still shows its exact saved file.'
 })
]);
// Exact reviewed native source defects. The whole reviewed blob and bounded replacement are required.
const PRODUCT_RULES=Object.freeze([
 Object.freeze({"id":"lead-tracker-bare-intent-v1","path":"dashboard/command-center/native-v8-9/native-app-preview.mjs","reviewedBlob":"57a107cc79e503c818a676781fffeb7b26e6471b","language":"pinned","before":"  if(kind==='tasks'||kind==='inventory')forms.push(noun+' tracker');","entry":"function everydayAppKind(subject){","context":"  else forms.push(app+' that (?:tracks|manages|organi[sz]es|keeps track of) '+object);\n  if(kind==='tasks'||kind==='inventory')forms.push(noun+' tracker');\n  if(new RegExp('^(?:'+forms.join('|')+')$').test(subject))return kind;","requiredAfter":"  if(kind==='tasks'||kind==='inventory'||kind==='leads')forms.push(noun+' tracker');","alternates":["  if (kind==='tasks' || kind==='inventory' || kind==='leads') forms.push(noun+' tracker');"],"objective":"Add ||kind==='leads' to the existing bare tracker form. Keep the anchored grammar and existing app types unchanged.","acceptance":"Bare lead, prospect and sales pipeline tracker requests resolve to the private fixed lead descriptor; unrelated or unsafe requests remain rejected."}),
 Object.freeze({"id":"campaign-incomplete-narration-pcm-v1","path":"tools/rovor_campaign_assemble.py","reviewedBlob":"1786bd8176048b00d21da6911dec9ac651ddca83","language":"pinned","before":"  if not RATE*.5<=count<=RATE*15:raise ValueError('invalid narration duration')","entry":"def main():","context":"   data=w.readframes(w.getnframes());count=w.getnframes()\n  if not RATE*.5<=count<=RATE*15:raise ValueError('invalid narration duration')\n  frames=math.ceil(count/FRAME_SAMPLES)+6;valid.append((s,v,data,frames))","requiredAfter":"  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:raise ValueError('invalid narration duration or incomplete PCM data')","alternates":["  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2: raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n   raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n    raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n     raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n      raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n       raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n        raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n         raise ValueError('invalid narration duration or incomplete PCM data')","  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:\n          raise ValueError('invalid narration duration or incomplete PCM data')"],"objective":"Extend the existing narration guard to reject len(data)!=count*2 and update its error to 'invalid narration duration or incomplete PCM data'. Preserve format/duration checks, staging and ordinary valid inputs.","acceptance":"Truncated PCM bytes (even, odd or missing) are rejected before staging/render; complete PCM16 narration within existing duration passes."}),
 Object.freeze({"id":"marketing-media-output-stream-proof-v1","path":"tools/rovor_marketing_media.py","reviewedBlob":"13f2e1289733b58364fbf5320ad67881d6eeb57d","language":"pinned","before":" if t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:raise ValueError(\"output media mismatch\")","entry":"def main():","context":" result=ffprobe(target);t=next(q for q in result[\"streams\"] if q[\"codec_type\"]==\"video\")\n if t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:raise ValueError(\"output media mismatch\")\n poster=out/\"ROVOR-motion-ad-poster.png\"","requiredAfter":" if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:raise ValueError(\"output media mismatch\")","alternates":[" if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08: raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n  raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n   raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n    raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n     raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n      raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n       raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n        raise ValueError(\"output media mismatch\")"," if sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or t[\"width\"]!=1080 or t[\"height\"]!=1920 or abs(float(result[\"format\"][\"duration\"])-duration)>.08:\n         raise ValueError(\"output media mismatch\")"],"objective":"Prepend sorted(q[\"codec_type\"] for q in result[\"streams\"])!=[\"audio\"]*len(aud)+[\"video\"] or to the existing output mismatch guard; preserve all dimensions/duration checks, refusal and publication behavior.","acceptance":"Exactly one video and input audio presence required before poster/manifest; missing, duplicated or extra streams are refused."})
]);
// A distinct known current defect after the SRT repair; its whole new blob is pinned.
const NOTE_RULE=Object.freeze({"id":"webvtt-note-unescaped-timing-delimiter-v1","path":"dashboard/command-center/native-v8-9/studio-video.mjs","reviewedBlob":"5ddaf12587673140505fd569c700291f117cc3fc","language":"js","before":"  if(vtt&&/^NOTE(?:[ \\t]|\\n|$)/.test(block))continue;","entry":"export function inspectCaptionTiming(text,format,durationMs=null){","context":"  if(!block.trim())continue;\n  if(vtt&&/^NOTE(?:[ \\t]|\\n|$)/.test(block))continue;\n  if(vtt&&/^(?:STYLE|REGION)(?:\\n|$)/.test(block)){if(count>0||block.includes('-->'))problems.push('Invalid WebVTT metadata block.');continue;}","requiredAfter":"  if(vtt&&/^NOTE(?:[ \\t]|\\n|$)/.test(block)){if(block.includes('-->'))problems.push('Invalid WebVTT NOTE block.');continue;}","alternates":["  if(vtt&&/^NOTE(?:[ \\t]|\\n|$)/.test(block)){\n   if(block.includes('-->'))problems.push('Invalid WebVTT NOTE block.');\n   continue;\n  }","  if (vtt && /^NOTE(?:[ \\t]|\\n|$)/.test(block)){\n   if (block.includes('-->')) problems.push('Invalid WebVTT NOTE block.');\n   continue;\n  }"],"objective":"Replace the existing NOTE skip with a block: if(block.includes('-->'))problems.push('Invalid WebVTT NOTE block.'); then continue. Preserve NOTE recognition, escaped arrows, SRT, STYLE/REGION and timing checks.","acceptance":"Reject raw --> inside a WebVTT NOTE block, including a hidden cue lacking a blank separator; preserve ordinary NOTE, escaped arrows, valid timed cues and SRT."});
const GUARDED_RULES=Object.freeze([...MEDIA_RULES,...PRODUCT_RULES,NOTE_RULE]);
const allRules=Object.freeze([...RULES,...ROOT_RULES,...GUARDED_RULES]);
const byPath=new Map();
for(const rule of allRules){const rows=byPath.get(rule.path)||[];rows.push(rule);byPath.set(rule.path,rows);}
// Only these exact new registered objectives permit equivalent formatting
// of the one reviewed guard statement. Enumerate a bounded set of ASCII
// spaces after its colon or a strictly deeper one-statement suite. All
// other text (assignment, condition, message, mkdir, order, indentation)
// must match the pinned canonical replacement byte for byte.
function rootGuardReplacementMatches(rule,projected){
 if(projected===rule.requiredAfter)return true;
 const guard=rule.requiredAfter.split('\n').find(line=>line.trimStart().startsWith('if out.is_symlink():raise SystemExit('));
 if(!guard)return false;
 const indent=guard.length-guard.trimStart().length;
 for(let n=1;n<=8;n++){
  if(projected===rule.requiredAfter.replace(':raise SystemExit',':'+ ' '.repeat(n)+'raise SystemExit')||
     projected===rule.requiredAfter.replace(':raise SystemExit',':\n'+' '.repeat(indent+n)+'raise SystemExit'))return true;
 }
 return false;
}
export function rootDirectorySourceGuardInvalid(change,packet){
 const rule=ROOT_RULES.find(r=>r.path===change?.path&&typeof packet?.objective==='string'&&packet.objective.endsWith(': '+r.objective));
 if(!rule)return false;
 return packet.blob_sha!==rule.reviewedBlob||packet.source_excerpt!==rule.before||typeof change.before!=='string'||!change.before||
  typeof change.after!=='string'||packet.source_excerpt.split(change.before).length!==2||
  !rootGuardReplacementMatches(rule,packet.source_excerpt.replace(change.before,()=>change.after));
}
export function rootDirectorySourceGuardHint(change,packet){
 return rootDirectorySourceGuardInvalid(change,packet)?ROOT_RULES.find(r=>r.path===change.path&&packet.objective.endsWith(': '+r.objective)).objective+' Use the exact guard as one line or a single properly indented raise block; do not add or reorder statements.':null;
}
// Only the exact pinned native objectives have these extra guards. Compare
// whole projected excerpts against the canonical or explicitly reviewed
// formatting forms; do not strip or normalize arbitrary tokens.
export function nativeMediaSourceGuardInvalid(change,packet){
 const rule=GUARDED_RULES.find(r=>r.path===change?.path&&typeof packet?.objective==='string'&&packet.objective.endsWith(': '+r.objective));
 if(!rule)return false;
 if(packet.blob_sha!==rule.reviewedBlob||packet.source_excerpt!==rule.before||typeof change.before!=='string'||!change.before||
    typeof change.after!=='string'||packet.source_excerpt.split(change.before).length!==2)return true;
 const projected=packet.source_excerpt.replace(change.before,()=>change.after);
 return ![rule.requiredAfter,...rule.alternates].includes(projected);
}
export function nativeMediaSourceGuardHint(change,packet){
 return nativeMediaSourceGuardInvalid(change,packet)?'Use this exact replacement, preserving all surrounding code: '+GUARDED_RULES.find(r=>r.path===change.path&&packet.objective.endsWith(': '+r.objective)).requiredAfter:null;
}
const standingId=rule=>rule.legacy_rule_id||'reviewed-product-finding-v1:'+JSON.stringify([rule.path,rule.before]);
// Fixed descriptors support existing durable session membership/history only.
// They are not new-intake evidence; new candidates must come from the exact
// verified delta audit below (and the existing source admission gate).
const standingRules=Object.freeze(allRules.map(rule=>Object.freeze({
 id:standingId(rule),check:rule.id,path:rule.path,find:rule.before.split('\n')[0],...(rule.before.includes('\n')?{endFind:rule.before.split('\n').at(-1)}:{}),expectedBefore:rule.before,
 objective:rule.objective,acceptance_check:rule.acceptance
})));
export function sourceDeltaStandingRules(){return standingRules;}
export const SOURCE_DELTA_AUDIT_PATHS=Object.freeze([...byPath.keys()]);

function matches(rule,text){
 // Do not recognize a dormant or duplicated snippet, multiline-string
 // insertion, ambiguous alternate guard, or unfamiliar entry control flow.
 if(rule.language==='js'||rule.language==='pinned'){
  if(text.includes('\r')||text.includes('\0')||count(text,rule.entry)!==1||count(text,rule.context)!==1||count(text,rule.before)!==1)return false;
  const at=text.indexOf(rule.before),end=at+rule.before.length;
  return (at===0||text[at-1]==='\n')&&(end===text.length||text[end]==='\n');
 }
 if(text.includes('\r')||text.includes('\0')||count(text,'"""')!==rule.tripleQuotes||text.includes("'''"))return false;
 const guardFree=rule.siblingGuard?text.replace(rule.siblingGuard,''):text;
 if(rule.siblingGuard&&count(text,rule.siblingGuard)!==1)return false;
 if(/\b(?:is_symlink|lexists|lstat|readlink)\b|\bO_NOFOLLOW\b/.test(guardFree))return false;
 if(count(text,rule.entry)!==1||count(text,rule.context)!==1||count(text,rule.before)!==1||
    (rule.terminal&&(count(text,rule.terminal)!==1||text.indexOf(rule.terminal)<text.indexOf(rule.context))))return false;
 const lines=text.split('\n');
 if(lines.filter(line=>line===rule.before).length!==1)return false;
 const start=text.indexOf(rule.context);
 if(start!==0&&text[start-1]!=='\n')return false;
 const end=start+rule.context.length;
 return end===text.length||text[end]==='\n';
}

// files are already authorized changed-path records, not caller-provided
// HUD parameters or GitHub issue contents. Optional tree/compare metadata is
// checked when supplied as an additional defense. A candidate is evidence,
// not admission authority: existing protected range/pin/STOP gates re-read it.
export async function auditChangedCreativeSources(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return [];
 const {commit,files}=input;
 if(typeof commit!=='string'||!SHA.test(commit)||!Array.isArray(files)||files.length>MAX_FILES)return [];
 const seen=new Set(),duplicates=new Set();let bytesTotal=0;const candidates=[];
 for(const file of files){
  const path=file?.path,rules=byPath.get(path);
  if(!rules)continue;
  if(seen.has(path))duplicates.add(path);
  seen.add(path);
  if(typeof file.content!=='string'||!file.content.length||file.content.length>MAX_FILE_BYTES||
    typeof file.blob_sha!=='string'||!SHA.test(file.blob_sha)||
    (Object.hasOwn(file,'mode')&&file.mode!=='100644')||
    (Object.hasOwn(file,'previous_blob_sha')&&(typeof file.previous_blob_sha!=='string'||!SHA.test(file.previous_blob_sha)||file.previous_blob_sha===file.blob_sha)))continue;
  const bytes=encoder.encode(file.content);bytesTotal+=bytes.length;
  if(bytesTotal>MAX_BATCH_BYTES)return [];
  if(bytes.length>MAX_FILE_BYTES||new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)!==file.content||await gitBlobSha(bytes)!==file.blob_sha)continue;
  for(const rule of rules){
   if(rule.reviewedBlob&&rule.reviewedBlob!==file.blob_sha||!matches(rule,file.content))continue;
  const start_line=file.content.slice(0,file.content.indexOf(rule.before)).split('\n').length;
  const defect_fingerprint=await sha256(JSON.stringify([SOURCE_TYPE,rule.path,rule.id,rule.before]));
  const candidate_fingerprint=await sha256(JSON.stringify([SOURCE_TYPE,rule.path,rule.id,file.blob_sha]));
  candidates.push({source_type:SOURCE_TYPE,rule_id:rule.id,standing_rule_id:standingId(rule),path,base_commit:commit,blob_sha:file.blob_sha,
   start_line,end_line:start_line+rule.before.split('\n').length-1,before:rule.before,snippet_sha256:await sha256(rule.before),
   objective:rule.objective,acceptance_check:rule.acceptance,candidate_fingerprint,defect_fingerprint,
   ...(rule.legacy_rule_id?{legacy_rule_id:rule.legacy_rule_id}:{})});
  }
 }
 return candidates.filter(c=>!duplicates.has(c.path)).sort((a,b)=>a.path.localeCompare(b.path));
}
