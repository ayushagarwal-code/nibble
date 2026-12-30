'use strict';

const fs = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual: equal } = require('node:util');
const model = require('../ui/model.js');

const VERSION = 3;
const coats = ['Ginger', 'Snow', 'Cocoa', 'Storm', 'Honey', 'Lilac'];

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

// Species and story are application content. Rebuild them from the model so
// updating a description cannot make a previously saved profile invalid.
function persistent({ herd, ...settings }) {
  return { ...settings, herd: herd.map(({ species, story, ...pet }) => pet) };
}

// Missing (undefined) is different from present but damaged (null). Never
// turn a permissions error or an unknown newer format into a fresh profile.
function read(file) {
  const info = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!info) return undefined;
  if (!info.isFile() || info.size > 64 * 1024) fail('EPROFILE_UNSAFE');
  const text = fs.readFileSync(file, 'utf8');
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    return null;
  }
  const version = record?.version;
  if (version > VERSION) fail('EPROFILE_NEWER');
  if (![1, 2, VERSION].includes(version)) return null;
  const state = model.read(record.data, coats);
  // Dark was absent in v1; confirmation was absent in v1 and v2. Validate the exact old shape
  // before using the model's light default, so damaged data is never repaired
  // by silently replacing progress or settings with defaults.
  const data = persistent(state);
  if (version === 1) delete data.dark;
  if (version < 3) delete data.confirmFileMoves;
  return equal(record, { version, data }) ? { version, state } : null;
}

// The temporary file and destination must be on the same volume. On error
// discard only the temporary file created by this invocation.
function write(file, state) {
  const text = JSON.stringify({ version: VERSION, data: persistent(state) });
  const temp = file + '.' + randomUUID() + '.tmp';
  const fd = fs.openSync(temp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, text);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

function createProfile(dir) {
  const primary = join(dir, 'profile.json');
  const backup = join(dir, 'profile.previous.json');

  function snapshots() {
    const current = read(primary);
    const previous = read(backup);
    if (!current && !previous && (current === null || previous === null)) fail('EPROFILE_CORRUPT');
    return { current, previous };
  }

  function load() {
    const { current, previous } = snapshots();
    if (current) return current.state;
    // A previous snapshot may predate a deliberate opt-in. Recover the
    // progress but require confirmation until the user explicitly opts out.
    return previous ? { ...previous.state, confirmFileMoves: true } : null;
  }

  function save(data) {
    if (!equal(data, model.read(data, coats))) fail('EPROFILE_INVALID');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const { current, previous } = snapshots();
    const changed = !equal(current?.state, data);
    // Upgrade each old snapshot on save. A format change by itself must not
    // rotate away the last distinct backup.
    if (!previous || (current && changed)) write(backup, current?.state || data);
    else if (previous.version !== VERSION) write(backup, previous.state);
    if (changed || current?.version !== VERSION) write(primary, data);
    return true;
  }

  return { load, save };
}

module.exports = { createProfile };
