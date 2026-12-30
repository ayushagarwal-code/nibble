'use strict';

const { inspectLocalFile } = require('./path-safety.cjs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX_FILES = 20;

// Reject ambiguous names, URLs, UNC shares, Windows
// device paths and alternate data streams. Mapped volumes can still look local.
function ordinaryPath(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || file !== path.normalize(file)) return false;
  if (/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u.test(file)) return false;
  return process.platform !== 'win32' || /^[a-z]:\\[^:]+$/i.test(file);
}

async function inspect(file) {
  return inspectLocalFile(file, ordinaryPath);
}

function unchanged(before, after) {
  return (
    before.dev === after.dev &&
    before.ino === after.ino &&
    before.size === after.size &&
    before.birthtimeNs === after.birthtimeNs &&
    before.ctimeNs === after.ctimeNs &&
    before.mtimeNs === after.mtimeNs
  );
}

function createMeals({ trashItem, notify, requireConfirmation = () => false, delayMs = 10_000 }) {
  // Each object is also a token. A cancelled offer cannot resume after an
  // asynchronous file check, even if a new offer has begun.
  let active = null;

  async function commit(job) {
    if (active !== job) return;
    job.working = true;
    notify({ type: 'working', count: job.files.length });
    let count = 0;
    for (const { file, stat } of job.files) {
      try {
        // Recheck each item immediately before the OS call. These two
        // operations cannot be atomic with a path-based trash API.
        if (!unchanged(stat, await inspect(file))) continue;
        await trashItem(file);
        count++;
      } catch {
        // A failed trash operation is final. Never fall back to unlink.
      }
    }
    active = null;
    notify({ type: 'done', count, failed: job.files.length - count });
  }

  async function offer(paths) {
    if (active) return;
    if (
      !Array.isArray(paths) ||
      !paths.length ||
      paths.length > MAX_FILES ||
      !paths.every(ordinaryPath)
    ) {
      notify({ type: 'error', message: 'Drop 1–20 regular local files at a time.' });
      return;
    }

    const job = {};
    active = job;
    try {
      job.files = await Promise.all(
        [...new Set(paths)].map(async (file) => ({
          file,
          stat: await inspect(file),
        })),
      );
      if (active !== job) return;
      try {
        const policy = requireConfirmation();
        if (typeof policy !== 'boolean') throw new Error('Unreadable file safety setting');
        if (policy) {
          job.awaiting = true;
          job.confirmationId = randomUUID();
          notify({ type: 'confirm', count: job.files.length, confirmationId: job.confirmationId });
        } else begin(job);
      } catch {
        cancel();
        notify({ type: 'error', message: 'File safety setting unavailable. Nothing moved.' });
      }
    } catch {
      if (active !== job) return;
      cancel();
      notify({
        type: 'error',
        message: 'Drop regular files only. Check for folders, links or missing files.',
      });
    }
  }

  function begin(job) {
    if (active !== job || job.timer || job.working) return;
    job.awaiting = false;
    delete job.confirmationId;
    const deadline = Date.now() + delayMs;
    job.timer = setTimeout(() => commit(job), delayMs);
    notify({ type: 'pending', count: job.files.length, deadline });
  }

  function confirm(id) {
    if (active?.awaiting && typeof id === 'string' && id === active.confirmationId) begin(active);
  }

  function cancel() {
    if (!active || active.working) return;
    clearTimeout(active.timer);
    active = null;
  }

  function undo() {
    if ((!active?.timer && !active?.awaiting) || active.working) return;
    const count = active.files.length;
    cancel();
    notify({ type: 'undone', count });
  }

  return { offer, confirm, undo, cancel, busy: () => active !== null };
}

module.exports = { createMeals };
