'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createReleaseMonitor, newerRelease } = require('../desktop/releases.cjs');

const base = 'https://github.com/ayushagarwal-code/nibble/releases/download/';
const day = 86_400_000;
function release(version = '0.1.10') {
  return {
    tag_name: 'v' + version, draft: false, prerelease: false,
    assets: [{
      name: 'Nibble-windows.exe', state: 'uploaded', size: 100,
      browser_download_url: base + 'v' + version + '/Nibble-windows.exe',
    }],
  };
}

test('only offer newer stable versions with a published Windows download', () => {
  assert.equal(newerRelease(release(), '0.1.9'), '0.1.10');
  assert.equal(newerRelease(release(), '0.1.10'), null);
  assert.equal(newerRelease(release(), '0.2.0'), null);
  assert.equal(newerRelease(release('1.0.0'), '0.99.99'), '1.0.0');
  for (const change of [
    { draft: true }, { prerelease: true }, { tag_name: 'v0.4.0-rc.1' },
    { tag_name: '3.0.0' }, { tag_name: 'v1.0.1/../../' }, { tag_name: 'v0.02.0' },
    { tag_name: null }, { assets: [] }, { assets: [null] },
    { assets: [{ ...release().assets[0], state: 'new' }] },
    { assets: [{ ...release().assets[0], browser_download_url: 'https://example.org/other.exe' }] },
  ]) assert.throws(() => newerRelease({ ...release(), ...change }, '0.1.3'));
  assert.throws(() => newerRelease(null, '0.1.3'));
  assert.equal(createReleaseMonitor({ enabledForBuild: false }), null);
});

function setup(t, response = () => Response.json(release())) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: day });
  const calls = [], changes = [], opened = [];
  const monitor = createReleaseMonitor({
    enabledForBuild: true,
    version: '0.1.3',
    notify: (value) => changes.push(value),
    openExternal: async (value) => opened.push(value),
    request: async (...args) => { calls.push(args); return response(); },
  });
  t.after(() => monitor.stop());
  const configure = (updateNotices, remindAfter = 0) => monitor.configure({ updateNotices, remindAfter });
  const tick = async (ms) => {
    t.mock.timers.tick(ms);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { monitor, configure, tick, calls, changes, opened };
}

test('start once and check daily without downloading or revealing personal state', async (t) => {
  const { monitor, configure, tick, calls, changes, opened } = setup(t);
  configure(true);
  await tick(0);
  assert.deepEqual(changes, ['0.1.10']);
  assert.deepEqual(monitor.info(), { version: '0.1.3', available: '0.1.10' });
  assert.equal(calls[0][0], 'https://api.github.com/repos/ayushagarwal-code/nibble/releases/latest');
  assert.equal(calls[0][1].credentials, 'omit');
  assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[0][1].body, undefined);
  assert.deepEqual(opened, []);
  await tick(day - 1);
  configure(true);
  assert.equal(calls.length, 1);
  await tick(1);
  assert.equal(calls.length, 2);
  assert.deepEqual(changes, ['0.1.10']);
  assert.equal(await monitor.open('0.1.10?malformed'), false);
  assert.equal(await monitor.open('1.0.0'), false);
  assert.equal(await monitor.open('0.1.10'), true);
  assert.deepEqual(opened, [base + 'v0.1.10/Nibble-windows.exe']);
});

test('a saved snooze survives restart and expires without another network request', async (t) => {
  const { configure, tick, calls, changes, monitor } = setup(t);
  configure(true, Date.now() + 3000);
  await tick(0);
  assert.deepEqual(changes, []);
  await tick(3000);
  assert.deepEqual(changes, ['0.1.10']);
  assert.equal(calls.length, 1);
  configure(true, Date.now() + day);
  assert.equal(monitor.info().available, null);
  configure(false);
  await tick(2 * day);
  assert.equal(calls.length, 1);
  assert.deepEqual(await monitor.check(), { status: 'available', version: '0.1.10' });
  assert.equal(monitor.info().available, null);
});

test('coalesce simultaneous checks and suppress a late response after opt-out', async (t) => {
  const reply = Promise.withResolvers();
  const { monitor, configure, tick, calls, changes } = setup(t, () => reply.promise);
  configure(true);
  await tick(0);
  const check = monitor.check();
  configure(false);
  reply.resolve(Response.json(release()));
  await check;
  await tick(day);
  assert.deepEqual(changes, []);
  assert.equal(calls.length, 1);
  monitor.stop();
  assert.equal(await monitor.open('0.1.10'), false);
  assert.deepEqual(await monitor.check(), { status: 'disabled' });
});

test('offline, rate limits and malformed responses never report up to date', async (t) => {
  const replies = [
    () => { throw new Error('offline'); },
    () => new Response(null, { status: 403 }),
    () => new Response('not JSON'),
    () => Response.json(release('0.1.3')),
  ];
  const { monitor, configure, tick, calls, changes } = setup(t, () => replies.shift()());
  configure(true);
  assert.deepEqual(await monitor.check(), { status: 'error' });
  await tick(3_600_000);
  assert.equal(calls.length, 2);
  assert.deepEqual(await monitor.check(), { status: 'error' });
  assert.deepEqual(await monitor.check(), { status: 'current' });
  assert.deepEqual(changes, []);
});
