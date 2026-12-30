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

contextBridge.exposeInMainWorld('nibble', {
  loadProfile: () => ipcRenderer.sendSync('profile:load'),
  saveProfile: (data) => ipcRenderer.invoke('profile:save', data),
  getStartup: () => ipcRenderer.invoke('startup:read'),
  setStartup: (enabled) => ipcRenderer.invoke('startup:set', enabled),
  checkRelease: () => ipcRenderer.invoke('releases:check'),
  downloadRelease: (version) => ipcRenderer.invoke('releases:download', version),
  showRelease: () => ipcRenderer.send('releases:show'),
  onRelease(callback) {
    ipcRenderer.on('releases:notice', (_event, version) => callback(version));
  },
  onShowRelease(callback) {
    ipcRenderer.on('releases:show', () => callback());
  },
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  onMeal(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('meal:state', listener);
    return () => {
      ipcRenderer.removeListener('meal:state', listener);
    };
  },
  undo: () => ipcRenderer.send('meal:undo'),
  showHome: () => ipcRenderer.send('home:show'),
  hideHome: () => ipcRenderer.send('home:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  position: (corner) => ipcRenderer.send('pet:position', corner),
  pin: (pinned) => ipcRenderer.send('pet:pin', pinned),
});
