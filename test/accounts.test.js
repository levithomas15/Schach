import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { start } from '../server/index.js';
import { elo, merge, levelOf, progressXp } from '../public/js/progress.js';

const app = await start(0, { db: ':memory:', limits: { register: 50, login: 200, name: 4, write: 100 } });
const base = `http://localhost:${app.port}`;
test.after(() => { for (const c of app.wss.clients) c.terminate(); app.server.closeAllConnections(); app.server.close(); });

function browser() {
  const b = { cookie: '', async call(path, body, headers = {}) {
    const r = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: b.cookie, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    b.set = r.headers.get('set-cookie');
    if (b.set) b.cookie = b.set.split(';')[0];
    return { status: r.status, ...(await r.json()) };
  } };
  return b;
}
const PW = 'Turm-auf-e1!';
const join = async (name) => { const b = browser(); Object.assign(b, await b.call('register', { name, password: PW })); return b; };

test('registrieren, abmelden, anmelden', async () => {
  const a = await join('Anna');
  assert.equal(a.status, 200);
  assert.match(a.code, /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  assert.match(a.set, /HttpOnly; SameSite=Lax/);
  assert.ok(!a.set.includes('Secure'));
  assert.equal((await a.call('me')).user.name, 'Anna');
  const old = a.cookie;
  await a.call('logout', {});
  a.cookie = old; // gestohlenes Cookie nützt nach dem Abmelden nichts
  assert.equal((await a.call('me')).user, null);
  assert.equal((await a.call('login', { name: 'anna', password: PW }, { 'x-forwarded-proto': 'https' })).user.name, 'Anna');
  assert.match(a.set, /Secure/);
  assert.equal((await browser().call('login', { name: 'Anna', password: 'falsch-falsch' })).status, 401);
});
test('lehnt schlechte Namen und Passwörter ab', async () => {
  await join('Berta');
  for (const [name, password, status] of [['BERTA', PW, 409], ['ab', PW, 400], ['<b>x</b>', PW, 400], [{}, PW, 400], ['Carl', 'kurz', 400], ['Carl', 'passwort1', 400], ['Carl', 'carl1234', 400], ['Carl', ['x'], 400], ['Carl', 'x'.repeat(201), 400]]) {
    assert.equal((await browser().call('register', { name, password })).status, status, JSON.stringify([name, password]));
  }
});
test('gleichzeitige Registrierung vergibt den Namen einmal', async () => {
  const r = await Promise.all([1, 2, 3].map(() => join('Zwilling')));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409]);
});
test('bremst Passwortraten', async () => {
  await join('Dora');
  const b = browser();
  for (let i = 0; i < 4; i++) assert.equal((await b.call('login', { name: 'Dora', password: 'falsch-falsch' })).status, 401);
  assert.equal((await b.call('login', { name: 'Dora', password: PW })).status, 429);
});
test('Wiederherstellungscode gilt einmal und beendet Sitzungen', async () => {
  const a = await join('Emil');
  const b = browser();
  assert.equal((await b.call('reset', { name: 'Emil', code: 'AAAA-AAAA-AAAA-AAAA', password: 'neues-Passwort' })).status, 401);
  const r = await b.call('reset', { name: 'emil', code: a.code.toLowerCase().replaceAll('-', ' '), password: 'neues-Geheimnis' });
  assert.equal(r.status, 200);
  assert.notEqual(r.code, a.code);
  assert.equal((await a.call('me')).user, null);
  assert.equal((await b.call('reset', { name: 'Emil', code: a.code, password: 'neues-Geheimnis' })).status, 401);
  assert.equal((await browser().call('login', { name: 'Emil', password: 'neues-Geheimnis' })).status, 200);
});
test('Passwort ändern meldet andere Geräte ab', async () => {
  const a = await join('Frida');
  const b = browser();
  await b.call('login', { name: 'Frida', password: PW });
  assert.equal((await a.call('password', { old: 'nein-nein-nein', password: 'neues-Geheimnis' })).status, 403);
  assert.equal((await a.call('password', { old: PW, password: 'neues-Geheimnis' })).status, 200);
  assert.equal((await a.call('me')).user.name, 'Frida');
  assert.equal((await b.call('me')).user, null);
});
test('Fortschritt: getrennt je Konto, Konflikt wird gemeldet', async () => {
  const [a, b] = [await join('Gustav'), await join('Hanna')];
  const user = a.user.id;
  assert.equal((await a.call('progress', { user, rev: 0, data: { lessons: ['x'], boese: 1 } })).rev, 1);
  const clash = await a.call('progress', { user, rev: 0, data: {} });
  assert.deepEqual([clash.status, clash.rev, clash.data], [409, 1, { lessons: ['x'] }]);
  assert.equal((await b.call('progress', { user, rev: 1, data: {} })).status, 401);
  assert.deepEqual((await b.call('me')).data, {});
  assert.equal((await browser().call('progress', { user, rev: 1, data: {} })).status, 401);
  assert.equal((await a.call('progress', { user, rev: 1, data: { lessons: 'x'.repeat(300_000) } })).status, 413);
});
test('fremde Seiten dürfen nichts auslösen', async () => {
  const a = await join('Ida');
  assert.equal((await a.call('logout', {}, { origin: 'https://boese.example' })).status, 403);
  assert.equal((await a.call('logout', {}, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await a.call('logout', {}, { 'content-type': 'text/plain' })).status, 415);
  for (const p of ['constructor', '__proto__', '']) assert.equal((await a.call(p)).status, 404);
});

async function player(b, name) {
  const ws = new WebSocket(`ws://localhost:${app.port}/ws`, { headers: b ? { cookie: b.cookie } : {} });
  await new Promise((r) => { ws.on('open', r); });
  let last;
  ws.on('message', (d) => { last = JSON.parse(d).game ?? last; if (JSON.parse(d).t === 'created') ws.created = JSON.parse(d).id; });
  const send = (m) => ws.send(JSON.stringify(m));
  const until = async (f) => { for (let i = 0; i < 300; i++) { const v = f(last, ws); if (v) return v; await new Promise((r) => { setTimeout(r, 10); }); } throw new Error('Zeit abgelaufen'); };
  send({ t: 'hello', token: (b ? 'a' : 'b').repeat(32), name });
  return { send, until };
}
test('Online-Partie landet im Konto, Löschen anonymisiert', async () => {
  const [a, b] = [await join('Jakob'), await join('Klara')];
  const w = await player(a, 'Gefälscht');
  w.send({ t: 'create', tc: '5+0', color: 'w' });
  const id = await w.until((_, ws) => ws.created);
  const s = await player(b, 'x');
  w.send({ t: 'open', id });
  await w.until((g) => g);
  s.send({ t: 'open', id });
  const g = await w.until((x) => x?.status === 'playing' && x);
  assert.deepEqual([g.players.w.name, g.players.b.name, g.players.w.member], ['Jakob', 'Klara', true]);
  for (const [i, m] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) { (i % 2 ? s : w).send({ t: 'move', id, m }); await w.until((x) => x.moves.length > i); }
  const mine = await a.call('games');
  assert.deepEqual(mine.stats, { total: 1, won: 0, drawn: 0, lost: 1 });
  assert.equal((await b.call('games')).stats.won, 1);
  assert.equal((await browser().call('games')).status, 401);
  assert.equal((await a.call('delete', { password: 'nein-nein-nein' })).status, 403);
  assert.equal((await a.call('delete', { password: PW })).status, 200);
  assert.equal((await browser().call('login', { name: 'Jakob', password: PW })).status, 401);
  assert.equal((await b.call('games')).list[0].w, 'Gelöschtes Konto');
  await b.call('delete', { password: PW });
  assert.equal(app.accounts.db.prepare('SELECT count(*) AS n FROM games').get().n, 0);
});
test('Gäste gelten nie als Mitglied', async () => {
  const p = await player(null, 'Anna');
  p.send({ t: 'create', tc: '5+0', color: 'w' });
  p.send({ t: 'open', id: await p.until((_, ws) => ws.created) });
  assert.equal((await p.until((g) => g)).players.w.member, false);
});
test('Zusammenführen verliert nichts', () => {
  const a = { lessons: ['a'], sprint: 5, puzzles: { rating: 1200, tried: 30, recent: ['x'] }, review: { p: { box: 2, due: 9 } }, today: { day: 5, n: 3 } };
  const b = { lessons: ['a', 'b'], sprint: 3, puzzles: { rating: 900, tried: 2, recent: ['y'] }, review: { p: { box: 0, due: 6 }, q: { box: 1, due: 7 } }, today: { day: 6, n: 1 } };
  for (const m of [merge(a, b), merge(b, a)]) {
    assert.deepEqual(m.lessons.sort(), ['a', 'b']);
    assert.deepEqual([m.sprint, m.puzzles.rating, m.review.p.box, m.review.q.box, m.today.day], [5, 1200, 0, 1, 6]);
  }
  assert.deepEqual(merge({}, {}).lessons, []);
});
test('Admin: nur mit Code, Eingriffe werden geprüft und nicht gewertet', async () => {
  const [a, b] = [await join('Chefin'), await join('Otto')];
  assert.equal((await a.call('admin', { do: 'users' })).status, 403);
  assert.equal((await a.call('claim', { code: 'falsch' })).status, 403);
  assert.equal((await browser().call('claim', { code: app.adminCode })).status, 401);
  assert.equal((await a.call('claim', { code: app.adminCode })).status, 200);
  assert.equal((await a.call('me')).user.admin, true);
  const otto = (await a.call('admin', { do: 'users', q: 'OTT' })).users[0];
  assert.deepEqual([otto.name, otto.level], ['Otto', 1]);
  await a.call('admin', { do: 'xp', user: otto.id, xp: 350 });
  assert.equal((await b.call('me')).user.xp, 350);
  assert.equal((await a.call('admin', { do: 'xp', user: otto.id, xp: 1e9 })).status, 400);

  const w = await player(b, 'x');
  w.send({ t: 'create', tc: '5+0', color: 'w' });
  const id = await w.until((_, ws) => ws.created);
  w.send({ t: 'open', id });
  await w.until((g) => g);
  const s = await player(null, 'Gast1');
  s.send({ t: 'open', id });
  await w.until((g) => g.status === 'playing');
  const boss = await player(a, 'x');
  boss.send({ t: 'open', id });
  w.send({ t: 'move', id, m: 'e2e4' });
  await w.until((g) => g.moves.length === 1);
  // Ohne Recht passiert nichts.
  w.send({ t: 'admin', do: 'win', id, color: 'w' });
  boss.send({ t: 'admin', do: 'time', id, color: 'b', ms: -60_000 });
  const g = await w.until((x) => x.clocks.b < 300_000 && x);
  assert.deepEqual([g.status, g.clocks.b, g.players.w.level, g.assisted], ['playing', 240_000, 3, false]);
  boss.send({ t: 'admin', do: 'undo', id });
  await w.until((x) => x.moves.length === 0);
  boss.send({ t: 'admin', do: 'win', id, color: 'b' });
  const end = await w.until((x) => x.status === 'over' && x);
  assert.deepEqual([end.result, end.reason, end.assisted], ['b', 'admin', true]);
  assert.equal((await b.call('games')).stats.total, 0);
});
test('Punkte nur für ernsthafte Partien', async () => {
  const a = await join('Paula');
  const g = (n, extra) => app.accounts.saveGame({ id: `xp${n}${!!extra}`, tc: '5+0', players: { w: { user: a.user.id, name: 'Paula' }, b: { name: 'Gast' } }, moves: Array(n).fill('e2e4'), result: 'w', reason: 'resign', ...extra });
  assert.deepEqual([g(4), g(10), g(12, { assisted: true })], [{}, { w: { xp: 50 } }, {}]);
  assert.equal((await a.call('me')).user.xp, 50);
});
test('Level und manipulierter Fortschritt', () => {
  assert.deepEqual([0, 99, 100, 299, 300, 600, 1e9].map((x) => levelOf(x).level), [1, 1, 2, 2, 3, 4, 50]);
  for (const p of [null, {}, { lessons: 5, puzzles: { solved: 'x' } }, { puzzles: { solved: -9 } }]) assert.equal(progressXp(p), 0);
  assert.equal(progressXp({ lessons: ['a', 'a', 'b'], puzzles: { solved: 2 } }), 70);
});
test('Wertung: nur Konto gegen Konto, Rangliste ohne private Daten', async () => {
  const [a, b] = [await join('Rosa'), await join('Sven')];
  const game = (id, extra) => app.accounts.saveGame({ id, tc: '5+0', players: { w: { user: a.user.id, name: 'Rosa' }, b: { user: b.user.id, name: 'Sven' } }, moves: ['e2e4', 'e7e5'], result: 'w', reason: 'resign', ...extra });
  assert.deepEqual(game('r1'), { w: { rating: 1220, delta: 20 }, b: { rating: 1180, delta: -20 } });
  assert.deepEqual(game('r1'), {}); // dieselbe Partie zählt nicht doppelt
  assert.deepEqual(game('r2', { assisted: true }), {});
  assert.deepEqual(game('r3', { players: { w: { user: a.user.id, name: 'Rosa' }, b: { name: 'Gast' } } }), {});
  const { list } = await browser().call('top');
  assert.deepEqual(list.filter((u) => ['Rosa', 'Sven'].includes(u.name)).map((u) => [u.name, u.rating]), [['Rosa', 1220], ['Sven', 1180]]);
  assert.deepEqual(Object.keys(list[0]).sort(), ['level', 'name', 'rated', 'rating']);
  assert.ok(elo(1200, 2000, 1, 50) > elo(1200, 1200, 1, 50));
  assert.equal(elo(100, 100, 0, 0), 100);
});
test('Reaktionen: feste Auswahl, gebremst', async () => {
  const p = await player(null, 'Tom');
  p.send({ t: 'create', tc: '5+0', color: 'w' });
  const id = await p.until((_, ws) => ws.created);
  p.send({ t: 'open', id });
  await p.until((g) => g);
  const got = [];
  const me = [...app.lobby.clients].find((c) => c.watching === id);
  const send = me.send;
  me.send = (m) => { if (m.t === 'say') got.push(m.n); send(m); };
  for (const n of [99, '<b>', 2, 3]) p.send({ t: 'say', id, n });
  await new Promise((r) => { setTimeout(r, 100); });
  assert.deepEqual(got, [2]);
});
test('Vorrat für den Offline-Betrieb enthält alle Skripte', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../public/js', import.meta.url))) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), f);
});
