'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createMeals } = require('../desktop/meals.cjs');

test('accepts 20 distinct files including an empty file with a Unicode name', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nibble-boundary-'));
  const names = Array.from({ length: 20 }, (_, i) => (i ? `note ${i}.txt` : '散歩 🐾.txt'));
  const files = names.map((name) => path.join(dir, name));
  const prompts = [];
  const moved = [];
  const events = [];
  const done = Promise.withResolvers();
  const meals = createMeals({
    delayMs: 1,
    confirm: async (batch) => {
      prompts.push(batch);
      return true;
    },
    trashItem: async (file) => {
      moved.push(file);
    },
    notify(event) {
      events.push(event);
      if (event.type === 'done') done.resolve(event);
    },
  });
  t.after(async () => {
    meals.cancel();
    await fs.rm(dir, { recursive: true, force: true });
  });

  for (const [i, file] of files.entries()) await fs.writeFile(file, i ? 'note' : '');
  await meals.offer(files);
  assert.deepEqual(prompts, [names]);
  assert.equal(events[0]?.type, 'pending');
  assert.equal(events[0].count, 20);
  assert.deepEqual(await done.promise, { type: 'done', count: 20, failed: 0 });
  assert.deepEqual(moved, files);
  assert.equal(meals.busy(), false);
});
