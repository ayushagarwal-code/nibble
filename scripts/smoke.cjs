'use strict';

// The Node parent cleans up only its own disposable profile, after Chromium
// finishes writing the last of its caches and releases the profile lock.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');

if (!process.versions.electron) {
  const profile = mkdtempSync(join(tmpdir(), 'nibble-smoke-'));
  try {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const result = spawnSync(
      require('electron'),
      [
        '--ozone-platform=headless',
        '--ozone-override-screen-size=1366,768',
        '--disable-gpu',
        '--user-data-dir=' + profile,
        __filename,
      ],
      { stdio: 'inherit', timeout: 20_000, killSignal: 'SIGKILL', env },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
  return;
}

// Stub both native actions before loading the app. Even a failed smoke test
// never asks the OS to trash anything.
const { app, BrowserWindow, dialog, shell } = require('electron');
const profile = app.commandLine.getSwitchValue('user-data-dir');
assert.ok(profile.startsWith(join(tmpdir(), 'nibble-smoke-')), 'Run this script using Node');
const file = join(profile, 'résumé.txt');
const errors = [];
let confirmOptions;
let verified = false;
app.setPath('userData', profile);
app.setPath('sessionData', profile);
app.on('before-quit', () => {
  if (!verified) {
    console.error('Nibble quit before completing the smoke test', errors);
    app.exit(1);
  }
});
dialog.showMessageBox = async (_win, options) => {
  confirmOptions = options;
  return { response: 1 };
};
shell.trashItem = async () => {
  errors.push('Unexpected call to the native Trash');
};
app.on('web-contents-created', (_event, web) => {
  web.on('preload-error', (_event, _path, error) => errors.push(error.message));
  web.on('console-message', ({ level, message }) => {
    if (level === 'error') errors.push(message);
  });
});

const run = (win, code) => win.webContents.executeJavaScript(code);
const find = (mode) =>
  BrowserWindow.getAllWindows().find((win) => win.webContents.getURL().endsWith('?mode=' + mode));

async function until(check, description) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await pause(30);
  }
  assert.fail('Timed out waiting for ' + description);
}

async function dropOnBuddy(home) {
  const point = await run(
    home,
    `(() => {
    const buddy = document.querySelector('#buddy');
    buddy.scrollIntoView({block: 'center'});
    const r = buddy.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2};
  })()`,
  );
  const client = home.webContents.debugger;
  const data = { items: [], files: [file], dragOperationsMask: 1 };
  client.attach('1.3');
  try {
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await client.sendCommand('Input.dispatchDragEvent', { type, data, ...point });
    }
  } finally {
    client.detach();
  }
}

async function smoke() {
  writeFileSync(file, 'untouched', { flag: 'wx' });
  await until(() => find('home')?.isVisible() && find('pet'), 'both windows');
  const home = find('home');
  const pet = find('pet');
  for (const win of [home, pet]) {
    assert.equal(await run(win, 'typeof require'), 'undefined');
    assert.equal(await run(win, 'Boolean(document.querySelector("#petCanvas"))'), true);
    await run(win, 'window.__smoke = []; nibble.onMeal(s => window.__smoke.push(s.type)); true');
  }
  await run(
    home,
    'localStorage.setItem("smoke", "shared"); nibble.position("top-left"); nibble.pin(false); nibble.hideHome()',
  );
  await until(() => !home.isVisible() && pet.isVisible() && !pet.isAlwaysOnTop(), 'pet controls');
  assert.deepEqual(pet.getPosition(), [12, 12]);
  assert.equal(await run(pet, 'localStorage.getItem("smoke")'), 'shared');
  await run(pet, 'document.querySelector("#buddy").click()');
  await until(() => home.isVisible(), 'home to reopen');

  await run(home, 'document.querySelector("#snack").click()');
  await until(() => run(pet, 'nibble.loadProfile().data?.herd[0].files===1'), 'profile save');
  assert.equal(await run(home, 'nibble.checkUpdates()'), 'disabled');
  assert.equal(await run(pet, 'nibble.saveProfile(nibble.loadProfile().data)'), false);
  await run(home, 'document.querySelector("#settings").click()');
  await dropOnBuddy(pet);
  await until(() => run(home, '!document.querySelector("#modal").open'), 'settings dismissal');
  await until(() => run(pet, 'window.__smoke.includes("pending")'), 'native drop confirmation');
  assert.equal(confirmOptions.defaultId, 0);
  assert.ok(confirmOptions.detail.includes('résumé.txt'));
  assert.equal(await run(home, 'document.querySelector("#settings").disabled'), true);
  assert.equal(await run(pet, 'document.querySelector("#undo").checkVisibility()'), true);
  await run(pet, 'document.querySelector("#undo").click()');
  for (const win of [home, pet]) {
    await until(() => run(win, 'window.__smoke.includes("undone")'), 'undo');
  }
  assert.equal(readFileSync(file, 'utf8'), 'untouched');
  assert.deepEqual(errors, []);
}

const timeout = setTimeout(() => {
  console.error('Smoke test timed out');
  app.exit(1);
}, 15_000);
require('../desktop/main.cjs');
app
  .whenReady()
  .then(smoke)
  .then(() => {
    clearTimeout(timeout);
    verified = true;
    console.log('Desktop smoke passed. Both windows shared state, confirmed a test drop and undid it.');
    app.quit();
  })
  .catch((error) => {
    console.error(error, errors);
    app.exit(1);
  });
