'use strict';

const flag = '--startup';

// The installer creates a normal per-user login item. Windows remains the
// source of truth so disabling it from Startup Apps survives app restarts.
function createStartup(app, platform = process.platform, path = process.execPath) {
  const available = platform === 'win32' && app.isPackaged;
  const item = { path, args: [flag] };

  function read() {
    if (!available) return null;
    try {
      const { launchItems } = app.getLoginItemSettings(item);
      const entry = launchItems.find((row) => row.scope === 'user' && row.name === 'Nibble');
      if (!entry) return false;
      // Chromium's GetArgs() excludes switches like --startup on Windows.
      // Match the exact entry and executable even when no arguments remain.
      if (entry.path.toLowerCase() !== path.toLowerCase()) return null;
      if (entry.args.length && (entry.args.length !== 1 || entry.args[0] !== flag)) return null;
      return entry.enabled;
    } catch {
      return null;
    }
  }

  function set(enabled) {
    if (typeof enabled !== 'boolean' || read() === null) return null;
    try {
      app.setLoginItemSettings({ ...item, name: 'Nibble', openAtLogin: enabled, enabled });
      return read();
    } catch {
      return null;
    }
  }

  return { read, set, isLogin: (args) => available && args.includes(flag) };
}

module.exports = { createStartup };
