'use strict';
// Local development only. Test credentials must be generated outside this project.
const { execFileSync } = require('node:child_process');
const { renameSync } = require('node:fs');
const path = require('node:path');

module.exports = async function sign(options) {
  const dir = process.env.NIBBLE_TEST_KEYS;
  if (process.env.NIBBLE_SIGNING !== 'test' || !dir || !path.isAbsolute(dir)) {
    throw new Error('A disposable external NIBBLE_TEST_KEYS directory is required.');
  }
  const cert = path.join(dir, 'test.crt');
  const tool = process.env.OSSLSIGNCODE || 'osslsigncode';
  const signed = options.path + '.signed';
  execFileSync(tool, [
    'sign',
    '-certs',
    cert,
    '-key',
    path.join(dir, 'test.key'),
    '-h',
    'sha256',
    '-n',
    'Nibble Local Test',
    '-in',
    options.path,
    '-out',
    signed,
  ]);
  execFileSync(tool, ['verify', '-CAfile', cert, '-in', signed]);
  renameSync(signed, options.path);
  console.log('Verified test signature on ' + path.basename(options.path));
};
