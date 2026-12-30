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

function legacyRecord({ herd, dark, autoHideVideo, updateNotices, remindAfter, ...settings }, version = 1) {
  const data = { ...settings, herd: herd.slice(0, 3).map(({ species, story, ...pet }) => pet) };
  if (version >= 2) data.dark = dark;
  if (version >= 3) data.autoHideVideo = autoHideVideo;
  return { version, data };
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
  state.autoHideVideo = false;
  state.active = 7;
  state.updateNotices = false;
  state.remindAfter = 1_940_000_000_000;
  state.herd[7].name = '🧑🏾‍🌾'.repeat(20);
  state.herd[7].coat = 'Rose';
  model.feed(state.herd[7], 12);
  assert.equal(profile.save(state), true);
  assert.deepEqual(createProfile(dir).load(), state);
  for (const file of [primary, backup]) {
    const record = JSON.parse(fs.readFileSync(file));
    assert.equal(record.version, 4);
    assert.equal(record.data.herd.length, 8);
    assert.equal(record.data.updateNotices, false);
    assert.equal(record.data.remindAfter, 1_940_000_000_000);
    assert.equal(record.data.dark, true);
    assert.equal(record.data.autoHideVideo, false);
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});

for (const version of [1, 2, 3]) {
  test(`saving unchanged v${version} progress adds five pets to both distinct snapshots`, (t) => {
    const { state, dir, profile, primary, backup } = setup(t);
    const older = structuredClone(state);
    older.herd[0].files = 5;
    older.sound = true;
    state.dark = version >= 2;
    state.autoHideVideo = version < 3;
    state.herd[1].name = '🐾'.repeat(16);
    fs.mkdirSync(dir);
    fs.writeFileSync(primary, JSON.stringify(legacyRecord(state, version)));
    fs.writeFileSync(backup, JSON.stringify(legacyRecord(older, version)));
    const loaded = profile.load();
    assert.deepEqual(loaded, state);
    assert.equal(loaded.autoHideVideo, version < 3);
    assert.equal(loaded.updateNotices, true);
    assert.equal(loaded.remindAfter, 0);
    assert.equal(JSON.parse(fs.readFileSync(primary)).version, version);
    profile.save(loaded);
    for (const [file, snapshot] of [
      [primary, state],
      [backup, older],
    ]) {
      const { herd, ...settings } = snapshot;
      assert.deepEqual(JSON.parse(fs.readFileSync(file)), {
        version: 4,
        data: { ...settings, herd: herd.map(({ species, story, ...pet }) => pet) },
      });
    }
    fs.writeFileSync(primary, '{');
    assert.deepEqual(createProfile(dir).load(), older);
  });
}

test('an old name with previously permitted controls migrates without resetting progress', (t) => {
  const { state, dir, profile, primary } = setup(t);
  const legacy = legacyRecord(state, 3);
  legacy.data.herd[0].name = 'B\u0085e\u200bbé';
  fs.mkdirSync(dir);
  fs.writeFileSync(primary, JSON.stringify(legacy));
  state.herd[0].name = 'Bebé';
  assert.deepEqual(profile.load(), state);
  profile.save(state);
  assert.deepEqual(createProfile(dir).load(), state);
});

test('enabling dark mode while recovering a v1 backup retains the previous light profile', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  fs.mkdirSync(dir);
  fs.writeFileSync(primary, '{');
  fs.writeFileSync(backup, JSON.stringify(legacyRecord(state)));
  assert.deepEqual(profile.load(), state);
  const dark = { ...state, dark: true };
  profile.save(dark);
  assert.deepEqual(createProfile(dir).load(), dark);
  assert.equal(JSON.parse(fs.readFileSync(backup)).version, 4);
  fs.rmSync(primary);
  assert.deepEqual(profile.load(), state);
});

test('recovering a dark v2 backup retains progress and a subsequent auto-hide opt-out', (t) => {
  const { state, dir, profile, primary, backup } = setup(t);
  state.dark = true;
  fs.mkdirSync(dir);
  fs.writeFileSync(primary, '{');
  fs.writeFileSync(backup, JSON.stringify(legacyRecord(state, 2)));
  assert.deepEqual(profile.load(), state);
  const disabled = { ...state, autoHideVideo: false };
  profile.save(disabled);
  const reopened = createProfile(dir);
  assert.deepEqual(reopened.load(), disabled);
  reopened.save({ ...disabled, sound: true });
  fs.rmSync(primary);
  assert.deepEqual(reopened.load(), disabled);
});

test('each profile version requires exactly its own settings and boolean types', (t) => {
  const { state, dir, profile, primary } = setup(t);
  fs.mkdirSync(dir);
  const { data } = legacyRecord(state);
  const v3 = legacyRecord(state, 3).data;
  const v4 = {
    ...state,
    herd: state.herd.map(({ species, story, ...pet }) => pet),
  };
  const { active, ...incomplete } = data;
  for (const record of [
    { version: 1, data: { ...data, dark: false } },
    { version: 1, data: { ...data, dark: true } },
    { version: 1, data: { ...data, autoHideVideo: true } },
    { version: 1, data: incomplete },
    { version: 1, data: { ...data, path: primary } },
    { version: 1, data, unknown: true },
    { version: 2, data },
    { version: 2, data: { ...data, dark: 'true' } },
    { version: 2, data: { ...incomplete, dark: true } },
    { version: 2, data: { ...data, dark: false, autoHideVideo: false } },
    { version: 3, data: { ...data, dark: false } },
    { version: 3, data: { ...data, autoHideVideo: true } },
    { version: 3, data: { ...data, dark: true, autoHideVideo: 'false' } },
    { version: 3, data: { ...v3, active: 3 } },
    { version: 3, data: { ...v3, herd: v4.herd } },
    { version: 3, data: { ...v3, updateNotices: true } },
    { version: 3, data: { ...v3, remindAfter: 0 } },
    { version: 4, data: v3 },
    { version: 4, data: { ...v4, herd: v3.herd } },
    { version: 4, data: { ...v4, updateNotices: 'false' } },
    { version: 4, data: { ...v4, remindAfter: -1 } },
    ...[{ name: 'a'.repeat(17) }, { name: 'M\u202ei' }, { coat: 'Mint' }, { wear: 'Flower' }].map(
      (override) => ({
        version: 3,
        data: { ...v3, herd: [{ ...v3.herd[0], ...override }, ...v3.herd.slice(1)] },
      }),
    ),
    { version: 2.5, data: { ...data, dark: true } },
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
    fs.writeFileSync(file, '{"version":5}');
    assert.throws(profile.load, { code: 'EPROFILE_NEWER' });
    assert.throws(() => profile.save(state), { code: 'EPROFILE_NEWER' });
    assert.equal(fs.readFileSync(file, 'utf8'), '{"version":5}');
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
    { ...state, active: 8 },
    { ...state, herd: state.herd.slice(0, 3) },
    { ...state, updateNotices: null },
    { ...state, remindAfter: 0.5 },
    { ...state, dark: 1 },
    { ...state, autoHideVideo: 0 },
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
  assert.equal(JSON.parse(fs.readFileSync(backup)).version, 4);
  assert.deepEqual(profile.load(), state);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
  locked.mock.restore();
  profile.save(state);
  assert.equal(JSON.parse(fs.readFileSync(primary)).version, 4);
  fs.rmSync(primary);
  assert.deepEqual(profile.load(), older);
});

test('a failed atomic replacement leaves the existing primary and no temporary files', (t) => {
  const { state, dir, profile, primary } = setup(t);
  profile.save(state);
  lockFile(t, primary);
  assert.throws(() => profile.save({ ...state, sound: true }), { code: 'EBUSY' });
  assert.deepEqual(profile.load(), state);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['profile.json', 'profile.previous.json']);
});
