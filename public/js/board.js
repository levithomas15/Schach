import { Chess } from '../vendor/chess.js';
import { play } from './sound.js';
import { h, s, piece, uci } from './util.js';

const FILES = 'abcdefgh';
const NAMES = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };

/** Schachbrett: Klicken, Ziehen und Tastatur. Regeln prüft chess.js, Entscheidungen trifft der Aufrufer in onMove. */
export class Board {
  constructor(opts = {}) {
    this.state = { fen: '8/8/8/8/8/8/8/8 w - - 0 1', flip: false, movable: null, last: null, arrows: [], marks: [], stars: [], wrong: null, pre: null, premove: null };
    this.onMove = opts.onMove || (() => {});
    this.onSquare = opts.onSquare;
    this.onPremove = opts.onPremove || (() => {});
    this.pieces = new Map();
    this.squares = h('div', { class: 'squares' });
    this.layer = h('div', { class: 'pieces' });
    this.arrows = s('svg', { viewBox: '0 0 8 8', class: 'arrows', 'aria-hidden': 'true' });
    this.live = h('div', { class: 'sr', 'aria-live': 'polite' });
    this.el = h('div', { class: 'board', tabindex: '0', role: 'application', 'aria-label': 'Schachbrett. Mit Pfeiltasten bewegen, Eingabetaste wählt Figur und Zielfeld.' },
      this.squares, this.layer, this.arrows);
    this.root = h('div', { class: 'boardwrap' }, this.el, this.live);
    this.cells = {};
    for (let i = 0; i < 64; i++) this.squares.append(h('div'));
    this.el.addEventListener('pointerdown', (e) => this.down(e));
    this.el.addEventListener('pointermove', (e) => this.dragMove(e));
    this.el.addEventListener('pointerup', (e) => this.up(e));
    this.el.addEventListener('pointercancel', () => this.cancelDrag());
    this.el.addEventListener('keydown', (e) => this.key(e));
    this.el.addEventListener('blur', () => { this.cursor = null; this.paint(); });
    this.set(opts);
  }

  set(patch) {
    const { onMove, ...rest } = patch;
    if (onMove) this.onMove = onMove;
    const before = this.state;
    this.state = { ...before, ...rest };
    if (this.state.fen !== before.fen || !this.chess || rest.fen) {
      this.chess = new Chess(this.state.fen, { skipValidation: true });
      this.closePromotion();
      this.cancelDrag();
      if (this.state.fen !== before.fen) this.selected = null;
      // Für Vorauszüge: dieselbe Stellung, als wäre man selbst dran.
      const p = this.state.fen.split(' ');
      this.ahead = new Chess([p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-', p[4], p[5]].join(' '), { skipValidation: true });
    }
    if (rest.movable !== undefined && rest.movable !== before.movable) this.selected = null;
    this.layoutSquares();
    const count = this.pieces.size;
    this.syncPieces();
    if (this.state.last && this.state.last !== before.last && this.state.fen !== before.fen) play(this.chess.inCheck() ? 'check' : this.pieces.size < count ? 'capture' : 'move');
    this.paint();
  }

  xy(sq) {
    const f = FILES.indexOf(sq[0]);
    const r = 8 - +sq[1];
    return this.state.flip ? [7 - f, 7 - r] : [f, r];
  }

  at(e) {
    const b = this.el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) / b.width) * 8);
    const y = Math.floor(((e.clientY - b.top) / b.height) * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return this.state.flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
  }

  layoutSquares() {
    if (this.drawnFlip === this.state.flip) return;
    this.drawnFlip = this.state.flip;
    [...this.squares.children].forEach((el, i) => {
      const x = i % 8;
      const y = Math.floor(i / 8);
      const sq = this.state.flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
      this.cells[sq] = el;
      el.dataset.sq = sq;
      el.dataset.base = (x + y) % 2 ? 'dark' : 'light';
      el.dataset.file = y === 7 ? sq[0] : '';
      el.dataset.rank = x === 0 ? sq[1] : '';
    });
  }

  /** Gleicht Figuren ab und lässt bewegte Figuren gleiten, statt sie neu zu zeichnen. */
  syncPieces() {
    const want = new Map();
    for (const p of this.chess.board().flat()) if (p) want.set(p.square, p.color + p.type);
    const free = [];
    for (const [sq, p] of this.pieces) if (want.get(sq) !== p.code) { free.push([sq, p]); this.pieces.delete(sq); }
    for (const [sq, code] of want) {
      if (this.pieces.has(sq)) continue;
      const hint = this.state.last && this.state.last.slice(2, 4) === sq ? this.state.last.slice(0, 2) : null;
      let i = free.findIndex(([from, p]) => p.code === code && from === hint);
      if (i < 0) i = free.findIndex(([, p]) => p.code === code);
      let p;
      if (i >= 0) [[, p]] = free.splice(i, 1);
      else { p = { code, el: piece(code) }; this.layer.append(p.el); }
      this.pieces.set(sq, p);
    }
    for (const [, p] of free) p.el.remove();
    for (const [sq, p] of this.pieces) this.place(p.el, sq);
  }

  place(el, sq) {
    const [x, y] = this.xy(sq);
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }

  canPick(sq) {
    const p = this.chess.get(sq);
    const { movable, pre } = this.state;
    if (!movable && pre) return !!p && p.color === pre && pre !== this.chess.turn();
    return p && movable && (movable === 'both' || movable === p.color) && p.color === this.chess.turn();
  }

  get waiting() { return !this.state.movable && !!this.state.pre && this.state.pre !== this.chess.turn(); }
  dests(sq) { return sq ? (this.waiting ? this.ahead : this.chess).moves({ square: sq, verbose: true }) : []; }

  paint() {
    const { last, marks, stars, wrong, arrows, premove } = this.state;
    const dest = new Set(this.dests(this.selected).map((m) => m.to));
    let check = null;
    if (this.chess.inCheck()) check = this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0];
    for (const [sq, el] of Object.entries(this.cells)) {
      const cls = [el.dataset.base];
      if (last && (last.slice(0, 2) === sq || last.slice(2, 4) === sq)) cls.push('last');
      if (premove && (premove.slice(0, 2) === sq || premove.slice(2, 4) === sq)) cls.push('pre');
      if (sq === this.selected) cls.push('sel');
      if (dest.has(sq)) cls.push(this.chess.get(sq) ? 'hit' : 'dot');
      if (sq === check) cls.push('check');
      if (marks.includes(sq)) cls.push('mark');
      if (stars.includes(sq)) cls.push('star');
      if (sq === wrong) cls.push('wrong');
      if (sq === this.cursor) cls.push('cursor');
      el.className = cls.join(' ');
    }
    this.arrows.replaceChildren(...arrows.map((a) => this.arrow(a)));
    this.el.classList.toggle('active', !!this.state.movable || this.waiting);
  }

  arrow(a) {
    const [x1, y1] = this.xy(a.slice(0, 2)).map((v) => v + 0.5);
    const [x2, y2] = this.xy(a.slice(2, 4)).map((v) => v + 0.5);
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    const [bx, by] = [x2 - ux * 0.42, y2 - uy * 0.42];
    return s('path', { d: `M${x1} ${y1}L${bx} ${by}M${bx - uy * 0.25} ${by + ux * 0.25}L${x2} ${y2}L${bx + uy * 0.25} ${by - ux * 0.25}Z` });
  }

  down(e) {
    if (e.button || this.promo) return;
    const sq = this.at(e);
    if (!sq) return;
    if (this.onSquare) { e.preventDefault(); this.onSquare(sq); return; }
    this.cursor = null;
    if (this.state.premove) this.setPremove(null);
    if (this.selected && this.selected !== sq && this.tryMove(this.selected, sq)) return;
    if (this.canPick(sq)) {
      e.preventDefault();
      this.el.focus({ preventScroll: true });
      this.drag = { sq, el: this.pieces.get(sq).el, x: e.clientX, y: e.clientY, on: false, again: this.selected === sq };
      this.el.setPointerCapture(e.pointerId);
      this.selected = sq;
    } else this.selected = null;
    this.paint();
  }

  dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true;
    const b = this.el.getBoundingClientRect();
    const size = b.width / 8;
    d.el.classList.add('drag');
    d.el.style.transform = `translate(${e.clientX - b.left - size / 2}px, ${e.clientY - b.top - size / 2}px)`;
  }

  up(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    const to = this.at(e);
    if (d.on) {
      // Abgelegte Figur nicht noch einmal gleiten lassen.
      this.place(d.el, d.sq);
      if (to && to !== d.sq && this.tryMove(d.sq, to)) {
        void d.el.getBoundingClientRect();
        d.el.classList.remove('drag');
        return;
      }
      d.el.classList.remove('drag');
    } else if (d.again) this.selected = null;
    this.paint();
  }

  cancelDrag() {
    if (!this.drag) return;
    this.drag.el.classList.remove('drag');
    this.place(this.drag.el, this.drag.sq);
    this.drag = null;
  }

  tryMove(from, to) {
    const options = this.dests(from).filter((m) => m.to === to);
    if (!options.length || !this.canPick(from)) return false;
    this.selected = null;
    // Vorauszug: Bauern werden dabei zur Dame.
    if (this.waiting) { this.setPremove(from + to + (options[0].promotion ? 'q' : '')); return true; }
    this.paint();
    if (options[0].promotion) this.askPromotion(options);
    else this.commit(options[0]);
    return true;
  }

  setPremove(u) {
    this.state.premove = u;
    this.onPremove(u);
    this.paint();
  }

  commit(move) {
    this.say(move);
    this.onMove(move, uci(move));
  }

  say(move) {
    this.live.textContent = `${NAMES[move.piece]} ${move.from} nach ${move.to}${move.captured ? `, schlägt ${NAMES[move.captured]}` : ''}`;
  }

  askPromotion(options) {
    const { to, color } = options[0];
    const [x, y] = this.xy(to);
    const pick = (t) => { this.closePromotion(); if (t) this.commit(options.find((m) => m.promotion === t)); };
    const box = h('div', { class: 'promo', role: 'dialog', 'aria-label': 'Figur wählen', style: `left:${x * 12.5}%;${y < 4 ? 'top' : 'bottom'}:0` },
      ...['q', 'n', 'r', 'b'].map((t) => h('button', { type: 'button', 'aria-label': NAMES[t], onclick: () => pick(t) }, piece(color + t))));
    this.promo = h('div', {
      class: 'promolayer', onpointerdown: (e) => { e.stopPropagation(); if (e.target === this.promo) pick(null); },
      onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') { pick(null); this.el.focus(); } },
    }, box);
    this.el.append(this.promo);
    box.firstChild.focus();
  }

  closePromotion() { this.promo?.remove(); this.promo = null; }

  key(e) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      if (!this.state.movable && !this.waiting && !this.onSquare) return; // sonst blättern die Pfeiltasten in der Partie
      e.preventDefault();
      e.stopPropagation();
      const [x, y] = this.cursor ? this.xy(this.cursor) : [4 - step[0], 6 - step[1]];
      const nx = Math.min(7, Math.max(0, x + step[0]));
      const ny = Math.min(7, Math.max(0, y + step[1]));
      this.cursor = this.state.flip ? FILES[7 - nx] + (ny + 1) : FILES[nx] + (8 - ny);
      const p = this.chess.get(this.cursor);
      if (!this.onSquare) this.live.textContent = `${this.cursor}${p ? `, ${NAMES[p.type]} ${p.color === 'w' ? 'weiß' : 'schwarz'}` : ''}`;
    } else if ((e.key === 'Enter' || e.key === ' ') && this.cursor) {
      e.preventDefault();
      if (this.onSquare) { this.onSquare(this.cursor); return; }
      if (this.selected && this.selected !== this.cursor && this.tryMove(this.selected, this.cursor)) return;
      this.selected = this.canPick(this.cursor) && this.selected !== this.cursor ? this.cursor : null;
    } else if (e.key === 'Escape') this.selected = null;
    else return;
    this.paint();
  }
}
