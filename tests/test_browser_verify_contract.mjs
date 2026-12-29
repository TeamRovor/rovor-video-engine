import test from 'node:test';
import assert from 'node:assert/strict';
import {
 BROWSER_VERIFY_FORMAT,
 buildBrowserVerifyRpcRequest,
 parseBrowserVerifyReceipt,
 summarizeBrowserReceipt,
 validateBrowserVerifyRequest,
} from '../integrations/hud-cloud/browser-verify-contract.mjs';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

function validReceipt(overrides = {}) {
 return {
  format: BROWSER_VERIFY_FORMAT,
  state: 'passed',
  observed_at: '2026-12-28T07:20:00Z',
  browser_version: '159.0.8154.6',
  target_mode: 'public_https',
  target: 'https://www.rovordigital.com/',
  allowed_origins: ['https://www.rovordigital.com'],
  viewports: [
   {
    name: 'desktop',
    width: 1440,
    height: 900,
    is_mobile: false,
    http_status: 200,
    console_errors: [],
    page_errors: [],
    failed_requests: [],
    blocked_requests: [],
    dom: {
     horizontal_overflow: false,
     broken_images: [],
     small_tap_targets: [],
     text_excerpt_sha256: SHA_A,
     performance: { fcp_ms: 180, lcp_ms: 240, cls: 0.0, load_ms: 310 },
    },
    screenshots: [
     { kind: 'viewport', file: 'desktop-viewport.png', bytes: 12345, sha256: SHA_B },
    ],
    comparison: {
     state: 'compared',
     changed_percent: 0.25,
     baseline_sha256: SHA_A,
     current_sha256: SHA_B,
    },
   },
  ],
  failures: [],
  warnings: [],
  model_calls: 0,
  ...overrides,
 };
}

test('validateBrowserVerifyRequest allows only approved public hosts and local dirs', () => {
 const okUrl = validateBrowserVerifyRequest({ url: 'https://www.rovordigital.com/employees/' });
 assert.equal(okUrl.ok, true);
 assert.equal(okUrl.request.mode, 'public_https');

 const okDir = validateBrowserVerifyRequest({ dir: 'website/public', entry: 'employees/index.html' });
 assert.equal(okDir.ok, true);
 assert.equal(okDir.request.mode, 'local_dir');

 assert.equal(validateBrowserVerifyRequest({ url: 'http://www.rovordigital.com/' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ url: 'https://evil.example/' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ url: 'https://127.0.0.1/' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ url: 'https://user:pass@www.rovordigital.com/' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ dir: '/etc' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ dir: 'website/public', entry: '../secret.html' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ dir: 'website/public', url: 'https://www.rovordigital.com/' }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ url: 'https://www.rovordigital.com/', allow_origins: ['https://tracker.evil'] }).ok, false);
 assert.equal(validateBrowserVerifyRequest({ url: 'https://www.rovordigital.com/', timeout_ms: 999999 }).ok, false);
});

test('parseBrowserVerifyReceipt enforces integrity, zero model calls, and secret hygiene', () => {
 const receipt = validReceipt();
 assert.ok(parseBrowserVerifyReceipt(receipt));
 assert.ok(parseBrowserVerifyReceipt(JSON.stringify(receipt)));

 assert.equal(parseBrowserVerifyReceipt(validReceipt({ model_calls: 1 })), null);
 assert.equal(parseBrowserVerifyReceipt(validReceipt({ state: 'passed', failures: ['x'] })), null);
 assert.equal(parseBrowserVerifyReceipt(validReceipt({ state: 'failed', failures: [] })), null);
 assert.equal(parseBrowserVerifyReceipt(validReceipt({
  target: 'https://www.rovordigital.com/?token=ghp_' + 'x'.repeat(24),
 })), null);

 const badShot = validReceipt();
 badShot.viewports[0].screenshots[0].file = '../evil.png';
 assert.equal(parseBrowserVerifyReceipt(badShot), null);

 const badHash = validReceipt();
 badHash.viewports[0].dom.text_excerpt_sha256 = 'not-a-hash';
 assert.equal(parseBrowserVerifyReceipt(badHash), null);
});

test('summarizeBrowserReceipt produces compact deterministic text', () => {
 const summary = summarizeBrowserReceipt(validReceipt());
 assert.ok(summary);
 assert.match(summary, /PASSED/);
 assert.match(summary, /model_calls=0/);
 assert.match(summary, /FCP=180ms/);
 assert.match(summary, /LCP=240ms/);
 assert.match(summary, /diff=0.25%/);

 const stopped = summarizeBrowserReceipt({
  format: BROWSER_VERIFY_FORMAT,
  state: 'stopped',
  observed_at: '2026-12-28T07:20:00Z',
  failures: ['stopped'],
  model_calls: 0,
 });
 assert.match(stopped, /STOPPED/);
});

test('buildBrowserVerifyRpcRequest emits validated VPS broker payload', () => {
 const jobId = 'c'.repeat(64);
 const ok = buildBrowserVerifyRpcRequest(jobId, { url: 'https://www.rovordigital.com/' });
 assert.equal(ok.ok, true);
 assert.equal(ok.request.format, BROWSER_VERIFY_FORMAT);
 assert.equal(ok.request.op, 'verify');
 assert.equal(ok.request.job_id, jobId);
 assert.equal(ok.request.target_mode, 'public_https');

 const local = buildBrowserVerifyRpcRequest(jobId, { dir: 'website/public', entry: 'index.html' });
 assert.equal(local.ok, true);
 assert.equal(local.request.dir, 'website/public');
 assert.equal(local.request.target, 'index.html');

 assert.equal(buildBrowserVerifyRpcRequest('short', { url: 'https://www.rovordigital.com/' }).ok, false);
 assert.equal(buildBrowserVerifyRpcRequest(jobId, { url: 'https://evil.example/' }).ok, false);

 const summary = summarizeBrowserReceipt(validReceipt({ reused: true, authenticated: true }));
 assert.match(summary, /reused=true/);
 assert.match(summary, /auth=hud_reader/);
 assert.match(summary, /untrusted data/i);
});
