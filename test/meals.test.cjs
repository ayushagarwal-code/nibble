'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMeals } = require('../desktop/meals.cjs');

// Real metadata checks on disposable files. No test calls the native Trash.
function fixture(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nibble-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'a note.txt');
  const second = path.join(dir, 'B.png');
  fs.writeFileSync(file, 'one');
  fs.writeFileSync(second, 'two');

  const moved = [];
  const events = [];
  const done = Promise.withResolvers();
  const meals = createMeals({
    trashItem: async (name) => {
      moved.push(name);
    },
    notify(event) {
      events.push(event);
      if (event.type === 'done') done.resolve(event);
    },
    ...options,
  });
  t.after(meals.cancel);
  return { dir, file, second, moved, events, meals, done: done.promise };
}

test('a valid drop starts a full 10-second countdown without prompting', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const confirm = t.mock.fn();
  const { meals, events, moved, file, second, done } = fixture(t, { confirm });
  const start = Date.now();
  await meals.offer([file, second, file]);
  assert.equal(confirm.mock.callCount(), 0);
  assert.equal(meals.busy(), true);
  const pending = { type: 'pending', count: 2, deadline: start + 10_000 };
  assert.deepEqual(events, [pending]);
  t.mock.timers.tick(9_999);
  assert.deepEqual(events, [pending]);
  assert.deepEqual(moved, []);
  t.mock.timers.tick(1);
  assert.deepEqual(events, [pending, { type: 'working', count: 2 }]);
  assert.deepEqual(await done, { type: 'done', count: 2, failed: 0 });
  assert.deepEqual(moved, [file, second]);
  assert.equal(events.length, 3);
  assert.equal(meals.busy(), false);
});

test('rejects an entire malformed, oversized, missing or mixed batch before scheduling', async (t) => {
  const { meals, file, dir, moved, events } = fixture(t);
  const invalid = [
    null,
    [],
    Array(21).fill(file),
    [file, 0],
    [file, 'relative.txt'],
    [file, 'https://example.org/file'],
    [file, '//server/share/file'],
    [file, dir],
    [file, path.join(dir, 'missing.txt')],
  ];
  if (process.platform !== 'win32') {
    const link = path.join(dir, 'link');
    fs.symlinkSync(file, link);
    const disguised = path.join(dir, 'a\u202e.txt');
    fs.writeFileSync(disguised, 'data');
    invalid.push([file, link], [file, '/dev/null'], [file, disguised]);
  }
  for (const batch of invalid) {
    await meals.offer(batch);
    assert.equal(meals.busy(), false);
    assert.equal(events.at(-1).type, 'error');
  }
  assert.equal(events.length, invalid.length);
  assert.deepEqual(moved, []);
  const serialized = JSON.stringify(events);
  for (const value of [path.basename(dir), path.basename(file), 'missing.txt']) {
    assert.ok(!serialized.includes(value));
  }
});

test('only the first drop is accepted while validation or a countdown is active', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, second, events, moved, done } = fixture(t);
  const first = meals.offer([file]);
  await meals.offer([second]);
  await first;
  t.mock.timers.tick(5_000);
  await meals.offer([second]);
  assert.equal(events.length, 1);
  assert.deepEqual(moved, []);
  t.mock.timers.tick(5_000);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 0 });
  assert.deepEqual(moved, [file]);
  assert.equal(meals.busy(), false);
});

test('Undo at the last millisecond keeps the entire batch and only fires once', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, second, events, moved } = fixture(t);
  await meals.offer([file, second]);
  t.mock.timers.tick(9_999);
  meals.undo();
  meals.undo();
  t.mock.timers.tick(10_000);
  assert.deepEqual(
    events.map((e) => e.type),
    ['pending', 'undone'],
  );
  assert.deepEqual(events[1], { type: 'undone', count: 2 });
  assert.deepEqual(moved, []);
  assert.equal(meals.busy(), false);
});

test('closing during validation or countdown leaves no work behind', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, second, events, moved } = fixture(t);
  const checking = meals.offer([file, second]);
  meals.cancel();
  const next = meals.offer([second]);
  await Promise.all([checking, next]);
  assert.equal(meals.busy(), true);
  meals.cancel();
  t.mock.timers.tick(10_000);
  assert.deepEqual(events, [{ type: 'pending', count: 1, deadline: 10_000 }]);
  assert.deepEqual(moved, []);
  assert.equal(meals.busy(), false);
});

test('skips modified and same-sized replacement files, even if the names match', async (t) => {
  const { meals, file, second, moved, done } = fixture(t, { delayMs: 1 });
  await meals.offer([file, second]);
  fs.writeFileSync(file, 'new contents');
  fs.renameSync(second, second + '.original');
  fs.writeFileSync(second, 'two');
  assert.deepEqual(await done, { type: 'done', count: 0, failed: 2 });
  assert.deepEqual(moved, []);
});

test('rechecks each file right before the native call and cannot undo in-flight moves', async (t) => {
  const calls = [];
  const { meals, file, second, events, done } = fixture(t, {
    delayMs: 1,
    trashItem: async (name) => {
      calls.push(name);
      meals.undo();
      meals.cancel();
      await meals.offer([file]);
      fs.renameSync(second, second + '.renamed');
    },
  });
  await meals.offer([file, second]);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 1 });
  assert.deepEqual(calls, [file]);
  assert.deepEqual(
    events.map((e) => e.type),
    ['pending', 'working', 'done'],
  );
  assert.equal(meals.busy(), false);
});

test('an OS refusal is counted separately, never retried as permanent deletion', async (t) => {
  const { meals, file, second, events, done } = fixture(t, {
    delayMs: 1,
    trashItem: async (name) => {
      if (name === file) throw new Error('Cannot move ' + name);
    },
  });
  await meals.offer([file, second]);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 1 });
  assert.ok(!JSON.stringify(events).includes(path.basename(file)));
  assert.equal(fs.readFileSync(file, 'utf8'), 'one');
  assert.equal(meals.busy(), false);
});

test('optional confirmation prevents timeout until explicit confirmation; Undo still has full window', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, second, events, moved, done } = fixture(t, { requireConfirmation: () => true });
  await meals.offer([file, second]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'confirm');
  assert.equal(events[0].count, 2);
  const id = events[0].confirmationId;
  assert.equal(typeof id, 'string');
  t.mock.timers.tick(60_000);
  assert.deepEqual(moved, []);
  await meals.offer([second]);
  assert.equal(events.length, 1);
  meals.confirm(id);
  assert.deepEqual(events.at(-1), { type: 'pending', count: 2, deadline: 70_000 });
  meals.confirm(id);
  t.mock.timers.tick(9_999);
  assert.deepEqual(moved, []);
  t.mock.timers.tick(1);
  assert.deepEqual(await done, { type: 'done', count: 2, failed: 0 });
  assert.deepEqual(moved, [file, second]);
});

test('declining, quitting, and undoing a confirmed batch never moves files', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, events, moved } = fixture(t, { requireConfirmation: () => true });
  await meals.offer([file]); const declined = events.at(-1).confirmationId; meals.undo(); meals.confirm(declined);
  assert.equal(events.at(-1).type, 'undone');
  await meals.offer([file]); const quit = events.at(-1).confirmationId; meals.cancel(); meals.confirm(quit);
  assert.equal(meals.busy(), false);
  await meals.offer([file]); meals.confirm(events.at(-1).confirmationId); t.mock.timers.tick(9_999); meals.undo();
  t.mock.timers.tick(100_000);
  assert.equal(meals.busy(), false);
  assert.deepEqual(moved, []);
});

test('changed file during confirmation is not moved after acceptance', async (t) => {
  const { meals, file, second, done, moved, events } = fixture(t, { requireConfirmation: () => true, delayMs: 1 });
  await meals.offer([file, second]);
  fs.writeFileSync(file, 'changed');
  meals.confirm(events.at(-1).confirmationId);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 1 });
  assert.deepEqual(moved, [second]);
});

test('invalid or unreadable policy refuses a meal; later valid opt-out restores normal countdown', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  let mode = null;
  const { meals, file, moved, events, done } = fixture(t, {
    requireConfirmation() {
      if (mode === 'throw') throw new Error('Synthetic profile failure');
      return mode;
    }
  });
  for (const bad of [null, 'throw']) {
    mode = bad; await meals.offer([file]); meals.confirm(); t.mock.timers.tick(60_000);
    assert.equal(events.at(-1).type, 'error'); assert.equal(meals.busy(), false);
  }
  mode = false;
  await meals.offer([file]); assert.equal(events.at(-1).type, 'pending');
  t.mock.timers.tick(10_000);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 0 });
  assert.deepEqual(moved, [file]);
});

test('a delayed approval cannot confirm another window’s newer batch', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { meals, file, second, events, moved, done } = fixture(t, { requireConfirmation: () => true });
  await meals.offer([file]);
  const stale = events.at(-1).confirmationId;
  meals.undo();
  await meals.offer([second]);
  const current = events.at(-1).confirmationId;
  assert.notEqual(current, stale);
  for (const wrong of [undefined, null, '', stale]) {
    meals.confirm(wrong);
    t.mock.timers.tick(60_000);
    assert.equal(events.at(-1).type, 'confirm');
    assert.deepEqual(moved, []);
  }
  meals.confirm(current);
  assert.equal(events.at(-1).type, 'pending');
  assert.ok(!Object.hasOwn(events.at(-1), 'confirmationId'));
  t.mock.timers.tick(10_000);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 0 });
  assert.deepEqual(moved, [second]);
});
