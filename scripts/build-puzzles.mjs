// Wählt aus der Lichess-Aufgabendatenbank (CC0) eine ausgewogene Sammlung aus.
// Aufruf: zstdcat lichess_db_puzzle.csv.zst | node scripts/build-puzzles.mjs
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece',
  'backRankMate', 'deflection', 'attraction', 'sacrifice', 'promotion', 'trappedPiece', 'endgame'];
const BANDS = [[0, 800], [800, 1100], [1100, 1400], [1400, 1700], [1700, 2000], [2000, 2700]];
const PER_CELL = 16;
const cells = new Map();
const picked = [];

for await (const line of createInterface({ input: process.stdin })) {
  const [id, fen, moves, rating, dev, pop, plays, tags] = line.split(',');
  const r = +rating;
  if (!r || +dev > 90 || +pop < 90 || +plays < 800) continue;
  const list = tags.split(' ').filter((t) => THEMES.includes(t));
  const band = BANDS.findIndex(([a, b]) => r >= a && r < b);
  if (band < 0 || !list.length) continue;
  const theme = list.find((t) => (cells.get(t + band) || 0) < PER_CELL);
  if (!theme) continue;
  // Alle Züge müssen regelkonform sein.
  try {
    const c = new Chess(fen);
    for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    if (list.some((t) => t.startsWith('mateIn')) && !c.isCheckmate()) continue;
  } catch { continue; }
  cells.set(theme + band, (cells.get(theme + band) || 0) + 1);
  picked.push([id, fen, moves, r, list.join(' ')]);
  if (picked.length >= THEMES.length * BANDS.length * PER_CELL) break;
}
picked.sort((a, b) => a[3] - b[3]);
writeFileSync(new URL('../public/data/puzzles.json', import.meta.url), '[\n' + picked.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n');
console.log(picked.length, 'Aufgaben');
console.log(THEMES.map((t) => t + ':' + picked.filter((p) => p[4].split(' ').includes(t)).length).join(' '));
