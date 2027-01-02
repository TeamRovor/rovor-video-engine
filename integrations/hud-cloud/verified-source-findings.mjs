// Protected maintainer findings only: exact current source evidence from
// an independently reproduced product acceptance gap. This is not model
// output, issue text, a queue or runtime write authority.
export const VERIFIED_SOURCE_FINDINGS=Object.freeze([
  {
    "check": "provider-employee-model-navigation-v1",
    "path": "dashboard/command-center/native-v8-9/operator-workspace.mjs",
    "before": "   const inspect=button(doc,['kilo','requesty','clodfree','orcafree'].includes(r.provider)?'View work':r.provider==='bazaarlink'?'Open Ask AI':'View models',()=>{if(['kilo','requesty','clodfree','orcafree'].includes(r.provider)){navigate('work');return;}if(r.provider==='bazaarlink'){navigate('ai');return;}directory.open=true;atlas.select(r.id);inspector.scrollIntoView({block:'start'});},'rw-button rw-inspect');\n   inspect.setAttribute('aria-label',(['kilo','requesty','clodfree','orcafree'].includes(r.provider)?'View work for ':'View models for ')+providerNames[r.provider]);",
    "objective": "Improve provider utilization navigation. If a workforce-only provider row has .rw-employee-model-usage, label its action View model usage, open those existing details and scroll into view. Otherwise keep View work and navigate('work'). Match accessible label to visible text and preserve other providers, controls and no inference."
  },
  {
    "check": "supplemental-provider-capacity-label-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": "      const name=atlas.PROVIDERS.find(p=>p.id===id)?.label||(id==='bazaarlink'?'BazaarLink':null);",
    "objective": "Improve provider utilization capacity output. Extend the exact name fallback to map kilo:Kilo Gateway, requesty:Requesty, clodfree:CLōD, orcafree:OrcaRouter, preserving BazaarLink and null for unknown. Actual receipt reporting already uses id; only name fallback must change. Never infer quota or use network."
  },
  {
    "check": "clod-named-capacity-intent-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const named=[['gemini',/\\bgemini\\b/],['groq',/\\bgroq\\b/],['openrouter',/\\bopen ?router\\b/],['cloudflare',/\\bcloudflare\\b/],['mistral',/\\bmistral\\b/],['nvidia',/\\bnvidia\\b/],['cohere',/\\bcohere\\b/],['sambanova',/\\bsamba ?nova\\b/],['huggingface',/\\bhugging ?face\\b/],['bazaarlink',/\\bbazaar ?link\\b/],['kilo',/\\bkilo(?: gateway)?\\b/],['requesty',/\\brequesty\\b/],['orcafree',/\\borca ?router\\b/]].filter(([,pattern])=>pattern.test(q)).map(([id])=>id);",
    "objective": "Improve provider utilization intent: add one clodfree entry matching CLōD or Clod or clodfree, using /\\bcl[oō]d(?:free)?\\b/. Preserve every existing mapping and filter. This is read-only routing; do not generate usage values or change any provider."
  },
  {
    "check": "supplemental-provider-refresh-intent-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(!/^(?:refresh|recheck|update) (?:the |my |our )?(?:(?:all |hosted |omniroute |provider |providers' |google gemini |gemini |groq |open ?router |cloudflare(?: workers ai| ai)? |nvidia |mistral |cohere |samba ?nova |hugging ?face |bazaar ?link )?)(?:usage(?: levels| readings)?|quota(?:s)?|(?:account |provider )?allowances?|rate limits?)(?: now| please)?$/.test(q))return null;",
    "objective": "Improve provider utilization refresh. Add exact provider alternatives kilo(?: gateway)?, requesty, cl[oō]d(?:free)?, orca ?router in the existing optional provider group (each followed by a space). Preserve existing alternatives, full anchored grammar, ordinary read-only questions and no new inference."
  },
  {
    "check": "video-single-operation-intent-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": "  const sec='(\\\\d{1,4}(?:\\\\.\\\\d{1,3})?)';\n  const trim=new RegExp('\\\\b(?:trim|cut)\\\\b.*?\\\\bfrom\\\\s+'+sec+'\\\\s*(?:s|sec(?:onds?)?)?\\\\s+to\\\\s+'+sec+'\\\\s*(?:s|sec(?:onds?)?)?\\\\b').exec(text);\n  const keep=text.match(/^(?:please\\s+)?(?:keep\\s+(?:the\\s+)?first|trim\\s+to(?:\\s+the\\s+first)?)\\s+(\\d{1,4}(?:\\.\\d{1,3})?)\\s*(?:s|sec(?:onds?)?)?(?:,?\\s+please)?[.!]?$/);\n  if(trim||keep)return {kind:'video',action:'trim',start:trim?Number(trim[1]):0,end:trim?Number(trim[2]):Number(keep[1])};\n  const frame=new RegExp('\\\\b(?:extract|capture|export|take|save)\\\\b.*?\\\\b(?:frame|still|screenshot)\\\\b(?:.*?\\\\bat\\\\s+'+sec+'\\\\s*(?:s|sec(?:onds?)?)?)?').exec(text);\n  if(frame)return {kind:'video',action:'frame',at:frame[1]===undefined?0:Number(frame[1])};",
    "objective": "Improve video editing intent. Anchor trim-from/to and frame regexes to one full command; allow please/can you, simple video/clip wording, numeric seconds and punctuation. Compound operations and colon timestamps must stay unsupported, not partially edit or default to zero. Preserve keep, negation and valid edits."
  },
  {
    "check": "named-public-workforce-model-count-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": "        n>0?p.workforce_only?'public workforce only · '+(p.output_count_30d||0)+' verified $0 outputs':n+' selectable route'+(n===1?'':'s'):live?'not in current chat catalog':p.state==='awaiting_live_check'&&p.verified_policy_routes>0?'Free route configured; live connection check pending':p.state==='no_current_free_policy'?'No current verified free route':n===null?'selectability unverified':'no verified selectable route';",
    "objective": "Improve provider utilization output. In the existing workforce-only positive selectable branch, retain public workforce only and verified output count, then append the exact n selectable workforce model(s). Keep STOP, cooldown, chat-only route counts and unknown allowances unchanged."
  },
  {
    "check": "supplemental-bare-usage-intent-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const bareCapacity=/^(?:(?:gemini|groq|openrouter|cloudflare(?: ai)?|mistral|nvidia|cohere|sambanova|hugging ?face|bazaarlink) )?(?:usage|quotas?|allowances?|capacity|rate limits?)$/.test(q);",
    "objective": "Improve provider utilization: allow exact bare Kilo Gateway, Kilo, Requesty, CLōD/Clod/clodfree and OrcaRouter usage/quota by adding their named alternatives, each with following space, to the existing optional provider regex. Preserve existing groups and anchored read-only grammar."
  },
  {
    "check": "named-bare-provider-model-intent-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const bare=/^(?:(?:my|our|the) )?(?:projects?|milestones?|deadlines?|employees?|workers?|workforce|tasks?|jobs?|reviews?|queue|providers?|models?|usage|quotas?|capacity|allowances?|files?|documents?|deliverables?|artifacts?)$/.test(q);",
    "objective": "Improve provider utilization by accepting exact bare named-provider model(s) requests. Keep current bare expression; OR an anchored regex for only existing provider names in capacityProviderIds followed by ' model' or ' models'. No generic capability questions, model selection or inference."
  },
  {
    "check": "clod-provider-followup-intent-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/\\b(?:providers?|omniroute|models?|usage|quotas?|tokens? (?:left|remaining)|requests? (?:left|remaining)|groq|gemini|openrouter|cloudflare|mistral|nvidia|huggingface|cohere|sambanova|bazaarlink|kilo|requesty|orca ?router)\\b/.test(q)){",
    "objective": "Improve provider utilization followups. Add cl[oō]d(?:free)? to the existing provider-topic regex alternation, preserving every provider and all guards. 'What about CLōD?' after provider context and 'How is CLōD?' should use existing provider status, never model inference."
  },
  {
    "check": "chat-portrait-video-still-resolution-v1",
    "path": "dashboard/command-center/native-v8-9/studio-image.mjs",
    "before": "function videoFrameSize(w,h){const scale=Math.min(1,1920/w,1080/h);return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};}",
    "objective": "Improve video frame capture quality in Ask ROVOR. Export existing videoFrameSize for verification, use 1080x1920 cap when h>w and existing 1920x1080 otherwise, with scale <=1 and same rounding. Preserve aspect, 2 MP bound, input checks and all actual edit behavior."
  },
  {
    "check": "studio-portrait-video-still-resolution-v1",
    "path": "dashboard/command-center/native-v8-9/studio-video.mjs",
    "before": " const scale=Math.min(1,1920/width,1080/height);",
    "objective": "Improve video frame capture quality in Creative Studio. Use 1080x1920 cap for portrait (height>width), 1920x1080 otherwise, preserving current no-upscaling rule, input bounds, rounding and 2 MP maximum. Standard 1080x1920 vertical social frames should retain full resolution."
  },
  {
    "check": "scout-2d-animation-portable-render-v1",
    "path": "tools/build_rovor_scout_lipsync.py",
    "before": "scene.frame_set(1);scene.render.filepath=str(out/'frames'/'scout_');bpy.ops.wm.save_as_mainfile(filepath=str(out/'ROVOR-Scout-Lip-Sync.blend'))",
    "objective": "Improve Moho-compatible 2D animation project portability. Set only scene.render.filepath to the Blender-relative literal '//frames/scout_' before saving the existing editable lip-sync .blend. Keep frame 1, output filename, audio packing, mouth cues and render settings unchanged."
  },
  {
    "check": "creative-source-title-readable-v1",
    "path": "dashboard/command-center/native-v8-9/workforce-job-detail.mjs",
    "before": "  return /^(?:Fix|Improve|Keep|Prevent|Restore|Make|Open|Show) [A-Za-z ,]{5,103}$/.test(heading)&&!/[A-Za-z]{24,}|\\b(?:traceback|stack trace)\\b/i.test(heading)?heading:'Engineering maintenance';",
    "objective": "Improve readable employee assignment titles. Allow ordinary hyphenated words and exact 2D or 3D terms in existing safe source heading; retain total length bound, long identifier and stack trace exclusions, no paths, arbitrary digits, underscores, or source code. Preserve fallback for unsafe titles."
  },
  {
    "check": "voice-submit-recover-before-retry-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": " async function generate(){if(!ready||busy||!script.value.trim())return;const e=++epoch;const id=Array.from(win.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');busy=true;update();status.textContent='Sending a private narration job…';try{const r=await win.fetch('/api/hud/tools/voice',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:id,text:script.value.trim().replace(/\\s+/g,' '),voice:voice.value,speed:Number(speed.value)})});const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;if(!r.ok||!data.job)throw Error('unavailable');selected=data.job.id;show({ready:true,job:data.job});}catch{if(e===epoch&&isActive()&&!isDestroyed()){busy=false;selected=id;status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}}",
    "objective": "Improve voice studio recovery. On unconfirmed submission in existing generate catch, set ready=false before busy=false and selected=id, so Generate stays disabled until the existing exact-id status refresh confirms availability. Preserve request ID, status message, guards and local voice behavior; do not replay a request automatically."
  },
  {
    "check": "media-lazy-retry-v1",
    "path": "dashboard/command-center/native-v8-9/studio-media-loader.mjs",
    "before": "    slot.replaceChildren(status);\n    status.textContent='Local media tools could not load. Refresh the HUD to retry.';",
    "objective": "Improve local Creative Studio recovery. In the existing load failure branch, create a Retry local media tools button through options.button(doc,label,callback,'rw-button'); callback disables itself and calls existing load(). Render status and retry together, no page refresh, no upload, no new request or duplicate mount."
  },
  {
    "check": "quote-preview-exact-cent-totals-v1",
    "path": "dashboard/command-center/native-v8-9/native-app-preview.mjs",
    "before": "  else{const subtotal=state.rows.reduce((a,r)=>a+r.quantity*r.rate,0);summary.textContent='Subtotal '+money(subtotal)+' · Tax '+money(subtotal*state.tax/100)+' · Total '+money(subtotal*(1+state.tax/100));}",
    "objective": "Improve quote calculator totals. Sum quantity times rounded unit-price cents as BigInt; taxCents=(subtotalCents*BigInt(Math.round(state.tax*100))+5000n)/10000n. Format cents exactly using existing money(c/100n) replacing its .00 with padded c%100n. Display subtotal, rounded tax, and their sum; keep standalone app offline."
  },
  {
    "check": "bare-provider-official-names-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const bareCapacity=/^(?:(?:gemini|groq|openrouter|cloudflare(?: ai)?|mistral|nvidia|cohere|sambanova|hugging ?face|bazaarlink|kilo gateway|kilo|requesty|cl[ōo]d|clodfree|orcarouter) )?(?:usage|quotas?|allowances?|capacity|rate limits?)$/.test(q);",
    "objective": "Improve bare provider usage reads. In bareCapacity add google gemini, cloudflare(?: workers ai| ai)?, bazaar ?link, orca ?router, cl[oō]d(?:free)?; retain other providers, anchored quota grammar and educational/command guards. Use existing capacity reads; no inference or guessed quotas."
  },
  {
    "check": "audio-mp3-source-sample-rate-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": "    if(!inspectMp3Frames(bytes))throw Error('unsupported_mp3');\n    const AC=win.AudioContext||win.webkitAudioContext;if(!AC)throw Error('decoder_unavailable');\n    audioStatus.textContent='Decoding verified bounded MP3 frames locally…';\n    context=new AC();const buffer=await context.decodeAudioData(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));",
    "objective": "Improve MP3 import. Save inspectMp3Frames(bytes) result as metadata; reject null as before. Construct only decode AudioContext with {sampleRate:metadata.rate} before decodeAudioData. Preserve verified source sample rate, existing PCM/duration limits, cleanup and device-only files."
  },
  {
    "check": "latest-saved-audio-retrieval-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:show(?: me)?|open|play|listen to|find|download) (?:my |our |the )?(?:original |saved )?(?:soundtrack|soundtracks|background music|audio tracks?)$/.test(q))return {kind:'files',query:'original soundtrack',ready:true,preview:true};\n  if(/^(?:show(?: me)?|open|play|listen to|find|download) (?:my |our |the )?(?:original |saved |brand )?(?:narration|voiceover|voice over|voice track)$/.test(q))return {kind:'files',query:'narration',ready:true,preview:true};",
    "objective": "Improve saved audio retrieval. For the two existing soundtrack/narration read intents, allow optional latest/last/newest/most recent after possessor, set latest:true only when present; keep normal plural/read routes, ready/preview, exact queries and anchored grammar. No creation or inference."
  },
  {
    "check": "project-back-focus-selected-v1",
    "path": "dashboard/command-center/native-v8-9/project-terminal-files.mjs",
    "before": " back.type='button';back.onclick=()=>{rows.scrollIntoView({block:'start'});rows.querySelector('[aria-current=true],button')?.focus({preventScroll:true});};",
    "objective": "Improve returning from project details on mobile. The comma selector returns the first button, not the selected project. Focus rows.querySelector('[aria-current=true]') first with rows.querySelector('button') fallback, preserving existing scroll and preventScroll. No query or backend change."
  },
  {
    "check": "ready-audio-exact-type-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": " const rows=intent.videos?safe.filter(f=>motion(f)&&(intent.query==='motion clip'||(intent.query==='product motion clip'?['Original Blender product motion clip','Original product animation with soundtrack'].includes(f.title):f.title.toLowerCase().endsWith(intent.query)))):intent.handoff?safe.filter(f=>f.title===handoffs[employee]):safe;",
    "objective": "Improve actual audio playback. Before existing rows selection add exact ready+preview query cases: narration only voice_wav; original soundtrack only audio_wav titled Original soundtrack for Blender product motion; original background music only audio_wav titled Original background music. Retain all other rows and exact byte/link validation."
  },
  {
    "check": "inline-mp4-single-download-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": "  if(playable){const a=action(preview.href,'Download video','download');a.download='';actions.append(a);}",
    "objective": "Simplify inline saved MP4 actions. Add fallback Download video only when playable AND (r.kind is not media OR no primary download dl). If exact MP4 file already has its own download, do not duplicate it. Preserve terminal source ZIP plus video downloads, player and preview-only video fallback."
  },
  {
    "check": "explicit-saved-singular-video-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(naturalVideo&&(naturalVideo[1]||naturalVideo[2]))return {kind:'files',query:'motion clip',videos:true,latest:true};",
    "objective": "Make explicitly saved/finished/completed singular video, animation or clip retrieval work. Extend only the existing naturalVideo condition to accept its explicit saved/finished/completed qualifier in addition to its latest/created groups. Keep latest:true and existing private retrieval; plain video and edit/create commands remain unmatched."
  },
  {
    "check": "voice-refresh-inflight-submit-fence-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": " async function load(){const e=++epoch;try{const r=await win.fetch('/api/hud/tools/voice'+(selected?'/'+selected:''),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('unavailable');const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;show(data);}catch{if(e===epoch&&isActive()&&!isDestroyed()){ready=false;update();status.textContent='Voice status unavailable. Refresh to check the VPS.';}}}\n async function generate(){if(!ready||busy||!script.value.trim())return;const e=++epoch;const id=Array.from(win.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');busy=true;update();status.textContent='Sending a private narration job…';try{const r=await win.fetch('/api/hud/tools/voice',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:id,text:script.value.trim().replace(/\\s+/g,' '),voice:voice.value,speed:Number(speed.value)})});const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;if(!r.ok||!data.job)throw Error('unavailable');selected=data.job.id;show({ready:true,job:data.job});}catch{if(e===epoch&&isActive()&&!isDestroyed()){ready=false;busy=false;selected=id;status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}}",
    "objective": "Prevent a refresh or details-toggle GET from superseding a pending voice POST. Add local submitting flag; load returns while submitting, generate sets it before await and clears in finally. Retain client ID for recovery before POST, existing epoch/active checks and no auto-resubmit. One pending submission must not allow a second."
  },
  {
    "check": "latest-video-download-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const naturalVideo=/^(?:show(?: me)?|open|watch|play|view|find|see|(?:let me|(?:can|could|may) i|to) (?:see|watch|play|view|open)|where(?:['’]s| is| can i (?:find|watch|see))) (?:the |our |my |your )?(?:(latest|last|newest|most recent) )?(?:(?:saved|finished|completed) )?(?:video|animation|clip|motion clip|video clip)(?: ((?:you|we|rovor) (?:have |just |have just )?(?:made|created|finished|produced|completed|rendered)(?: for (?:me|us))?))?(?:,? please)?$/.exec(q);",
    "objective": "Route explicit Download my latest video or Download our newest animation to the same saved video read as Play, without inference. Add download to the naturalVideo regex leading verb alternatives; retain its existing latest/created qualifiers, anchored grammar, video query and original negative creation/edit behavior."
  },
  {
    "check": "large-queue-live-card-v1",
    "path": "dashboard/command-center/native-v8-9/chat-autonomy.mjs",
    "before": "  ![a.queued_jobs,a.running_or_uncertain].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=100)||!Array.isArray(data.items))return null;",
    "objective": "Keep the live workforce card usable for the owner’s unbounded queue. Remove only the arbitrary x<=100 restriction from the two authenticated nonnegative safe-integer counts; keep all source, observation, STOP, freshness, number and items validation. Do not change admission or schedule."
  },
  {
    "check": "explicit-latest-artwork-open-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(!q||/^(?:do not|don't|never)\\b/.test(q))return null;\n  if(/^(?:walter[:,]? )?(?:show(?: me)?|open|download|get|give me|view|find|retrieve) (?:the |my |our )?(?:verified |combined |saved )?(?:rovor (?:digital )?)?(?:service|services) (?:catalog|catalogue)(?: file| preview)?$/.test(q))return {kind:'files',serviceCatalog:true};",
    "objective": "Insert between negation and service catalog guards: anchored Open/View/Find/Retrieve/Show [my/our/the] latest/last/newest/most recent saved/generated/original image/photo/picture/artwork or latest artwork. Return {kind:'artwork',latest:true}. Preserve guards and creation/edit/general commands."
  },
  {
    "check": "artwork-receipt-direct-download-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": "                n.append(previewLink,link,el('a',{className:'rvc-copy',href:'/#workspace=creative',textContent:'See independent review in Creative Studio'}));return;",
    "objective": "Add one direct Download artwork anchor to the verified saved receipt in Ask ROVOR: href:receipt.href, download:'', textContent:'Download artwork', className:'rvc-copy'. Keep original preview/open/review controls, only use the validated saved receipt, no additional request or generation."
  },
  {
    "check": "video-qa-stream-source-digest-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "    return {\"filename\":path.name, \"sha256\": hashlib.sha256(path.read_bytes()).hexdigest(),",
    "objective": "Improve video QA VPS memory efficiency for long original clips. Compute the exact SHA-256 via with path.open('rb') as source: digest=hashlib.file_digest(source,'sha256').hexdigest(); use digest in the existing return. Keep file/symlink guards, metadata and all comparison semantics unchanged."
  },
  {
    "check": "moho-cue-actual-wave-duration-v1",
    "path": "tools/rovor_lipsync.py",
    "before": "        data['metadata']['soundFile']='speech.wav';cues.write_text(json.dumps(data,indent=2)+'\\n')",
    "objective": "Improve Moho lip sync portability. After the existing decoded WAV duration and valid mouth-cue coverage checks, save metadata.duration=duration beside soundFile before rewriting the cue JSON. This makes the editable animation timeline use verified WAV duration, not inconsistent cue metadata. Preserve all timing, safety, hashes and output."
  },
  {
    "check": "saved-artwork-download-action-v1",
    "path": "dashboard/command-center/native-v8-9/hud-chat.js",
    "before": "            if(link.label==='Open latest saved artwork'){const preview=el('img',{alt:'Most recent saved ROVOR artwork',loading:'lazy',src:link.href});preview.style.cssText='display:block;max-width:100%;max-height:320px;object-fit:contain;border-radius:12px;margin-top:8px';n.append(preview);}\n            openLink(link);",
    "objective": "Improve saved artwork media retrieval. In the existing validated artwork link branch, retain inline latest preview; immediately before openLink(link) append an anchor with className:'rvc-copy', href:link.href, download:'', textContent:'Download artwork'. Only the existing exact same-origin verified artwork links; never initiate generation."
  },
  {
    "check": "saved-commercial-download-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:play|watch|show(?: me)?|open|view|find) (?:the |our |my )?(?:saved )?(?:rovor(?: digital)? )?commercial(?: video)?$/.test(q))return {kind:'files',query:'rovor digital connected presence commercial',videos:true,latest:true};",
    "objective": "Route Download my saved ROVOR commercial to the existing private original commercial video read, not inference. Add download to the existing anchored commercial retrieval leading verbs; retain exact title, videos:true, latest:true and non-retrieval behavior."
  },
  {
    "check": "explicit-latest-artwork-download-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:open|view|find|retrieve|show(?: me)?) (?:my |our |the )?(?:latest|last|newest|most recent) (?:(?:saved|generated|original) (?:image|photo|picture|artwork)|artwork)$/.test(q))return {kind:'artwork',latest:true};",
    "objective": "Route Download my latest generated photo or Download our newest saved artwork to the existing exact private saved artwork read with its verified download action, not inference. Add download to the anchored leading retrieval verbs only; preserve negation/creation/edit/general guards."
  },
  {
    "check": "named-video-download-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:show(?: me)?|open|play|watch|view|find) (?:my |our |the )?(?:saved )?(?:portrait|vertical) (?:product )?(?:animation|video|motion clip)$/.test(q))return {kind:'files',query:'portrait blender product motion clip',videos:true};\n  const video=/^(?:show(?: me)?|open|play|watch|view|find) (?:my |our |the )?(?:saved |original )?(product|(?:rovor )?(?:logo|brand)) (?:animation|video|motion clip)$/.exec(q);\n  if(video)return {kind:'files',query:video[1]==='product'?'product motion clip':'brand motion clip',videos:true};\n  // Explicit retrieval of the real saved studio version, never creation or editing.\n  if(/^(?:play|show(?: me)?|open|watch|view|find) (?:the |my |our )?(?:latest|last|newest|most recent) (?:rovor )?(?:logo (?:video|animation|motion clip)|studio motion ident)$/.test(q))\n    return {kind:'files',query:'studio motion ident',videos:true,latest:true};\n  if(/^(?:play|show(?: me)?|open|watch|view|find) (?:the |my |our )?revised (?:rovor )?studio motion ident$/.test(q))\n    return {kind:'files',query:'revised rovor studio motion ident',videos:true,latest:true};",
    "objective": "Enable Download for existing named portrait/vertical, product/logo/brand, latest logo animation/studio motion ident, and revised studio motion ident retrieval. Add download to the four anchored leading verb groups only; preserve exact queries, latest flags, existing Play/Open and creation/edit boundaries."
  },
  {
    "check": "qa-matched-timeline-duration-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "    if first['width']!=second['width'] or first['height']!=second['height']:\n        raise ValueError(\"different video dimensions; compare matched orientations\")\n    delta=compare(decode_frames(before), decode_frames(after), threshold=threshold)",
    "objective": "Quality assurance: before decode_frames, require both duration_seconds positive/finite (0<d<float('inf')) and absolute difference <=0.05 seconds for container rounding. Else raise ValueError('different durations; compare matched timelines'). Avoid misleading identical sample claims. Retain dimension and comparison checks."
  },
  {
    "check": "webp-static-predecode-bound-v1",
    "path": "dashboard/command-center/native-v8-9/studio-image.mjs",
    "before": "async function photoEdit(file,intent,signal){\n if(!file||file.size>MAX_BYTES||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('photo_input');\n // Header-check static formats before allocating decoded pixels.\n if(file.type!=='image/webp'&&!photoHeader(new Uint8Array(await file.arrayBuffer())))throw Error('photo_input');\n signal?.throwIfAborted();\n const bitmap=await createImageBitmap(file);",
    "objective": "Improve private photo media safety: validate RIFF WEBP exact size, bounded chunks/padding, VP8/VP8L and optional VP8X dimensions via photoGeometry before createImageBitmap. Reject ANIM/ANMF, animation flag, mismatched canvas/frame, malformed or oversize. Retain static PNG/JPEG, cancellation, valid static WebP; insert helper in scoped range."
  },
  {
    "check": "qa-preserve-stereo-pcm-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "def decoded_audio_hash(path:Path) -> dict:\n    # Absence is a valid media condition, unlike a failed/corrupt decode.\n    probe=json.loads(_execute([\"ffprobe\",\"-v\",\"error\",\"-select_streams\",\"a:0\",\n        \"-show_entries\",\"stream=index\",\"-of\",\"json\",str(path)],limit=1_000_000))\n    streams=probe.get('streams') if isinstance(probe,dict) else None\n    if not isinstance(streams,list):\n        raise ValueError(\"invalid audio stream metadata\")\n    if not streams:\n        return {\"pcm_sha256\":None,\"pcm_sample_count\":0}\n    pcm=_execute([\"ffmpeg\",\"-nostdin\",\"-v\",\"error\",\"-i\",str(path),\n                  \"-map\",\"0:a:0\",\"-ac\",\"1\",\"-ar\",\"16000\",\n                  \"-f\",\"s16le\",\"pipe:1\"],limit=100_000_000)\n    if not pcm or len(pcm) % 2:\n        raise ValueError(\"invalid decoded PCM samples\")\n    sample_count = len(pcm) // 2\n    peak = sum_sq = 0\n    samples = (memoryview(pcm).cast('h') if sys.byteorder == 'little' else\n               (int.from_bytes(pcm[i:i+2], byteorder='little', signed=True)\n                for i in range(0, len(pcm), 2)))\n    for sample in samples:\n        peak = max(peak, abs(sample))\n        sum_sq += sample * sample\n    return {\"pcm_sha256\":hashlib.sha256(pcm).hexdigest(),\"pcm_sample_count\":sample_count,\n            \"pcm_peak_abs\":peak,\"pcm_rms\":(sum_sq / sample_count) ** 0.5}",
    "objective": "Quality assurance: prevent swapped stereo channels falsely appearing identical. Probe stream=index,channels; require exactly one valid stream and integer channels 1\u20138. Remove -ac 1 downmix; retain 16k PCM and bound, validate frame alignment (2*channels). Add pcm_channels to nonempty result; keep silence, peak/RMS and original sample count."
  },
  {
    "check": "moho-single-cue-switch-export-v1",
    "path": "tools/rovor_lipsync.py",
    "before": "        run([str(rhubarb),'--threads','1','-q','-f','json','-o',str(cues),*dialogue,str(wav)])\n        run([str(rhubarb),'--threads','1','-q','-f','dat','--datFrameRate',str(a.fps),'-o',str(dat),*dialogue,str(wav)])\n        data=json.loads(cues.read_text()); items=data.get('mouthCues',[])\n        if not items or not isinstance(items,list) or len(items)>math.ceil(duration*100)+1: raise ValueError('missing or excessive mouth cues')\n        end=0\n        for c in items:\n            if c['value'] not in 'ABCDEFGHX' or len(c['value'])!=1 or not (0<=c['start']<c['end']<=duration+.02) or abs(c['start']-end)>.011: raise ValueError('invalid mouth-cue timing')\n            end=c['end']\n        if abs(end-duration)>.02: raise ValueError('incomplete mouth-cue coverage')\n        lines=dat.read_text().splitlines()\n        if not lines or lines[0]!='MohoSwitch1': raise ValueError('invalid Moho switch header')\n        frames=[(int(k),s) for k,s in (x.split() for x in lines[1:] if x.strip())]\n        if not frames or frames[0][0]!=1 or any(s not in 'ABCDEFGHX' or len(s)!=1 or not 1<=k<=math.ceil(duration*a.fps)+1 for k,s in frames) or any(b[0]<=a[0] for a,b in zip(frames,frames[1:])): raise ValueError('invalid Moho switch frames')",
    "objective": "Moho 2D: run pinned Rhubarb JSON once, validate cues, derive DAT from same cues: 1+(round(start*100)*fps)//100, retain first cue per frame; append X at max(last+1,1+(round(end*100)*fps)//100). Keep existing bounds/coverage/receipt. Write MohoSwitch1 and frame/shape rows. Supports 12fps without unsupported second DAT recognition."
  },
  {
    "check": "blender-scout-receipt-timeline-v1",
    "path": "tools/build_rovor_scout_lipsync.py",
    "before": "data=json.loads((out/'mouth-cues.json').read_text()); scene.frame_end=math.ceil(data['metadata']['duration']*24);scene.frame_start=1;scene.render.fps=24;scene.render.resolution_x=480;scene.render.resolution_y=480;scene.render.resolution_percentage=100\nscene['Lip Sync']='Original Scout rig with Rhubarb 1.13.0 offline mouth cue timing and editable switch drawings. 24 FPS.';scene['Mouth frames']=len(pairs)",
    "objective": "Blender 3D animation: read FPS and duration from receipt.json, require integer FPS in 12,24,25,30,60 and positive finite duration matching cue metadata. Set scene.frame_end=ceil(duration*fps), render.fps=fps, fps_base=1.0 and truthful FPS label. Keep editable switch shapes, original WAV, resolution and portable render path. Reject bad timing."
  },
  {
    "check": "provider-all-model-usage-refresh-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(!/^(?:refresh|recheck|update) (?:the |my |our )?(?:(?:all |hosted |omniroute |provider |providers' |google gemini |gemini |groq |open ?router |cloudflare(?: workers ai| ai)? |nvidia |mistral |cohere |samba ?nova |hugging ?face |bazaar ?link |kilo(?: gateway)? |requesty |cl[o\u014d]d(?:free)? |orca ?router )?)(?:usage(?: levels| readings)?|quota(?:s)?|(?:account |provider )?allowances?|rate limits?)(?: now| please)?$/.test(q))return null;",
    "objective": "Improve provider usage: route explicit Refresh all provider usage, Refresh all model usage, Refresh OmniRoute model usage, Refresh all providers\u2019 usage, Recheck all provider quotas through existing naturalUsageRefresh. Allow optional all + hosted/omniroute + provider(s apostrophe)/model qualifier. Preserve named providers and anchored rejection."
  },
  {
    "check": "ask-attachment-static-predecode-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": "      if(!file.size||(!video&&!photo)||file.size>(video?64:24)*1024*1024){label.textContent='Choose a supported photo under 24 MB or video under 64 MB.';return;}\n      mediaFile=file;mediaKind=video?'video':'image';\n      if(video){",
    "objective": "Fix Ask ROVOR photo attachment before mediaFile assignment: if photo, dynamically import photoPredecodeValid from ./studio-image.mjs, validate Uint8Array(await file.arrayBuffer()) and file.type; honor generation/thread fence after await. On invalid hide consent, leave attachment unset, show useful label. Preserve other attachment types and consent."
  },
  {
    "check": "voice-new-job-stale-playback-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": " async function generate(){if(!ready||busy||!script.value.trim())return;const e=++epoch;const id=Array.from(win.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');selected=id;submitting=true;busy=true;update();status.textContent='Sending a private narration job\u2026';try{const r=await win.fetch('/api/hud/tools/voice',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:id,text:script.value.trim().replace(/\\s+/g,' '),voice:voice.value,speed:Number(speed.value)})});const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;if(!r.ok||!data.job)throw Error('unavailable');selected=data.job.id;show({ready:true,job:data.job});}catch{if(e===epoch&&isActive()&&!isDestroyed()){ready=false;busy=false;selected=id;status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}finally{submitting=false;if(e!==epoch&&isActive()&&!isDestroyed())void load();}}",
    "objective": "Quality assurance: before submitting a new narration, pause any visible old player, remove its src and load to clear it, hide player/download and reset download href/name. Keep existing unique client ID, status recovery, polling, exact receipt checks and no duplicate submit."
  },
  {
    "check": "video-qa-all-audio-streams-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "def decoded_audio_hash(path:Path) -> dict:\n    # Absence is a valid media condition, unlike a failed/corrupt decode.\n    probe=json.loads(_execute([\"ffprobe\",\"-v\",\"error\",\"-select_streams\",\"a:0\",\n        \"-show_entries\",\"stream=index,channels\",\"-of\",\"json\",str(path)],limit=1_000_000))\n    streams=probe.get('streams') if isinstance(probe,dict) else None\n    if not isinstance(streams,list):\n        raise ValueError(\"invalid audio stream metadata\")\n    if not streams:\n        return {\"pcm_sha256\":None,\"pcm_sample_count\":0}\n    channels=streams[0].get(\"channels\") if len(streams)==1 and isinstance(streams[0],dict) else None\n    if type(channels) is not int or not 1<=channels<=8:\n        raise ValueError(\"invalid audio channels\")\n    pcm=_execute([\"ffmpeg\",\"-nostdin\",\"-v\",\"error\",\"-i\",str(path),\n                  \"-map\",\"0:a:0\",\"-ar\",\"16000\",\n                  \"-f\",\"s16le\",\"pipe:1\"],limit=100_000_000)\n    if not pcm or len(pcm) % (2*channels):\n        raise ValueError(\"invalid decoded PCM samples\")\n    sample_count = len(pcm) // 2\n    peak = sum_sq = 0\n    samples = (memoryview(pcm).cast('h') if sys.byteorder == 'little' else\n               (int.from_bytes(pcm[i:i+2], byteorder='little', signed=True)\n                for i in range(0, len(pcm), 2)))\n    for sample in samples:\n        peak = max(peak, abs(sample))\n        sum_sq += sample * sample\n    return {\"pcm_sha256\":hashlib.sha256(pcm).hexdigest(),\"pcm_sample_count\":sample_count,\"pcm_channels\":channels,\n            \"pcm_peak_abs\":peak,\"pcm_rms\":(sum_sq / sample_count) ** 0.5}",
    "objective": "Video quality: probe all audio streams (-select_streams a), cap 8; decode each in original order by 0:a:N with existing 16k PCM, channel validation, cumulative 100MB bound, per-track hash/peak/RMS. Preserve silent/single output exactly; for multiple return {'pcm_tracks':[...]} so comparison checks every track."
  },
  {
    "check": "blender-switch-frame-integrity-v1",
    "path": "tools/build_rovor_scout_lipsync.py",
    "before": "lines=(out/'moho-switch.dat').read_text().splitlines(); assert lines[0]=='MohoSwitch1'; pairs={int(k):s for k,s in (line.split() for line in lines[1:] if line.strip())}; assert pairs and set(pairs.values())<=set(controls)",
    "objective": "Blender animation quality: before drawing, parse DAT rows as ordered list; verify header, receipt fps and duration, exact switch_frames count, first frame 1, final X, strictly increasing positive frames within ceil(duration*fps)+1 and valid shapes. Only then build pairs dictionary; keep existing draw, receipt timing and portable output."
  },
  {
    "check": "all-provider-usage-includes-supplemental-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": "    const providers=Array.isArray(intent.providers)&&intent.providers.length?intent.providers:atlas.PROVIDERS.map(p=>p.id);\n    const known=[],unknown=[],activity=[],historical=[],chatActivity=[],employeeActivity=[],capacityBrief=[];\n    const chat=atlas.recordedChatUsage(admission?.chat_recorded_usage,now),employee=atlas.hostedAdmissionEvidence(admission,now);",
    "objective": "Provider utilization: all-provider capacity answers include supplemental verified identities bazaarlink,kilo,requesty,clodfree,orcafree when present in validated employee rows or recorded chat map. Move default selection after existing evidence validators. Keep explicit provider selection, unknown allowance, exact $0 receipts and no inference."
  },
  {
    "check": "moho-cue-rounding-terminal-bound-v1",
    "path": "tools/rovor_lipsync.py",
    "before": "        f_map={}\n        for c in items:\n            f=1+(round(c['start']*100)*a.fps)//100\n            if f not in f_map: f_map[f]=c['value']\n        last_f=max(f_map.keys()) if f_map else 0\n        end_f=1+(round(end*100)*a.fps)//100\n        f_map[max(last_f+1,end_f)]='X'\n        frames=sorted(f_map.items())",
    "objective": "Moho 2D animation: validated Rhubarb cues may round up by 20ms. Derive last playable frame=ceil(actual WAV duration*fps); skip cue starts at or after duration, clamp mapped frames to last playable, preserve first cue per frame, and put terminal X exactly one frame after real clip. Keep single recognition, format, safety and exact receipt."
  },
  {
    "check": "audio-trim-blank-range-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": "  const m=audioMeta,range=wavRange(m,Number(audioStart.value),Number(audioEnd.value));",
    "objective": "Improve private audio trim input accuracy. In drawAudioWaveform, require both start and end text to be nonblank before converting to Number and calculating existing wavRange. Null range must disable Preview and Prepare WAV; keep valid exact sample bounds, prior export cleanup and entirely local operation."
  },
  {
    "check": "active-source-work-readable-categories-v1",
    "path": "dashboard/command-center/native-v8-9/workforce-job-detail.mjs",
    "before": "  const heading=t.split(':',1)[0].trim();\n  return /^(?:Fix|Improve|Keep|Prevent|Restore|Make|Open|Show) [A-Za-z ,]{5,103}$/.test(heading.replace(/\\b[23]D\\b/g,'DD').replace(/([A-Za-z])-(?=[A-Za-z])/g,'$1 '))&&!/[A-Za-z]{24,}|\\b(?:traceback|stack trace)\\b/i.test(heading)?heading:'Engineering maintenance';",
    "objective": "Branding: after extracting heading, map exact categories Moho 2D animation\u2192Improve Moho animation timing; Blender animation quality\u2192Improve Blender animation quality; Video quality\u2192Improve video quality; Provider utilization\u2192Improve provider usage; Quality assurance\u2192Improve production quality. Preserve all other title guards."
  },
  {
    "check": "explicit-api-usage-refresh-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(!/^(?:refresh|recheck|update) (?:the |my |our )?(?:all )?(?:(?:hosted |omniroute )?(?:provider |providers['\u2019] |model )?|google gemini |gemini |groq |open ?router |cloudflare(?: workers ai| ai)? |nvidia |mistral |cohere |samba ?nova |hugging ?face |bazaar ?link |kilo(?: gateway)? |requesty |cl[o\u014d]d(?:free)? |orca ?router )(?:usage(?: levels| readings)?|quota(?:s)?|(?:account |provider )?allowances?|rate limits?)(?: now| please)?$/.test(q))return null;",
    "objective": "Improve provider usage: recognize Refresh API usage, Refresh all API usage, Can you refresh my API usage?, and Refresh API provider usage via naturalUsageRefresh. Add optional api after hosted/omniroute and before provider/model qualifier. Preserve named providers, strict question/command guards and read-only behavior."
  },
  {
    "check": "webvtt-invalid-cue-payload-v1",
    "path": "dashboard/command-center/native-v8-9/studio-video.mjs",
    "before": "  if(!lines.some(line=>line.trim()))problems.push(label+'caption text is empty.');\n  if(start<priorStart)problems.push(label+'starts out of sequence.');",
    "objective": "Video quality: WebVTT cue payload must not contain the timing delimiter --> (W3C WebVTT cue block syntax). In inspectCaptionTiming add a problem for a WebVTT payload line containing -->, between empty-text and sequence validation. Keep private text out of report, existing SRT behavior, valid caption timing and overlap checks."
  },
  {
    "check": "workforce-status-get-to-it-continuation-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": " const context=last?.role==='assistant'&&(last.local_kind==='business-autonomy'||/^(?:what (?:would you like me to (?:change|do|work on)|specific (?:task|deliverable))|sure[!\u2014\u2013,: ]*what (?:specific |would you like)|could you (?:provide|specify|tell me).*?(?:jobs|tasks|employees)|which (?:job|task|employee|of (?:the |those )?listed items|of (?:these|those) items))/i.test(last.content||'')||prior?.role==='user'&&broad(normalize(prior.content)));",
    "objective": "Improve ROVOR status follow-up: after a private local_read assistant reply with local_kind overview or workforce, Get to it or Figure it out should continue existing authorized work. Add those exact local-read kinds to the context guard. Preserve standalone ambiguity, unrelated replies and STOP exclusions."
  },
  {
    "check": "blender-terminal-switch-exact-frame-v1",
    "path": "tools/build_rovor_scout_lipsync.py",
    "before": "if type(switch_count) is not int or not frames or len(frames)!=switch_count or frames[0][0]!=1 or frames[-1][1]!='X' or any(shape not in controls or not 1<=frame<=math.ceil(switch_duration*switch_fps)+1 for frame,shape in frames) or any(b[0]<=a[0] for a,b in zip(frames,frames[1:])):raise ValueError('invalid Moho switch frames')",
    "objective": "Blender animation quality: require the final parsed switch row to equal (ceil(switch_duration*switch_fps)+1, 'X') before drawing. A premature but in-range terminal X currently passes and can close the mouth before the actual clip ends. Preserve all existing receipt, count, bounds, shape and order checks."
  },
  {
    "check": "owner-plain-24-hour-continuity-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/\\b(?:walter|rovor|hud|workforce|cloud worker)\\b/.test(q)&&(/\\b(?:uptime|continuity|around the clock|24\\s*[\\/ -]?\\s*7|all day and night)\\b/.test(q)||/\\bhow long\\b.*\\b(?:running|online|working)\\b/.test(q))&&/^(?:(?:walter[:,]? )?(?:is|are|has|have|how|what|show|check|tell|verify)\\b)/.test(q))return {kind:'continuity'};",
    "objective": "Improve Ask ROVOR: Are we operational 24/7?, Are we 24/7 operational?, and Is our VPS operational 24/7? should read existing private continuity evidence. Is it running 24/7? may inherit only previous overview or workforce context. Extend the existing continuity if with these anchored checks. Preserve unrelated questions and work commands."
  },
  {
    "check": "webvtt-late-style-region-v1",
    "path": "dashboard/command-center/native-v8-9/studio-video.mjs",
    "before": "  if(vtt&&/^(?:NOTE(?:[ \\t]|\\n|$)|(?:STYLE|REGION)(?:\\n|$))/.test(block))continue;",
    "objective": "Video quality: WebVTT STYLE and REGION blocks are only allowed before the first cue. Keep ignoring NOTE anywhere; if the existing STYLE or REGION block is encountered after count>0, add a generic problem before continuing. Also reject any STYLE or REGION block containing -->. Keep existing SRT behavior, cue count, and no private text in problems."
  },
  {
    "check": "owner-overview-pending-publication-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": "    const queueBrief=a.running_or_uncertain===0?(a.queued_jobs?'No employee assignment is running. '+a.queued_jobs+' waiting.':'No employee assignment is running or queued.'):a.running_or_uncertain+' assignment'+(a.running_or_uncertain===1?' is':'s are')+' running or awaiting confirmation'+(a.queued_jobs?'; '+a.queued_jobs+' waiting':'')+'.';",
    "objective": "Quality assurance: queueBrief also counts distinct positive integer source_write_pr for needs_review, source_write_state opened, groundedTime(source_write_at,now) <= observed_at, no applied_commit, superseded_commit or native_source_resolution. Say changes awaiting publication confirmation, not live/running. Preserve existing counts."
  },
  {
    "check": "bare-api-capacity-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const bareCapacity=/^(?:(?:(?:google ?)?gemini|groq|open ?router|cloudflare(?: workers ai| ai)?|mistral|nvidia|cohere|samba ?nova|hugging ?face|bazaar ?link|kilo gateway|kilo|requesty|cl[o\u014d]d(?:free)?|orca ?router) )?(?:usage|quotas?|allowances?|capacity|rate limits?)$/.test(q);",
    "objective": "Provider utilization: API usage, API quotas, and Gemini API usage should read private saved provider evidence. In the bareCapacity regex add optional api after the optional provider prefix, before usage/quotas/allowances. Keep unrelated phrases, refresh commands, and model queries unchanged."
  },
  {
    "check": "webvtt-header-delimiter-v1",
    "path": "dashboard/command-center/native-v8-9/studio-video.mjs",
    "before": " if(vtt){const header=blocks.shift();if(!/^WEBVTT(?:[ \\t][^\\n]*)?(?:\\n(?!.*-->).*)*$/u.test(header||''))return bad('WebVTT header is missing or invalid.');}",
    "objective": "Video quality: WebVTT header text cannot contain -->. Reject any header containing this delimiter before testing the current header regex; keep valid header text, normal cues and SRT behavior unchanged. No caption contents in the result."
  },
  {
    "check": "branding-category-readable-v1",
    "path": "dashboard/command-center/native-v8-9/workforce-job-detail.mjs",
    "before": "  const labels={'Moho 2D animation':'Improve Moho animation timing','Blender animation quality':'Improve Blender animation quality','Video quality':'Improve video quality','Provider utilization':'Improve provider usage','Quality assurance':'Improve production quality'};",
    "objective": "Branding: add exact category Branding to the existing safe labels map as Improve ROVOR branding, and Business operations as Improve business operations. Keep existing labels and Object.hasOwn lookup, title guards and nontechnical titles unchanged."
  },
  {
    "check": "owner-title-source-path-privacy-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": " if(!title)return fallback;",
    "objective": "Branding: ownerFacingTitle must not display raw Fix repository file path:line: instruction labels in Ask ROVOR. Immediately after empty-title check, return fallback for the anchored prefix Fix repository file followed by a space. Keep readable titles, file names and existing machine-data guards."
  },
  {
    "check": "blender-validate-timeline-before-draw-v1",
    "path": "tools/build_rovor_scout_lipsync.py",
    "before": "pairs=dict(frames)\nfor frame,shape in sorted(pairs.items()):draw(frame,shape)\ndata=json.loads((out/'mouth-cues.json').read_text());receipt=json.loads((out/'receipt.json').read_text())\nfps=receipt.get('fps');duration=receipt.get('duration_seconds');cue_duration=data['metadata']['duration']\nif type(fps) is not int or fps not in (12,24,25,30,60) or not isinstance(duration,(int,float)) or isinstance(duration,bool) or not 0<duration<=120 or not isinstance(cue_duration,(int,float)) or isinstance(cue_duration,bool) or not math.isfinite(cue_duration) or abs(cue_duration-duration)>1e-6:raise ValueError('invalid receipt timeline')",
    "objective": "Blender animation quality: a mismatched cue duration currently creates editable mouth drawings before the existing timeline validation rejects the job. Move only the for frame,shape draw loop after the existing receipt/cue duration validation. Preserve pairs, all exact checks, valid frame drawing and scene timing."
  },
  {
    "check": "continuity-followup-work-command-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": " const context=last?.role==='assistant'&&(last.local_kind==='business-autonomy'||last.outcome==='local_read'&&['overview','workforce'].includes(last.local_kind)||/^(?:what (?:would you like me to (?:change|do|work on)|specific (?:task|deliverable))|sure[!\u2014\u2013,: ]*what (?:specific |would you like)|could you (?:provide|specify|tell me).*?(?:jobs|tasks|employees)|which (?:job|task|employee|of (?:the |those )?listed items|of (?:these|those) items))/i.test(last.content||'')||prior?.role==='user'&&broad(normalize(prior.content)));",
    "objective": "Improve Ask ROVOR: Get to it after a private continuity read should continue existing authorized work just as after overview and workforce. Add continuity to the exact local_read kind list only; preserve STOP, unrelated replies and standalone ambiguity."
  },
  {
    "check": "possessive-api-usage-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const bareCapacity=/^(?:(?:(?:google ?)?gemini|groq|open ?router|cloudflare(?: workers ai| ai)?|mistral|nvidia|cohere|samba ?nova|hugging ?face|bazaar ?link|kilo gateway|kilo|requesty|cl[o\u014d]d(?:free)?|orca ?router) )?(?:api )?(?:usage|quotas?|allowances?|capacity|rate limits?)$/.test(q);",
    "objective": "Provider utilization: My API usage, Our Gemini API usage and The Groq API quota should read private saved capacity. Add an optional my, our or the prefix before the existing provider group in bareCapacity. Keep exact bare API usage, named providers, commands and ordinary unrelated questions unchanged."
  },
  {
    "check": "continuity-all-assignment-states-v1",
    "path": "dashboard/command-center/native-v8-9/chat-private-read-tools.mjs",
    "before": "  const state=d.running?d.running+' assignment'+(d.running===1?' is':'s are')+' running.':d.queued?d.queued+' assignment'+(d.queued===1?' is':'s are')+' queued.':d.uncertain?'An earlier assignment is still being reconciled; no new result is confirmed.':'No assignment is confirmed running.';",
    "objective": "Quality assurance: show every nonzero running, queued and uncertain count in continuityReading state together, not only the first. Preserve singular/plural, existing one-uncertain reconciliation wording, idle fallback and read-only verification. Do not call inference or change scheduling."
  },
  {
    "check": "explicit-workforce-24-7-operation-command-v1",
    "path": "dashboard/command-center/native-v8-9/ask-context.mjs",
    "before": " if(teamDuty||workStatus||correction||selfDirected||broad(q)&&!/\\?\\s*$/.test(String(value||'')))return true;",
    "objective": "Improve Ask ROVOR: route Make the workforce operational 24/7, Keep the workforce operational 24/7, and My/Our workforce needs to be operational 24/7 through the existing team-duty path. Use anchored non-question grammar; preserve status reads, STOP and negative guards, unrelated stores, and existing authorization."
  },
  {
    "check": "autonomy-live-pending-publication-v1",
    "path": "dashboard/command-center/native-v8-9/chat-autonomy.mjs",
    "before": " if(a.queued_jobs>0)return {state:'queued',title:'Ready for pickup',detail:queued?queued.employee+' \u00b7 '+liveWorkTitle(queued.title):'An authorized assignment is saved.',...saved};\n if(result?.state==='complete')return {state:'complete',title:result.recovered?'Recovered file ready':'Latest file ready',detail:result.title+(result.recovered?(result.reviewed?' \u00b7 Independently reviewed by Walter. No assignment is running.':' \u00b7 Saved without another model request. No assignment is running.'):' \u00b7 No other assignment confirmed running.'),result};",
    "objective": "Quality assurance: after existing active/queued checks, read a.source_publications_pending. For integer 1..1000 return review state with count awaiting publication confirmation, not live. If present but invalid return attention, Publication status unknown. Preserve STOP, stale, active/queued priority, saved links and legacy missing/zero behavior."
  },
  {
    "check": "api-refresh-timing-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:when (?:was|were|did|will|is|are) (?:my |our |the )?(?:(?:hosted|provider|omniroute|vps) )?(?:usage|allowances?|quotas?)(?: (?:last|next))? (?:refresh(?:ed)?|update(?:d)?|read)(?: again)?|when (?:is|was) (?:the )?(?:last|next) (?:(?:hosted|provider|omniroute|vps) )?(?:usage|allowance|quota) refresh)$/.test(q))return {kind:'capacity',refreshStatus:true};",
    "objective": "Provider utilization: When was my API usage last refreshed?, When is the next API quota refresh?, When did our OmniRoute API usage last refresh? should return existing refreshStatus. Add optional api to both anchored timing alternatives. Preserve provider/VPS qualifiers, ordinary refresh commands and unrelated questions."
  },
  {
    "check": "live-autonomy-source-title-privacy-v1",
    "path": "dashboard/command-center/native-v8-9/chat-autonomy.mjs",
    "before": " const t=String(value||'').trim().replace(/^(?:Correct )?(?:Walter|Mike|Jane|Jesse|Gale|Gus|Saul|Hank):\\s*/i,'').replace(/^(?:Create|Build|Prepare|Draft|Write|Produce|Make|Generate|Design) (?:a |an |the )?(?:actual |reusable |editable )*/i,'');\n return t&&!/\\b(?:password|api key|credential|secret|source commit|run id)\\b|[{}<>]|[a-f0-9]{24,}/i.test(t)?t.slice(0,120):'Project assignment';",
    "objective": "Improve Ask ROVOR live progress: after the existing cleanup of t, use the short label Repository improvement for the anchored Fix repository file prefix, not raw paths or line numbers. Preserve employee name, real status, existing fallback and ordinary creative deliverable titles. No inference."
  },
  {
    "check": "video-qa-first-stream-consistency-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "    raw = _execute([\"ffmpeg\", \"-nostdin\", \"-v\", \"error\", \"-i\", str(path),\n        \"-vf\",f\"fps=1,scale={width}:{height}:flags=area\", \"-an\", \"-sn\", \"-dn\",",
    "objective": "Video quality: inspect reports the first video stream but decode_frames can choose a different default stream, causing false changes. Insert explicit -map 0:v:0 in the existing decode call before fps/scale. Preserve dimensions, sample times, audio/subtitle exclusion and decoder bounds. Do not add calls."
  },
  {
    "check": "saved-workforce-result-recency-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:are we (?:operational 24\\/7|24\\/7 operational)|is our vps operational 24\\/7)$/.test(q)||['overview','workforce'].includes(previous)&&/^is it running 24\\/7$/.test(q)||/\\b(?:walter|rovor|hud|workforce|cloud worker)\\b/.test(q)&&(/\\b(?:uptime|continuity|around the clock|24\\s*[\\/ -]?\\s*7|all day and night)\\b/.test(q)||/\\bhow long\\b.*\\b(?:running|online|working)\\b/.test(q))&&/^(?:(?:walter[:,]? )?(?:is|are|has|have|how|what|show|check|tell|verify)\\b)/.test(q))return {kind:'continuity'};",
    "objective": "Quality assurance: When was the last saved workforce result?, How long since the last saved workforce result?, and How long since the workforce last saved a result? must use existing private continuity read for actual saved receipts. Add anchored read-only alternatives; preserve generic questions, work directives, STOP and existing status phrasing."
  },
  {
    "check": "employee-deployment-recency-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  const addressed=/^(?:(?:hey|hi|hello)\\s+)?(walter|mike|jane|jesse|gale|gus|saul|hank)(?:\\s*[:,]\\s*|\\s+)(.+)$/.exec(q);\n  if(addressed){",
    "objective": "Quality assurance: When was the last employee source improvement deployed?, How long since employees last deployed an improvement?, and What was the longest gap between employee deployments? must return existing private continuity. Insert anchored read before if(addressed). Preserve the surrounding code and STOP."
  }
,
  {
    "check": "audio-extensible-pcm16-wav-v1",
    "path": "dashboard/command-center/native-v8-9/studio-audio.mjs",
    "before": "   if(fmt||size<16||v.getUint16(start,true)!==1||v.getUint16(start+14,true)!==16)return null;",
    "objective": "Quality assurance: valid WAVE_FORMAT_EXTENSIBLE PCM16 files are rejected. Accept tag 0xfffe only with fmt size >=40, cbSize 22..size-18, valid bits 16, exact subtype GUID 00000001-0000-0010-8000-00aa00389b71. Preserve standard PCM, channels, rates, bounds and reject other subtypes."
  },
  {
    "check": "video-qa-subsecond-frame-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "    stride = width * height * 3\n    if not raw or len(raw) % stride:",
    "objective": "Video quality: real 0.2s clips yield no 1fps frames. Only when raw is empty, decode exactly the first frame of 0:v:0 with the same scale, pixel format and no audio, subtitle or data streams, limit=stride. Preserve normal sampling and invalid frame rejection."
  }
,
  {
    "check": "publication-pending-question-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(/^(?:what (?:do )?we got|where (?:are )?we at) rn$/.test(q)||status.test(q)||/^(?:where are we|where do we stand|what are we working on|what's going on|what's new|what did we get done|what did we accomplish|how's (?:the )?progress|update me|give me an update)$/.test(q))return {kind:'overview'};",
    "objective": "Improve Ask ROVOR: How many changes are awaiting publication? and How many employee improvements are waiting to deploy? should return {kind:'overview'} using the existing count. Append anchored regex alternative before status.test(q); preserve other overview questions and commands."
  },
  {
    "check": "photo-crop-exact-preset-dims-v1",
    "path": "dashboard/command-center/native-v8-9/studio-image.mjs",
    "before": " return {sx:(w-sw)/2,sy:(h-sh)/2,sw,sh,width:Math.max(1,Math.floor(sw*scale)),height:Math.max(1,Math.floor(sh*scale))};",
    "objective": "Branding: sufficiently large 1157x2063 story crop exports 1080x1919 due floating-point floor. When sw>=width && sh>=height return exact preset width and height in the existing object; otherwise retain existing floor. Preserve crop coordinates, fit behavior and no upscaling."
  },
  {
    "check": "video-still-exact-pixel-dims-v1",
    "path": "dashboard/command-center/native-v8-9/studio-video.mjs",
    "before": " return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))};",
    "objective": "Video quality: 1341x2384 (exact 9:16) video still exports 1080x1919 due floating-point floor. In this return only change both Math.floor calls to Math.round. Preserve scale, orientation bounds and no upscaling."
  }
,
  {
    "check": "selectable-free-routes-read-v1",
    "path": "dashboard/command-center/native-v8-9/chat-read-intents.mjs",
    "before": "  if(namedModels){const provider=capacityProviderIds(q)?.[0];if(provider)return {kind:'providers',provider:provider==='cloudflare'?'cloudflare-ai':provider};}\n  // A named employee's saved deliverables are actual private files, not a",
    "objective": "Provider utilization: How many free routes are selectable? and Which free routes are available? should use the existing private providers read. Add an anchored condition to return {kind:'providers'} after namedModels before the next comment; preserve namedModels, general advice, quota intent and refresh commands."
  },
  {
    "check": "older-review-ledger-label-v1",
    "path": "dashboard/command-center/native-v8-9/operator-workspace.mjs",
    "before": "  for(const [key,label] of [['queued','Queued'],['running',unknown?(unknown===model.running?'Unknown outcome':'Active / unknown'):model?.unknownJobs?'Running':'In flight*'],['reviews','Internal checks']]){",
    "objective": "Quality assurance: the HUD total of 13 old checks is not current work. In the reviews label only, use Older internal checks if model?.reviewsRecent===0 and model?.reviewsOlder>0; otherwise retain Internal checks. Preserve total count, active/unknown labels, historical reading and no new calls."
  },
  {
    "check": "review-desk-age-breakdown-v1",
    "path": "dashboard/command-center/native-v8-9/workforce-review.js",
    "before": "  `${hosted?admission.pending_reviews+' reviews waiting (review target '+admission.pending_review_limit+')':admission.pending_reviews+' of '+admission.pending_review_limit+' reviews waiting'}; ${admission.queued_jobs} jobs queued; `+",
    "objective": "Quality assurance: hosted review guidance should show recent/older counts only if both pass validTokens and sum to pending_reviews. For a verified pair display total reviews waiting plus X recent (24h), Y older. Preserve review target, legacy unknown-age wording and nonhosted cap."
  }
,
  {
    "check": "provider-governed-attempt-guidance-v1",
    "path": "dashboard/command-center/native-v8-9/workforce-review.js",
    "before": " const parts=[`Latest workforce check: ${admission.rolling_day_attempts} of ${admission.rolling_day_limit} attempts in the last 24 hours; `+",
    "objective": "Provider efficiency: hosted admission.provider_limited===true uses provider limits rather than the internal numeric sentinel. Display actual rolling_day_attempts and “attempts in the last 24 hours (provider limits apply)” without “of” or rolling_day_limit. Preserve ordinary limits, observed constraints and no inference."
  },
  {
    "check": "creative-capability-cloud-availability-v1",
    "path": "dashboard/command-center/native-v8-9/operator-workspace.mjs",
    "before": "  {id:'creative',name:'Creative Studio',group:'management',state:'tool_installed',detail:'Free concept images, local photo/audio/video tools; cloud media rendering unconnected.',action:'creative'},",
    "objective": "Improve Creative Studio accuracy: replace the obsolete blanket unconnected claim with 'Free concept images and local photo/audio/video tools; cloud rendering availability is checked for each request.' Keep the existing tool_installed state and action; do not claim cloud rendering is available without evidence or call inference."
  }
,
  {
    "check": "video-qa-unrounded-threshold-v1",
    "path": "tools/video_version_delta_qa.py",
    "before": "    diffs = [round(frame_mae(x,y), 5) for x,y in zip(a,b)]\n    changed = [i for i,d in enumerate(diffs) if d >= threshold]\n    groups=[]\n    for i in changed:\n        if groups and i==groups[-1][-1]+1:\n            groups[-1].append(i)\n        else:\n            groups.append([i])\n    return {\"samples_at_1fps\":len(a), \"threshold_mae_8bit\":threshold,\n            \"near_identical_samples\":len(a)-len(changed),\n            \"fraction_near_identical\":round((len(a)-len(changed))/len(a),4),\n            \"changed_seconds\":changed,\n            \"changed_intervals_inclusive\":[[g[0],g[-1]] for g in groups],\n            \"max_pixel_mae\":max(diffs) if diffs else None}",
    "objective": "Video quality: classify changes with unrounded frame_mae; 11059 unit differences in 110592 RGB bytes must stay below threshold 0.1, 11060 above it. Compute diffs once without round, round only reported max_pixel_mae to 5 decimals. Preserve intervals, thresholds, report schema, and no extra decoding."
  }
]);
