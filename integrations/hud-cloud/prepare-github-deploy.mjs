#!/usr/bin/env node
// GitHub Actions is the owner of the standalone *private* HUD release.
// No ChatGPT Sites API, Mac, Codex, or provider inference required for release.
// CLI preflight is fail-closed, and never writes API tokens to source/config.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {verifiedOrigin} from './verify-github-deploy.mjs';
import {groqAdmission} from './groq-cloud-chat.mjs';
import {buildHudSecretPayload} from './private-worker-secret-payload.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const D1_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key = value => typeof value === 'string' && value.length >= 32 &&
  value.length <= 200 && !/[\s\x00-\x1f\x7f]/.test(value);

export function validateDeploymentSecrets(env) {
  if (typeof env.CLOUDFLARE_API_TOKEN !== 'string' || !env.CLOUDFLARE_API_TOKEN.trim() ||
      !/^[0-9a-f]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID || ''))
    throw Error('cloudflare_deployment_credentials_missing');
  if (!key(env.ROVOR_HUD_WRITER_TOKEN) || !key(env.ROVOR_HUD_READER_TOKEN) ||
      env.ROVOR_HUD_WRITER_TOKEN === env.ROVOR_HUD_READER_TOKEN)
    throw Error('independent_hud_secrets_required');
  if (!D1_UUID.test(env.ROVOR_HUD_D1_ID || '')) throw Error('provisioned_d1_id_required');
  // Check the exact payload policy before any remote D1 or Worker mutation.
  // Discard the payload; the later protected installation validates again with
  // the effective GitHub patch-scope proof and never logs secret values.
  buildHudSecretPayload(env);
  // Expired Groq approvals block inference, NOT unrelated protected HUD
  // deployments. Every actual Groq call checks the same admission gate.
  return true;
}

// Diagnose a uniquely isolatable optional provider key without logging values,
// changing the validated payload, or permitting a release with a missing key.
// The real preflight still fails closed. A diagnostic clone is never deployed.
const OPTIONAL_PROVIDER_FIELDS = Object.freeze([
  'ROVOR_CLOUD_MISTRAL_API_KEY','ROVOR_CLOUD_NVIDIA_API_KEY',
  'ROVOR_CLOUD_COHERE_API_KEY','ROVOR_CLOUD_SAMBANOVA_API_KEY',
  'ROVOR_CLOUD_OPENROUTER_API_KEY','ROVOR_CLOUD_HUGGINGFACE_API_KEY',
  'ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY'
]);
export function describeDeploymentFailure(error, env) {
  if (error.message !== 'invalid_private_secret_configuration') return error.message;
  const candidates = [];
  for (const field of OPTIONAL_PROVIDER_FIELDS) {
    if (!env[field]) continue;
    const diagnostic = {...env};
    delete diagnostic[field];
    try {
      buildHudSecretPayload(diagnostic);
      candidates.push(field);
    } catch {
      // Another invalid field or a non-provider failure remains unresolved.
    }
  }
  return candidates.length === 1
    ? 'invalid_private_secret_configuration: check ' + candidates[0]
    : 'invalid_private_secret_configuration';
}

export function prepareConfig(text, databaseId) {
  const original = JSON.parse(text);
  if (original.name !== 'rovor-hud-telemetry' ||
      original.main !== 'worker.mjs' ||
      original.assets?.directory !== '../../dashboard/command-center/native-v8-9' ||
      original.assets?.binding !== 'ASSETS' || original.assets?.run_worker_first !== true ||
      original.d1_databases?.length !== 1 ||
      original.d1_databases[0].binding !== 'DB' ||
      original.d1_databases[0].database_name !== 'rovor-hud-telemetry' ||
      original.d1_databases[0].database_id !== 'REPLACE_WITH_PROVISIONED_D1_ID')
    throw Error('unreviewed_private_hud_deploy_configuration');
  if (!D1_UUID.test(databaseId || '')) throw Error('provisioned_d1_id_required');
  return {...original, d1_databases: [{...original.d1_databases[0], database_id: databaseId}]};
}

export function assertGithubReleaseContext(env) {
  if (env.GITHUB_REPOSITORY !== 'TeamRovor/rovor-video-engine' ||
      env.GITHUB_REF !== 'refs/heads/main')
    throw Error('private_hud_release_requires_trusted_main');
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertGithubReleaseContext(process.env);
    validateDeploymentSecrets(process.env);
    // Reject a release with no independent live URL to verify before any cloud write.
    verifiedOrigin(process.env.ROVOR_HUD_DEPLOY_ORIGIN);
    const prepared = prepareConfig(readFileSync(path.join(here, 'wrangler.jsonc'), 'utf8'),
      process.env.ROVOR_HUD_D1_ID);
    writeFileSync(path.join(here, 'wrangler.github.jsonc'), JSON.stringify(prepared, null, 2) + '\n',
      {flag: 'wx', mode: 0o600});
    if(process.env.GROQ_HUD_CHAT_ENABLED==='true'){
      const admission=groqAdmission(process.env,Date.now());
      if(!admission.ready)console.warn('::warning::Groq inference remains blocked ('+admission.reason+
        '), unrelated HUD deployment continues.');
    }
    console.log('ROVOR private HUD: trusted main + private DB + release credentials verified (redacted).');
  } catch (error) {
    console.error('ROVOR private HUD deploy refused: ' + describeDeploymentFailure(error, process.env));
    process.exitCode = 1;
  }
}
