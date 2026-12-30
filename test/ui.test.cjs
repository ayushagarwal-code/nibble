'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const { serveUI } = require('../desktop/ui.cjs');

test('the desktop origin serves local assets with explicit types and a restrictive policy', async () => {
  for (const [file, mime] of [
    ['assets/fredoka.woff2', 'font/woff2'],
    ['assets/paw.svg', 'image/svg+xml'],
    ['assets/nunito.woff2', 'font/woff2'],
  ]) {
    const response = await serveUI(new Request('nibble://app/' + file));
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('content-type').split(';')[0], mime);
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('the desktop protocol serves the bundled page with a local policy for both window modes', async () => {
  const page = await fs.readFile(path.join(__dirname, '../ui/index.html'), 'utf8');
  assert.match(page, /<html\b/i);
  for (const mode of ['home', 'pet']) {
    const response = await serveUI({ method: 'GET', url: `nibble://app/index.html?mode=${mode}` });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    const policy = (response.headers.get('content-security-policy') ?? '').split(/;\s*/);
    assert.ok(policy.includes("default-src 'self'"));
    assert.ok(policy.includes("object-src 'none'"));
    assert.ok(policy.includes("frame-ancestors 'none'"));
    assert.equal(await response.text(), page);
  }
});

test('the UI handler rejects invalid URLs and files outside its asset set', async () => {
  for (const url of [
    null,
    '',
    'https://app/index.html',
    'nibble://other/index.html',
    'nibble://user@app/index.html',
    'nibble://app/../package.json',
    'nibble://app/%2e%2e%2fpackage.json',
    'nibble://app/desktop/main.cjs',
    'nibble://app/assets/missing.svg',
  ]) {
    const response = await serveUI({ url, method: 'GET' });
    assert.equal(response.status, 404, String(url));
    assert.equal(await response.text(), '');
  }
});
