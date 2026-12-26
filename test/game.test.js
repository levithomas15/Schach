import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, FIRST_MOVE_MS, DISCONNECT_MS } from '../server/game.js';

const W = { token: 'geheim-w', name: 'Anna' };
const B = { token: 'geheim-b', name: 'Ben' };
const make = (tc = '3+2') => new Game({ id: 'x', tc, white: W, black: B, now: 0 });
const play = (g, moves, now = 0) => moves.split(' ').forEach((m, i) => assert.ok(g.move(i % 2 ? 'b' : 'w', m, now), m));

test('nur erlaubte Züge der Seite am Zug', () => {
  const g = make();
  assert.equal(g.move('b', 'e7e5', 0), false);
  assert.equal(g.move('w', 'e2e5', 0), false);
  assert.equal(g.move('w', { from: 'e2' }, 0), false);
  assert.equal(g.move('w', 'e2e4', 0), true);
  assert.deepEqual(g.moves, ['e2e4']);
});
test('Matt beendet die Partie', () => {
  const g = make();
  play(g, 'f2f3 e7e5 g2g4 d8h4');
  assert.deepEqual([g.status, g.result, g.reason], ['over', 'b', 'mate']);
  assert.equal(g.move('w', 'a2a3', 0), false);
});
test('Uhr läuft nach je einem Zug, mit Bonus', () => {
  const g = make();
  play(g, 'e2e4 e7e5', 50_000);
  assert.equal(g.clocks.w, 180_000);
  g.move('w', 'g1f3', 60_000);
  assert.equal(g.clocks.w, 172_000);
  assert.equal(g.remaining('b', 61_000), 179_000);
});
test('Zeitüberschreitung verliert, auch beim Zugversuch', () => {
  const g = make();
  play(g, 'e2e4 e7e5');
  assert.equal(g.move('w', 'g1f3', 180_001), false);
  assert.deepEqual([g.result, g.reason, g.clocks.w], ['b', 'time', 0]);
});
test('Zeitüberschreitung ohne Mattmaterial ist remis', () => {
  const g = make();
  play(g, 'e2e4 e7e5');
  g.chess.load('4k3/8/8/8/8/8/4P3/4KQ2 b - - 0 1');
  assert.ok(g.canMate('w'));
  g.chess.load('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  g.tick(200_000);
  assert.deepEqual([g.result, g.reason], ['draw', 'timeMaterial']);
});
test('kein erster Zug: Abbruch', () => {
  const g = make();
  assert.equal(g.tick(FIRST_MOVE_MS - 1), false);
  assert.equal(g.tick(FIRST_MOVE_MS), true);
  assert.deepEqual([g.result, g.reason], [null, 'aborted']);
});
test('Verbindungsabbruch verliert, Rückkehr rettet', () => {
  const g = make('30+0');
  play(g, 'e2e4 e7e5');
  g.setConnected('b', false, 1000);
  g.setConnected('b', true, 2000);
  assert.equal(g.tick(DISCONNECT_MS + 5000), false);
  g.setConnected('b', false, 70_000);
  assert.equal(g.tick(70_000 + DISCONNECT_MS), true);
  assert.deepEqual([g.result, g.reason], ['w', 'disconnect']);
});
test('Remisangebot: eigenes nicht annehmbar, Zug lehnt ab', () => {
  const g = make();
  play(g, 'e2e4 e7e5');
  assert.ok(g.draw('w', 0));
  assert.equal(g.draw('w', 0), false);
  g.move('w', 'g1f3', 0);
  assert.equal(g.drawOffer, 'w');
  g.move('b', 'b8c6', 0);
  assert.equal(g.drawOffer, null);
  g.draw('b', 0); g.draw('w', 0);
  assert.deepEqual([g.result, g.reason], ['draw', 'agreement']);
});
test('dreifache Wiederholung', () => {
  const g = make();
  play(g, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
  assert.equal(g.reason, 'repetition');
});
test('öffentliche Ansicht verrät keine Token', () => {
  assert.ok(!JSON.stringify(make().view('geheim-w', 0)).includes('geheim'));
});
