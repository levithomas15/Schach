import { Chess } from '../vendor/chess.js';
import { account } from './account.js';
import { engine } from './engine.js';
import { net } from './net.js';
import { h, san, parseUci } from './util.js';

/** Zeigt in einer Online-Partie die besten Züge und zieht auf Wunsch selbst. */
export class Assist {
  constructor({ table, id, play }) {
    Object.assign(this, { table, id, play, on: false, auto: false, arrows: [] });
    this.el = h('div', { class: 'assist', hidden: true });
  }
  set(patch) {
    Object.assign(this, patch);
    if (this.auto) this.on = true;
    // Der Server vermerkt die Hilfe, damit die Partie nicht gewertet wird.
    if (this.on) net.send({ t: 'admin', do: 'assist', id: this.id });
    this.fen = null;
    if (!this.on) { engine.stop(); this.arrows = []; this.table.board.set({ arrows: [] }); }
    this.update(this.game);
  }
  stop() { this.dead = true; engine.stop(); }

  async update(g) {
    this.game = g;
    this.el.hidden = !this.on || g?.status !== 'playing';
    if (this.el.hidden) { if (this.fen) engine.stop(); this.fen = null; return; }
    const fen = this.table.fens.at(-1);
    const turn = fen.split(' ')[1];
    if (fen === this.fen) { if (this.table.atEnd) this.table.board.set({ arrows: this.arrows }); return; }
    this.fen = fen;
    this.arrows = [];
    engine.stop();
    const mine = g.you === turn;
    const r = await engine.go(fen, { depth: 18, movetime: 1200, multipv: 3 }).catch(() => null);
    if (this.dead || this.fen !== fen || !r?.best) return;
    this.arrows = [r.best.slice(0, 4)];
    if (this.table.atEnd) this.table.board.set({ arrows: this.arrows });
    const top = r.lines[0];
    const side = g.you || 'w';
    const sign = turn === side ? 1 : -1;
    const text = (l) => (l.mate != null ? `Matt in ${Math.abs(l.mate)} für ${(l.mate > 0) === (turn === 'w') ? 'Weiß' : 'Schwarz'}` : `${l.cp * sign >= 0 ? '+' : '−'}${(Math.abs(l.cp) / 100).toFixed(1).replace('.', ',')}`);
    const line = (pv) => {
      const c = new Chess(fen);
      return pv.slice(0, 10).map((u, i) => { const n = c.moveNumber(); const w = c.turn() === 'w'; return (w ? `${n}. ` : i ? '' : `${n}… `) + san(c.move(parseUci(u)).san); }).join(' ');
    };
    const first = (u) => san(new Chess(fen).move(parseUci(u)).san);
    this.el.replaceChildren(h('b', {}, `${mine || !g.you ? 'Bester Zug' : 'Erwartete Antwort'}: ${first(r.best)}`), h('span', {}, text(top)),
      h('p', {}, `${top.mate != null ? 'Weg zum Matt' : 'Beste Fortsetzung'}: ${line(top.pv)}`),
      r.lines.length > 1 ? h('p', { class: 'sub' }, `Weitere Züge: ${r.lines.slice(1).map((l) => `${first(l.pv[0])} (${text(l)})`).join(', ')}`) : '');
    if (this.auto && mine) setTimeout(() => { if (!this.dead && this.auto && this.fen === fen) this.play(r.best); }, 500);
  }
}

/** Die gerade offene Online-Partie, falls es eine gibt. */
let current = null;
export const setCurrent = (c) => { current = c; };

let dialog;
let unlocked = null; // Der Code wird nach jedem Laden der Seite einmal verlangt.
let off;
const btn = (t, f, cls = 'second') => h('button', { type: 'button', class: cls, onclick: f }, t);

export function openAdmin() {
  dialog?.remove();
  off?.();
  const body = h('div', { class: 'adminbody' });
  const message = h('p', { class: 'error', role: 'status' });
  dialog = h('dialog', { class: 'admin', 'aria-label': 'Admin-Menü', onclose: () => { off?.(); off = null; dialog.remove(); } },
    h('div', { class: 'profile' }, h('h2', {}, 'Admin-Menü'), btn('Schließen', () => dialog.close())), message, body);
  document.body.append(dialog);
  dialog.showModal();
  if (!account.user) {
    body.append(h('p', {}, 'Melde dich zuerst mit deinem Konto an.'), btn('Zur Anmeldung', () => { dialog.close(); location.hash = '#/konto'; }, 'main'));
  } else if (unlocked !== account.user.id || !account.user.admin) claim(body, message); else menu(body, message);
}

function claim(body, message) {
  const code = h('input', { id: 'admincode', type: 'password', inputmode: 'numeric', autocomplete: 'off', required: true });
  body.append(h('p', {}, 'Gib den Admin-Code ein.'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      message.textContent = '';
      try { await account.claim(code.value); unlocked = account.user.id; openAdmin(); } catch (x) { message.textContent = x.message; }
    } }, h('label', { for: 'admincode' }, 'Admin-Code'), code, h('button', { class: 'main' }, 'Freischalten')));
  code.focus();
}

function menu(body, message) {
  const run = async (data) => {
    message.textContent = '';
    try { return await account.admin(data); } catch (e) { message.textContent = e.message; return null; }
  };
  const box = h('section');
  const list = h('section');
  const people = h('ul', { class: 'games' });
  const act = (what, extra = {}) => () => net.send({ t: 'admin', do: what, id: current.id, ...extra });

  function game() {
    const g = current?.assist.game;
    if (!g || g.status !== 'playing') {
      box.replaceChildren(h('h3', {}, 'Aktuelle Partie'), h('p', { class: 'note' }, 'Öffne eine laufende Online-Partie, um hier einzugreifen.'));
      return;
    }
    const { assist } = current;
    const flip = (label, key) => h('button', { type: 'button', class: 'second', 'aria-pressed': String(assist[key]), onclick: () => { assist.set({ [key]: !assist[key], ...(key === 'on' && assist.on ? { auto: false } : {}) }); game(); } }, `${label}: ${assist[key] ? 'an' : 'aus'}`);
    const side = (c) => h('div', { class: 'actions' }, h('b', {}, `${c === 'w' ? 'Weiß' : 'Schwarz'}: ${g.players[c].name}${g.you === c ? ' (du)' : ''}`),
      btn('+1 Minute', act('time', { color: c, ms: 60_000 })), btn('−1 Minute', act('time', { color: c, ms: -60_000 })), btn('Gewinnen lassen', act('win', { color: c })));
    box.replaceChildren(h('h3', {}, 'Aktuelle Partie'),
      h('div', { class: 'actions' }, flip('Beste Züge zeigen', 'on'), g.you ? flip('Engine zieht für mich', 'auto') : ''),
      side('w'), side('b'),
      h('div', { class: 'actions' }, btn('Letzten Zug zurücknehmen', act('undo')), btn('Remis erzwingen', act('drawn')), btn('Partie abbrechen', act('abort'), 'danger')),
      h('p', { class: 'note' }, 'Sobald du hilfst oder eingreifst, zählt die Partie nicht für Punkte und Statistik. Beide sehen das nach dem Ende.'));
  }

  function games(all) {
    list.replaceChildren(h('h3', {}, 'Laufende Online-Partien'), all.length ? h('ul', { class: 'games' }, ...all.map((g) => h('li', {}, h('button', { type: 'button', onclick: () => { dialog.close(); location.hash = `#/partie/${g.id}`; } },
      h('b', {}, `${g.w} gegen ${g.b}`), h('span', { class: 'sub' }, `${g.tc}, ${g.moves} Halbzüge`), h('span', { class: 'end go' }, 'Öffnen'))))) : h('p', { class: 'note' }, 'Gerade läuft keine.'));
  }

  const text = h('input', { id: 'notice', maxlength: 200, required: true });
  const notice = h('form', { onsubmit: (e) => { e.preventDefault(); net.send({ t: 'admin', do: 'notice', text: text.value }); text.value = ''; } },
    h('label', { for: 'notice' }, 'Nachricht an alle im Online-Bereich'), text, h('button', { class: 'second' }, 'Senden'));
  const q = h('input', { id: 'who', placeholder: 'Name suchen', maxlength: 20 });
  const find = async () => {
    const r = await run({ do: 'users', q: q.value });
    if (r) people.replaceChildren(...r.users.map((u) => h('li', { class: 'person' }, h('b', {}, u.name), h('span', { class: 'sub' }, `Level ${u.level}, ${u.xp} Punkte${u.admin ? ', Admin' : ''}`),
      h('span', { class: 'actions end' }, ...[100, 1000, -100].map((n) => btn(`${n > 0 ? '+' : '−'}${Math.abs(n)}`, async () => { if (await run({ do: 'xp', user: u.id, xp: n })) { if (u.id === account.user.id) await account.refresh(); find(); } }))))));
  };
  body.append(box, list, h('section', {}, h('h3', {}, 'Konten und Level'), h('form', { onsubmit: (e) => { e.preventDefault(); find(); } }, h('label', { for: 'who' }, 'Konto'), q, h('button', { class: 'second' }, 'Suchen')), people),
    h('section', {}, h('h3', {}, 'Ansage'), notice));
  game();
  games([]);
  find();
  const ask = () => net.send({ t: 'admin', do: 'list' });
  off = net.listen((m) => {
    if (m.t === 'welcome') ask();
    if (m.t === 'adminGames') games(m.games);
    if (m.t === 'game') setTimeout(game);
  });
  ask();
}
