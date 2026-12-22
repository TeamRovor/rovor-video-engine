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
export function makeRuntimeSampler({proc=process,monotonic=()=>performance.now(),read=readNumeric,cgroupRoot=ownCgroupRoot}={}){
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
   return {version:1,rss_bytes:mem.rss,heap_used_bytes:mem.heapUsed,uptime_seconds:uptime,cpu_millicores,cpu_interval_ms,
    cgroup_memory_bytes:cgroup?current:null,cgroup_limit_bytes:cgroup?cap:null};
  }catch{return null;}
 };
}
