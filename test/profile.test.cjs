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
  state.herd[0].wear = 'Bow';
  model.feed(state.herd[0], 14);
  state.herd[2].seconds = Number.MAX_SAFE_INTEGER;
  state.active = 2;
  state.pin = false;
  state.sunset = true;
  state.corner = 'top-left';
  state.checkOnLaunch = true;
  return {
    state,
    dir,
    profile: createProfile(dir),
    primary: join(dir, 'profile.json'),
    backup: join(dir, 'profile.previous.json'),
  };
}

function legacyRecord({ herd, dark, confirmFileMoves, ...settings }) {
  return {
    version: 1,
    data: { ...settings, herd: herd.map(({ species, story, ...pet }) => pet) },
  };
}

function lockFile(t, file) {
  const rename = fs.renameSync;
  return t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file) throw Object.assign(new Error('File locked'), { code: 'EBUSY' });
    return rename(from, to);
  });
}

test('a new installation reads all progress and settings from the same user directory', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  assert.equal(profile.load(), null);
  state.dark = true;
  assert.equal(profile.save(state), true);
  assert.deepEqual(createProfile(dir).load(), state);
  for (const file of [primary, backup]) {
    const record = JSON.parse(fs.readFileSync(file));
    assert.equal(record.version, 3);
    assert.equal(record.data.dark, true);
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});

test('saving unchanged v1 progress upgrades both distinct snapshots in light mode', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  const older = structuredClone(state);
  older.herd[0].files = 5;
  older.sound = true;
  fs.mkdirSync(dir);
  fs.writeFileSync(primary, JSON.stringify(legacyRecord(state)));
  fs.writeFileSync(backup, JSON.stringify(legacyRecord(older)));
  const loaded = profile.load();
  assert.deepEqual(loaded, state);
  assert.equal(loaded.dark, false);
  assert.equal(JSON.parse(fs.readFileSync(primary)).version, 1);
  profile.save(loaded);
  for (const [file, snapshot] of [
    [primary, state],
    [backup, older],
  ]) {
    assert.deepEqual(JSON.parse(fs.readFileSync(file)), {
      version: 3,
      data: { ...legacyRecord(snapshot).data, dark: false, confirmFileMoves: false },
    });
  }
  fs.writeFileSync(primary, '{');
  assert.deepEqual(createProfile(dir).load(), { ...older, confirmFileMoves: true });
});

test('enabling dark mode while recovering a v1 backup retains the previous light profile', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  fs.mkdirSync(dir);
  fs.writeFileSync(primary, '{');
  fs.writeFileSync(backup, JSON.stringify(legacyRecord(state)));
  assert.deepEqual(profile.load(), { ...state, confirmFileMoves: true });
  const dark = { ...state, dark: true, confirmFileMoves: true };
  profile.save(dark);
  assert.deepEqual(createProfile(dir).load(), dark);
  assert.equal(JSON.parse(fs.readFileSync(backup)).version, 3);
  fs.rmSync(primary);
  assert.deepEqual(profile.load(), { ...state, confirmFileMoves: true });
});

test('v1 must lack dark, v2 must include a boolean and both require complete settings', (t) => {
  const { state, dir, profile, primary } = setup(t);
  fs.mkdirSync(dir);
  const { data } = legacyRecord(state);
  const { active, ...incomplete } = data;
  for (const record of [
    { version: 1, data: { ...data, dark: false } },
    { version: 1, data: { ...data, dark: true } },
    { version: 1, data: incomplete },
    { version: 1, data: { ...data, path: primary } },
    { version: 1, data, unknown: true },
    { version: 2, data },
    { version: 2, data: { ...data, dark: 'true' } },
    { version: 2, data: { ...incomplete, dark: true } },
    { version: 2, data: { ...data, dark: true, confirmFileMoves: false } },
    { version: 3, data: { ...data, dark: true } },
    { version: 3, data: { ...data, dark: true, confirmFileMoves: 'yes' } },
  ]) {
    const raw = JSON.stringify(record);
    fs.writeFileSync(primary, raw);
    assert.throws(profile.load, { code: 'EPROFILE_CORRUPT' });
    assert.throws(() => profile.save(state), { code: 'EPROFILE_CORRUPT' });
    assert.equal(fs.readFileSync(primary, 'utf8'), raw);
  }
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
  const recovered = { ...state, confirmFileMoves: true };
  assert.deepEqual(upgrade.load(), recovered);
  upgrade.save(recovered);
  assert.equal(JSON.parse(fs.readFileSync(primary)).data.active, 2);
  assert.deepEqual(upgrade.load(), recovered);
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
    fs.writeFileSync(file, '{"version":4}');
    assert.throws(profile.load, { code: 'EPROFILE_NEWER' });
    assert.throws(() => profile.save(state), { code: 'EPROFILE_NEWER' });
    assert.equal(fs.readFileSync(file, 'utf8'), '{"version":4}');
    fs.writeFileSync(file, original);
  }
});

test('invalid state, extra fields and path arguments cannot replace a profile', (t) => {
  const { state, profile, primary } = setup(t);
  profile.save(state);
  for (const value of [
    null,
    '',
    primary,
    { ...state, path: primary },
    { ...state, active: 3 },
    { ...state, dark: 1 },
  ]) {
    assert.throws(() => profile.save(value), { code: 'EPROFILE_INVALID' });
  }
  assert.deepEqual(profile.load(), state);
});

test('an interrupted v1 migration keeps both snapshots readable and retries on save', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  fs.mkdirSync(dir);
  const legacy = JSON.stringify(legacyRecord(state));
  const older = { ...state, sound: true };
  fs.writeFileSync(primary, legacy);
  fs.writeFileSync(backup, JSON.stringify(legacyRecord(older)));
  const locked = lockFile(t, primary);
  assert.throws(() => profile.save(state), { code: 'EBUSY' });
  assert.equal(fs.readFileSync(primary, 'utf8'), legacy);
  assert.equal(JSON.parse(fs.readFileSync(backup)).version, 3);
  assert.deepEqual(profile.load(), state);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
  locked.mock.restore();
  profile.save(state);
  assert.equal(JSON.parse(fs.readFileSync(primary)).version, 3);
  fs.rmSync(primary);
  assert.deepEqual(profile.load(), { ...older, confirmFileMoves: true });
});

test('a failed atomic replacement leaves the existing primary and no temporary files', (t) => {
  const { state, dir, profile, primary } = setup(t);
  profile.save(state);
  lockFile(t, primary);
  assert.throws(() => profile.save({ ...state, sound: true }), { code: 'EBUSY' });
  assert.deepEqual(profile.load(), state);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});

test('v2 settings and distinct backup migrate to v3 preserving old progress and default off', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  const previous = structuredClone(state);
  previous.herd[1].files = 7;
  fs.mkdirSync(dir);
  const v2 = (data) => ({ version: 2, data: { ...legacyRecord(data).data, dark: data.dark } });
  fs.writeFileSync(primary, JSON.stringify(v2(state)));
  fs.writeFileSync(backup, JSON.stringify(v2(previous)));
  assert.deepEqual(profile.load(), state);
  assert.equal(profile.load().confirmFileMoves, false);
  profile.save(state);
  assert.equal(JSON.parse(fs.readFileSync(backup)).data.confirmFileMoves, false);
  assert.equal(JSON.parse(fs.readFileSync(backup)).data.herd[1].files, 7);
  profile.save({ ...state, confirmFileMoves: true });
  assert.equal(createProfile(dir).load().confirmFileMoves, true);
  assert.equal(JSON.parse(fs.readFileSync(primary)).version, 3);
});

test('recovery cannot silently disable a previously enabled confirmation preference', (t) => {
  const { state, profile, primary, backup } = setup(t);
  profile.save(state);
  profile.save({ ...state, confirmFileMoves: true });
  assert.equal(JSON.parse(fs.readFileSync(backup)).data.confirmFileMoves, false);
  fs.writeFileSync(primary, '{');
  const recovered = profile.load();
  assert.deepEqual(recovered, { ...state, confirmFileMoves: true });
  profile.save(recovered);
  assert.equal(profile.load().confirmFileMoves, true);
  assert.equal(JSON.parse(fs.readFileSync(primary)).data.confirmFileMoves, true);
  // A later explicit opt-out still works on the repaired readable profile.
  profile.save({ ...recovered, confirmFileMoves: false });
  assert.equal(profile.load().confirmFileMoves, false);
});
