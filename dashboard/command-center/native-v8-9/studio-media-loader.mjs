// Keep local image/audio/video decoders and their DOM out of the initial HUD.
// Loading is same-origin code only; no file read, model request or upload.
export function mountLazyMedia(options,loadModule=()=>import('./studio-image.mjs')){
 const {doc,creative,make,isActive,isDestroyed}=options;
 const slot=make(doc,'div','rw-media-slot');slot.style.display='contents';
 const status=make(doc,'p','rw-source','Local media tools load when you open this studio.');status.setAttribute('role','status');
 slot.append(status);creative.append(slot);
 let tools=null,pending=null;
 function load(){
  if(isDestroyed()||!isActive()||tools)return;
  if(pending)return pending;
  status.textContent='Loading local media tools…';
  pending=Promise.resolve().then(loadModule).then(module=>{
   if(isDestroyed()||!isActive())return;
   slot.replaceChildren();
   tools=module.mountLocalMediaTools({...options,creative:slot});
  }).catch(()=>{
   if(!isDestroyed()&&isActive()){
    status.textContent='Local media tools could not load.';
    var retry=options.button(doc,'Retry local media tools',function(){retry.disabled=true;load();},'rw-button');
    slot.replaceChildren(status,retry);
   }
  }).finally(()=>{pending=null;});
  return pending;
 }
 return {load,clear(){tools?.clear();if(!tools)status.textContent='Local media tools load when you open this studio.';}};
}
