// Local Chromium receipt integration. No remote requests or model calls.
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=join(__dirname,'../dashboard/command-center/native-v8-9');
const id='a'.repeat(64),text='**Accessibility checklist**\n1. Check touch targets.\n2. Check contrast. 🎬\n<script>invalid()</script>';
const result={text,provider:'groq',actual_model:'test',tokens_input:5,tokens_output:20,cost_usd:0,human_review:'not_recorded',output_sha256:createHash('sha256').update(text).digest('hex')};
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  let calls=0,errors=[],job_state='running',saved=result;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()!=='GET')return route.abort();
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><main></main>'});
   if(/^\/[a-z-]+\.mjs$/.test(path))return route.fulfill({contentType:'application/javascript',body:readFileSync(join(root,path))});
   if(path==='/api/hud/chat/work-request/'+id){
    calls++;
    if(calls===1)return route.fulfill({status:503,body:''});
    return route.fulfill({json:{source:'private_typed_work_request',request_id:id,employee:'Hank',state:'queued',job_id:'gc-chat-task-'+id.slice(0,40),job_state,result:saved}});
   }
   return route.abort();
  });
  await page.goto('https://local.test/');
  await page.evaluate(async id=>{
   const {watchTypedWorkReceipt}=await import('/chat-private-read-tools.mjs');
   window.mount=()=>{
    const node=document.createElement('article'),line=document.createElement('div');
    document.querySelector('main').append(node);node.append(line);
    watchTypedWorkReceipt(id,node,line,()=>true);
   };
   mount();mount();
  },id);
  const stage=async name=>page.waitForFunction(n=>document.querySelectorAll('[data-stage="'+n+'"]').length===2,name);
  await stage('recovering');assert.equal(calls,1);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await stage('creating');assert.equal(calls,2);
  job_state='needs_review';
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await stage('review');assert.equal(calls,3);
  const downloads=page.getByRole('button',{name:'Download text'});
  assert.equal(await downloads.count(),2);
  const [file]=await Promise.all([page.waitForEvent('download'),downloads.first().click()]);
  assert.equal(readFileSync(await file.path(),'utf8'),text);
  assert.equal(await page.locator('article script').count(),0);
  for(const width of [320,390,844]){
   await page.setViewportSize({width,height:390});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  saved={...result,text:'altered'};
  await page.evaluate(()=>{document.querySelector('main').replaceChildren();mount();mount();});
  await stage('attention');assert.equal(await downloads.count(),0);assert.equal(calls,4);
  assert.deepEqual(errors,[]);
  console.log('PASS recovery, shared GETs, verified download, tamper rejection, portrait and landscape widths');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
