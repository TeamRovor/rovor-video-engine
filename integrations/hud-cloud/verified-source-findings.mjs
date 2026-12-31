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
  }
]);
