'use strict';

// Called only on the disposable Windows installer runner. Exercise Electron's
// actual Windows settings API against the installed copy, including readback.
const assert = require('node:assert/strict');
const { app } = require('electron');
const { createStartup } = require('../desktop/startup.cjs');

app.whenReady().then(() => {
  try {
    assert.equal(process.env.GITHUB_ACTIONS, 'true');
    assert.equal(process.platform, 'win32');
    const installed = process.argv[2];
    assert.match(installed, /\\Nibble\.exe$/i);
    const startup = createStartup({
      isPackaged: true,
      getLoginItemSettings: (options) => app.getLoginItemSettings(options),
      setLoginItemSettings: (options) => app.setLoginItemSettings(options),
    }, process.platform, installed);
    const items = app.getLoginItemSettings({ path: installed, args: ['--startup'] }).launchItems;
    console.log('Nibble sign-in entry', items.filter((item) => item.name === 'Nibble'));
    assert.equal(startup.read(), true, 'Installed sign-in entry should be enabled');
    assert.equal(startup.set(false), false, 'Failed to disable startup');
    assert.equal(startup.read(), false);
    assert.equal(startup.set(true), true, 'Failed to enable startup');
    assert.equal(startup.read(), true);
    console.log('Windows login setting toggled successfully.');
    app.exit(0);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
