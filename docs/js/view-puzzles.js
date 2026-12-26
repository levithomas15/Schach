import { Chess } from '../vendor/chess.js';
import { Board } from './board.js';
import { engine } from './engine.js';
import { h, san, store, loadPuzzles, parseUci, THEMES, today, review, countToday } from './util.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * Eine Aufgabe auf einem Brett. Der erste Zug gehört der Gegenseite, danach ist man selbst dran.
 * onState: 'play' | 'good' | 'wrong' | 'solved'
 */
export class PuzzleRun {
  constructor(board, puzzle, onState, { explain = false, quick = false } = {}) {
    Object.assign(this, { board, puzzle, onState, explain, quick, i: 0, alive: true });
    this.chess = new Chess(puzzle.fen);
    this.you = this.chess.turn() === 'w' ? 'b' : 'w';
    board.set({ fen: puzzle.fen, last: null, flip: this.you === 'b', movable: null, arrows: [], wrong: null, onMove: (_, u) => this.try(u) });
    this.reply(quick ? 350 : 700);
  }
  async reply(ms) {
    await wait(ms);
    if (!this.alive) return;
    this.push(this.puzzle.moves[this.i]);
    this.board.set({ movable: this.you });
    this.onState('play');
  }
  push(u) {
    this.chess.move(parseUci(u));
    this.i++;
    this.board.set({ fen: this.chess.fen(), last: u, movable: null, arrows: [], wrong: null });
  }
  async try(u) {
    const want = this.puzzle.moves[this.i];
    this.chess.move(parseUci(u));
    const mate = this.chess.isCheckmate();
    if (u !== want && !mate) {
      this.board.set({ fen: this.chess.fen(), last: u, movable: null, arrows: [], wrong: u.slice(2, 4) });
      this.onState('wrong');
      if (this.explain && !this.chess.isGameOver()) await this.refute();
      else await wait(700);
      if (!this.alive) return;
      this.chess.undo();
      this.board.set({ fen: this.chess.fen(), last: this.puzzle.moves[this.i - 1], movable: this.you, wrong: null, arrows: [] });
      this.onState('retry');
      return;
    }
    this.chess.undo();
    this.push(u);
    if (mate || this.i >= this.puzzle.moves.length) { this.stop(); this.onState('solved'); return; }
    this.onState('good');
    this.reply(this.quick ? 250 : 500);
  }
  /** Zeigt, warum der Zug nicht reicht: die beste Antwort der Gegenseite. */
  async refute() {
    const [r] = await Promise.all([engine.go(this.chess.fen(), { depth: 10 }).catch(() => null), wait(700)]);
    if (!this.alive || !r?.best) return;
    const m = this.chess.move(parseUci(r.best));
    this.chess.undo();
    this.board.set({ arrows: [r.best.slice(0, 4)] });
    this.onState('why', san(m.san));
    await wait(1800);
  }
  hint() { if (this.alive) this.board.set({ arrows: [], marks: [this.puzzle.moves[this.i].slice(0, 2)] }); }
  async reveal() {
    this.alive = false;
    this.shown = true;
    this.board.set({ movable: null, marks: [] });
    while (this.shown && this.i < this.puzzle.moves.length) { this.push(this.puzzle.moves[this.i]); await wait(900); }
  }
  stop() { this.alive = false; this.shown = false; this.board.set({ marks: [], movable: null }); }
}

/** Für alle am selben Kalendertag dieselbe, mittelleichte Aufgabe. */
export async function dailyPuzzle() {
  const pool = (await loadPuzzles()).filter((p) => p.rating >= 1000 && p.rating < 1500);
  return pool[(today() * 97) % pool.length];
}

export default function puzzles(root, startTheme) {
  const st = { rating: 1000, solved: 0, tried: 0, streak: 0, recent: [], ...store.get('puzzles', {}) };
  let theme = THEMES[startTheme] || startTheme === 'wiederholen' ? startTheme : '';
  let run = null;
  let cur = null;
  let counted = false;
  let alive = true;
  const board = new Board();
  const status = h('div', { class: 'status', role: 'status' }, h('b', {}, 'Aufgaben werden geladen …'));
  const actions = h('div', { class: 'actions' });
  const numbers = h('dl', { class: 'figures' });
  const select = h('select', { id: 'theme', onchange: () => { theme = select.value; next(); } },
    h('option', { value: '' }, 'Alle Motive'), h('option', { value: 'wiederholen' }, 'Meine Fehler wiederholen'), ...Object.entries(THEMES).map(([k, v]) => h('option', { value: k }, v)));
  select.value = theme;
  root.append(h('section', { class: 'table band' }, h('div', { class: 'boardcol' }, board.root),
    h('aside', { class: 'panel' }, h('h1', {}, 'Taktik'), h('label', { for: 'theme' }, 'Motiv'), select, status, actions, numbers)));

  function figures() {
    numbers.replaceChildren(...[['Deine Wertung', Math.round(st.rating)], ['Gelöst', st.solved], ['Serie', st.streak], ['Zu wiederholen', review.due().length]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))));
  }
  /** Zählt jede Aufgabe genau einmal: Der erste Versuch entscheidet. */
  function score(ok) {
    if (counted) return;
    counted = true;
    const expected = 1 / (1 + 10 ** ((cur.rating - st.rating) / 400));
    st.rating = Math.max(400, st.rating + (st.tried < 20 ? 48 : 20) * ((ok ? 1 : 0) - expected));
    st.tried++;
    if (ok) { st.solved++; st.streak++; } else st.streak = 0;
    store.set('puzzles', st);
    review.record(cur.id, ok);
    countToday();
    figures();
  }
  const btn = (t, f, cls = 'second') => h('button', { class: cls, onclick: f }, t);
  const side = () => (run.you === 'w' ? 'Weiß' : 'Schwarz');

  function show(state, reply) {
    if (state === 'why') { status.replaceChildren(h('b', {}, 'Das war es nicht'), h('p', {}, `Darauf antwortet ${run.you === 'w' ? 'Schwarz' : 'Weiß'} mit ${reply}.`)); return; }
    if (state === 'retry') return;
    const help = [btn('Tipp', () => { score(false); run.hint(); }), btn('Lösung zeigen', () => {
      score(false);
      run.reveal();
      status.replaceChildren(h('b', {}, 'So geht es'), h('p', {}, tags()));
      actions.replaceChildren(btn('Nächste Aufgabe', next, 'main'), btn('Noch einmal', again));
    })];
    if (state === 'play') status.replaceChildren(h('b', {}, `${side()} ist am Zug`), h('p', {}, 'Finde den besten Zug.'));
    if (state === 'good') status.replaceChildren(h('b', {}, 'Richtig, weiter'), h('p', {}, 'Es geht noch einen Zug tiefer.'));
    if (state === 'wrong') { score(false); status.replaceChildren(h('b', {}, 'Das war es nicht'), h('p', {}, 'Schau noch einmal hin.')); }
    if (state === 'solved') {
      const clean = !counted;
      score(true);
      status.replaceChildren(h('b', {}, clean ? 'Gelöst' : 'Geschafft'), h('p', {}, tags()));
      actions.replaceChildren(btn('Nächste Aufgabe', next, 'main'), btn('Noch einmal', again));
      actions.firstChild.focus({ preventScroll: true });
    } else actions.replaceChildren(...help);
  }
  const tags = () => `${cur.themes.map((t) => THEMES[t]).join(', ')}. Schwierigkeit ${cur.rating}.`;
  function begin() {
    run?.stop();
    board.set({ marks: [] });
    run = new PuzzleRun(board, cur, show, { explain: true });
    status.replaceChildren(h('b', {}, 'Achte auf den Zug der Gegenseite'), h('p', {}, ''));
    actions.replaceChildren();
  }
  const again = () => begin();
  async function next() {
    let all;
    try { all = await loadPuzzles(); } catch {
      status.replaceChildren(h('b', {}, 'Aufgaben konnten nicht geladen werden'));
      actions.replaceChildren(btn('Erneut versuchen', next, 'main'));
      return;
    }
    if (!alive) return;
    if (theme === 'wiederholen') {
      const due = new Set(review.due());
      const list = all.filter((p) => due.has(p.id));
      if (!list.length) {
        run?.stop();
        const later = Object.keys(review.all()).length;
        status.replaceChildren(h('b', {}, 'Heute ist nichts fällig'), h('p', {}, later ? `${later} ${later === 1 ? 'Aufgabe kommt' : 'Aufgaben kommen'} in den nächsten Tagen wieder.` : 'Aufgaben, die du nicht auf Anhieb löst, landen automatisch hier.'));
        actions.replaceChildren(btn('Neue Aufgaben', () => { theme = select.value = ''; next(); }, 'main'));
        return;
      }
      [cur] = list;
      counted = false;
      begin();
      return;
    }
    const pool = all.filter((p) => !theme || p.themes.includes(theme));
    const fresh = pool.filter((p) => !st.recent.includes(p.id));
    const near = (fresh.length ? fresh : pool).sort((a, b) => Math.abs(a.rating - st.rating) - Math.abs(b.rating - st.rating)).slice(0, 12);
    cur = near[Math.floor(Math.random() * near.length)];
    st.recent = [...st.recent, cur.id].slice(-600);
    store.set('puzzles', st);
    counted = false;
    begin();
  }
  figures();
  next();
  return () => { alive = false; run?.stop(); engine.stop(); };
}
