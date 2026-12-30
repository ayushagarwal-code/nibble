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
      { stdio: 'inherit', timeout: 40_000, killSignal: 'SIGKILL', env },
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
const moves = [];
let verified = false;
app.setPath('userData', profile);
app.setPath('sessionData', profile);
app.on('before-quit', () => {
  if (!verified) {
    console.error('Nibble quit before completing the smoke test', errors);
    app.exit(1);
  }
});
dialog.showMessageBox = async () => {
  errors.push('Unexpected dialog on file drop');
  return { response: 0 };
};
shell.trashItem = async (name) => {
  moves.push(name);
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

async function until(check, description, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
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
  await until(() => find('pet')?.isVisible() && find('home'), 'floating pet at login');
  const home = find('home');
  const pet = find('pet');
  assert.equal(home.isVisible(), false);
  await until(() => run(pet, 'document.querySelector("#releaseNotice")?.checkVisibility()'), 'floating update');
  assert.deepEqual(downloads, []);
  await run(pet, 'document.querySelector("#releaseNotice").click()');
  await until(() => run(home, 'document.querySelector("#later")?.checkVisibility()'), 'update details');
  assert.equal(home.isVisible(), true);
  assert.equal(await run(pet, 'nibble.downloadRelease("1.2.3")'), false);
  await run(home, 'document.querySelector("#later").click()');
  await until(() => run(pet, 'document.querySelector("#releaseNotice").hidden'), 'update snooze');
  assert.ok(await run(home, 'nibble.loadProfile().data.remindAfter > Date.now()'));
  await run(home, 'document.querySelector("#settings").click()');
  await run(home, 'document.querySelector("#updateNotices").click()');
  await until(() => run(home, 'nibble.loadProfile().data.updateNotices === false'), 'update opt-out');
  await run(home, 'document.querySelector("#checkRelease").click()');
  await until(() => run(home, 'document.querySelector("#getRelease")?.checkVisibility()'), 'manual check');
  assert.deepEqual(downloads, []);
  await run(home, 'document.querySelector("#getRelease").click()');
  await until(() => downloads.length === 1, 'explicit download');
  assert.deepEqual(downloads, [releaseUrl]);
  await run(home, 'document.querySelector("#close").click(); document.querySelector("#settings").click()');
  await run(home, 'document.querySelector("#updateNotices").click()');
  await until(() => run(pet, '!document.querySelector("#releaseNotice").hidden'), 'update re-enabled');
  await run(home, 'document.querySelector("#close").click(); nibble.hideHome()');
  await until(() => !home.isVisible() && pet.isVisible(), 'back to floating after updates');
  playback(true);
  assert.equal(pet.isVisible(), false);
  playback(false);
  assert.equal(pet.isVisible(), true);
  assert.equal(home.isVisible(), false);
  await run(pet, 'document.querySelector("#buddy").click()');
  await until(() => home.isVisible(), 'home after sign-in');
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
  assert.equal(await run(home, 'document.querySelector("#startupRow").hidden'), true);
  assert.equal(await run(pet, 'nibble.setStartup(true)'), null);
  await run(home, 'document.querySelector("#dark").click()');
  await until(() => run(pet, 'document.body.classList.contains("dark")'), 'dark floating pet');
  assert.equal(await run(home, 'nibble.loadProfile().data.dark'), true);
  await dropOnBuddy(pet);
  await until(() => run(home, '!document.querySelector("#modal").open'), 'settings dismissal');
  await until(() => run(pet, 'window.__smoke.includes("pending")'), 'immediate countdown');
  assert.deepEqual(moves, []);
  assert.deepEqual(errors, []);
  assert.equal(await run(pet, 'Boolean(document.querySelector("[data-meal]"))'), false);
  assert.equal(await run(home, 'document.querySelector("#settings").disabled'), true);
  await run(home, 'nibble.hideHome()');
  await until(() => !home.isVisible() && pet.isVisible(), 'floating Undo');
  playback(true);
  assert.equal(pet.isVisible(), true);
  assert.equal(await run(pet, 'document.querySelector("#undo").checkVisibility()'), true);
  assert.equal(await run(pet, 'document.querySelector("#releaseNotice").checkVisibility()'), false);
  assert.equal(await run(home, 'nibble.downloadRelease("1.2.3")'), false);
  assert.deepEqual(downloads, [releaseUrl]);
  await run(pet, 'document.querySelector("#undo").click()');
  for (const win of [home, pet]) {
    await until(() => run(win, 'window.__smoke.includes("undone")'), 'undo');
  }
  assert.deepEqual(moves, []);
  assert.equal(readFileSync(file, 'utf8'), 'untouched');

  assert.equal(pet.isVisible(), false);
  playback(false);
  assert.equal(pet.isVisible(), true);
  await run(pet, 'nibble.showHome()');
  await until(() => home.isVisible(), 'home after playback');
  // After Undo, drop again in the meadow. Let the whole countdown elapse
  // with no further interaction and observe the single simulated OS move.
  const started = Date.now();
  await dropOnBuddy(home);
  await until(() => run(home, 'window.__smoke.at(-1) === "pending"'), 'second countdown');
  assert.equal(await run(home, 'document.querySelector("#undo").checkVisibility()'), true);
  await until(() => run(home, 'window.__smoke.includes("done")'), 'automatic move', 500);
  assert.ok(Date.now() - started >= 9_990);
  assert.deepEqual(moves, [file]);
  for (const win of [home, pet]) {
    await until(() => run(win, 'window.__smoke.includes("done")'), 'completion');
    assert.deepEqual(await run(win, 'window.__smoke'), [
      'pending', 'undone', 'pending', 'working', 'done',
    ]);
  }
  assert.equal(readFileSync(file, 'utf8'), 'untouched');
  assert.deepEqual(errors, []);
}

const timeout = setTimeout(() => {
  console.error('Smoke test timed out');
  app.exit(1);
}, 30_000);
// Simulate a Windows login launch without changing any desktop login items.
const startup = require('../desktop/startup.cjs');
const createStartup = startup.createStartup;
startup.createStartup = (app) => ({ ...createStartup(app), isLogin: () => true });
let playback;
require('../desktop/media.cjs').createMediaMonitor = ({ onChange }) => {
  playback = onChange;
  return { setEnabled() {}, stop() {} };
};
// Exercise the real release monitor and Electron IPC, offline and without
// handing a URL to the system browser.
const downloads = [];
const releaseUrl = 'https://github.com/ayushagarwal-code/nibble/releases/download/v1.2.3/Nibble-windows.exe';
const releases = require('../desktop/releases.cjs');
const createMonitor = releases.createReleaseMonitor;
releases.createReleaseMonitor = (options) => createMonitor({
  ...options,
  version: '0.1.3',
  enabledForBuild: true,
  request: async () => Response.json({
    draft: false, prerelease: false, tag_name: 'v1.2.3',
    assets: [{ name: 'Nibble-windows.exe', state: 'uploaded', size: 10, browser_download_url: releaseUrl }],
  }),
  openExternal: async (url) => downloads.push(url),
});
require('../desktop/main.cjs');
app
  .whenReady()
  .then(smoke)
  .then(() => {
    clearTimeout(timeout);
    verified = true;
    console.log('Desktop smoke passed. Update reminders, dark mode, Undo and automatic move passed.');
    app.quit();
  })
  .catch((error) => {
    console.error(error, errors);
    app.exit(1);
  });
