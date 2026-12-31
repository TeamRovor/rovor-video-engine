#!/usr/bin/env node
// Executed only from a reviewed GitHub Actions checkout before Cloudflare deploy.
// Reads fixed tracked Git objects, never working-tree files or arbitrary input.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {REPO_SOURCE_FILES,createRepoSnapshot,repoSourceByteLimit} from './repo-source.mjs';
import {createPublicProjectMemory} from './public-project-memory.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'../..');
const output=resolve(root,'dashboard/command-center/native-v8-9/rovor-repo-source.json');
const memoryOutput=resolve(root,'dashboard/command-center/native-v8-9/rovor-public-project-memory.json');
const git=(args,maxBuffer=300000)=>execFileSync('git',['-C',root,...args],{
 encoding:'utf8',timeout:5000,maxBuffer,stdio:['ignore','pipe','pipe']
});
export function buildAtCheckout(checkoutSha,resolveHead,readPath){
 if(!/^[a-f0-9]{40}$/.test(checkoutSha||'')||
    checkoutSha!==resolveHead().trim())throw Error('snapshot_not_trusted_checkout');
 return createRepoSnapshot(checkoutSha,readPath,content=>createHash('sha256').update(content,'utf8').digest('hex'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
   if(process.argv.length!==2)throw Error('snapshot_no_dynamic_args');
   const head=git(['rev-parse','HEAD']).trim();
   const source=buildAtCheckout(process.env.GITHUB_SHA||head,()=>head,
     path=>{
       if(!REPO_SOURCE_FILES.includes(path))throw Error('source_path_not_allowlisted');
       return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(execFileSync('git',['-C',root,'show',head+':'+path],{timeout:5000,maxBuffer:repoSourceByteLimit(path),stdio:['ignore','pipe','pipe']}));
     });
   writeFileSync(output,JSON.stringify(source));
   // Optional knowledge must never block a valid HUD deployment. An invalid
   // or oversized ledger yields an explicit unavailable marker, not stale data.
   try{
     const memory=createPublicProjectMemory(git(['show',head+':coordination/tasks.json'],1048576),head,content=>createHash('sha256').update(content,'utf8').digest('hex'));
     writeFileSync(memoryOutput,JSON.stringify(memory));
     console.log('Built public project memory for '+head+' ('+memory.entries.length+' bounded entries).');
   }catch{
     writeFileSync(memoryOutput,JSON.stringify({source:'public_project_memory_unavailable',release:head}));
     console.warn('Public project memory unavailable for this release.');
   }
   console.log('Built private reviewed GitHub source excerpts for '+head+
     ' ('+REPO_SOURCE_FILES.length+' allowlisted files, no token or Mac).');
 }catch{
   console.error('Private GitHub source snapshot build refused.');
   process.exitCode=1;
 }
}
