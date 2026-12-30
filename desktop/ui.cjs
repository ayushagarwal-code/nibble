'use strict';

const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json',
};

// A single, local origin keeps both windows in sync without giving them
// file:// access. Serve only the bundled UI, never user-provided content.
async function serveUI(request) {
  try {
    const url = new URL(request.url);
    const type = types[extname(url.pathname)];
    if (
      request.method !== 'GET' ||
      url.protocol !== 'nibble:' ||
      url.host !== 'app' ||
      url.username ||
      url.password ||
      !type ||
      !/^\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/.test(url.pathname)
    ) {
      return new Response(null, { status: 404 });
    }

    const bytes = await readFile(join(__dirname, '../ui', url.pathname));
    return new Response(bytes, {
      headers: {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': [
          "default-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self' data:",
          "img-src 'self' data:",
          "object-src 'none'",
          "base-uri 'none'",
          "frame-src 'none'",
          "frame-ancestors 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

module.exports = { serveUI };
