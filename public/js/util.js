import { SETS, BOARDS } from './designs.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}
/** Gewählter Figurensatz und gewähltes Brett. */
export function design() {
  const d = store.get('design', null) || {};
  return { set: Object.hasOwn(SETS, d.set) ? d.set : 'staunton', board: Object.hasOwn(BOARDS, d.board) ? d.board : 'blau' };
}
export function paintBoard() {
  const b = BOARDS[design().board];
  document.documentElement.style.setProperty('--sq-l', b.light);
  document.documentElement.style.setProperty('--sq-d', b.dark);
}
export function setDesign(d) { store.set('design', d); paintBoard(); }
export const piece = (code, cls = '', set = design().set) => {
  const file = SETS[set].sprite;
  return s('svg', { viewBox: file ? '0 0 40 40' : '0 0 100 100', class: `piece ${cls}`, 'aria-hidden': 'true' }, s('use', { href: file ? `${file}#${code}` : `#${set}-${code}` }));
};
let toasts;
/** Kurze Meldung am oberen Rand, auch für Vorlesehilfen. */
export function toast(text) {
  if (!toasts) document.body.append(toasts = h('div', { class: 'toasts', role: 'status' }));
  const el = h('p', {}, text);
  toasts.append(el);
  setTimeout(() => el.remove(), 6000);
}

const LETTERS = { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' };
/** Englische in deutsche Notation: Nf3 -> Sf3 */
export const san = (m) => m.replace(/[KQRBN]/g, (x) => LETTERS[x]);
export const uci = (m) => m.from + m.to + (m.promotion || '');
export const parseUci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const clock = (ms) => {
  if (ms < 10_000) return `0:0${(Math.floor(ms / 100) / 10).toFixed(1)}`;
  const t = Math.floor(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Fassung ohne Server, zum Beispiel auf GitHub Pages: kein Online-Spiel, keine Konten. */
export const STATIC = document.documentElement.hasAttribute('data-static');
const KEY = 'schach.';
const watchers = [];
export const watchStore = (fn) => watchers.push(fn);
export const store = {
  get(k, fallback) {
    try { const v = localStorage.getItem(KEY + k); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* privater Modus */ }
    watchers.forEach((f) => f(k));
  },
  del(k) { try { localStorage.removeItem(KEY + k); } catch { /* egal */ } },
};
export function token() {
  let t = store.get('token');
  if (!t) {
    t = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    store.set('token', t);
  }
  return t;
}
/** Wechselt den Inhalt einer Ansicht und beginnt wieder oben, sonst bliebe das Handy mitten im Neuen stehen. */
export const swap = (root, ...kids) => { root.replaceChildren(...kids); scrollTo(0, 0); };
/** Reicht eine Partie an die Analyse weiter. */
export function analyse(pgn, flip) {
  store.set('analysis', { pgn, flip });
  location.hash = '#/analyse';
}
export const THEMES = {
  mateIn1: 'Matt in 1', mateIn2: 'Matt in 2', mateIn3: 'Matt in 3', fork: 'Gabel', pin: 'Fesselung', skewer: 'Spieß',
  discoveredAttack: 'Abzugsangriff', hangingPiece: 'Ungedeckte Figur', backRankMate: 'Grundreihenmatt', deflection: 'Ablenkung',
  attraction: 'Hinlenkung', sacrifice: 'Opfer', promotion: 'Umwandlung', trappedPiece: 'Gefangene Figur', endgame: 'Endspiel',
};
let puzzles;
export const loadPuzzles = () => (puzzles ??= fetch('data/puzzles.json').then((r) => {
  if (!r.ok) throw new Error('Aufgaben nicht geladen');
  return r.json();
}).then((a) => a.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(' '), rating, themes: themes.split(' ') })))
  .catch((e) => { puzzles = null; throw e; }));

/** Laufende Nummer des lokalen Kalendertags. */
export const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };

/**
 * Wiederholung mit wachsendem Abstand: Eine verpatzte Aufgabe kommt nach 1, 3, 7 und 21 Tagen wieder.
 * Wer sie jedes Mal löst, hat sie gelernt; ein Fehler setzt sie auf den Anfang zurück.
 */
const GAPS = [1, 3, 7, 21];
export const review = {
  all: () => store.get('review', {}),
  due() { const now = today(); return Object.entries(this.all()).filter(([, r]) => r.due <= now).map(([id]) => id); },
  record(id, ok) {
    const all = this.all();
    if (!ok) all[id] = { box: 0, due: today() + GAPS[0] };
    else if (all[id] && all[id].due <= today()) {
      const box = all[id].box + 1;
      if (box >= GAPS.length) delete all[id];
      else all[id] = { box, due: today() + GAPS[box] };
    }
    store.set('review', all);
  },
};
/** Vermerkt, dass heute geübt wurde, und zählt Tage in Folge. */
export function touchDay() {
  const d = store.get('days', { last: 0, streak: 0, best: 0 });
  const now = today();
  if (d.last === now) return;
  const streak = d.last === now - 1 ? d.streak + 1 : 1;
  store.set('days', { last: now, streak, best: Math.max(d.best, streak) });
}
export const streak = () => { const d = store.get('days', {}); return d.last >= today() - 1 ? d.streak : 0; };
/** Kleines Feuerwerk aus Brettfeldern. */
export function celebrate() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const box = h('div', { class: 'party', 'aria-hidden': 'true' }, ...Array.from({ length: 44 }, (_, i) => h('i', {
    style: `--x:${Math.random() * 100}vw;--d:${(Math.random() * 0.5).toFixed(2)}s;--r:${Math.round(Math.random() * 900 - 450)}deg;--s:${8 + Math.round(Math.random() * 12)}px;background:${['#ffd02e', '#1f3fb5', '#e8382a', '#7b93de'][i % 4]}` })));
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
}
export const DAILY = 10;
export const todayCount = () => { const t = store.get('today', {}); return t.day === today() ? t.n : 0; };
export const countToday = () => { store.set('today', { day: today(), n: todayCount() + 1 }); touchDay(); };
