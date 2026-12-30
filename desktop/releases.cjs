'use strict';

// Public Windows releases are GitHub-attested. Windows publisher signing is
// separate, so these checks never download, launch or install an executable.
const repo = 'ayushagarwal-code/nibble';
const endpoint = 'https://api.github.com/repos/' + repo + '/releases/latest';
const installer = 'Nibble-windows.exe';
const day = 24 * 60 * 60 * 1000;
const numeric = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/;

function installerUrl(version) {
  return 'https://github.com/' + repo + '/releases/download/v' + version + '/' + installer;
}

function newerRelease(release, current) {
  if (!numeric.test(current) || release?.draft !== false || release.prerelease !== false ||
      typeof release.tag_name !== 'string' || !release.tag_name.startsWith('v')) {
    throw new Error('Unexpected release');
  }
  const candidate = release.tag_name.slice(1);
  if (!numeric.test(candidate)) throw new Error('Invalid release tag');
  const local = current.split('.').map(Number);
  const remote = candidate.split('.').map(Number);
  const diff = remote.findIndex((part, i) => part !== local[i]);
  if (diff < 0 || remote[diff] < local[diff]) return null;

  if (!Array.isArray(release.assets) || !release.assets.some((asset) =>
    asset?.name === installer && asset.state === 'uploaded' && asset.size > 0 &&
    asset.browser_download_url === installerUrl(candidate))) {
    throw new Error('Missing Windows installer');
  }
  return candidate;
}

function createReleaseMonitor({ version, notify, openExternal, request = fetch, enabledForBuild }) {
  if (!enabledForBuild) return null;
  let enabled = false;
  let stopped = false;
  let remindAfter = 0;
  let timer;
  let pending;
  let latest = null;
  let visible = null;
  let nextCheck = 0;

  function schedule() {
    clearTimeout(timer);
    const now = Date.now();
    const active = enabled && !stopped;
    const show = active && now >= remindAfter ? latest : null;
    if (!stopped && show !== visible) {
      visible = show;
      notify(show);
    }
    if (!active || pending) return;
    // Re-check on startup and once each day. A snooze also survives restarts.
    const due = latest && remindAfter > now ? Math.min(nextCheck, remindAfter) : nextCheck;
    timer = setTimeout(() => {
      if (Date.now() >= nextCheck) void check();
      else schedule();
    }, Math.max(0, due - now));
  }

  function configure(data) {
    const next = data.updateNotices === true;
    const after = data.remindAfter;
    if (next === enabled && after === remindAfter) return;
    if (next !== enabled) nextCheck = 0;
    enabled = next;
    remindAfter = after;
    schedule();
  }

  async function query() {
    try {
      const response = await request(endpoint, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Nibble-Desktop' },
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error('GitHub unavailable');
      latest = newerRelease(await response.json(), version);
      nextCheck = Date.now() + day;
      return latest ? { status: 'available', version: latest } : { status: 'current' };
    } catch {
      // Stay quiet on startup while offline. Allow a manual retry at any time.
      nextCheck = Date.now() + 60 * 60 * 1000;
      return { status: 'error' };
    }
  }

  function check() {
    if (stopped) return Promise.resolve({ status: 'disabled' });
    if (!pending) {
      clearTimeout(timer);
      pending = query().finally(() => {
        pending = null;
        schedule();
      });
    }
    return pending;
  }

  async function open(candidate) {
    // Rebuild the URL exclusively from a version confirmed in this process.
    if (stopped || !latest || latest !== candidate) return false;
    try {
      await openExternal(installerUrl(latest));
      return true;
    } catch {
      return false;
    }
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
  }

  return { configure, check, open, stop, info: () => ({ version, available: visible }) };
}

module.exports = { createReleaseMonitor, newerRelease };
