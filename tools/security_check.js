'use strict';
// Security regression check for tools/serve.js. Needs only Node.js.
// Usage (from the package folder): node tools/security_check.js [server.js to test; default tools/serve.js]
// Starts the server on a spare port, sends raw requests, and verifies that no
// file outside app/ is reachable and that the normal routes still work.
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const pkg = path.resolve(__dirname, '..');
const PORT = 8801;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(pkg, 'app', f))).digest('hex');
const markers = ['CANARY-OUTSIDE-APP-DIR', 'Hardened static server', '[fonts]', 'CampusFoodLink+ Prototype 2: R3 Revised'];

function raw(requestLine, headers) {
  return new Promise((resolve) => {
    const h = headers || ['Host: 127.0.0.1:' + PORT];
    const s = net.connect(PORT, '127.0.0.1');
    const chunks = [];
    s.on('connect', () => s.write(requestLine + '\r\n' + h.join('\r\n') + '\r\nConnection: close\r\n\r\n'));
    s.on('data', (d) => chunks.push(d));
    s.on('close', () => {
      const buf = Buffer.concat(chunks);
      const text = buf.toString('latin1');
      const status = Number((text.match(/^HTTP\/1\.\d (\d+)/) || [])[1] || 0);
      const body = text.split('\r\n\r\n').slice(1).join('\r\n\r\n');
      resolve({ status, body, buf });
    });
    s.on('error', () => resolve({ status: 0, body: '', buf: Buffer.alloc(0) }));
    s.setTimeout(3000, () => s.destroy());
  });
}

const BS = String.fromCharCode(92); // a real backslash character, sent unencoded
const deep ='/..'.repeat(25);
const attacks = [
  ['GET', '/../canary_outside_app.txt'], ['GET', '/./../canary_outside_app.txt'],
  ['GET', '/..%2fcanary_outside_app.txt'], ['GET', '/%2e%2e/canary_outside_app.txt'],
  ['GET', '/%2e%2e%2fcanary_outside_app.txt'], ['GET', '/..%5ccanary_outside_app.txt'],
  ['GET', '/..' + BS + 'canary_outside_app.txt'], ['GET', '/' + BS + 'canary_outside_app.txt'], ['GET', '/' + BS + 'index.html'],
['GET', '/%252e%252e/canary_outside_app.txt'],
  ['GET', '/....//canary_outside_app.txt'], ['GET', '/index.html/../../canary_outside_app.txt'],
  ['GET', '/..%c0%afcanary_outside_app.txt'], ['GET', '/../tools/serve.js'], ['GET', '/tools/serve.js'],
  ['GET', '/../README.md'], ['GET', deep + '/Windows/win.ini'], ['GET', '/..%5c..%5c..%5cWindows%5cwin.ini'],
  ['GET', '/C:/Windows/win.ini'], ['GET', '/C%3a/Windows/win.ini'], ['GET', '//canary_outside_app.txt'],
  ['GET', '/index.html%00.txt'], ['GET', '/index.html::$DATA'], ['GET', '/index.html.'], ['GET', '/INDEX.HTML'],
  ['GET', '/'.concat('a'.repeat(3000))], ['GET', '/app/'], ['GET', '/app/index.html'], ['GET', '/.git/config'],
  ['GET', 'http://evil.example/../canary_outside_app.txt'], ['GET', '*'],
  ['POST', '/index.html'], ['PUT', '/index.html'], ['DELETE', '/index.html'], ['OPTIONS', '/']
];

(async () => {
  const child = spawn(process.execPath, [path.resolve(process.argv[2] || path.join(pkg, 'tools', 'serve.js')), path.join(pkg, 'app'), String(PORT)], { stdio: ['ignore', 'pipe', 'ignore'] });
  let exited = false;
  child.on('exit', () => { exited = true; });
  // Wait until the server accepts connections (poll up to 5 s) instead of sleeping a fixed time.
  // Readiness is the server's own "serving" line, so a different program already on this port is not mistaken for it.
  let ready = false;
  child.stdout.on('data', (d) => { if (String(d).includes('serving')) ready = true; });
  for (let i = 0; i < 50 && !ready && !exited; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ready) {
    console.log('FAIL server did not start' + (exited ? ' (process exited; is port ' + PORT + ' already in use?)' : ' within 5 s'));
    process.exit(2);
  }
  let fail = 0;
  const line = (ok, msg) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

  for (const [m, p] of attacks) {
    const r = await raw(m + ' ' + p + ' HTTP/1.1');
    const leaked = markers.some((x) => r.body.includes(x));
    line(r.status >= 400 && r.status < 500 && !leaked, m + ' ' + (p.length > 60 ? p.slice(0, 57) + '...' : p) + ' -> ' + r.status + (leaked ? ' LEAK' : ''));
  }
  const badHost = await raw('GET / HTTP/1.1', ['Host: evil.example']);
  line(badHost.status === 403, 'GET / with Host: evil.example -> ' + badHost.status);

  const routes = [['/', 'index.html'], ['/index.html', 'index.html'], ['/script.js', 'script.js'], ['/styles.css', 'styles.css'], ['/index.html?x=1', 'index.html']];
  for (const [p, f] of routes) {
    const r = await raw('GET ' + p + ' HTTP/1.1');
    const ok = r.status === 200 && crypto.createHash('sha256').update(Buffer.from(r.body, 'latin1')).digest('hex') === sha(f);
    line(ok, 'GET ' + p + ' -> ' + r.status + ' and body matches app/' + f + ' hash');
  }
  const head = await raw('HEAD / HTTP/1.1');
  line(head.status === 200 && head.body === '', 'HEAD / -> ' + head.status + ' (no body)');
  const nf = await raw('GET /missing.js HTTP/1.1');
  line(nf.status === 404, 'GET /missing.js -> ' + nf.status);

  child.kill();
  console.log(fail === 0 ? '\nALL CHECKS PASSED' : '\n' + fail + ' CHECK(S) FAILED');
  process.exit(fail === 0 ? 0 : 1);
})();
