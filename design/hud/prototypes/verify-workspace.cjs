const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const url='http://127.0.0.1:8765/design/hud/prototypes/workspace-lab.html';
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  const out=path.join(__dirname,'qa-local');fs.mkdirSync(out,{recursive:true});
  const result=[];
  for(const [w,h] of [[1440,900],[390,844],[320,667],[820,1180]]){
    const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',isMobile:w<600,hasTouch:w<600});
    const page=await ctx.newPage();const errors=[],external=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8765/'))external.push(r.url());if(r.method()!=='GET')writes.push(r.method());});
    await page.goto(url);await page.locator('.ma-node').first().waitFor({state:'attached'});
    assert.equal(await page.locator('.ma-node').count(),9);
    assert.equal(await page.locator('.ma-row').count(),9);
    for(const variant of ['mission','atlas','studio']){
      await page.locator('button[data-variant='+variant+']').click();
      assert.equal(await page.locator('body').getAttribute('data-variant'),variant);
      const geometry=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth,nav:document.querySelector('nav').getBoundingClientRect().bottom,visibleButtons:[...document.querySelectorAll('main button,.sidebar nav button')].filter(b=>b.getClientRects().length&&getComputedStyle(b).visibility==='visible').map(b=>({text:b.textContent.trim(),height:b.getBoundingClientRect().height}))}));
      assert(geometry.scroll<=w+2,JSON.stringify(geometry));
      assert(geometry.visibleButtons.every(b=>b.height>=44),JSON.stringify(geometry.visibleButtons));
      if(w===1440||w===390)await page.screenshot({path:path.join(out,w+'-'+variant+'.png'),fullPage:false});
      const perf=await page.evaluate(async ()=>{
        const buttons=[...document.querySelectorAll('.ma-node,.ma-row')].filter(b=>b.getClientRects().length);
        const samples=[];
        for(let i=0;i<12;i++){
          const start=performance.now();buttons[i%buttons.length].click();
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          samples.push(performance.now()-start);
        }
        samples.sort((a,b)=>a-b);
        return {p50:Math.round(samples[Math.floor(samples.length*.5)]),p95:Math.round(samples[Math.ceil(samples.length*.95)-1])};
      });
      assert(perf.p95<200,JSON.stringify({w,h,variant,perf}));
      result.push({w,h,variant,width:geometry.scroll,touch:geometry.visibleButtons.length,localSelectionLatencyMs:perf});
    }
    await page.locator('button[data-variant=atlas]').click();
    const gpu=page.locator(w<=350?'.ma-row':'.ma-node').filter({hasText:'NVIDIA'});
    await gpu.click();assert.equal(await page.locator('.ma-inspector-title').innerText(),'NVIDIA');
    if(w<=620){const bounds=await page.locator('#inspector').boundingBox();assert(bounds.y< h-90,JSON.stringify(bounds));}
    assert.match(await page.locator('.ma-inspector-state').innerText(),/0 logged calls/);
    assert.equal(await page.locator('.ma-stat').filter({hasText:'Logged success rate'}).locator('strong').innerText(),'—');
    await page.locator('#fixture-state').selectOption('Stale');assert.match(await page.locator('.ma-freshness').innerText(),/Saved log · dated/);
    assert.equal(await page.locator('.ma-hub-value').innerText(),'8/9');
    await page.locator('#fixture-state').selectOption('Missing');assert.match(await page.locator('.ma-freshness').innerText(),/No reported evidence/);
    assert.equal(await page.locator('.ma-hub-value').innerText(),'—');
    assert.equal(await page.locator('.ma-node[aria-pressed=true] .ma-node-name').textContent(),'NVIDIA');
    assert.equal(await page.locator('.ma-inspector-stats .ma-stat strong').first().innerText(),'—');
    await page.locator('#fixture-state').selectOption('Partial');assert.equal(await page.locator('.ma-inspector-stats .ma-stat strong').last().innerText(),'—');
    await page.locator('#fixture-state').selectOption('Fresh');
    const groq=page.locator(w<=350?'.ma-row':'.ma-node').filter({hasText:'Groq'});await groq.click();
    assert.match(await page.locator('.ma-limit-value').innerText(),/989 \/ 1,000 left/);
    await gpu.click();
    await page.locator('.ma-inspector-open').click();assert.equal(await page.locator('body').getAttribute('data-variant'),'studio');assert.equal(await page.locator('.ma-row[aria-pressed=true] .ma-row-name').innerText(),'NVIDIA');
    await page.locator('#ask').click();assert.equal(await page.locator('#lab-dialog').isVisible(),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#lab-dialog').isVisible(),false);assert.equal(await page.evaluate(()=>document.activeElement.id),'ask');
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);
    await ctx.close();
  }
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2));
  console.log('PASS',result.length,'variant/viewport checks; selected data, stale/zero/partial, keyboard, no external/POST. Worst local selection-to-two-frames p95:',Math.max(...result.map(x=>x.localSelectionLatencyMs.p95)),'ms (fixture, not production).');
  await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
