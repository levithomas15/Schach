import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Lobby } from './lobby.js';
import { Accounts } from './accounts.js';
import { createApi, sameOrigin, sessionToken } from './api.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MODULES = join(ROOT, 'node_modules');
const ENGINE = 'stockfish-19-lite-single';

// Einzelne Dateien aus Paketen, die der Browser braucht.
const VENDOR = {
  '/vendor/chess.js': join(MODULES, 'chess.js/dist/esm/chess.js'),
  '/vendor/jost.woff2': join(MODULES, '@fontsource-variable/jost/files/jost-latin-wght-normal.woff2'),
  [`/vendor/${ENGINE}.js`]: join(MODULES, `stockfish/bin/${ENGINE}.js`),
  [`/vendor/${ENGINE}.wasm`]: join(MODULES, `stockfish/bin/${ENGINE}.wasm`),
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
};

function resolvePath(url) {
  let path;
  try { path = decodeURIComponent(new URL(url, 'http://x').pathname); } catch { return null; }
  if (VENDOR[path]) return VENDOR[path];
  if (path.includes('\0')) return null;
  const file = normalize(join(PUBLIC, path === '/' ? 'index.html' : path));
  return file.startsWith(PUBLIC + sep) ? file : null;
}

async function serve(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, HEADERS).end();
  const file = resolvePath(req.url);
  const info = file && (await stat(file).catch(() => null));
  if (!info?.isFile()) return res.writeHead(404, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }).end('Nicht gefunden');
  const etag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
  const headers = { ...HEADERS, ETag: etag, 'Cache-Control': 'no-cache', 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' };
  if (req.headers['if-none-match'] === etag) return res.writeHead(304, headers).end();
  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

export function start(port = process.env.PORT ?? 3000, { db, limits, adminCode = process.env.ADMIN_CODE || '654321' } = {}) {
  const accounts = new Accounts(db ?? join(process.env.DATA_DIR || join(ROOT, 'data'), 'schach.db'));
  const api = createApi(accounts, { trustProxy: process.env.TRUST_PROXY === '1', limits, adminCode });
  const lobby = new Lobby({ onFinish: (g) => accounts.saveGame(g), isAdmin: (id) => accounts.isAdmin(id), standing: (id) => accounts.standing(id) });
  const server = createServer((req, res) => {
    if (req.url.startsWith('/api/')) { api.handle(req, res, HEADERS); return; }
    serve(req, res).catch(() => res.destroy());
  });
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });

  wss.on('connection', (ws, req) => {
    const user = sameOrigin(req) ? accounts.session(sessionToken(req)) : null;
    const client = lobby.connect((msg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); }, user);
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (data) => lobby.receive(client, data.toString()));
    ws.on('close', () => lobby.disconnect(client));
    ws.on('error', () => {});
  });

  const timers = [
    setInterval(() => lobby.tick(), 250),
    setInterval(() => api.sweep(), 10 * 60_000),
    setInterval(() => {
      for (const ws of wss.clients) {
        if (!ws.alive) { ws.terminate(); continue; }
        ws.alive = false;
        ws.ping();
      }
    }, 15_000),
  ];
  server.on('close', () => { timers.forEach(clearInterval); accounts.close(); });
  return new Promise((ok, fail) => {
    server.on('error', fail);
    server.listen(port, () => ok({ server, wss, lobby, accounts, adminCode, port: server.address().port }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await start();
  console.log(`Schach läuft auf http://localhost:${port}`);
  if (!process.env.ADMIN_CODE) console.log('Hinweis: Es gilt der Standard-Admin-Code. Setze ADMIN_CODE, bevor die Seite öffentlich wird.');
}
