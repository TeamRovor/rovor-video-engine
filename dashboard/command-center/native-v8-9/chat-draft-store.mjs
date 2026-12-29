// Unsent text is device-local, not part of a model context or cloud archive.
// Keep one small per-conversation map; do not serialize chat history on input.
export const LOCAL_DRAFT_KEY='rovor_chat_unsent_drafts_v1';
const ID=/^[a-f0-9-]{36}$/i,MAX=20000,COUNT=16,DEBOUNCE_MS=600,CHECKPOINT_MS=2000;
const sensitive=s=>/\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{30,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|bearer\s+[A-Za-z0-9._-]{12,}|(?:api.?key|password|bearer|secret|private key)\s*[:=]\s*\S{8,})/i.test(s);
const valid=(id,text)=>typeof id==='string'&&ID.test(id)&&typeof text==='string'&&text.length<=MAX&&!sensitive(text);
export function createChatDraftStore(storage,{setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let map=new Map(),volatile=new Map(),timer=null,checkpoint=null,dirty=false,failed=!storage,warning='',hasText=false;
 // Track only edits made by this tab. A delayed flush must not replace
 // unrelated drafts or resurrect text cleared by a different window.
 const pending=new Set(),pruned=new Map();
 const read=()=>{
  const saved=new Map(),raw=storage?.getItem(LOCAL_DRAFT_KEY);
  let rows;
  try{rows=JSON.parse(raw||'[]');}catch{return saved;}
  if(Array.isArray(rows))for(const x of rows.slice(0,COUNT))if(Array.isArray(x)&&x.length===2&&valid(...x)&&x[1])saved.set(...x);
  return saved;
 };
 try{map=read();}catch{failed=true;}
 const flush=()=>{
  if(timer!==null){clearTimer(timer);timer=null;}
  if(checkpoint!==null){clearTimer(checkpoint);checkpoint=null;}
  if(!dirty)return !failed;
  try{
   const saved=read();
   for(const [key,prior] of pruned)if(saved.get(key)===prior)saved.delete(key);
   for(const key of pending){
    if(map.has(key))saved.set(key,map.get(key));
    else saved.delete(key);
   }
   // A stale tab may know a different set of conversations. Never evict
   // unrelated drafts to make space for this tab.
   if(saved.size>COUNT)throw Error('draft_capacity');
   storage.setItem(LOCAL_DRAFT_KEY,JSON.stringify([...saved]));
   pending.clear();pruned.clear();dirty=false;failed=false;return true;
  }
  catch{failed=true;return false;}
 };
 function stage(id,text,sessionIds){
  warning='';hasText=typeof text==='string'&&text.length>0;
  const allowed=new Set((Array.isArray(sessionIds)?sessionIds:[]).slice(0,COUNT));
  let changed=false;
  for(const key of map.keys())if(!allowed.has(key)){pruned.set(key,map.get(key));map.delete(key);pending.delete(key);changed=true;}
  for(const key of volatile.keys())if(!allowed.has(key))volatile.delete(key);
  if(!valid(id,text)){
   if(typeof text==='string'&&text){
    warning=sensitive(text)?'Credential-like draft stays only in this open browser session.':'This draft is too large to save locally.';
    if(ID.test(id)&&allowed.has(id))volatile.set(id,text);
   }
   if(map.delete(id)){pending.add(id);changed=true;}
  }else{
   volatile.delete(id);
   if(text){if(map.get(id)!==text){map.set(id,text);pending.add(id);changed=true;}}
   else if(map.delete(id)){pending.add(id);changed=true;}
  }
  if(changed){
   dirty=true;
   if(timer!==null)clearTimer(timer);
   timer=setTimer(flush,DEBOUNCE_MS);
   // A mobile tab can be killed without pagehide. Continuous typing must
   // not defer its first persistence indefinitely; keep one bounded timer.
   if(checkpoint===null)checkpoint=setTimer(flush,CHECKPOINT_MS);
  }
  return warning;
 }
 return {get:id=>volatile.get(id)??map.get(id)??'',stage,flush,notice:()=>warning||(failed&&hasText?'Unsent draft is not saving on this device. Copy it before leaving.':'')};
}
