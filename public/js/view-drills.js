import { Board } from './board.js';
import { PuzzleRun } from './view-puzzles.js';
import { h, store, touchDay, loadPuzzles, clock, review } from './util.js';

const SPRINT_MS = 180_000;
const COORD_MS = 30_000;

function layout(root, title, about, opts) {
  const board = new Board(opts);
  const status = h('div', { class: 'status', role: 'status' });
  const actions = h('div', { class: 'actions' });
  const numbers = h('dl', { class: 'figures' });
  root.append(h('section', { class: 'table band' }, h('div', { class: 'boardcol' }, board.root),
    h('aside', { class: 'panel' }, h('a', { href: '#/lernen', class: 'back' }, 'Lernen'), h('h1', {}, title), status, actions, numbers, h('p', { class: 'explain after' }, about))));
  return {
    board, actions,
    say: (a, b = '') => status.replaceChildren(h('b', {}, a), h('p', {}, b)),
    figures: (list) => numbers.replaceChildren(...list.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v))))),
    button: (t, f, cls = 'main') => h('button', { class: cls, onclick: f }, t),
  };
}

/** Taktik auf Zeit. Aufgaben werden schwerer; Fehler wandern in die Wiederholung. */
export function sprint(root) {
  const ui = layout(root, 'Taktik-Sprint', 'Löse in drei Minuten so viele Aufgaben, wie du kannst. Beim dritten Fehler ist Schluss.',
    { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' });
  let run = null;
  let timer = null;
  let end = 0;
  let score = 0;
  let misses = 0;
  let pool = [];
  let last = '';
  let alive = true;
  const missed = new Map();
  const figures = () => {
    const now = [clock(Math.max(0, end - performance.now())), score, misses].join();
    if (now === last) return;
    last = now;
    ui.figures([['Zeit', now.split(',')[0]], ['Gelöst', score], ['Fehler', `${misses} von 3`], ['Rekord', store.get('sprint', 0)]]);
  };

  function stop() {
    clearInterval(timer);
    timer = null;
    run?.stop();
    const best = store.get('sprint', 0);
    if (score > best) store.set('sprint', score);
    touchDay();
    last = '';
    figures();
    ui.say(score > best ? `Neuer Rekord: ${score}` : `${score} gelöst`, missed.size ? 'Die verpatzten Aufgaben kommen morgen in deine Wiederholung.' : '');
    ui.actions.replaceChildren(ui.button('Noch einmal', start), ...(missed.size ? [ui.button('Letzten Fehler ansehen', () => {
      const p = [...missed.values()].at(-1);
      run = new PuzzleRun(ui.board, p, () => {});
      run.reveal();
    }, 'second')] : []));
  }
  function next() {
    run?.stop();
    const goal = 500 + (score + misses) * 60;
    const near = pool.sort((a, b) => Math.abs(a.rating - goal) - Math.abs(b.rating - goal)).slice(0, 15);
    const p = near[Math.floor(Math.random() * near.length)];
    pool = pool.filter((x) => x !== p);
    run = new PuzzleRun(ui.board, p, (state) => {
      if (!timer) return;
      if (state === 'play') ui.say(`${run.you === 'w' ? 'Weiß' : 'Schwarz'} ist am Zug`);
      if (state === 'solved') { score++; figures(); setTimeout(() => { if (timer) next(); }, 250); }
      if (state === 'wrong') {
        misses++;
        missed.set(p.id, p);
        review.record(p.id, false);
        figures();
        run.alive = false;
        ui.say('Falsch');
        setTimeout(() => { if (timer) (misses >= 3 ? stop : next)(); }, 600);
      }
    }, { quick: true });
  }
  async function start() {
    ui.actions.replaceChildren();
    try { pool = [...await loadPuzzles()]; } catch {
      ui.say('Aufgaben konnten nicht geladen werden');
      ui.actions.replaceChildren(ui.button('Erneut versuchen', start));
      return;
    }
    if (!alive) return;
    score = misses = 0;
    missed.clear();
    end = performance.now() + SPRINT_MS;
    timer = setInterval(() => { figures(); if (performance.now() >= end) stop(); }, 100);
    next();
  }
  end = performance.now() + SPRINT_MS;
  ui.say('Bereit?', 'Die Aufgaben werden nach und nach schwerer.');
  ui.actions.append(ui.button('Los', start));
  figures();
  return () => { alive = false; clearInterval(timer); timer = null; run?.stop(); };
}

/** Feldnamen finden. Wer Koordinaten sofort sieht, liest Notation und Varianten leichter. */
export function coords(root) {
  let target = null;
  let timer = null;
  let flash = null;
  let end = 0;
  let score = 0;
  const goal = h('div', { class: 'target', 'aria-live': 'assertive' });
  const ui = layout(root, 'Koordinaten', 'Tippe in 30 Sekunden so viele genannte Felder an, wie du kannst. Trick: Das Feld a1 ist dunkel, und e4 liegt vor dem weißen König.', { onSquare: hit });
  ui.board.root.classList.add('blind');
  ui.board.root.before(goal);
  const figures = () => ui.figures([['Zeit', timer ? Math.ceil(Math.max(0, end - performance.now()) / 1000) : 30], ['Treffer', score], ['Rekord', store.get('coords', 0)]]);
  const pick = () => {
    const old = target;
    do target = 'abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)); while (target === old);
    goal.textContent = target;
  };
  function hit(sq) {
    if (!timer) return;
    clearTimeout(flash);
    if (sq === target) { score++; ui.board.set({ wrong: null }); pick(); figures(); return; }
    ui.board.set({ wrong: sq });
    ui.say(`Das war ${sq}`);
    flash = setTimeout(() => ui.board.set({ wrong: null }), 350);
  }
  function start() {
    score = 0;
    end = performance.now() + COORD_MS;
    ui.say('');
    ui.actions.replaceChildren();
    clearInterval(timer);
    timer = setInterval(() => {
      if (performance.now() < end) { figures(); return; }
      clearInterval(timer);
      timer = null;
      const best = store.get('coords', 0);
      if (score > best) store.set('coords', score);
      goal.textContent = '';
      figures();
      ui.say(score > best ? `Neuer Rekord: ${score}` : `${score} Treffer`);
      ready('Noch einmal');
    }, 100);
    pick();
    figures();
    ui.board.el.focus({ preventScroll: true });
  }
  const ready = (t) => ui.actions.replaceChildren(ui.button(t, start), ui.button('Brett drehen', () => ui.board.set({ flip: !ui.board.state.flip }), 'second'));
  ready('Los');
  ui.say('Bereit?', 'Das gesuchte Feld erscheint groß am Brett.');
  figures();
  return () => { clearInterval(timer); clearTimeout(flash); };
}
