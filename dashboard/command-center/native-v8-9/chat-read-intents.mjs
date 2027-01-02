// Pure classification of private same-origin read intents. No fetch, inference, or authority.
function capacityProviderIds(q){
  const named=[['gemini',/\bgemini\b/],['groq',/\bgroq\b/],['openrouter',/\bopen ?router\b/],['cloudflare',/\bcloudflare\b/],['mistral',/\bmistral\b/],['nvidia',/\bnvidia\b/],['cohere',/\bcohere\b/],['sambanova',/\bsamba ?nova\b/],['huggingface',/\bhugging ?face\b/],['bazaarlink',/\bbazaar ?link\b/],['kilo',/\bkilo(?: gateway)?\b/],['requesty',/\brequesty\b/],['orcafree',/\borca ?router\b/],['clodfree',/\bcl[oō]d(?:free)?\b/]].filter(([,pattern])=>pattern.test(q)).map(([id])=>id);
  return named.length?named:null;
}
export function naturalUsageRefresh(text){
  const raw=String(text||'').trim().toLowerCase();
  if(raw.endsWith('?')&&!/^(?:can|could|would) you\b/.test(raw))return null;
  const q=raw.replace(/[.!?]+$/,'').replace(/\s+/g,' ').replace(/^(?:please\s+|(?:can|could|would) you\s+|i (?:need|want) you to\s+)+/,'');
  // Explicit refresh, not ordinary "what is my quota" questions or
  // provider reconfiguration. The existing gateway refreshes its full
  // account snapshot; a named provider only narrows the answer.
  if(!/^(?:refresh|recheck|update) (?:the |my |our )?(?:all )?(?:(?:hosted |omniroute )?(?:api )?(?:provider |providers['’] |model )?|google gemini |gemini |groq |open ?router |cloudflare(?: workers ai| ai)? |nvidia |mistral |cohere |samba ?nova |hugging ?face |bazaar ?link |kilo(?: gateway)? |requesty |cl[oō]d(?:free)? |orca ?router )(?:usage(?: levels| readings)?|quota(?:s)?|(?:account |provider )?allowances?|rate limits?)(?: now| please)?$/.test(q))return null;
  return {kind:'capacity',providers:capacityProviderIds(q)};
}
// Live workspace questions stay within the authenticated HUD. Never attach
// these private reads or their results to provider context or model history.
export function groundedIntent(text,previous=null){
  const q=String(text||'').trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:please\s+|(?:can|could|would) you\s+|i (?:need|want) (?:you to\s+)?)+/,'');
  if(!q||/^(?:do not|don't|never)\b/.test(q))return null;
  // Local edits are browser-owned artifacts, not generated cloud artwork.
  const device=/^(?:show(?: me)?|open|view|find|download|retrieve|play|watch) (?:my |our |the )?(?:latest|last|newest|most recent) (?:(?:locally )?edited (photo|image|picture|video|clip)(?: on this device)?|(?:local|device|private) (photo|image|picture|video|clip) edit)$/.exec(q);
  if(device)return {kind:'device-media',mediaType:['video','clip'].includes(device[1]||device[2])?'video':'image'};
  if(/^(?:open|view|find|retrieve|show(?: me)?|download) (?:my |our |the )?(?:latest|last|newest|most recent) (?:(?:saved|generated|original) (?:image|photo|picture|artwork)|artwork)$/.test(q))return {kind:'artwork',latest:true};
  if(/^(?:walter[:,]? )?(?:show(?: me)?|open|download|get|give me|view|find|retrieve) (?:the |my |our )?(?:verified |combined |saved )?(?:rovor (?:digital )?)?(?:service|services) (?:catalog|catalogue)(?: file| preview)?$/.test(q))return {kind:'files',serviceCatalog:true};
  if(/^(?:walter[:,]? )?(?:show(?: me)?|open|download|get|give me|view|find) (?:the |my |our )?(?:verified |combined )?(?:client )?media (?:handoff )?(?:workbook|excel(?: workbook)?)(?: file)?$/.test(q))return {kind:'files',mediaWorkbook:true};
  if(/^(?:are we (?:operational 24\/7|24\/7 operational)|is our vps operational 24\/7|when was the last saved workforce result|how long since the last saved workforce result|how long since the workforce last saved a result)$/.test(q)||['overview','workforce'].includes(previous)&&/^is it running 24\/7$/.test(q)||/\b(?:walter|rovor|hud|workforce|cloud worker)\b/.test(q)&&(/\b(?:uptime|continuity|around the clock|24\s*[\/ -]?\s*7|all day and night)\b/.test(q)||/\bhow long\b.*\b(?:running|online|working)\b/.test(q))&&/^(?:(?:walter[:,]? )?(?:is|are|has|have|how|what|show|check|tell|verify)\b)/.test(q))return {kind:'continuity'};
  if(/^(?:who (?:are|is) (?:your|our|the|my) (?:employees|workers|team)|(?:list|show|name|tell me)(?: me)? (?:all |every )?(?:your |our |the |my )?(?:employees|workers|team(?: members)?|employee roster)|(?:what|which) (?:jobs|tasks) (?:are|do|should) (?:your|our|the|my) (?:employees|workers) (?:doing|have|do|work on|assigned))$/.test(q))return {kind:'workforce',roster:true};

  // Talking to an employee by name uses their actual private records for
  // status/results, instead of asking a model to impersonate their work.
  // Keep unrelated questions and instructions in the normal chat/action path.
  const handoff=/^(?:check|validate|inspect|review|show(?: me)?) (?:the |our |my )?(?:latest |saved )?(?:(jesse|gale)['’]s )?(moho|blender)?\s*(?:rig |scene |asset )?(?:handoff|manifest)(?: file| csv)?$/.exec(q);
  if(handoff&&(handoff[1]||handoff[2])){
    const employee=handoff[1]|| (handoff[2]==='moho'?'jesse':'gale');
    if(handoff[2]&&((employee==='jesse')!==(handoff[2]==='moho')))return null;
    return {kind:'files',employee:employee==='jesse'?'Jesse':'Gale',handoff:true,preview:true};
  }
  // A decision brief needs only the ledger and project index. Leave commands
  // and hypothetical questions to the existing action and conversation paths.
  if(/^(?:what(?:['’]s| is) (?:next(?: for (?:us|rovor))?|blocking (?:us|the team|the workforce))|what (?:needs|requires) (?:my|our) (?:attention|review|approval)|(?:show(?: me)?|give me) (?:the |my |our |a |an )?(?:daily |executive |morning )?brief(?:ing)?|what should (?:i|we) (?:review|prioritize|focus on))(?: today| now| right now| first)?$/.test(q))return {kind:'overview',decisions:true};
  const addressed=/^(?:(?:hey|hi|hello)\s+)?(walter|mike|jane|jesse|gale|gus|saul|hank)(?:\s*[:,]\s*|\s+)(.+)$/.exec(q);
  if(/^(?:when was the last employee source improvement deployed|how long since employees last deployed an improvement|what was the longest gap between employee deployments)$/.test(q))return {kind:'continuity'};
  if(addressed){
    const employee=addressed[1][0].toUpperCase()+addressed[1].slice(1);
    const question=addressed[2].replace(/^please\s+/,'');
    if(/^(?:what (?:are|were) you (?:working on|doing)|what (?:is|was) your (?:current|latest) (?:task|assignment|status)|how (?:is|are) your (?:work|tasks|assignments) (?:going|progressing)|(?:show|check)(?: me)? your (?:status|current (?:task|assignment|work)))(?: (?:right )?now| today)?$/.test(question))
      return {kind:'workforce',employee};
    if(/^(?:what (?:did|have) you (?:finish(?:ed)?|complete(?:d)?|produce(?:d)?|deliver(?:ed)?|accomplish(?:ed)?)|what have you done)(?: today| so far| recently)?$/.test(question))
      return {kind:'files',employee,preview:true,full:false};
    if(/^(?:show(?: me)?|read|give me|what (?:is|was)|what's) your (?:(?:full|entire) )?(?:latest |last |most recent )?(?:result|output|deliverable|artifact|work|file)$/.test(question))
      return {kind:'files',employee,preview:true,full:/\b(?:full|entire)\b/.test(question)};
    if(/^(?:show(?: me)?|list|give me) your (?:saved )?(?:results|outputs|deliverables|artifacts|files)$/.test(question))
      return {kind:'files',employee,preview:false,full:false};
    if(/^(?:why (?:are|aren't|aren’t) you (?:idle|stopped|not working|not running|working|running)|why (?:have|haven't|haven’t) you (?:done nothing|done anything))(?: (?:right )?now)?$/.test(question)&&!/^why are you (?:working|running)$/.test(question))
      return {kind:'workforce',employee,diagnose:true};
  }
  if(/^(?:show|open|view) (?:the |my |our )?(?:rovor )?(?:project )?website (?:preview|draft)$/.test(q))return {kind:'website-preview'};
  const sound=/^(?:show(?: me)?|open|play|listen to|find|download) (?:my |our |the )?(?:(latest|last|newest|most recent) )?(?:original |saved )?(soundtrack|soundtracks|background music|audio tracks?)$/.exec(q);
  if(sound)return {kind:'files',query:sound[2]==='background music'?'original background music':'original soundtrack',ready:true,preview:true,...(sound[1]?{latest:true}:{})};
  const savedVoice=/^(?:show(?: me)?|open|play|listen to|find|download) (?:my |our |the )?(?:(latest|last|newest|most recent) )?(?:original |saved |brand )?(?:narration|voiceover|voice over|voice track)$/.exec(q);
  if(savedVoice)return {kind:'files',query:'narration',ready:true,preview:true,...(savedVoice[1]?{latest:true}:{})};
  if(/^(?:show(?: me)?|open|view|find|download|retrieve) (?:my |our |the )?(?:rovor )?service[- ]fit(?: and project discovery)? guide$/.test(q))return {kind:'files',query:'service fit and project discovery guide',ready:true,preview:true};
  // Explicit retrieval only. Use the same ready view as Files.
  if(/^(?:(?:show(?: me)?|list|open|find|give me) (?:my |our |the |all )?(?:latest )?(?:finished|ready|completed) (?:work|files|results|deliverables)|what(?:'s| is) ready(?: to (?:open|download|review))?|what (?:can i|can we) download)$/.test(q))
    return {kind:'files',ready:true};
  // Use the same verified media player for conversational retrieval. Only
  // singular saved-output references and explicit latest requests qualify;
  // editing, generation, vague pronouns and hypothetical questions do not.
  const naturalVideo=/^(?:show(?: me)?|open|watch|play|view|find|see|download|(?:let me|(?:can|could|may) i|to) (?:see|watch|play|view|open)|where(?:['’]s| is| can i (?:find|watch|see))) (?:the |our |my |your )?(?:(latest|last|newest|most recent) )?(?:(?:saved|finished|completed) )?(?:video|animation|clip|motion clip|video clip)(?: ((?:you|we|rovor) (?:have |just |have just )?(?:made|created|finished|produced|completed|rendered)(?: for (?:me|us))?))?(?:,? please)?$/.exec(q);
  if(/^(?:play|watch|show(?: me)?|open|view|find|download) (?:the |our |my )?(?:saved )?(?:rovor(?: digital)? )?commercial(?: video)?$/.test(q))return {kind:'files',query:'rovor digital connected presence commercial',videos:true,latest:true};
  if(naturalVideo&&(naturalVideo[1]||naturalVideo[2]||/\b(?:saved|finished|completed) (?:video|animation|clip|motion clip|video clip)\b/.test(q)))return {kind:'files',query:'motion clip',videos:true,latest:true};
  if(/^(?:show(?: me)?|open|watch|play|view|find) (?:my |our |the )?(?:latest|last|newest|most recent) (?:saved |finished )?(?:video|animation|clip|motion clip)$/.test(q))
    return {kind:'files',query:'motion clip',videos:true,latest:true};
  if(/^(?:(?:show(?: me)?|list|open|watch|play|view|find) (?:my |our |the |all )?(?:saved |finished |completed )?(?:videos|video clips|animations)|(?:what|which) (?:saved )?videos (?:have we made|have you made|do we have))$/.test(q))
    return {kind:'files',query:'motion clip',videos:true};
  if(/^(?:show(?: me)?|open|play|watch|view|find|download) (?:my |our |the )?(?:saved )?(?:portrait|vertical) (?:product )?(?:animation|video|motion clip)$/.test(q))return {kind:'files',query:'portrait blender product motion clip',videos:true};
  const video=/^(?:show(?: me)?|open|play|watch|view|find|download) (?:my |our |the )?(?:saved |original )?(product|(?:rovor )?(?:logo|brand)) (?:animation|video|motion clip)$/.exec(q);
  // A brand motion archive already has an explicit original download route.
  if(video&&!(q.startsWith('download ')&&/\bbrand motion clip$/.test(q)))return {kind:'files',query:video[1]==='product'?'product motion clip':'brand motion clip',videos:true};
  // Explicit retrieval of the real saved studio version, never creation or editing.
  if(/^(?:play|show(?: me)?|open|watch|view|find|download) (?:the |my |our )?(?:latest|last|newest|most recent) (?:rovor )?(?:logo (?:video|animation|motion clip)|studio motion ident)$/.test(q))
    return {kind:'files',query:'studio motion ident',videos:true,latest:true};
  if(/^(?:play|show(?: me)?|open|watch|view|find|download) (?:the |my |our )?revised (?:rovor )?studio motion ident$/.test(q))
    return {kind:'files',query:'revised rovor studio motion ident',videos:true,latest:true};
  // Retrieve an existing named artifact instead of asking the model to
  // recreate it. Only explicit read/open/download phrasing; edits and general
  // questions continue through normal intent routing.
  const lookup=/^(?:show(?: me)?|find|open|download|retrieve) (?:my |our |the )?(?:latest |saved |original )?(?:(?:file|deliverable|artifact|archive) (?:named|called|for|about) (.+)|(.+?) (?:file|deliverable|artifact|archive)|((?:[a-z0-9 -]+ )?(?:portfolio|motion clip|vector kit|raster kit|website starter kit|compositing handoff|blender scene)))$/.exec(q);
  if(lookup){
    const query=(lookup[1]||lookup[2]||lookup[3]).trim();
    if(query.length>=3&&query.length<=80&&!/^(?:a|an|new|latest|last|saved|original|my|our|the|your|all|every|recent|private|public|source|current|full|entire)$/.test(query)&&!/[^\x20-\x7e]/.test(query))
      return {kind:'files',query,preview:true};
  }
  // A narrow refresh-timing question is an authenticated GET, never a refresh command.
  if(/^(?:when (?:was|were|did|will|is|are) (?:my |our |the )?(?:(?:hosted|provider|omniroute|vps) )?(?:api )?(?:usage|allowances?|quotas?)(?: (?:last|next))? (?:refresh(?:ed)?|update(?:d)?|read)(?: again)?|when (?:is|was) (?:the )?(?:last|next) (?:(?:hosted|provider|omniroute|vps) )?(?:api )?(?:usage|allowance|quota) refresh)$/.test(q))return {kind:'capacity',refreshStatus:true};
  // These immediate follow-ups ask for actual work, not new inference.
  if(/^(?:revisions? for what|what revisions?(?: (?:are|is) (?:walter|the workforce|they|you) (?:handling|doing|working on))?|what (?:is|are) (?:walter|the workforce|the workers|the employees) (?:revising|correcting))$/.test(q))return {kind:'workforce',revisionStatus:true};
  const idle=q.match(/^why (is|are|has|have|isn['’]t|aren['’]t|hasn['’]t|haven['’]t) (?:my |our |the )?(workforce|workers|employees|walter|mike|jane|jesse|gale|gus|saul|hank|nobody|they) (idle|stopped(?: working)?|not working|not running|not doing (?:anything|work)|not assigning (?:itself )?(?:tasks|work)|doing nothing|working|running|doing anything|done anything)(?: (?:right )?now)?$/);
  if(idle&&(idle[2]!=='they'||['overview','workforce'].includes(previous))&&
     (/n['’]t$/.test(idle[1])||idle[2]==='nobody'||/^(?:idle|stopped|not|doing nothing)/.test(idle[3]))){
    const employee=/^(?:walter|mike|jane|jesse|gale|gus|saul|hank)$/.test(idle[2])?idle[2][0].toUpperCase()+idle[2].slice(1):null;
    return {kind:'workforce',diagnose:true,employee};
  }
  const status=/^(?:where (?:are|were|we|we're) (?:we |things )?at|where we at|where are we now|how far (?:are we|along (?:are we))|what (?:have we (?:got|done|finished|accomplished)|do we (?:have|got)|we got|has been (?:done|completed)|is (?:the |our )?(?:current |latest )?(?:status|progress)|(?:are|is) (?:we|things) (?:doing|going)|(?:is|what's) (?:happening|going on))|what's (?:the |our )?(?:current |latest )?(?:status|progress)|(?:current |latest |last )?(?:status|progress|report)|how (?:are we doing|is (?:it|everything|rovor) going)|what got done)(?: (?:right )?now| today| so far| on rovor)?$/;
  if(/^(?:what (?:do )?we got|where (?:are )?we at) rn$/.test(q)||/^(?:how many changes are awaiting publication|how many employee improvements are waiting to deploy)$/.test(q)||status.test(q)||/^(?:where are we|where do we stand|what are we working on|what's going on|what's new|what did we get done|what did we accomplish|how's (?:the )?progress|update me|give me an update)$/.test(q))return {kind:'overview'};
  if(/^(?:explain|write|draft|design|implement|assign|give (?!me)|have (?!we|i)|ask|tell (?!me)|fix|edit|update|create|research|compare|open|manage|view|navigate)\b/.test(q)&&!/^open router (?:models?|usage|quotas?|allowances?|capacity|rate limits?)$/.test(q))return null;
  if(/^(?:what (?:about|else)|and (?:the|our|my)?)\b/.test(q)||/^(?:what about|and)\s+/.test(q)){
    if(!['overview','projects','workforce','providers','files','github','capacity','artwork'].includes(previous))return null;
  }
  // Restrict these to questions or read/list requests about real HUD data.
  // Generic coding/educational prompts (e.g. "how do I build a queue?")
  // remain regular chat.
  // Definitions and comparisons are ordinary conversation. An incidental
  // noun in "What is a project brief?" must not open the private ledger.
  if(/^(?:what(?: is|['’]s) (?:a|an) |what(?: is|['’]s) the difference between |what does (?:a|an) .+ mean$|how (?:does|do) (?:a|an) )/.test(q)&&
    !/\b(?:my|our|your|rovor|currently|right now|in this workspace)\b/.test(q))return null;
  // Asking for wording is ordinary conversation even when the copy mentions
  // real files, employees, projects or providers. Do not substitute a private
  // status report just because those nouns occur in the example.
  if(/^(?:what (?:is|would be|would make)|what's|give me|suggest|recommend) (?:a|an|one) (?:[a-z0-9-]+[, ]+){0,5}(?:sentence|line|phrase|wording|caption|tagline|headline|message|email|text|follow-up|draft|reply|description|copy)\b/.test(q))return null;
  if(/^(?:(?:what (?:is|would be)|what's) (?:a|the) (?:good|best|better|simple|practical|effective) way to|what are (?:the )?(?:benefits|pros and cons|advantages|disadvantages) of)\b/.test(q))return null;
  const read=/^(?:what|where|which|who|how (?:many|much|is|are|far)|is|are|do (?:we|i)|have (?:we|i)|show|list|check|tell me|give me|and)\b/.test(q)||
    /^read (?:(?:my |our |the )?(?:(?:full|entire) )?(?:latest|last|most recent) (?:(?:saved|workforce|employee) )?|(?:walter|mike|jane|jesse|gale|gus|saul|hank)(?:['’]s)? (?:(?:full|entire) )?(?:latest |last )?)(?:result|output|deliverable|artifact|work|file)$/.test(q);
  const namedModels=/^(?:(?:google ?)?gemini|groq|open ?router|cloudflare(?: workers ai| ai)?|mistral|nvidia|cohere|samba ?nova|hugging ?face|bazaar ?link|kilo(?: gateway)?|requesty|cl[oō]d(?:free)?|orca ?router) models?$/.test(q);
  const bare=/^(?:(?:my|our|the) )?(?:projects?|milestones?|deadlines?|employees?|workers?|workforce|tasks?|jobs?|reviews?|queue|providers?|models?|usage|quotas?|capacity|allowances?|files?|documents?|deliverables?|artifacts?)$/.test(q)||namedModels;
  const bareCapacity=/^(?:(?:my|our|the) )?(?:(?:(?:google ?)?gemini|groq|open ?router|cloudflare(?: workers ai| ai)?|mistral|nvidia|cohere|samba ?nova|hugging ?face|bazaar ?link|kilo gateway|kilo|requesty|cl[oō]d(?:free)?|orca ?router) )?(?:api )?(?:usage|quotas?|allowances?|capacity|rate limits?)$/.test(q);
  const artTopic=/\b(?:artworks?|brand concepts?|concept images?|generated images?|generated art|image reviews?|image generation status|generated photos?)\b/.test(q)||/\b(?:images?|photos?)\b.*\b(?:generated|made|created|saved|reviewed|shortlisted)\b/.test(q);
  const artRead=artTopic&&(read||/^(?:my |our |the )?artwork$/.test(q)||/^why (?:was|were|did|is|are)\b/.test(q))||previous==='artwork'&&/^(?:why (?:was it|were they) rejected|what (?:did|does) (?:the )?review (?:say|mean)|(?:show me|and) (?:the )?(?:latest|last) one)$/.test(q);
  if(!read&&!bare&&!bareCapacity&&!artRead&&!/^(?:github|repo(?:sitory)?|main branch) (?:status|progress|changes|commits|activity)$/.test(q))return null;
  if(/\b(?:how does|how do i|in general|tutorial|example|sample|recommend|should i|would you recommend|explain)\b/.test(q)||/^what (?:is (?:a|an)|are) (?:ai )?(?:models?|providers?|projects?|employees?|files?|documents?|workforce|tasks?|queues?)$/.test(q))return null;
  // Named providers and words like "tasks" or "files" do not imply a HUD
  // read. General capability and instructional questions use normal chat.
  if(/\b(?:supports?|supporting|capable of|function calling|tool calling|context window|architecture|parameters?|fine[- ]tun(?:e|ing)|for beginners|for a new (?:employee|project)|in python|in javascript|in typescript|in react|on linux|on windows|good (?:tasks|projects|models|providers)|how to|skills? for)\b/.test(q)&&
     !/\b(?:my|our) (?:current|live|saved|remaining|active)|(?:currently|right now) (?:in|on) (?:my|our|the) (?:hud|workspace)|rovor (?:hud|workspace)\b/.test(q))return null;
  // Read the saved GitHub-main checkpoint; never interpret a repository
  // edit instruction or generic Git question as a private status request.
  if(/\b(?:github|repo(?:sitory)?|main branch|pull requests?|commits?|ci runs?)\b/.test(q)&&
     /\b(?:status|progress|changes?|changed|updates?|updated|commits?|latest|recent|merged|made|done|working|fail(?:ed|ures?)?|passed|open|what about|and)\b/.test(q)&&
     !/\b(?:how to|best|better|recommend|compare|which should|what is (?:a|an))\b/.test(q)&&!/^what are (?:pull requests?|commits?|ci runs?)$/.test(q))return {kind:'github'};
  if(artRead&&!/^what is (?:artwork|concept art)$/.test(q)&&!/\b(?:best model|which model|how to|compare|recommend a model)\b/.test(q))return {kind:'artwork',latest:/\b(?:latest|last|newest|most recent)\b/.test(q)};
  // Quota questions need the verified account readings, not a model list
  // or inferred capacity. Reuse the Connection Center validators below.
  const quotaTerm=/\b(?:quota(?:s)?|usage|allowance(?:s)?|free capacity|rate limits?|(?:tokens?|requests?|credits?|neurons?) (?:(?:are|is|do we have|do i have|we have|i have) )?(?:left|remaining|used|available)|(?:how many|how much) (?:free )?(?:tokens?|requests?|credits?|neurons?))\b/;
  if((quotaTerm.test(q)||bareCapacity||/^(?:what about|and)\s+/.test(q)&&previous==='capacity')&&
     !/\b(?:best|better|recommend|compare|meaning|what is (?:a|an)|how does|why)\b/.test(q)){
    return {kind:'capacity',providers:capacityProviderIds(q)};
  }
  if(namedModels){const provider=capacityProviderIds(q)?.[0];if(provider)return {kind:'providers',provider:provider==='cloudflare'?'cloudflare-ai':provider};}
  if(/^(?:how many free routes are selectable|which free routes are available)$/.test(q))return {kind:'providers'};
  // A named employee's saved deliverables are actual private files, not a
  // generic workforce status or a new task. Follow-up names keep the file context.
  const resultEmployee=q.match(/\b(walter|mike|jane|jesse|gale|gus|saul|hank)\b/)?.[1];
  const fullResult=/^(?:show|read|give me)\b/.test(q)&&/\b(?:full|entire)\b/.test(q);
  if(/^(?:show(?: me)?|read|give me|what (?:is|was)|what's) (?:my |our |the )?(?:(?:full|entire) )?(?:latest|last|most recent) (?:(?:saved|workforce|employee) )?(?:result|output|deliverable|artifact|work)$/.test(q))
    return {kind:'files',preview:true,full:fullResult};
  const finishedQuestion=/^what (?:did|has) (?:walter|mike|jane|jesse|gale|gus|saul|hank) (?:finish(?:ed)?|complete(?:d)?|produce(?:d)?|deliver(?:ed)?)$/.test(q);
  if(resultEmployee&&(finishedQuestion||/\b(?:files?|documents?|deliverables?|artifacts?|outputs?|results?|receipts?|produced|delivered|completed)\b/.test(q)||
     /^(?:show|list|read|give me)\b.*\bwork\b/.test(q)||previous==='files'&&/^(?:and|what about)\b/.test(q))){
    return {kind:'files',employee:resultEmployee[0].toUpperCase()+resultEmployee.slice(1),preview:/\b(?:latest|last|show|read|what did|what has)\b/.test(q)||fullResult,full:fullResult};
  }
  if(/\b(?:projects?|milestones?|deadlines?)\b/.test(q))return {kind:'projects'};
  if(/\b(?:employees?|workers?|workforce|tasks?|jobs?|reviews?|queue)\b/.test(q)||/\b(?:walter|mike|jane|jesse|gale|gus|saul|hank)\b/.test(q)){
    const employee=q.match(/\b(walter|mike|jane|jesse|gale|gus|saul|hank)\b/)?.[1];
    return {kind:'workforce',employee:employee?employee[0].toUpperCase()+employee.slice(1):null};
  }
  if(/\b(?:providers?|omniroute|models?|usage|quotas?|tokens? (?:left|remaining)|requests? (?:left|remaining)|groq|gemini|openrouter|cloudflare|mistral|nvidia|huggingface|cohere|sambanova|bazaarlink|kilo|requesty|orca ?router|cl[oō]d(?:free)?)\b/.test(q)){
    if(/\b(?:best|better|recommend|difference between|compare|meaning|choose|which model should)\b/.test(q))return null;
    const named=capacityProviderIds(q);
    return {kind:'providers',...(named?.length===1?{provider:named[0]==='cloudflare'?'cloudflare-ai':named[0]}:{})};
  }
  if(/\b(?:files?|documents?|deliverables?|artifacts?)\b/.test(q))return {kind:'files'};
  if(/\b(?:status|progress)\b/.test(q)&&/\b(?:hud|rovor|workflow|project)\b/.test(q))return {kind:'overview'};
  return null;
}
