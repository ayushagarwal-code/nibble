'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMeals } = require('../desktop/meals.cjs');

function fixture(t, delayMs = 40) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nibble-ancestor-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'plain');
  fs.mkdirSync(target);
  fs.mkdirSync(path.join(target, 'nested'));
  const file = path.join(target, 'nested', 'résumé 🐾.txt');
  fs.writeFileSync(file, 'disposable data');
  const events = [], moved = [], finished = Promise.withResolvers();
  const meals = createMeals({
    delayMs,
    trashItem: async (name) => moved.push(name),
    notify: (event) => {
      events.push(event);
      if (event.type === 'done' || event.type === 'error') finished.resolve(event);
    },
  });
  t.after(meals.cancel);
  const alias = path.join(dir, 'linked');
  return { dir, target, file, alias, meals, events, moved, finished: finished.promise };
}

function directoryLink(target, alias) {
  fs.symlinkSync(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
}

test('accepts ordinary nested Unicode files using the native temp root', async (t) => {
  const { file, meals, moved, finished } = fixture(t);
  await meals.offer([file]);
  assert.deepEqual(await finished, { type: 'done', count: 1, failed: 0 });
  assert.deepEqual(moved, [file]);
  assert.equal(fs.readFileSync(file, 'utf8'), 'disposable data');
});

test('rejects a file with a symbolic-link or junction ancestor, including nested descendants', async (t) => {
  const { target, alias, file, meals, events, moved, finished } = fixture(t);
  directoryLink(target, alias);
  const linked = path.join(alias, 'nested', path.basename(file));
  await meals.offer([file, linked]);
  const result = await finished;
  assert.equal(result.type, 'error');
  assert.equal(meals.busy(), false);
  assert.deepEqual(events.map(e => e.type), ['error']);
  assert.deepEqual(moved, []);
  assert.equal(fs.readFileSync(file, 'utf8'), 'disposable data');
});

test('rechecks linked ancestors before the move even for the exact same file inode', async (t) => {
  const { dir, target, file, meals, events, moved, finished } = fixture(t, 100);
  await meals.offer([file]);
  assert.equal(events[0]?.type, 'pending');
  const renamed = path.join(dir, 'renamed');
  fs.renameSync(target, renamed);
  directoryLink(renamed, target);
  assert.deepEqual(await finished, { type: 'done', count: 0, failed: 1 });
  assert.deepEqual(moved, []);
  assert.equal(fs.readFileSync(file, 'utf8'), 'disposable data');
});

test('accepts normal case-insensitive drive paths on Windows', { skip: process.platform !== 'win32' }, async (t) => {
  const { file, meals, moved, finished } = fixture(t);
  const changed = file[0].toLowerCase() + file.slice(1);
  await meals.offer([changed]);
  assert.deepEqual(await finished, { type: 'done', count: 1, failed: 0 });
  assert.deepEqual(moved, [changed]);
});
