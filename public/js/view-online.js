import { net } from './net.js';
import { Assist, setCurrent } from './admin.js';
import { account } from './account.js';
import { GameTable } from './table.js';
import { play as sound } from './sound.js';
import { h, celebrate, touchDay, piece, clock, store, analyse, swap } from './util.js';

const TCS = [['1+0', 'Bullet'], ['3+2', 'Blitz'], ['5+0', 'Blitz'], ['5+3', 'Blitz'], ['10+0', 'Schnell'], ['15+10', 'Schnell'], ['30+0', 'Klassisch']];
const SAYINGS = ['👍', '😄', '😮', '🤔', 'Viel Glück!', 'Gut gespielt!', 'Danke!', 'Ups!'];
const REASONS = {
  mate: 'Schachmatt', resign: 'Aufgabe', time: 'Zeit abgelaufen', disconnect: 'Verbindung verloren', stalemate: 'Patt',
  material: 'Zu wenig Material', repetition: 'Dreifache Stellungswiederholung', fifty: '50-Züge-Regel', agreement: 'Einigung',
  timeMaterial: 'Zeit abgelaufen, aber zu wenig Material zum Matt', aborted: 'Partie abgebrochen', admin: 'Vom Admin entschieden',
};

export function lobby(root) {
  let tc = store.get('tc', '10+0');
  let color = 'r';
  let seeking = false;
  const name = h('input', { id: 'name', maxlength: 20, autocomplete: 'nickname', placeholder: 'Gast', value: store.get('name', '') });
  name.addEventListener('change', () => { store.set('name', name.value.trim()); if (net.up) net.hello(); });
  const saveName = () => { if (!account.user && name.value.trim() !== store.get('name', '')) name.dispatchEvent(new Event('change')); };
  const status = h('p', { class: 'note', role: 'status' }, 'Verbinde …');
  const times = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Bedenkzeit' }, ...TCS.map(([t, kind]) =>
    h('button', { 'data-tc': t, onclick: () => { tc = t; store.set('tc', t); if (seeking) net.send({ t: 'seek', tc }); draw(); } }, h('b', {}, t), h('span', {}, kind))));
  const seek = h('button', { class: 'main', onclick: () => {
    saveName();
    if (seeking) { net.send({ t: 'unseek' }); seeking = false; } else net.send({ t: 'seek', tc });
    draw();
  } });
  // Wenn niemand da ist, soll man nicht ewig warten müssen.
  let lonely = null;
  const other = h('p', { class: 'note', hidden: true }, 'Gerade ist niemand da. ', h('a', { href: '#/computer' }, 'Spiel so lange gegen den Computer'), ' oder schick Freunden einen Link.');
  const colors = h('div', { class: 'seg', role: 'group', 'aria-label': 'Deine Farbe' }, ...[['w', 'Weiß'], ['r', 'Zufall'], ['b', 'Schwarz']].map(([c, t]) =>
    h('button', { 'data-c': c, onclick: () => { color = c; draw(); } }, t)));
  const invite = h('button', { class: 'second', onclick: () => { saveName(); net.send({ t: 'create', tc, color }); } }, 'Einladungslink erstellen');

  function draw() {
    for (const b of times.children) b.setAttribute('aria-pressed', b.dataset.tc === tc);
    for (const b of colors.children) b.setAttribute('aria-pressed', b.dataset.c === color);
    seek.textContent = seeking ? 'Suche abbrechen' : 'Gegner suchen';
    seek.classList.toggle('busy', seeking);
    if (seeking) lonely ??= setTimeout(() => { other.hidden = false; }, 12_000);
    else { clearTimeout(lonely); lonely = null; other.hidden = true; }
    seek.disabled = invite.disabled = !net.up;
    const n = net.stats;
    status.textContent = !net.up ? 'Verbinde mit dem Server …' : seeking ? `Suche jemanden für ${tc} …`
      : n ? `${n.online} online, ${n.playing} laufende ${n.playing === 1 ? 'Partie' : 'Partien'}` : '';
  }
  root.append(h('section', { class: 'band' },
    h('div', { class: 'profile plainrow' }, h('h1', {}, 'Online spielen'), h('a', { class: 'btn second', href: '#/rangliste' }, 'Rangliste')),
    h('p', { class: 'lead' }, 'Minuten pro Person, dahinter der Bonus in Sekunden je Zug.'),
    times,
    h('div', { class: 'two' },
      h('div', { class: 'card' }, h('h2', {}, 'Offene Gegnersuche'), ...(account.user ? [h('p', {}, 'Du spielst als ', h('b', {}, account.user.name), '.')] : [h('label', { for: 'name' }, 'Dein Name'), name, h('p', { class: 'note' }, 'Mit einem ', h('a', { href: '#/konto/registrieren' }, 'Konto'), ' werden deine Partien gespeichert.')]), seek, status, other),
      h('div', { class: 'card' }, h('h2', {}, 'Mit Freunden'), h('p', {}, 'Erstelle einen Link und schicke ihn weiter. Wer ihn zuerst öffnet, spielt gegen dich.'), colors, invite))));
  const off = net.listen((m) => {
    if (m.t === 'seeking') seeking = true;
    if (m.t === 'offline') seeking = false;
    if (m.t === 'matched' || m.t === 'created') { location.hash = `#/partie/${m.id}`; return; }
    draw();
    if (m.t === 'error' && m.code === 'full') status.textContent = 'Der Server ist gerade voll. Versuch es später noch einmal.';
  });
  draw();
  return () => { off(); clearTimeout(lonely); if (seeking) net.send({ t: 'unseek' }); };
}

export function game(root, id) {
  let g = null;
  let got = 0;
  let confirmResign = false;
  let toldNext = false;
  let premove = null;
  let before = null;
  let warned = false;
  const play = (u) => {
    // Sofort anzeigen; der Server bestätigt oder korrigiert.
    table.load([...g.moves, u]);
    table.setMovable(null);
    net.send({ t: 'move', id, m: u });
  };
  const table = new GameTable({ onMove: (_, u) => play(u), onPremove: (u) => { premove = u; } });
  const assist = new Assist({ table, id, play });
  setCurrent({ id, assist });
  const status = h('div', { class: 'status', role: 'status' });
  const actions = h('div', { class: 'actions' });
  const says = h('div', { class: 'says', role: 'group', 'aria-label': 'Reaktion senden' }, ...SAYINGS.map((t, n) => h('button', { onclick: () => {
    net.send({ t: 'say', id, n });
    for (const b of says.children) b.disabled = true;
    setTimeout(() => { for (const b of says.children) b.disabled = false; }, 3000);
  } }, t)));
  function bubble(c, n) {
    if (!SAYINGS[n]) return;
    const el = [table.top, table.bottom].find((x) => x.dataset.color === c);
    table.root.querySelector(`.bubble[data-c=${c}]`)?.remove();
    const b = h('span', { class: 'bubble', 'data-c': c, role: 'status' }, SAYINGS[n]);
    el?.append(b);
    setTimeout(() => b.remove(), 4000);
  }
  table.panel.append(status, assist.el, table.list, table.nav, actions, says);

  const waiting = (text, ...more) => swap(root, h('section', { class: 'band narrow' }, h('h1', {}, text), ...more));
  const open = () => net.send({ t: 'open', id });

  function bar(el, c) {
    const p = g.players[c];
    const time = h('time', {}, '');
    const said = el.querySelector('.bubble');
    el.replaceChildren(piece(`${c}k`), h('b', {}, p.name, h('span', { class: 'sub' }, `${p.member || p.name === 'Gast' ? '' : ' (Gast)'}${g.you === c ? ' (du)' : ''}`)), p.level ? h('span', { class: 'lvl', title: 'Level' }, String(p.level)) : '', p.rating ? h('span', { class: 'sub', title: 'Wertung' }, String(p.rating)) : '', table.taken[c],
      !p.online && g.status === 'playing' ? h('span', { class: 'sub' }, 'getrennt') : '', time, said || '');
    el.dataset.color = c;
  }

  function tick() {
    if (!g || g.status === 'waiting') return;
    const turn = g.moves.length % 2 ? 'b' : 'w';
    for (const el of [table.top, table.bottom]) {
      const c = el.dataset.color;
      const run = g.ticking && c === turn;
      const ms = Math.max(0, g.clocks[c] - (run ? performance.now() - got : 0));
      const t = el.querySelector('time');
      t.textContent = clock(ms);
      if (run && c === g.you && ms < 20_000 && !warned) { warned = true; sound('low'); }
      t.className = `${g.status === 'playing' && c === turn ? 'run' : ''} ${ms < 20_000 && g.status === 'playing' ? 'low' : ''}`;
    }
  }

  function button(label, fn, cls = 'second') { return h('button', { class: cls, onclick: fn }, label); }

  function draw() {
    if (g.status === 'waiting') {
      const link = `${location.href.split('#')[0]}#/partie/${id}`;
      const field = h('input', { id: 'link', readonly: true, value: link, 'aria-label': 'Einladungslink', onfocus: (e) => e.target.select() });
      const copy = button('Link kopieren', async () => {
        try { await navigator.clipboard.writeText(link); copy.textContent = 'Kopiert'; } catch { field.focus(); copy.textContent = 'Bitte von Hand kopieren'; }
      }, 'main');
      waiting('Warte auf dein Gegenüber', h('p', { class: 'lead' }, `Schicke diesen Link weiter. Die Partie (${g.tc}) beginnt, sobald ihn jemand öffnet.`), h('div', { class: 'row' }, field, copy));
      return;
    }
    if (!root.contains(table.root)) swap(root, table.root);
    const me = g.you || 'w';
    table.board.set({ flip: me === 'b' });
    bar(table.top, me === 'w' ? 'b' : 'w');
    bar(table.bottom, me);
    table.load(g.moves);
    const turn = g.moves.length % 2 ? 'b' : 'w';
    const playing = g.status === 'playing';
    table.setMovable(playing && g.you === turn ? g.you : null);
    table.board.set({ pre: playing && g.you && table.atEnd ? g.you : null, ...(playing && g.you !== turn ? {} : { premove: null }) });
    says.hidden = !g.you;
    if (playing && g.you === turn && premove) {
      const u = premove;
      premove = null;
      if (table.chess.moves({ verbose: true }).some((m) => m.lan === u)) { play(u); return; }
    }
    if (!playing) premove = null;
    if (before === 'playing' && !playing && g.you && g.reason !== 'aborted') {
      setTimeout(() => sound(g.result === 'draw' ? 'draw' : g.result === g.you ? 'win' : 'lose'), 250);
      if (g.result === g.you) celebrate();
      touchDay();
    }
    before = g.status;
    const them = g.you === 'w' ? 'b' : 'w';

    if (playing) {
      status.replaceChildren(h('b', {}, !g.you ? `${turn === 'w' ? 'Weiß' : 'Schwarz'} ist am Zug` : g.you === turn ? 'Du bist am Zug' : 'Warte auf den Zug'),
        g.moves.length < 2 ? h('p', {}, 'Die Uhr startet, wenn beide gezogen haben. Für den ersten Zug hast du eine Minute.') : '');
      if (g.you && g.drawOffer === them) {
        actions.replaceChildren(h('p', {}, 'Remis angeboten.'), button('Annehmen', () => net.send({ t: 'draw', id }), 'main'), button('Ablehnen', () => net.send({ t: 'decline', id })));
      } else if (g.you && confirmResign) {
        actions.replaceChildren(h('p', {}, 'Wirklich beenden?'), button('Ja', () => { confirmResign = false; net.send({ t: 'resign', id }); }, 'danger'), button('Nein', () => { confirmResign = false; draw(); }));
      } else if (g.you) {
        const draw_ = button(g.drawOffer ? 'Remis angeboten' : 'Remis anbieten', () => net.send({ t: 'draw', id }));
        draw_.disabled = !!g.drawOffer || g.moves.length < 2;
        actions.replaceChildren(draw_, button(g.moves.length < 2 ? 'Abbrechen' : 'Aufgeben', () => { confirmResign = true; draw(); }));
      } else actions.replaceChildren();
    } else {
      const head = g.reason === 'aborted' ? 'Abgebrochen' : g.result === 'draw' ? 'Remis'
        : g.you ? (g.result === g.you ? 'Du hast gewonnen' : 'Du hast verloren') : `${g.result === 'w' ? 'Weiß' : 'Schwarz'} gewinnt`;
      status.replaceChildren(h('b', {}, head), h('p', {}, REASONS[g.reason] || ''), g.assisted ? h('p', {}, 'Der Admin hat eingegriffen. Diese Partie zählt nicht.') : '');
      const again = g.you && button(g.rematch.includes(g.you) ? 'Warte auf Antwort …' : g.rematch.includes(them) ? 'Revanche annehmen' : 'Revanche', () => net.send({ t: 'rematch', id }), 'main');
      if (again) again.disabled = g.rematch.includes(g.you);
      const pgn = () => table.pgn({ White: g.players.w.name, Black: g.players.b.name, Result: g.result === 'w' ? '1-0' : g.result === 'b' ? '0-1' : g.result === 'draw' ? '1/2-1/2' : '*' });
      actions.replaceChildren(...[again, g.moves.length > 1 && button('Partie analysieren', () => analyse(pgn(), me === 'b')), button('Neue Partie', () => { location.hash = '#/online'; })].filter(Boolean));
      if (g.next && g.you && !toldNext) { toldNext = true; location.hash = `#/partie/${g.next}`; return; }
    }
    tick();
  }

  const off = net.listen((m) => {
    if (m.t === 'welcome') open();
    if (m.t === 'offline' && g?.status === 'playing') {
      status.replaceChildren(h('b', {}, 'Verbindung unterbrochen'), h('p', {}, 'Verbinde neu …'));
      table.setMovable(null);
    }
    if (m.t === 'error' && m.code === 'missing' && m.id === id) {
      waiting('Diese Partie gibt es nicht mehr', h('p', { class: 'lead' }, 'Der Link ist abgelaufen oder falsch.'), h('a', { class: 'btn main', href: '#/online' }, 'Neue Partie'));
    }
    if (m.t === 'say' && m.id === id) bubble(m.color, m.n);
    if (m.t === 'game' && m.game.id === id) { g = m.game; got = performance.now(); draw(); assist.update(g); }
  });
  waiting('Partie wird geladen …');
  if (net.up) open();
  const timer = setInterval(tick, 100);
  return () => { off(); assist.stop(); setCurrent(null); clearInterval(timer); table.destroy(); net.send({ t: 'leave' }); };
}
