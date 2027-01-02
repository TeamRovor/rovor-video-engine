import test from 'node:test';
import {privateSecretFailureField,buildHudSecretPayload} from '../integrations/hud-cloud/private-worker-secret-payload.mjs';
import {directCatalogSetupBlocker,directProviderCatalog} from '../integrations/hud-cloud/direct-provider-catalog.mjs';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {
  validateDeploymentSecrets, prepareConfig, assertGithubReleaseContext
} from '../integrations/hud-cloud/prepare-github-deploy.mjs';
import {verifyGithubHud, verifyPrivateReleaseMarker, verifyPrivateChatAsset, verifyPrivateWorkspaceAssets, verifyPinnedRepoSource, verifyAnonymousTelemetry, verifyAdvancingReports, verifiedOrigin, hasNineProviderMeterAsset, summarizeGroqKeyCatalog} from '../integrations/hud-cloud/verify-github-deploy.mjs';
import {handle,recheckEarlyScheduledDiscovery} from '../integrations/hud-cloud/worker.mjs';
import {verifyMobileHud} from '../integrations/hud-cloud/verify-mobile-hud.mjs';

test('authenticated release marker retries only valid older SHA and never accepts stale or exposed data',async()=>{
 const current='a'.repeat(40),old='b'.repeat(40),calls=[];let n=0;
 const read=async(path,auth)=>{calls.push([path,auth]);return auth?Response.json({source:'private_hud_release',release_sha:++n===1?old:current}):new Response(null,{status:401});};
 assert.equal(await verifyPrivateReleaseMarker(read,current,{attempts:3,pause:async()=>{}}),true);
 assert.deepEqual(calls.map(x=>x[1]),[false,true,false,true]);
 await assert.rejects(()=>verifyPrivateReleaseMarker(async(_,auth)=>auth?Response.json({source:'private_hud_release',release_sha:old}):new Response(null,{status:401}),current,{attempts:2,pause:async()=>{}}),/release_marker_not_exact_deploy/);
 let auth=false;await assert.rejects(()=>verifyPrivateReleaseMarker(async(_,authorized)=>{auth ||= authorized;return Response.json({source:'private_hud_release',release_sha:current});},current),/anonymous_release_marker_exposed/);assert.equal(auth,false);
 await assert.rejects(()=>verifyPrivateReleaseMarker(async(_,authorized)=>authorized?Response.json({source:'wrong',release_sha:old}):new Response(null,{status:401}),current,{attempts:2,pause:async()=>assert.fail('invalid marker must not retry')}),/release_marker_not_exact_deploy/);
});
const dir = new URL('../integrations/hud-cloud/', import.meta.url);
const template = readFileSync(new URL('wrangler.jsonc', dir), 'utf8');
const actualNineMeterAsset = readFileSync(new URL('../dashboard/command-center/native-v8-9/live-quota-board.js', import.meta.url), 'utf8');
const D1 = 'abcdefff-1111-2222-3333-0123456789ab';
const secrets = {CLOUDFLARE_API_TOKEN: 'cloudflare-scope-limited-token',
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), ROVOR_HUD_D1_ID: D1,
  ROVOR_HUD_WRITER_TOKEN: 'w'.repeat(40), ROVOR_HUD_READER_TOKEN: 'r'.repeat(40)};

test('only the reviewed Worker-first PRIVATE config may receive the remote D1 id', () => {
  const config = prepareConfig(template, D1);
  assert.equal(config.name, 'rovor-hud-telemetry');
  assert.equal(config.d1_databases[0].database_id, D1);
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.assets.binding, 'ASSETS');
  assert.equal(config.main, 'worker.mjs');
  assert.equal(template.includes(D1), false);
  assert.throws(() => prepareConfig(template, 'REPLACE_WITH_PROVISIONED_D1_ID'), /provisioned_d1/);
  const wrong = JSON.parse(template); wrong.assets.run_worker_first = false;
  assert.throws(() => prepareConfig(JSON.stringify(wrong), D1), /unreviewed_private/);
  wrong.assets.run_worker_first = true; wrong.name = 'public-hud';
  assert.throws(() => prepareConfig(JSON.stringify(wrong), D1), /unreviewed_private/);
});

test('release context and distinct credentials fail closed, no bypass with PR branch', () => {
  assert.equal(validateDeploymentSecrets(secrets), true);
  assert.equal(assertGithubReleaseContext({GITHUB_REF:'refs/heads/main',
    GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine'}), true);
  assert.throws(() => assertGithubReleaseContext({GITHUB_REF:'refs/pull/44/merge',
    GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine'}), /trusted_main/);
  assert.throws(() => validateDeploymentSecrets({...secrets,
    ROVOR_HUD_READER_TOKEN: secrets.ROVOR_HUD_WRITER_TOKEN}), /independent/);
  assert.throws(() => validateDeploymentSecrets({...secrets,
    ROVOR_HUD_D1_ID: 'REPLACE_WITH_PROVISIONED_D1_ID'}), /provisioned_d1/);
});

test('protected main installs distinct read-only connector token and revokes when absent',()=>{
 const main={...secrets,GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine'},token='a'.repeat(96);
 assert.equal(buildHudSecretPayload(main).ROVOR_SITE_STATUS_READER_ENABLED,'0');
 const payload=buildHudSecretPayload({...main,ROVOR_SITE_STATUS_READER_TOKEN:token});
 assert.equal(payload.ROVOR_SITE_STATUS_READER_ENABLED,'1');assert.equal(payload.ROVOR_SITE_STATUS_READER_TOKEN,token);
 assert.equal(payload.HUD_READER_TOKEN,main.ROVOR_HUD_READER_TOKEN);assert.equal(payload.HUD_WRITER_TOKEN,main.ROVOR_HUD_WRITER_TOKEN);
 assert.equal(buildHudSecretPayload({...main,GITHUB_REF:'refs/pull/1/merge',ROVOR_SITE_STATUS_READER_TOKEN:token}).ROVOR_SITE_STATUS_READER_TOKEN,undefined);
 for(const env of [{...main,ROVOR_SITE_STATUS_READER_TOKEN:'short'},{...main,ROVOR_SITE_STATUS_READER_TOKEN:token,ROVOR_HUD_OWNER_TOKEN:token},{...main,ROVOR_SITE_STATUS_READER_TOKEN:token,ROVOR_HUD_WRITER_TOKEN:token}])
  assert.throws(()=>buildHudSecretPayload(env),e=>privateSecretFailureField(e)==='ROVOR_SITE_STATUS_READER_TOKEN'&&!e.message.includes(token));
});

test('release quarantines invalid optional OpenRouter catalog keys without installing them', async () => {
  const field='ROVOR_CLOUD_OPENROUTER_API_KEY';
  const good='synthetic-openrouter-'+'a'.repeat(40);
  assert.equal(validateDeploymentSecrets({...secrets,[field]:''}),true);
  assert.equal(buildHudSecretPayload({...secrets,[field]:''}).OPENROUTER_CATALOG_QUARANTINED,undefined);
  const valid=buildHudSecretPayload({...secrets,[field]:good});
  assert.equal(valid.OPENROUTER_API_KEY,good);
  assert.equal(valid.OPENROUTER_CATALOG_QUARANTINED,'false');
  for(const bad of ['short','a'.repeat(40)+'\n','a'.repeat(513),secrets.ROVOR_HUD_READER_TOKEN]){
    const warnings=[],env={...secrets,[field]:bad};
    assert.equal(validateDeploymentSecrets(env,x=>warnings.push(x)),true);
    const payload=buildHudSecretPayload(env);
    assert.equal(payload.OPENROUTER_API_KEY,undefined);
    assert.equal(payload.OPENROUTER_CATALOG_QUARANTINED,'true');
    assert.equal(warnings.length,1);
    assert.equal(warnings[0].includes(bad),false);
    const installed={OPENROUTER_API_KEY:good,...payload};
    assert.equal(directCatalogSetupBlocker(installed,'openrouter'),'no_provider_key');
    const result=await directProviderCatalog(installed,'openrouter',()=>{throw Error('unexpected network');});
    assert.equal(result.status,'unconfigured');
    assert.equal(result.error_category,'no_provider_key');
    assert.equal(directCatalogSetupBlocker({...installed,...valid},'openrouter'),null);
    assert.equal(directCatalogSetupBlocker({...installed,OPENROUTER_CATALOG_QUARANTINED:'unexpected'},'openrouter'),'no_provider_key');
  }
  assert.throws(()=>validateDeploymentSecrets({...secrets,[field]:'short',ROVOR_HUD_OWNER_TOKEN:'short'}),{message:'invalid_private_secret_configuration'});
});

test('protected hosted policy is explicit, normalized, and fails static admission closed without disabling dynamic bootstrap',()=>{
 const row={route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b',provider:'groq',connection_id:'fixture-id',
 connection_key_marker_sha256:'a'.repeat(64),hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true,unexpected_secret:'do-not-copy'};
 assert.equal(buildHudSecretPayload(secrets).ROVOR_HOSTED_WORKFORCE,undefined);
 const on=buildHudSecretPayload({...secrets,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([row])});
 assert.equal(on.ROVOR_HOSTED_WORKFORCE,'1');
 assert.equal(JSON.parse(on.ROVOR_HOSTED_ROUTE_POLICY)[0].route,row.route);
 assert(!on.ROVOR_HOSTED_ROUTE_POLICY.includes('do-not-copy'));
 for(const raw of ['invalid','[]',JSON.stringify([{...row,hard_zero_cost:false}]),JSON.stringify([{...row,route:'groq/other-model'}])]){
  const bad=buildHudSecretPayload({...secrets,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:raw});
  assert.equal(bad.ROVOR_HOSTED_WORKFORCE,'0');assert.equal(bad.ROVOR_HOSTED_ROUTE_POLICY,'[]');
 }
 const off=buildHudSecretPayload({...secrets,ROVOR_HOSTED_WORKFORCE:'0',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([row])});
 assert.equal(off.ROVOR_HOSTED_WORKFORCE,'0');assert.equal(off.ROVOR_HOSTED_ROUTE_POLICY,'[]');
});
test('private deployment rejects invalid config with only fixed field identifiers', () => {
  const fields = ['ROVOR_CLOUD_MISTRAL_API_KEY','ROVOR_CLOUD_NVIDIA_API_KEY',
    'ROVOR_CLOUD_COHERE_API_KEY','ROVOR_CLOUD_SAMBANOVA_API_KEY',
    'ROVOR_CLOUD_HUGGINGFACE_API_KEY',
    'ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY','ROVOR_GHOST_SERVICE_TOKEN',
    'ROVOR_HUD_OWNER_TOKEN','ROVOR_GITHUB_PATCH_SCOPE_VERIFIED_AT'];
  for (const field of fields) {
    assert.throws(() => validateDeploymentSecrets({...secrets,[field]:'synthetic-invalid-value'}),
      error => error.message === 'invalid_private_secret_configuration' &&
        privateSecretFailureField(error) === field &&
        !JSON.stringify(error).includes('synthetic-invalid-value'));
  }
  assert.throws(() => validateDeploymentSecrets({...secrets,ROVOR_GITHUB_APP_ID:'invalid'}),
    error => privateSecretFailureField(error) === 'ROVOR_GITHUB_APP_CREDENTIALS');
  assert.equal(privateSecretFailureField(new Error('unrelated')), null);
  assert.equal(privateSecretFailureField({field:'untrusted'}), null);
});

test('readback refuses insecure, redirected, userinfo or mixed-origin URLs', () => {
  assert.equal(verifiedOrigin('https://rovor-hud-telemetry.example.workers.dev/'),
    'https://rovor-hud-telemetry.example.workers.dev');
  for (const bad of ['http://hud.example','https://a:b@hud.example',
    'https://hud.example/file','https://hud.example/#token',
    'https://hud.example/?token=secret','https://127.0.0.1/']) {
    assert.throws(() => verifiedOrigin(bad), /invalid_private|public_https/);
  }
});

test('private Worker serves tracked nine-meter script, but only to authenticated reader', async () => {
  const env = {DB: {}, HUD_READER_TOKEN: 'r'.repeat(40),
    HUD_WRITER_TOKEN: 'w'.repeat(40),
    ASSETS: {fetch: async req => {
      const path = new URL(req.url).pathname;
      return path === '/' ? new Response('<html><body>ROVOR_START_OMNIROUTE</body></html>',
        {headers:{'Content-Type':'text/html'}}) :
        path === '/live-quota-board.js' ?
          new Response('window.ROVOR_QUOTA_BOARD={}', {headers:{'Content-Type':'text/javascript'}}) :
          new Response('Not found', {status:404});
    }}};
  const send = (path, token) => handle(new Request('https://hud.example' + path, {
    headers: token ? {Authorization: 'Bearer ' + token} : {}
  }),env);
  assert.equal((await send('/hud-quota.js')).status,401);
  assert.equal((await send('/')).status,303);
  assert.equal((await send('/hud-quota.js',env.HUD_WRITER_TOKEN)).status,401);
  assert.equal((await send('/',env.HUD_READER_TOKEN)).status,200);
  const html = await (await send('/',env.HUD_READER_TOKEN)).text();
  assert.match(html, /<script src="\/hud-quota\.js"><\/script>/);
  const js=await send('/hud-quota.js',env.HUD_READER_TOKEN);
  assert.equal(js.status,200);
  assert.equal(js.headers.get('Cache-Control'),'private, no-store');
  assert.match(js.headers.get('Vary'),/Authorization, Cookie/);
  const css=await send('/hud-mobile.css',env.HUD_READER_TOKEN);
  assert.equal(css.headers.get('Cache-Control'),'private, no-store');
});

test('readback requires actual auth and live assets, not mere deploy success', async () => {
  const token='r'.repeat(40);
  let statusDocument={source:'cloud_hud_telemetry',connection:'never_received',snapshot:null};
  let statusReadCount=0;
  const fetchOK=async (url, opts) => {
    const path=new URL(url).pathname;
    const auth=opts.headers.Authorization === 'Bearer ' + token;
    if (!auth && path === '/') return new Response(null, {
      status:303,headers:{Location:'https://hud.example/login'}});
    if (!auth) return new Response('{}', {status:401});
    if (path === '/') return new Response('<html><body>ROVOR_START_OMNIROUTE<script src="/hud-quota.js"></script></body></html>');
    if (path === '/hud-quota.js')
      return new Response(actualNineMeterAsset, {headers:{'Content-Type':'text/javascript'}});
    if(path==='/api/hud/ideas'&&['saved','archived'].includes(new URL(url).searchParams.get('view')))return Response.json({error:'owner_access_required'},{status:403});
    if(path==='/api/hud/ideas')return Response.json({source:'private_rovor_idea_inbox',
      execution_authorized:false,mac_required:false,items:[]});
    if (path === '/api/hud/status') {
      if (statusDocument.connection !== 'fresh') return Response.json(statusDocument);
      statusReadCount++;
      const current = structuredClone(statusDocument);
      if (statusReadCount > 1) {
        current.received_at = new Date(Date.parse(statusDocument.received_at) + 10000).toISOString();
        current.snapshot.snapshot_at = new Date(Date.parse(statusDocument.snapshot.snapshot_at) + 10000).toISOString();
      }
      return Response.json(current);
    }
    return new Response('{}', {status:404});
  };
  await assert.rejects(() => verifyGithubHud({origin:'https://hud.example',readerToken:token,send:fetchOK}),
    /private_D1_telemetry_not_fresh/);
  const usageProviders = ['gemini','groq','openrouter','mistral','cloudflare','cohere','nvidia','sambanova','huggingface']
    .map(provider => ({provider,attempts_pacific_day:0,models:[]}));
  usageProviders[1].attempts_pacific_day=1;
  usageProviders[1].models=[{model_id:'connection-test',attempts_pacific_day:1}];
  usageProviders[2].attempts_pacific_day=1;
  usageProviders[2].models=[{model_id:'cohere/north-mini-code:free',attempts_pacific_day:1,successes_pacific_day:1}];
  statusDocument={source:'cloud_hud_telemetry',connection:'fresh',received_at:'2026-10-29T01:03:31.000Z',snapshot:{
    snapshot_at:'2026-10-29T01:03:30.000Z',connections:Array.from({length:9},(_,i)=>({provider:String(i)})),
    request_usage:{source:'omniroute_durable_call_logs',freshness:'fresh',providers:usageProviders}}};
  statusReadCount=0;
  const current = await verifyGithubHud({origin:'https://hud.example',readerToken:token,send:fetchOK,
    expectedQuotaAsset:actualNineMeterAsset,pause:async()=>{}});
  assert.equal(current.quota_asset_matches_checkout,true);
  const live = current;
  assert.equal(live.all_nine_usage_readback_verified,true);
  assert.equal(live.active_usage_providers,2);
  assert.equal(live.tracked_models,2);
  assert.equal(live.tracked_pacific_day_requests,2);
  assert.equal(live.inference_activity_providers,1);
  assert.equal(live.free_tagged_successful_inference_providers,1);
  assert.equal(live.successive_reports_verified,true);
  assert.deepEqual(live.report_timestamps,{
    first_received_at:'2026-10-29T01:03:31.000Z',second_received_at:'2026-10-29T01:03:41.000Z',
    first_snapshot_at:'2026-10-29T01:03:30.000Z',second_snapshot_at:'2026-10-29T01:03:40.000Z'});
  statusDocument.snapshot.request_usage.providers.pop();
  await assert.rejects(() => verifyGithubHud({origin:'https://hud.example',readerToken:token,send:fetchOK}),
    /private_D1_usage_readback_incomplete/);
  statusDocument={source:'cloud_hud_telemetry',connection:'never_received',snapshot:null};
  await assert.rejects(() => verifyGithubHud({origin:'https://hud.example',readerToken:token,
    expectedQuotaAsset:actualNineMeterAsset,send:async(url,opts)=>{
      if(opts.headers.Authorization && new URL(url).pathname==='/hud-quota.js')
        return new Response(actualNineMeterAsset+'\n// previous release');
      return fetchOK(url,opts);
    }}),/deployed_quota_asset_differs_from_checkout/);
  await assert.rejects(() => verifyGithubHud({origin:'https://hud.example',
    readerToken:token, send:async (url,opts) => {
      if (!opts.headers.Authorization && new URL(url).pathname==='/hud-quota.js')
        return new Response('PUBLIC', {status:200});
      return fetchOK(url,opts);
    }}), /anonymous_quota_asset/);
});

test('private D1 readback rejects repeated report timestamps', async () => {
  const first={received_at:'2026-10-29T01:03:31.000Z',snapshot:{
    snapshot_at:'2026-10-29T01:03:30.000Z',
    request_usage:{source:'omniroute_durable_call_logs',freshness:'fresh',
      providers:Array.from({length:9},(_,i)=>({provider:String(i)}))}}};
  await assert.rejects(() => verifyAdvancingReports(async()=>({
    ...first,connection:'fresh'}),first,{attempts:2,pause:async()=>{},intervalMs:0}),
    /private_D1_reports_not_advancing/);
});

test('release readback checks the current shipped quota asset without coupling to copywriting', async () => {
  assert.equal(hasNineProviderMeterAsset(actualNineMeterAsset), true);
  // The last deploy failed because this grammar string was made dynamic.
  assert.equal(actualNineMeterAsset.includes("' Mac requests / 24h'"), false);
  assert.equal(hasNineProviderMeterAsset(actualNineMeterAsset.replaceAll('Mac request', 'Observed call')), true);
  for (const required of ['function overviewSlot(', 'function usageRing(',
    'function macActivity(', 'function modelActivity(', 'rvq-observed-model',
    'QUOTA UNKNOWN', 'window.ROVOR_QUOTA_BOARD=']) {
    assert.equal(hasNineProviderMeterAsset(actualNineMeterAsset.replaceAll(required,'REMOVED_CONTRACT_MARKER')), false,
      'missing functional marker must fail closed: '+required);
  }
  assert.equal(hasNineProviderMeterAsset('window.ROVOR_QUOTA_BOARD={}; rvq-overview rvq-ring Mac requests / 24h'), false);
});

test('authenticated readback still rejects an asset without model activity', async () => {
  const token='r'.repeat(40);
  const send=async (url, opts) => {
    const resource=new URL(url).pathname;
    const auth=opts.headers.Authorization === 'Bearer ' + token;
    if (!auth && resource === '/') return new Response(null, {status:303,
      headers:{Location:'https://hud.example/login'}});
    if (!auth) return new Response('{}',{status:401});
    if (resource === '/') return new Response('<body>ROVOR_START_OMNIROUTE<script src="/hud-quota.js"></script></body>');
    if (resource === '/hud-quota.js') return new Response(actualNineMeterAsset.replace('function modelActivity(', 'function missingActivity('));
    return Response.json({source:'cloud_hud_telemetry',connection:'stale',snapshot:null});
  };
  await assert.rejects(() => verifyGithubHud({origin:'https://hud.example',readerToken:token,send}),
    /nine_provider_meter_asset_missing/);
});

test('live verifier tolerates short rollout gaps but never accepts anonymous exposure', async () => {
  let tries = 0, sleeps = 0;
  const read = async () => new Response(null, {status: ++tries < 3 ? 503 : 401});
  assert.equal(await verifyAnonymousTelemetry(read, {attempts: 4,
    pause: async () => {sleeps++;},intervalMs:0}), true);
  assert.equal(tries,3);
  assert.equal(sleeps,2);
  let exposedTries = 0;
  await assert.rejects(() => verifyAnonymousTelemetry(async () => {
    exposedTries++;return new Response('EXPOSED', {status:200});
  }, {attempts:4,pause:async()=>{}}),/anonymous_telemetry_exposed_http_200/);
  assert.equal(exposedTries,1);
  await assert.rejects(() => verifyAnonymousTelemetry(async () =>
    new Response('No route', {status:404}), {attempts:2,pause:async()=>{}}),
    /anonymous_telemetry_not_verified_http_404/);
  await assert.rejects(() => verifyAnonymousTelemetry(async () =>
    new Response(null, {status:302,headers:{Location:'/login'}}),
    {attempts:4,pause:async()=>{}}), /anonymous_telemetry_unexpected_http_302/);
  await assert.rejects(() => verifyAnonymousTelemetry(async () => {
    throw new TypeError('network_error');
  },{attempts:2,pause:async()=>{}}),/anonymous_telemetry_not_verified_transport_unavailable/);
});

test('Approved HUD main pushes auto-deploy only after safety checks, without exposing PR secrets', () => {
  const workflow=readFileSync(new URL('../.github/workflows/deploy-private-hud-cloudflare.yml',import.meta.url),'utf8');
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /github.event_name == 'push'/);
  assert.match(workflow, /github.event_name == 'workflow_dispatch'/);
  assert.match(workflow, /push:\s*\n\s*branches: \[main\]/);
  for(const section of [workflow.split('  push:')[0],workflow.split('  push:')[1].split('  workflow_dispatch:')[0]]){
    assert.match(section,/^      - 'coordination\/tasks\.json'$/m);
    assert.match(section,/^      - 'coordination\/work-routing\.json'$/m);
  }

  assert.match(workflow, /needs: safety-tests/);
  assert.match(workflow, /environment: rovor-hud-production/);
  assert.match(workflow, /concurrency:/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.doesNotMatch(workflow, /ROVOR_HUD_GITHUB_AUTO_DEPLOY/);
  assert.doesNotMatch(workflow, /\n  verify-existing:/);
  assert.match(workflow, /wrangler d1 execute DB --remote/);
  assert.match(workflow, /wrangler deploy --config wrangler.github.jsonc/);
  assert.match(workflow, /verify-github-deploy\.mjs/);
  assert.doesNotMatch(workflow, /ChatGPT Site.*deploy/);
});


test('deployment readback validates the exact Ask ROVOR release even while Mac telemetry is stale', async () => {
  const token='r'.repeat(40), currentChat = readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
  const report={source:'cloud_hud_telemetry',connection:'stale',received_at:'2026-10-28T00:38:25.840Z',
    snapshot:{snapshot_at:'2026-10-28T00:38:25.577Z',
      connections:Array.from({length:9},(_,i)=>({provider:String(i),connection_count:1}))}};
  function createSend({publicChat=false,oldChat=false,oldBackend=false,publicCatalog=false,nativeBrowserGate=false,denialBody={error:'signed_in_browser_required'},publicIdeas=false,oldIdeas=false,publicRepo=false,oldRepo=false}={}){
    return async(url,opts)=>{
      const resource=new URL(url).pathname;
      const authenticated=opts.headers.Authorization==='Bearer '+token;
      if(!authenticated){
        if(resource==='/')return new Response(null,{status:303,headers:{Location:new URL(url).origin+'/login'}});
        if(publicChat&&resource==='/hud-chat.js')return new Response('EXPOSED',{status:200});
        if(publicCatalog&&resource==='/api/hud/chat/models')return Response.json({models:['EXPOSED']});
        if(publicIdeas&&resource==='/api/hud/ideas')return Response.json({items:[{text:'EXPOSED'}]});
        if(publicRepo&&resource==='/api/hud/github/source')return Response.json({text:'EXPOSED'});
        return Response.json({error:'unauthorized'},{status:401});
      }
      if(resource==='/')return new Response('<html><body>ROVOR_START_OMNIROUTE<script src="/hud-quota.js"></script></body></html>');
      if(resource==='/hud-quota.js')return new Response(actualNineMeterAsset);
      if(resource==='/hud-chat.js')return new Response(oldChat?'old-release':currentChat);
      if(resource==='/api/hud/chat/models'&&nativeBrowserGate)return Response.json(denialBody,{status:403});
      if(resource==='/api/hud/chat/models')return oldBackend?Response.json({error:'not_found'},{status:404}):Response.json({source:'omniroute_outbound_bridge',online:false,models:[]});
      if(resource==='/api/chat/groq/status')return Response.json({source:'cloud_direct_groq',
        mac_required:false,credentials_present:true,ready:false,
        catalog:{source:'groq_api_models_catalog',state:'catalog_received',model_present:true,
          requests_per_day:{unit:'requests',window:'day',limit:1000,remaining:975,reset_at:null},
          tokens_per_minute:{unit:'tokens',window:'minute',limit:8000,remaining:7470,reset_at:null}}});
      if(resource==='/api/hud/github/source')return oldRepo?Response.json({error:'not_found'},{status:404}):
        Response.json({source:'reviewed_github_checkout',repo:'TeamRovor/rovor-video-engine',
          path:'coordination/TASK-INTAKE.md',commit:'a'.repeat(40),
          text:'Reviewed source excerpt for testing',truncated:false,
          can_write:false,fetched_live:false,mac_required:false});
      if(resource==='/api/hud/ideas'&&['saved','archived'].includes(new URL(url).searchParams.get('view')))return Response.json({error:'owner_access_required'},{status:403});
      if(resource==='/api/hud/ideas')return oldIdeas?Response.json({error:'not_found'},{status:404}):
        Response.json({source:'private_rovor_idea_inbox',execution_authorized:false,mac_required:false,items:[]});
      if(resource==='/api/hud/status')return Response.json(report);
      return Response.json({error:'not_found'},{status:404});
    };
  }
  const input={origin:'https://hud.example',readerToken:token,expectedQuotaAsset:actualNineMeterAsset,
    expectedChatAsset:currentChat,requireLiveTelemetry:false,pause:async()=>{}};
  const result=await verifyGithubHud({...input,send:createSend()});
  assert.equal(result.deployment_verified,true);
  assert.equal(result.private_idea_inbox_verified,true);
  const withRepo=await verifyGithubHud({...input,send:createSend(),expectedRepoCommit:'a'.repeat(40)});
  assert.equal(withRepo.reviewed_repo_source_verified,true);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({publicRepo:true}),expectedRepoCommit:'a'.repeat(40)}),
    /anonymous_repo_source_exposed/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({oldRepo:true}),expectedRepoCommit:'a'.repeat(40)}),
    /private_repo_source_unavailable/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend(),expectedRepoCommit:'b'.repeat(40)}),
    /private_repo_source_invalid/);
  assert.equal(result.private_auth_verified,true);
  assert.equal(result.chat_asset_matches_checkout,true);
  assert.equal(result.chat_model_endpoint_verified,true);
  assert.equal(result.chat_catalog_readback_verified,true);
  const nativeInput={...input,origin:'https://rovor-hud-telemetry.rovordigital.workers.dev'};
  const gated=await verifyGithubHud({...nativeInput,send:createSend({nativeBrowserGate:true})});
  assert.equal(gated.chat_browser_gate_verified,true);
  assert.equal(gated.chat_catalog_readback_verified,false);
  await assert.rejects(()=>verifyGithubHud({...nativeInput,send:createSend({nativeBrowserGate:true,denialBody:{error:'signed_in_browser_required',models:['leaked']}})}),/private_chat_model_endpoint_invalid/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({nativeBrowserGate:true})}),/private_chat_model_endpoint_unavailable/);
  assert.equal(result.mac_telemetry_verified,false);
  assert.equal(result.successive_reports_verified,false);
  assert.equal(result.telemetry_connection,'stale');
  assert.equal(result.active_usage_providers,null); // Unknown, not a fabricated zero
  assert.equal(result.tracked_pacific_day_requests,null);
  const withGroq=await verifyGithubHud({...input,send:createSend(),expectGroqKeyCatalog:true});
  assert.equal(withGroq.cloud_groq_key_catalog.catalogue_status,'catalog_received');
  assert.equal(withGroq.cloud_groq_key_catalog.model_in_catalog,true);
  assert.deepEqual(withGroq.cloud_groq_key_catalog.requests_per_day,{limit:1000,remaining:975,reset_at:null});
  assert.equal(withGroq.cloud_groq_key_catalog.billing_verified,false);
  assert.equal(withGroq.cloud_groq_key_catalog.inference_verified,false);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({oldChat:true})}),
    /deployed_chat_asset_differs_from_checkout/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({publicChat:true})}),
    /anonymous_chat_asset_was_not_denied/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({publicCatalog:true})}),
    /anonymous_chat_model_catalog_was_not_denied/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({publicIdeas:true})}),
    /anonymous_idea_inbox_exposed/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({oldIdeas:true})}),
    /private_idea_inbox_unavailable/);
  await assert.rejects(()=>verifyGithubHud({...input,send:createSend({oldBackend:true})}),
    /private_chat_model_endpoint_unavailable/);
  await assert.rejects(()=>verifyGithubHud({...input,requireLiveTelemetry:true,send:createSend()}),
    /private_D1_telemetry_not_fresh/);
});

test('asset deployment reports degraded rather than false live when two fresh Mac reports do not advance',async()=>{
  const token='r'.repeat(40), currentChat=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
  const providers=Array.from({length:9},(_,i)=>({provider:String(i),attempts_pacific_day:0,models:[]}));
  const status={source:'cloud_hud_telemetry',connection:'fresh',received_at:'2026-11-04T06:00:00.000Z',
    snapshot:{snapshot_at:'2026-11-04T06:00:00.000Z',connections:Array.from({length:9},(_,i)=>({provider:String(i)})),
      request_usage:{source:'omniroute_durable_call_logs',freshness:'fresh',providers}}};
  const send=async(url,opts)=>{
    const path=new URL(url).pathname;
    if(!opts.headers.Authorization){
      if(path==='/')return new Response(null,{status:303,headers:{Location:'https://hud.example/login'}});
      return new Response('',{status:401});
    }
    if(path==='/')return new Response('<body>ROVOR_START_OMNIROUTE<script src="/hud-quota.js"></script></body>');
    if(path==='/hud-quota.js')return new Response(actualNineMeterAsset);
    if(path==='/hud-chat.js')return new Response(currentChat);
    if(path==='/api/hud/chat/models')return Response.json({source:'omniroute_outbound_bridge',online:false,models:[]});
    if(path==='/api/hud/ideas'&&['saved','archived'].includes(new URL(url).searchParams.get('view')))return Response.json({error:'owner_access_required'},{status:403});
    if(path==='/api/hud/ideas')return Response.json({source:'private_rovor_idea_inbox',
      execution_authorized:false,mac_required:false,items:[]});
    if(path==='/api/hud/status')return Response.json(status);
    return new Response('',{status:404});
  };
  const props={origin:'https://hud.example',readerToken:token,expectedQuotaAsset:actualNineMeterAsset,
    expectedChatAsset:currentChat,send,pause:async()=>{}};
  const degraded=await verifyGithubHud({...props,requireLiveTelemetry:false});
  assert.equal(degraded.deployment_verified,true);
  assert.equal(degraded.mac_telemetry_verified,false);
  assert.equal(degraded.all_nine_usage_readback_verified,false);
  await assert.rejects(()=>verifyGithubHud(props),/private_D1_reports_not_advancing/);
});

test('readback Groq response summary whitelists only catalog/limits and rejects forged readiness',()=>{
 const base={source:'cloud_direct_groq',mac_required:false,credentials_present:true,
   catalog:{source:'groq_api_models_catalog',state:'auth_rejected',model_present:null}};
 const s=summarizeGroqKeyCatalog({...base,GROQ_HUD_API_KEY:'SHOULD_NEVER_LEAK'});
 assert.equal(s.catalogue_status,'auth_rejected');
 assert.equal(s.model_in_catalog,null);
 assert(!JSON.stringify(s).includes('SHOULD_NEVER_LEAK'));
 assert.throws(()=>summarizeGroqKeyCatalog({...base,mac_required:true}),/groq_catalog_readback_invalid/);
 assert.throws(()=>summarizeGroqKeyCatalog({...base,catalog:{...base.catalog,state:'magically_free'}}),/groq_catalog_readback_invalid/);
});

test('pinned release tolerates old valid asset during rollout but never relaxes privacy or exact commit',async()=>{
 const expected='b'.repeat(40),old='a'.repeat(40);
 let reads=0,waits=0;
 const valid=commit=>Response.json({source:'reviewed_github_checkout',repo:'TeamRovor/rovor-video-engine',
  path:'coordination/TASK-INTAKE.md',commit,text:'bounded source',truncated:false,fetched_live:false,can_write:false,mac_required:false});
 const read=async(path,auth)=>auth?valid(++reads<3?old:expected):new Response(null,{status:401});
 assert.equal(await verifyPinnedRepoSource(read,expected,{pause:async()=>{waits++;}}),true);
 assert.equal(reads,3);assert.equal(waits,2);
 await assert.rejects(()=>verifyPinnedRepoSource(async(path,auth)=>auth?valid(old):new Response(null,{status:401}),expected,
  {attempts:2,pause:async()=>{}}),/commit_mismatch/);
 let exposed=0;
 await assert.rejects(()=>verifyPinnedRepoSource(async()=>{exposed++;return valid(expected)},expected,
  {pause:async()=>{}}),/anonymous_repo_source_exposed/);
 assert.equal(exposed,1);
});


test('protected Worker deployment passes the existing Site catalog service key without adding a public variable',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/deploy-private-hud-cloudflare.yml',import.meta.url),'utf8');
 assert.match(workflow,/^\s{6}ROVOR_GHOST_SERVICE_TOKEN: \$\{\{ secrets\.ROVOR_GHOST_SERVICE_TOKEN \}\}$/m);
 assert.match(workflow,/node private-worker-secret-payload\.mjs > "\$payload"/);
 assert.match(workflow,/wrangler deploy --config wrangler\.github\.jsonc --secrets-file "\$payload"/);
 assert.match(workflow,/umask 077/);
 assert.match(workflow,/mktemp --suffix=\.json "\$RUNNER_TEMP\/rovor-hud-secrets\.XXXXXX"/);
 assert.match(workflow,/trap 'rm -f "\$payload"' EXIT/);
 assert.doesNotMatch(workflow,/wrangler secret bulk --config wrangler\.github\.jsonc/);
 const payload=readFileSync(new URL('../integrations/hud-cloud/private-worker-secret-payload.mjs',import.meta.url),'utf8');
 assert.match(payload,/payload\.GHOST_SITE_SERVICE_TOKEN=key/);
 assert.match(payload,/key===env\.ROVOR_HUD_READER_TOKEN\|\|key===env\.ROVOR_HUD_WRITER_TOKEN/);
});


// Preserve existing secret-precedence while also accepting the exact ROVOR_CLOUD_*
// aliases used by the protected release environment. Never log secret values.
test('seven optional provider catalog keys remain wired from protected Actions to Worker secrets',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/deploy-private-hud-cloudflare.yml',import.meta.url),'utf8');
 const payload=readFileSync(new URL('../integrations/hud-cloud/private-worker-secret-payload.mjs',import.meta.url),'utf8');
 const expected={
  MISTRAL:'ROVOR_MISTRAL_API_KEY || secrets.MISTRAL_API_KEY || secrets.ROVOR_CLOUD_MISTRAL_API_KEY',
  NVIDIA:'ROVOR_NVIDIA_API_KEY || secrets.NVIDIA_API_KEY || secrets.ROVOR_CLOUD_NVIDIA_API_KEY',
  COHERE:'ROVOR_COHERE_API_KEY || secrets.COHERE_API_KEY || secrets.ROVOR_CLOUD_COHERE_API_KEY',
  SAMBANOVA:'ROVOR_SAMBANOVA_API_KEY || secrets.SAMBANOVA_API_KEY || secrets.ROVOR_CLOUD_SAMBANOVA_API_KEY',
  OPENROUTER:'ROVOR_OPENROUTER_API_KEY || secrets.OPENROUTER_API_KEY || secrets.ROVOR_CLOUD_OPENROUTER_API_KEY',
  HUGGINGFACE:'ROVOR_HUGGINGFACE_API_KEY || secrets.HUGGINGFACE_API_KEY || secrets.ROVOR_CLOUD_HUGGINGFACE_API_KEY',
  CLOUDFLARE_AI:'ROVOR_CLOUDFLARE_AI_API_KEY || secrets.ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY'
 };
 for(const [provider,value] of Object.entries(expected)){
  const from='ROVOR_CLOUD_'+provider+'_API_KEY';
  const line='      '+from+': '+'$'+'{{ secrets.'+value+' }}';
  assert(workflow.split(line).length===2,'missing or duplicated protected '+provider+' mapping');
  assert(payload.includes("['"+from+"','"+provider+"_API_KEY']"),
   'missing server-side Worker secret binding for '+provider);
 }
 assert(!payload.includes('payload.CLOUDFLARE_AI_API_KEY=env.CLOUDFLARE_API_TOKEN'),
  'deployment token is never a provider key');
});

test('native workspace asset readback tolerates only temporary valid old bytes; never privacy or persistent mismatch',async()=>{
 const resource='/operator-workspace.mjs',expected={[resource]:'export const current=1;'};
 const valid=body=>new Response(body,{headers:{'Content-Type':'application/javascript'}});
 let attempts=0,anon=0,pauses=0;
 const reader=async(path,authorized)=>{
  assert.equal(path,resource);
  if(!authorized){anon++;return new Response(null,{status:401});}
  return valid(++attempts<3?'export const older=1;':expected[resource]);
 };
 assert.equal(await verifyPrivateWorkspaceAssets(reader,expected,{pause:async()=>{pauses++}}),true);
 assert.equal(attempts,3);assert.equal(anon,3);assert.equal(pauses,2);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async(_,a)=>a?valid('stale'):new Response(null,{status:401}),
  expected,{attempts:2,pause:async()=>{}}),/readback_mismatch_operator-workspace.mjs/);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async()=>valid(expected[resource]),expected),
  /anonymous_native_workspace_asset_exposed/);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async(_,a)=>a?new Response(expected[resource]):new Response(null,{status:401}),expected),
  /mime_mismatch_operator-workspace.mjs/);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async(_,a)=>a?new Response(null,{status:403}):new Response(null,{status:401}),expected),
  /http_403_operator-workspace.mjs/);
});

test('new private native asset propagation waits for exact bytes, not persistent absence or exposure',async()=>{
 const path='/studio-image.mjs',expected={[path]:'export const image=1;'};let read=0,anonymous=0;
 const good=()=>new Response(expected[path],{headers:{'Content-Type':'application/javascript'}});
 assert.equal(await verifyPrivateWorkspaceAssets(async(_,auth)=>auth?(++read===1?new Response(null,{status:404}):good()):(++anonymous,new Response(null,{status:401})),expected,{attempts:2,pause:async()=>{}}),true);
 assert.equal(read,2);assert.equal(anonymous,2);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async(_,auth)=>new Response(null,{status:auth?404:401}),expected,{attempts:2,pause:async()=>{}}),/http_404_studio-image.mjs/);
 anonymous=0;await assert.rejects(()=>verifyPrivateWorkspaceAssets(async(_,auth)=>auth?new Response(null,{status:404}):(++anonymous===1?new Response(null,{status:401}):good()),expected,{attempts:2,pause:async()=>{}}),/anonymous_native_workspace_asset_exposed/);
});

test('local media modules are checked as private exact-byte workspace assets',async()=>{
 const expected={'/studio-audio.mjs':'export const audio=1;','/studio-video.mjs':'export const video=1;','/studio-image.mjs':'export const image=1;','/studio-media-loader.mjs':'export const loader=1;','/project-documents.mjs':'export const docs=1;','/studio-web-links.mjs':'export const links=1;','/workforce-job-detail.mjs':'export const details=1;','/chat-draft-store.mjs':'export const drafts=1;','/chat-read-intents.mjs':'export const intents=1;','/engineering-mission.mjs':'export const mission=1;'};
 const read=async(path,auth)=>{assert(Object.hasOwn(expected,path));return auth?new Response(expected[path],{headers:{'Content-Type':'application/javascript'}}):new Response(null,{status:401});};
 assert.equal(await verifyPrivateWorkspaceAssets(read,expected),true);
 await assert.rejects(()=>verifyPrivateWorkspaceAssets(async()=>new Response(expected['/studio-audio.mjs'],{headers:{'Content-Type':'application/javascript'}}),expected),/anonymous_native_workspace_asset_exposed/);
});

test('protected checkout verifies entire source file fingerprint, not just excerpt',async()=>{
 const sha='a'.repeat(40),file='dashboard/command-center/native-v8-9/hud-mobile.css',digest='b'.repeat(64);
 const expectedFingerprints={[file]:{sha256:digest,bytes:111}};
 const read=(wrong=false)=>async(path,auth)=>{
  if(!auth)return new Response(null,{status:401});
  const selected=new URL(path,'https://hud.test').searchParams.get('path');
  return Response.json({source:'reviewed_github_checkout',repo:'TeamRovor/rovor-video-engine',path:selected,commit:sha,
   text:'bounded source',truncated:false,fetched_live:false,can_write:false,mac_required:false,
   sha256:wrong?'c'.repeat(64):digest,bytes:111});
 };
 assert.equal(await verifyPinnedRepoSource(read(),sha,{expectedFingerprints}),true);
 await assert.rejects(()=>verifyPinnedRepoSource(read(true),sha,{expectedFingerprints}),/private_repo_fingerprint_mismatch/);
});

test('checkout fingerprint readback rechecks complete snapshot after a valid older file commit',async()=>{
 const sha='a'.repeat(40),old='d'.repeat(40),file='dashboard/command-center/native-v8-9/operator-workspace.mjs',digest='b'.repeat(64),expectedFingerprints={[file]:{sha256:digest,bytes:111}};
 let files=0,anonymous=0,waits=0;
 const read=async(path,auth)=>{
  if(!auth){anonymous++;return new Response(null,{status:401});}
  const selected=new URL(path,'https://hud.test').searchParams.get('path');
  const stale=selected===file&&++files===1;
  return Response.json({source:'reviewed_github_checkout',repo:'TeamRovor/rovor-video-engine',path:selected,commit:stale?old:sha,text:'safe excerpt',truncated:false,fetched_live:false,can_write:false,mac_required:false,sha256:stale?'c'.repeat(64):digest,bytes:111});
 };
 assert.equal(await verifyPinnedRepoSource(read,sha,{expectedFingerprints,attempts:2,pause:async()=>{waits++;}}),true);
 assert.equal(files,2);assert.equal(anonymous,4);assert.equal(waits,1);
 files=0;
 await assert.rejects(()=>verifyPinnedRepoSource(read,sha,{expectedFingerprints,attempts:1,pause:async()=>{}}),/private_repo_fingerprint_commit_mismatch/);
});

test('mobile asset propagation is bounded and still requires the exact source bytes',async()=>{
 const token='r'.repeat(40),expectedCss='exact source',html='function applySearchFilter() function paintPopup(force=false) lastLiveInteractionAt <link rel="stylesheet" href="/hud-mobile.css">';
 let reads=0;const delays=[];
 const send=async(url,opts)=>opts.headers.Authorization?new Response(url.endsWith('/')?html:++reads>=3?expectedCss:'old source'):new Response('',{status:401});
 assert.equal((await verifyMobileHud({token,expectedCss,send,wait:async ms=>delays.push(ms)})).css_matches_source,true);
 assert.deepEqual(delays,[3000,6000]);
 let stale=0;
 await assert.rejects(()=>verifyMobileHud({token,expectedCss,send:async(url,opts)=>opts.headers.Authorization?(stale++,new Response('old')):new Response('',{status:401}),wait:async()=>{}}),/deployed_mobile_css_differs_from_source/);
 assert.equal(stale,5);
});

test('private chat release waits for exact current bytes but never tolerates exposure',async()=>{
 const expected='window.ROVOR_HUD_CHAT = {};',counts={anon:0,auth:0,pause:0};
 assert.equal(await verifyPrivateChatAsset(async(path,authorized)=>{
  assert.equal(path,'/hud-chat.js');
  if(!authorized){counts.anon++;return new Response(null,{status:401});}
  counts.auth++;return new Response(counts.auth<3?'old authenticated version':expected);
 },expected,{attempts:3,pause:async()=>{counts.pause++}}),true);
 assert.deepEqual(counts,{anon:3,auth:3,pause:2});
 await assert.rejects(()=>verifyPrivateChatAsset(async(_,authorized)=>authorized?new Response('old authenticated version'):new Response(null,{status:401}),expected,{attempts:2,pause:async()=>{}}),/deployed_chat_asset_differs_from_checkout/);
 let denied=0;
 await assert.rejects(()=>verifyPrivateChatAsset(async(_,authorized)=>authorized?new Response('old authenticated version'):new Response(null,{status:++denied===1?401:200}),expected,{attempts:2,pause:async()=>{}}),/anonymous_chat_asset_was_not_denied/);
 assert.equal(denied,2);
});


test('protected D1 discovery clock migration is idempotent, supports a partial migration, and rejects incompatible cursor shape',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/deploy-private-hud-cloudflare.yml',import.meta.url),'utf8');
 const section=workflow.split('      - name: Ensure only the existing private telemetry tables exist in the assigned D1\n')[1].split('      - name: Publish original HUD')[0];
 const script=section.split('        run: |\n')[1].split('\n').map(l=>l.slice(10)).join('\n');
 const tmp=mkdtempSync(join(tmpdir(),'rovor-clock-migration-'));
 try{
  // Exercise the exact workflow shell with a local SQLite stand-in for the
  // serialized remote D1 command envelope. No credentials or requests.
  writeFileSync(join(tmp,'wrangler'),`#!/usr/bin/env node
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs');
const db=new DatabaseSync(process.env.TEST_D1_FILE),args=process.argv.slice(2);
const file=args.find(x=>x.startsWith('--file=')),cmd=args.find(x=>x.startsWith('--command='));
if(file)db.exec(fs.readFileSync(file.slice(7),'utf8'));
else if(args.includes('--json'))console.log(JSON.stringify([{success:true,results:db.prepare(cmd.slice(10)).all()}]));
else {db.exec(cmd.slice(10));fs.appendFileSync(process.env.TEST_D1_LOG,cmd.slice(10)+'\\n');}
db.close();
`,{mode:0o700});
  const cwd=fileURLToPath(new URL('../integrations/hud-cloud/',import.meta.url));
  const spec="INTEGER CHECK(last_stale_page IS NULL OR (typeof(last_stale_page)='integer' AND last_stale_page BETWEEN 1 AND 125))";
  for(const mode of ['fresh','legacy','partial','reverse-partial','invalid','unchecked','comment-spoof','invalid-old-value']){
   const file=join(tmp,mode+'.db'),log=join(tmp,mode+'.log');
   const old=new DatabaseSync(file);
   if(mode!=='fresh'){
    const extra=mode==='partial'||mode==='invalid-old-value'?',last_stale_page '+spec:mode==='reverse-partial'?',stale_page_count '+spec.replaceAll('last_stale_page','stale_page_count'):mode==='invalid'?',last_stale_page TEXT':mode==='unchecked'?',last_stale_page INTEGER':mode==='comment-spoof'?',last_stale_page INTEGER /* '+spec+' */':'';
    old.exec("CREATE TABLE hud_native_discovery_clock(id INTEGER PRIMARY KEY CHECK(id=1),started_at INTEGER NOT NULL,finished_at INTEGER,result_state TEXT NOT NULL,discovery_key TEXT"+extra+"); INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,discovery_key) VALUES (1,100,120,'owner_review_draft_queued','pr-123')");
    if(mode==='partial')old.exec('UPDATE hud_native_discovery_clock SET last_stale_page=8');
    if(mode==='reverse-partial')old.exec('UPDATE hud_native_discovery_clock SET stale_page_count=4');
    if(mode==='invalid-old-value')old.exec('PRAGMA ignore_check_constraints=ON; UPDATE hud_native_discovery_clock SET last_stale_page=126; PRAGMA ignore_check_constraints=OFF');
   }
   old.close();
   const run=()=>spawnSync('bash',['-c',script],{cwd,encoding:'utf8',env:{...process.env,PATH:tmp+':'+process.env.PATH,TEST_D1_FILE:file,TEST_D1_LOG:log}});
   const first=run();
   if(['invalid','unchecked','comment-spoof','invalid-old-value'].includes(mode)){assert.notEqual(first.status,0,mode);assert.match(first.stderr,/discovery_clock_cursor_shape_invalid|discovery_clock_cursor_value_invalid/);const invalidDb=new DatabaseSync(file);try{assert.equal(invalidDb.prepare('PRAGMA table_info(hud_native_discovery_clock)').all().some(r=>r.name==='stale_page_count'),false,'invalid preexisting cursor cannot trigger a partial migration');}finally{invalidDb.close();}continue;}
   assert.equal(first.status,0,first.stderr);
   const second=run();assert.equal(second.status,0,second.stderr);
   const db=new DatabaseSync(file);
   try{
    for(const name of ['last_stale_page','stale_page_count']){
     assert.equal(db.prepare('PRAGMA table_info(hud_native_discovery_clock)').all().filter(r=>r.name===name).length,1);
    }
    if(mode==='fresh')db.exec("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,discovery_key) VALUES (1,100,120,'owner_review_draft_queued','pr-123')");
    const unchanged=db.prepare('SELECT started_at,finished_at,result_state,discovery_key,last_stale_page,stale_page_count FROM hud_native_discovery_clock').get();
    assert.deepEqual({...unchanged},{started_at:100,finished_at:120,result_state:'owner_review_draft_queued',discovery_key:'pr-123',last_stale_page:mode==='partial'?8:null,stale_page_count:mode==='reverse-partial'?4:null});
    db.exec('UPDATE hud_native_discovery_clock SET last_stale_page=8,stale_page_count=4');
    for(const value of [0,126,1.5,'bad'])for(const name of ['last_stale_page','stale_page_count'])assert.throws(()=>db.prepare('UPDATE hud_native_discovery_clock SET '+name+'=?').run(value),/CHECK constraint failed/);
    let alters='';try{alters=readFileSync(log,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
    assert.equal(alters.trim().split('\n').filter(Boolean).length,mode==='legacy'?2:['partial','reverse-partial'].includes(mode)?1:0);
   }finally{db.close();}
  }
 }finally{rmSync(tmp,{recursive:true,force:true});}
});


test('existing scheduled discovery rechecks only a completed five-minute lease that is 1–250ms early',async()=>{
 const start=1798870713803,due=start+300000,original={state:'interval_not_due'};
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE hud_native_discovery_clock(id INTEGER PRIMARY KEY, started_at INTEGER, finished_at INTEGER)');
 sql.prepare('INSERT INTO hud_native_discovery_clock VALUES(1,?,?)').run(start,start+43571);
 const env={DB:{prepare(q){assert.equal(q,'SELECT started_at,finished_at FROM hud_native_discovery_clock WHERE id=1');return {async first(){return sql.prepare(q).get();}};}}};
 let at=due-1,waits=[],calls=[];
 const run=(scheduledAt,result=original)=>recheckEarlyScheduledDiscovery(env,scheduledAt,result,{
  clock:()=>at,wait:async ms=>{waits.push(ms);at+=ms;},discover:async(e,now)=>{assert.equal(e,env);calls.push(now);return {state:'stopped'};}
 });
 assert.deepEqual(await run(due-1),{state:'stopped'},'native gate is rechecked and its actual STOP result returned');
 assert.deepEqual(waits,[1]);assert.deepEqual(calls,[due]);
 at=due+20;waits=[];calls=[];assert.deepEqual(await run(due-2),{state:'stopped'},'deadline crossed during initial DB checks');
 assert.deepEqual(waits,[]);assert.deepEqual(calls,[due+20]);
 for(const scheduledAt of [due-251,due,due+1,undefined]){calls=[];assert.equal(await run(scheduledAt),original);assert.deepEqual(calls,[]);}
 calls=[];assert.deepEqual(await run(due-1,{state:'stopped'}),{state:'stopped'});assert.deepEqual(calls,[]);
 at=due+2001;assert.equal(await run(due-1),original);assert.deepEqual(calls,[]);
 at=due-1;sql.exec('UPDATE hud_native_discovery_clock SET finished_at=NULL');assert.equal(await run(due-1),original);assert.deepEqual(calls,[]);
 sql.prepare('UPDATE hud_native_discovery_clock SET started_at=?,finished_at=?').run(due-2,due-2);
 assert.equal(await run(due-1),original,'a newer lease is nowhere near its deadline');assert.deepEqual(calls,[]);
 sql.close();
});
test('early scheduled discovery never repeats an interval-not-due result or relies on a fabricated clock',async()=>{
 const due=1798871013803,result={state:'interval_not_due'},env={DB:{prepare:()=>({first:async()=>({started_at:due-300000,finished_at:due-1000})})}};
 let now=due-1,invocations=0;
 const invoke=()=>recheckEarlyScheduledDiscovery(env,due-1,result,{clock:()=>now,wait:async()=>{},discover:async()=>{invocations++;return result;}});
 assert.equal(await invoke(),result);assert.equal(invocations,0,'a timer that did not reach the boundary cannot admit');
 now=due;assert.equal(await invoke(),result);assert.equal(invocations,1,'one bounded same-wake attempt, no recursive call');
 const unavailable={DB:{prepare(){throw Error('read failed');}}};
 assert.equal(await recheckEarlyScheduledDiscovery(unavailable,due-1,result,{clock:()=>due,discover:async()=>assert.fail('unconfirmed lease')}),result);
});
