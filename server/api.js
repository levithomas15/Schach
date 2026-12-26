import { createHash, timingSafeEqual } from 'node:crypto';
import { Refused, SESSION_MS } from './accounts.js';

const COOKIE = 'schach_sid';
const MAX_BODY = 200_000;
const MINUTE = 60_000;
export const LIMITS = { register: 10, login: 30, name: 10, write: 120 };

export function sessionToken(req) {
  return (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`))?.[1] ?? null;
}
/** Schutz vor fremden Seiten, zusätzlich zu SameSite. */
export function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  if (!req.headers.origin) return true; // kein Browser
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

class Limiter {
  constructor() { this.map = new Map(); }
  hit(key, max, ms, now = Date.now()) {
    let e = this.map.get(key);
    if (!e || e.until <= now) this.map.set(key, e = { n: 0, until: now + ms });
    if (++e.n > max) throw new Refused('Zu viele Versuche. Warte ein paar Minuten.', 429);
  }
  clear(key) { this.map.delete(key); }
  sweep(now = Date.now()) { for (const [k, e] of this.map) if (e.until <= now) this.map.delete(k); }
}

async function readJson(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Refused('JSON erwartet.', 415);
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Refused('Zu groß.', 413);
    parts.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(parts).toString()); } catch { /* unten */ }
  if (!body || typeof body !== 'object') throw new Refused('Ungültige Anfrage.');
  return body;
}

export function createApi(accounts, { trustProxy = false, limits = LIMITS, adminCode = '' } = {}) {
  const limiter = new Limiter();
  const ipOf = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const cookie = (req, token) => {
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
    return `${COOKIE}=${token || ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_MS / 1000 : 0}${secure ? '; Secure' : ''}`;
  };
  const nameOf = (b) => String(b.name ?? '').trim().toLowerCase().slice(0, 40);
  const state = (user) => ({ user: user && accounts.profile(user), ...(user && accounts.progress(user)) });
  /** Bremst das Raten je Adresse und je Name von dieser Adresse. */
  const guard = (req, b) => {
    const ip = ipOf(req);
    const key = `n:${ip}:${nameOf(b)}`;
    limiter.hit(`l:${ip}`, limits.login, 15 * MINUTE);
    limiter.hit(key, limits.name, 15 * MINUTE);
    return () => limiter.clear(key);
  };

  const GET = {
    me: (req, user) => ({ body: state(user) }),
    top: () => ({ body: { list: accounts.top() } }),
    games: (req, user) => ({ body: accounts.games(user) }),
  };
  const POST = {
    async register(req, user, b) {
      limiter.hit(`r:${ipOf(req)}`, limits.register, 60 * MINUTE);
      const r = await accounts.register(b.name, b.password);
      return { token: accounts.openSession(r.user), body: { ...state(r.user), code: r.code } };
    },
    async login(req, user, b) {
      const ok = guard(req, b);
      const u = await accounts.login(b.name, b.password);
      ok();
      return { token: accounts.openSession(u), body: state(u) };
    },
    async reset(req, user, b) {
      const ok = guard(req, b);
      const r = await accounts.reset(b.name, b.code, b.password);
      ok();
      return { token: accounts.openSession(r.user), body: { ...state(r.user), code: r.code } };
    },
    async logout(req) {
      accounts.closeSession(sessionToken(req));
      return { token: '', body: {} };
    },
    async progress(req, user, b) {
      // Im selben Browser könnte inzwischen ein anderes Konto angemeldet sein.
      if (b.user !== user.id) throw new Refused('Anderes Konto.', 401);
      limiter.hit(`w:${user.id}`, limits.write, MINUTE);
      const { ok, ...r } = accounts.saveProgress(user, b.rev, b.data);
      return { status: ok ? 200 : 409, body: r };
    },
    async claim(req, user, b) {
      limiter.hit(`c:${ipOf(req)}`, limits.name, 15 * MINUTE);
      const digest = (s) => createHash('sha256').update(String(s).trim()).digest();
      if (!adminCode || !timingSafeEqual(digest(b.code), digest(adminCode))) throw new Refused('Der Code stimmt nicht.', 403);
      accounts.makeAdmin(user.id);
      return { body: {} };
    },
    async admin(req, user, b) {
      if (!accounts.isAdmin(user.id)) throw new Refused('Nur für Admins.', 403);
      if (b.do === 'users') return { body: { users: accounts.findUsers(String(b.q ?? '').trim().slice(0, 20)) } };
      if (b.do === 'xp' && Number.isInteger(b.user) && Number.isInteger(b.xp) && Math.abs(b.xp) <= 100_000) return { body: { ok: accounts.addXp(b.user, b.xp) } };
      throw new Refused('Ungültige Anfrage.');
    },
    async password(req, user, b) {
      const ok = guard(req, user);
      await accounts.changePassword(user, b.old, b.password);
      ok();
      return { token: accounts.openSession(user), body: {} };
    },
    async delete(req, user, b) {
      const ok = guard(req, user);
      await accounts.remove(user, b.password);
      ok();
      return { token: '', body: {} };
    },
  };
  const NEEDS_LOGIN = new Set(['games', 'progress', 'password', 'delete', 'claim', 'admin']);

  async function handle(req, res, headers) {
    const send = (status, body, extra = {}) => res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }).end(JSON.stringify(body));
    try {
      const name = req.url.split('?')[0].slice('/api/'.length);
      const table = req.method === 'GET' ? GET : req.method === 'POST' ? POST : {};
      if (!Object.hasOwn(table, name)) throw new Refused('Nicht gefunden.', 404);
      if (req.method === 'POST' && !sameOrigin(req)) throw new Refused('Nicht erlaubt.', 403);
      const user = accounts.session(sessionToken(req));
      if (NEEDS_LOGIN.has(name) && !user) throw new Refused('Bitte melde dich an.', 401);
      const r = await table[name](req, user, req.method === 'POST' ? await readJson(req) : null);
      send(r.status || 200, r.body, r.token != null ? { 'Set-Cookie': cookie(req, r.token) } : {});
    } catch (e) {
      if (!(e instanceof Refused)) console.error(e);
      if (!res.headersSent) send(e instanceof Refused ? e.status : 500, { error: e instanceof Refused ? e.message : 'Auf dem Server ist etwas schiefgegangen.' }, e.status === 413 ? { Connection: 'close' } : {});
    }
  }
  return { handle, sweep: () => { limiter.sweep(); accounts.cleanup(); } };
}
