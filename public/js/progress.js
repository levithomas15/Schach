// Lernfortschritt, der mit dem Konto wandert, und wie zwei Stände zusammengeführt werden.
export const KEYS = ['lessons', 'openings', 'puzzles', 'review', 'sprint', 'coords', 'today', 'design'];

const union = (a = [], b = []) => [...new Set([...a, ...b])];

/** Verliert nichts: Mengen vereinigen, Rekorde maximieren, bei der Wertung gewinnt der längere Verlauf. */
export function merge(a, b) {
  const out = { lessons: union(a.lessons, b.lessons), openings: union(a.openings, b.openings) };
  for (const k of ['sprint', 'coords']) out[k] = Math.max(a[k] || 0, b[k] || 0);
  const [pa, pb] = [a.puzzles, b.puzzles];
  if (pa || pb) {
    const main = (pb?.tried || 0) > (pa?.tried || 0) || !pa ? pb : pa;
    out.puzzles = { ...main, recent: union(pa?.recent, pb?.recent).slice(-600) };
  }
  out.review = { ...a.review };
  for (const [id, r] of Object.entries(b.review || {})) if (!out.review[id] || r.box < out.review[id].box) out.review[id] = r;
  if (a.design || b.design) out.design = b.design || a.design;
  const [ta, tb] = [a.today, b.today];
  if (ta || tb) out.today = !tb || (ta && (ta.day > tb.day || (ta.day === tb.day && ta.n >= tb.n))) ? ta : tb;
  return out;
}

export const MAX_LEVEL = 50;
const count = (a, max) => (Array.isArray(a) ? Math.min(new Set(a).size, max) : 0);
/** Erfahrung aus dem Lernfortschritt. Gedeckelt, weil der Browser diese Daten liefert. */
export function progressXp(p) {
  const solved = Number.isFinite(p?.puzzles?.solved) ? Math.max(0, Math.min(p.puzzles.solved, 20000)) : 0;
  return count(p?.lessons, 60) * 30 + count(p?.openings, 40) * 20 + Math.floor(solved) * 5;
}
/** Level n beginnt bei 50 * n * (n - 1) Punkten: 0, 100, 300, 600, 1000 ... */
export function levelOf(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= 50 * level * (level + 1)) level++;
  const from = 50 * level * (level - 1);
  return { level, xp, into: xp - from, need: level * 100 };
}
/** Punkte für eine Online-Partie. Sehr kurze Partien zählen nicht. */
export const GAME_XP = { win: 50, draw: 25, loss: 15, minMoves: 10 };
