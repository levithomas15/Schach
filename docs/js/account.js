import { store, watchStore, toast, paintBoard, STATIC } from './util.js';
import { net } from './net.js';
import { KEYS, merge, progressXp, levelOf } from './progress.js';

const PRIVATE = [...KEYS, 'computer', 'analysis', 'name', 'token', 'owner', 'rev', 'dirty'];

async function call(path, body, opts = {}) {
  let res;
  try {
    res = await fetch(`api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...opts } : opts);
  } catch { throw new Error('Keine Verbindung zum Server.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Das hat nicht geklappt.'), { status: res.status, data });
  return data;
}
const local = () => Object.fromEntries(KEYS.map((k) => [k, store.get(k, undefined)]).filter(([, v]) => v !== undefined));

/** Angemeldete Person und Abgleich des Lernfortschritts mit dem Server. */
class Account extends EventTarget {
  user = null;

  constructor() {
    super();
    watchStore((k) => {
      if (this.applying || !KEYS.includes(k)) return;
      this.changes = (this.changes || 0) + 1;
      store.set('dirty', true);
      this.checkLevel();
      if (this.user) { clearTimeout(this.timer); this.timer = setTimeout(() => this.push(), 1200); }
    });
    net.addEventListener('msg', ({ detail: m }) => {
      if (m.t === 'xp') { toast([m.xp ? `+${m.xp} Punkte` : '', m.rating ? `Wertung ${m.rating} (${m.delta >= 0 ? '+' : '−'}${Math.abs(m.delta)})` : ''].filter(Boolean).join(', ')); this.refresh(); }
      if (m.t === 'notice') toast(m.text);
    });
    addEventListener('pagehide', () => { if (this.user && store.get('dirty', false)) this.push({ keepalive: true }); });
  }

  /** Partiepunkte vom Server plus Lernpunkte aus diesem Browser. Gäste bleiben auf Level 1, außer es gibt gar keine Konten. */
  get level() { return levelOf(this.user || STATIC ? (this.user?.xp || 0) + progressXp(local()) : 0); }
  checkLevel(quiet) {
    const { level } = this.level;
    if (!quiet && (this.user || STATIC) && level > this.lastLevel) {
      toast(`Level ${level} erreicht! Schau bei den Figuren und Brettern nach Neuem.`);
      this.dispatchEvent(new Event('change'));
    }
    this.lastLevel = level;
  }
  async refresh() {
    if (STATIC) return;
    const { user } = await call('me').catch(() => ({}));
    if (!user || user.id !== this.user?.id) return;
    this.user = user;
    this.checkLevel();
    this.dispatchEvent(new Event('change'));
  }
  async claim(code) { await call('claim', { code }); await this.refresh(); net.restart(); }
  admin(data) { return call('admin', data); }

  /** Beim Laden der Seite. Ohne Server geht es als Gast weiter. */
  async init() {
    if (STATIC) { this.checkLevel(true); return; }
    try { this.enter(await call('me', null, { signal: AbortSignal.timeout(4000) })); } catch { /* offline */ }
  }

  apply(data) {
    this.applying = true;
    for (const k of KEYS) if (data[k] === undefined) store.del(k); else store.set(k, data[k]);
    this.applying = false;
    paintBoard();
  }

  enter({ user, data, rev }) {
    this.user = user || null;
    if (user) {
      const owner = store.get('owner', null);
      const dirty = store.get('dirty', false);
      // Fortschritt als Gast wandert ins Konto. Reste eines anderen Kontos nie.
      const mine = owner === null ? Object.keys(local()).length > 0 : dirty && owner === user.id;
      this.apply(mine ? merge(data, local()) : data);
      store.set('owner', user.id);
      store.set('rev', rev);
      store.set('dirty', mine);
      if (mine) this.push();
    }
    this.checkLevel(true);
    this.dispatchEvent(new Event('change'));
  }

  async push(opts) {
    if (!this.user || (this.busy && !opts)) return;
    clearTimeout(this.timer);
    const user = this.user.id;
    this.busy = true;
    const seen = this.changes;
    let again = false;
    try {
      const { rev } = await call('progress', { user, rev: store.get('rev', 0), data: local() }, opts);
      if (this.user?.id !== user) return;
      store.set('rev', rev);
      if (seen === this.changes) store.set('dirty', false); else again = true;
    } catch (e) {
      if (this.user?.id !== user) return;
      if (e.status === 409) {
        this.apply(merge(e.data.data, local()));
        store.set('rev', e.data.rev);
        again = true;
      } else if (e.status === 401) {
        this.user = null;
        this.dispatchEvent(new Event('change'));
      } else this.timer = setTimeout(() => this.push(), 30_000);
    } finally { this.busy = false; }
    if (again) this.timer = setTimeout(() => this.push(), 200);
  }

  async start(path, body) {
    const r = await call(path, body);
    this.enter(r);
    net.restart();
    return r;
  }
  register(name, password) { return this.start('register', { name, password }); }
  login(name, password) { return this.start('login', { name, password }); }
  reset(name, code, password) { return this.start('reset', { name, code, password }); }
  password(old, password) { return call('password', { old, password }); }
  games() { return call('games'); }
  top() { return call('top'); }
  get progress() { return local(); }

  async logout() {
    if (store.get('dirty', false)) await this.push();
    await call('logout', {});
    this.leave();
  }
  async remove(password) { await call('delete', { password }); this.leave(); }
  /** Auf gemeinsam genutzten Geräten soll nichts zurückbleiben. */
  leave() {
    clearTimeout(this.timer);
    this.user = null;
    for (const k of PRIVATE) store.del(k);
    paintBoard();
    net.restart();
    this.dispatchEvent(new Event('change'));
  }
}
export const account = new Account();
