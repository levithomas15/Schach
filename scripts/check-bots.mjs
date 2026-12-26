// Misst die Bot-Stärke: Paarungen aus Nachbarstufen und gegen Stockfish mit fester UCI_Elo.
// Aufruf: node scripts/check-bots.mjs [Sekunden]
import { fork } from 'node:child_process';
import { createRequire } from 'node:module';
import { Chess } from 'chess.js';
import { strength, choose } from '../public/js/bots.js';

const LADDER = [100, 400, 700, 1000, 1300, 1600, 2000];
const PAIRS = [...LADDER.slice(1).map((e, i) => [e, LADDER[i]]), [1300, 'sf1400'], [1600, 'sf1600'], [2000, 'sf2000']];

if (process.argv[2] === 'arbeiter') {
  const sf = createRequire(import.meta.url)('stockfish')('lite-single', (l) => read(l));
  let lines = [];
  let done;
  function read(l) {
    const m = l.match(/ depth (\d+).* multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
    if (m && !l.includes('bound')) lines[m[2] - 1] = { [m[3]]: +m[4], pv: m[5].split(' ') };
    if (l.startsWith('bestmove')) done?.({ best: l.split(' ')[1], lines: lines.filter(Boolean) });
  }
  await sf;
  const go = (fen, setup, cmd) => new Promise((ok) => { lines = []; done = ok; for (const s of setup) sf.processCommand(s); sf.processCommand(`position fen ${fen}`); sf.processCommand(cmd); });
  const move = async (who, fen) => {
    if (typeof who === 'string') return (await go(fen, ['setoption name MultiPV value 1', 'setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${who.slice(2)}`], 'go movetime 10')).best;
    const s = strength(who);
    return choose((await go(fen, ['setoption name UCI_LimitStrength value false', 'setoption name MultiPV value 60'], `go depth ${s.depth}`)).lines, s.noise);
  };
  process.on('message', async ({ pair, flip }) => {
    const c = new Chess();
    while (!c.isGameOver() && c.history().length < 110) {
      const first = (c.turn() === 'w') !== flip;
      const u = await move(pair[first ? 0 : 1], c.fen());
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
    let score = 0.5;
    if (c.isCheckmate()) score = (c.turn() === 'b') !== flip ? 1 : 0;
    else if (!c.isGameOver()) { // zu lang: Bewertung entscheidet
      const { lines: [l] } = await go(c.fen(), ['setoption name MultiPV value 1', 'setoption name UCI_LimitStrength value false'], 'go depth 10');
      const v = (l.mate != null ? l.mate * 1000 : l.cp) * (c.turn() === 'w' ? 1 : -1) * (flip ? -1 : 1);
      score = v > 250 ? 1 : v < -250 ? 0 : 0.5;
    }
    process.send(score);
  });
  process.send('bereit');
} else {
  const end = Date.now() + (+process.argv[2] || 55) * 1000;
  const res = PAIRS.map(() => []);
  let next = 0;
  await Promise.all([1, 2, 3, 4].map(() => new Promise((ok) => {
    const w = fork(new URL(import.meta.url), ['arbeiter'], { silent: false });
    let k;
    w.on('message', (m) => {
      if (m !== 'bereit') res[k].push(m);
      if (Date.now() > end) { w.kill(); ok(); return; }
      k = next++ % PAIRS.length;
      w.send({ pair: PAIRS[k], flip: Math.floor((next - 1) / PAIRS.length) % 2 === 1 });
    });
  })));
  PAIRS.forEach(([a, b], i) => {
    const n = res[i].length;
    const p = Math.min(1 - 0.5 / n, Math.max(0.5 / n, res[i].reduce((x, y) => x + y, 0) / n));
    console.log(`${a} gegen ${b}: ${(p * 100).toFixed(0)} % aus ${n}, gemessen ${Math.round(400 * Math.log10(p / (1 - p)))}, Ziel ${a - (typeof b === 'string' ? +b.slice(2) : b)}`);
  });
}
