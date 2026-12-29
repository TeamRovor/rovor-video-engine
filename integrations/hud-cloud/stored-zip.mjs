// Deterministic internal STORE ZIP writer for bounded, caller-validated entries.
const enc=new TextEncoder();
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let b=0;b<8;b++)c=c&1?(0xedb88320^(c>>>1)):c>>>1;return c>>>0;});
const crc32=b=>{let c=0xffffffff;for(const n of b)c=crcTable[(c^n)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const header=(size,values)=>{const b=new Uint8Array(size),v=new DataView(b.buffer);for(const [o,n,bits] of values)bits===16?v.setUint16(o,n,true):v.setUint32(o,n,true);return b;};
const join=parts=>{const out=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let off=0;for(const p of parts){out.set(p,off);off+=p.length;}return out;};
// STORE ZIP with fixed timestamp, inert file names and no executable entries
// other than exact nested previously verified terminal ZIPs (never unpacked).
export function storedZip(files){
 const local=[],central=[];let off=0;
 for(const [name,b] of files){
  const fn=enc.encode(name),crc=crc32(b),size=b.length;
  const l=header(30,[[0,0x04034b50],[4,20,16],[12,33,16],[14,crc],[18,size],[22,size],[26,fn.length,16]]);
  const c=header(46,[[0,0x02014b50],[4,20,16],[6,20,16],[14,33,16],[16,crc],[20,size],[24,size],[28,fn.length,16],[42,off]]);
  local.push(l,fn,b);central.push(c,fn);off+=l.length+fn.length+b.length;
 }
 const cd=join(central),end=header(22,[[0,0x06054b50],[8,files.length,16],[10,files.length,16],[12,cd.length],[16,off]]);
 return join([...local,cd,end]);
}
