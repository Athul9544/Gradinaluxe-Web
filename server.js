/* Local dev server: serves the static site and runs the api/* functions.
   For production, deploy the folder to Vercel (no server.js needed there). */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8000);

/* Load optional .env file (KEY=VALUE per line) */
(function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = trimmed.indexOf('=');
    if (idx === -1) return;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (key && process.env[key] === undefined) process.env[key] = val;
  });
})();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf'
};

function write(res, status, headers, body) {
  res.writeHead(status, headers);
  res.end(body);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch (e) { return write(res, 400, { 'Content-Type': 'text/plain' }, 'Bad request'); }
  // Never serve .env, .vercel or other hidden files
  if (/(^|[\\/])\./.test(pathname)) return write(res, 404, { 'Content-Type': 'text/plain' }, 'Not found');

  if (pathname.startsWith('/api/')) {
    const name = pathname.slice(5).replace(/^\/+|\/+$/g, '');
    const file = path.join(ROOT, 'api', name + '.js');
    if (!/^[a-z0-9_-]+$/i.test(name) || !fs.existsSync(file)) {
      return write(res, 404, { 'Content-Type': 'application/json' }, JSON.stringify({ error: 'API endpoint not found' }));
    }
    try {
      delete require.cache[require.resolve(file)];
      const handler = require(file);
      let status = 200;
      const headers = {};
      const reqShim = {
        method: req.method,
        headers: req.headers,
        query: Object.fromEntries(url.searchParams.entries()),
        [Symbol.asyncIterator]: () => req[Symbol.asyncIterator]()
      };
      const resShim = {
        status(code) { status = code; return this; },
        set(h) { Object.assign(headers, h); return this; },
        json(body) { write(res, status, headers, JSON.stringify(body)); },
        end(body) { write(res, status, headers, body || ''); }
      };
      await handler(reqShim, resShim);
    } catch (e) {
      write(res, 500, { 'Content-Type': 'application/json' }, JSON.stringify({ error: e.message || 'Server error' }));
    }
    return;
  }

  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT)) return write(res, 403, {}, 'Forbidden');
  let target = full;
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    const htmlCandidate = full + '.html';
    const dirCandidate = path.join(full, 'index.html');
    if (!path.extname(full) && fs.existsSync(htmlCandidate)) target = htmlCandidate;
    else if (fs.existsSync(dirCandidate)) target = dirCandidate;
    else return write(res, 404, { 'Content-Type': 'text/plain' }, 'Not found');
  }
  const ext = path.extname(target).toLowerCase();
  write(res, 200, { 'Content-Type': MIME[ext] || 'application/octet-stream' }, fs.readFileSync(target));
}).listen(PORT, '127.0.0.1', () => {
  console.log('Gradina running at http://localhost:' + PORT);
});
