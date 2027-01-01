import './test_hud_native_media.mjs'; // Verify immutable video revisions and private playback in protected releases.
import './test_hud_native_voice.mjs';
import './test_hud_hosted_model_usage.mjs'; // Keep hosted evidence checks in the protected HUD release suite.
import './test_hud_caption_timing.mjs'; // Exercise the private local caption checker in protected releases.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import worker, {handle, latest, sanitize, inspectPublicWebsite, inspectSearchDiscovery} from '../integrations/hud-cloud/worker.mjs';
import {publishOnce, fitSnapshot, validateTarget, isAllowedLocalReadPath, hudWriterCredential} from '../tools/hud_telemetry_publisher.mjs';
import {HUD_PROVIDERS, reduceCallLogs} from '../tools/hud_provider_usage.mjs';

test('telemetry publisher uses the existing Cloudflare writer Keychain entry, with legacy fallback', async () => {
  const calls = [];
  const read = async service => {
    calls.push(service);
    return service === 'rovordigital.hud.cloudflare.writer' ? 'existing-private-token' : null;
  };
  assert.equal(await hudWriterCredential(read), 'existing-private-token');
  assert.deepEqual(calls, ['rovordigital.hud.cloudflare.writer']);

  const fallbackCalls = [];
  const fallback = async service => {
    fallbackCalls.push(service);
    return service === 'rovordigital.hud.writer' ? 'legacy-private-token' : null;
  };
  assert.equal(await hudWriterCredential(fallback), 'legacy-private-token');
  assert.deepEqual(fallbackCalls, ['rovordigital.hud.cloudflare.writer', 'rovordigital.hud.writer']);
  assert.equal(await hudWriterCredential(async () => null), null);
});

const NOW = Date.parse('2026-10-24T20:00:00Z');
const WRITER = 'w'.repeat(48), READER = 'r'.repeat(48);
function sample(period = '24h', at = NOW) {
  return {source: 'local_omniroute_read_only_bridge', snapshot_at: new Date(at).toISOString(), period,
    request_count: 4, connection_count: 1, usage_coverage: 'complete_aggregate',
    models: [{id: 'model-a', name: 'model-a', provider: 'provider-a', requests: 4, tokens: 100, request_share_percent: 100}],
    connections: [{provider: 'provider-a', name: 'provider-a', connection_count: 1, enabled_count: 1}],
    workforce: {source: 'existing_worker_sqlite_read_only', unassigned_jobs: 2,
      heartbeat: {available: true, recent: true, age_seconds: 1, last_tick_dispatch: 'paced_wait'},
      employees: ['walter', 'mike', 'jane', 'jesse', 'gale', 'gus', 'saul', 'hank'].map(id => ({id, status: 'queued',
        queued_jobs: 1, running_jobs: 0, host_heartbeat: true, online_verified: false, latest_job: null}))}};
}
function environment() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql', import.meta.url), 'utf8'));
  const DB = {prepare(query) {
    const stmt = sql.prepare(query); let args = [];
    const api = {bind(...values) { args = values; return api; },
      async first() { return stmt.get(...args) || null; },
      async all() { return {results: stmt.all(...args)}; },
      async run() { return {meta: {changes: Number(stmt.run(...args).changes)}}; }};
    return api;
  }, async batch(statements) {
    sql.exec('BEGIN');
    try { const results = []; for (const s of statements) results.push(await s.run()); sql.exec('COMMIT'); return results; }
    catch (e) { sql.exec('ROLLBACK'); throw e; }
  }};
  return {DB, HUD_WRITER_TOKEN: WRITER, HUD_READER_TOKEN: READER};
}
function request(route, {token = READER, method = 'GET', body} = {}) {
  return new Request('https://hud.example' + route, {method,
    headers: token ? {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'} : {},
    ...(body !== undefined ? {body: JSON.stringify(body)} : {})});
}
const ingest = (env, doc = sample(), now = NOW) => handle(request('/api/hud/ingest', {token: WRITER, method: 'POST', body: doc}), env, now);

test('reader cannot upload, writer cannot read, no anonymous data', async () => {
  const env = environment();
  for (const r of [request('/api/hud/status', {token: null}), request('/api/hud/status', {token: WRITER}),
    request('/api/hud/ingest', {method: 'POST', body: sample()})]) assert.equal((await handle(r, env, NOW)).status, 401);
});
test('shared or absent credentials fail closed', async () => {
  const env = environment(); env.HUD_READER_TOKEN = WRITER;
  assert.equal((await handle(request('/api/hud/status', {token: WRITER}), env, NOW)).status, 503);
  env.HUD_READER_TOKEN = ''; assert.equal((await handle(request('/api/hud/status', {token: ''}), env, NOW)).status, 401);
});
test('empty service explicitly says never received', async () => {
  assert.equal((await latest(environment().DB, '24h', NOW)).connection, 'never_received');
});
test('stores all periods separately and existing HUD response preserves source timestamp', async () => {
  const env = environment();
  for (const period of ['1m', '1h', '24h', '7d']) assert.equal((await ingest(env, sample(period))).status, 200);
  const data = await (await handle(request('/api/hud/omniroute?period=1h'), env, NOW)).json();
  assert.equal(data.period, '1h'); assert.equal(data.snapshot_at, sample().snapshot_at); assert.equal(data.transport.connection, 'fresh');
  const minute=await (await handle(request('/api/hud/omniroute?period=1m'),env,NOW)).json();
  assert.equal(minute.period,'1m'); assert.equal(minute.transport.connection,'fresh');
  assert.equal((await latest(env.DB,'1m',NOW)).snapshot.request_count,4);
});
test('closure and restart preserve reports through durable database, stale report remains stale', async () => {
  const env = environment(); await ingest(env);
  const reopened = {...env};
  const data = await (await handle(request('/api/hud/status'), reopened, NOW + 60000)).json();
  assert.equal(data.connection, 'stale'); assert.equal(data.age_seconds, 60); assert.equal(data.snapshot.request_count, 4);
  assert.equal(data.snapshot.workforce.employees[0].online_verified, false);
});
test('old upload and duplicate cannot overwrite current state or refresh receipt time', async () => {
  const env = environment(); await ingest(env);
  assert.equal((await (await ingest(env, sample(), NOW + 5000)).json()).accepted, false);
  const old = sample('24h', NOW - 1000); old.request_count = 99;
  assert.equal((await (await ingest(env, old, NOW + 5000)).json()).accepted, false);
  const data = await latest(env.DB, '24h', NOW + 60000);
  assert.equal(data.received_at, new Date(NOW).toISOString()); assert.equal(data.snapshot.request_count, 4);
});
test('rejects stale and future source clocks', async () => {
  for (const age of [-5001, 120001]) assert.equal((await ingest(environment(), sample('24h', NOW - age))).status, 400);
});
test('history deduplicates minute, excludes other periods, prunes after 24 hours', async () => {
  const env = environment(); await ingest(env); await ingest(env, sample('24h', NOW + 1000), NOW + 1000);
  await ingest(env, sample('1h', NOW + 61000), NOW + 61000);
  let data = await (await handle(request('/api/hud/history'), env, NOW + 61000)).json(); assert.equal(data.snapshots.length, 1);
  const tomorrow = NOW + 86460000; await ingest(env, sample('24h', tomorrow), tomorrow);
  data = await (await handle(request('/api/hud/history'), env, tomorrow)).json(); assert.equal(data.snapshots.length, 1);
  assert.equal(data.snapshots[0].snapshot.snapshot_at, new Date(tomorrow).toISOString());
});
test('allowlist removes private fields including nested workforce output', () => {
  const doc = sample(); doc.api_key = 'secret'; doc.workforce.private_path = '/secret'; doc.models[0].prompt = 'secret';
  doc.workforce.employees[0].output = 'secret';
  assert.equal(JSON.stringify(sanitize(doc, NOW)).includes('secret'), false);
});
test('rejects malformed counts, ratios, duplicates and employee role substitution', () => {
  const changes = [d => d.request_count = -1, d => d.models[0].tokens = '10', d => d.models[0].request_share_percent = 101,
    d => d.models.push(d.models[0]), d => d.workforce.employees[0].id = 'unknown',
    d => d.workforce.employees[1].id = 'walter', d => d.workforce.employees[0].online_verified = 'yes',
    d => d.connection_count = 9, d => d.models[0].requests = 8];
  for (const change of changes) { const d = sample(); change(d); assert.throws(() => sanitize(d, NOW)); }
});
test('Mac dispatch counters reach private HUD, unknown or stale values remain unknown', async () => {
  const env = environment(), doc = sample();
  doc.workforce.dispatch = {
    status:'recent_scheduler_report',reason:'paced_wait',
    claims_last_24h:46,max_claims_24h:50,
    queued:1,running:0,needs_review:92,last_tick_executed:0,
    next_eligible_at: NOW / 1000 + 900,
    secret:'DO_NOT_EXPOSE'
  };
  assert.equal((await ingest(env,doc)).status,200);
  const received=await (await handle(request('/api/hud/omniroute'),env,NOW)).json();
  assert.equal(received.workforce.dispatch.reason,'paced_wait');
  assert.equal(received.workforce.dispatch.claims_last_24h,46);
  assert.equal(received.workforce.dispatch.needs_review,92);
  assert.equal(received.workforce.dispatch.last_tick_executed,0);
  assert.equal(JSON.stringify(received).includes('DO_NOT_EXPOSE'),false);
  const old=sample();old.workforce.dispatch={status:'unavailable_or_stale'};
  assert.equal(sanitize(old,NOW).workforce.dispatch.status,'unavailable_or_stale');
  old.workforce.dispatch=doc.workforce.dispatch;
  old.workforce.heartbeat.recent=false;
  assert.equal(sanitize(old,NOW).workforce.dispatch.status,'unavailable_or_stale');
  old.workforce.heartbeat.recent=true;
  old.workforce.dispatch.next_eligible_at = NOW / 1000 + 9999999;
  assert.throws(()=>sanitize(old,NOW));
  old.workforce.dispatch.next_eligible_at = null;
  old.workforce.dispatch.claims_last_24h='46';
  assert.throws(()=>sanitize(old,NOW));
});

test('missing worker evidence remains unavailable rather than inventing employees', async () => {
  const d = sample(); d.workforce = {source: 'worker_state_unavailable', employees: [], heartbeat: {available: false}};
  assert.deepEqual(sanitize(d, NOW).workforce.employees, []);
});
test('untrusted huge bodies and invalid periods are rejected', async () => {
  const env = environment();
  assert.equal((await handle(request('/api/hud/ingest', {token: WRITER, method: 'POST', body: {x: 'x'.repeat(40000)}}), env, NOW)).status, 400);
  assert.equal((await handle(request('/api/hud/status?period=forever'), env, NOW)).status, 400);
});
test('read-only MCP returns evidence and staleness without dispatch tools', async () => {
  const env = environment(); await ingest(env);
  const rpc = async (method, params) => (await handle(request('/mcp', {method: 'POST', body: {jsonrpc: '2.0', id: 1, method, params}}), env, NOW + 60000)).json();
  const list = await rpc('tools/list'); assert.deepEqual(list.result.tools.map(t => t.name), ['rovor_workforce_status']);
  const call = await rpc('tools/call', {name: 'rovor_workforce_status', arguments: {period: '24h'}});
  const data=JSON.parse(call.result.content[0].text);
  assert.equal(data.source,'production_hud');assert.equal(data.production_status,'unavailable');assert.equal(data.selectable_providers,null);assert.equal(data.selectable_routes,null);assert.equal(data.verified_outputs_30d,null);assert(!Object.hasOwn(data,'snapshot'));
  assert.equal((await rpc('tools/call', {name: 'run_job'})).error.code, -32601);
});
test('publisher uses only pinned HTTPS ingest, no cookies or redirects, exact evidence', async () => {
  const sent = [];
  await publishOnce({origin: 'https://hud.example', token: WRITER, collect: async p => sample(p), workers: async () => sample().workforce,
    send: async (url, options) => { sent.push({url, options}); return Response.json({accepted: true}); }});
  assert.equal(sent.length, 4);
  for (const {url, options} of sent) {
    assert.equal(url, 'https://hud.example/api/hud/ingest'); assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer ' + WRITER); assert.equal(JSON.parse(options.body).snapshot_at, sample().snapshot_at);
  }
  for (const value of ['http://hud.example', 'https://hud.example/#secret', 'https://a:b@hud.example', 'https://hud.example/path', 'https://hud.example/?token=secret']) assert.throws(() => validateTarget(value));
});
test('publisher trims oversized per-model usage instead of going dark', async () => {
  const model = (i, hot) => ({model_id: 'model-' + i, attempts_rolling_minute: 0, attempts_rolling_hour: hot ? 5 : 0, attempts_pacific_day: hot ? 9 : 1});
  const big = {...sample(), request_usage: {source: 'omniroute_durable_call_logs', coverage: 'complete', providers: [
    {provider: 'groq', models: Array.from({length: 400}, (_, i) => model(i, i === 399))}]}};
  const fit = fitSnapshot(big);
  assert.ok(Buffer.byteLength(JSON.stringify(fit)) <= 32768);
  assert.equal(fit.request_usage.coverage, 'partial');
  assert.equal(fit.request_usage.providers[0].models[0].model_id, 'model-399');
  const small = sample(); assert.equal(fitSnapshot(small), small);
});
test('publisher rejects duplicate or malformed successful acknowledgments', async () => {
  for (const body of [{accepted: false}, {}]) await assert.rejects(publishOnce({origin: 'https://hud.example', token: WRITER,
    collect: async p => sample(p), workers: async () => sample().workforce, send: async () => Response.json(body)}), /cloud_report_unconfirmed/);
});
test('publisher stops after rejection, does not retry or call models within one cycle', async () => {
  let sends = 0;
  await assert.rejects(publishOnce({origin: 'https://hud.example', token: WRITER, collect: async p => sample(p), workers: async () => sample().workforce,
    send: async () => { sends++; return new Response('{}', {status: 503}); }}));
  assert.equal(sends, 1);
});
test('Worker fetch entrypoint does not mistake execution context for the clock', async () => {
  const env = environment();
  assert.equal((await worker.fetch(request('/api/hud/status'), env, {waitUntil() {}})).status, 200);
});
test('browser sign-in requires same origin, sets private cookie, and reads without pairing links', async () => {
  const env = environment(); await ingest(env);
  const login = origin => handle(new Request('https://hud.example/login', {method: 'POST', headers: {'Content-Type': 'application/json', Origin: origin}, body: JSON.stringify({token: READER})}), env, NOW);
  assert.equal((await login('https://evil.example')).status, 403);
  const result = await login('https://hud.example'); assert.equal(result.status, 204);
  const cookie = result.headers.get('Set-Cookie'); assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/);
  const view = await handle(new Request('https://hud.example/api/hud/status', {headers: {Cookie: cookie.split(';')[0]}}), env, NOW);
  assert.equal(view.status, 200); assert.equal((await view.json()).connection, 'fresh');
  const post = await handle(new Request('https://hud.example/mcp', {method: 'POST', headers: {Cookie: cookie.split(';')[0]}, body: '{}'}), env, NOW);
  assert.equal(post.status, 401);
});
test('sign-in preserves only allowlisted native workspace deep links with the same login',async()=>{
 const env=environment(),page=await handle(new Request('https://hud.example/login'),env,NOW),html=await page.text();
 assert.match(html,/existing ROVOR access key to open Ask ROVOR, provider controls and the workforce/);
 assert.match(html,/No second sign-in is needed/);assert.doesNotMatch(html,/Owner access also unlocks|sign in as owner/i);
 assert.equal(page.status,200);assert.match(html,/Use your existing ROVOR access key/);assert.match(html,/autocomplete="current-password"/);
 assert.match(page.headers.get('Content-Security-Policy'),/connect-src 'self'/);
 assert(!html.includes(READER)&&!html.includes(WRITER));
 const script=/<script>([\s\S]*?)<\/script>/.exec(html)[1],{runInNewContext}=await import('node:vm');
 async function redirect(search,hash,ok=true,sessionStatus=204,input='fixture',loginStatus=ok?204:401){
  let target=null,submitted=0;const nodes={login:{},key:{value:input,focus(){}},submit:{disabled:false},status:{},'direct-login':{hidden:true}};
  runInNewContext(script,{document:{getElementById:id=>nodes[id]},URLSearchParams,location:{search,hash,replace:path=>{target=path;}},fetch:async(url,options)=>{
   submitted++;assert.equal(options.credentials,'same-origin');
   if(url==='/login'){assert.equal(JSON.parse(options.body).token,input.replace(/^[\s\u200B\uFEFF]+|[\s\u200B\uFEFF]+$/g,''));return {ok,status:loginStatus};}
   assert.equal(url,'/login/check');assert.equal(options.method,'GET');return {status:sessionStatus};
  }});
  await nodes.login.onsubmit({preventDefault(){}});
  assert.equal(submitted,ok?2:1);assert.equal(nodes.key.value,'');return {target,status:nodes.status.textContent,direct:nodes['direct-login'].hidden};
 }
 assert.equal((await redirect('','#workspace=network')).target,'/#workspace=network');
 assert.equal((await redirect('','#workspace=projects')).target,'/#workspace=projects');
 assert.equal((await redirect('?next=https://evil.invalid','#workspace=network&x=private')).target,'/');
 assert.equal((await redirect('?next=%2Fusage%3Fview%3Dcloud','#workspace=network')).target,'/usage?view=cloud');
 assert.equal((await redirect('?next=%2Fworkforce-review.html','#workspace=network')).target,'/workforce-review.html');
 const failed=await redirect('','#workspace=ai',false);assert.equal(failed.target,null);assert.match(failed.status,/Sign-in failed/);
 const blocked=await redirect('','#workspace=ai',true,401);assert.equal(blocked.target,null);assert.match(blocked.status,/key was accepted, but this browser did not retain/);assert.equal(blocked.direct,false);
 const rejected=await redirect('','#workspace=ai',false,401,'fixture',403);assert.match(rejected.status,/embedded browser rejected/);assert.equal(rejected.direct,false);
 assert.equal((await redirect('','#workspace=ai',true,204,'\u200B '+ 'a'.repeat(64)+' \uFEFF')).target,'/#workspace=ai');
});
test('original HUD is served behind authentication with automatic same-origin telemetry', async () => {
  const env = environment(); env.ASSETS = {fetch: async () => new Response('<html><body>Original HUD</body></html>', {headers: {'Content-Type': 'text/html'}})};
  assert.equal((await handle(request('/', {token: null}), env, NOW)).status, 303);
  const html = await (await handle(request('/'), env, NOW)).text();
  assert.match(html, /Original HUD/); assert.match(html, /ROVOR_START_OMNIROUTE/); assert.match(html, /credentials:'same-origin'/);
  assert.equal(html.includes(READER), false); assert.equal(html.includes(WRITER), false);
});

test('persistent reporter admits cached provider-limit reads, never inference paths', () => {
  assert.equal(isAllowedLocalReadPath('/api/providers'), true);
  assert.equal(isAllowedLocalReadPath('/api/usage/provider-limits'), true);
  assert.equal(isAllowedLocalReadPath('/api/usage/analytics?range=all'), true);
  assert.equal(isAllowedLocalReadPath('/api/usage/call-logs?limit=100'), true);
  for (const path of ['/v1/chat/completions', '/api/usage/provider-limits/refresh',
    '/api/providers/write', '/api/usage/provider-limits?refresh=true']) {
    assert.equal(isAllowedLocalReadPath(path), false, path);
  }
});

test('durable request usage survives authenticated Worker persistence and readback', async () => {
  const env = environment(), d = sample();
  d.request_usage = reduceCallLogs(HUD_PROVIDERS.map(provider => ({provider, isActive: true})), [
    {id: 'readback-1', timestamp: new Date(NOW - 1000).toISOString(), provider: 'gemini', model: 'gemini-2.5-flash', status: 200, tokensIn: 11, tokensOut: 7}
  ], {now: NOW});
  assert.doesNotThrow(() => sanitize(d, NOW));
  assert.equal((await ingest(env, d)).status, 200);
  const status = await (await handle(request('/api/hud/status?period=24h'), env, NOW)).json();
  const gemini = status.snapshot.request_usage.providers.find(p => p.provider === 'gemini');
  assert.equal(gemini.attempts_pacific_day, 1);
  assert.equal(gemini.input_tokens_recorded_pacific_day, 11);
  assert.equal(gemini.models[0].model_id, 'gemini-2.5-flash');
});

test('private HUD retains authenticated cached quota limits and recomputes percent', async () => {
  const env = environment(), d = sample();
  d.quota = {source: 'omniroute_provider_limits_cache', freshness: 'recent_provider_cache',
    apiKey: 'DO_NOT_LEAK',
    records: [{provider: 'provider-a', account_slot: 1, model_id: 'model-a',
      used: 9, total: 12, used_percent: 3, remaining: 999, unit: 'requests',
      fetched_at: new Date(NOW - 20000).toISOString(), reset_at: new Date(NOW + 60000).toISOString(),
      evidence: 'recent_authenticated_local_provider_cache', scope: 'model_on_provider_account',
      raw_key: 'DO_NOT_LEAK'}]};
  assert.equal((await ingest(env, d)).status, 200);
  const read = await (await handle(request('/api/hud/omniroute'), env, NOW)).json();
  assert.equal(read.quota.records.length, 1);
  assert.equal(read.quota.records[0].used_percent, 75);
  assert.equal(read.quota.records[0].remaining, 3);
  assert.equal(read.quota.records[0].reset_at, new Date(NOW + 60000).toISOString());
  assert.equal(JSON.stringify(read).includes('DO_NOT_LEAK'), false);
  const pastReset = await (await handle(request('/api/hud/omniroute'), env, NOW + 61000)).json();
  assert.equal(pastReset.quota.records.length, 0);
  assert.equal(pastReset.quota.freshness, 'no_fresh_supported_limits');
  assert.equal((await latest(env.DB, '24h', NOW)).snapshot.quota.records.length, 1);
});

test('missing, malformed, cross-provider and expired quotas never produce fictional bars', () => {
  assert.equal(sanitize(sample(), NOW).quota.records.length, 0);
  const base = () => {
    const d = sample();
    d.quota = {source: 'omniroute_provider_limits_cache', records: [{
      provider: 'provider-a', account_slot: 1, model_id: 'model-a',
      used: 1, total: 10, unit: 'tokens',
      fetched_at: new Date(NOW - 5000).toISOString(), reset_at: null,
      evidence: 'recent_authenticated_local_provider_cache', scope: 'model_on_provider_account'
    }]};
    return d;
  };
  for (const alter of [
    d => d.quota.records[0].provider = 'unknown',
    d => d.quota.records[0].account_slot = 2,
    d => d.quota.records[0].total = 0,
    d => d.quota.records[0].used = 11,
    d => d.quota.records[0].unit = 'dollars',
    d => d.quota.records[0].evidence = 'unverified',
    d => d.quota.records.push({...d.quota.records[0]}),
    d => d.quota.records[0].fetched_at = 'not a date'
  ]) {
    const d = base(); alter(d); assert.throws(() => sanitize(d, NOW));
  }
  const d = base(); d.quota.records[0].reset_at = new Date(NOW - 1).toISOString();
  assert.equal(sanitize(d, NOW).quota.records.length, 0);
});

test('private receiver checks nine sanitized connection slots and rejects identity leakage',()=>{
  const d=sample();
  d.connection_count=9;
  d.connections=[{provider:'groq',name:'groq',connection_count:6,enabled_count:5},
    {provider:'mistral',name:'mistral',connection_count:3,enabled_count:2}];
  d.models=[];
  d.request_count=0;
  d.connection_slots=[
    ...Array.from({length:6},(_,i)=>({provider:'groq',account_slot:i+1,enabled:i<5})),
    ...Array.from({length:3},(_,i)=>({provider:'mistral',account_slot:i+1,enabled:i<2}))];
  const safe=sanitize(d,NOW);
  assert.equal(safe.connection_slots.length,9);
  assert.equal(safe.connection_slots.filter(s=>s.enabled).length,7);
  assert.equal(JSON.stringify(safe).includes('apiKey'),false);
  const tamper=change=>{const e=structuredClone(d);change(e);assert.throws(()=>sanitize(e,NOW));};
  tamper(e=>e.connection_slots[0].provider='unknown-provider');
  tamper(e=>e.connection_slots[0].account_slot=2);
  tamper(e=>e.connection_slots[0].enabled='true');
  tamper(e=>e.connection_slots[0].enabled=false);
  tamper(e=>e.connection_slots.pop());
  // Legacy reporter remains usable, but does not claim per-account enabled status.
  delete d.connection_slots;
  assert.equal(sanitize(d,NOW).connection_slots,null);
});

test('HUD reporter CLI executes rather than silently returning success', () => {
  const script = new URL('../tools/hud_telemetry_publisher.mjs', import.meta.url);
  const attempt = spawnSync(process.execPath, [script.pathname, '--once'], {
    encoding: 'utf8', timeout: 10000,
    env: {...process.env, ROVOR_HUD_ORIGIN: 'http://not-a-secure-site.invalid'}
  });
  assert.equal(attempt.error, undefined);
  assert.notEqual(attempt.status, 0,
    'An invalid upload origin must not silently return success');
  assert.match(attempt.stderr, /HUD reporting requires a configured HTTPS origin/);
  assert.doesNotMatch(attempt.stdout, /HUD report delivered/);
});


test('Gemini project monitoring is owner-reader-only and never sends inference when not configured',async()=>{
 const env=environment();
 for(const token of [null,WRITER]){
  assert.equal((await handle(request('/api/hud/gemini/project-quota',{token}),env,NOW)).status,401);
 }
 const result=await handle(request('/api/hud/gemini/project-quota'),env,NOW);
 assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{source:'google_cloud_monitoring',status:'not_configured',models:[]});
 assert.equal((await handle(request('/api/hud/gemini/project-quota',{method:'POST',body:{}}),env,NOW)).status,405);
});

import {consoleServer} from '../integrations/hud-cloud/omniroute-door.mjs';
import {createHash} from 'node:crypto';
const ownerEntry='/api/hud/owner/omniroute',channelPath='/api/hud/omniroute/console-channel';
test('hosted OmniRoute requires the owner, explicit launch, pinned destination and one-use private exchange',async()=>{
 const env={...environment(),HUD_OWNER_TOKEN:'o'.repeat(48)};
 const origin='https://hud.example.workers.dev',domain='console-test.up.railway.app',door='https://'+domain;
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},
  body:JSON.stringify({token:env.HUD_OWNER_TOKEN})}),env,NOW);
 const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 const go=(method='GET',site=origin,when=NOW)=>handle(new Request(origin+ownerEntry,{method,headers:{Origin:site,Cookie:cookie}}),env,when);
 assert.equal((await handle(request(ownerEntry,{token:''}),env,NOW)).status,303);
 assert.equal((await handle(request(ownerEntry),env,NOW)).status,403);
 assert.equal((await handle(request(ownerEntry,{method:'POST'}),env,NOW)).status,403);
 assert.equal((await go()).status,503);
 assert.equal((await go('POST','https://other.example')).status,403);
 assert.equal((await handle(request(channelPath,{method:'POST',token:WRITER}),env,NOW)).status,401);
 // Bind an isolated test verifier, never an actual service token.
 const credential='a'.repeat(64),pin=createHash('sha256').update(credential).digest('hex');
 const source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs', import.meta.url),'utf8')
   .replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 let time=NOW;const calls=[];
 const send=async(url,opts)=>{
   if(url===origin+channelPath)return channel(new Request(url,opts),env.DB,time,r=>r.json());
   assert.ok(url.startsWith('http://omniroute.railway.internal:20128/'));calls.push(url);
   assert.ok(!JSON.stringify(opts).includes(credential));
   if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'native=example; HttpOnly; Secure; Path=/'}});
   return new Response('ok');
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,RAILWAY_PUBLIC_DOMAIN:domain,
  CONSOLE_SERVICE_SECRET:credential,CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>time);
 assert.equal(await gate.register(),'registered_204');
 const takeover=consoleServer({PRIVATE_HUD_ORIGIN:origin,RAILWAY_PUBLIC_DOMAIN:'other.up.railway.app',CONSOLE_SERVICE_SECRET:credential},send);
 assert.equal(await takeover.register(),'registered_409');
 const vps=consoleServer({PRIVATE_HUD_ORIGIN:origin,ROVOR_CONSOLE_DOMAIN:'omni.rovordigital.com',CONSOLE_SERVICE_SECRET:credential},send,()=>time);
 assert.equal(await vps.register(),'registered_409');
 assert.equal((await vps.fetch(new Request('https://omni.rovordigital.com/v1/models'))).status,403);
 const forged=consoleServer({PRIVATE_HUD_ORIGIN:origin,ROVOR_CONSOLE_DOMAIN:'omni.rovordigital.com.evil.example',CONSOLE_SERVICE_SECRET:credential},send);
 assert.equal(await forged.register(),'unconfigured');
 assert.equal((await channel(new Request(origin+channelPath,{method:'POST',headers:{Authorization:'Bearer '+credential},body:JSON.stringify({action:'register',healthy:true,origin:'https://omni.rovordigital.com.evil.example'})}),env.DB,time,r=>r.json())).status,400);
 assert.equal((await go()).status,200);
 assert.equal((await go()).headers.get('Referrer-Policy'),'origin');
 assert.equal((await go('POST','null')).status,403);
 assert.match((await go()).headers.get('Content-Security-Policy'),/form-action 'self'/);
 const handoff=async()=>{
   const page=await go('POST');assert.equal(page.status,200);
   const html=await page.text();assert.ok(html.includes(door+'/enter'));
   assert.ok(!html.includes(credential)&&!html.includes(env.HUD_OWNER_TOKEN));
   return html.match(/name="ticket" value="([a-f0-9]{64})"/)[1];
 };
 const use=(ticket,site=origin)=>gate.fetch(new Request(door+'/enter',{method:'POST',headers:{Origin:site,
    'Content-Length':'71','Content-Type':'application/x-www-form-urlencoded'},body:'ticket='+ticket}));
 const ticket=await handoff();
 assert.equal((await use(ticket,'https://elsewhere.test')).status,403);
 const response=await use(ticket);assert.equal(response.status,303);
 assert.equal(response.headers.get('Location'),'/dashboard/providers');
 const session=response.headers.getSetCookie()[0].split(';')[0];
 assert.equal((await use(ticket)).status,403);
 const visit=(path,c='')=>gate.fetch(new Request(door+path,{headers:{Cookie:c}}));
 assert.equal((await visit('/home')).status,403);
 assert.equal((await visit('/dashboard/providers')).status,403);
 assert.equal((await visit('/home',session)).status,200);
 assert.equal((await visit('/v1/models',session)).status,403);
 assert.equal((await visit('/api/v1/chat/completions',session)).status,403);
 const late=await handoff();time+=90001;
 assert.equal((await use(late)).status,403);
 time+=900000;assert.equal((await visit('/home',session)).status,403);
 assert.equal((await go('GET',origin,NOW+7*86400000+1)).status,403);
 assert.equal(calls.filter(x=>x.endsWith('/api/auth/login')).length,1);
});

test('private API usage separates connection checks, calls and recorded tokens',async()=>{
 const env=environment();
 assert.equal((await handle(request('/usage',{token:''}),env,NOW)).status,303);
 const {usageScreen,importSummary}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const ids=['openrouter','cloudflare-ai','cohere','sambanova','nvidia','mistral','groq','gemini','huggingface'];
 const rows=ids.map(provider=>({provider,calls:3,ok:1,ti:1,too:2,daily:2,completed:1,dt:2,extra:'ignore-me'}));
 const clean=importSummary({at:NOW,rows,meter:{used:7,limit:20,remaining:13,observed_at:NOW}},NOW);
 assert.ok(!JSON.stringify(clean).includes('ignore-me'));
 assert.equal(importSummary({at:NOW,rows:rows.map(r=>rows[0])},NOW),null);
 await env.DB.prepare('INSERT INTO hud_omni_import(id,observed_at,report) VALUES(1,?,?)').bind(NOW,JSON.stringify(clean)).run();
 const stored=await handle(request('/usage?view=history'),env,NOW);
 assert.equal(stored.status,200);const html=await stored.text();
 assert.ok(html.includes('27 model calls')&&html.includes('13 of 20 left'));
 assert.equal(html.split('<article>').length,10);
 const providers=ids.map(provider=>({provider:provider==='cloudflare-ai'?'cloudflare':provider,attempts_pacific_day:4,
  models:[{model_id:'connection-test',attempts_pacific_day:3},{model_id:'model',attempts_pacific_day:1,
   successes_pacific_day:1,failures_pacific_day:0,input_tokens_recorded_pacific_day:9,output_tokens_recorded_pacific_day:2,
   input_tokens_coverage_pacific_day:'complete',output_tokens_coverage_pacific_day:'complete'}]}));
 const log=await usageScreen(env.DB,{connection:'fresh',snapshot:{request_usage:{providers,source:'omniroute_durable_call_logs',
   freshness:'fresh',observed_at:new Date(NOW).toISOString(),pacific_day_reset:new Date(NOW+10000).toISOString()}}},NOW);
 const text=await log.text();assert.ok(text.includes('9 model calls · 99 tokens')&&text.includes('27 connection checks excluded'));
});

test('owner-only cloud usage keeps tickets separate and never exports key IDs or call rows',async()=>{
 const env=environment(),domain='test-private.up.railway.app',origin='https://hud.private.workers.dev';
 const {requestCounts,hostedReport,usageScreen}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const credential='f'.repeat(64),pin=createHash('sha256').update(credential).digest('hex');
 const source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8')
  .replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const send=async(url,opts)=>{
  if(url.startsWith(origin)){
   assert.ok(!opts.body.includes('private-id')&&!opts.body.includes('ignored-payload'));
   return channel(new Request(url,opts),env.DB,NOW,r=>r.json());
  }
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'auth_token=test; Path=/'}});
  assert.ok(!opts.method||opts.method==='GET');
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'private-id',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/private-id'))return Response.json({quotas:{requests_per_day:{used:1,total:20,remaining:19}}});
  assert.ok(url.includes('/api/usage/call-logs?excludeTests=1')&&url.includes('connectionId=private-id'));
  return Response.json({rows:['ignored-payload'],totals:{count:url.includes('status=ok')?2:3,inputTokens:7,outputTokens:6}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,RAILWAY_PUBLIC_DOMAIN:domain,CONSOLE_SERVICE_SECRET:credential,
  CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>NOW);
 assert.equal(await gate.register(),'registered_204');
 const req=new Request(origin+'/api/hud/owner/omniroute-usage',{method:'POST',headers:{Origin:origin}});
 let captured;
 const call=async(url,opts)=>{
  captured=opts.body;
  const wrong=await gate.fetch(new Request('https://'+domain+'/enter',{method:'POST',headers:{Origin:origin,
   'Content-Length':'71','Content-Type':'application/x-www-form-urlencoded'},body:'ticket='+captured}));
  assert.equal(wrong.status,403);
  return gate.fetch(new Request(url,{...opts,headers:{...opts.headers,'Content-Length':'64'}}));
 };
 assert.equal((await requestCounts(req,env.DB,false,NOW,call)).status,403);
 assert.equal((await requestCounts(req,env.DB,true,NOW,call)).status,303);
 assert.equal((await gate.fetch(new Request('https://'+domain+'/usage-refresh',{method:'POST',
  headers:{'Content-Type':'text/plain','Content-Length':'64'},body:captured}))).status,403);
 const out=await (await usageScreen(env.DB,null,NOW,'cloud')).text();
 assert.ok(out.includes('3 calls')&&out.includes('13 tokens')&&out.includes('19 of 20 left')&&out.includes('1 of 9'));
 assert.ok(!out.includes('private-id')&&!out.includes('ignored-payload'));
 assert.equal(hostedReport({at:NOW,rows:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[{key:'bad'}]}]},NOW),null);
});

test('registered VPS automatically maintains fresh allowance observations without a chat or employee job',async()=>{
 const env=environment(),vps='https://omni.rovordigital.com';
 const {scheduledHostedUsage,hostedUsageSnapshot,usageScreen}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 let now=NOW,calls=0,fail=false;
 const report=at=>({at,rows:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[{key:'requests_per_day',used:1,total:20,left:19,reset:null,currency:null}]}]});
 const publish=at=>env.DB.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report').bind(at,JSON.stringify(report(at))).run();
 await env.DB.prepare('INSERT INTO hud_omni_console(id,origin,registered_at) VALUES(1,?,?)').bind(vps,now).run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const get=async(url,opt)=>{assert.equal(url,vps+'/usage-refresh');assert.equal(opt.redirect,'manual');calls++;if(fail)return new Response(null,{status:503});await publish(now);return new Response(null,{status:204});};
 assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'refreshed');assert.equal(calls,1);
 now+=5*60000;assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'not_due');
 now+=5*60000;assert.deepEqual((await Promise.all([scheduledHostedUsage(env.DB,now,get),scheduledHostedUsage(env.DB,now,get)])).map(x=>x.state).sort(),['not_due','refreshed']);assert.equal(calls,2);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,now);assert.deepEqual((await hostedUsageSnapshot(env.DB,now)).refresh,{source:'registered_vps_usage_refresh_lease',state:'last_refresh_confirmed',last_attempt_at:now,next_eligible_at:now+10*60000});const saved=now;
 const page=await (await usageScreen(env.DB,null,now,'cloud')).text();assert.match(page,/Automatic VPS refresh confirmed at/);assert.match(page,/Next eligible after/);assert.match(page,/Your signed-in HUD session/);assert.match(page,/View connection in HUD/);assert.doesNotMatch(page,/chatgpt\.site|owner only/);
 now+=10*60000;fail=true;assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'unconfirmed');assert.equal(calls,3);
 now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'not_due');assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,saved);
 const evidence=(await hostedUsageSnapshot(env.DB,now)).refresh;assert.equal(evidence.state,'refresh_unconfirmed_backoff');assert.equal(evidence.last_attempt_at,saved+10*60000);assert.equal(evidence.next_eligible_at,saved+30*60000);
 assert.match(await (await usageScreen(env.DB,null,now,'cloud')).text(),/not yet confirmed/);
 now+=10*60000;fail=false;assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'refreshed');assert.equal(calls,4);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,get)).state,'not_due');assert.equal(calls,4);assert.match(await (await usageScreen(env.DB,null,now,'cloud')).text(),/paused by STOP/);
});
test('existing cloud cron reads pinned hosted usage automatically, deduplicates, respects STOP and preserves stale truth on failure',async()=>{
 const env=environment(),domain='test-private.up.railway.app',origin='https://hud.private.workers.dev';
 const {scheduledHostedUsage,hostedUsageSnapshot,requestCounts}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const credential='f'.repeat(64),pin=createHash('sha256').update(credential).digest('hex');
 const source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8')
  .replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 let now=NOW,refreshes=0,nativeReads=0,mode='ok',remaining=19;
 const send=async(url,opts)=>{
  if(url.startsWith(origin)){
   assert.ok(!opts.body.includes('private-slot')&&!opts.body.includes('unexportable'));
   return channel(new Request(url,opts),env.DB,now,r=>r.json());
  }
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'auth_token=test; Path=/'}});
  assert.ok(!opts.method||opts.method==='GET');nativeReads++;
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'private-slot',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/private-slot'))return Response.json({quotas:{requests_per_day:{used:20-remaining,total:20,remaining}}});
  if(url.includes('/api/models/catalog'))return Response.json({catalog:{}});
  assert.ok(url.includes('/api/usage/call-logs?excludeTests=1')&&url.includes('connectionId=private-slot'));
  return Response.json({rows:['unexportable'],totals:{count:0,inputTokens:0,outputTokens:0}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,RAILWAY_PUBLIC_DOMAIN:domain,CONSOLE_SERVICE_SECRET:credential,
  CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>now);
 const call=async(url,opts)=>{
  refreshes++;assert.equal(url,'https://'+domain+'/usage-refresh');assert.equal(opts.redirect,'manual');assert.match(opts.body,/^[a-f0-9]{64}$/);
  if(mode==='fail')return new Response(null,{status:503});
  if(mode==='redirect')return new Response(null,{status:307,headers:{Location:'https://unregistered.invalid/receive'}});
  if(mode==='false_success')return new Response(null,{status:204});
  return gate.fetch(new Request(url,{...opts,headers:{...opts.headers,'Content-Length':'64'}}));
 };
 assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'unregistered');
 assert.equal(await gate.register(),'registered_204');
 assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(refreshes,0);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const both=await Promise.all([scheduledHostedUsage(env.DB,now,call),scheduledHostedUsage(env.DB,now,call)]);
 assert.deepEqual(both.map(x=>x.state).sort(),['not_due','refreshed']);assert.equal(refreshes,1);
 const first=await hostedUsageSnapshot(env.DB,now);assert.equal(first.observed_at,now);assert.equal(first.providers[0].limits[0].left,19);assert(nativeReads>0);
 now+=5*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(refreshes,1);
 // Presence, a queue, and failed chat do not manufacture actual usage.
 await env.DB.prepare("INSERT INTO hud_hosted_chat_presence(id,demand_until,models) VALUES(1,?,'[]')").bind(now+60000).run();
 await env.DB.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at,finished_at) VALUES('fixture-failure','failed','groq/example',?,?)").bind(now-1000,now).run();
 await env.DB.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at) VALUES('fixture-queued','queued','groq/example',?)").bind(now).run();
 now+=5*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(refreshes,1);
 now+=19*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(refreshes,1);
 remaining=17;now+=60000+1;mode='false_success';
 assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'unconfirmed');assert.equal(refreshes,2);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,first.observed_at);
 const chatReceipt=async(id)=>env.DB.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at,finished_at,provider,actual_model,output_sha256,tokens_input,tokens_output,cost_usd,request_id) VALUES(?,'complete','groq/example',?,?,'groq','example',?,12,25,0,?)").bind(id,now-1000,now,'a'.repeat(64),id+'-request').run();
 // Even an actual new completion cannot cut short a failed read's backoff.
 await chatReceipt('fixture-complete-after-failure');
 mode='redirect';now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');
 now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'unconfirmed');assert.equal(refreshes,3);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,first.observed_at,'redirect must not advance saved reading');
 now+=20*60000;mode='ok';assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'refreshed');assert.equal(refreshes,4);
 const latest=await hostedUsageSnapshot(env.DB,now);assert.equal(latest.observed_at,now);assert.equal(latest.providers[0].limits[0].left,17);
 now+=2*60000;await chatReceipt('fixture-new-chat');
 now+=3*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');
 now+=5*60000;const accelerated=await Promise.all([scheduledHostedUsage(env.DB,now,call),scheduledHostedUsage(env.DB,now,call)]);
 assert.deepEqual(accelerated.map(x=>x.state).sort(),['not_due','refreshed']);assert.equal(refreshes,5);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,now);
 // The existing employee receipt path also accelerates after a successful idle lease.
 now+=1000;
 await env.DB.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES('fixture-employee','fixture','Mike','code_review','CSS','edit',?,'v1',?,'needs_review')").bind('b'.repeat(40),now).run();
 await env.DB.prepare("INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES('fixture-employee',?,'groq','groq/example','example',12,25,?,'fixture-employee-request',0)").bind('b'.repeat(64),now).run();
 now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'refreshed');assert.equal(refreshes,6);
 const afterEmployee=await hostedUsageSnapshot(env.DB,now);assert.equal(afterEmployee.observed_at,now);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 now+=30*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(refreshes,6);
 const req=new Request(origin+'/api/hud/owner/omniroute-usage',{method:'POST',headers:{Origin:origin}});
 assert.equal((await requestCounts(req,env.DB,false,now,call)).status,403);assert.equal(refreshes,6);
 mode='redirect';assert.equal((await requestCounts(req,env.DB,true,now,call)).status,503);assert.equal(refreshes,7);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,afterEmployee.observed_at);
 mode='fail';assert.equal((await requestCounts(req,env.DB,true,now,call)).status,503);assert.equal(refreshes,8);
 mode='ok';assert.equal((await requestCounts(req,env.DB,true,now,call)).status,303);assert.equal(refreshes,9);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,now);
 const native=new Request(origin+'/api/hud/owner/omniroute-usage',{method:'POST',headers:{Origin:origin,Accept:'application/json'}});
 assert.equal((await requestCounts(native,env.DB,false,now,call)).status,403);
 let response=await requestCounts(native,env.DB,true,now,call);assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{source:'hosted_omniroute_owner_refresh',state:'reused',observed_at:now,model_call_started:false});
 now+=120000;mode='false_success';response=await requestCounts(native,env.DB,true,now,call);
 assert.equal(response.status,503);assert.equal((await response.json()).error,'hosted_reading_unconfirmed');
 mode='ok';response=await requestCounts(native,env.DB,true,now,call);assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{source:'hosted_omniroute_owner_refresh',state:'refreshed',observed_at:now,model_call_started:false});
});

test('a sleeping private container gets time to wake before any native login',async()=>{
 let probes=0,loginCalls=0,registrations=0;
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:'https://example.site.workers.dev',
  RAILWAY_PUBLIC_DOMAIN:'example.up.railway.app',CONSOLE_SERVICE_SECRET:'a'.repeat(64)},async url=>{
   if(url.endsWith('/api/health')){
     if(++probes===1)throw Error('container not ready');
     return new Response('ok');
   }
   if(url.endsWith('/login'))loginCalls++;
   assert.ok(url.endsWith('/console-channel'));registrations++;return new Response(null,{status:204});
 });
 assert.equal(await gate.register(),'registered_204');
 assert.equal(probes,2);assert.equal(loginCalls,0);assert.equal(registrations,1);
});

test('hosted usage preserves readable rows when other providers or limits fail',async()=>{
 const {hostedCounts}=await import('../integrations/hud-cloud/omniroute-door.mjs');
 const {hostedReport}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const seen=[];
 const read=async path=>{
  seen.push(path);
  if(path==='/api/providers')return {connections:['groq','gemini','mistral','openrouter'].map(provider=>({provider,id:provider,isActive:true}))};
  if(path==='/api/usage/groq')return {quotas:{requests_per_day:{total:20,used:1,remaining:21},tokens_per_minute:{total:100,used:3,remaining:97}}};
  if(path.includes('connectionId=gemini'))throw Error('unavailable');
  if(path.includes('connectionId=mistral'))return {totals:{count:1,inputTokens:Number.MAX_SAFE_INTEGER,outputTokens:1}};
  return {totals:{count:path.includes('status=ok')?2:3,inputTokens:7,outputTokens:6}};
 };
 const result=await hostedCounts(read,()=>NOW);
 assert.deepEqual(result.rows.map(r=>r.provider),['openrouter','groq']);
 assert.deepEqual(result.rows[1].limits.map(q=>q.key),['tokens_per_minute']);
 assert.deepEqual(hostedReport(result,NOW),result);
 assert.ok(seen.every(p=>p==='/api/providers'||p.startsWith('/api/usage/')));
 const inventoryOnly=await hostedCounts(async path=>{
  if(path==='/api/providers')return {connections:[{provider:'groq',id:'groq'}]};
  throw Error('unavailable');
 },()=>NOW);
 assert.deepEqual(inventoryOnly.rows,[]);
 assert.deepEqual(inventoryOnly.inventory.find(r=>r.provider==='groq'),{provider:'groq',connection_count:1,enabled_count:null});
 assert.deepEqual(hostedReport(inventoryOnly,NOW),inventoryOnly);
 await assert.rejects(hostedCounts(async path=>{
  if(path==='/api/providers')return {connections:[{provider:'groq',id:'../unsafe'}]};
  throw Error('unavailable');
 },()=>NOW),/usage unavailable/);
});

test('native hosted usage is same private read boundary, sanitized and no gateway wake',async()=>{
 const env=environment(),route='/api/hud/omniroute/hosted-usage';
 for(const token of [null,WRITER])assert.equal((await handle(request(route,{token}),env,NOW)).status,401);
 const empty=await handle(request(route),env,NOW);
 assert.equal(empty.status,200);assert.equal(empty.headers.get('cache-control'),'no-store');
 assert.deepEqual(await empty.json(),{source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:null,providers:[],model_details:[]});
 const raw={at:NOW-1000,rows:[{provider:'groq',calls:3,ok:2,tokens:13,private_id:'do-not-return',limits:[{key:'requests_per_day',total:20,left:19,used:1,reset:null,currency:null,secret:'hidden'}]}]};
 await env.DB.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?)').bind(raw.at,JSON.stringify(raw)).run();
 const read=await handle(request(route),env,NOW);
 const report=await read.json();
 assert.equal(report.observed_at,raw.at);assert.equal(report.providers.length,1);
 assert.deepEqual(report.providers[0],{provider:'groq',calls:3,ok:2,tokens:13,limits:[{key:'requests_per_day',total:20,left:19,used:1,reset:null,currency:null}]});
 for(const token of [null,WRITER])assert.equal((await handle(request(route+'?view=summary',{token}),env,NOW)).status,401);
 const summary=await handle(request(route+'?view=summary'),env,NOW);
 assert.equal(summary.status,200);assert.equal(summary.headers.get('cache-control'),'no-store');
 const reduced=await summary.json();assert.equal(reduced.detail_mode,'summary');assert.deepEqual(reduced.model_details,[]);assert.deepEqual(reduced.providers,report.providers);
 assert.equal((await handle(request(route+'?view=summary&refresh=1'),env,NOW)).status,404);
 assert.equal((await handle(request(route+'?refresh=1'),env,NOW)).status,404);
 assert.equal((await handle(request(route,{method:'POST',body:{}}),env,NOW)).status,404);
 assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_omni_tickets').first()).n,0);
});


test('fixed public website tool retrieves real HTML metadata without executing scripts or following arbitrary destinations',async()=>{
 const calls=[],html='<html><head><title>Company Site</title><meta name="viewport" content="width=device-width"><meta name="description" content="hello"><link rel="canonical" href="https://rovordigital.com/"></head><body><a href="/a">A</a><script>credential-stealing-payload</script></body></html>';
 const send=async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(new Headers(opts.headers).has('Authorization'),false);return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}});};
 const r=await inspectPublicWebsite(send,NOW);
 assert.deepEqual(calls,['https://rovordigital.com/']);
 assert.equal(r.state,'inspected');assert.equal(r.title,'Company Site');assert.equal(r.viewport_tag,true);assert.equal(r.description_tag,true);assert.equal(r.canonical_tag,true);assert.equal(r.anchor_elements,1);
 assert.deepEqual(r.navigation,{source:'sampled_html_navigation',coverage:'complete',paths:['/a'],more:false,fragment_refs:0,relative_suppressed:false});
 assert.match(r.sha256,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(r),/credential-stealing-payload/);
 let redirects=0;
 assert.equal((await inspectPublicWebsite(async()=>{redirects++;return new Response(null,{status:302,headers:{Location:'https://example.org/private'}});},NOW)).state,'redirect_rejected');
 assert.equal(redirects,1);
 assert.equal((await inspectPublicWebsite(async()=>new Response('x',{headers:{'content-type':'application/pdf'}}),NOW)).state,'not_html');
 assert.equal((await inspectPublicWebsite(async()=>new Response('x',{headers:{'content-type':'text/html','content-length':'999999'}}),NOW)).state,'inspected');
 assert.equal((await inspectPublicWebsite(async()=>new Response(null,{status:404}),NOW)).http_status,404);
 assert.equal((await inspectPublicWebsite(async()=>{throw Error('example');},NOW)).state,'unavailable');
});

test('large public HTML is inspected as an explicitly bounded prefix, never as a full page',async()=>{
 const limit=512*1024,enc=new TextEncoder();
 let cancelled=false;
 const head=`<html><head><title>Actual website</title><meta name="viewport"><script>const fake='<meta name="description">';</script></head><body>`;
 const stream=new ReadableStream({start(c){c.enqueue(enc.encode(head));c.enqueue(enc.encode('x'.repeat(limit)));},cancel(){cancelled=true;}});
 const r=await inspectPublicWebsite(async()=>new Response(stream,{headers:{'content-type':'text/html','content-length':String(limit*4)}}),NOW);
 assert.equal(r.state,'inspected_prefix');assert.equal(r.title,'Actual website');assert.equal(r.sample_bytes,limit);assert.equal(r.head_complete,true);
 assert.equal(r.viewport_tag,true);assert.equal(r.description_tag,false);assert.equal(r.canonical_tag,false);assert.match(r.sample_sha256,/^[a-f0-9]{64}$/);
 assert.equal(r.sha256,undefined);assert.equal(r.anchor_elements,undefined);assert.equal(r.bytes,undefined);assert.equal(cancelled,true);
 const truncated=await inspectPublicWebsite(async()=>new Response('<head><title>Known</title><script>'+'x'.repeat(limit),{headers:{'content-type':'text/html'}}),NOW);
 assert.equal(truncated.state,'inspected_prefix');assert.equal(truncated.title,'Known');assert.equal(truncated.head_complete,false);
 assert.equal(truncated.viewport_tag,null);assert.equal(truncated.canonical_tag,null);
});

test('website tool accepts ordinary browser or existing gated worker access; persists and reuses a private actual readback',async()=>{
 const env={...environment(),HUD_OWNER_TOKEN:'o'.repeat(48)},origin='https://hud.example';
 const readPath='/api/hud/tools/website',runPath='/api/hud/workforce/tools/website-inspect',ownerPath='/api/hud/owner/website-inspect';
 let calls=0;const send=async()=>{calls++;return new Response('<title>ROVOR</title>',{headers:{'Content-Type':'text/html'}});};
 const run=(body={},at=NOW)=>handle(request(runPath,{token:WRITER,method:'POST',body}),env,at,send);
 assert.equal((await handle(request(readPath,{token:null}),env,NOW)).status,401);
 assert.equal((await handle(request(readPath,{token:WRITER}),env,NOW)).status,401);
 assert.equal((await handle(request(runPath,{method:'POST',body:{}}),env,NOW,send)).status,401);
 assert.equal((await run()).status,409);assert.equal(calls,0);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+86400000).run();
 assert.equal((await run({url:'https://example.org/'})).status,400);assert.equal(calls,0);
 const result=await (await run()).json();assert.equal(result.receipt.result.state,'inspected');assert.equal(result.receipt.actor,'worker');assert.equal(calls,1);
 const read=await (await handle(request(readPath),env,NOW)).json();assert.equal(read.receipt.id,result.receipt.id);
 const reused=await (await run({},NOW+100)).json();assert.equal(reused.reused,true);assert.equal(reused.receipt.id,read.receipt.id);assert.equal(calls,1);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();assert.equal((await run({},NOW+1000000)).status,409);
 assert.equal((await handle(request(ownerPath,{method:'POST',body:{}}),env,NOW,send)).status,403);
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:JSON.stringify({token:READER})}),env,NOW);
 const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 assert.equal(login.status,204);assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const browserRun=(headers)=>handle(new Request(origin+ownerPath,{method:'POST',headers,body:'{}'}),env,NOW+1000000,send);
 assert.equal((await browserRun({Origin:'https://evil.example',Cookie:cookie})).status,403);
 assert.equal((await browserRun({Origin:origin,Cookie:cookie,'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await browserRun({Origin:origin,Cookie:cookie,Authorization:'Bearer '+READER})).status,403);
 assert.equal(calls,1,'blocked browser requests do not fetch the website');
 const owner=await browserRun({Origin:origin,Cookie:cookie,'Sec-Fetch-Site':'same-origin'});
 assert.equal(owner.status,200);assert.equal((await owner.json()).receipt.actor,'owner');assert.equal(calls,2);
 assert.equal((await env.DB.prepare('SELECT COUNT(*) AS count FROM hud_website_tool_receipts').first()).count,2);
});


test('search discovery reads only two fixed files without following entries or running markup',async()=>{
 const calls=[];
 const robot='User-agent: *\nAllow: /\nSitemap: https://www.rovordigital.com/sitemap.xml\n# never expose me';
 const xml='<?xml version="1.0"?><urlset><url><loc>https://www.rovordigital.com/</loc></url><url><loc>https://outside.example/private</loc></url></urlset>';
 const send=async(url,opts)=>{calls.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.credentials,'omit');assert.equal(new Headers(opts.headers).has('Authorization'),false);return new Response(url.endsWith('robots.txt')?robot:xml,{headers:{'Content-Type':url.endsWith('robots.txt')?'text/plain':'application/xml'}});};
 const r=await inspectSearchDiscovery(send,NOW);
 assert.deepEqual(calls,['https://www.rovordigital.com/robots.txt','https://www.rovordigital.com/sitemap.xml']);
 assert.equal(r.files[0].state,'observed_robots');assert.equal(r.files[0].declares_site_sitemap,true);assert.equal(r.files[0].root_disallow_directive,false);
 assert.equal(r.files[1].state,'observed_sitemap');assert.equal(r.files[1].location_elements,2);assert.equal(r.files[1].homepage_listed,true);
 assert.doesNotMatch(JSON.stringify(r),/outside.example|never expose me/);
 const blocked=await inspectSearchDiscovery(async()=>new Response(null,{status:302,headers:{Location:'https://evil.example/sitemap.xml'}}),NOW);
 assert(blocked.files.every(x=>x.state==='redirect_rejected'));
 const html=await inspectSearchDiscovery(async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}}),NOW);assert(html.files.every(x=>x.state==='unexpected_content_type'));
 const oversize=await inspectSearchDiscovery(async(url)=>new Response('x'.repeat(65537),{headers:{'Content-Type':url.endsWith('robots.txt')?'text/plain':'application/xml'}}),NOW);assert(oversize.files.every(x=>x.state==='size_limit'));
});
test('search audit ordinary browser only; exact D1 result, capped duplicate, no arbitrary input',async()=>{
 const env={...environment(),HUD_OWNER_TOKEN:'o'.repeat(48)},origin='https://hud.example',readPath='/api/hud/tools/search-discovery',runPath='/api/hud/owner/search-discovery-audit';
 let calls=0;const send=async(url)=>{calls++;return new Response(url.endsWith('robots.txt')?'User-agent: *\nDisallow: /':'<urlset><url><loc>https://www.rovordigital.com/</loc></url></urlset>',{headers:{'Content-Type':url.endsWith('robots.txt')?'text/plain':'application/xml'}});};
 assert.equal((await handle(request(readPath,{token:null}),env,NOW)).status,401);
 assert.equal((await handle(request(runPath,{method:'POST',body:{}}),env,NOW,send)).status,403);
 assert.equal((await handle(request(runPath,{token:WRITER,method:'POST',body:{}}),env,NOW,send)).status,401);
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:JSON.stringify({token:READER})}),env,NOW);
 const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 assert.equal(login.status,204);assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const owner=(body,at=NOW)=>handle(new Request(origin+runPath,{method:'POST',headers:{Origin:origin,Cookie:cookie},body:JSON.stringify(body)}),env,at,send);
 assert.equal((await owner({url:'https://evil.example/'})).status,400);assert.equal(calls,0);
 const res=await owner({});assert.equal(res.status,200);const report=await res.json();assert.equal(calls,2);assert.equal(report.receipt.result.files[0].root_disallow_directive,true);
 const read=await (await handle(request(readPath),env,NOW)).json();assert.deepEqual(read.receipt,report.receipt);
 const reused=await (await owner({},NOW+100)).json();assert.equal(reused.reused,true);assert.equal(reused.receipt.id,report.receipt.id);assert.equal(calls,2);
 const {searchDiscoveryEvidence}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');assert(searchDiscoveryEvidence(read,NOW+1000));
 assert.equal(searchDiscoveryEvidence({...read,receipt:{...read.receipt,result:{...read.receipt.result,files:[{...read.receipt.result.files[0],url:'https://evil.example/robots.txt'},read.receipt.result.files[1]]}}},NOW+1000),null);
 assert.equal((await env.DB.prepare('SELECT COUNT(*) AS count FROM hud_search_discovery_audits').first()).count,1);
});

test('saved website reports list and download exact original bytes with reader boundary',async()=>{
 const env=environment(),path='/api/hud/tools/reports',id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 const raw='{"source":"rovor_public_website_tool","tool":"website.inspect_home","state":"inspected","title":"Exact report"}';
 const discovery='{"source":"rovor_public_search_discovery","files":[]}';
 await env.DB.prepare('INSERT INTO hud_website_tool_receipts(id,actor,started_at,finished_at,report) VALUES(?,?,?,?,?)').bind(id,'worker',NOW-100,NOW-50,raw).run();
 await env.DB.prepare('INSERT INTO hud_search_discovery_audits(id,started_at,finished_at,report) VALUES(?,?,?,?)').bind(other,NOW-90,NOW-40,discovery).run();
 await env.DB.prepare('INSERT INTO hud_website_tool_receipts(id,actor,started_at) VALUES(?,?,?)').bind('cccccccc-cccc-4ccc-cccc-cccccccccccc','owner',NOW).run();
 assert.equal((await handle(request(path,{token:null}),env,NOW)).status,401);
 assert.equal((await handle(request(path,{token:WRITER}),env,NOW)).status,401);
 const index=await (await handle(request(path),env,NOW)).json();
 assert.equal(index.source,'private_d1_tool_reports');assert.equal(index.items.length,2);assert.equal(index.items[0].id,other);assert.equal(index.items[1].actor,'worker');
 const item=index.items[1];assert.equal(item.bytes,Buffer.byteLength(raw));assert.equal(item.sha256,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join(''));
 assert.equal((await handle(request(item.href,{token:null}),env,NOW)).status,401);
 assert.equal((await handle(request(item.href,{token:WRITER}),env,NOW)).status,401);
 const download=await handle(request(item.href),env,NOW);assert.equal(download.status,200);assert.equal(download.headers.get('X-ROVOR-Output-SHA256'),item.sha256);assert.match(download.headers.get('Content-Disposition'),/^attachment;/);assert.equal(await download.text(),raw);
 const audit=await handle(request(index.items[0].href),env,NOW);assert.equal(await audit.text(),discovery);
 await env.DB.prepare('UPDATE hud_website_tool_receipts SET report=? WHERE id=?').bind(raw+' ',id).run();
 assert.equal((await handle(request(item.href),env,NOW)).status,404);
 assert.equal((await handle(request(item.href.replace('/website/','/search-discovery/')),env,NOW)).status,404);
 for(let n=0;n<21;n++)await env.DB.prepare('INSERT INTO hud_search_discovery_audits(id,started_at,finished_at,report) VALUES(?,?,?,?)').bind(crypto.randomUUID(),NOW+n,NOW+n,discovery).run();
 const capped=await (await handle(request(path),env,NOW)).json();assert.equal(capped.items.length,20);assert.equal(capped.more,true);assert.ok(capped.next);
 const cursor=new URLSearchParams({before_at:String(capped.next.at),before_id:capped.next.id,before_kind:capped.next.kind});
 const earlier=await (await handle(request(path+'?'+cursor),env,NOW)).json();
 assert.equal(earlier.more,false);assert.equal(earlier.next,null);assert.equal(earlier.items.length,3);
 assert.equal(new Set([...capped.items,...earlier.items].map(x=>x.kind+':'+x.id)).size,23);
 assert.equal(item.tool,'website.inspect_home');assert.equal(item.path,null);
 assert.equal((await handle(request(path+'?'+cursor,{token:null}),env,NOW)).status,401);
 for(const invalid of ['?before_at=1','?'+cursor+'&before_at=1','?'+cursor+'&extra=1'])assert.equal((await handle(request(path+invalid),env,NOW)).status,400);
});

test('tool report keyset does not skip tied timestamps or an identical cross-kind ID',async()=>{
 const env=environment(),time=NOW-100,raw='{"source":"rovor_public_website_tool","tool":"website.inspect_page","path":"/about"}',discovery='{"source":"rovor_public_search_discovery"}';
 for(let n=0;n<20;n++){
  const id='aaaaaaaa-aaaa-4aaa-aaaa-'+String(n).padStart(12,'0');
  await env.DB.prepare('INSERT INTO hud_website_tool_receipts(id,actor,started_at,finished_at,report) VALUES(?,?,?,?,?)').bind(id,'owner',time,time,raw).run();
  if(n===0)await env.DB.prepare('INSERT INTO hud_search_discovery_audits(id,started_at,finished_at,report) VALUES(?,?,?,?)').bind(id,time,time,discovery).run();
 }
 const first=await(await handle(request('/api/hud/tools/reports'),env,NOW)).json();assert.equal(first.items.length,20);assert.equal(first.items.at(-1).kind,'website');assert.equal(first.items.at(-1).path,'/about');
 const next=await(await handle(request('/api/hud/tools/reports?'+new URLSearchParams({before_at:String(first.next.at),before_id:first.next.id,before_kind:first.next.kind})),env,NOW)).json();
 assert.equal(next.items.length,1);assert.equal(next.items[0].id,first.items.at(-1).id);assert.equal(next.items[0].kind,'search-discovery');
});

test('static accessibility evidence distinguishes declared language, zoom restrictions, ambiguous and incomplete markup',async()=>{
 const send=async html=>inspectPublicWebsite(async(_,opts)=>{
  assert.equal(opts.credentials,'omit');return new Response(html,{headers:{'content-type':'text/html'}});
 },NOW);
 const check=async(html,language,viewport_zoom)=>assert.deepEqual((await send(html)).static_accessibility,{language,viewport_zoom});
 await check('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>','declared','no_restriction_observed');
 await check('<html data-lang="en"><head><meta NAME="viewport" content="width=device-width, user-scalable=no, maximum-scale=1.5"></head></html>','missing','restriction_declared');
 await check('<html lang=""><head><meta content="maximum-scale=2.0" name="viewport"></head></html>','empty','no_restriction_observed');
 await check('<html lang="en"><head><!-- <meta name="viewport" content="maximum-scale=1"> --><script>const f=\'<meta name="viewport" content="user-scalable=no">\'</script><template><div><meta name="viewport" content="user-scalable=no"></div></template><noscript><meta name="viewport" content="user-scalable=no"></noscript><title>&lt;meta name=viewport&gt;</title><meta data-name="viewport" content="user-scalable=no"></head></html>','declared','missing');
 await check('<html lang="en"><head><meta name="viewport" content="maximum-scale=1"><meta name="viewport" content="maximum-scale=2"></head></html>','declared','ambiguous');
 await check('<html lang="en"><head><meta name="viewport" content="maximum-scale=1, maximum-scale=2"></head></html>','declared','ambiguous');
 await check('<html lang="en"><head><meta name="viewport" content="user-scalable=n&#111;"></head></html>','declared','ambiguous');
 await check('<html lang="en"><head><meta name="viewport" content="maximum-scale=2">','declared','unobserved');
 await check('<html lang="en"><head><meta name="viewport" content="user-scalable=0">','declared','restriction_declared');
 await check('<head><meta name="viewport" content="maximum-scale=1"></head>','unobserved','restriction_declared');
 await check('<html lang="en" lang="fr"><head></head>','ambiguous','missing');
 await check('<html lang="en"><head><meta name="viewport" content="maximum-scale=0"></head>','declared','ambiguous');
 const r=await send('<html lang="en"><head><meta name="viewport" content="width=device-width"><meta name="description" content="private fictional raw markup"></head>');
 assert(!JSON.stringify(r.static_accessibility).includes('private fictional raw markup'));
});

test('public homepage navigation inventory is same-domain, bounded, private-path and raw-text safe; no crawl',async()=>{
 const html=`<html><head></head><body><a href="/services/web-design">Services</a><a href="https://www.rovordigital.com/about">About</a><a href="/services/web-design">Duplicate</a><a href="#contact">Contact</a><a href="/login">Blocked</a><a href="/customer?token=sensitive">Blocked</a><a href="https://outside.example/secret">Blocked</a><a href="//outside.example/path">Blocked</a><a href="/a/../admin">Blocked</a><template><a href="/fake">Fake</a></template><script>const x='<a href="/bad">Bad</a>'</script></body></html>`;
 let calls=0;const inspect=source=>inspectPublicWebsite(async()=>{calls++;return new Response(source,{headers:{'content-type':'text/html'}});},NOW);
 const result=await inspect(html);
 assert.deepEqual(result.navigation,{source:'sampled_html_navigation',coverage:'complete',paths:['/about','/services/web-design'],more:false,fragment_refs:1,relative_suppressed:false});
 assert.equal(calls,1);assert.doesNotMatch(JSON.stringify(result.navigation),/sensitive|outside|fake|blocked/i);
 const relative=await inspect('<html><head><base href="https://external.example/"></head><body><a href="/relative">relative</a><a href="https://rovordigital.com/absolute">absolute</a></body></html>');
 assert.deepEqual(relative.navigation.paths,['/absolute']);assert.equal(relative.navigation.relative_suppressed,true);
 const capped=await inspect('<html><body>'+Array.from({length:20},(_,i)=>'<a href="/page-'+i+'">page</a>').join('')+'</body></html>');
 assert.equal(capped.navigation.paths.length,12);assert.equal(capped.navigation.more,true);
});

test('ordinary browser checks only an observed company path, HEAD only, no redirect follow or repeated request, exact private receipt',async()=>{
 const env={...environment(),HUD_OWNER_TOKEN:'o'.repeat(48)},origin='https://hud.example',homePath='/api/hud/owner/website-inspect',linkPath='/api/hud/owner/website-link-check',readPath='/api/hud/tools/website-link';
 const calls=[],paths=['/services','/about','/portfolio','/contact','/faq'];
 const send=async(url,opts)=>{calls.push([url,opts.method]);assert.equal(opts.redirect,'manual');assert.equal(opts.credentials,'omit');assert(!new Headers(opts.headers).has('Authorization'));
  if(opts.method==='GET'){assert.equal(url,'https://rovordigital.com/');return new Response('<html><body>'+paths.map(p=>'<a href="'+p+'">page</a>').join('')+'</body></html>',{headers:{'content-type':'text/html'}});}
  assert.equal(opts.method,'HEAD');assert(paths.some(p=>url==='https://rovordigital.com'+p));return url.endsWith('/services')?new Response(null,{status:302,headers:{Location:'https://outside.example/secret'}}):new Response(null,{status:200});};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:JSON.stringify({token:READER})}),env,NOW);
 const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 assert.equal(login.status,204);assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const owner=(path,b,at=NOW)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:origin,Cookie:cookie},body:JSON.stringify(b)}),env,at,send);
 assert.equal((await handle(request(linkPath,{method:'POST',body:{path:'/services'}}),env,NOW,send)).status,403);
 assert.equal((await owner(linkPath,{path:'/services'})).status,409);assert.equal(calls.length,0);
 const home=await (await owner(homePath,{})).json();assert(home.receipt.result.navigation.paths.includes('/services'));
 for(const bad of ['https://outside.example/x','/api/private','/services?token=bad','/a/../admin'])assert.equal((await owner(linkPath,{path:bad},NOW+1)).status,400);
 assert.equal((await owner(linkPath,{path:'/not-observed'},NOW+1)).status,409);assert.equal(calls.length,1);
 const result=await (await owner(linkPath,{path:'/services'},NOW+100)).json();assert.equal(result.receipt.result.state,'redirect_observed');assert.equal(result.receipt.result.http_status,302);
 assert.deepEqual(calls,[['https://rovordigital.com/','GET'],['https://rovordigital.com/services','HEAD']]);assert.doesNotMatch(JSON.stringify(result),/outside|secret/);
 const reused=await (await owner(linkPath,{path:'/services'},NOW+200)).json();assert.equal(reused.reused,true);assert.equal(reused.receipt.id,result.receipt.id);assert.equal(calls.length,2);
 for(const p of paths.slice(1,4))assert.equal((await owner(linkPath,{path:p},NOW+300+calls.length)).status,200);
 assert.equal((await owner(linkPath,{path:'/faq'},NOW+400)).status,429);assert.equal(calls.length,5);
 assert.equal((await (await handle(request('/api/hud/tools/website'),env,NOW+500)).json()).receipt.id,home.receipt.id);
 const link=await(await handle(request(readPath),env,NOW+500)).json();assert.equal(link.receipt.result.tool,'website.check_link');
 const reports=await(await handle(request('/api/hud/tools/reports'),env,NOW+500)).json();assert.equal(reports.items.length,5);assert.equal(reports.unreadable,0);
 assert.equal((await handle(request(readPath,{token:null}),env,NOW)).status,401);
});

test('ordinary browser HTML inspection is limited to one fresh observed public page, shares HEAD budget, preserves home receipt',async()=>{
 const env={...environment(),HUD_OWNER_TOKEN:'o'.repeat(48)},origin='https://hud.example',home='/api/hud/owner/website-inspect',link='/api/hud/owner/website-link-check',calls=[];
 const send=async(url,opts)=>{
  calls.push([url,opts.method]);assert.equal(opts.redirect,'manual');assert.equal(opts.credentials,'omit');assert(!new Headers(opts.headers).has('Authorization'));
  if(url==='https://rovordigital.com/')return new Response('<html><body><a href="/services">Services</a><a href="/about">About</a><a href="/other">Other</a></body></html>',{headers:{'content-type':'text/html'}});
  if(url==='https://rovordigital.com/services'&&opts.method==='HEAD')return new Response(null,{status:200});
  if(url==='https://rovordigital.com/services')return new Response('<html lang="en"><head><title>Service fixture</title><meta name="description" content="Example"><meta name="viewport" content="width=device-width"></head><body><script>NOT_STORED</script><a href="/unobserved">PRIVATE_BODY_FIXTURE</a></body></html>',{headers:{'content-type':'text/html'}});
  if(url==='https://rovordigital.com/about')return new Response(null,{status:302,headers:{Location:'https://outside.invalid/secret'}});
  if(url==='https://rovordigital.com/other')return new Response(null,{status:404});
  throw Error('unexpected navigation');
 };
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:JSON.stringify({token:READER})}),env,NOW);
 const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 assert.equal(login.status,204);assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const owner=(path,b,at=NOW)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:origin,Cookie:cookie},body:JSON.stringify(b)}),env,at,send);
 assert.equal((await owner(link,{path:'/services',mode:'html'})).status,409);
 assert.equal((await handle(request(link,{method:'POST',body:{path:'/services',mode:'html'}}),env,NOW,send)).status,403);
 const h=await(await owner(home,{})).json();
 assert.equal((await owner(link,{path:'/unobserved',mode:'html'},NOW+1)).status,409);
 assert.equal((await owner(link,{path:'/services',mode:'anything'},NOW+2)).status,400);
 const head=await(await owner(link,{path:'/services'},NOW+10)).json();
 const html=await(await owner(link,{path:'/services',mode:'html'},NOW+20)).json(),r=html.receipt.result;
 assert.notEqual(head.receipt.id,html.receipt.id);assert.equal(r.tool,'website.inspect_page');assert.equal(r.title,'Service fixture');assert.equal(r.description_tag,true);assert.equal(r.canonical_tag,false);assert.equal(r.static_accessibility.language,'declared');assert.equal(r.state,'inspected');assert(!Object.hasOwn(r,'navigation'));assert.doesNotMatch(JSON.stringify(html),/NOT_STORED|PRIVATE_BODY_FIXTURE|unobserved/);
 assert.equal((await(await owner(link,{path:'/services',mode:'html'},NOW+30)).json()).receipt.id,html.receipt.id);
 const redirect=await(await owner(link,{path:'/about',mode:'html'},NOW+40)).json();assert.equal(redirect.receipt.result.state,'redirect_observed');assert.doesNotMatch(JSON.stringify(redirect),/outside|secret/);
 assert.equal((await owner(link,{path:'/other',mode:'html'},NOW+50)).status,200);assert.equal((await owner(link,{path:'/other'},NOW+60)).status,429);
 assert.deepEqual(calls,[['https://rovordigital.com/','GET'],['https://rovordigital.com/services','HEAD'],['https://rovordigital.com/services','GET'],['https://rovordigital.com/about','GET'],['https://rovordigital.com/other','GET']]);
 assert.equal((await(await handle(request('/api/hud/tools/website'),env,NOW+100)).json()).receipt.id,h.receipt.id);
 const reports=await(await handle(request('/api/hud/tools/reports'),env,NOW+100)).json();assert.equal(reports.items.length,5);assert.equal(reports.unreadable,0);
});

test('existing cron can produce real bounded company website receipts only under active standing approval and STOP',async()=>{
 const {scheduledWebsiteInspection}=await import('../integrations/hud-cloud/worker.mjs');
 const env=environment();let calls=0;
 const send=async(url,opts)=>{calls++;assert.equal(url,'https://rovordigital.com/');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(new Headers(opts.headers).has('Authorization'),false);return new Response('<html lang="en"><head><title>Actual fixture home</title></head><body>Home</body></html>',{headers:{'Content-Type':'text/html'}});};
 assert.equal((await scheduledWebsiteInspection(env,NOW,send)).state,'not_authorized');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 assert.equal((await scheduledWebsiteInspection(env,NOW,send)).state,'not_authorized');assert.equal(calls,0);
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+24*3600000+1000).run();
 const a=await scheduledWebsiteInspection(env,NOW,send);assert.equal(a.state,'recorded');assert.equal(a.receipt.actor,'worker');assert.equal(a.receipt.result.state,'inspected');assert.equal(calls,1);
 const saved=await(await handle(request('/api/hud/tools/website'),env,NOW+1000)).json();assert.equal(saved.receipt.id,a.receipt.id);
 assert.equal((await scheduledWebsiteInspection(env,NOW+5*60000,send)).state,'not_due');assert.equal(calls,1);
 const results=await Promise.all([scheduledWebsiteInspection(env,NOW+12*3600000,send),scheduledWebsiteInspection(env,NOW+12*3600000,send)]);
 assert.equal(calls,2);assert.equal(results.filter(r=>r.state==='recorded').length,1);
 const latest=await(await handle(request('/api/hud/tools/website'),env,NOW+12*3600000+1)).json();assert.equal(latest.comparison.content,'same_full');assert.equal(latest.comparison.previous_observed_at,a.receipt.result.observed_at);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.equal((await scheduledWebsiteInspection(env,NOW+24*3600000,send)).state,'not_authorized');assert.equal(calls,2);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 assert.equal((await scheduledWebsiteInspection(env,NOW+24*3600000+1001,send)).state,'not_authorized');assert.equal(calls,2);
 assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_website_tool_receipts').first()).n,2);
 assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').first()).n,0,'tool observations are not model employee completions');
});

test('automatic worker HEAD maintenance checks only observed safe paths within STOP and bounded lease',async()=>{
 const {scheduledWebsiteInspection,scheduledWebsiteLinkMaintenance}=await import('../integrations/hud-cloud/worker.mjs');
 const env=environment(),hour=3600000,calls=[];
 const send=async(url,opts)=>{
  calls.push([url,opts.method]);assert.equal(opts.redirect,'manual');assert.equal(new Headers(opts.headers).has('Authorization'),false);
  if(opts.method==='GET')return new Response('<html><head><title>Home</title></head><body><nav><a href="/about">About</a><a href="/services">Services</a><a href="/admin">Admin</a><a href="https://example.org/out">External</a></nav></body></html>',{headers:{'Content-Type':'text/html'}});
  assert.equal(opts.method,'HEAD');return new Response(null,{status:url.endsWith('/about')?404:200});
 };
 assert.equal((await scheduledWebsiteLinkMaintenance(env,NOW,send)).state,'not_authorized');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+48*hour).run();
 assert.equal((await scheduledWebsiteLinkMaintenance(env,NOW,send)).state,'no_recent_home_paths');
 assert.equal((await scheduledWebsiteInspection(env,NOW,send)).state,'recorded');
 const first=await scheduledWebsiteLinkMaintenance(env,NOW+1000,send);
 assert.equal(first.state,'recorded');assert.equal(first.receipt.actor,'worker');assert.equal(first.receipt.result.path,'/about');assert.equal(first.receipt.result.http_status,404);
 assert.equal((await scheduledWebsiteLinkMaintenance(env,NOW+2000,send)).state,'not_due');
 const results=await Promise.all([scheduledWebsiteLinkMaintenance(env,NOW+3*hour+1000,send),scheduledWebsiteLinkMaintenance(env,NOW+3*hour+1000,send)]);
 assert.equal(results.filter(r=>r.state==='recorded').length,1);
 assert.deepEqual(calls,[['https://rovordigital.com/','GET'],['https://rovordigital.com/about','HEAD'],['https://rovordigital.com/services','HEAD']]);
 assert.equal((await scheduledWebsiteLinkMaintenance(env,NOW+6*hour+1000,send)).state,'nothing_unchecked');
 const reports=await(await handle(request('/api/hud/tools/reports'),env,NOW+6*hour+1000)).json();
 assert.equal(reports.items.length,3);assert.equal(reports.unreadable,0);
 const saved=await(await handle(request('/api/hud/tools/website-link'),env,NOW+6*hour+1000)).json();
 assert.equal(saved.receipt.actor,'worker');assert.equal(saved.receipt.result.path,'/services');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.equal((await scheduledWebsiteLinkMaintenance(env,NOW+9*hour,send)).state,'not_authorized');
 assert.equal(calls.length,3);assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').first()).n,0);
});

test('observed link checks use the verified canonical company home host without following page redirects',async()=>{
 const {scheduledWebsiteInspection,scheduledWebsiteLinkMaintenance,checkObservedWebsiteLink}=await import('../integrations/hud-cloud/worker.mjs');
 const env=environment(),calls=[];
 const send=async(url,opts)=>{
  calls.push([url,opts.method]);assert.equal(opts.redirect,'manual');
  if(url==='https://rovordigital.com/')return new Response(null,{status:301,headers:{Location:'https://www.rovordigital.com/'}});
  if(url==='https://www.rovordigital.com/')return new Response('<html><a href="/services">Services</a></html>',{headers:{'Content-Type':'text/html'}});
  assert.equal(url,'https://www.rovordigital.com/services');return opts.method==='HEAD'?new Response(null,{status:200}):new Response('<html><title>Services</title></html>',{headers:{'Content-Type':'text/html'}});
 };
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+86400000).run();
 const home=await scheduledWebsiteInspection(env,NOW,send);assert.equal(home.receipt.result.final_url,'https://www.rovordigital.com/');
 const link=await scheduledWebsiteLinkMaintenance(env,NOW+1000,send);assert.equal(link.receipt.result.requested_url,'https://www.rovordigital.com/services');assert.equal(link.receipt.result.state,'reachable');
 const page=await checkObservedWebsiteLink(env.DB,'/services',NOW+2000,send,'html');assert.equal(page.body.receipt.result.requested_url,'https://www.rovordigital.com/services');assert.equal(page.body.receipt.result.state,'inspected');
 assert.deepEqual(calls,[['https://rovordigital.com/','GET'],['https://www.rovordigital.com/','GET'],['https://www.rovordigital.com/services','HEAD'],['https://www.rovordigital.com/services','GET']]);
});
test('single-page company site receives bounded automatic discovery audit, original worker receipt and STOP',async()=>{
 const {scheduledSearchDiscoveryAudit}=await import('../integrations/hud-cloud/worker.mjs');
 const env=environment(),day=86400000,calls=[];
 const send=async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.credentials,'omit');assert.equal(new Headers(opts.headers).has('Authorization'),false);
  if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nSitemap: https://www.rovordigital.com/sitemap.xml',{headers:{'Content-Type':'text/plain'}});
  assert.equal(url,'https://www.rovordigital.com/sitemap.xml');return new Response('<?xml version="1.0"?><urlset><url><loc>https://www.rovordigital.com/</loc></url></urlset>',{headers:{'Content-Type':'application/xml'}});
 };
 assert.equal((await scheduledSearchDiscoveryAudit(env,NOW,send)).state,'not_authorized');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+3*day).run();
 const results=await Promise.all([scheduledSearchDiscoveryAudit(env,NOW,send),scheduledSearchDiscoveryAudit(env,NOW,send)]);
 const recorded=results.filter(x=>x.state==='recorded');assert.equal(recorded.length,1);assert.deepEqual(calls.sort(),['https://www.rovordigital.com/robots.txt','https://www.rovordigital.com/sitemap.xml']);
 assert.equal(recorded[0].receipt.actor,'worker');assert.equal(recorded[0].receipt.result.actor,'worker');assert.equal(recorded[0].receipt.result.files[1].homepage_listed,true);
 const saved=await(await handle(request('/api/hud/tools/search-discovery'),env,NOW+100)).json();assert.equal(saved.receipt.id,recorded[0].receipt.id);
 const reports=await(await handle(request('/api/hud/tools/reports'),env,NOW+100)).json();assert.equal(reports.items.length,1);assert.equal(reports.items[0].actor,'worker');assert.equal(reports.unreadable,0);
 const original=await handle(request(reports.items[0].href),env,NOW+100);assert.equal(original.status,200);assert.equal(JSON.parse(await original.text()).actor,'worker');
 assert.equal((await scheduledSearchDiscoveryAudit(env,NOW+day-100,send)).state,'not_due');assert.equal(calls.length,2);
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.equal((await scheduledSearchDiscoveryAudit(env,NOW+day,send)).state,'not_authorized');assert.equal(calls.length,2);
 assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').first()).n,0);
});

test('website maintenance readback follows the actual lease, STOP and plan expiry without running a tool',async()=>{
 const env=environment(),hour=3600000;
 const status=async(t)=> (await(await handle(request('/api/hud/tools/website'),env,t)).json()).maintenance;
 assert.deepEqual(await status(NOW),{state:'paused',next_eligible_at:null});
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 assert.deepEqual(await status(NOW),{state:'inactive',next_eligible_at:null});
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').bind('a'.repeat(40),NOW-1000,NOW+24*hour).run();
 assert.deepEqual(await status(NOW),{state:'due',next_eligible_at:NOW});
 const send=async()=>new Response('<html><head><title>Home</title></head></html>',{headers:{'Content-Type':'text/html'}});
 const {scheduledWebsiteInspection}=await import('../integrations/hud-cloud/worker.mjs');
 await scheduledWebsiteInspection(env,NOW,send);
 assert.deepEqual(await status(NOW+1),{state:'waiting',next_eligible_at:NOW+12*hour});
 // A new owner lease postpones the automatic check, even before a result is saved.
 await env.DB.prepare('INSERT INTO hud_website_tool_receipts(id,actor,started_at) VALUES(?,?,?)').bind('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','owner',NOW+hour).run();
 assert.deepEqual(await status(NOW+hour),{state:'waiting',next_eligible_at:NOW+13*hour});
 assert.deepEqual(await status(NOW+13*hour),{state:'due',next_eligible_at:NOW+13*hour});
 await env.DB.prepare('UPDATE hud_cloud_workforce_series SET expires_at=? WHERE id=1').bind(NOW+13*hour).run();
 assert.deepEqual(await status(NOW+hour),{state:'ends_before_next',next_eligible_at:null});
 assert.equal((await scheduledWebsiteInspection(env,NOW+hour,send)).state,'not_due');
 assert.deepEqual(await status(NOW+13*hour),{state:'expired',next_eligible_at:null});
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.deepEqual(await status(NOW+hour),{state:'paused',next_eligible_at:null});
 assert.equal((await env.DB.prepare('SELECT count(*) n FROM hud_website_tool_receipts').first()).n,2);
});

test('website history comparison never treats equal sample prefixes as full-site equality',async()=>{
 const {compareWebsiteObservations}=await import('../integrations/hud-cloud/worker.mjs');
 const previous={source:'rovor_public_website_tool',tool:'website.inspect_home',observed_at:NOW-1000,final_url:'https://rovordigital.com/',state:'inspected',http_status:200,sha256:'a'.repeat(64)};
 const current={...previous,observed_at:NOW};
 assert.equal(compareWebsiteObservations(current,previous).content,'same_full');
 assert.equal(compareWebsiteObservations({...current,sha256:'b'.repeat(64)},previous).content,'changed_full');
 const partial={...previous,state:'inspected_prefix',sample_bytes:524288,sample_sha256:'a'.repeat(64)};
 assert.equal(compareWebsiteObservations({...partial,observed_at:NOW},partial).content,'same_prefix');
 assert.equal(compareWebsiteObservations({...partial,observed_at:NOW,sample_sha256:'b'.repeat(64)},partial).content,'changed_prefix');
 assert.equal(compareWebsiteObservations({...partial,observed_at:NOW,sample_bytes:10},partial).content,'uncomparable');
 assert.equal(compareWebsiteObservations({...current,state:'http_error',http_status:503},previous).content,'uncomparable');
 assert.equal(compareWebsiteObservations({...current,final_url:'https://www.rovordigital.com/'},previous).content,'uncomparable');
 assert.equal(compareWebsiteObservations(current,{...previous,observed_at:NOW}),null);
});

test('release marker belongs to the authenticated deployed HUD, never the anonymous browser',async()=>{
 const env=environment(),sha='b'.repeat(40);
 env.ROVOR_HUD_RELEASE_SHA=sha;
 assert.equal((await handle(request('/api/hud/release',{token:null}),env,NOW)).status,401);
 const good=await handle(request('/api/hud/release'),env,NOW);
 assert.equal(good.status,200);assert.deepEqual(await good.json(),{source:'private_hud_release',release_sha:sha});
 assert.match(good.headers.get('Cache-Control'),/no-store/);
 env.ROVOR_HUD_RELEASE_SHA='not-a-release';assert.equal((await handle(request('/api/hud/release'),env,NOW)).status,503);
});

test('employee website gateway uses the real hosted HUD login and exact cookie-bound read without expanding auth',async()=>{
 const env=environment();await ingest(env);
 const upstream='https://rovor-hud-telemetry.rovordigital.workers.dev',alias='https://employees.rovordigital.com',parent='https://www.rovordigital.com',prefix='/_rovor-employee-v1/';
 const call=(p,opts={})=>handle(new Request(upstream+prefix+p,opts),env,NOW);
 const page=await call('login');assert.equal(page.status,200);assert.equal(page.headers.get('X-Frame-Options'),null);
 assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors https:\/\/www\.rovordigital\.com$/);
 assert.match(page.headers.get('Content-Security-Policy'),/connect-src 'self'/);assert.match(page.headers.get('Cache-Control'),/no-store/);
 const direct=await handle(new Request(upstream+'/login'),env,NOW);assert.equal(direct.headers.get('X-Frame-Options'),'DENY');assert.match(direct.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 const login=(origin,site='same-origin',token=READER)=>call('login',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'Sec-Fetch-Site':site},body:JSON.stringify({token})});
 for(const origin of [parent,upstream,'https://unrelated.example'])assert.equal((await login(origin)).status,403);
 assert.equal((await login(alias,'same-site')).status,204);assert.equal((await login(alias,'cross-site')).status,403);assert.equal((await login(parent,'same-site')).status,403);assert.equal((await login(alias,'same-origin','incorrect')).status,401);
 const signed=await login(alias);assert.equal(signed.status,204);const cookie=signed.headers.getSetCookie().find(v=>v.startsWith('rovor_hud_reader='));assert.ok(cookie);assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);assert.doesNotMatch(cookie,/Domain=/i);
 assert.equal((await call('login/check')).status,401);
 assert.equal((await call('login/check',{headers:{Cookie:cookie.split(';')[0]}})).status,204);
 assert.equal((await call('login/check',{headers:{Cookie:'rovor_hud_reader=invalid'}})).status,401);
 assert.equal((await call('login/check',{headers:{Authorization:'Bearer '+READER}})).status,403);
 assert.equal((await call('api/hud/status')).status,401);
 const actual=await call('api/hud/status',{headers:{Cookie:cookie.split(';')[0]+'; _ga=unrelated'}});assert.equal(actual.status,200);assert.equal((await actual.json()).connection,'fresh');assert.match(actual.headers.get('Cache-Control'),/no-store/);
 const gated=await call('usage');assert.equal(gated.status,303);assert.equal(new URL(gated.headers.get('Location')).origin,alias);
 for(const p of ['mcp','api/hud/hosted-worker/policy','api/hud/workforce/intake','api/hud/ingest','api/hud/chat/bridge','api/hud/omniroute/console-channel'])assert.equal((await call(p,{headers:{Cookie:cookie.split(';')[0]}})).status,403);
 assert.equal((await call('api/hud/status',{headers:{Authorization:'Bearer '+READER}})).status,403);
});
test('employee gateway drops unrelated cookies and does not relax private artifact frame restrictions',async()=>{
 const {employeeGateway}=await import('../integrations/hud-cloud/employee-portal-gateway.mjs');
 const root='https://rovor-hud-telemetry.rovordigital.workers.dev/_rovor-employee-v1/';let seen;
 const result=await employeeGateway(new Request(root+'api/hud/tools/native-preview/example',{headers:{Cookie:'_ga=customer; rovor_hud_reader=fixture; __Host-rovor_chat=fixture2','X-ROVOR-Console-Origin':'https://wrong.example'}}),async r=>{
  seen=r;return new Response('<html></html>',{headers:{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; sandbox; frame-ancestors 'none'",'X-Frame-Options':'DENY'}});
 });
 assert.equal(seen.headers.get('Cookie'),'rovor_hud_reader=fixture; __Host-rovor_chat=fixture2');assert.equal(seen.headers.get('X-ROVOR-Console-Origin'),null);
 assert.equal(result.headers.get('X-Frame-Options'),'DENY');assert.match(result.headers.get('Content-Security-Policy'),/sandbox; frame-ancestors 'none'/);
 assert.equal((await employeeGateway(new Request(root+'login'),async()=>new Response('bad',{headers:{'Set-Cookie':'rovor_hud_reader=x; Domain=rovordigital.com'}}))).status,403);
});


test('normal authenticated HUD browser saves fixed app descriptors without owner-document access',async()=>{
 const env=environment();env.ROVOR_VPS_PACKET_CAPACITY=true;
 const origin='https://rovor-hud-telemetry.rovordigital.workers.dev',route='/api/hud/tools/app-preview',id='3ea84269-cce5-4192-8a27-e3801b30dfea';
 const browser=(path=route,opts={})=>handle(new Request(origin+path,{method:opts.method||'GET',headers:{Cookie:'rovor_hud_reader='+READER,...(opts.method==='POST'?{Origin:origin,'Content-Type':'application/json'}:{}),...opts.headers},...(opts.body?{body:JSON.stringify(opts.body)}:{})}),env,NOW);
 assert.equal((await handle(new Request(origin+route),env,NOW)).status,401);
 assert.equal((await handle(new Request(origin+route,{headers:{Authorization:'Bearer '+READER}}),env,NOW)).status,403);
 assert.equal((await browser(route,{method:'POST',body:{id,kind:'tasks'},headers:{Origin:'https://other.example'}})).status,403);
 assert.equal((await browser(route,{method:'POST',body:{id,kind:'tasks'},headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 const stopped=await browser(route,{method:'POST',body:{id,kind:'tasks'}});assert.equal(stopped.status,409);assert.equal((await stopped.json()).error,'app_preview_stopped');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const invalid=await browser(route,{method:'POST',body:{id,kind:'tasks',entries:['private']}});assert.equal(invalid.status,400);
 const saved=await browser(route,{method:'POST',body:{id,kind:'tasks'}});assert.equal(saved.status,201);
 const receipt=(await saved.json()).item;assert.equal(receipt.id,id);
 const list=await browser();assert.equal(list.status,200);assert.equal((await list.json()).items.length,1);
 const file=await browser(receipt.href);assert.equal(file.status,200);assert.equal(file.headers.get('X-ROVOR-Output-SHA256'),receipt.sha256);
 assert.deepEqual(JSON.parse(await file.text()),{format:'rovor.app.preview.v1',kind:'tasks',title:'ROVOR Project Tracker'});
 assert.equal((await browser('/api/hud/owner/documents')).status,403,'normal reader must not gain owner document access');
 assert.equal((await browser(route,{method:'POST',body:{id,kind:'tasks'}})).status,200);
 assert.equal((await browser(route,{method:'POST',body:{id,kind:'quote'}})).status,409);
});

test('a lost usage refresh response still recognizes only a newly persisted validated account reading',async()=>{
 const env=environment(),vps='https://omni.rovordigital.com',origin='https://hud.private.workers.dev';
 const {scheduledHostedUsage,hostedUsageSnapshot,requestCounts}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 let now=NOW,calls=0,mode='lost-after-publish';
 const publish=(at,valid=true)=>env.DB.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report').bind(at,JSON.stringify(valid?{at,rows:[{provider:'groq',calls:1,ok:1,tokens:9,limits:[{key:'requests_per_day',used:1,total:20,left:19,reset:null,currency:null}]}]}:{at,rows:[{provider:'unknown'}]})).run();
 await env.DB.prepare('INSERT INTO hud_omni_console(id,origin,registered_at) VALUES(1,?,?)').bind(vps,now).run();
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const send=async(url,opt)=>{
  assert.equal(url,vps+'/usage-refresh');assert.equal(opt.redirect,'manual');calls++;
  if(mode==='lost-after-publish'){await publish(now);throw new DOMException('response lost','TimeoutError');}
  if(mode==='invalid-after-publish'){await publish(now,false);return new Response(null,{status:503});}
  return new Response(null,{status:503});
 };
 assert.equal((await scheduledHostedUsage(env.DB,now,send)).state,'refreshed','fresh D1 reading survives lost HTTP acknowledgement');
 assert.equal(calls,1,'never replay a ticket after ambiguous response');
 assert.equal((await hostedUsageSnapshot(env.DB,now)).refresh.state,'last_refresh_confirmed');
 now+=10*60000;mode='no-publish';assert.equal((await scheduledHostedUsage(env.DB,now,send)).state,'unconfirmed');assert.equal(calls,2);
 assert.equal((await hostedUsageSnapshot(env.DB,now)).observed_at,NOW);
 now+=20*60000;mode='invalid-after-publish';assert.equal((await scheduledHostedUsage(env.DB,now,send)).state,'unconfirmed');assert.equal(calls,3);
 const request=()=>new Request(origin+'/api/hud/owner/omniroute-usage',{method:'POST',headers:{Origin:origin,Accept:'application/json'}});
 now+=60000;mode='lost-after-publish';const manual=await requestCounts(request(),env.DB,true,now,send);assert.equal(manual.status,200);assert.equal((await manual.json()).observed_at,now);assert.equal(calls,4);
 mode='no-publish';const stale=await requestCounts(request(),env.DB,true,now+1,send);assert.equal(stale.status,503,'without new evidence do not claim a refresh after lost response');assert.equal(calls,5);
});

test('slow account usage read does not hold idle slots while preserving the same three-read bound',async()=>{
 const {hostedCounts}=await import('../integrations/hud-cloud/omniroute-door.mjs');
 const held=Promise.withResolvers(),entered=Promise.withResolvers();const providers=['openrouter','groq','gemini','nvidia','cloudflare-ai','mistral'];
 let active=0,maxActive=0;const started=[];
 const read=async path=>{
  if(path==='/api/providers')return {connections:providers.map(provider=>({provider,id:provider,isActive:true}))};
  if(path.startsWith('/api/usage/call-logs?')){
   const provider=new URL('https://fixture.invalid'+path).searchParams.get('connectionId');started.push(provider);
   active++;maxActive=Math.max(maxActive,active);
   try{
    if(provider==='openrouter'){entered.resolve();await held.promise;}
    else await new Promise(resolve=>setImmediate(resolve));
    return {totals:{count:0,inputTokens:0,outputTokens:0}};
   }finally{active--;}
  }
  return {quotas:{}};
 };
 const pending=hostedCounts(read,()=>NOW);await entered.promise;
 for(let i=0;i<4;i++)await new Promise(resolve=>setImmediate(resolve));
 try{assert(started.includes('nvidia'),'a later readable provider starts while the first read is still pending');assert(maxActive<=3);}
 finally{held.resolve();}
 const result=await pending;
 assert.deepEqual(result.rows.map(x=>x.provider),providers,'preserve original deterministic result order');
 assert.equal(new Set(started).size,providers.length,'exact once per provider');
});

test('verified provider totals persist before a slow optional model catalog read',async()=>{
 const env=environment(),domain='test-private.up.railway.app',origin='https://hud.private.workers.dev',credential='f'.repeat(64);
 const pin=createHash('sha256').update(credential).digest('hex'),source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const {requestCounts,hostedUsageSnapshot}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const held=Promise.withResolvers(),entered=Promise.withResolvers();let now=NOW,aggregateWrites=0,catalogReads=0;
 const send=async(url,opts={})=>{
  if(url.startsWith(origin)){const data=JSON.parse(opts.body);if(data.action==='hosted')aggregateWrites++;return channel(new Request(url,opts),env.DB,now,r=>r.json());}
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'auth_token=test; Path=/'}});
  assert.ok(!opts.method||opts.method==='GET');
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'private-slot',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/private-slot'))return Response.json({quotas:{requests_per_day:{used:1,total:20,remaining:19}}});
  if(url.includes('/api/models/catalog')){catalogReads++;entered.resolve();await held.promise;return Response.json({catalog:{groq:{models:[{id:'groq/example',type:'chat'}]}}});}
  assert.ok(url.includes('/api/usage/call-logs?excludeTests=1'));return Response.json({rows:[],totals:{count:0,inputTokens:0,outputTokens:0}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,RAILWAY_PUBLIC_DOMAIN:domain,CONSOLE_SERVICE_SECRET:credential,CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>now);
 assert.equal(await gate.register(),'registered_204');
 const request=new Request(origin+'/api/hud/owner/omniroute-usage',{method:'POST',headers:{Origin:origin,Accept:'application/json'}});
 const pending=requestCounts(request,env.DB,true,now,(url,opts)=>gate.fetch(new Request(url,{...opts,headers:{...opts.headers,'Content-Length':'64'}})));
 await entered.promise;
 try{
  const live=await hostedUsageSnapshot(env.DB,now);
  assert.equal(live.observed_at,NOW,'verified aggregate must persist before an optional catalog can stall');
  assert.equal(live.providers[0].limits[0].left,19);assert.equal(aggregateWrites,1);
  now+=20000;
 }finally{held.resolve();}
 const result=await pending;assert.equal(result.status,200);assert.equal((await result.json()).observed_at,NOW);
 const detail=await hostedUsageSnapshot(env.DB,now);
 assert.equal(detail.observed_at,NOW);assert.equal(detail.model_details[0].catalog.models[0].id,'groq/example');assert.equal(aggregateWrites,1);assert.equal(catalogReads,1);
});

test('live usage form preserves same-origin navigation POST without relaxing the employee gateway',async()=>{
 const env=environment(),origin='https://rovor-hud-telemetry.rovordigital.workers.dev',employee='https://employees.rovordigital.com',vps='https://omni.rovordigital.com';
 const {usageScreen,requestCounts}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const {employeeGateway,EMPLOYEE_GATEWAY}=await import('../integrations/hud-cloud/employee-portal-gateway.mjs');
 const page=await usageScreen(env.DB,null,NOW,'cloud');
 assert.equal(page.headers.get('Referrer-Policy'),'origin','Chromium navigation POST must preserve exact Origin, not null');
 assert.match(await page.text(),/<form action="\/api\/hud\/owner\/omniroute-usage" method="post">/);
 assert.match(page.headers.get('Content-Security-Policy'),/form-action 'self'/);
 assert.equal((await usageScreen(env.DB,null,NOW,'day')).headers.get('Referrer-Policy'),'no-referrer');
 await env.DB.prepare('INSERT INTO hud_omni_console(id,origin,registered_at) VALUES(1,?,?)').bind(vps,NOW).run();
 let calls=0;
 const request=o=>new Request(origin+EMPLOYEE_GATEWAY+'api/hud/owner/omniroute-usage',{method:'POST',headers:{...(o?{Origin:o}:{}),'Sec-Fetch-Site':'same-origin'}});
 const dispatch=inner=>requestCounts(inner,env.DB,true,NOW,async(url,opts)=>{
  calls++;assert.equal(url,vps+'/usage-refresh');assert.match(opts.body,/^[a-f0-9]{64}$/);
  const report={at:NOW,rows:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[]}]};
  await env.DB.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?)').bind(NOW,JSON.stringify(report)).run();return new Response(null,{status:204});
 });
 for(const invalid of ['null','https://www.rovordigital.com',null])assert.equal((await employeeGateway(request(invalid),dispatch)).status,403);
 assert.equal(calls,0);
 const result=await employeeGateway(request(employee),dispatch);
 assert.equal(result.status,303);assert.equal(result.headers.get('Location'),employee+'/usage?view=cloud');assert.equal(calls,1);
});

test('scheduled usage accepts a bounded chunked ticket and records the exact failure stage without another request',async()=>{
 const env=environment(),domain='omni.rovordigital.com',origin='https://hud.private.workers.dev',credential='f'.repeat(64);
 const pin=createHash('sha256').update(credential).digest('hex'),source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const {scheduledHostedUsage,hostedUsageSnapshot}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 let now=NOW,loginOK=false,loginCalls=0,requests=0,captured;
 const send=async(url,opts={})=>{
  if(url.startsWith(origin))return channel(new Request(url,opts),env.DB,now,r=>r.json());
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login')){loginCalls++;return loginOK?new Response('{}',{headers:{'Set-Cookie':'auth_token=fixture; Path=/'}}):new Response(null,{status:401});}
  assert.ok(!opts.method||opts.method==='GET');
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'fixture-id',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/fixture-id'))return Response.json({quotas:{}});
  if(url.includes('/api/models/catalog'))return Response.json({catalog:{}});
  return Response.json({rows:[],totals:{count:0,inputTokens:0,outputTokens:0}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,ROVOR_CONSOLE_DOMAIN:domain,CONSOLE_SERVICE_SECRET:credential,CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>now);
 assert.equal(await gate.register(),'registered_204');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const call=async(url,opts)=>{requests++;captured=opts.body;const request=new Request(url,{method:'POST',headers:opts.headers,body:new ReadableStream({start(c){const bytes=new TextEncoder().encode(opts.body);c.enqueue(bytes.slice(0,20));c.enqueue(bytes.slice(20));c.close();}}),duplex:'half'});assert.equal(request.headers.get('content-length'),null);return gate.fetch(request);};
 const bad=await scheduledHostedUsage(env.DB,now,call);
 assert.equal(bad.state,'unconfirmed');assert.equal(loginCalls,1,'valid chunked read ticket reaches native login');
 const first=await hostedUsageSnapshot(env.DB,now);
 assert.equal(first.observed_at,null);assert.deepEqual(first.refresh_diagnostic,{attempted_at:NOW,state:'unconfirmed',stage:'native_login',http_status:503});
 const replay=await gate.fetch(new Request('https://'+domain+'/usage-refresh',{method:'POST',headers:{'Content-Type':'text/plain'},body:captured}));
 assert.equal(replay.status,403);assert.equal(replay.headers.get('X-ROVOR-Usage-Stage'),null);assert.equal(loginCalls,1);
 const oversized=await gate.fetch(new Request('https://'+domain+'/usage-refresh',{method:'POST',headers:{'Content-Type':'text/plain'},body:captured+'a'}));
 assert.equal(oversized.status,403);assert.equal(loginCalls,1);
 now+=10*60000;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'not_due');assert.equal(requests,1);
 now+=10*60000;loginOK=true;assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'refreshed');
 const second=await hostedUsageSnapshot(env.DB,now);assert.equal(second.observed_at,now);
 assert.deepEqual(second.refresh_diagnostic,{attempted_at:now,state:'confirmed',stage:'reading_confirmed',http_status:204});
 assert.equal(requests,2);assert.equal(loginCalls,2);
});

test('scheduled aggregate publication retains its exact rejection or timeout without replaying the ticket',async()=>{
 const env=environment(),domain='omni.rovordigital.com',origin='https://hud.private.workers.dev',credential='f'.repeat(64);
 const pin=createHash('sha256').update(credential).digest('hex'),source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const {scheduledHostedUsage,hostedUsageSnapshot}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 let now=NOW,mode='reject',writes=0,requests=0;
 const send=async(url,opts={})=>{
  if(url.startsWith(origin)){
   const body=JSON.parse(opts.body);
   if(body.action==='hosted'){writes++;if(mode==='timeout')throw new DOMException('fixture','TimeoutError');if(mode==='reject')return new Response(null,{status:422});}
   return channel(new Request(url,opts),env.DB,now,r=>r.json());
  }
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'auth_token=fixture; Path=/'}});
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'fixture-id',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/fixture-id'))return Response.json({quotas:{}});
  if(url.includes('/api/models/catalog'))return Response.json({catalog:{}});
  return Response.json({rows:[],totals:{count:0,inputTokens:0,outputTokens:0}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,ROVOR_CONSOLE_DOMAIN:domain,CONSOLE_SERVICE_SECRET:credential,CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>now);
 assert.equal(await gate.register(),'registered_204');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const call=(url,opts)=>{requests++;return gate.fetch(new Request(url,{...opts,headers:{...opts.headers,'Content-Length':'64'}}));};
 for(const [kind,status] of [['reject',422],['timeout',504],['ok',204]]){
  mode=kind;const result=await scheduledHostedUsage(env.DB,now,call);
  const verified=kind==='ok';assert.equal(result.state,verified?'refreshed':'unconfirmed');
  const report=await hostedUsageSnapshot(env.DB,now);
  assert.deepEqual(report.refresh_diagnostic,{attempted_at:now,state:verified?'confirmed':'unconfirmed',stage:verified?'reading_confirmed':'aggregate_publish',http_status:status});
  assert.equal(report.observed_at,verified?now:null);
  now+=20*60000;
 }
 assert.equal(requests,3);assert.equal(writes,3,'exactly one write attempt per ticket; no automatic retry');
});

test('VPS account aggregate uses a fresh private socket and records ingress without replay',async()=>{
 const env=environment(),domain='omni.rovordigital.com',origin='https://hud.private.workers.dev',local='http://rovor-hud-runtime:18332',credential='f'.repeat(64);
 const pin=createHash('sha256').update(credential).digest('hex'),source=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel,scheduledHostedUsage,hostedUsageSnapshot}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 let now=NOW,aggregateRequests=0,tickets=0;
 const send=async(url,opts={})=>{
  if(url.startsWith(local)){
   const body=JSON.parse(opts.body);
   if(body.action==='hosted'){
    aggregateRequests++;
    // Reproduce a stale idle socket on the private control path, not on native inference.
    if(opts.keepalive!==false||opts.headers.Connection!=='close')throw new DOMException('fixture stale socket','TimeoutError');
   }
   if(body.action==='read-ticket')tickets++;
   return channel(new Request(origin+'/api/hud/omniroute/console-channel',opts),env.DB,now,r=>r.json());
  }
  if(url.endsWith('/api/health'))return new Response('ok');
  if(url.endsWith('/api/auth/login'))return new Response('{}',{headers:{'Set-Cookie':'auth_token=fixture; Path=/'}});
  if(url.endsWith('/api/providers'))return Response.json({connections:[{id:'fixture-id',provider:'groq',isActive:true}]});
  if(url.endsWith('/api/usage/fixture-id'))return Response.json({quotas:{}});
  if(url.includes('/api/models/catalog'))return Response.json({catalog:{}});
  return Response.json({rows:[],totals:{count:0,inputTokens:0,outputTokens:0}});
 };
 const gate=consoleServer({PRIVATE_HUD_ORIGIN:origin,ROVOR_CONSOLE_DOMAIN:domain,ROVOR_VPS_HUD_LOCAL:'1',CONSOLE_SERVICE_SECRET:credential,CONSOLE_INITIAL_PASSWORD:'b'.repeat(64)},send,()=>now);
 assert.equal(await gate.register(),'registered_204');
 await env.DB.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const call=(url,opts)=>gate.fetch(new Request(url,{...opts,headers:{...opts.headers,'Content-Length':'64'}}));
 assert.equal((await scheduledHostedUsage(env.DB,now,call)).state,'refreshed');
 const first=await hostedUsageSnapshot(env.DB,now,false);
 assert.equal(first.observed_at,now);assert.deepEqual(first.aggregate_ingress,{observed_at:now,state:'stored'});
 assert.equal(aggregateRequests,1);assert.equal(tickets,1);
 now+=1000;
 const post=(data,authorization=credential)=>channel(new Request(origin+'/api/hud/omniroute/console-channel',{method:'POST',headers:{Authorization:'Bearer '+authorization},body:JSON.stringify({origin:'https://'+domain,action:'hosted',data})}),env.DB,now,r=>r.json());
 assert.equal((await post({},'a'.repeat(64))).status,401);assert.deepEqual((await hostedUsageSnapshot(env.DB,now,false)).aggregate_ingress,first.aggregate_ingress);
 assert.equal((await post({})).status,422);assert.deepEqual((await hostedUsageSnapshot(env.DB,now,false)).aggregate_ingress,{observed_at:now,state:'rejected'});
 assert.equal((await hostedUsageSnapshot(env.DB,now,false)).observed_at,NOW);
});
