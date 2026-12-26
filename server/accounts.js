import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { KEYS as PROGRESS_KEYS, progressXp, levelOf, elo, GAME_XP } from '../public/js/progress.js';

const scrypt = promisify(scryptCb);
const COST = { N: 16384, r: 8, p: 5 };
export const SESSION_MS = 60 * 864e5;
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Fehler, dessen Text die Person sehen darf. */
export class Refused extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const sha = (s) => createHash('sha256').update(s).digest('hex');
const nameKey = (n) => n.normalize('NFC').toLowerCase();
const newCode = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => CODE_ABC[randomInt(32)]).join('')).join('-');
const cleanCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFC'), salt, 32, COST);
  return `${salt.toString('base64')}:${key.toString('base64')}`;
}
async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'base64'));
  return timingSafeEqual(await scrypt(password.normalize('NFC'), salt, 32, COST), key);
}
const DUMMY = await hashPassword(randomBytes(16).toString('hex'));

function validName(name) {
  const n = typeof name === 'string' ? name.trim().normalize('NFC') : '';
  if (!/^[a-zäöüß0-9_-]{3,20}$/i.test(n)) throw new Refused('Der Name braucht 3 bis 20 Zeichen: Buchstaben, Ziffern, _ oder -.');
  return n;
}
function validPassword(password, name) {
  if (typeof password !== 'string' || password.length < 8) throw new Refused('Das Passwort braucht mindestens 8 Zeichen.');
  if (password.length > 200) throw new Refused('Das Passwort ist zu lang.');
  if (nameKey(password).includes(nameKey(name)) || /^(.)\1+$|^(12345678|passwor[dt]|qwertz|qwerty|schach)\d*!?$/i.test(password)) {
    throw new Refused('Dieses Passwort ist zu leicht zu erraten.');
  }
  return password;
}

export class Accounts {
  constructor(file = ':memory:') {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL, code TEXT NOT NULL, created INTEGER NOT NULL,
        progress TEXT NOT NULL DEFAULT '{}', rev INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY, w INTEGER REFERENCES users(id) ON DELETE SET NULL, b INTEGER REFERENCES users(id) ON DELETE SET NULL,
        w_name TEXT NOT NULL, b_name TEXT NOT NULL, tc TEXT NOT NULL, moves TEXT NOT NULL,
        result TEXT NOT NULL, reason TEXT NOT NULL, played INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS games_w ON games(w, played);
      CREATE INDEX IF NOT EXISTS games_b ON games(b, played);
    `);
    // Spalten, die ältere Datenbanken noch nicht haben.
    const have = new Set(this.db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
    for (const [c, v] of [['xp', 0], ['admin', 0], ['rating', 1200], ['rated', 0]]) if (!have.has(c)) this.db.exec(`ALTER TABLE users ADD COLUMN ${c} INTEGER NOT NULL DEFAULT ${v}`);
    this.statements = new Map();
    this.cleanup();
  }

  q(sql) {
    if (!this.statements.has(sql)) this.statements.set(sql, this.db.prepare(sql));
    return this.statements.get(sql);
  }
  close() { this.db.close(); }
  cleanup(now = Date.now()) { this.q('DELETE FROM sessions WHERE expires < ?').run(now); }
  byName(name) { return typeof name === 'string' ? this.q('SELECT * FROM users WHERE name_key = ?').get(nameKey(name.trim())) : undefined; }

  async register(name, password) {
    const n = validName(name);
    validPassword(password, n);
    const taken = () => new Refused('Dieser Name ist schon vergeben.', 409);
    if (this.byName(n)) throw taken();
    const code = newCode();
    const hash = await hashPassword(password);
    // Der Name kann während des Hashens vergeben worden sein.
    const { changes, lastInsertRowid } = this.q('INSERT INTO users (name, name_key, password, code, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .run(n, nameKey(n), hash, sha(cleanCode(code)), Date.now());
    if (!changes) throw taken();
    return { user: { id: Number(lastInsertRowid), name: n }, code };
  }

  async login(name, password) {
    const row = this.byName(name);
    const ok = typeof password === 'string' && password.length <= 200 && (await checkPassword(password, row?.password ?? DUMMY));
    if (!row || !ok) throw new Refused('Name oder Passwort stimmt nicht.', 401);
    return { id: row.id, name: row.name };
  }

  async reset(name, code, password) {
    const row = this.byName(name);
    const given = Buffer.from(sha(cleanCode(code)));
    if (!row || !timingSafeEqual(given, Buffer.from(row.code))) throw new Refused('Name oder Wiederherstellungscode stimmt nicht.', 401);
    validPassword(password, row.name);
    const next = newCode();
    const hash = await hashPassword(password);
    // Der alte Code gilt nur einmal, auch bei gleichzeitigen Anfragen.
    const { changes } = this.q('UPDATE users SET password = ?, code = ? WHERE id = ? AND code = ?').run(hash, sha(cleanCode(next)), row.id, row.code);
    if (!changes) throw new Refused('Name oder Wiederherstellungscode stimmt nicht.', 401);
    this.q('DELETE FROM sessions WHERE user = ?').run(row.id);
    return { user: { id: row.id, name: row.name }, code: next };
  }

  async changePassword(user, old, password) {
    await this.confirm(user, old);
    validPassword(password, user.name);
    this.q('UPDATE users SET password = ? WHERE id = ?').run(await hashPassword(password), user.id);
    this.q('DELETE FROM sessions WHERE user = ?').run(user.id);
  }

  /** Löscht Konto, Sitzungen und Fortschritt. Partien bleiben der Gegenseite ohne Namen erhalten. */
  async remove(user, password) {
    await this.confirm(user, password);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const c of ['w', 'b']) this.q(`UPDATE games SET ${c}_name = 'Gelöschtes Konto' WHERE ${c} = ?`).run(user.id);
      this.q('DELETE FROM users WHERE id = ?').run(user.id);
      // Partien ohne verbliebenes Konto braucht niemand mehr.
      this.q('DELETE FROM games WHERE w IS NULL AND b IS NULL').run();
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  async confirm(user, password) {
    const row = this.q('SELECT password FROM users WHERE id = ?').get(user.id);
    if (!row || typeof password !== 'string' || password.length > 200 || !(await checkPassword(password, row.password))) {
      throw new Refused('Das Passwort stimmt nicht.', 403);
    }
  }

  /** In der Datenbank steht nur der Hash, ein Leck verrät also keine gültigen Sitzungen. */
  openSession(user, now = Date.now()) {
    const token = randomBytes(32).toString('base64url');
    this.q('INSERT INTO sessions (hash, user, expires) VALUES (?, ?, ?)').run(sha(token), user.id, now + SESSION_MS);
    return token;
  }
  session(token, now = Date.now()) {
    if (!token) return null;
    const row = this.q('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ?').get(sha(token), now);
    return row ? { id: row.id, name: row.name } : null;
  }
  closeSession(token) { if (token) this.q('DELETE FROM sessions WHERE hash = ?').run(sha(token)); }

  progress(user) {
    const row = this.q('SELECT progress, rev FROM users WHERE id = ?').get(user.id);
    return { rev: row.rev, data: JSON.parse(row.progress) };
  }
  /** Speichert nur auf dem bekannten Stand; sonst hat ein anderes Gerät inzwischen gespeichert. */
  saveProgress(user, rev, data) {
    if (!Number.isInteger(rev) || !data || typeof data !== 'object' || Array.isArray(data)) throw new Refused('Ungültige Daten.');
    const clean = Object.fromEntries(PROGRESS_KEYS.filter((k) => Object.hasOwn(data, k)).map((k) => [k, data[k]]));
    const { changes } = this.q('UPDATE users SET progress = ?, rev = rev + 1 WHERE id = ? AND rev = ?').run(JSON.stringify(clean), user.id, rev);
    return changes ? { ok: true, rev: rev + 1 } : { ok: false, ...this.progress(user) };
  }

  profile(user) {
    const r = this.q('SELECT id, name, xp, admin, rating FROM users WHERE id = ?').get(user.id);
    return { id: r.id, name: r.name, xp: r.xp, admin: !!r.admin, rating: r.rating };
  }
  /** Level und Wertung zur Anzeige in einer Partie. */
  standing(id) {
    const r = this.q('SELECT xp, progress, rating FROM users WHERE id = ?').get(id ?? null);
    return r ? { level: levelOf(r.xp + progressXp(JSON.parse(r.progress))).level, rating: r.rating } : null;
  }
  top() {
    return this.q('SELECT name, rating, rated, xp, progress FROM users WHERE rated > 0 ORDER BY rating DESC, rated DESC LIMIT 50').all()
      .map((r) => ({ name: r.name, rating: r.rating, rated: r.rated, level: levelOf(r.xp + progressXp(JSON.parse(r.progress))).level }));
  }
  isAdmin(id) { return !!this.q('SELECT admin FROM users WHERE id = ?').get(id ?? null)?.admin; }
  makeAdmin(id) { this.q('UPDATE users SET admin = 1 WHERE id = ?').run(id); }
  addXp(id, xp) { return !!this.q('UPDATE users SET xp = max(0, min(10000000, xp + ?)) WHERE id = ?').run(xp, id).changes; }
  findUsers(q) {
    return this.q("SELECT id, name, admin, xp, progress FROM users WHERE instr(name_key, ?) OR ? = '' ORDER BY id DESC LIMIT 20").all(nameKey(q), q).map((r) => {
      const xp = r.xp + progressXp(JSON.parse(r.progress));
      return { id: r.id, name: r.name, admin: !!r.admin, xp, level: levelOf(xp).level };
    });
  }

  /** Speichert eine beendete Partie. Rückgabe: Punkte und Wertung je Farbe, nur für Konten. */
  saveGame(g) {
    const [w, b] = [g.players.w.user ?? null, g.players.b.user ?? null];
    if (g.assisted || (w == null && b == null)) return {};
    // Unterabfragen: Ein inzwischen gelöschtes Konto wird zu NULL.
    const { changes } = this.q(`INSERT INTO games (id, w, b, w_name, b_name, tc, moves, result, reason, played)
      VALUES (?, (SELECT id FROM users WHERE id = ?), (SELECT id FROM users WHERE id = ?), ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      .run(g.id, w, b, g.players.w.name, g.players.b.name, g.tc, g.moves.join(' '), g.result, g.reason, Date.now());
    if (!changes) return {};
    const gained = {};
    if (g.moves.length >= GAME_XP.minMoves) {
      for (const [c, id] of [['w', w], ['b', b]]) {
        const xp = g.result === 'draw' ? GAME_XP.draw : g.result === c ? GAME_XP.win : GAME_XP.loss;
        if (id != null && this.addXp(id, xp)) gained[c] = { xp };
      }
    }
    // Gewertet wird nur Konto gegen Konto, aber jede Länge: Sonst könnte man Niederlagen durch frühes Aufgeben umgehen.
    const get = (id) => this.q('SELECT rating, rated FROM users WHERE id = ?').get(id ?? null);
    const [rw, rb] = [get(w), get(b)];
    if (rw && rb && w !== b) {
      const score = g.result === 'draw' ? 0.5 : g.result === 'w' ? 1 : 0;
      for (const [c, id, me, foe, s] of [['w', w, rw, rb, score], ['b', b, rb, rw, 1 - score]]) {
        const rating = elo(me.rating, foe.rating, s, me.rated);
        this.q('UPDATE users SET rating = ?, rated = rated + 1 WHERE id = ?').run(rating, id);
        gained[c] = { ...gained[c], rating, delta: rating - me.rating };
      }
    }
    return gained;
  }
  games(user) {
    const list = this.q('SELECT * FROM games WHERE w = ?1 OR b = ?1 ORDER BY played DESC LIMIT 30').all(user.id).map((r) => ({
      id: r.id, you: r.w === user.id ? 'w' : 'b', w: r.w_name, b: r.b_name, tc: r.tc, moves: r.moves.split(' '), result: r.result, reason: r.reason, played: r.played,
    }));
    const s = this.q(`SELECT count(*) AS total, coalesce(sum((w = ?1 AND result = 'w') OR (b = ?1 AND result = 'b')), 0) AS won,
      coalesce(sum(result = 'draw'), 0) AS drawn FROM games WHERE w = ?1 OR b = ?1`).get(user.id);
    return { list, stats: { total: s.total, won: s.won, drawn: s.drawn, lost: s.total - s.won - s.drawn } };
  }
}
