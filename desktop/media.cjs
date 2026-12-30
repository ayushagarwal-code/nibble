'use strict';

const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

// The helper reports a single status per second. Let brief gaps between
// videos pass without flashing the pet. Fail visible if the helper stops.
function createMediaMonitor({ executable, onChange, launch = spawn }) {
  let child;
  let enabled = false;
  let hidden = false;
  let restoreTimer, watchdog, retry;

  function change(next) {
    if (hidden === next) return;
    hidden = next;
    onChange(next);
  }

  function reset() {
    clearTimeout(watchdog);
    clearTimeout(restoreTimer);
    clearTimeout(retry);
    restoreTimer = null;
    const previous = child;
    child = null;
    if (previous && previous.exitCode == null && !previous.killed) previous.kill();
    change(false);
  }

  function lost() {
    reset();
    if (enabled) retry = setTimeout(start, 30_000);
  }

  function start() {
    let probe;
    try {
      probe = launch(executable, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {
      lost();
      return;
    }
    child = probe;
    const failed = () => {
      if (child === probe) lost();
    };
    probe.once('error', failed);
    probe.once('exit', failed);
    probe.stdin.once('error', failed);
    const lines = createInterface({ input: probe.stdout, crlfDelay: Infinity });
    lines.once('error', failed);
    lines.once('close', failed);
    watchdog = setTimeout(failed, 8000);
    lines.on('line', (state) => {
      if (child !== probe || !['idle', 'playing', 'fullscreen'].includes(state)) return;
      clearTimeout(watchdog);
      watchdog = setTimeout(failed, 8000);
      if (state !== 'idle') {
        clearTimeout(restoreTimer);
        restoreTimer = null;
        change(true);
      } else if (hidden && !restoreTimer) {
        restoreTimer = setTimeout(() => {
          restoreTimer = null;
          change(false);
        }, 1100);
      }
    });
  }

  function setEnabled(value) {
    const next = Boolean(executable && value);
    if (enabled === next) return;
    enabled = next;
    if (enabled) start();
    else reset();
  }

  return { setEnabled, stop: () => setEnabled(false) };
}

module.exports = { createMediaMonitor };
