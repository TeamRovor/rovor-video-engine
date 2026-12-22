/**
 * Operator Atlas, transport-agnostic. Accept only the normalized, authenticated
 * home usage view from the existing adapter, never fetch or dispatch here.
 * A line encodes observed request volume, NOT a provider connection, entitlement
 * or real-time inference. Nulls stay null; zero is a reported zero.
 */
export const PROVIDERS = Object.freeze([
  ['gemini','Gemini'], ['groq','Groq'], ['nvidia','NVIDIA'],
  ['mistral','Mistral'], ['cloudflare','Cloudflare'], ['openrouter','OpenRouter'],
  ['cohere','Cohere'], ['sambanova','SambaNova'], ['huggingface','Hugging Face']
].map(([id,label])=>Object.freeze({id,label})));
const MAX_AGE_MS=90000;
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
const byId=new Map(PROVIDERS.map(p=>[p.id,p]));
const unknown=()=>({fresh:false,coverage:'unknown',source:null,observedAt:null,attempts:null,successes:null,active:null,reported:0,
  rows:PROVIDERS.map(p=>({...p,configured:null,attempts:null,successes:null,tokens:null,limits:[],share:null,state:'unknown'}))});

/** Input shape matches readHomeUsage()'s output after its source validation. */
export function deriveAtlas(report,now=Date.now()){
  if(!report||!Number.isFinite(now)||!Number.isFinite(report.observed_at)||
     report.observed_at>now+5000||now-report.observed_at>MAX_AGE_MS||
     !['complete','partial'].includes(report.coverage)||
     !Array.isArray(report.providers)||report.providers.length!==PROVIDERS.length)return unknown();
  const seen=new Map();
  for(const row of report.providers){
    if(!row||!byId.has(row.id)||seen.has(row.id)||typeof row.configured!=='boolean'||
       !validCount(row.attempts)||!validCount(row.successes)||row.successes>row.attempts)return unknown();
    seen.set(row.id,row);
  }
  const attempts=[...seen.values()].reduce((n,p)=>n+p.attempts,0);
  const successes=[...seen.values()].reduce((n,p)=>n+p.successes,0);
  const active=[...seen.values()].filter(p=>p.attempts>0).length;
  return {fresh:true,coverage:report.coverage,source:'normalized_observed_log',observedAt:report.observed_at,attempts,successes,active,reported:9,
    rows:PROVIDERS.map(p=>{
      const observed=seen.get(p.id);
      return {...p,configured:observed.configured,attempts:observed.attempts,successes:observed.successes,
        tokens:null,limits:[],share:report.coverage==='complete'&&attempts>0?observed.attempts/attempts:null,
        state:observed.attempts===0?'zero':'recorded'};
    })};
}
// Exact contract of the authenticated hosted-only usage endpoint.
// Missing connections remain null even when another provider has measured zero.
const limitUnits={groq:{requests_per_day:'Requests / day',tokens_per_minute:'Tokens / minute'},
  cloudflare:{neurons:'Estimated neurons / day'},mistral:{'API Budget':'API budget'}};
export function deriveHostedAtlas(report,now=Date.now()){
  if(report?.source!=='hosted_omniroute_saved_usage'||report.window!=='retained_current_connections'||
     report.connection_checks_excluded!==true||!Number.isSafeInteger(report.observed_at)||
     report.observed_at<1e12||report.observed_at>now+60000||
     !Array.isArray(report.providers)||report.providers.length<1||report.providers.length>9)return unknown();
  const seen=new Map();
  for(const p of report.providers){
    const id=p?.provider==='cloudflare-ai'?'cloudflare':p?.provider;
    if(!byId.has(id)||seen.has(id)||![p.calls,p.ok,p.tokens].every(validCount)||p.ok>p.calls||
       !Array.isArray(p.limits)||p.limits.length>2)return unknown();
    const limits=[],keys=new Set();
    for(const q of p.limits){
      if(!Object.hasOwn(limitUnits[id]||{},q?.key)||keys.has(q.key)||
         ![q.used,q.total,q.left].every(n=>Number.isFinite(n)&&n>=0&&n<1e15)||q.total===0||q.left>q.total||
         (q.key==='API Budget'?!/^[A-Z]{3}$/.test(q.currency||''):q.currency!==null)||
         (q.reset!==null&&(!Number.isSafeInteger(q.reset)||q.reset<0||q.reset>8640000000000000)))return unknown();
      keys.add(q.key);limits.push({label:limitUnits[id][q.key],used:q.used,total:q.total,left:q.left,
        currency:q.currency,reset:q.reset,expired:q.reset!==null&&q.reset<=now});
    }
    seen.set(id,{attempts:p.calls,successes:p.ok,tokens:p.tokens,limits});
  }
  const sum=key=>[...seen.values()].reduce((n,p)=>n+p[key],0);
  const attempts=sum('attempts'),successes=sum('successes'),reported=seen.size;
  const fresh=now-report.observed_at<=900000;
  return {fresh,coverage:reported===9?'complete':'partial',source:report.source,observedAt:report.observed_at,
    attempts,successes,active:[...seen.values()].filter(p=>p.attempts>0).length,reported,
    rows:PROVIDERS.map(p=>{
      const item=seen.get(p.id);
      return {...p,configured:null,attempts:item?.attempts??null,successes:item?.successes??null,
        tokens:item?.tokens??null,limits:item?.limits??[],share:reported===9&&attempts>0?item.attempts/attempts:null,
        state:!item?'unknown':item.attempts===0?'zero':'recorded'};
    })};
}
export function atlasProvider(model,id){
  return model.rows.find(p=>p.id===id)||model.rows[0]||null;
}
export function edgeWidth(row,model){
  if(row.attempts===null||row.attempts===0)return 1;
  // Absolute capped scale; independent of view selection; labels show exact values.
  // On partial coverage the thickness still represents each measured count,
  // but no percentage of the total is claimed.
  return 1+Math.min(5,Math.log2(1+row.attempts)/1.7);
}
export const showCount=value=>value===null?'—':value.toLocaleString('en-US');
const stateText=row=>row.state==='unknown'?'No reported evidence':row.state==='zero'?'0 logged calls':'Logged activity';
const areaNames=['gemini','groq','nvidia','mistral','cloudflare','openrouter','cohere','sambanova','huggingface'];
export function nodePosition(index){
  const angle=(-90+index*360/areaNames.length)*Math.PI/180;
  return {x:50+40*Math.cos(angle),y:50+38*Math.sin(angle)};
}

function element(doc,tag,className='',text=''){
  const node=doc.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;
}
function svgNode(doc,tag,attrs={}){
  const node=doc.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
  return node;
}
/** Stable button nodes; update text/line properties only, preserving focus. */
export function mountAtlas(root,{inspector=null,onSelect=()=>{},onInspect=()=>{},now=()=>Date.now()}={}){
  if(!root?.ownerDocument)throw Error('atlas root required');
  const doc=root.ownerDocument;
  root.replaceChildren();
  const title=element(doc,'div','ma-heading');
  const headingText=element(doc,'div','ma-heading-text');
  headingText.append(element(doc,'span','ma-kicker','NETWORK / CALL LOG'),element(doc,'h2','','Provider activity'));
  const freshness=element(doc,'span','ma-freshness','No fresh evidence');
  freshness.setAttribute('role','status');
  title.append(headingText,freshness);
  const plot=element(doc,'div','ma-plot');plot.setAttribute('role','group');plot.setAttribute('aria-label','Select a provider: recorded requests, not route connectivity or quota');
  const svg=svgNode(doc,'svg',{viewBox:'0 0 1000 700',preserveAspectRatio:'none','aria-hidden':'true',class:'ma-edges'});
  const paths=svgNode(doc,'g',{class:'ma-lines'});
  svg.append(paths);
  const lines=new Map(),nodes=new Map(),listNodes=new Map();
  for(let i=0;i<PROVIDERS.length;i++){
    const p=PROVIDERS[i],point=nodePosition(i);
    const edge=svgNode(doc,'line',{x1:500,y1:350,x2:point.x*10,y2:point.y*7,stroke:'currentColor','stroke-width':1,'vector-effect':'non-scaling-stroke','stroke-dasharray':'4 7'});
    paths.append(edge);lines.set(p.id,edge);
  }
  plot.append(svg);
  const hub=element(doc,'div','ma-hub');
  hub.append(element(doc,'span','ma-hub-kicker','ROVOR NETWORK'),element(doc,'strong','ma-hub-value','—'),element(doc,'span','ma-hub-label','With logged calls'));
  plot.append(hub);
  const list=element(doc,'div','ma-list');list.setAttribute('role','group');list.setAttribute('aria-label','Provider activity list');
  for(let i=0;i<PROVIDERS.length;i++){
    const p=PROVIDERS[i],point=nodePosition(i);
    const button=element(doc,'button','ma-node');button.type='button';
    button.style.setProperty('--ma-x',point.x+'%');button.style.setProperty('--ma-y',point.y+'%');
    const name=element(doc,'span','ma-node-name',p.label),count=element(doc,'strong','ma-node-count','—');
    button.append(name,count);button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>select(p.id));
    plot.append(button);nodes.set(p.id,{button,count});
    const row=element(doc,'button','ma-row');row.type='button';row.append(element(doc,'span','ma-row-name',p.label));
    const status=element(doc,'small','ma-row-status','No fresh evidence'),amount=element(doc,'strong','ma-row-count','—');
    const allowance=element(doc,'small','ma-row-allowance','Allowance unknown');row.append(status,amount,allowance);row.setAttribute('aria-pressed','false');row.addEventListener('click',()=>select(p.id));list.append(row);listNodes.set(p.id,{row,status,amount,allowance});
  }
  const legend=element(doc,'p','ma-legend','Lines represent recorded model calls, not reachability, quota or live execution. — means unknown.');
  root.append(title,plot,legend,list);
  let current=unknown(),selected=PROVIDERS[0].id;
  let details=null;
  if(inspector){
    inspector.replaceChildren();const description=element(doc,'div','ma-inspector-body');
    const provider=element(doc,'h2','ma-inspector-title','Gemini');
    const state=element(doc,'p','ma-inspector-state','No fresh evidence');
    const stats=element(doc,'div','ma-inspector-stats');
    const stat=(label)=>{const n=element(doc,'div','ma-stat');const value=element(doc,'strong','','—');n.append(element(doc,'span','',label),value);stats.append(n);return value;};
    const attempts=stat('Logged calls'),successes=stat('Logged successes'),rate=stat('Logged success rate'),tokens=stat('Recorded tokens'),share=stat('Share of calls');
    const allowances=element(doc,'div','ma-allowances');
    const source=element(doc,'p','ma-inspector-source','Current source unavailable.');
    const inspection=element(doc,'button','ma-inspector-open','View provider report');inspection.type='button';
    inspection.addEventListener('click',()=>onInspect(selected));
    description.append(provider,state,stats,allowances,source,inspection);inspector.append(description);
    details={provider,state,attempts,successes,rate,tokens,share,allowances,source,inspection};
  }
  function paint(){
    freshness.textContent=current.observedAt?(current.fresh?'Recorded log':'Saved log · dated')+' · '+current.reported+'/9 reported':'No reported evidence';
    freshness.dataset.state=current.fresh?'fresh':current.observedAt?'dated':'unknown';
    hub.querySelector('.ma-hub-value').textContent=current.active===null?'—':current.active+'/9';
    for(const row of current.rows){
      const node=nodes.get(row.id),entry=listNodes.get(row.id),edge=lines.get(row.id),isSelected=row.id===selected;
      for(const b of [node.button,entry.row]){b.dataset.state=row.state;b.setAttribute('aria-pressed',String(isSelected));
        b.setAttribute('aria-label',row.label+', '+(row.attempts===null?'unknown logged calls':showCount(row.attempts)+' logged calls')+', show details');}
      node.count.textContent=showCount(row.attempts);entry.amount.textContent=showCount(row.attempts);entry.status.textContent=stateText(row);
      entry.allowance.textContent=row.limits.length?row.limits.map(q=>(!current.fresh||q.expired?'Dated: ':'')+q.left.toLocaleString('en-US',{maximumFractionDigits:2})+' / '+q.total.toLocaleString('en-US',{maximumFractionDigits:2})+' '+q.label+(q.currency?' '+q.currency:'')+' left').join(' · '):'Allowance unknown';
      edge.dataset.state=row.state;edge.dataset.selected=String(isSelected);edge.setAttribute('stroke-width',edgeWidth(row,current));
      edge.setAttribute('stroke-dasharray',row.state==='unknown'?'4 7':row.state==='zero'?'2 9':'none');
    }
    if(details){
      const row=atlasProvider(current,selected);
      details.provider.textContent=row.label;
      details.state.textContent=stateText(row)+(row.configured===null?'':row.configured?' · configured in snapshot':' · unconfigured in snapshot');
      details.attempts.textContent=showCount(row.attempts);details.successes.textContent=showCount(row.successes);details.tokens.textContent=showCount(row.tokens);
      details.rate.textContent=row.attempts>0?(row.successes/row.attempts*100).toFixed(1)+'%':'—';
      details.share.textContent=row.share===null?'—':(row.share*100).toFixed(1)+'%';
      details.allowances.replaceChildren();
      if(!row.limits.length)details.allowances.append(element(doc,'p','ma-limit-unknown','Account allowance unavailable'));
      for(const q of row.limits){
        const wrap=element(doc,'div','ma-limit'),title=element(doc,'span','ma-limit-label',q.label);
        const num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
        const value=element(doc,'strong','ma-limit-value',num(q.left)+' / '+num(q.total)+(q.currency?' '+q.currency:'')+' left');
        const meter=element(doc,'meter','ma-limit-meter');meter.min=0;meter.max=q.total;meter.value=q.left;
        meter.setAttribute('aria-label',q.label+' remaining at last read');
        const when=element(doc,'small','ma-limit-reset',(!current.fresh||q.expired?'Dated reading · ':'')+
          (q.reset===null?'Reset unknown':q.expired?'Reset passed':new Date(q.reset).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})));
        wrap.append(title,value,meter,when);details.allowances.append(wrap);
      }
      details.source.textContent=current.observedAt?(current.source==='hosted_omniroute_saved_usage'?'Hosted OmniRoute retained connection log':'Recorded OmniRoute log')+
        ' · '+new Date(current.observedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+
        ' · '+current.coverage+' coverage. Connection checks excluded in hosted reports. Quota and eligibility are separate.':'No current authenticated activity report. A missing reading is not zero or offline.';
    }
  }
  function select(id){if(!byId.has(id))return;selected=id;paint();onSelect(id);}
  return {update(report){current=report?.source==='hosted_omniroute_saved_usage'?deriveHostedAtlas(report,now()):deriveAtlas(report,now());paint();},select,getModel:()=>current,getSelected:()=>selected};
}
