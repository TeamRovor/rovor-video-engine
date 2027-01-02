import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {REPO_WORKTREE_FORMAT,REPO_WORKTREE_BYTES,gitBlobSha,worktreeExpected} from '../integrations/hud-cloud/repo-worktree.mjs';
import {repoSourceByteLimit} from '../integrations/hud-cloud/repo-source.mjs';

const prefix='dashboard/command-center/native-v8-9/', chat=prefix+'hud-chat.js', workspace=prefix+'operator-workspace.mjs';
const payload=files=>({format:REPO_WORKTREE_FORMAT,job_id:'a'.repeat(64),base_commit:'b'.repeat(40),files});
async function entry(path,content,before,after){return {path,blob_sha:await gitBlobSha(content),content,before,after};}
const uniqueLine=content=>content.split('\n').find(line=>line.trim().length>=20&&line.length<500&&content.split(line).length===2);
function pythonReceipt(request){
 const validator=fileURLToPath(new URL('../integrations/hud-cloud/vps-sandbox/repo-worktree.py',import.meta.url));
 const script='import importlib.util,json,sys; spec=importlib.util.spec_from_file_location("worktree",sys.argv[1]); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m); print(json.dumps(m.worktree(json.load(sys.stdin))))';
 return JSON.parse(execFileSync('python3',['-c',script,validator],{input:JSON.stringify(request),encoding:'utf8',maxBuffer:20000}));
}
test('actual Ask ROVOR chat and workspace files verify as one coordinated two-file change in both runtimes',async()=>{
 const files=[];
 for(const path of [chat,workspace]){
  const content=readFileSync(new URL('../'+path,import.meta.url),'utf8'),before=uniqueLine(content);
  assert(before,'must use a unique existing anchor');
  files.push(await entry(path,content,before,before+'\n// isolated verification only'));
 }
 const request=payload(files);
 assert(Buffer.byteLength(JSON.stringify(request))<=REPO_WORKTREE_BYTES);
 const actual=await worktreeExpected(request);
 assert.equal(actual.changes.length,2);
 assert.deepEqual(actual,pythonReceipt(request));
});
test('exact authorized chat byte cap is accepted; oversize input/output and other-file cap stay rejected',async()=>{
 const other=await entry('business/notes.md','old','old','new');
 const before='MARKER',after='UPDATE';
 const file=async(path,n,replacement=after)=>entry(path,'x'.repeat(n-before.length)+before,before,replacement);
 const cap=repoSourceByteLimit(chat);
 assert.equal(cap,400000);
 const max=payload([await file(chat,cap),other]);
 assert.deepEqual(await worktreeExpected(max),pythonReceipt(max));
 for(const bad of [
  payload([await file(chat,cap+1),other]),
  payload([await file(chat,cap,after+'!'),other]),
  payload([await file(workspace,repoSourceByteLimit(workspace)+1),other]),
  payload([await file(workspace,repoSourceByteLimit(workspace),after+'!'),other])
 ]){
  await assert.rejects(worktreeExpected(bad),/worktree_input_invalid/);
  assert.throws(()=>pythonReceipt(bad));
 }
});
test('large worktrees preserve original anchor, blob and total request authorization bounds',async()=>{
 const before='MARKER',content='x'.repeat(300000)+before;
 const f=await entry(chat,content,before,'UPDATE'),other=await entry(workspace,'old','old','new');
 await assert.rejects(worktreeExpected(payload([{...f,blob_sha:'0'.repeat(40)},other])),/worktree_input_invalid/);
 await assert.rejects(worktreeExpected(payload([{...f,before:'x'},other])),/worktree_input_invalid/);
 const quoteHeavy=await entry(chat,'"'.repeat(390000)+before,before,'UPDATE');
 const otherHeavy=await entry(workspace,'"'.repeat(290000)+before,before,'UPDATE');
 const tooBig=payload([quoteHeavy,otherHeavy]);
 assert(Buffer.byteLength(JSON.stringify(tooBig))>REPO_WORKTREE_BYTES);
 await assert.rejects(worktreeExpected(tooBig),/worktree_input_invalid/);
});
