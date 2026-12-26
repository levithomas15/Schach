import { Chess } from '/vendor/chess.js';
import { Board } from './board.js';
import { h, san, parseUci } from './util.js';

/** Brett mit Zugliste, Blättern und Spielerleisten. Gemeinsame Basis für Online, Computer und Analyse. */
export class GameTable {
  constructor({ flip = false, onMove, onShow } = {}) {
    this.onShow = onShow || (() => {});
    this.board = new Board({ flip, onMove });
    this.top = h('div', { class: 'player' });
    this.bottom = h('div', { class: 'player' });
    this.list = h('ol', { class: 'moves', 'aria-label': 'Züge' });
    this.nav = h('div', { class: 'nav4' },
      ...[['«', 'Zum Anfang', () => 0], ['‹', 'Zug zurück', () => this.ply - 1], ['›', 'Zug vor', () => this.ply + 1], ['»', 'Zum Ende', () => this.moves.length]]
        .map(([t, l, f]) => h('button', { class: 'quiet', 'aria-label': l, onclick: () => this.show(f()) }, t)));
    this.panel = h('aside', { class: 'panel' });
    this.col = h('div', { class: 'boardcol' }, this.top, this.board.root, this.bottom);
    this.root = h('section', { class: 'table band' }, this.col, this.panel);
    this.movable = null;
    this.marksFor = {};
    this.keys = (e) => {
      if (e.target.closest('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') this.show(this.ply - 1);
      else if (e.key === 'ArrowRight') this.show(this.ply + 1);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', this.keys);
    this.load([]);
  }

  destroy() { removeEventListener('keydown', this.keys); }

  /** Übernimmt eine komplette Zugfolge (UCI). Wer am Ende steht, bleibt am Ende. */
  load(moves, start) {
    const follow = this.ply == null || this.ply === this.moves.length;
    this.start = start ?? this.start ?? new Chess().fen();
    this.chess = new Chess(this.start);
    this.fens = [this.chess.fen()];
    this.moves = [];
    for (const u of moves) {
      const m = this.chess.move(parseUci(u));
      this.moves.push({ uci: u, san: m.san });
      this.fens.push(this.chess.fen());
    }
    this.drawList();
    this.show(follow ? this.moves.length : this.ply);
  }

  get atEnd() { return this.ply === this.moves.length; }
  get fen() { return this.fens[this.ply]; }

  setMovable(m) {
    this.movable = m;
    this.board.set({ movable: this.atEnd ? m : null });
  }

  show(ply, extra = {}) {
    this.ply = Math.max(0, Math.min(this.moves.length, ply));
    this.board.set({ fen: this.fen, last: this.ply ? this.moves[this.ply - 1].uci : null, movable: this.atEnd ? this.movable : null, arrows: [], ...extra });
    for (const b of this.list.querySelectorAll('button')) {
      const on = +b.dataset.ply === this.ply;
      b.toggleAttribute('aria-current', on);
      if (on) this.list.scrollTop = b.offsetTop - this.list.clientHeight / 2;
    }
    if (!this.ply) this.list.scrollTop = 0;
    this.onShow(this.ply);
  }

  drawList() {
    const [, turn, , , , num] = this.start.split(' ');
    const offset = turn === 'b' ? 1 : 0;
    const rows = [];
    this.moves.forEach((m, i) => {
      const k = i + offset;
      const row = Math.floor(k / 2);
      rows[row] ??= h('li', {}, h('span', {}, `${+num + row}.`), offset && !row && i === 0 ? h('i', {}, '…') : null);
      const mark = this.marksFor[i];
      rows[row].append(h('button', { 'data-ply': i + 1, class: mark?.cls, title: mark?.title, onclick: () => this.show(i + 1) }, san(m.san) + (mark?.sign || '')));
    });
    this.list.replaceChildren(...rows);
  }

  pgn(headers = {}) {
    for (const [k, v] of Object.entries(headers)) this.chess.setHeader(k, v);
    return this.chess.pgn();
  }
}
