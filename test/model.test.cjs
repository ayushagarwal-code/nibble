'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../ui/model.js');

test('a three-pet herd gets five new companions with separate progress and default names', () => {
  const state = model.read({ herd: [{ name: 'Mira', files: 21 }, {}, {}], active: 2 }, []);
  assert.deepEqual(state.herd.map((p) => p.species), [
    'Cat', 'Bunny', 'Bear', 'Puppy', 'Fox', 'Panda', 'Penguin', 'Frog',
  ]);
  assert.deepEqual(state.herd.map((p) => p.name), [
    'Mira', 'Clover', 'Maple', 'Biscuit', 'Ember', 'Bao', 'Pebble', 'Pip',
  ]);
  assert.equal(state.active, 2);
  assert.equal(model.defaultName(0), 'Mochi');
  assert.equal(model.defaultName(7), 'Pip');
  assert.equal(model.defaultName(8), '');
  assert.equal(model.defaultName('0'), '');
  for (const pet of state.herd.slice(3)) {
    assert.equal(pet.files + pet.seconds + pet.belly, 0);
    assert.ok(model.wears.includes(pet.wear));
  }
  model.feed(state.herd[7], 3);
  assert.deepEqual(state.herd.map((p) => p.files), [21, 0, 0, 0, 0, 0, 0, 3]);
});

test('names keep 20 whole graphemes and exclude controls or invisible-only strings', () => {
  assert.equal(model.nameLimit, 20);
  for (const input of [null, 15, {}, '', '   ', '\u200d\ufe0f\u0301', '\ud83d']) {
    assert.equal(model.tidyName(input), '');
  }
  for (const unit of ['🐾', '🌈', 'a\u0308', '👩🏽‍🚀', '🇮🇳', '👨‍👩‍👧‍👦']) {
    assert.equal(model.tidyName(unit.repeat(21)), unit.repeat(20));
  }
  assert.equal(model.tidyName('  宝\n宝\u0085\u202e\u200b\u2028\u2066🐼  '), '宝宝🐼');
  assert.equal(model.tidyName('x'.repeat(19) + ' Z'), 'x'.repeat(19));
  assert.equal(model.tidyName('A' + 'B' + '\u0301'.repeat(512)), 'A');
});

test('update reminders default on and keep a valid reminder timestamp independently', () => {
  const defaults = model.read(null, []);
  assert.equal(defaults.updateNotices, true);
  assert.equal(defaults.remindAfter, 0);
  assert.equal(defaults.checkOnLaunch, false);
  for (const value of [null, '', 'false', {}, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.deepEqual(model.read({ updateNotices: value, remindAfter: value }, []), defaults);
  }
  const disabled = { ...defaults, updateNotices: false, remindAfter: 1_950_000_000_000 };
  assert.deepEqual(model.read(disabled, []), disabled);
});

test('video auto-hide defaults on and remembers an explicit opt-out independently of pinning', () => {
  assert.equal(model.read(null, []).autoHideVideo, true);
  const original = model.read({ pin: false, dark: true, herd: [{ name: 'Ada', files: 7 }] }, []);
  assert.equal(original.autoHideVideo, true);
  for (const autoHideVideo of [null, undefined, true, 'false', 0, {}]) {
    assert.deepEqual(model.read({ ...original, autoHideVideo }, []), original);
  }
  const disabled = { ...original, autoHideVideo: false };
  assert.deepEqual(model.read(disabled, []), disabled);
  assert.deepEqual(model.read({ ...disabled, autoHideVideo: true }, []), original);
});

test('light is the default and only a boolean true enables dark mode', () => {
  assert.equal(model.read(null, []).dark, false);
  const original = model.read({ sunset: true, herd: [{ name: 'Sage', files: 12 }] }, []);
  assert.equal(original.dark, false);
  for (const dark of [null, undefined, false, 'true', 1, {}]) {
    assert.deepEqual(model.read({ ...original, dark }, []), original);
  }
  const night = { ...original, dark: true };
  assert.deepEqual(model.read(night, []), night);
  assert.deepEqual(model.read({ ...night, dark: false }, []), original);
});

test('coerces corrupt preferences to safe values without changing other pets', () => {
  const data = {
    active: 9,
    herd: [{ files: -1, name: '  ', coat: 'missing', seconds: 1.5 }, { name: 'Nori 🐾' }],
  };
  const state = model.read(data, []);
  assert.equal(state.active, 0);
  assert.deepEqual(state.herd[0], model.read(null, []).herd[0]);
  assert.equal(state.herd[1].name, 'Nori 🐾');
  assert.equal(model.tidyName('   Hi\u0000\n '), 'Hi');
  assert.equal(model.tidyName(null), '');
});

test('growth requires the meals and time of the active pet, independently of roundness', () => {
  const {
    herd: [cat, bunny],
  } = model.read(null, []);
  for (const bad of [null, NaN, Infinity, 0, -5, 1.5, '3']) model.feed(cat, bad);
  assert.equal(cat.files, 0);
  model.feed(cat, 2);
  assert.equal(model.stage(cat), 0);
  model.feed(cat, 8);
  assert.equal(cat.belly, 2);
  assert.equal(model.stage(cat), 1);
  cat.seconds = 899;
  assert.equal(model.stage(cat), 1);
  cat.seconds = 900;
  assert.equal(model.stage(cat), 2);
  cat.belly = 0;
  cat.seconds = 3600;
  assert.equal(model.stage(cat), 2);
  model.feed(cat, 15);
  assert.equal(model.stage(cat), 3);
  assert.equal(model.stage(bunny), 0);
});
