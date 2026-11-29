'use strict';
// Hardened static server for the CampusFoodLink+ prototype (local use only).
// Usage: node tools/serve.js app 8800
// Serves ONLY the three application files from the given folder. Every other
// request is refused; there is no directory listing and no file-system lookup
// from request text, so path traversal cannot reach other files.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = fs.realpathSync(path.resolve(process.argv[2] || 'app'));
const port = Number(process.argv[3] || 8800);
const HOST = '127.0.0.1';

// Exact request path -> file name inside root. Nothing else is ever served.
const ROUTES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/script.js': 'script.js',
  '/styles.css': 'styles.css'
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const ALLOWED_HOSTS = new Set([HOST + ':' + port, 'localhost:' + port]);

function send(res, status, body, extra) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  }, extra));
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  }
  // Reject unexpected Host headers (blocks DNS-rebinding style access).
  if (!ALLOWED_HOSTS.has(String(req.headers.host || '').toLowerCase())) {
    return send(res, 403, 'Forbidden host');
  }
  const raw = String(req.url || '');
  // Origin-form only; drop query and fragment; no decoding is performed.
  if (raw.length > 2048 || raw.charAt(0) !== '/' || raw.charAt(1) === '/') {
    return send(res, 400, 'Bad request');
  }
  const requestPath = raw.split('?')[0].split('#')[0];
  // Anything with traversal or encoding characters is refused outright.
  if (/[%\\0:]|\.\./.test(requestPath)) {
    return send(res, 400, 'Bad request');
  }
  if (!Object.prototype.hasOwnProperty.call(ROUTES, requestPath)) {
    return send(res, 404, 'Not found');
  }
  const file = path.join(root, ROUTES[requestPath]);
  let real;
  try {
    real = fs.realpathSync(file);
  } catch (e) {
    return send(res, 404, 'Not found');
  }
  // Defense in depth: the resolved file (symlinks and junctions followed) must stay inside root.
  if (path.dirname(real) !== root) {
    return send(res, 403, 'Forbidden');
  }
  fs.readFile(real, (err, data) => {
    if (err) {
      return send(res, 404, 'Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(real)] || 'application/octet-stream',
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    });
    if (req.method === 'HEAD') {
      return res.end();
    }
    // R4.1 (DEF-R4-03): deliver the body in 16 KB pieces that respect back-pressure. A single res.end(data)
    // of more than about 64 KB intermittently stalled mid-body for clients that send "Connection: close"
    // (reproduced on Windows with Node 24, also with a minimal Node http server). Chunked writes: 0 stalls.
    let offset = 0;
    const CHUNK = 16384;
    const pump = () => {
      while (offset < data.length) {
        if (res.destroyed) {
          return;
        }
        const piece = data.subarray(offset, offset + CHUNK);
        offset += CHUNK;
        if (!res.write(piece)) {
          res.once('drain', pump);
          return;
        }
      }
      res.end();
    };
    pump();
  });
});

server.listen(port, HOST, () => {
  console.log('CampusFoodLink+ serving ' + root + ' at http://' + HOST + ':' + port + '/ (Ctrl+C to stop)');
});
