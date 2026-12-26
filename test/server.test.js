import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { WebSocket } from 'ws';
import { start } from '../server/index.js';

const app = await start(0, { db: ':memory:' });
const base = `http://localhost:${app.port}`;
test.after(() => { for (const c of app.wss.clients) c.terminate(); app.server.closeAllConnections(); app.server.close(); });

async function client(n, name) {
  const ws = new WebSocket(`ws://localhost:${app.port}/ws`);
  const log = [];
  const waiters = [];
  ws.on('message', (d) => { log.push(JSON.parse(d)); [...waiters].forEach((w) => w()); });
  const c = {
    ws, log, send: (m) => ws.send(JSON.stringify(m)),
    until: (fn) => new Promise((ok, fail) => {
      const t = setTimeout(() => fail(new Error('Zeit abgelaufen')), 3000);
      const check = () => { const i = log.findIndex(fn); if (i >= 0) { clearTimeout(t); waiters.splice(waiters.indexOf(check), 1); ok(log.splice(0, i + 1).at(-1)); } };
      waiters.push(check); check();
    }),
  };
  await new Promise((r) => { ws.on('open', r); });
  c.send({ t: 'hello', token: n.repeat(32), name });
  await c.until((m) => m.t === 'welcome');
  return c;
}
const raw = (path) => new Promise((ok) => request({ port: app.port, path }, (r) => { r.resume(); ok(r.statusCode); }).end());

test('liefert Dateien, aber nichts außerhalb von public', async () => {
  for (const p of ['/', '/js/app.js', '/data/puzzles.json', '/vendor/chess.js', '/vendor/jost.woff2', '/vendor/stockfish-19-lite-single.wasm']) assert.equal(await raw(p), 200, p);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/js', '/%00', '/%', '/gibtsnicht']) assert.equal(await raw(p), 404, p);
  assert.match((await fetch(base)).headers.get('content-security-policy'), /default-src 'self'/);
});
test('Gegnersuche, Partie, Aufgabe, Revanche mit Farbtausch', async () => {
  const [a, b] = await Promise.all([client('a', 'Anna'), client('b', 'Ben')]);
  a.send({ t: 'seek', tc: '5+0' });
  await a.until((m) => m.t === 'seeking');
  a.send({ t: 'seek', tc: '5+0' }); // darf nicht gegen sich selbst spielen
  await a.until((m) => m.t === 'seeking');
  b.send({ t: 'seek', tc: '5+0' });
  const { id } = await a.until((m) => m.t === 'matched');
  assert.equal((await b.until((m) => m.t === 'matched')).id, id);
  a.send({ t: 'open', id }); b.send({ t: 'open', id });
  const ga = (await a.until((m) => m.t === 'game')).game;
  await b.until((m) => m.t === 'game');
  const [w, s] = ga.you === 'w' ? [a, b] : [b, a];
  s.send({ t: 'move', id, m: 'e7e5' });
  assert.equal((await s.until((m) => m.t === 'game')).game.moves.length, 0);
  w.send({ t: 'move', id, m: 'e2e4' });
  await s.until((m) => m.game?.moves.length === 1);
  s.send({ t: 'move', id, m: 'e7e5' });
  await w.until((m) => m.game?.moves.length === 2);
  w.send({ t: 'resign', id });
  assert.equal((await s.until((m) => m.game?.status === 'over')).game.result, 'b');
  w.send({ t: 'rematch', id }); s.send({ t: 'rematch', id });
  const next = (await w.until((m) => m.game?.next)).game.next;
  w.send({ t: 'open', id: next });
  assert.equal((await w.until((m) => m.game?.id === next)).game.you, 'b');
});
test('Einladungslink, Dritte schauen nur zu', async () => {
  const [a, b, c] = await Promise.all([client('c', 'A'), client('d', '<b>x</b>'), client('e', 'C')]);
  a.send({ t: 'create', tc: '10+0', color: 'b' });
  const { id } = await a.until((m) => m.t === 'created');
  a.send({ t: 'open', id });
  assert.equal((await a.until((m) => m.t === 'game')).game.status, 'waiting');
  b.send({ t: 'open', id });
  assert.equal((await b.until((m) => m.t === 'game')).game.you, 'w');
  c.send({ t: 'open', id });
  assert.equal((await c.until((m) => m.t === 'game')).game.you, null);
  c.send({ t: 'move', id, m: 'e2e4' }); c.send({ t: 'resign', id });
  b.send({ t: 'move', id, m: 'd2d4' });
  const g = (await c.until((m) => m.game?.moves.length)).game;
  assert.deepEqual([g.moves, g.status], [['d2d4'], 'playing']);
});
test('übersteht kaputte Nachrichten', async () => {
  const a = await client('f', 'X');
  for (const m of ['{', 'null', '[]', '{"t":"move"}', '{"t":"open"}', '{"t":"seek","tc":{}}']) a.ws.send(m);
  assert.equal((await a.until((m) => m.code === 'tc')).t, 'error');
  assert.equal(await raw('/'), 200);
});
