'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../ui/model.js');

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
  assert.equal(model.tidyName('🐾'.repeat(20)), '🐾'.repeat(16));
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
