'use strict';
// Produce a single, offline HTML file. Allow only the exact bundled scripts
// using CSP hashes, including when opened from a local Downloads folder.
const { createHash } = require('node:crypto');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const asset = (file) => readFileSync(join(root, 'ui', file));
const text = (file) => asset(file).toString('utf8').replaceAll('\r\n', '\n');
const data = (file, mime) => 'data:' + mime + ';base64,' + asset(file).toString('base64');

function bundle() {
  const css = text('style.css').replace(
    /url\(["']?(assets\/[a-z]+\.woff2)["']?\)/g,
    (_, path) => 'url(' + data(path, 'font/woff2') + ')',
  );
  const hashes = [];
  let doc = text('index.html')
    .replaceAll('assets/paw.svg', data('assets/paw.svg', 'image/svg+xml'))
    .replace(/<link rel="stylesheet" href="style.css"\s*\/?>/, () => '<style>' + css + '</style>')
    .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, path) => {
      const src = text(path);
      if (/<\/script/i.test(src)) throw new Error('Unsafe script delimiter in ' + path);
      hashes.push("'sha256-" + createHash('sha256').update(src).digest('base64') + "'");
      return '<script>' + src + '</script>';
    });
  if (!hashes.length || /<script src=|<link rel="stylesheet"/.test(doc))
    throw new Error('External references remain');
  doc = doc.replace("script-src 'self'", 'script-src ' + hashes.join(' '));
  const licenses = ['fredoka', 'nunito'].map((font) => text('assets/' + font + '-OFL.txt'));
  const mit = readFileSync(join(root, 'LICENSE'), 'utf8');
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(
    join(root, 'dist', 'Nibble.html'),
    doc + '\n<!--\n' + [mit, ...licenses].join('\n') + '\n-->\n',
  );
  console.log('Created dist/Nibble.html');
}

try {
  bundle();
} catch (error) {
  console.error('Demo build failed:', error.message);
  process.exitCode = 1;
}
