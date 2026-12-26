// Lernfortschritt, der mit dem Konto wandert, und wie zwei Stände zusammengeführt werden.
export const KEYS = ['lessons', 'openings', 'puzzles', 'review', 'sprint', 'coords', 'today'];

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
  const [ta, tb] = [a.today, b.today];
  if (ta || tb) out.today = !tb || (ta && (ta.day > tb.day || (ta.day === tb.day && ta.n >= tb.n))) ? ta : tb;
  return out;
}
