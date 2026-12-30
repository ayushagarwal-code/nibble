'use strict';

// The Node parent cleans up only its own disposable profile, after Chromium
// finishes writing the last of its caches and releases the profile lock.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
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
const captureDir = process.env.NIBBLE_QA_CAPTURE_DIR;
const frames = [];
async function capture(win, name, label, holdMs = 2400) {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  // DOM state can change before the compositor has painted the new frame.
  // Wait for the short dialog transition on key captures only; live timer
  // frames retain the original sampling interval.
  if (holdMs >= 1000) await pause(550);
  const screenshot = await win.capturePage();
  assert.ok(!screenshot.isEmpty(), 'Real UI screenshot must not be empty');
  const file = String(frames.length + 1).padStart(2, '0') + '-' + name + '.png';
  writeFileSync(join(captureDir, file), screenshot.toPNG());
  frames.push({ file, label, holdMs, width: screenshot.getSize().width, height: screenshot.getSize().height });
  writeFileSync(join(captureDir, 'manifest.json'), JSON.stringify(frames, null, 2));
}
async function clickTrusted(win, selector) {
  const point = await run(win, `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    el.scrollIntoView({block: 'center'});
    const r = el.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  const client = win.webContents.debugger;
  client.attach('1.3');
  try {
    for (const type of ['mousePressed', 'mouseReleased'])
      await client.sendCommand('Input.dispatchMouseEvent', { type, ...point, button:'left', clickCount:1 });
  } finally { client.detach(); }
}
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

async function dropOnBuddy(home, dropPath = file) {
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
  const data = { items: [], files: [dropPath], dragOperationsMask: 1 };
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
  assert.equal(await run(pet, 'document.querySelector("#undo").checkVisibility()'), true);
  await run(pet, 'document.querySelector("#undo").click()');
  for (const win of [home, pet]) {
    await until(() => run(win, 'window.__smoke.includes("undone")'), 'undo');
  }
  assert.deepEqual(moves, []);
  assert.equal(readFileSync(file, 'utf8'), 'untouched');

  // Optional safety preference: only the trusted Settings input changes it.
  await run(home, 'document.querySelector("#settings").click()');
  await clickTrusted(home, '#confirmFileMoves');
  await until(() => run(home, 'nibble.loadProfile().data.confirmFileMoves'), 'confirmation saved');
  await until(() => run(home, '!document.querySelector("#confirmFileMoves").disabled'), 'toggle acknowledged');
  assert.equal(await run(home, 'document.querySelector("#modal").open && document.querySelector("#confirmFileMoves").checked'), true);
  await capture(home, 'settings', 'Optional Ask before moving files setting in Settings');
  await run(home, 'document.querySelector("#close").click()');
  assert.equal(await run(home, 'nibble.saveProfile({...nibble.loadProfile().data,confirmFileMoves:false})'), false);

  // Real synthetic drop, floating controls, explicit cancel (no timer/move).
  await run(home, 'nibble.hideHome()');
  await until(() => !home.isVisible() && pet.isVisible(), 'floating pet ready');
  await dropOnBuddy(pet);
  await until(() => run(pet, 'window.__smoke.at(-1) === "confirm"'), 'floating confirmation');
  assert.ok(await run(pet, 'document.querySelector("#confirmMeal").checkVisibility()'));
  assert.ok(await run(pet, 'document.querySelector("#undo").textContent === "Cancel"'));
  await capture(pet, 'floating-confirm', 'The floating pet asks before moving a file');
  await run(pet, 'document.querySelector("#confirmMeal").click()'); // untrusted JS must not approve
  await pause(100);
  assert.equal(await run(home, 'window.__smoke.at(-1)'), 'confirm');
  assert.deepEqual(moves, []);
  await clickTrusted(pet, '#undo');
  await until(() => run(home, 'window.__smoke.at(-1) === "undone"'), 'cancelled confirmation');
  await run(pet, 'nibble.showHome()');
  await until(() => home.isVisible(), 'meadow reopened after cancel');
  await until(() => run(home, '!document.querySelector("#modal").open && document.querySelector("#message span").textContent === "Nothing moved."'), 'visible cancellation state');
  await capture(home, 'cancelled', 'Cancel keeps the entire batch untouched');
  assert.equal(readFileSync(file, 'utf8'), 'untouched');

  await dropOnBuddy(home);
  await until(() => run(home, 'window.__smoke.at(-1) === "confirm"'), 'home confirmation');
  await capture(home, 'confirmation', 'A validated disposable file awaits approval, with Cancel and Feed');
  await clickTrusted(home, '#confirmMeal');
  const started = Date.now();
  await until(() => run(home, 'window.__smoke.at(-1) === "pending"'), 'approved countdown');
  await capture(home, 'countdown', 'Feed starts the usual 10-second undo window', 1600);
  // Capture genuine successive renderer frames while the timer advances,
  // not a reconstructed UI. Keep this optional and bounded.
  if (captureDir) {
    for (let frame = 0; frame < 20; frame++) {
      await capture(home, 'countdown-live', 'The actual Undo countdown (excerpt)', 200);
      await pause(200);
    }
  }
  assert.equal(await run(home, 'document.querySelector("#undo").checkVisibility()'), true);
  await until(() => run(home, 'window.__smoke.includes("done")'), 'automatic move', 500);
  assert.ok(Date.now() - started >= 9_850);
  await capture(home, 'completed', 'Simulated Trash move completed; the disposable original remains untouched in this QA run');
  assert.deepEqual(moves, [file]);
  for (const win of [home, pet]) {
    await until(() => run(win, 'window.__smoke.includes("done")'), 'completion');
    assert.deepEqual(await run(win, 'window.__smoke'), [
      'pending', 'undone', 'confirm', 'undone', 'confirm', 'pending', 'working', 'done',
    ]);
  }
  assert.equal(readFileSync(file, 'utf8'), 'untouched');
  // The folder link is itself in this disposable profile; no real Trash is called.
  const target = join(profile, 'ordinary-folder');
  const linked = join(profile, 'linked-folder');
  mkdirSync(target);
  const linkFile = join(target, 'sample.txt');
  writeFileSync(linkFile, 'linked disposable file', { flag: 'wx' });
  symlinkSync(target, linked, 'dir');
  await dropOnBuddy(home, join(linked, 'sample.txt'));
  await until(() => run(home, 'window.__smoke.at(-1) === "error"'), 'linked-folder drop rejected');
  await capture(home, 'link-rejected', 'Linked-folder file refused; nothing moved');
  assert.equal(readFileSync(linkFile, 'utf8'), 'linked disposable file');
  assert.deepEqual(moves, [file]);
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
require('../desktop/main.cjs');
app
  .whenReady()
  .then(smoke)
  .then(() => {
    clearTimeout(timeout);
    verified = true;
    console.log('Desktop smoke passed. Dark mode, Undo and automatic move passed without a dialog.');
    app.quit();
  })
  .catch((error) => {
    console.error(error, errors);
    app.exit(1);
  });
