'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStartup } = require('../desktop/startup.cjs');

const path = 'C:\\Users\\Test Name\\AppData\\Local\\Programs\\nibble-desktop\\Nibble.exe';
const registered = { name: 'Nibble', path, args: ['--startup'], scope: 'user', enabled: true };

function setup(platform = 'win32', isPackaged = true) {
  const calls = [];
  const launchItems = [];
  const app = {
    isPackaged,
    getLoginItemSettings(options) {
      assert.deepEqual(options, { path, args: ['--startup'] });
      return { launchItems };
    },
    setLoginItemSettings(options) {
      calls.push(options);
      launchItems.length = 0;
      if (options.openAtLogin) launchItems.push({ ...options, scope: 'user' });
    },
  };
  return { app, calls, launchItems, startup: createStartup(app, platform, path) };
}

test('only an installed Windows login launch starts with the meadow hidden', () => {
  const { startup } = setup();
  assert.equal(startup.isLogin([path, '--startup']), true);
  assert.equal(startup.isLogin([path]), false);
  assert.equal(startup.isLogin([path, '--startup-other']), false);
  for (const [platform, packaged] of [['darwin', true], ['linux', true], ['win32', false]]) {
    const { startup, calls } = setup(platform, packaged);
    assert.equal(startup.isLogin([path, '--startup']), false);
    assert.equal(startup.read(), null);
    assert.equal(startup.set(true), null);
    assert.deepEqual(calls, []);
  }
});

test('Windows may report no positional arguments for a switch-only login item', () => {
  const { startup, launchItems } = setup();
  launchItems.push({ ...registered, args: [] });
  assert.equal(startup.read(), true);
  launchItems[0].enabled = false;
  assert.equal(startup.read(), false);
  assert.equal(startup.set(true), true);
});

test('Start with Windows reflects external changes and never turns itself back on', () => {
  const { startup, calls, launchItems } = setup();
  launchItems.push({ ...registered });
  assert.equal(startup.read(), true);
  launchItems[0].enabled = false;
  assert.equal(startup.read(), false);
  assert.deepEqual(calls, []);
  assert.equal(startup.set(true), true);
  assert.equal(startup.set(false), false);
  assert.equal(startup.read(), false);
  assert.deepEqual(calls, [true, false].map((enabled) => ({
    path, args: ['--startup'], name: 'Nibble', enabled, openAtLogin: enabled,
  })));
});

test('invalid requests, unrelated login items and OS errors cannot silently enable startup', () => {
  const { app, startup, calls, launchItems } = setup();
  assert.equal(startup.set('yes'), null);
  launchItems.push({ ...registered, args: ['--unrelated'] });
  assert.equal(startup.set(true), null);
  launchItems[0] = { ...registered, path: 'D:\\Other\\Nibble.exe' };
  assert.equal(startup.set(false), null);
  app.getLoginItemSettings = () => { throw new Error('unavailable'); };
  assert.equal(startup.set(true), null);
  assert.deepEqual(calls, []);
  app.getLoginItemSettings = () => ({ launchItems: [] });
  app.setLoginItemSettings = () => { throw new Error('blocked'); };
  assert.equal(startup.set(true), null);
  app.setLoginItemSettings = () => {};
  assert.equal(startup.set(true), false);
});
