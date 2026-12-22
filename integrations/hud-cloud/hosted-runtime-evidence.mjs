// Accept only a numeric fixed-shape sample from the authenticated companion.
// Store one latest row and never elevate telemetry into job/route admission.
const keys=['version','rss_bytes','heap_used_bytes','uptime_seconds','cpu_millicores','cpu_interval_ms','cgroup_memory_bytes','cgroup_limit_bytes'];
const cap=2**40,number=(n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const source='registered_railway_worker_process';
export function validHostedRuntime(sample){
 if(!sample||typeof sample!=='object'||Array.isArray(sample)||Object.keys(sample).length!==keys.length||keys.some(k=>!Object.hasOwn(sample,k))||
  sample.version!==1||!number(sample.rss_bytes,cap)||!number(sample.heap_used_bytes,cap)||!number(sample.uptime_seconds,315360000)||
  !((sample.cpu_millicores===null&&sample.cpu_interval_ms===null)||(number(sample.cpu_millicores,64000)&&number(sample.cpu_interval_ms,180000,1000)))||
  !((sample.cgroup_memory_bytes===null&&sample.cgroup_limit_bytes===null)||(number(sample.cgroup_memory_bytes,cap)&&number(sample.cgroup_limit_bytes,cap,1))))return null;
 return Object.fromEntries(keys.map(k=>[k,sample[k]]));
}
export async function recordHostedRuntime(db,sample,now){
 const clean=validHostedRuntime(sample);if(!clean||!number(now,Number.MAX_SAFE_INTEGER,1))return false;
 const json=JSON.stringify(clean);
 const result=await db.prepare(`INSERT INTO hud_hosted_runtime_sample(id,observed_at,sample) VALUES(1,?,?)
   ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,sample=excluded.sample
   WHERE observed_at<=excluded.observed_at-60000`).bind(now,json).run();
 if(result.meta?.changes!==1)return false;
 const row=await db.prepare('SELECT observed_at,sample FROM hud_hosted_runtime_sample WHERE id=1').first();
 return row?.observed_at===now&&row.sample===json;
}
export async function readHostedRuntime(db,now){
 const row=await db.prepare('SELECT observed_at,sample FROM hud_hosted_runtime_sample WHERE id=1').first();
 if(!row||!number(row.observed_at,now,1)||now-row.observed_at>180000)return null;
 const clean=validHostedRuntime(JSON.parse(row.sample));
 return clean?{source,observed_at:row.observed_at,...clean}:null;
}
