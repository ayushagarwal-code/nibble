'use strict';

const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const mode = process.env.NIBBLE_SIGNING || 'unsigned';
const production = mode === 'release';
const test = mode === 'test';
if (!['unsigned', 'test', 'release'].includes(mode)) throw new Error('Unknown signing mode');
const publisher = process.env.NIBBLE_PUBLISHER;
if (
  production &&
  (!publisher ||
    !publisher.startsWith('CN=') ||
    !/^[a-fA-F0-9]{40}$/.test(process.env.NIBBLE_CERT_SHA1 || ''))
) {
  throw new Error(
    'Set NIBBLE_PUBLISHER to the full subject and NIBBLE_CERT_SHA1 to a Windows certificate store thumbprint.',
  );
}
const signtoolOptions = production
  ? {
      signingHashAlgorithms: ['sha256'],
      certificateSha1: process.env.NIBBLE_CERT_SHA1,
      publisherName: publisher,
      rfc3161TimeStampServer: 'http://timestamp.digicert.com',
    }
  : test
    ? {
        signingHashAlgorithms: ['sha256'],
        publisherName: 'CN=Nibble Local Test',
        sign: require.resolve('./scripts/test-sign.cjs'),
      }
    : undefined;

module.exports = {
  appId: 'io.github.ayushagarwal-code.nibble',
  productName: 'Nibble',
  directories: { output: 'release' },
  files: ['desktop/**/*', 'ui/**/*', 'package.json', 'LICENSE'],
  asar: true,
  npmRebuild: false,
  extraMetadata: { nibblePublisher: production ? publisher : null },
  publish: production ? [{ provider: 'github', owner: 'ayushagarwal-code', repo: 'nibble' }] : null,
  toolsets: { wine: '1.0.1' },
  beforePack({ electronPlatformName }) {
    if (electronPlatformName !== 'win32') return;
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File',
        join(__dirname, 'scripts', 'build-media.ps1')], { stdio: 'inherit' });
    }
    if (!existsSync(join(__dirname, 'dist/native/NibbleMedia.exe'))) {
      throw new Error('Build the x64 NibbleMedia helper on Windows before cross-packaging.');
    }
  },
  win: {
    extraResources: [{ from: 'dist/native/NibbleMedia.exe', to: 'NibbleMedia.exe' }],
    icon: 'build/icon.ico',
    target: ['nsis'],
    forceCodeSigning: test || production,
    signExecutable: test || production,
    verifyUpdateCodeSignature: true,
    signtoolOptions,
    artifactName:
      'Nibble-Setup-${version}-${arch}' + (production ? '' : test ? '-test' : '-unsigned') + '.${ext}',
  },
  nsis: {
    include: 'build/installer.nsh',
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    runAfterFinish: false,
  },
};
