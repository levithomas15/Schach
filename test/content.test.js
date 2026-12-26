import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { LESSONS } from '../public/js/lessons.js';
import { OPENINGS, TRAPS } from '../public/js/openings.js';

const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

/** Kürzester Weg, der alle Sterne einsammelt (Weiß zieht immer). */
function solve(fen, stars) {
  let front = [[fen, stars]];
  const seen = new Set();
  for (let depth = 1; depth <= 12 && front.length; depth++) {
    const next = [];
    for (const [f, left] of front) {
      const c = new Chess(f, { skipValidation: true });
      for (const m of c.moves({ verbose: true })) {
        const rest = left.filter((s) => s !== m.to);
        if (!rest.length) return depth;
        const nf = m.after.replace(' b ', ' w ').replace(/ [a-h][36] /, ' - ');
        const key = nf.split(' ')[0] + rest;
        if (!seen.has(key)) { seen.add(key); next.push([nf, rest]); }
      }
    }
    front = next;
  }
  return null;
}
for (const l of LESSONS) {
  test(`Lektion ${l.key}`, () => {
    for (const st of l.steps) {
      if (st.type === 'stars') { assert.ok(solve(st.fen, st.stars), `${st.fen} unlösbar`); continue; }
      const c = new Chess(st.fen, { skipValidation: st.fen.includes('PNBRQ3') });
      if (st.type !== 'move') continue;
      assert.ok(st.hint && st.done);
      const legal = c.moves({ verbose: true });
      if (st.accept === 'mate') assert.ok(legal.some((m) => new Chess(m.after).isCheckmate()), `${st.fen} kein Matt`);
      else if (st.accept !== 'any') {
        for (const u of st.accept) assert.ok(legal.some((m) => m.lan === u), `${u} in ${st.fen}`);
        c.move(mv(st.accept[0]));
        for (const u of st.then || []) c.move(mv(u));
      }
    }
  });
}
test('Eröffnungen sind spielbar, Notizen passen', () => {
  for (const o of [...OPENINGS, ...TRAPS]) {
    const c = new Chess();
    const line = o.line.split(' ');
    for (const m of line) c.move(m);
    if (o.level.startsWith('Matt in')) assert.equal(o.level, `Matt in ${Math.ceil(line.length / 2)} Zügen`);
    assert.equal(c.isCheckmate(), o.level.startsWith('Matt in'), o.id);
    for (const k of Object.keys(o.notes)) assert.ok(+k < line.length, o.id);
  }
});
test('Taktikaufgaben sind regelkonform', () => {
  const list = JSON.parse(readFileSync(new URL('../public/data/puzzles.json', import.meta.url)));
  assert.ok(list.length > 1000);
  assert.equal(new Set(list.map((p) => p[0])).size, list.length);
  for (const [id, fen, moves] of list) {
    const c = new Chess(fen);
    const m = moves.split(' ');
    assert.equal(m.length % 2, 0, id);
    for (const u of m) c.move(mv(u));
  }
});
