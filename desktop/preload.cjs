'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

// Only a real OS drop on a marked target can propose a meal. The page
// cannot request a move by giving us a path, a File or a synthetic event.
window.addEventListener(
  'dragover',
  (event) => {
    event.preventDefault();
    // The file manager must leave the originals in place until the Undo countdown ends.
    if (event.dataTransfer?.types.includes('Files')) {
      event.dataTransfer.dropEffect = event.target.closest?.('[data-meal]') ? 'copy' : 'none';
    }
  },
  true,
);
window.addEventListener(
  'drop',
  (event) => {
    event.preventDefault();
    if (!event.isTrusted || !event.target.closest?.('[data-meal]')) return;
    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    // Reject the whole batch above the limit in meals.cjs without resolving
    // thousands of paths or silently accepting a partial selection.
    const paths = files.length > 20 ? [] : Array.from(files, (file) => webUtils.getPathForFile(file));
    ipcRenderer.send('meal:offer', paths);
  },
  true,
);

// The main process generates a fresh capability for each awaiting meal. Keep
// it inside the isolated preload, never in the page or persisted profile.
let confirmationId;
ipcRenderer.on('meal:state', (_event, state) => {
  confirmationId = state.type === 'confirm' ? state.confirmationId : undefined;
});
window.addEventListener('click', (event) => {
  if (event.isTrusted && confirmationId && event.target.closest?.('#confirmMeal:not([hidden])')) {
    ipcRenderer.send('meal:confirm', confirmationId);
  }
}, true);
window.addEventListener('change', (event) => {
  if (event.isTrusted && event.target.id === 'confirmFileMoves') {
    ipcRenderer.send('profile:meal-confirmation', event.target.checked);
  }
}, true);

contextBridge.exposeInMainWorld('nibble', {
  loadProfile: () => ipcRenderer.sendSync('profile:load'),
  saveProfile: (data) => ipcRenderer.invoke('profile:save', data),
  getStartup: () => ipcRenderer.invoke('startup:read'),
  setStartup: (enabled) => ipcRenderer.invoke('startup:set', enabled),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  onMeal(callback) {
    const listener = (_event, { confirmationId: _private, ...state }) => callback(state);
    ipcRenderer.on('meal:state', listener);
    return () => {
      ipcRenderer.removeListener('meal:state', listener);
    };
  },
  onConfirmationSetting(callback) {
    ipcRenderer.on('profile:meal-confirmation-result', (_event, state) => callback(state));
  },
  undo: () => ipcRenderer.send('meal:undo'),
  showHome: () => ipcRenderer.send('home:show'),
  hideHome: () => ipcRenderer.send('home:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  position: (corner) => ipcRenderer.send('pet:position', corner),
  pin: (pinned) => ipcRenderer.send('pet:pin', pinned),
});
