/** Upgrade only the existing authenticated private home; same origin, same
 *  login, same native chat, drawer and review/STOP. Hidden classic DOM remains
 *  the fallback for a module load failure, or explicit ?layout=classic. */
import {mountOperatorWorkspace} from './operator-workspace.mjs';
const PRIVATE='rovor-hud-telemetry.rovordigital.workers.dev';
const classic=()=>new URL(location.href).searchParams.get('layout')==='classic';
async function read(path,signal){
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal});
 if(!r.ok)throw Error('private read unavailable');return r.json();
}
function start(){
 if(location.hostname!==PRIVATE||!['/','/index.html'].includes(location.pathname)||classic())return;
 const previous=document.getElementById('hud'),chat=document.getElementById('rvc-fab'),native=window.ROVOR_NATIVE;
 if(!previous||!chat||!native?.open||document.getElementById('rovor-workspace-host'))return;
 const host=document.createElement('div');host.id='rovor-workspace-host';
 previous.before(host);
 let lastAsk=null,controller;
 const panel=document.getElementById('rvc');
 const restoreFocus=panel?new MutationObserver(()=>{
  if(panel.dataset.open==='false'&&lastAsk?.isConnected){lastAsk.focus({preventScroll:true});lastAsk=null;}
 }):null;
 try{
  controller=mountOperatorWorkspace(host,{
   readHostedUsage:signal=>read('/api/hud/omniroute/hosted-usage',signal),
   readWorkforce:signal=>read('/api/hud/workforce/status',signal),
   readWebsite:signal=>read('/api/hud/tools/website',signal),
   inspectWebsite:async signal=>{
    const r=await fetch('/api/hud/owner/website-inspect',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    if(!r.ok)throw Error('website_tool_unavailable');
    return r.json();
   },
   getEngineering:()=>native.state,
   mountChat:slot=>window.ROVOR_HUD_CHAT?.mountWorkspace?.(slot)===true,
   unmountChat:()=>window.ROVOR_HUD_CHAT?.unmountWorkspace?.(),
   openAsk:()=>{if(panel?.dataset.open==='true')return;lastAsk=document.activeElement;chat.click();},
   openNative:view=>native.open(view,document.activeElement)
  });
  if(panel)restoreFocus?.observe(panel,{attributes:true,attributeFilter:['data-open']});
  // Preserve the original controls and drawer, but prevent hidden duplicate
  // cloud polling, tab stops and decorative motion.
  previous.hidden=true;previous.inert=true;document.body.classList.add('rw-active','motion-off');
  window.ROVOR_OPERATOR_WORKSPACE=controller;
 }catch{
  restoreFocus?.disconnect();controller?.destroy();host.remove();previous.hidden=false;previous.inert=false;
  document.body.classList.remove('rw-active');
 }
}
// Module scripts execute at interactive before DOMContentLoaded. The existing
// classic chat creates its FAB on DOMContentLoaded, so initialize afterward.
if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
