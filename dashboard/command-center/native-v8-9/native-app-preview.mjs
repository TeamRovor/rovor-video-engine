// Fixed, functional app previews. The app descriptor is data, never model code.
// The dedicated private fixed-descriptor ledger persists no app entries.
// No arbitrary JS/HTML from an inference response; no provider or public hosting.
const KINDS=Object.freeze({tasks:'ROVOR Project Tracker',leads:'ROVOR Lead Tracker',inventory:'ROVOR Inventory Tracker',quote:'ROVOR Quote Calculator'});
const FORMAT='rovor.app.preview.v1',UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{64}$/;
const isKind=kind=>Object.hasOwn(KINDS,kind);
const specFor=kind=>isKind(kind)?{format:FORMAT,kind,title:KINDS[kind]}:null;
const bytesOf=x=>new TextEncoder().encode(JSON.stringify(x));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const docName=(kind,id)=>'rovor-app-'+kind+'-'+id.slice(0,8)+'.json';
// A bare build-an-app request defaults to a useful blank project tracker.
// Unsupported/custom requests never silently generate a static website or pretend to implement them.
// Other everyday names for the same four fixed capabilities.
const APP_NOUNS={tasks:'(?:tasks?|projects?|to[- ]?dos?|checklists?)',leads:'(?:(?:sales )?leads?|prospects?|sales pipeline)',inventory:'(?:inventory|stock)',quote:'(?:quotes?|estimates?|pric(?:e|es|ing)|costs?)'};
function everydayAppKind(subject){
 const app='(?:web )?app(?:lication)?';
 for(const [kind,noun] of Object.entries(APP_NOUNS)){
  const verb=kind==='quote'?'(?:calculate|build|make|create|generate)':'(?:track|manage|organi[sz]e|keep track of)';
  const gerund=kind==='quote'?'(?:calculating|building|making|creating|generating)':'(?:tracking|managing|organi[sz]ing|keeping track of)';
  const tool=kind==='quote'?'calculator':'(?:tracker|tracking|manager|management|list|checklist|organi[sz]er)';
  const object='(?:(?:my|our|the) )?'+noun;
  const forms=[noun+' '+tool+' '+app,noun+' '+app,app+' (?:to|that can|that lets (?:me|us)|that helps (?:me|us)) '+verb+' '+object,app+' for '+gerund+' '+object,app+' for '+object];
  if(kind==='quote')forms.push(noun+' calculator',app+' that calculates '+object);
  else forms.push(app+' that (?:tracks|manages|organi[sz]es|keeps track of) '+object);
  if(kind==='tasks'||kind==='inventory'||kind==='leads')forms.push(noun+' tracker');
  if(new RegExp('^(?:'+forms.join('|')+')$').test(subject))return kind;
 }
 return null;
}
export function nativeAppIntent(value){
 const raw=String(value||'').trim();
 if(!raw||raw.length>300||/[\x00-\x1f\x7f]/.test(raw))return null;
 const q=raw.toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ').replace(/^(?:please |(?:can|could|would|will) you |i (?:need|want) you to )+/,'').replace(/,? (?:please|now|for (?:me|us))$/,'');
 if(/\b(?:don't|do not|never|how to|explain|idea|guide|tutorial)\b/.test(q))return null;
 const m=/^(?:build|create|make|generate|design|develop)\s+(.+)$/.exec(q);
 if(!m)return null;
 const subject=m[1].replace(/^(?:me |us |an? |the |new |simple |basic |small |rovor )+/,'');
 const plain=subject.replace(/^(?:(?:me|us|an?|the|my|our|new|simple|basic|small|quick|little|working|functional|interactive|rovor) )+/,'');
 if(!/(?:\bapp(?:lication)?\b|^calculator$)/.test(subject)){const kind=everydayAppKind(plain);return kind?{kind}:null;}
 // Existing product modifications, deployment, and real account/network operations
 // are not one of these fixed private previews.
 if(/\b(?:existing|current|live|publish|deploy|connect|backend|login|payment|checkout|customer data|api|integration|mobile app store|app store)\b/.test(subject))return {kind:'unsupported'};
 if(/^(?:app(?:lication)?|app(?:lication)? preview)$/.test(subject)||/^(?:web )?app(?:lication)?(?: preview)?$/.test(plain))return {kind:'tasks'};
 // A request names a supported function; extra unsupported requirements are
 // never ignored. The preview implements only the exact capability below.
 if(/^(?:(?:task|project|to-do|todo) (?:tracker|manager|list)(?: app(?:lication)?)?|(?:app(?:lication)? for (?:tracking|managing) (?:tasks|projects)))$/.test(subject))return {kind:'tasks'};
 if(/^(?:(?:lead|sales lead|prospect) (?:tracker|manager|list)(?: app(?:lication)?)?|app(?:lication)? for (?:tracking|managing) (?:leads|prospects))$/.test(subject))return {kind:'leads'};
 if(/^(?:(?:inventory|stock) (?:tracker|manager|list)(?: app(?:lication)?)?|app(?:lication)? for (?:tracking|managing) (?:inventory|stock))$/.test(subject))return {kind:'inventory'};
 if(/^(?:(?:quote|estimate|price) calculator(?: app(?:lication)?)?|app(?:lication)? for calculating (?:quotes|estimates|prices))$/.test(subject))return {kind:'quote'};
 return {kind:everydayAppKind(plain)||'unsupported'};
}
export function isNativeAppDocument(item){
 return !!item&&UUID.test(item.id||'')&&SHA.test(item.sha256||'')&&Number.isSafeInteger(item.bytes)&&item.bytes>0&&item.bytes<=1024&&Object.keys(KINDS).some(k=>item.name===docName(k,item.id));
}
const receiptFor=(kind,id,sha256,bytes,saved,storage='app')=>({format:FORMAT,kind,id,sha256,name:docName(kind,id),bytes,saved,storage});
function validReceipt(r){
 return r?.format===FORMAT&&isKind(r.kind)&&typeof r.saved==='boolean'&&(r.storage===undefined||r.storage==='app'||r.storage==='owner')&&isNativeAppDocument(r)&&r.name===docName(r.kind,r.id);
}
const documentPath=r=>(r.storage==='app'?'/api/hud/tools/app-preview/':'/api/hud/owner/document/')+r.id+'/'+r.sha256;
async function verifyDocument(r,fetcher){
 const response=await fetcher(documentPath(r),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok||response.headers.get('X-ROVOR-Output-SHA256')!==r.sha256||!/^text\/plain(?:;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('app_document_unverified');
 const bytes=new Uint8Array(await response.arrayBuffer()),expected=bytesOf(specFor(r.kind));
 if(bytes.length!==r.bytes||bytes.length!==expected.length||await digest(bytes)!==r.sha256||bytes.some((v,i)=>v!==expected[i]))throw Error('app_document_unverified');
 return specFor(r.kind);
}
// Readback first is used only for a historical local-only app; a network
// failure never authorizes a different id or a second POST.
async function saveDescriptor(r,fetcher){
 const candidate={...r,storage:'app'};
 try{
  const response=await fetcher('/api/hud/tools/app-preview',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({id:candidate.id,kind:candidate.kind})});
  if(!response.ok)throw Error('app_save_unconfirmed');
  const saved=await response.json(),item=saved?.item;
  if(saved.source!=='private_native_app_previews'||item?.id!==candidate.id||item?.kind!==candidate.kind||item?.name!==candidate.name||item?.sha256!==candidate.sha256||item?.bytes!==candidate.bytes||item?.href!==documentPath(candidate))throw Error('app_save_unconfirmed');
  return {...candidate,saved:true};
 }catch{
  // A lost response may have saved the original. Reconcile its exact id
  // and digest once without resending the request.
  try{await verifyDocument(candidate,fetcher);return {...candidate,saved:true};}catch{return {...candidate,saved:false};}
 }
}
export async function createNativeAppPreview(intent,id,fetcher=fetch){
 const kind=intent?.kind;
 if(kind==='unsupported')return {receipt:null,message:'This app needs a capability beyond the current private preview builder. Ask for a task or project tracker, lead tracker, inventory tracker, or quote calculator. No app or code was generated.'};
 if(!isKind(kind)||!UUID.test(id||''))throw Error('app_request_invalid');
 const spec=specFor(kind),bytes=bytesOf(spec),sha256=await digest(bytes);
 const r=await saveDescriptor(receiptFor(kind,id,sha256,bytes.length,false),fetcher);
 return {receipt:r,message:spec.title+' is ready to use below. '+(r.saved?'The private app design is saved in Files.':'Private cloud save could not be confirmed; this preview still works here.')+' No model call or public deployment.'};
}
// Legacy owner-only app descriptors are still readable in their original
// permission scope; this does not broaden access to owner documents.
export function nativeAppReceiptFromDocument(item){
 if(!isNativeAppDocument(item))return null;
 const kind=Object.keys(KINDS).find(k=>item.name===docName(k,item.id));
 return receiptFor(kind,item.id,item.sha256,item.bytes,true,'owner');
}
export function nativeAppReceiptFromIndex(item){
 if(!isNativeAppDocument(item)||!isKind(item.kind)||item.name!==docName(item.kind,item.id)||!Number.isSafeInteger(item.created_at)||item.created_at<1)return null;
 const ref=receiptFor(item.kind,item.id,item.sha256,item.bytes,true);
 return item.href===documentPath(ref)?ref:null;
}
// Pure app state transitions are also used verbatim in the downloaded app.
// Strict bounds prevent unexpectedly large browser storage and untrusted code.
export function appStateReducer(kind,prior,action){
 const text=s=>typeof s==='string'?s.trim().slice(0,80):'';
 const num=(v,upper=1000000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=upper?Math.round(v*100)/100:null;
 const statuses=kind==='leads'?['new','contacted','won']:['todo','done'];
 const rows=Array.isArray(prior?.rows)?prior.rows.slice(0,100).filter(r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&r.id<=1000000&&typeof r.label==='string'&&text(r.label)).map(r=>({id:r.id,label:text(r.label),status:statuses.includes(r.status)?r.status:statuses[0],quantity:Math.floor(num(r.quantity)??0),rate:num(r.rate)??0})): [];
 const unique=rows.filter((r,i)=>rows.findIndex(x=>x.id===r.id)===i);
 const state={rows:unique,tax:num(prior?.tax,100)??0};
 if(!action||!['tasks','leads','inventory','quote'].includes(kind))return state;
 const row=state.rows.find(x=>x.id===action.id);
 switch(action.type){
  case 'add':{
   if(state.rows.length>=100||!text(action.label))break;
   const id=Math.max(0,...state.rows.map(x=>x.id))+1;if(id>1000000)break;
   const quantity=kind==='inventory'||kind==='quote'?Math.floor(num(action.quantity)??-1):1;
   const rate=kind==='quote'?num(action.rate):0;
   if(quantity<0||kind==='quote'&&(!quantity||rate===null))break;
   state.rows.push({id,label:text(action.label),status:statuses[0],quantity,rate});break;
  }
  case 'remove':if(row)state.rows=state.rows.filter(x=>x.id!==row.id);break;
  case 'next':if(row&&(kind==='tasks'||kind==='leads'))row.status=statuses[(statuses.indexOf(row.status)+1)%statuses.length];break;
  case 'increment':if(row&&kind==='inventory')row.quantity=Math.max(0,Math.min(1000000,row.quantity+(action.delta===1?1:action.delta===-1?-1:0)));break;
  case 'tax':if(kind==='quote'){const value=num(action.value,100);if(value!==null)state.tax=value;}break;
 }
 return state;
}
// Trusted runtime: all variable user values are textContent or input values,
// never markup, URLs, script strings, network operations, or event attributes.
function appRuntime(host,spec,appId,reduce){
 const doc=host.ownerDocument,win=doc.defaultView,kind=spec.kind,key='rovor-private-app-entries-v1:'+appId;
 const root=doc.createElement('section');root.setAttribute('aria-label',spec.title);host.append(root);
 const shadow=root.attachShadow({mode:'open'}),box=doc.createElement('div'),style=doc.createElement('style');
 style.textContent=`
 :host{display:block;min-width:0;margin:12px 0;color:#f1f4f8;font:15px/1.5 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color-scheme:dark}
 *{box-sizing:border-box}
 .box{min-width:0;border:1px solid #303943;background:#14181e;padding:clamp(12px,3vw,22px);border-radius:18px}
 .headline{font-size:clamp(19px,4vw,23px);font-weight:650;letter-spacing:-.025em;line-height:1.25;margin:0 0 5px;overflow-wrap:anywhere}
 .sub{font-size:13px;color:#b4becb;margin:0 0 18px}
 .controls{display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:16px}
 .field{display:flex;flex:1 1 100px;min-width:0;flex-direction:column;gap:5px;font-size:13px;font-weight:550;color:#b4becb}
 .field:first-child{flex:3 1 190px}
 button,input{font:inherit;color:inherit;background:#222831;border:1px solid #495565;border-radius:11px;padding:10px 12px;min-height:44px;max-width:100%;box-sizing:border-box}
 input{width:100%;min-width:0;font-size:16px;font-weight:400;color:#f1f4f8}
 button{cursor:pointer;line-height:1.3;font-size:14px;font-weight:600;white-space:normal;overflow-wrap:anywhere;transition:background-color 120ms,border-color 120ms}
 button:not(:disabled):hover{background:#303b49;border-color:#8295aa}
 button:not(:disabled):active{background:#374859}
 button:disabled{opacity:.5;cursor:not-allowed}
 button:focus-visible,input:focus-visible{outline:2px solid #b2d9f5;outline-offset:2px}
 .primary{background:#b2d9f5;color:#111923;border-color:#b2d9f5;flex:1 1 112px}
 .primary:not(:disabled):hover,.primary:not(:disabled):active{background:#d2e8fa;border-color:#d2e8fa}
 .overview{padding:12px 14px;border-radius:12px;background:#1b2028;border:1px solid #323b47;margin:0 0 8px}
 .sum{font-size:15px;line-height:1.4;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;margin:0}
 .meter{display:block;appearance:none;width:100%;height:5px;margin:10px 0 0;border:0;border-radius:5px;overflow:hidden;background:#3a4553;accent-color:#b2d9f5}
 .meter[hidden]{display:none}.meter::-webkit-progress-bar{background:#3a4553;border-radius:5px}.meter::-webkit-progress-value{background:#b2d9f5;border-radius:5px}.meter::-moz-progress-bar{background:#b2d9f5;border-radius:5px}
 .row{display:flex;align-items:center;justify-content:space-between;gap:10px 12px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #303943}
 .label{flex:1 1 145px;min-width:0;font-weight:500;overflow-wrap:anywhere}
 .label.done{color:#b4becb;text-decoration:line-through}
 .row-actions{display:flex;align-items:center;flex:0 1 auto;min-width:0;gap:7px;flex-wrap:wrap}
 .row-actions button{min-width:44px}
 .row-actions .step{padding-inline:10px;font-size:18px;line-height:1}
 .state{background:#202d39;border-color:#40556a;color:#c6e5fb}
 .state.complete{background:#20352e;border-color:#3e6956;color:#a9e2c1}
 .quiet{background:transparent;border-color:#414b59;color:#b4becb}
 .count{font-variant-numeric:tabular-nums;overflow-wrap:anywhere;min-width:0;text-align:left}
 .empty{color:#b4becb;text-align:center;padding:18px 4px;margin:0;font-size:14px}
 .status{font-size:13px;color:#b4becb;overflow-wrap:anywhere;margin:12px 0 0}.status:empty{display:none}
 .bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 0}
 @media(prefers-reduced-motion:reduce){button{transition:none}}
 @media(max-width:480px){.row-actions{flex:1 1 100%}.row-actions .quiet{margin-left:auto}.field:first-child{flex-basis:100%}}
 `;
 shadow.append(style,box);box.className='box';
 const make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
 const btn=(txt,fn,cls)=>{const b=make('button',txt,cls);b.type='button';b.addEventListener('click',fn);return b;};
 const input=(caption,type,max,value='')=>{const field=make('label',caption,'field'),el=make('input');el.type=type;el.value=value;if(type==='number'){el.min='0';el.max=String(max);el.step=caption==='Quantity'?'1':'0.01';el.className='number';el.inputMode=caption==='Quantity'?'numeric':'decimal';}else{el.maxLength=max;el.autocomplete='off';}field.append(el);return {field,el};};
 const intro=make('h2',spec.title,'headline'),sub=make('p','Private preview · entries stay on this device.','sub'),controls=make('div',undefined,'controls'),list=make('div'),overview=make('div',undefined,'overview'),summary=make('p',undefined,'sum'),meter=make('progress',undefined,'meter'),status=make('p',undefined,'status');
 meter.hidden=true;meter.setAttribute('aria-hidden','true');overview.append(summary,meter);status.setAttribute('role','status');summary.setAttribute('aria-live','polite');box.append(intro,sub,controls,overview,list,status);
 let state;try{state=reduce(kind,JSON.parse(win.localStorage.getItem(key)||'null'));}catch{state=reduce(kind,null);status.textContent='Browser storage unavailable. Entries work until this view is closed.';}
 const save=()=>{try{win.localStorage.setItem(key,JSON.stringify(state));status.textContent='Entries saved on this browser.';}catch{status.textContent='Browser storage unavailable. Export entries before closing.';}};
 function act(action){state=reduce(kind,state,action);save();paint();}
 const caption=kind==='inventory'?'Item':kind==='leads'?'Lead or organization':kind==='quote'?'Line item':'Task';
 const title=input(caption,'text',80);title.el.placeholder=({tasks:'e.g. Review homepage',leads:'e.g. Company name',inventory:'e.g. Camera',quote:'e.g. Video editing'})[kind];controls.append(title.field);
 let quantity,rate,tax;
 if(kind==='inventory'||kind==='quote'){quantity=input('Quantity','number',1000000,'1');controls.append(quantity.field);}
 if(kind==='quote'){rate=input('Unit price','number',1000000,'0');controls.append(rate.field);tax=input('Tax (%)','number',100,String(state.tax));tax.el.addEventListener('change',()=>{const v=tax.el.valueAsNumber;if(!Number.isFinite(v)||v<0||v>100){tax.el.value=String(state.tax);status.textContent='Tax must be between 0 and 100%.';return;}act({type:'tax',value:v});});controls.append(tax.field);}
 const add=btn('Add '+caption.toLowerCase(),()=>{
  if(!title.el.value.trim()){status.textContent='Enter a '+caption.toLowerCase()+'.';title.el.focus();return;}
  if(quantity&&(!Number.isInteger(quantity.el.valueAsNumber)||quantity.el.valueAsNumber<0||quantity.el.valueAsNumber>1000000||kind==='quote'&&quantity.el.valueAsNumber===0)||rate&&(!Number.isFinite(rate.el.valueAsNumber)||rate.el.valueAsNumber<0||rate.el.valueAsNumber>1000000)){status.textContent='Enter a valid quantity and price.';return;}
  if(state.rows.length>=100){status.textContent='This preview supports 100 records. Export entries or remove unused rows.';return;}
  act({type:'add',label:title.el.value,quantity:quantity?.el.valueAsNumber,rate:rate?.el.valueAsNumber});title.el.value='';title.el.focus();
 },'primary');controls.append(add);title.el.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();add.click();}});
 const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
 const rowButtons=new Map();
 function rowAction(row,name,label,fn,cls){
  const b=btn(label,()=>{
   const focused=shadow.activeElement===b;
   const index=state.rows.findIndex(x=>x.id===row.id);
   fn();
   if(focused){
    const next=rowButtons.get(row.id+':'+name)||rowButtons.get(state.rows[Math.min(index,state.rows.length-1)]?.id+':'+name)||title.el;
    next.focus({preventScroll:true});
   }
  },cls);
  rowButtons.set(row.id+':'+name,b);
  b.setAttribute('aria-label',({decrease:'Decrease quantity',increase:'Increase quantity',state:'Change status ('+label+')',remove:'Remove'})[name]+' — '+row.label);
  return b;
 }
 function paint(){
  rowButtons.clear();list.replaceChildren();
  if(!state.rows.length)list.append(make('p','No entries yet. Add your first one above.','empty'));
  for(const row of state.rows){
   const line=make('div',undefined,'row'),actions=make('div',undefined,'row-actions');
   line.append(make('span',row.label,kind==='tasks'&&row.status==='done'?'label done':'label'));
   if(kind==='inventory'){
    actions.append(rowAction(row,'decrease','−',()=>act({type:'increment',id:row.id,delta:-1}),'step'),make('span',String(row.quantity),'count'),rowAction(row,'increase','+',()=>act({type:'increment',id:row.id,delta:1}),'step'));
   }else if(kind==='quote')actions.append(make('span',row.quantity+' × '+money(row.rate)+' = '+money(row.quantity*row.rate),'count'));
   else{
    const label=({todo:'To do',done:'Done',new:'New',contacted:'Contacted',won:'Won'})[row.status];
    actions.append(rowAction(row,'state',label,()=>act({type:'next',id:row.id}),row.status==='done'||row.status==='won'?'state complete':'state'));
   }
   actions.append(rowAction(row,'remove','Remove',()=>act({type:'remove',id:row.id}),'quiet'));line.append(actions);list.append(line);
  }
  meter.hidden=!state.rows.length||!['tasks','leads'].includes(kind);
  if(kind==='tasks'||kind==='leads'){
   const complete=state.rows.filter(r=>r.status===(kind==='tasks'?'done':'won')).length;
   meter.max=Math.max(1,state.rows.length);meter.value=complete;
   summary.textContent=kind==='tasks'?complete+' completed / '+state.rows.length+' tasks':state.rows.length+' leads · '+complete+' won';
  }else if(kind==='inventory')summary.textContent=state.rows.length+' items · '+state.rows.reduce((a,r)=>a+r.quantity,0)+' units';
  else{const subtotalCents=state.rows.reduce((a,r)=>a+BigInt(r.quantity)*BigInt(Math.round(r.rate*100)),0n);const taxCents=(subtotalCents*BigInt(Math.round(state.tax*100))+5000n)/10000n;const fmt=c=>money(Number(c/100n)).replace('.00','.'+String(c%100n).padStart(2,'0'));summary.textContent='Subtotal '+fmt(subtotalCents)+' · Tax '+fmt(taxCents)+' · Total '+fmt(subtotalCents+taxCents);};
 }
 const bar=make('div',undefined,'bar');box.append(bar);bar.append(btn('Export entries (JSON)',()=>{
  const object=win.URL.createObjectURL(new win.Blob([JSON.stringify({kind,state},null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=object;a.download='rovor-'+kind+'-entries.json';a.click();win.setTimeout(()=>win.URL.revokeObjectURL(object),1000);
 }));paint();return root;
}
export function standaloneNativeAppHtml(kind,id){
 if(!isKind(kind)||!UUID.test(id||''))throw Error('app_request_invalid');
 // Both functions are trusted repository code; the input is a fixed enum.
 // The downloaded app is offline with a deny-all network CSP and no imported
 // script, form action, external resources, or arbitrary user-provided code.
 const spec=specFor(kind),script='('+appRuntime.toString()+')(document.getElementById("app"),'+JSON.stringify(spec)+','+JSON.stringify(id)+','+appStateReducer.toString()+');';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>'+spec.title+'</title><style>html{color-scheme:dark}body{margin:20px auto;max-width:760px;padding:0 12px;background:#090b0e;color:#f1f4f8}main{min-width:0}</style></head><body><main id="app"></main><script>'+script+'</script></body></html>';
}
export async function mountNativeAppPreview(host,r,fetcher=fetch){
 if(!host?.ownerDocument||!validReceipt(r))throw Error('app_receipt_invalid');
 const spec=specFor(r.kind),bytes=bytesOf(spec);
 if(bytes.length!==r.bytes||await digest(bytes)!==r.sha256)throw Error('app_receipt_invalid');
 let current={...r};
 if(current.saved)await verifyDocument(current,fetcher);
 else {
  // Recover a prior local-only preview under its original identity. This
  // lookup never writes. A visible Save action can submit that same id;
  // browser-local entries are not part of the descriptor or request.
  const candidate={...current,storage:'app'};
  try{await verifyDocument(candidate,fetcher);current={...candidate,saved:true};}catch{}
 }
 if(!host.isConnected)return false;
 const root=appRuntime(host,spec,r.id,appStateReducer),doc=host.ownerDocument,win=doc.defaultView;
 const actionBar=doc.createElement('div'),status=doc.createElement('p');status.setAttribute('role','status');status.style.cssText='color:#b4becb;font-size:13px;margin:0;overflow-wrap:anywhere';
 actionBar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0';
 const button=(label)=>{const b=doc.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;max-width:100%;padding:10px 12px;border:1px solid #495565;border-radius:11px;background:#222831;color:#f1f4f8;cursor:pointer;font:inherit;font-size:14px;overflow-wrap:anywhere';return b;};
 const download=button('Download standalone app (HTML)');download.addEventListener('click',()=>{
  const object=win.URL.createObjectURL(new win.Blob([standaloneNativeAppHtml(r.kind,r.id)],{type:'text/html;charset=utf-8'})),a=doc.createElement('a');a.href=object;a.download='rovor-'+r.kind+'-app.html';a.click();win.setTimeout(()=>win.URL.revokeObjectURL(object),1000);
 });
 const save=button('Save this app in Files');save.hidden=current.saved;save.addEventListener('click',async()=>{
  if(save.disabled)return;save.disabled=true;status.textContent='Saving the existing app design…';
  try{current=await saveDescriptor(current,fetcher);save.hidden=current.saved;status.textContent=current.saved?'This app design is saved in Files. Existing entries are unchanged.':'Private save could not be confirmed. This same local app still works; try again when ready.';}catch{status.textContent='Private save unavailable. Existing entries are unchanged.';}finally{save.disabled=false;}
 });
 status.textContent=current.saved?'Saved private app design. Entries remain on this browser.':'Local app design. Save to Files when ready; entries remain here.';
 const footer=doc.createElement('div');footer.style.cssText='min-width:0;margin:0 0 12px';
 actionBar.append(download,save);footer.append(status,actionBar);root.after(footer);return true;
}
// Dedicated Files section uses a bounded private descriptor index, never
// owner-document permissions and never transmits the entered records.
export function mountNativeAppLibrary({host,isActive=()=>true,fetcher=fetch}){
 const doc=host.ownerDocument,notice=doc.createElement('p'),rows=doc.createElement('div'),preview=doc.createElement('div'),refresh=doc.createElement('button');
 refresh.type='button';refresh.className='rw-button';refresh.textContent='Refresh saved apps';notice.className='rw-source';notice.setAttribute('role','status');rows.className='rw-file-list';host.append(notice,preview,rows,refresh);
 let generation=0;
 const current=g=>g===generation&&isActive()&&host.isConnected;
 async function load(){
  const g=++generation;rows.replaceChildren();preview.replaceChildren();notice.textContent='Reading saved apps…';
  try{
   const response=await fetcher('/api/hud/tools/app-preview',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('app_index_unverified');
   const data=await response.json();
   if(data?.source!=='private_native_app_previews'||data.limit!==100||data.inference_used!==false||data.external_publication!==false||!Array.isArray(data.items)||data.items.length>100)throw Error('app_index_unverified');
   const refs=data.items.map(nativeAppReceiptFromIndex);
   if(refs.some(x=>!x)||new Set(refs.map(x=>x.id)).size!==refs.length)throw Error('app_index_unverified');
   if(!current(g))return;
   notice.textContent=refs.length?refs.length+' saved private app designs · app entries remain device-local.':'No saved app designs yet. Build an app in Ask ROVOR.';
   for(const r of refs){
    const row=doc.createElement('article'),name=doc.createElement('strong'),open=doc.createElement('button');
    row.className='rw-file-row';name.textContent=specFor(r.kind).title;open.type='button';open.className='rw-button rw-primary';open.textContent='Open app';open.setAttribute('aria-label','Open '+specFor(r.kind).title);row.append(name,open);rows.append(row);
    open.addEventListener('click',async()=>{
     if(!current(g))return;
     preview.replaceChildren();const mount=doc.createElement('div'),loading=doc.createElement('p');
     loading.setAttribute('role','status');loading.textContent='Opening '+specFor(r.kind).title+'…';mount.append(loading);preview.append(mount);
     open.disabled=true;
     try{await mountNativeAppPreview(mount,r,fetcher);if(current(g)&&mount.isConnected){loading.remove?.();mount.scrollIntoView?.({block:'nearest',behavior:'auto'});}}catch{if(current(g)&&mount.isConnected)loading.textContent='The saved app design could not be verified. Try opening it again.';}finally{open.disabled=false;}
    });
   }
  }catch{if(current(g))notice.textContent='Saved app library unavailable.';}
 }
 refresh.addEventListener('click',()=>void load());
 return {load,clear(){generation++;rows.replaceChildren();preview.replaceChildren();notice.textContent='';}};
}
export async function runPublicAppPreview(intent,fetcher=fetch){
 const result=await createNativeAppPreview(intent,crypto.randomUUID(),fetcher);
 return {text:result.message,reference:result.receipt,terminal:true,unavailable:false};
}
