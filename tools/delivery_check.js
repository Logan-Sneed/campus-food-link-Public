'use strict';
// Asset-delivery and server-lifecycle check for tools/serve.js (needs only Node.js).
// Usage (from the package folder): node tools/delivery_check.js [server.js to test; default tools/serve.js]
// Added in R4.1 after DEF-R4-03. It does not replace tools/security_check.js; run both.
// It checks: (1) every served file arrives complete and byte-identical, many times, for clients that send
// "Connection: close" and for keep-alive clients; (2) malformed and hostile requests are refused without
// breaking the server; (3) repeated start / stop cycles work and the port is released.
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const pkg = path.resolve(__dirname, '..');
const PORT = 8802;
const REPS = 40;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const files = ['index.html', 'script.js', 'styles.css'].map((f) => ({ name: f, bytes: fs.readFileSync(path.join(pkg, 'app', f)) }));
let fail = 0;
const line = (ok, msg) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

function startServer() {
  const child = spawn(process.execPath, [path.resolve(process.argv[2] || path.join(pkg, 'tools', 'serve.js')), path.join(pkg, 'app'), String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let ready = false; let exited = false; let diagnostic = '';
  child.stdout.on('data', (d) => { if (String(d).includes('serving')) ready = true; });
  child.stderr.on('data', (d) => { diagnostic += String(d); });
  child.on('exit', () => { exited = true; });
  return new Promise(async (resolve) => {
    for (let i = 0; i < 50 && !ready && !exited; i++) await new Promise((r) => setTimeout(r, 100));
    resolve({ child, ready, diagnostic });
  });
}
function stopServer(child) { return new Promise((resolve) => { child.once('exit', () => resolve()); child.kill(); setTimeout(resolve, 3000); }); }

// Reads one response; resolves when the connection closes or after 5 s. Returns body bytes and timing.
function request(head, keepAlive) {
  return new Promise((resolve) => {
    const t0 = Date.now(); const s = net.connect(PORT, '127.0.0.1'); const chunks = []; let err = null; let done = false; let hdrEnd = -1; let expect = null; let total = 0;
    const finish = (timedOut) => { if (done) return; done = true; s.destroy(); const buf = Buffer.concat(chunks); const i = buf.indexOf('\r\n\r\n'); const text = buf.toString('latin1', 0, i < 0 ? buf.length : i); resolve({ status: Number((text.match(/^HTTP\/1\.\d (\d+)/) || [])[1] || 0), body: i < 0 ? Buffer.alloc(0) : buf.subarray(i + 4), timedOut, err, ms: Date.now() - t0 }); };
    s.setTimeout(5000, () => finish(true));
    s.on('connect', () => s.write(head));
    s.on('data', (d) => { chunks.push(d); total += d.length; if (hdrEnd < 0) { const b = Buffer.concat(chunks); const i = b.indexOf('\r\n\r\n'); if (i >= 0) { hdrEnd = i + 4; const m = b.toString('latin1', 0, i).match(/content-length: (\d+)/i); expect = m ? Number(m[1]) : null; } } if (keepAlive && hdrEnd >= 0 && expect !== null && total - hdrEnd >= expect) finish(false); });
    s.on('error', (e) => { err = e.code; });
    s.on('close', () => finish(false));
  });
}
const get = (p, extra) => 'GET ' + p + ' HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\n' + (extra || '') + '\r\n';

(async () => {
  const first = await startServer();
  if (!first.ready) { console.log('FAIL server did not start'); process.exit(2); }

  for (const f of files) {
    let okClose = 0; let okKeep = 0; let maxMs = 0;
    for (let i = 0; i < REPS; i++) {
      const a = await request(get('/' + f.name, 'Connection: close\r\n'), false);
      if (!a.timedOut && a.status === 200 && sha(a.body) === sha(f.bytes)) okClose++; maxMs = Math.max(maxMs, a.ms);
      const b = await request(get('/' + f.name), true);
      if (!b.timedOut && b.status === 200 && sha(b.body) === sha(f.bytes)) okKeep++;
    }
    line(okClose === REPS, `${f.name} (${f.bytes.length} bytes): ${okClose}/${REPS} complete and identical with "Connection: close" (slowest ${maxMs} ms)`);
    line(okKeep === REPS, `${f.name}: ${okKeep}/${REPS} complete and identical with keep-alive`);
  }
  const head = await request('HEAD /script.js HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\nConnection: close\r\n\r\n', false);
  line(head.status === 200 && head.body.length === 0, 'HEAD /script.js -> 200 with no body');

  // Malformed and hostile input must not crash or hang the server.
  const malformed = [
    ['garbage bytes', 'XXXX\r\n\r\n'], ['no HTTP version', 'GET /\r\n\r\n'], ['bad HTTP version', 'GET / HTTP/9.9\r\nHost: 127.0.0.1:' + PORT + '\r\n\r\n'],
    ['missing Host header', 'GET / HTTP/1.1\r\nConnection: close\r\n\r\n'], ['lowercase method', 'get / HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\n\r\n'],
    ['oversized header (70 KB)', 'GET / HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\nX-Pad: ' + 'a'.repeat(70000) + '\r\n\r\n'],
    ['traversal with large noise', get('/' + '..%2f'.repeat(200) + 'canary_outside_app.txt', 'Connection: close\r\n')],
    ['NUL in path', get('/index.html%00', 'Connection: close\r\n')], ['absolute-form URI', 'GET http://evil.example/ HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\nConnection: close\r\n\r\n']
  ];
  for (const [label, raw] of malformed) {
    const r = await request(raw, false);
    line(!r.timedOut && (r.status === 0 || (r.status >= 400 && r.status < 500)) && !r.body.toString('latin1').includes('CANARY-OUTSIDE-APP-DIR'), `malformed (${label}) refused or closed, no leak, no hang (status ${r.status})`);
  }
  const alive = await request(get('/index.html', 'Connection: close\r\n'), false);
  line(alive.status === 200 && sha(alive.body) === sha(files[0].bytes), 'server still serves index.html correctly after the malformed requests');
  await stopServer(first.child);

  // Repeated start / stop: five cycles on the same port, each must start, serve a full script.js, and release the port.
  let cycles = 0;
  for (let c = 0; c < 5; c++) {
    const s = await startServer();
    if (!s.ready) { console.log(`INFO restart cycle ${c + 1}: server not ready; ${s.diagnostic || 'no server diagnostic'}`); break; }
    const r = await request(get('/script.js', 'Connection: close\r\n'), false);
    const ok = !r.timedOut && r.status === 200 && sha(r.body) === sha(files[1].bytes);
    await stopServer(s.child);
    const freed = await new Promise((resolve) => { const t = net.connect(PORT, '127.0.0.1'); t.on('connect', () => { t.destroy(); resolve(false); }); t.on('error', () => resolve(true)); });
    if (ok && freed) cycles++;
    else console.log(`INFO restart cycle ${c + 1}: status=${r.status}, error=${r.err}, timedOut=${r.timedOut}, bytes=${r.body.length}, portReleased=${freed}`);
  }
  line(cycles === 5, `repeated startup and shutdown: ${cycles}/5 cycles started, served a complete script.js and released the port`);
  console.log(fail === 0 ? '\nALL DELIVERY CHECKS PASSED' : '\n' + fail + ' CHECK(S) FAILED');
  process.exit(fail === 0 ? 0 : 1);
})();
