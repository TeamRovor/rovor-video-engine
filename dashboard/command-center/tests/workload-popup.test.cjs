'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'native-v8-9','index.html'),'utf8');
const popup=fs.readFileSync(path.join(root,'native-v8-9','workload-popup.js'),'utf8');
const css=fs.readFileSync(path.join(root,'native-v8-9','workload-popup.css'),'utf8');

test('Workload Distribution opens only existing native focus popup, never a new HUD',()=>{
  assert.match(html,/AI models &amp; quotas<button[^>]*data-view="workload"/i);
  assert.match(html,/function renderDrawer\(view\)\{/);
  assert.match(html,/if\(view==='workload'\)\{/);
  assert.match(html,/ROVOR_WORKLOAD\.mount\(host\)/);
  assert.match(html,/ROVOR_WORKLOAD\.mountPreview\(w,/);
  assert.match(html,/if\(!w\.querySelector\('\.wl-compact'\)\)/);
  assert.doesNotMatch(html,/const w=\$\('workloadPanel'\);w\.replaceChildren\(\);if\(ok\)/);
  assert.match(html,/class="nav" aria-label="Main navigation"/);
  assert.match(html,/R O V O R &nbsp; D I G I T A L/);
  const nav=html.match(/<nav class="nav" aria-label="Main navigation">([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav,'main navigation remains available');
  assert.equal((nav.match(/<button[^>]*data-view="workload"/g)||[]).length,1,'AI navigation opens the same native drawer once');
  assert.match(nav,/<button[^>]*data-view="workload"[^>]*>[^<]*<span[^>]*>[^<]*<\/span>AI<\/button>/);
  assert.doesNotMatch(nav,/<a[^>]*href=/,'main navigation must not open a separate HUD');
});

test('Bundled native script and CSS match reviewable workload sources',()=>{
  assert.ok(html.includes(popup.trim()),'Runtime bundle must contain exact Workload module code');
  assert.ok(html.includes(css.trim()),'Runtime bundle must contain exact reviewed Workload CSS');
  // Native HUD retains its own stylesheet; check reviewed scoped selector rules,
  // not a single contiguous CSS blob that may be separated by legacy styles.
  for(const rule of [
    '#rovor-workload-popup{display:flex',
    '#rovor-workload-popup .wl-matrix-scroll',
    '#workloadPanel .wl-compact-row',
    '/* Refine mobile density without altering the original panel size or grid. */'
  ]){
    assert.ok(css.includes(rule),'Reviewable CSS missing '+rule);
    assert.ok(html.includes(rule),'Runtime HUD CSS missing '+rule);
  }
  assert.ok(css.includes('#workloadPanel .wl-compact'));
  assert.ok(css.includes('#rovor-workload-popup .wl-cell'));
});

test('Popup JavaScript and existing inline HUD script compile',()=>{
  assert.doesNotThrow(()=>new vm.Script(popup,{filename:'workload-popup.js'}));
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length>=1,'native inline script exists');
  for(const m of scripts) assert.doesNotThrow(()=>new vm.Script(m[1]));
});

test('Archived full-popup remains explicit; home preview now reads current authenticated call logs',()=>{
  assert.ok(!html.includes('src="./workload-popup.js"'));
  assert.ok(!html.includes('href="./workload-popup.css"'));
  assert.match(popup,/NO VERIFIED LIVE MODEL TELEMETRY/);
  assert.match(popup,/demo:false,employee:/);
  assert.match(popup,/const MODEL_IDS=/);
  assert.match(popup,/north-mini-code:free/);
  assert.match(popup,/EMPLOYEES\.map/);
  assert.match(popup,/VIEW SAMPLE LAYOUT/);
  assert.match(popup,/function mountPreview\(container,openDetails\)/);
  assert.match(popup,/historical owner-shared report, not current activity/);
  assert.match(popup,/timeZoneName:'short'/);
  assert.match(popup,/fetch\('\/api\/hud\/omniroute\/hosted-usage\?view=summary'/);
  assert.match(popup,/credentials:'same-origin',cache:'no-store'/);
  assert.match(popup,/REQUEST LOG ≠ QUOTA OR VERIFIED MODEL ADMISSION/);
  assert.match(popup,/data-wl-compact-provider/);
  assert.match(css,/#workloadPanel \.wl-home-provider-grid/);
  assert.doesNotMatch(popup,/(XMLHttpRequest|localStorage|sessionStorage|Authorization|Bearer)/);
  assert.doesNotMatch(css,/(^|\n)\s*(html|body|\.hud|\.nav)\s*\{/);
});

test('Cloudflare Workload drawer hands off to real private nine-provider report, not static Mac archive',()=>{
  const liveBoard=fs.readFileSync(path.join(root,'native-v8-9','live-quota-board.js'),'utf8');
  assert.match(liveBoard,/const isOriginal=n=>n\.querySelector\('h3'\)\?\.textContent\?\.trim\(\)==='YOUR OMNIROUTE CONNECTIONS'/);
  assert.match(html,/PRIVATE CLOUD WORKLOAD \/ LIVE REQUEST ACTIVITY/);
  const context={
    window:{ROVOR_QUOTA_BOARD:{start(){}}},
    document:{createElement(){return{
      id:'',innerHTML:'',addEventListener(){},querySelector(){return null}
    }}},
    Number,Math,Array,Object,String
  };
  vm.runInNewContext(popup,context,{filename:'workload-popup.js'});
  const host={replaceChildren(){},append(node){this.child=node}};
  context.window.ROVOR_WORKLOAD.mount(host);
  assert.match(host.child.innerHTML,/<h3>YOUR OMNIROUTE CONNECTIONS<\/h3>/);
  assert.match(host.child.innerHTML,/Unknown quotas remain unknown/);
  assert.doesNotMatch(host.child.innerHTML,/LAST MAC REPORT|VIEW SAMPLE LAYOUT|31 JOB CLAIMS/);
  assert.ok(html.includes(popup.trim()),'original shipped HUD must contain the cloud handoff exactly');
});

test('Popup interaction switches between heatmap, model list, routing and sample mode',()=>{
  let root;
  const context={
    window:{},
    document:{createElement(){root={
      id:'',innerHTML:'',handlers:{},contains(){return true},
      addEventListener(name,fn){this.handlers[name]=fn}
    };return root}},
    Number,Math,Array,Object,String
  };
  vm.runInNewContext(popup,context,{filename:'workload-popup.js'});
  const host={replaceChildren(){},append(node){this.child=node}};
  context.window.ROVOR_WORKLOAD.mount(host);
  assert.match(host.child.innerHTML,/NO VERIFIED LIVE MODEL TELEMETRY/);
  assert.match(host.child.innerHTML,/LAST MAC REPORT \/ 31 JOB CLAIMS/);
  const click=host.child.handlers.click;
  const interact=(dataset)=>click({target:{closest(){return{
      dataset,hasAttribute(attr){
        const names={'data-wl-demo':'wlDemo','data-wl-tab':'wlTab','data-wl-period':'wlPeriod','data-wl-employee':'wlEmployee','data-wl-model':'wlModel','data-wl-cell':'wlCell'};
        return Object.prototype.hasOwnProperty.call(dataset,names[attr]);
      }
    }}}});
  interact({wlTab:'models'});
  assert.match(host.child.innerHTML,/REPORTED MODEL IDENTITIES/);
  interact({wlDemo:''});
  assert.match(host.child.innerHTML,/DEMONSTRATION — SYNTHETIC NUMBERS/);
  interact({wlTab:'routing'});
  assert.match(host.child.innerHTML,/Conceptual routing diagram/);
  interact({wlDemo:''});
  assert.match(host.child.innerHTML,/NO VERIFIED LIVE MODEL TELEMETRY/);
});

test('Compact preview shows nine provider choices, eight employees, refresh and full Workload drilldown',()=>{
  const nodes=[];
  const sandbox={
    window:{},fetch:async()=>({ok:false}),setInterval:()=>1,
    document:{hidden:false,activeElement:null,addEventListener(){},
      createElement(){const n={innerHTML:'',handlers:{},contains(){return true},
        addEventListener(type,fn){this.handlers[type]=fn}
      };nodes.push(n);return n;}},
    Number,Math,Array,Object,String,Date,Set,Map
  };
  vm.runInNewContext(popup,sandbox);
  let opened=0;
  const host={replaceChildren(){},append(node){this.child=node}};
  sandbox.window.ROVOR_WORKLOAD.mountPreview(host,()=>opened++);
  assert.equal((host.child.innerHTML.match(/data-wl-compact-provider="/g)||[]).length,9);
  assert.match(host.child.innerHTML,/PROVIDERS/);
  assert.match(host.child.innerHTML,/PRIVATE HUD ONLY/);
  assert.match(host.child.innerHTML,/READ AGAIN/);
  assert.match(host.child.innerHTML,/NO HOSTED READING/);
  assert.doesNotMatch(host.child.innerHTML,/03 OLD|OCT 24 ARCHIVE/);
  const click=dataset=>host.child.handlers.click({target:{closest(){return{
    dataset,hasAttribute(attr){
      if(attr==='data-wl-compact-tab')return dataset.wlCompactTab!==undefined;
      if(attr==='data-wl-compact-provider')return dataset.wlCompactProvider!==undefined;
      if(attr==='data-wl-compact-employee')return dataset.wlCompactEmployee!==undefined;
      if(attr==='data-wl-open-report')return dataset.wlOpenReport!==undefined;
      if(attr==='data-wl-refresh')return dataset.wlRefresh!==undefined;
      return false;
    }
  }}}});
  click({wlCompactTab:'employees'});
  assert.equal((host.child.innerHTML.match(/data-wl-compact-employee="/g)||[]).length,8);
  assert.match(host.child.innerHTML,/Walter/);
  assert.match(host.child.innerHTML,/Hank/);
  click({wlCompactEmployee:'jane'});
  assert.equal(opened,1);
  sandbox.window.ROVOR_WORKLOAD.mount(host);
  assert.match(host.child.innerHTML,/JANE × North Mini Code/);
});

test('Workload selection survives unrelated refresh remount, resets after popup close',()=>{
  const context={window:{},document:{createElement(){return{
    innerHTML:'',handlers:{},contains(){return true},querySelector(){return null},
    addEventListener(type,fn){this.handlers[type]=fn}
  }}},Number,Math,Array,Object,String};
  vm.runInNewContext(popup,context);
  const host={child:null,replaceChildren(){},append(node){this.child=node},querySelector(){return null}};
  context.window.ROVOR_WORKLOAD.mount(host);
  const click=dataset=>host.child.handlers.click({target:{closest(){return{
    dataset,hasAttribute(attr){
      if(attr==='data-wl-tab')return Object.hasOwn(dataset,'wlTab');
      if(attr==='data-wl-demo')return Object.hasOwn(dataset,'wlDemo');
      return false;
    }
  }}}});
  click({wlTab:'models'});
  assert.equal((host.child.innerHTML.match(/wl-model-entry/g)||[]).length>0,true);
  click({wlDemo:''});
  assert.match(host.child.innerHTML,/DEMONSTRATION — SYNTHETIC NUMBERS/);
  context.window.ROVOR_WORKLOAD.mount(host);
  assert.match(host.child.innerHTML,/REPORTED MODEL IDENTITIES/);
  assert.match(host.child.innerHTML,/DEMONSTRATION — SYNTHETIC NUMBERS/);
  context.window.ROVOR_WORKLOAD.resetPopup();
  context.window.ROVOR_WORKLOAD.mount(host);
  assert.match(host.child.innerHTML,/NO VERIFIED LIVE MODEL TELEMETRY/);
  assert.match(host.child.innerHTML,/LAST MAC REPORT/);
});


test('Observed outcomes are historical job attempts, never fabricated model usage',()=>{
  const context={window:{},document:{createElement(){return {innerHTML:'',addEventListener(){}}}}};
  vm.runInNewContext(popup,context);
  const host={replaceChildren(){},append(node){this.child=node}};
  context.window.ROVOR_WORKLOAD.mount(host);
  const rendered=host.child.innerHTML;
  assert.match(rendered,/historical owner-shared report, not current activity/);
  assert.match(rendered,/10 \/ 31/);
  assert.match(rendered,/12 \/ 31/);
  assert.match(rendered,/8 \/ 31/);
  assert.match(rendered,/1 \/ 31/);
  assert.match(rendered,/--wl-share:32.3%/);
  assert.match(rendered,/Live link missing/);
  assert.match(rendered,/issuecomment-6382848776/);
  assert.doesNotMatch(rendered,/data-active="yes"/);
  // The home preview is no longer a three-model archive. The full drawer
  // preserves historical report evidence, while home uses the private D1 log.
  assert.match(popup,/North Mini Code/);
  assert.match(popup,/Nemotron 3 Ultra/);
  assert.match(popup,/Nemotron 3.5 Super VL/);
  assert.doesNotMatch(rendered,/>M0[1-9]</);
});

test('private home reads cloud only, displays dated partial allowance, opens exact provider report',async()=>{
  const navigations=[],requests=[],now=Date.now();
  const host={replaceChildren(){},append(node){this.child=node}};
  const sandbox={window:{location:{hostname:'rovor-hud-telemetry.rovordigital.workers.dev',assign:url=>navigations.push(url)}},
    fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>({
     source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,
     observed_at:now-3600000,providers:[{provider:'groq',calls:3,ok:2,tokens:11,limits:[
       {key:'requests_per_day',total:20,left:17,used:3,reset:now-1000,currency:null}]}]})}},
    setInterval:()=>1,document:{hidden:false,activeElement:null,addEventListener(){},createElement(){return {
      innerHTML:'',handlers:{},contains(){return true},addEventListener(type,fn){this.handlers[type]=fn}
    }}},Number,Math,Array,Object,String,Date,Set,Map,AbortSignal
  };
  vm.runInNewContext(popup,sandbox);
  sandbox.window.ROVOR_WORKLOAD.mountPreview(host,()=>{throw Error('private provider must navigate to hosted report')});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.length,1);assert.equal(requests[0].url,'/api/hud/omniroute/hosted-usage?view=summary');
  assert.equal(requests[0].options.credentials,'same-origin');
  assert.match(host.child.innerHTML,/SAVED CLOUD READ · DATED · 1 \/ 9/);
  assert.match(host.child.innerHTML,/3 LOGGED CALLS/);
  assert.match(host.child.innerHTML,/17 \/ 20 requests\/day left · reset passed/);
  assert.match(host.child.innerHTML,/NO HOSTED READING/);
  assert.match(host.child.innerHTML,/CLOUD USAGE &amp; REFRESH/);
  host.child.handlers.click({target:{closest(){return{dataset:{wlCompactProvider:'groq'},hasAttribute:a=>a==='data-wl-compact-provider'}}}});
  assert.deepEqual(navigations,['/usage?view=cloud#provider-groq']);
});
