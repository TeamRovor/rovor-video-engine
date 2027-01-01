(()=>{
const frame=document.querySelector('iframe'),root=document.documentElement,vv=window.visualViewport;
const employee='https://employees.rovordigital.com',type='rovor:employee-viewport:v1';
const mobile=matchMedia('(max-width:880px), (min-width:881px) and (max-width:1024px) and (max-height:500px)');
let raf=null,closed=0,width=0,keyboard=false;
// An iframe load event is not proof the cross-origin application is healthy.
// Offer recovery only while the existing origin-checked handshake is missing.
const recovery=document.getElementById?.('employee-recovery');
let ready=false,recoveryTimer=null,readinessEpoch=0,pendingProbe=null;
function sendProbe(){if(pendingProbe!==null)frame.contentWindow?.postMessage({type,ready_probe:pendingProbe},employee);}
function armRecovery(probe=false){
 if(!recovery)return;
 if(recoveryTimer!==null)clearTimeout(recoveryTimer);
 ready=false;const epoch=++readinessEpoch;
 pendingProbe=probe?epoch:null;
 recoveryTimer=setTimeout(()=>{if(!ready&&epoch===readinessEpoch)recovery.hidden=false;},8000);
 if(probe)sendProbe();
}
function confirmReady(data){
 if(pendingProbe!==null&&data.ready_probe!==pendingProbe){if(data.ready_probe===undefined)sendProbe();return;}
 ready=true;pendingProbe=null;
 if(recoveryTimer!==null){clearTimeout(recoveryTimer);recoveryTimer=null;}
 if(recovery)recovery.hidden=true;
}
armRecovery();
function sync(){
 raf=null;
 if(!mobile.matches){root.style.removeProperty('--employee-height');root.style.removeProperty('--employee-top');root.style.removeProperty('--employee-header-display');root.style.removeProperty('--employee-keyboard-inset');closed=0;width=0;keyboard=false;}
 else{
  if(vv&&Math.abs(vv.scale-1)>.02)return;
  const height=vv?.height||innerHeight,top=vv?.offsetTop||0;
  if(!Number.isFinite(height)||height<=0)return;
  if(width!==innerWidth){width=innerWidth;closed=Math.max(height,innerHeight);keyboard=false;}
  const framed=document.activeElement===frame;
  if(!framed&&!keyboard)closed=Math.max(height,innerHeight);
  const shrink=Math.max(closed,innerHeight)-height;
  keyboard=(framed||keyboard)&&shrink>80;
  root.style.setProperty('--employee-height',height+'px');
  root.style.setProperty('--employee-top',Math.max(0,top)+'px');
  // Reclaim only the outer entrance chrome; Safari owns the keyboard toolbar.
  root.style.setProperty('--employee-header-display',keyboard?'none':'flex');
  root.style.setProperty('--employee-keyboard-inset',keyboard?'env(safe-area-inset-top)':'0px');
 }
 frame.contentWindow?.postMessage({type,keyboard},employee);
}
const schedule=()=>{if(raf===null)raf=requestAnimationFrame(sync);};
addEventListener('resize',schedule);addEventListener('focus',schedule);
addEventListener('pageshow',()=>{
 if(raf!==null){cancelAnimationFrame(raf);raf=null;}
 schedule();
});
addEventListener('orientationchange',()=>{width=0;closed=0;keyboard=false;schedule();});
vv?.addEventListener('resize',schedule);vv?.addEventListener('scroll',schedule);
frame.addEventListener('load',()=>{armRecovery(true);schedule();});
addEventListener('message',event=>{if(event.origin===employee&&event.source===frame.contentWindow&&event.data?.type===type&&event.data.request===true){confirmReady(event.data);schedule();}});
schedule();
})();