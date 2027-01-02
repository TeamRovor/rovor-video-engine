import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {validateHudScriptSyntax,validateHudPythonSyntax} from '../integrations/hud-cloud/vps-runtime/runtime.mjs';

test('broken JavaScript and Python replacements are rejected without execution',()=>{
 assert.equal(validateHudScriptSyntax(String.raw`const name=id===\'kilo\'?\'Kilo\':null;`),false);
 assert.equal(validateHudScriptSyntax('const a=(1;'),false);
 assert.equal(validateHudScriptSyntax('throw Error("never run")'),true);
 assert.equal(validateHudScriptSyntax('export const a=1;'),true);
 assert.equal(validateHudScriptSyntax('if(!module)return;'),true);
 assert.equal(validateHudPythonSyntax('def f(:\n pass\n'),false);
 assert.equal(validateHudPythonSyntax('def f():\npass\n'),false);
 assert.equal(validateHudPythonSyntax('raise SystemExit("never run")\n'),true);
});

test('every tracked JavaScript and Python file passes, so valid edits are not held back',()=>{
 const files=execFileSync('git',['ls-files','*.js','*.cjs','*.py'],{encoding:'utf8'}).split('\n').filter(Boolean);
 const rejected=files.filter(f=>(f.endsWith('.py')?validateHudPythonSyntax:validateHudScriptSyntax)(readFileSync(f,'utf8'))!==true);
 assert.deepEqual(rejected,[]);
});
