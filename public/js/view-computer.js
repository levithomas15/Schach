import { engine } from './engine.js';
import { BOTS, GROUPS, strength, choose } from './bots.js';
import { account } from './account.js';
import { GameTable } from './table.js';
import { play as sound } from './sound.js';
import { h, celebrate, touchDay, piece, store, analyse, san, parseUci, swap } from './util.js';

const face = (b) => h('span', { class: 'face', style: `background:hsl(${b.hue} 60% 78%)` }, piece(`${b.id % 2 ? 'w' : 'b'}${b.icon}`));

export default function computer(root) {
  const saved = store.get('computer', null);
  let alive = true;
  let table;

  function setup() {
    engine.stop();
    table?.destroy();
    table = null;
    const beaten = new Set(store.get('bots', []));
    // Vorschlag: der schwächste noch unbesiegte Gegner ab dem zuletzt gespielten.
    const last = store.get('lastBot', 1);
    const next = BOTS.find((b) => b.id >= last && !beaten.has(b.id)) || BOTS.find((b) => !beaten.has(b.id)) || BOTS.at(-1);
    let bot = next;
    let group = GROUPS.findIndex(([, , max]) => bot.elo <= max);
    let color = 'w';
    const list = h('div', { class: 'tiles wide bots', role: 'group', 'aria-label': 'Gegner' });
    const search = h('input', { id: 'botsearch', type: 'search', placeholder: 'Name oder Elo suchen', 'aria-label': 'Gegner suchen', oninput: () => fill() });
    const groups = h('div', { class: 'seg scroll', role: 'group', 'aria-label': 'Spielstärke' }, ...GROUPS.map(([name, min, max], i) =>
      h('button', { onclick: () => { group = i; search.value = ''; fill(); } }, `${name} `, h('small', {}, `${min}–${max === 2000 ? 2000 : max + 1}`))));
    const colors = h('div', { class: 'seg', role: 'group', 'aria-label': 'Deine Farbe' }, ...[['w', 'Weiß'], ['r', 'Zufall'], ['b', 'Schwarz']].map(([c, t]) =>
      h('button', { 'data-c': c, onclick: () => { color = c; draw(); } }, t)));
    const start = h('button', { class: 'main', onclick: () => {
      store.set('lastBot', bot.id);
      play({ bot: bot.id, you: color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color, moves: [], over: null });
    } });
    function fill() {
      const q = search.value.trim().toLowerCase();
      const [, min, max] = GROUPS[group];
      const show = BOTS.filter((b) => (q ? b.name.toLowerCase().includes(q) || String(b.elo).startsWith(q) : b.elo >= min && b.elo <= max));
      list.replaceChildren(...(show.length ? show.map((b) => h('button', { 'data-id': b.id, onclick: () => { bot = b; draw(); } }, face(b),
        h('span', { class: 'who' }, h('b', {}, b.name), h('span', {}, `${b.elo} Elo${beaten.has(b.id) ? ', besiegt' : ''}`)))) : [h('p', { class: 'note' }, 'Niemand gefunden.')]));
      [...groups.children].forEach((b, i) => b.setAttribute('aria-pressed', !q && i === group));
      draw();
    }
    function draw() {
      for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.id === bot.id);
      for (const b of colors.children) b.setAttribute('aria-pressed', b.dataset.c === color);
      start.textContent = `Gegen ${bot.name} (${bot.elo}) spielen`;
    }
    fill();
    swap(root, h('section', { class: 'band' }, h('h1', {}, 'Gegen den Computer'),
      h('p', { class: 'lead' }, `${BOTS.length} Gegner von 100 bis 2000 Elo, ${beaten.size} davon hast du besiegt. Ein Sieg ohne Tipp und Zurücknehmen zählt.`),
      h('div', { class: 'row startbar' }, colors, start, h('button', { class: 'second', onclick: () => {
        bot = BOTS[Math.floor(Math.random() * BOTS.length)];
        group = GROUPS.findIndex(([, , max]) => bot.elo <= max);
        search.value = '';
        fill();
        list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
      } }, 'Zufallsgegner')),
      h('div', { class: 'row filter' }, groups, search), list));
  }

  function play(g) {
    const bot = BOTS[g.bot - 1];
    const status = h('div', { class: 'status', role: 'status' });
    const actions = h('div', { class: 'actions' });
    let tip = '';
    let hinting = false;
    const save = () => store.set('computer', g);
    table = new GameTable({ flip: g.you === 'b', onMove: (_, u) => add(u) });
    const mine = table;
    const active = () => alive && table === mine;
    table.top.append(face(bot), h('b', {}, bot.name), h('span', { class: 'sub' }, String(bot.elo)), table.taken[g.you === 'w' ? 'b' : 'w']);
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
        const known = store.get('bots', []);
        if (won && !g.helped && !known.includes(bot.id)) {
          store.set('bots', [...known, bot.id]);
          g.over[1] = `Schachmatt. ${bot.name} ist besiegt, das ist Nummer ${known.length + 1} von ${BOTS.length}.`;
        } else if (won && g.helped) g.over[1] = 'Schachmatt. Mit Hilfe zählt der Sieg nicht für deine Liste.';
        touchDay();
      }
      save();
      next();
    }

    async function next() {
      draw();
      if (g.over || yourTurn()) return;
      const power = strength(bot.elo);
      const at = g.moves.length;
      let u;
      try {
        const pause = new Promise((r) => { setTimeout(r, 450); });
        const r = await engine.go(table.chess.fen(), { depth: power.depth, multipv: 80 });
        u = r && (choose(r.lines, power.noise) || r.best);
        await pause;
      } catch {
        if (active()) status.replaceChildren(h('b', {}, 'Engine nicht geladen'), h('p', {}, 'Lade die Seite neu, dein Spielstand bleibt erhalten.'));
        return;
      }
      if (u && active() && g.moves.length === at && !g.over) add(u);
    }

    async function hint() {
      hinting = true;
      g.helped = true;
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
      g.helped = true;
      do g.moves.pop(); while (g.moves.length && (g.moves.length % 2 ? 'b' : 'w') !== g.you);
      table.ply = null;
      table.load(g.moves);
      save();
      next();
    }

    function draw() {
      table.setMovable(!g.over && yourTurn() ? g.you : null);
      status.replaceChildren(h('b', {}, g.over ? g.over[0] : yourTurn() ? 'Du bist am Zug' : `${bot.name} überlegt …`), h('p', {}, g.over ? g.over[1] : tip));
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

  // Spielstände aus der Zeit der acht Stufen übernehmen.
  if (saved && saved.bot == null && saved.level != null) saved.bot = [1, 31, 61, 91, 121, 151, 181, 190][saved.level];
  if (saved?.moves && BOTS[saved.bot - 1] && !saved.over) play(saved);
  else setup();
  return () => { alive = false; engine.stop(); table?.destroy(); };
}
