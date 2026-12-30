'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createProfile } = require('../desktop/profile.cjs');
const model = require('../ui/model.js');

function setup(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'nibble-profile-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'My pets 🐾');
  const state = model.read(null, []);
  state.herd[0].name = 'パン 🥐';
  state.herd[0].coat = 'Lilac';
  state.herd[2].seconds = Number.MAX_SAFE_INTEGER;
  state.active = 2;
  state.pin = false;
  state.checkOnLaunch = true;
  return {
    state,
    dir,
    profile: createProfile(dir),
    primary: join(dir, 'profile.json'),
    backup: join(dir, 'profile.previous.json'),
  };
}

test('a new installation reads all progress and settings from the same user directory', (t) => {
  const { state, dir, profile, primary } = setup(t);
  assert.equal(profile.load(), null);
  assert.equal(profile.save(state), true);
  assert.deepEqual(createProfile(dir).load(), state);
  assert.equal(JSON.parse(fs.readFileSync(primary)).version, 1);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});

test('a corrupt primary falls back to the last distinct snapshot and can be repaired', (t) => {
  const { state, dir, profile, primary } = setup(t);
  profile.save(state);
  const newer = structuredClone(state);
  model.feed(newer.herd[1], 4);
  profile.save(newer);
  profile.save(newer);
  assert.deepEqual(profile.load(), newer);
  fs.writeFileSync(primary, '{');
  const upgrade = createProfile(dir);
  assert.deepEqual(upgrade.load(), state);
  upgrade.save(state);
  assert.equal(JSON.parse(fs.readFileSync(primary)).data.active, 2);
  assert.deepEqual(upgrade.load(), state);
});

test('unreadable progress cannot silently be reset, including with one missing copy', (t) => {
  const { state, profile, primary, backup } = setup(t);
  profile.save(state);
  fs.writeFileSync(primary, '{"version":1,"data":{}}');
  fs.writeFileSync(backup, 'broken');
  assert.throws(profile.load, { code: 'EPROFILE_CORRUPT' });
  assert.throws(() => profile.save(state), { code: 'EPROFILE_CORRUPT' });
  assert.equal(fs.readFileSync(backup, 'utf8'), 'broken');
  fs.rmSync(backup);
  assert.throws(() => profile.save(state), { code: 'EPROFILE_CORRUPT' });
  assert.equal(fs.readFileSync(primary, 'utf8'), '{"version":1,"data":{}}');
});

test('a downgrade refuses to replace a newer version in either location', (t) => {
  const { state, profile, primary, backup } = setup(t);
  profile.save(state);
  for (const file of [primary, backup]) {
    const original = fs.readFileSync(file);
    fs.writeFileSync(file, '{"version":2}');
    assert.throws(profile.load, { code: 'EPROFILE_NEWER' });
    assert.throws(() => profile.save(state), { code: 'EPROFILE_NEWER' });
    assert.equal(fs.readFileSync(file, 'utf8'), '{"version":2}');
    fs.writeFileSync(file, original);
  }
});

test('invalid state, extra fields and path arguments cannot replace a profile', (t) => {
  const { state, profile, primary } = setup(t);
  profile.save(state);
  for (const value of [null, '', primary, { ...state, path: primary }, { ...state, active: 3 }]) {
    assert.throws(() => profile.save(value), { code: 'EPROFILE_INVALID' });
  }
  assert.deepEqual(profile.load(), state);
});

test('a failed atomic replacement leaves the existing primary and no temporary files', (t) => {
  const { state, dir, profile, primary } = setup(t);
  profile.save(state);
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === primary) throw Object.assign(new Error('File locked'), { code: 'EBUSY' });
    return rename(from, to);
  });
  assert.throws(() => profile.save({ ...state, sound: true }), { code: 'EBUSY' });
  assert.deepEqual(profile.load(), state);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});
