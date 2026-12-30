'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { createMeals } = require('../desktop/meals.cjs');

// Real metadata checks on disposable files. No test calls the native Trash.
function fixture(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nibble-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'a note.txt');
  const second = path.join(dir, 'B.png');
  fs.writeFileSync(file, 'one');
  fs.writeFileSync(second, 'two');

  const prompts = [];
  const moved = [];
  const events = [];
  const done = Promise.withResolvers();
  const meals = createMeals({
    delayMs: 1,
    confirm: async (names) => {
      prompts.push(names);
      return true;
    },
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
  return { dir, file, second, prompts, moved, events, meals, done: done.promise };
}

test('confirms only basenames once and moves each distinct path after the deadline', async (t) => {
  const { meals, prompts, events, moved, file, second, done } = fixture(t, { delayMs: 25 });
  const start = Date.now();
  await meals.offer([file, second, file]);
  assert.deepEqual(prompts, [['a note.txt', 'B.png']]);
  assert.equal(meals.busy(), true);
  assert.deepEqual(moved, []);
  assert.equal(events[0].type, 'pending');
  assert.equal(events[0].count, 2);
  assert.ok(events[0].deadline >= start + 25);
  assert.deepEqual(await done, { type: 'done', count: 2, failed: 0 });
  assert.deepEqual(moved, [file, second]);
  assert.deepEqual(events[1], { type: 'working', count: 2 });
  assert.equal(meals.busy(), false);
  assert.ok(!JSON.stringify(events).includes(file));
});

test('rejects an entire malformed, oversized, missing or mixed batch before asking', async (t) => {
  const { meals, file, dir, prompts, moved, events } = fixture(t);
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
  assert.deepEqual(prompts, []);
  assert.deepEqual(moved, []);
  assert.ok(!JSON.stringify(events).includes(dir));
});

test('requires an explicit yes and does not expose errors from a failed dialog', async (t) => {
  const responses = [false, 'true', undefined];
  const { meals, file, moved, events } = fixture(t, {
    confirm: async () => {
      if (!responses.length) throw new Error(file);
      return responses.shift();
    },
  });
  for (let i = 0; i < 4; i++) await meals.offer([file]);
  assert.deepEqual(
    events.map((e) => e.type),
    ['cancelled', 'cancelled', 'cancelled', 'error'],
  );
  assert.ok(!JSON.stringify(events).includes(file));
  assert.equal(meals.busy(), false);
  assert.deepEqual(moved, []);
});

test('a second drop cannot replace a pending meal and Undo cancels the entire timer', async (t) => {
  const { meals, file, second, prompts, events, moved } = fixture(t);
  await meals.offer([file, second]);
  await meals.offer([second]);
  meals.undo();
  meals.undo();
  await wait(20);
  assert.deepEqual(
    events.map((e) => e.type),
    ['pending', 'undone'],
  );
  assert.equal(events[1].count, 2);
  assert.equal(prompts.length, 1);
  assert.deepEqual(moved, []);
  assert.equal(meals.busy(), false);
});

test('closing before validation, mid-dialog or during countdown leaves no work behind', async (t) => {
  const showing = Promise.withResolvers();
  const answer = Promise.withResolvers();
  const { meals, file, second, events, moved } = fixture(t, {
    confirm: async ([name]) => {
      if (name === 'B.png') return true;
      showing.resolve();
      return answer.promise;
    },
  });
  const checking = meals.offer([file]);
  meals.cancel();
  await checking;
  const asking = meals.offer([file]);
  await showing.promise;
  meals.cancel();
  await meals.offer([second]);
  answer.resolve(true);
  await asking;
  assert.equal(meals.busy(), true);
  meals.cancel();
  await wait(20);
  assert.deepEqual(
    events.map((e) => e.type),
    ['pending'],
  );
  assert.deepEqual(moved, []);
  assert.equal(meals.busy(), false);
});

test('skips modified and same-sized replacement files, even if the names match', async (t) => {
  const { meals, file, second, moved, done } = fixture(t);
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
    trashItem: async (name) => {
      if (name === file) throw new Error('Cannot move ' + name);
    },
  });
  await meals.offer([file, second]);
  assert.deepEqual(await done, { type: 'done', count: 1, failed: 1 });
  assert.ok(!JSON.stringify(events).includes(file));
  assert.equal(fs.readFileSync(file, 'utf8'), 'one');
  assert.equal(meals.busy(), false);
});
