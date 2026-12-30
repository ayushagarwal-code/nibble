'use strict';

const { join } = require('node:path');
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  protocol,
  screen,
  session,
  shell,
} = require('electron');
const { createMeals } = require('./meals.cjs');
const { createStartup } = require('./startup.cjs');
const { createProfile } = require('./profile.cjs');
const { createUpdates, trustedFeed } = require('./updates.cjs');
const { nibblePublisher } = require('../package.json');
const { serveUI } = require('./ui.cjs');

const startup = createStartup(app);
const HOME = 'nibble://app/index.html?mode=home';
const PET = 'nibble://app/index.html?mode=pet';

let home, pet;
let windowsReady = false;
let corner = 'bottom-right';
let quitting = false;
let waitingForMove = false;
let mealState = 'idle';
let profile;

const meals = createMeals({
  trashItem: (file) => shell.trashItem(file),
  requireConfirmation() {
    const state = profile?.load();
    if (!state) throw new Error('Missing profile');
    return state.confirmFileMoves;
  },
  notify(state) {
    mealState = state.type;
    for (const win of [home, pet]) {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        try {
          win.webContents.send('meal:state', state);
        } catch {
          console.warn('Could not notify a closing window.');
        }
      }
    }
    if (waitingForMove && state.type === 'done') app.quit();
  },
});

function showHome() {
  if (!home || home.isDestroyed()) return;
  if (home.isMinimized()) home.restore();
  home.show();
  home.focus();
}

// Keep the floating pet from covering the controls of a focused home
// window, especially on laptops. It reappears as soon as you switch away.
function syncPet() {
  if (quitting || !windowsReady || pet.isDestroyed() || home.isDestroyed()) return;
  const a = home.getBounds();
  const b = pet.getBounds();
  const overlap =
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  if (home.isVisible() && !home.isMinimized() && home.isFocused() && overlap) {
    pet.hide();
  } else if (!pet.isVisible()) {
    pet.showInactive();
  }
}

function positionPet() {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  const [w, h] = pet.getSize();
  pet.setPosition(
    x + (corner.endsWith('right') ? width - w - 12 : 12),
    y + (corner.startsWith('bottom') ? height - h - 12 : 12),
  );
  syncPet();
}

function connect(channel, handle) {
  ipcMain.on(channel, (event, arg) => {
    const frame = event.senderFrame;
    if (!frame || frame !== event.sender.mainFrame || quitting || waitingForMove) return;
    if (event.sender === home.webContents && frame.url === HOME) handle(home, arg);
    else if (event.sender === pet.webContents && frame.url === PET) handle(pet, arg);
  });
}

function connectProfile() {
  profile = createProfile(app.getPath('userData'));
  let saved = false;
  let check;
  function syncTheme(data) {
    const theme = data?.dark ? 'dark' : 'light';
    if (nativeTheme.themeSource !== theme) nativeTheme.themeSource = theme;
  }
  function trusted(event, win, url) {
    const frame = event.senderFrame;
    return Boolean(
      frame && event.sender === win.webContents && frame === event.sender.mainFrame && frame.url === url,
    );
  }
  const production = Boolean(process.platform === 'win32' && app.isPackaged && nibblePublisher);
  ipcMain.on('profile:load', (event) => {
    try {
      if (trusted(event, home, HOME) || trusted(event, pet, PET)) {
        const data = profile.load();
        if (event.sender === home.webContents) syncTheme(data);
        event.returnValue = { ok: true, data, production };
        return;
      }
    } catch {
      /* Preserve unreadable or newer profiles for recovery. */
    }
    event.returnValue = { ok: false };
  });
  ipcMain.handle('profile:save', (event, data) => {
    if (!trusted(event, home, HOME)) return false;
    try {
      // Only the dedicated, trusted settings event may change this policy.
      const current = profile.load();
      if (data?.confirmFileMoves !== (current?.confirmFileMoves ?? false)) return false;
      saved = profile.save(data);
      syncTheme(data);
    } catch {
      saved = false;
    }
    return saved;
  });
  ipcMain.on('profile:meal-confirmation', (event, enabled) => {
    if (!trusted(event, home, HOME) || typeof enabled !== 'boolean') return;
    let actual = null;
    try {
      const current = profile.load();
      if (current && !meals.busy() && !quitting) {
        saved = profile.save({ ...current, confirmFileMoves: enabled });
      }
      actual = profile.load()?.confirmFileMoves ?? null;
    } catch {
      saved = false;
    }
    home.webContents.send('profile:meal-confirmation-result', { actual, requested: enabled });
  });
  ipcMain.handle('startup:read', (event) => {
    return trusted(event, home, HOME) ? startup.read() : null;
  });
  ipcMain.handle('startup:set', (event, enabled) => {
    return trusted(event, home, HOME) ? startup.set(enabled) : null;
  });
  ipcMain.handle('updates:check', async (event) => {
    if (!production || !trusted(event, home, HOME)) return 'disabled';
    try {
      if (!check) {
        const { autoUpdater } = require('electron-updater');
        if (!trustedFeed(await autoUpdater.configOnDisk.value, nibblePublisher)) return 'disabled';
        check = createUpdates({
          updater: autoUpdater,
          canInstall: () => saved && !quitting && !meals.busy() && Boolean(profile.load()),
          confirm: async (message, action) => {
            const result = await dialog.showMessageBox(home, {
              type: 'question',
              message,
              buttons: ['Later', action],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
            });
            return result.response === 1;
          },
        });
      }
      return await check();
    } catch {
      return 'error';
    }
  });
}

function connectUI() {
  connectProfile();
  connect('meal:offer', (_win, paths) => void meals.offer(paths));
  connect('meal:undo', meals.undo);
  connect('meal:confirm', (_win, id) => meals.confirm(id));
  connect('home:show', showHome);
  connect('home:hide', () => home.hide());
  connect('app:quit', () => app.quit());
  connect('pet:position', (win, value) => {
    if (win === home && typeof value === 'string' && /^(top|bottom)-(left|right)$/.test(value)) {
      corner = value;
      positionPet();
    }
  });
  connect('pet:pin', (win, value) => {
    if (win === home && typeof value === 'boolean') pet.setAlwaysOnTop(value);
  });
}

function makeWindow(options) {
  const win = new BrowserWindow({
    show: false,
    useContentSize: true,
    title: 'Nibble',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
    ...options,
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-frame-navigate', (event) => event.preventDefault());
  win.webContents.on('render-process-gone', () => app.quit());
  return win;
}

async function launch() {
  if (process.platform === 'win32') app.setAppUserModelId('io.github.ayushagarwal-code.nibble');
  protocol.handle('nibble', serveUI);
  session.defaultSession.setPermissionRequestHandler((_wc, _name, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  Menu.setApplicationMenu(
    process.platform !== 'darwin'
      ? null
      : Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]),
  );

  const area = screen.getPrimaryDisplay().workArea;
  home = makeWindow({
    width: Math.min(1080, area.width),
    height: Math.min(780, area.height - 40),
    minWidth: 420,
    minHeight: 600,
    center: true,
  });
  pet = makeWindow({
    width: 204,
    height: 214,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    acceptFirstMouse: true,
  });
  connectUI();
  home.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      home.hide();
    }
  });
  for (const event of ['show', 'hide', 'focus', 'blur', 'move', 'resize', 'minimize', 'restore']) {
    home.on(event, syncPet);
  }
  pet.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      app.quit();
    }
  });
  pet.webContents.on('context-menu', () => {
    Menu.buildFromTemplate([
      { label: 'Show Nibble', click: showHome },
      {
        label: mealState === 'confirm' ? 'Cancel meal' : 'Undo meal',
        click: meals.undo,
        enabled: ['confirm', 'pending'].includes(mealState),
      },
      { type: 'separator' },
      { label: 'Quit Nibble', click: () => app.quit() },
    ]).popup({ window: pet });
  });
  screen.on('display-removed', positionPet);
  screen.on('display-metrics-changed', positionPet);
  await Promise.all([home.loadURL(HOME), pet.loadURL(PET)]);
  // loadURL can resolve before isLoadingMainFrame() clears. On a login
  // launch the hidden meadow sends no later show event to retry syncPet.
  windowsReady = true;
  if (!startup.isLogin(process.argv)) home.show();
  positionPet();
}

// Wayland leaves positioning and pinning to the compositor. Prefer XWayland
// when available, but always honor an explicit platform preference.
if (
  process.platform === 'linux' &&
  process.env.XDG_SESSION_TYPE === 'wayland' &&
  process.env.DISPLAY &&
  !app.commandLine.hasSwitch('ozone-platform')
) {
  app.commandLine.appendSwitch('ozone-platform', 'x11');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'nibble',
      privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
  ]);
  app.on('second-instance', (_event, args) => {
    if (!startup.isLogin(args)) showHome();
  });
  app.on('activate', showHome);
  app.on('before-quit', (event) => {
    if (mealState === 'working') {
      event.preventDefault();
      waitingForMove = true;
      return;
    }
    quitting = true;
    meals.cancel();
  });
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      console.error('Could not start Nibble:', error.message);
      app.quit();
    });
}
