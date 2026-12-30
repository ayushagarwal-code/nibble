'use strict';

const fs = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual: equal } = require('node:util');
const model = require('../ui/model.js');

const VERSION = 4;
const legacyCoats = ['Ginger', 'Snow', 'Cocoa', 'Storm', 'Honey', 'Lilac'];
const legacyWears = ['None', 'Bell', 'Bow', 'Scarf', 'Sprout', 'Crown'];
const coats = [...legacyCoats, 'Mint', 'Rose'];

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

// Species and story are application content. Rebuild them from the model so
// updating a description cannot make a previously saved profile invalid.
function persistent({ herd, ...settings }) {
  return { ...settings, herd: herd.map(({ species, story, ...pet }) => pet) };
}

// v1–v3 stored exactly three pets, with names limited by Unicode code points.
// Validate those records before adding companions or cleaning legacy controls.
function validLegacyRecord(record, data) {
  if (data.active >= 3) return false;
  data.herd = data.herd.slice(0, 3);
  for (const [index, pet] of data.herd.entries()) {
    const name = record.data?.herd?.[index]?.name;
    if (typeof name !== 'string' || !name || name !== name.trim()) return false;
    if (Array.from(name).length > 16 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name))
      return false;
    if (!legacyCoats.includes(pet.coat) || !legacyWears.includes(pet.wear)) return false;
    pet.name = name;
  }
  delete data.updateNotices;
  delete data.remindAfter;
  if (record.version < 3) delete data.autoHideVideo;
  if (record.version < 2) delete data.dark;
  return equal(record, { version: record.version, data });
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
  if (!Number.isInteger(version) || version < 1) return null;
  const state = model.read(record.data, coats);
  const data = persistent(state);
  const valid = version < 4 ? validLegacyRecord(record, data) : equal(record, { version, data });
  return valid ? { version, state } : null;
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
    return current?.state || previous?.state || null;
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
