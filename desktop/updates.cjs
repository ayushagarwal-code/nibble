'use strict';

// Only a packaged production build can initialize the GitHub provider. Require
// the publisher recorded inside the app and the one in app-update.yml to match.
function trustedFeed(config, publisher) {
  return (
    typeof publisher === 'string' &&
    publisher.startsWith('CN=') &&
    config?.provider === 'github' &&
    config.owner === 'ayushagarwal-code' &&
    config.repo === 'nibble' &&
    !config.host &&
    !config.protocol &&
    !config.private &&
    Array.isArray(config.publisherName) &&
    config.publisherName.length === 1 &&
    config.publisherName[0] === publisher
  );
}

function createUpdates({ updater, confirm, canInstall }) {
  let checking = false;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  // The returned promises are the source of errors for our UI.
  updater.on('error', () => console.warn('Update failed.'));
  return async function check() {
    if (checking || !canInstall()) return 'busy';
    checking = true;
    try {
      const result = await updater.checkForUpdates();
      if (!result) return 'error';
      if (!result.isUpdateAvailable) return 'current';
      if (!canInstall()) return 'busy';
      if (!(await confirm('Download Nibble ' + result.updateInfo.version + '?', 'Download')))
        return 'cancelled';
      // electron-updater checks SHA-512 and the Windows publisher signature.
      const files = await updater.downloadUpdate();
      if (!files?.length) return 'error';
      if (!canInstall()) return 'busy';
      if (!(await confirm('Restart Nibble to install the update?', 'Restart'))) return 'cancelled';
      if (!canInstall()) return 'busy';
      updater.quitAndInstall(false, true);
      return 'restarting';
    } catch {
      return 'error';
    } finally {
      checking = false;
    }
  };
}
module.exports = { trustedFeed, createUpdates };
