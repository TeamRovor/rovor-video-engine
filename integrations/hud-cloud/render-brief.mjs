import {renderMedia,selectComposition} from '@remotion/renderer';
import {readFile} from 'node:fs/promises';
const text=await readFile('draft.txt','utf8');
const pages=[];
for(const word of text.trim().split(/\s+/)){
 if(!pages.length||pages.at(-1).length+word.length>=200)pages.push('');
 pages[pages.length-1]=(pages.at(-1)+' '+word).trim();
}
if(pages.length>24||pages.some(page=>page.length>200))throw Error('brief_too_long');
const options={serveUrl:'/app/template',inputProps:{pages},browserExecutable:'/usr/bin/chromium'};
const composition=await selectComposition({...options,id:'Brief'});
await renderMedia({...options,composition,codec:'h264',outputLocation:'out.mp4',concurrency:2});
