import { account } from './account.js';
import { Board } from './board.js';
import { SETS, BOARDS } from './designs.js';
import { badges } from './achievements.js';
import { h, piece, design, setDesign, STATIC } from './util.js';

/** Figuren und Bretter auswählen. Höhere Level schalten mehr frei. */
export default function designs(root) {
  let alive = true;
  const holder = h('div', { class: 'daily' });
  const sets = h('div', { class: 'tiles wide' });
  const boards = h('div', { class: 'tiles' });
  const open = (o) => account.user?.admin || account.level.level >= o.level;
  const note = (o) => (open(o) ? '' : `Ab Level ${o.level}`);

  function choose(patch) { setDesign({ ...design(), ...patch }); draw(); }
  function draw() {
    const d = design();
    const board = new Board({ fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4' });
    board.el.removeAttribute('tabindex');
    holder.replaceChildren(board.root);
    sets.replaceChildren(...Object.entries(SETS).map(([id, o]) => h('button', { 'aria-pressed': String(d.set === id), disabled: !open(o), onclick: () => choose({ set: id }) },
      h('span', { class: 'sample' }, ...['wk', 'wn', 'bq', 'bp'].map((c) => piece(c, '', id))), h('b', {}, o.name), h('span', {}, note(o)))));
    boards.replaceChildren(...Object.entries(BOARDS).map(([id, o]) => h('button', { 'aria-pressed': String(d.board === id), disabled: !open(o), onclick: () => choose({ board: id }) },
      h('span', { class: 'swatch', style: `--a:${o.light};--b:${o.dark}` }), h('b', {}, o.name), h('span', {}, note(o)))));
  }
  draw();
  const lead = h('span', {}, String(account.level.level));
  account.refresh().then(() => { if (alive) { lead.textContent = account.level.level; draw(); } });
  root.append(h('section', { class: 'band designs' }, h('div', {}, h('h1', {}, 'Figuren und Bretter'),
    account.user || STATIC ? h('p', { class: 'lead' }, 'Du bist Level ', lead, STATIC ? '. Sammle Punkte mit Lektionen (30), Eröffnungen (20), Taktik (5) und besiegten Computergegnern (20), um mehr freizuschalten.' : '. Sammle Punkte mit Partien, Lektionen und Taktik, um mehr freizuschalten.')
      : h('p', { class: 'lead' }, 'Mit einem ', h('a', { href: '#/konto/registrieren' }, 'Konto'), ' sammelst du Punkte und schaltest weitere Designs frei.'),
    h('h2', { class: 'gap' }, 'Figuren'), sets, h('h2', { class: 'gap' }, 'Bretter'), boards,
    STATIC ? [h('h2', { class: 'gap' }, 'Erfolge'), badges(account.progress)] : ''), holder));
  return () => { alive = false; };
}
