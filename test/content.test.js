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
test('190 Computergegner von 100 bis 2000, genau ein Mr Beast', async () => {
  const { BOTS, GROUPS, strength, choose } = await import('../public/js/bots.js');
  assert.equal(BOTS.length, 190);
  assert.deepEqual([BOTS[0].elo, BOTS[189].elo], [100, 2000]);
  assert.equal(new Set(BOTS.map((b) => b.name)).size, 190);
  assert.equal(BOTS.filter((b) => /beast/i.test(b.name)).length, 1);
  assert.ok(BOTS.some((b) => b.name === 'Mr Beast'));
  assert.equal(GROUPS.reduce((n, [, a, z]) => n + BOTS.filter((b) => b.elo >= a && b.elo <= z).length, 0), 190);
  for (let i = 1; i < 190; i++) {
    assert.ok(BOTS[i].elo > BOTS[i - 1].elo);
    assert.ok(strength(BOTS[i].elo).noise < strength(BOTS[i - 1].elo).noise);
  }
  const lines = [{ cp: 30, pv: ['a'] }, { cp: -400, pv: ['b'] }];
  const good = (elo) => Array.from({ length: 2000 }, () => choose(lines, strength(elo).noise)).filter((m) => m === 'a').length;
  assert.ok(good(2000) > 1950 && good(100) < 1500);
  assert.equal(choose([{ mate: 1, pv: ['m'] }, { cp: 900, pv: ['x'] }], 1), 'm');
});
test('docs/ für GitHub Pages ist aktuell', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, readdirSync, statSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const tmp = mkdtempSync(join(tmpdir(), 'schach-'));
  execFileSync(process.execPath, [join(root, 'scripts/build-pages.mjs'), tmp]);
  const files = (d) => readdirSync(d, { recursive: true }).filter((f) => statSync(join(d, f)).isFile()).sort();
  assert.deepEqual(files(join(root, 'docs')), files(tmp));
  for (const f of files(tmp)) assert.ok(readFileSync(join(tmp, f)).equals(readFileSync(join(root, 'docs', f))), `${f} veraltet: npm run build:pages`);
  rmSync(tmp, { recursive: true });
});
