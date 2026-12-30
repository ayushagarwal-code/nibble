'use strict';

const { lstat, realpath, readlink } = require('node:fs/promises');
const path = require('node:path');

// macOS ships these conventional root-level aliases. Permit only the exact
// system link target, then inspect the actual /private directory chain too.
async function systemPath(file) {
  if (process.platform !== 'darwin') return file;
  const match = /^\/(tmp|var|etc)(?=\/)/.exec(file);
  if (!match) return file;
  const prefix = match[0];
  const stat = await lstat(prefix);
  if (!stat.isSymbolicLink()) return file;
  const target = '/private' + prefix;
  if (path.resolve('/', await readlink(prefix)) !== target) throw new Error('Unsupported link');
  if ((await realpath(prefix)) !== target) throw new Error('Unsupported link');
  return target + file.slice(prefix.length);
}

function samePath(a, b) {
  // Windows canonical names may differ only in letter case.
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

async function inspectLocalFile(file, ordinaryPath) {
  if (!ordinaryPath(file)) throw new Error('Unsupported file');
  const expected = await systemPath(file);
  const root = path.parse(expected).root;
  const segments = expected.slice(root.length).split(path.sep);
  let current = root;
  for (const segment of segments.slice(0, -1)) {
    current = path.join(current, segment);
    const stat = await lstat(current);
    // lstat detects regular symbolic links and Windows directory junctions.
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Unsupported folder');
  }

  const stat = await lstat(expected, { bigint: true });
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Unsupported file');
  // Also reject resolvable aliases that lstat does not identify as links.
  // This is still a path-based check; it cannot make the OS move atomic.
  const actual = await realpath(file);
  if (!ordinaryPath(actual) || !samePath(expected, actual)) throw new Error('Unsupported alias');
  return stat;
}

module.exports = { inspectLocalFile };
