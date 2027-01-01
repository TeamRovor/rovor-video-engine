// Runtime-only telemetry sent by the existing registered worker.
// No hostname, PID, environment, account, path, secret or provider payload.
import {readFileSync} from 'node:fs';
const maxBytes=2**40;
const number=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const readNumeric=(file)=>{try{
 const text=readFileSync(file,'utf8').trim();
 if(!/^[0-9]{1,13}$/.test(text))return null;
 const n=Number(text);return number(n,maxBytes)?n:null;
}catch{return null;}};
const ownCgroupRoot=()=>{try{return readFileSync('/proc/self/cgroup','utf8').split('\n').includes('0::/');}catch{return false;}};
const readText=file=>{try{return readFileSync(file,'utf8');}catch{return null;}};
// /proc may expose shared kernel data even inside a container. Label that
// exact perspective; never represent this as hypervisor CPU-credit billing.
export function makeKernelPressureSampler({read=readText,monotonic=()=>performance.now()}={}){
 let prior=null;
 const counter=(text,key)=>{const m=typeof text==='string'&&text.match(new RegExp('^'+key+'[ \t]+(\\d+)(?:[ \t]+kB)?$','m'));if(!m)return null;const n=Number(m[1]);return number(n,Number.MAX_SAFE_INTEGER)?n:null;};
 return ()=>{
  try{
   const at=monotonic(),stat=read('/proc/stat'),vm=read('/proc/vmstat'),mem=read('/proc/meminfo'),raw=read('/proc/sys/vm/swappiness');
   const row=typeof stat==='string'?stat.match(/^cpu[ \t]+([0-9]+(?:[ \t]+[0-9]+){7,})/m):null;
   const ticks=row?row[1].trim().split(/\s+/).slice(0,8).map(Number):null;
   const total=ticks&&ticks.every(n=>number(n,Number.MAX_SAFE_INTEGER))?ticks.reduce((a,b)=>a+b,0):null;
   const input=counter(vm,'pswpin'),output=counter(vm,'pswpout');
   const swappiness=typeof raw==='string'&&/^\d{1,3}$/.test(raw.trim())&&number(Number(raw.trim()),200)?Number(raw.trim()):null;
   let interval=null,steal=null,swapIn=null,swapOut=null;
   if(prior&&Number.isFinite(at)){
    const elapsed=Math.floor(at-prior.at);
    if(elapsed>=1000&&elapsed<=180000){
     interval=elapsed;
     if(Number.isSafeInteger(total)&&Number.isSafeInteger(prior.total)&&total>prior.total&&ticks&&Number.isSafeInteger(prior.st)&&ticks[7]>=prior.st){
      const basis=Math.round(10000*(ticks[7]-prior.st)/(total-prior.total));if(number(basis,10000))steal=basis;
     }
     if(Number.isSafeInteger(input)&&Number.isSafeInteger(prior.input)&&input>=prior.input)swapIn=input-prior.input;
     if(Number.isSafeInteger(output)&&Number.isSafeInteger(prior.output)&&output>=prior.output)swapOut=output-prior.output;
    }
   }
   prior={at,total,st:ticks?.[7]??null,input,output};
   if(!stat&&!vm&&!mem&&swappiness===null)return null;
   return {scope:'container_procfs',swappiness,interval_ms:interval,steal_basis_points:steal,swap_in_pages:swapIn,swap_out_pages:swapOut,
    mem_available_kib:counter(mem,'MemAvailable:'),swap_total_kib:counter(mem,'SwapTotal:'),swap_free_kib:counter(mem,'SwapFree:')};
  }catch{return null;}
 };
}
export function makeRuntimeSampler({proc=process,monotonic=()=>performance.now(),read=readNumeric,cgroupRoot=ownCgroupRoot,kernelPressure=makeKernelPressureSampler({monotonic})}={}){
 let last=null;
 return ()=>{
  try{
   const mem=proc.memoryUsage(),uptime=Math.floor(proc.uptime()),cpu=proc.cpuUsage(),at=monotonic();
   if(!number(mem?.rss,maxBytes)||!number(mem?.heapUsed,maxBytes)||!number(uptime,315360000)||
      !number(cpu?.user,Number.MAX_SAFE_INTEGER)||!number(cpu?.system,Number.MAX_SAFE_INTEGER)||!Number.isFinite(at))return null;
   let cpu_millicores=null,cpu_interval_ms=null;
   if(last){
    const elapsed=Math.floor(at-last.at),used=cpu.user+cpu.system-last.cpu;
    // Microseconds CPU / milliseconds elapsed = milli-cores.
    if(elapsed>=1000&&elapsed<=180000&&Number.isSafeInteger(used)&&used>=0){
     const rate=Math.round(used/elapsed);if(number(rate,64000)){cpu_millicores=rate;cpu_interval_ms=elapsed;}
    }
   }
   last={at,cpu:cpu.user+cpu.system};
   const ownRoot=cgroupRoot();
   const current=ownRoot?read('/sys/fs/cgroup/memory.current'):null,cap=ownRoot?read('/sys/fs/cgroup/memory.max'):null;
   const cgroup=number(current,maxBytes)&&number(cap,maxBytes)&&cap>0;
   const pressure=kernelPressure();
   return {version:1,rss_bytes:mem.rss,heap_used_bytes:mem.heapUsed,uptime_seconds:uptime,cpu_millicores,cpu_interval_ms,
    cgroup_memory_bytes:cgroup?current:null,cgroup_limit_bytes:cgroup?cap:null,...(pressure?{kernel_pressure:pressure}:{})};
  }catch{return null;}
 };
}
