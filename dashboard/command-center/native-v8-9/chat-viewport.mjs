// Single mobile chat viewport shared by the header, scrolling messages and
// intrinsic-height composer. The embedded entrance physically sizes the
// iframe; its origin-checked message reports keyboard visibility only.
const PARENT='https://www.rovordigital.com';
const MESSAGE='rovor:employee-viewport:v1';
const valid=n=>typeof n==='number'&&Number.isFinite(n);
const mobileQuery='(max-width:880px), (min-width:881px) and (max-width:1024px) and (max-height:500px)';
export function viewportGeometry(win,embedded=false){
 const v=win.visualViewport;
 const normal=!v||v.scale==null||Math.abs(v.scale-1)<.02;
 if(!normal)return null; // Preserve user pinch zoom rather than counteracting it.
 // The trusted parent already sizes the iframe to its visual viewport. On
 // iOS Safari the child visualViewport can shrink a second time. Use the
 // physically allocated iframe height, not a second keyboard subtraction.
 if(embedded&&valid(win.innerHeight)&&win.innerHeight>0)return {top:0,height:win.innerHeight,layoutHeight:win.innerHeight};
 const height=v&&valid(v.height)&&v.height>0?v.height:win.innerHeight;
 if(!valid(height)||height<=0)return null;
 return {top:v&&valid(v.offsetTop)?Math.max(0,v.offsetTop):0,height,layoutHeight:win.innerHeight};
}
export function nextComposerHeight(scrollHeight,visibleHeight){
 return Math.max(44,Math.min(Math.ceil(scrollHeight),Math.max(44,Math.min(132,Math.floor(visibleHeight*.28)))));
}
export function trustedKeyboardMessage(event,win){
 if(event.origin!==PARENT||event.source!==win.parent||win.parent===win)return null;
 const d=event.data;
 return d&&d.type===MESSAGE&&typeof d.keyboard==='boolean'?d.keyboard:null;
}
// The embedding parent may verify a freshly loaded workspace without
// asking for any private data. A probe is only a correlated ready signal.
export function trustedReadyProbe(event,win){
 if(event.origin!==PARENT||event.source!==win.parent||win.parent===win)return null;
 const d=event.data;
 return d&&d.type===MESSAGE&&Number.isSafeInteger(d.ready_probe)&&d.ready_probe>0?d.ready_probe:null;
}
export function installChatViewport(host,panel,win=host.ownerDocument.defaultView){
 const doc=host.ownerDocument,root=host.querySelector('.rw');
 const input=panel?.querySelector('form textarea'),log=panel?.querySelector('#rvc-log'),footer=panel?.querySelector('footer');
 if(!root||!input||!log||!footer)return ()=>{};
 const query=win.matchMedia(mobileQuery),viewport=win.visualViewport;
 let frame=null,active=false,lastHeight=0,lastWidth=0,lastTop=null,fieldWidth=0,closedHeight=0,keyboard=false,parentKeyboard=null,pinned=true,lastComposerHeight=44,overflowing=false,lastValue=null;
 let tracking=false,logHeight=0,logTop=0,lastWelcome=false,lastFocused=false,lastKeyboard=false;
 const nearBottom=()=>log.scrollHeight-log.clientHeight-log.scrollTop<=48;
 function rememberLog(){logHeight=log.clientHeight;logTop=log.scrollTop;}
 function syncReading(){
  if(!tracking){tracking=true;pinned=nearBottom();rememberLog();return;}
  const clampedTop=Math.min(logTop,Math.max(0,log.scrollHeight-log.clientHeight));
  // Browser clamping when a keyboard closes or composer shrinks is not
  // deliberate scrolling. A changed position beyond that clamp is.
  if(Math.abs(log.scrollTop-clampedTop)>1)pinned=nearBottom();
 }
 function keepPosition(){
  if(!tracking)return;
  const resized=log.clientHeight!==logHeight;
  syncReading();
  if(resized){schedule();return;}
  pinned=nearBottom();rememberLog();
 }
 function settleReading(focused,keyboardOpen,mobile){
  const welcome=Boolean(log.querySelector?.('.rvc-action-welcome'));
  if(welcome){
   // Reset the welcome only on entry or when mobile typing begins; allow
   // the user to scroll its actions even while typing and resizing.
   if((!lastWelcome||mobile&&(focused&&!lastFocused||keyboardOpen&&!lastKeyboard))&&log.scrollTop!==0)log.scrollTop=0;
   pinned=nearBottom();
  }else if(pinned){
   if(log.scrollHeight-log.clientHeight-log.scrollTop>1)log.scrollTop=log.scrollHeight;
  }else pinned=nearBottom();
  lastWelcome=welcome;lastFocused=focused;lastKeyboard=keyboardOpen;
  rememberLog();
 }
 function resetReading(){tracking=false;lastWelcome=false;lastFocused=false;lastKeyboard=false;}
 function fitComposer(height,changed){
  const width=input.clientWidth;
  if(!changed&&fieldWidth===width&&lastValue===input.value)return;
  // At the height cap, appending to an overflowing draft cannot require
  // another collapse/measure/expand cycle. Keep edits and rotations measurable.
  const capped=!changed&&fieldWidth===width&&lastValue&&overflowing&&input.value.startsWith(lastValue);
  fieldWidth=width;lastValue=input.value;
  if(capped)return;
  // Only a previously expanded textarea needs collapsing to measure shrinkage.
  const variable='--rvc-composer-height';
  if(lastComposerHeight>44)input.style.setProperty(variable,'44px');
  const measured=input.scrollHeight;
  lastComposerHeight=nextComposerHeight(measured,height);
  overflowing=measured>lastComposerHeight;
  if(lastComposerHeight>44)input.style.setProperty(variable,lastComposerHeight+'px');
 }
 function clear(){
  if(!active)return;active=false;
  delete root.dataset.chatViewport;delete root.dataset.chatTyping;delete root.dataset.chatKeyboard;
  doc.documentElement.classList.remove('rvc-viewport-active');
  root.style.removeProperty('--rw-chat-top');root.style.removeProperty('--rw-chat-height');
  input.style.removeProperty('--rvc-composer-height');lastValue=null;
  lastHeight=0;lastWidth=0;lastTop=null;fieldWidth=0;lastComposerHeight=44;closedHeight=0;keyboard=false;
 }
 function render(){
  frame=null;
  const chatOpen=root.dataset.rwView==='ai'&&panel.dataset.open==='true';
  const enabled=query.matches&&chatOpen&&panel.dataset.workspace==='true';
  if(!chatOpen){clear();resetReading();return;}
  const focused=doc.activeElement===input;
  syncReading();
  if(!enabled){
   clear();
   // Desktop has the same reading-position guarantee during composer growth.
   fitComposer(win.innerHeight,lastHeight!==win.innerHeight);lastHeight=win.innerHeight;
   settleReading(focused,false,false);
   return;
  }
  const geometry=viewportGeometry(win,parentKeyboard!==null&&win.parent!==win);if(!geometry)return;
  if(!active){active=true;root.dataset.chatViewport='true';doc.documentElement.classList.add('rvc-viewport-active');}
  if(lastWidth!==win.innerWidth){lastWidth=win.innerWidth;closedHeight=Math.max(geometry.height,geometry.layoutHeight||0);keyboard=false;}
  // A physical iframe resize or interactive-widget resize can make
  // innerHeight equal the keyboard-reduced viewport. Retain a closed height.
  if(!focused&&!keyboard)closedHeight=Math.max(geometry.height,geometry.layoutHeight||0);
  const shrink=Math.max(closedHeight,geometry.layoutHeight||0)-geometry.height;
  const inferred=(focused||keyboard)&&shrink>80;
  keyboard=parentKeyboard??inferred;
  if(root.dataset.chatTyping!==String(focused||keyboard))root.dataset.chatTyping=String(focused||keyboard);
  if(root.dataset.chatKeyboard!==String(keyboard))root.dataset.chatKeyboard=String(keyboard);
  const geometryChanged=lastHeight!==geometry.height;
  if(lastTop!==geometry.top){lastTop=geometry.top;root.style.setProperty('--rw-chat-top',geometry.top+'px');}
  if(geometryChanged){lastHeight=geometry.height;root.style.setProperty('--rw-chat-height',geometry.height+'px');}
  fitComposer(geometry.height,geometryChanged);
  settleReading(focused,keyboard,true);
 }
 const schedule=()=>{if(frame===null)frame=win.requestAnimationFrame(render);};
 const receive=event=>{
  const probe=trustedReadyProbe(event,win);
  if(probe!==null){win.parent.postMessage({type:MESSAGE,request:true,ready_probe:probe},PARENT);return;}
  const value=trustedKeyboardMessage(event,win);if(value===null)return;parentKeyboard=value;schedule();
 };
 const resume=()=>{
  if(doc.hidden)return;
  if(frame!==null){win.cancelAnimationFrame(frame);frame=null;}
  // A suspended Safari tab can miss viewport or parent resize events.
  lastValue=null;
  if(win.parent!==win)win.parent.postMessage({type:MESSAGE,request:true},PARENT);
  schedule();
 };
 // Rotation invalidates local geometry, not the trusted parent identity.
 // Keep the last parent keyboard bit until its requested refresh arrives;
 // falling back to the child VisualViewport would shrink an already sized
 // iframe a second time and jump the composer during the handshake.
 const orientation=()=>{closedHeight=0;lastWidth=0;keyboard=false;resume();};
 const observer=new win.MutationObserver(schedule);
 observer.observe(root,{attributes:true,attributeFilter:['data-rw-view']});
 observer.observe(panel,{attributes:true,attributeFilter:['data-open','data-workspace']});
 const resize=win.ResizeObserver?new win.ResizeObserver(schedule):null;
 resize?.observe(footer);resize?.observe(input);resize?.observe(log);
 input.addEventListener('focus',schedule);input.addEventListener('blur',schedule);input.addEventListener('input',schedule);
 panel.addEventListener('rvc-composer-layout',schedule);log.addEventListener('scroll',keepPosition,{passive:true});
 win.addEventListener('pageshow',resume);doc.addEventListener('visibilitychange',resume);
 win.addEventListener('resize',schedule);win.addEventListener('orientationchange',orientation);
 win.addEventListener('message',receive);viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule);
 // Parent may have resized before the HUD loaded. This carries no private/chat data.
 if(win.parent!==win)win.parent.postMessage({type:MESSAGE,request:true},PARENT);
 schedule();
 return ()=>{if(frame!==null)win.cancelAnimationFrame(frame);observer.disconnect();resize?.disconnect();clear();resetReading();input.style.removeProperty('--rvc-composer-height');
  input.removeEventListener('focus',schedule);input.removeEventListener('blur',schedule);input.removeEventListener('input',schedule);
  panel.removeEventListener('rvc-composer-layout',schedule);log.removeEventListener('scroll',keepPosition);
  win.removeEventListener('pageshow',resume);doc.removeEventListener('visibilitychange',resume);
  win.removeEventListener('resize',schedule);win.removeEventListener('orientationchange',orientation);
  win.removeEventListener('message',receive);viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule);
 };
}

