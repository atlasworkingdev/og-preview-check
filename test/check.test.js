import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { check } from '../src/check.js';
import { parseHead, imageSize } from '../src/html.js';
import { serve } from './helpers.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'og-preview-check.js');
const ids = (r) => r.findings.map((f) => f.id).sort();

// Just enough bytes for the size readers (real files start the same way).
function png(w, h) {
  const b = Buffer.alloc(33);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function jpeg(w, h) {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
}

const GOOD_HEAD = (img) => `<!doctype html><html lang="en"><head>
<title>Acme | Invoices in one click</title>
<meta name="description" content="Send invoices in one click.">
<meta property="og:title" content="Acme, invoices in one click">
<meta property="og:description" content="Send invoices in one click &amp; get paid faster.">
<meta property="og:image" content="${img}">
<meta property="og:url" content="https://acme.example/">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png">
</head><body><h1>Acme</h1><p>Invoices made simple for small teams.</p></body></html>`;

test('parses meta tags, entities and SPA shells', () => {
  const h = parseHead(GOOD_HEAD('/og.png'));
  assert.equal(h.meta['og:description'], 'Send invoices in one click & get paid faster.');
  assert.equal(h.lang, 'en');
  assert.equal(h.spaShell, false);
  assert.equal(parseHead('<html><body><div id="root"></div><script src="/main.js"></script></body></html>').spaShell, true);
});

test('reads image sizes from PNG and JPEG headers', () => {
  assert.deepEqual(imageSize(png(1200, 630)), { type: 'png', width: 1200, height: 630 });
  assert.deepEqual(imageSize(jpeg(800, 418)), { type: 'jpeg', width: 800, height: 418 });
  assert.equal(imageSize(Buffer.from('<html>')), null);
});

test('a complete page passes', async () => {
  const s = await serve((req, res) => {
    if (req.url === '/og.png') return res.end(png(1200, 630));
    res.setHeader('Content-Type', 'text/html');
    res.end(GOOD_HEAD(`http://${req.headers.host}/og.png`));
  });
  try {
    const r = await check(s.url + '/');
    assert.deepEqual(r.findings, []);
    assert.equal(r.image.width, 1200);
  } finally {
    await s.close();
  }
});

test('a Vite / React SPA shell with nothing in the HTML', async () => {
  const s = await serve((req, res) => res.end('<!doctype html><html><head><title>Vite + React</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>'));
  try {
    assert.deepEqual(ids(await check(s.url)), ['OG001', 'OG002', 'OG003', 'OG004', 'OG010', 'OG011', 'OG012', 'OG013']);
  } finally {
    await s.close();
  }
});

test('relative, small and broken images', async () => {
  const s = await serve((req, res) => {
    if (req.url === '/small.jpg') return res.end(jpeg(400, 200));
    if (req.url === '/missing.png') {
      res.statusCode = 404;
      return res.end('not found');
    }
    const img = req.url === '/a' ? '/small.jpg' : `http://${req.headers.host}/missing.png`;
    res.end(GOOD_HEAD(img));
  });
  try {
    assert.deepEqual(ids(await check(s.url + '/a')), ['OG005', 'OG007']);
    assert.deepEqual(ids(await check(s.url + '/b')), ['OG006']);
  } finally {
    await s.close();
  }
});

test('CLI', async () => {
  const s = await serve((req, res) => res.end('<html><head><title>x</title></head><body>hello world this is a page with text</body></html>'));
  try {
    const child = spawn(process.execPath, [cli, s.url, '--json']);
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    const code = await new Promise((done) => child.on('close', done));
    assert.equal(code, 1);
    assert.equal(JSON.parse(out).rows[0].text, 'x');
  } finally {
    await s.close();
  }
});
