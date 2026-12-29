// Public, deterministic Netlify production evidence. No secrets or model calls.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const commit=process.env.COMMIT_REF;
if(!/^[a-f0-9]{40}$/.test(commit||''))throw Error('Expected Netlify commit reference');
const source=readFileSync(new URL('../public/index.html',import.meta.url));
if(!source.length||source.length>300000)throw Error('Public site source outside approved size');
const root_blob_sha=createHash('sha1').update(Buffer.from('blob '+source.length+'\0')).update(source).digest('hex');
const root_sha256=createHash('sha256').update(source).digest('hex');
writeFileSync(new URL('../public/rovor-website-release.json',import.meta.url),
 JSON.stringify({source:'rovor_netlify_public_website',commit,root_blob_sha,root_sha256,bytes:source.length})+'\n');
