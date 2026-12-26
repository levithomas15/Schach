// Prüft mit Stockfish, ob die verlangten Züge in den Lektionen wirklich gut sind.
import { createRequire } from 'node:module';
import { LESSONS } from '../public/js/lessons.js';
const require = createRequire(import.meta.url);
let on;
const sf = require('stockfish')('lite-single', (l) => on?.(l));
const evalMove = (fen, moves = '') => new Promise((ok) => {
  let s;
  on = (l) => { const m = l.match(/ score (cp|mate) (-?\d+)/); if (m) s = m[1] === 'mate' ? Math.sign(+m[2] || 1) * 10000 : +m[2]; if (l.startsWith('bestmove')) ok([s, l.split(' ')[1]]); };
  sf.processCommand(`position fen ${fen}`);
  sf.processCommand(`go depth 14${moves && ` searchmoves ${moves}`}`);
});
await sf;
let bad = 0;
for (const l of LESSONS) for (const st of l.steps) {
  if (st.type !== 'move' || !Array.isArray(st.accept)) continue;
  const [top, best] = await evalMove(st.fen);
  for (const u of st.accept) {
    const [v] = await evalMove(st.fen, u);
    const ok = v >= top - 80;
    if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'PRÜFEN', l.key, u, v, 'bester', best, top);
  }
}
sf.terminate?.();
process.exit(bad ? 1 : 0);
