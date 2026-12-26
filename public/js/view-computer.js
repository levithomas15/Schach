import { engine, LEVELS } from './engine.js';
import { account } from './account.js';
import { GameTable } from './table.js';
import { play as sound } from './sound.js';
import { h, celebrate, touchDay, piece, store, analyse, san, parseUci, swap } from './util.js';

export default function computer(root) {
  const saved = store.get('computer', null);
  let alive = true;
  let table;

  function setup() {
    engine.stop();
    table?.destroy();
    table = null;
    let level = store.get('level', 1);
    let color = 'w';
    const levels = h('div', { class: 'tiles wide', role: 'group', 'aria-label': 'Spielstärke' }, ...LEVELS.map((l, i) =>
      h('button', { onclick: () => { level = i; store.set('level', i); draw(); } }, h('b', {}, `${i + 1}  ${l.name}`), h('span', {}, l.about))));
    const colors = h('div', { class: 'seg', role: 'group', 'aria-label': 'Deine Farbe' }, ...[['w', 'Weiß'], ['r', 'Zufall'], ['b', 'Schwarz']].map(([c, t]) =>
      h('button', { 'data-c': c, onclick: () => { color = c; draw(); } }, t)));
    const draw = () => {
      [...levels.children].forEach((b, i) => b.setAttribute('aria-pressed', i === level));
      for (const b of colors.children) b.setAttribute('aria-pressed', b.dataset.c === color);
    };
    draw();
    swap(root, h('section', { class: 'band' }, h('h1', {}, 'Gegen den Computer'),
      h('p', { class: 'lead' }, 'Ohne Uhr, mit Tipps und Zurücknehmen. Wähle eine Stärke, bei der du etwa jede zweite Partie gewinnst.'),
      levels, h('div', { class: 'row' }, colors, h('button', { class: 'main', onclick: () => {
        play({ level, you: color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color, moves: [], over: null });
      } }, 'Partie starten'))));
  }

  function play(g) {
    const status = h('div', { class: 'status', role: 'status' });
    const actions = h('div', { class: 'actions' });
    let tip = '';
    let hinting = false;
    const save = () => store.set('computer', g);
    table = new GameTable({ flip: g.you === 'b', onMove: (_, u) => add(u) });
    const mine = table;
    const active = () => alive && table === mine;
    table.top.append(piece(`${g.you === 'w' ? 'b' : 'w'}k`), h('b', {}, `Computer, Stufe ${g.level + 1}`), h('span', { class: 'sub' }, LEVELS[g.level].name), table.taken[g.you === 'w' ? 'b' : 'w']);
    table.bottom.append(piece(`${g.you}k`), h('b', {}, account.user?.name || store.get('name', '') || 'Du'), table.taken[g.you]);
    table.panel.append(status, table.list, table.nav, actions);
    swap(root, table.root);

    const yourTurn = () => table.chess.turn() === g.you;

    function add(u) {
      if (hinting) { engine.stop(); hinting = false; }
      tip = '';
      g.moves.push(u);
      table.load(g.moves);
      const c = table.chess;
      if (c.isCheckmate()) g.over = [c.turn() === g.you ? 'Du hast verloren' : 'Du hast gewonnen', 'Schachmatt'];
      else if (c.isStalemate()) g.over = ['Remis', 'Patt'];
      else if (c.isInsufficientMaterial()) g.over = ['Remis', 'Zu wenig Material'];
      else if (c.isThreefoldRepetition()) g.over = ['Remis', 'Dreifache Stellungswiederholung'];
      else if (c.isDrawByFiftyMoves()) g.over = ['Remis', '50-Züge-Regel'];
      if (g.over) {
        const won = g.over[0] === 'Du hast gewonnen';
        setTimeout(() => sound(won ? 'win' : g.over?.[0] === 'Remis' ? 'draw' : 'lose'), 250);
        if (won) celebrate();
        touchDay();
      }
      save();
      next();
    }

    async function next() {
      draw();
      if (g.over || yourTurn()) return;
      const lv = LEVELS[g.level];
      const at = g.moves.length;
      let u;
      try {
        const legal = table.chess.moves({ verbose: true });
        const pause = new Promise((r) => { setTimeout(r, 450); });
        if (Math.random() < lv.random) {
          const m = legal[Math.floor(Math.random() * legal.length)];
          u = m.from + m.to + (m.promotion || '');
        } else u = (await engine.go(table.chess.fen(), lv))?.best;
        await pause;
      } catch {
        if (active()) status.replaceChildren(h('b', {}, 'Engine nicht geladen'), h('p', {}, 'Lade die Seite neu, dein Spielstand bleibt erhalten.'));
        return;
      }
      if (u && active() && g.moves.length === at && !g.over) add(u);
    }

    async function hint() {
      hinting = true;
      tip = 'Suche einen guten Zug …';
      draw();
      const at = g.moves.length;
      const r = await engine.go(table.chess.fen(), { depth: 12 }).catch(() => null);
      hinting = false;
      if (!active() || g.moves.length !== at) return;
      if (!r?.best) { tip = ''; draw(); return; }
      const m = table.chess.move(parseUci(r.best));
      table.chess.undo();
      tip = `Tipp: ${san(m.san)}`;
      draw();
      table.show(table.moves.length, { arrows: [r.best.slice(0, 4)] });
    }

    function undo() {
      engine.stop();
      hinting = false;
      tip = '';
      g.over = null;
      do g.moves.pop(); while (g.moves.length && (g.moves.length % 2 ? 'b' : 'w') !== g.you);
      table.ply = null;
      table.load(g.moves);
      save();
      next();
    }

    function draw() {
      table.setMovable(!g.over && yourTurn() ? g.you : null);
      status.replaceChildren(h('b', {}, g.over ? g.over[0] : yourTurn() ? 'Du bist am Zug' : 'Der Computer überlegt …'), h('p', {}, g.over ? g.over[1] : tip));
      const btn = (t, f, cls = 'second', off = false) => h('button', { class: cls, onclick: f, disabled: off }, t);
      const none = !g.moves.some((_, i) => (i % 2 ? 'b' : 'w') === g.you);
      actions.replaceChildren(...(g.over ? [
        btn('Partie analysieren', () => analyse(table.pgn(), g.you === 'b'), 'main'), btn('Neue Partie', reset), btn('Zurücknehmen', undo),
      ] : [
        btn('Tipp', hint, 'second', !yourTurn() || hinting), btn('Zurücknehmen', undo, 'second', none), btn('Neue Partie', reset),
      ]));
    }
    function reset() { store.del('computer'); setup(); }
    table.load(g.moves);
    save();
    next();
  }

  if (saved?.moves && LEVELS[saved.level] && !saved.over) play(saved);
  else setup();
  return () => { alive = false; engine.stop(); table?.destroy(); };
}
