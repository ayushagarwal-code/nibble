'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdates, trustedFeed } = require('../desktop/updates.cjs');

test('requires the expected release repository and a pinned publisher', () => {
  const publisher = 'CN=Example, O=Example';
  const good = {
    provider: 'github',
    owner: 'ayushagarwal-code',
    repo: 'nibble',
    publisherName: [publisher],
  };
  assert.equal(trustedFeed(good, publisher), true);
  for (const bad of [
    { publisherName: null },
    { publisherName: ['CN=Somebody else'] },
    { publisherName: [] },
    { repo: 'other' },
    { owner: 'other' },
    { host: 'other' },
    { provider: 'generic' },
  ]) {
    assert.equal(trustedFeed({ ...good, ...bad }, publisher), false);
  }
  assert.equal(trustedFeed(good, null), false);
});

function fixture(answers, canInstall = () => true) {
  const calls = [];
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: async () => ({ isUpdateAvailable: true, updateInfo: { version: '1.2.3' } }),
    downloadUpdate: async () => {
      calls.push('download');
      return ['installer.exe'];
    },
    quitAndInstall: () => calls.push('install'),
  });
  const confirm = async () => answers.shift();
  return { calls, updater, check: createUpdates({ updater, confirm, canInstall }) };
}

test('requires consent before download and again before installation', async () => {
  for (const [answers, expected] of [
    [[false], []],
    [[true, false], ['download']],
    [
      [true, true],
      ['download', 'install'],
    ],
  ]) {
    const { calls, updater, check } = fixture(answers);
    assert.equal(updater.autoDownload, false);
    assert.equal(updater.autoInstallOnAppQuit, false);
    assert.equal(updater.allowDowngrade, false);
    assert.equal(updater.allowPrerelease, false);
    await check();
    assert.deepEqual(calls, expected);
  }
});

test('a pending file operation or failed profile save blocks installation even after consent', async () => {
  let ready = true;
  const { calls, updater, check } = fixture([true, true], () => ready);
  updater.downloadUpdate = async () => {
    ready = false;
    return ['installer.exe'];
  };
  assert.equal(await check(), 'busy');
  assert.equal(await check(), 'busy');
  assert.deepEqual(calls, []);
});

test('verification or network failure never triggers install and still permits later checks', async () => {
  const { calls, updater, check } = fixture([true, true]);
  updater.downloadUpdate = async () => {
    throw new Error('Signature rejected');
  };
  assert.equal(await check(), 'error');
  updater.checkForUpdates = async () => ({ isUpdateAvailable: false });
  assert.equal(await check(), 'current');
  assert.deepEqual(calls, []);
});
