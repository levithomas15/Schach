import { Chess } from '../vendor/chess.js';
import { engine } from './engine.js';
import { GameTable } from './table.js';
import { h, s, san, store, parseUci } from './util.js';

/** Bewertung in Bauerneinheiten aus Sicht von Weiß; Matt als große Zahl. */
const white = (line, turn) => {
  const v = line.mate != null ? Math.sign(line.mate || -1) * (10000 - Math.abs(line.mate)) : line.cp;
  return turn === 'w' ? v : -v;
};
const label = (cp) => (Math.abs(cp) > 9000 ? (Math.abs(cp) === 10000 ? 'Matt' : `${cp < 0 ? '−' : ''}M${10000 - Math.abs(cp)}`) : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1).replace('.', ',')}`);
/** Gewinnaussicht 0..100, Formel wie bei Lichess. */
const chance = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

export default function analysis(root) {
  const seed = store.get('analysis', null);
  let alive = true;
  let on = true;
  let reviewing = false;
  let evals = [];
  let seq = 0;
  let ready = false;

  const table = new GameTable({ onMove: (_, u) => {
    // Ein anderer Zug mitten in der Partie ersetzt die Fortsetzung.
    const kept = table.moves.slice(0, table.ply).map((m) => m.uci);
    if (table.moves[table.ply]?.uci === u) { table.show(table.ply + 1); return; }
    setMoves([...kept, u]);
  }, onShow: () => { if (ready) { table.board.set({ movable: 'both' }); update(); } } });

  const fill = h('i');
  const score = h('span', {}, '0,0');
  const bar = h('div', { class: 'evalbar', role: 'img' }, fill);
  const lines = h('ol', { class: 'lines' });
  const graph = s('svg', { class: 'graph', viewBox: '0 0 100 40', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Verlauf der Bewertung' });
  const summary = h('div', { class: 'summary', role: 'status' });
  const review = h('button', { class: 'main', onclick: () => (reviewing ? stopReview() : runReview()) }, 'Partie bewerten');
  const toggle = h('button', { class: 'second', onclick: () => { on = !on; toggle.textContent = on ? 'Engine aus' : 'Engine an'; update(); } }, 'Engine aus');
  const input = h('textarea', { id: 'pgn', rows: 4, spellcheck: 'false', placeholder: '1. e4 e5 2. Nf3 …' });
  const message = h('p', { class: 'note', role: 'status' });
  table.board.root.prepend(bar);
  table.board.root.classList.add('withbar');
  table.top.remove();
  table.bottom.remove();
  table.panel.append(h('h1', {}, 'Analyse'), h('div', { class: 'score' }, score, toggle), lines, table.list, table.nav, graph, summary,
    h('div', { class: 'actions' }, review, h('button', { class: 'second', onclick: () => { table.board.set({ flip: !table.board.state.flip }); bar.classList.toggle('flip', table.board.state.flip); } }, 'Brett drehen')),
    h('details', {}, h('summary', {}, 'PGN oder FEN laden und kopieren'), h('label', { for: 'pgn' }, 'Partie (PGN) oder Stellung (FEN)'), input,
      h('div', { class: 'actions' }, h('button', { class: 'second', onclick: load }, 'Laden'),
        h('button', { class: 'second', onclick: () => { input.value = table.pgn(); input.select(); } }, 'Als PGN zeigen'),
        h('button', { class: 'second', onclick: () => { input.value = table.fen; input.select(); } }, 'Als FEN zeigen'),
        h('button', { class: 'second', onclick: () => { table.start = new Chess().fen(); setMoves([]); } }, 'Grundstellung')), message));
  root.append(table.root);

  function setMoves(list, start, ply) {
    stopReview();
    evals = [];
    table.marksFor = {};
    summary.replaceChildren();
    graph.replaceChildren();
    ready = false;
    table.ply = null;
    table.load(list, start);
    ready = true;
    table.show(ply ?? list.length);
    store.set('analysis', { pgn: table.pgn(), flip: table.board.state.flip });
  }

  function load() {
    try {
      open(input.value.trim());
      message.textContent = 'Geladen.';
    } catch { message.textContent = 'Das ist weder eine gültige PGN noch eine gültige FEN.'; }
  }
  function open(text) {
    if (/^([rnbqkpRNBQKP1-8]+\/){7}/.test(text)) {
      const parts = text.split(/\s+/);
      const fen = [...parts, ...['', 'w', '-', '-', '0', '1'].slice(parts.length)].join(' ');
      new Chess(fen); // wirft bei ungültiger Stellung
      setMoves([], fen);
      return;
    }
    const c = new Chess();
    c.loadPgn(text);
    const h_ = c.history({ verbose: true });
    if (text && !h_.length) throw new Error('leer');
    setMoves(h_.map((m) => m.lan), h_[0]?.before ?? new Chess().fen(), 0);
  }

  function showEval(cp) {
    score.textContent = label(cp);
    fill.style.height = `${chance(cp)}%`;
    bar.setAttribute('aria-label', `Bewertung ${label(cp)}`);
  }
  function terminal(c) {
    if (c.isCheckmate()) return c.turn() === 'w' ? -10000 : 10000;
    return c.isStalemate() || c.isInsufficientMaterial() ? 0 : null;
  }
  function pvText(fen, pv) {
    const c = new Chess(fen);
    const out = [];
    for (const u of pv.slice(0, 8)) {
      const n = c.moveNumber();
      const w = c.turn() === 'w';
      out.push((w ? `${n}. ` : out.length ? '' : `${n}… `) + san(c.move(parseUci(u)).san));
    }
    return out.join(' ');
  }

  async function update() {
    if (reviewing) return;
    const me = ++seq;
    engine.stop();
    if (!on) { lines.replaceChildren(); table.board.set({ arrows: [] }); return; }
    const fen = table.fen;
    const c = new Chess(fen);
    const end = terminal(c);
    if (end != null) { showEval(end); lines.replaceChildren(h('li', {}, c.isCheckmate() ? 'Schachmatt' : 'Remis')); return; }
    let last = 0;
    const paint = (ls) => {
      if (!alive || me !== seq || !ls.length) return;
      showEval(white(ls[0], c.turn()));
      lines.replaceChildren(...ls.map((l) => h('li', {}, h('b', {}, label(white(l, c.turn()))), pvText(fen, l.pv))));
      table.board.set({ arrows: [ls[0].pv[0].slice(0, 4)] });
    };
    try {
      const r = await engine.go(fen, { depth: 18, movetime: 6000, multipv: 3, onInfo: (ls) => { if (performance.now() - last > 200) { last = performance.now(); paint(ls); } } });
      if (r) paint(r.lines);
    } catch { if (alive) lines.replaceChildren(h('li', {}, 'Engine konnte nicht geladen werden.')); }
  }

  function stopReview() {
    if (!reviewing) return;
    reviewing = false;
    engine.stop();
    review.textContent = 'Partie bewerten';
  }

  async function runReview() {
    if (!table.moves.length) { summary.textContent = 'Spiele Züge oder lade eine Partie.'; return; }
    reviewing = true;
    seq++;
    engine.stop();
    review.textContent = 'Abbrechen';
    lines.replaceChildren();
    const fens = table.fens;
    const res = [];
    for (let i = 0; i < fens.length; i++) {
      const c = new Chess(fens[i]);
      const end = terminal(c);
      if (end != null) res.push({ cp: end });
      else {
        const r = await engine.go(fens[i], { depth: 12 }).catch(() => null);
        if (!alive || !reviewing || fens !== table.fens) return;
        if (!r?.lines.length) { stopReview(); summary.textContent = 'Die Bewertung wurde unterbrochen.'; return; }
        res.push({ cp: white(r.lines[0], c.turn()), best: r.best });
      }
      summary.textContent = `Bewerte Stellung ${i + 1} von ${fens.length} …`;
    }
    evals = res;
    reviewing = false;
    review.textContent = 'Partie bewerten';
    const tally = { w: [0, 0, 0], b: [0, 0, 0] };
    const KINDS = [['?!', 'ungenau', 'Ungenauigkeit'], ['?', 'fehler', 'Fehler'], ['??', 'patzer', 'Patzer']];
    table.marksFor = {};
    table.moves.forEach((m, i) => {
      const side = fens[i].split(' ')[1];
      const lost = (chance(res[i].cp) - chance(res[i + 1].cp)) * (side === 'w' ? 1 : -1);
      // Ein erzwungenes Matt zuzulassen ist immer ein Patzer, außer die Stellung war schon verloren.
      const sign = side === 'w' ? 1 : -1;
      const allowsMate = res[i + 1].cp * sign < -9000 && res[i].cp * sign > -600;
      const k = m.uci === res[i].best ? -1 : lost >= 30 || allowsMate ? 2 : lost >= 20 ? 1 : lost >= 10 ? 0 : -1;
      if (k < 0) return;
      tally[side][k]++;
      const best = san(new Chess(fens[i]).move(parseUci(res[i].best)).san);
      table.marksFor[i] = { sign: KINDS[k][0], cls: KINDS[k][1], title: `${KINDS[k][2]}. Besser war ${best}.`, best };
    });
    table.drawList();
    const row = (n, t) => h('tr', {}, h('th', { scope: 'row' }, n), ...t.map((x) => h('td', {}, String(x))));
    summary.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('td'), ...['Ungenau ?!', 'Fehler ?', 'Patzer ??'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, row('Weiß', tally.w), row('Schwarz', tally.b))), h('p', { id: 'better' }));
    drawGraph();
    table.show(table.ply);
  }

  function drawGraph() {
    if (evals.length < 2) return;
    const x = (i) => (i / (evals.length - 1)) * 100;
    const y = (e) => 40 - chance(e.cp) * 0.4;
    const pts = evals.map((e, i) => `${x(i)} ${y(e)}`).join('L');
    graph.replaceChildren(s('path', { d: `M0 40L${pts}L100 40Z`, class: 'area' }), s('path', { d: 'M0 20H100', class: 'zero' }), s('path', { d: `M${x(table.ply)} 0V40`, class: 'now' }));
  }
  graph.addEventListener('click', (e) => {
    const b = graph.getBoundingClientRect();
    if (evals.length) table.show(Math.round(((e.clientX - b.left) / b.width) * (evals.length - 1)));
  });
  const show = table.onShow;
  table.onShow = (p) => {
    show(p);
    if (!evals.length) return;
    drawGraph();
    const m = table.marksFor[p - 1];
    const el = summary.querySelector('#better');
    if (el) el.textContent = m ? `${san(table.moves[p - 1].san)}: ${m.title}` : 'Tippe auf einen markierten Zug, um den besseren zu sehen.';
  };

  try { open(seed?.pgn || ''); } catch { setMoves([], new Chess().fen()); }
  if (seed?.flip) { table.board.set({ flip: true }); bar.classList.add('flip'); }
  return () => { alive = false; reviewing = false; engine.stop(); table.destroy(); };
}
