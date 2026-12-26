import { Chess } from '../vendor/chess.js';
import { Board } from './board.js';
import { engine } from './engine.js';
import { CHAPTERS, LESSONS } from './lessons.js';
import { OPENINGS, TRAPS } from './openings.js';
import { h, piece, san, store, uci, parseUci, THEMES, review, todayCount, DAILY, touchDay, streak } from './util.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const doneLessons = () => new Set(store.get('lessons', []));
export const nextLesson = () => { const d = doneLessons(); return LESSONS.find((l) => !d.has(l.key)); };

export function learn(root) {
  const done = doneLessons();
  const next = nextLesson();
  const known = new Set(store.get('openings', []));
  const due = review.due().length;
  const solved = todayCount();
  const allDone = LESSONS.filter((l) => done.has(l.key)).length;
  const task = (ok, href, title, about) => h('li', {}, h('a', { href, class: ok ? 'ok' : '' }, h('b', {}, title), h('span', {}, about)));
  const lineTiles = (list, path) => h('div', { class: 'tiles wide' }, ...list.map((o) =>
    h('a', { href: `#/${path}/${o.id}` }, h('b', {}, o.name), h('span', {}, known.has(o.id) ? `${o.level}, gekonnt` : o.level))));
  root.append(
    h('section', { class: 'band' }, h('h1', {}, 'Schach lernen'),
      h('p', { class: 'lead' }, `${allDone} von ${LESSONS.length} Lektionen geschafft. ${streak() > 1 ? `Du übst seit ${streak()} Tagen in Folge, stark. Dein Plan für heute:` : 'Lieber jeden Tag kurz als einmal lang:'}`),
      h('ol', { class: 'plan' },
        task(!due, '#/taktik/wiederholen', 'Fehler wiederholen', due ? `${due} ${due === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} heute fällig` : 'Heute ist nichts fällig'),
        next ? task(false, `#/lektion/${next.key}`, next.title, done.size ? 'Deine nächste Lektion' : 'Mit der ersten Lektion beginnen') : task(true, '#/analyse', 'Eigene Partie prüfen', 'Alle Lektionen geschafft'),
        task(solved >= DAILY, '#/taktik', `${DAILY} Taktikaufgaben`, solved >= DAILY ? 'Für heute geschafft' : `Heute ${solved} von ${DAILY}`))),
    h('section', { class: 'band chapters' }, ...CHAPTERS.map((c) => h('article', {}, piece(c.piece), h('div', {}, h('h2', {}, c.title), h('p', {}, c.about)),
      h('ul', {}, ...c.lessons.map((l) => {
        const ok = done.has(`${c.id}/${l.id}`);
        return h('li', {}, h('a', { href: `#/lektion/${c.id}/${l.id}`, class: ok ? 'ok' : '' }, l.title, ok ? h('span', {}, 'geschafft') : ''));
      }))))),
    h('section', { class: 'band' }, h('h2', { class: 'big' }, 'Schneller sehen'),
      h('p', { class: 'lead' }, 'Muster erkennst du durch Tempo und Wiederholung.'),
      h('div', { class: 'tiles wide' }, ...[
        ['#/sprint', 'Taktik-Sprint', `Drei Minuten, drei Fehler. Rekord: ${store.get('sprint', 0)}`],
        ['#/koordinaten', 'Koordinaten', `Felder blind finden. Rekord: ${store.get('coords', 0)}`],
        ['#/taktik/wiederholen', 'Fehlertraining', 'Verpatztes kommt nach 1, 3, 7 und 21 Tagen wieder'],
      ].map(([href, t, about]) => h('a', { href }, h('b', {}, t), h('span', {}, about))))),
    h('section', { class: 'yellow band stack' }, h('h2', { class: 'big' }, 'Fallen und Tricks'), h('p', { class: 'lead' }, 'Stelle sie, und lerne, wie du ihnen entgehst.'), lineTiles(TRAPS, 'falle')),
    h('section', { class: 'band' }, h('h2', { class: 'big' }, 'Eröffnungen üben'), h('p', { class: 'lead' }, 'Erst ansehen, dann aus dem Kopf nachspielen.'),
      ...[['w', 'Mit Weiß'], ['b', 'Mit Schwarz']].map(([side, t]) => h('div', {}, h('h3', {}, t), lineTiles(OPENINGS.filter((o) => o.side === side), 'eroeffnung')))));
}

export function lesson(root, chapterId, lessonId) {
  const l = LESSONS.find((x) => x.key === `${chapterId}/${lessonId}`);
  if (!l) { location.replace('#/lernen'); return undefined; }
  let i = 0;
  let run = 0; // macht verspätete Antworten alter Schritte ungültig
  const board = new Board();
  const progress = h('div', { class: 'steps' });
  const text = h('p', { class: 'explain' });
  const status = h('div', { class: 'status', role: 'status' });
  const actions = h('div', { class: 'actions' });
  root.append(h('section', { class: 'table band' }, h('div', { class: 'boardcol' }, board.root),
    h('aside', { class: 'panel' }, h('a', { href: '#/lernen', class: 'back' }, l.chapter.title), h('h1', {}, l.title), progress, text, status, actions)));
  const btn = (t, f, cls = 'second') => h('button', { class: cls, onclick: f }, t);
  const say = (a, b = '') => status.replaceChildren(h('b', {}, a), h('p', {}, b));

  function finish(msg) {
    const last = i === l.steps.length - 1;
    run++;
    board.set({ movable: null, marks: [], wrong: null });
    if (msg) say('Richtig', msg);
    if (!last) actions.replaceChildren(btn('Weiter', () => { i++; step(); }, 'main'), l.steps[i].type === 'text' ? '' : btn('Noch einmal', step));
    else {
      const d = doneLessons();
      d.add(l.key);
      store.set('lessons', [...d]);
      touchDay();
      const n = LESSONS[LESSONS.findIndex((x) => x.key === l.key) + 1];
      actions.replaceChildren(
        n ? h('a', { class: 'btn main', href: `#/lektion/${n.key}` }, `Nächste Lektion: ${n.title}`) : h('a', { class: 'btn main', href: '#/computer' }, 'Partie gegen den Computer'),
        l.theme ? h('a', { class: 'btn second', href: `#/taktik/${l.theme}` }, `${THEMES[l.theme]} üben`) : '', btn('Noch einmal', () => { i = 0; step(); }));
      progress.replaceChildren(...l.steps.map(() => h('i', { class: 'on' })));
    }
    actions.firstChild.focus({ preventScroll: true });
  }

  function step() {
    const st = l.steps[i];
    const me = ++run;
    const live = () => run === me;
    progress.replaceChildren(...l.steps.map((_, k) => h('i', { class: k < i ? 'on' : k === i ? 'now' : '' })));
    text.textContent = st.text;
    status.replaceChildren();
    actions.replaceChildren();
    const chess = new Chess(st.fen, { skipValidation: true });
    const base = { fen: st.fen, last: st.last || null, arrows: st.arrows || [], marks: st.marks || [], stars: st.stars || [], wrong: null, movable: null };
    if (st.type === 'text') { board.set(base); finish(); return; }

    if (st.type === 'stars') {
      let left = [...st.stars];
      let count = 0;
      board.set({ ...base, movable: 'w', onMove: (m) => {
        chess.move(m);
        count++;
        left = left.filter((x) => x !== m.to);
        // Weiß bleibt am Zug.
        const fen = chess.fen().replace(' b ', ' w ').replace(/ [a-h][36] /, ' - ');
        chess.load(fen, { skipValidation: true });
        board.set({ fen, last: uci(m), stars: left });
        if (!left.length) finish(`Alle Sterne in ${count} Zügen.`);
        else if (!chess.moves().length) say('Hier geht es nicht weiter', 'Fang noch einmal an.');
        else say(left.length === 1 ? 'Noch ein Stern' : `Noch ${left.length} Sterne`);
      } });
      say(`${left.length} Sterne`, 'Zieh die Figur oder tippe erst sie und dann das Zielfeld an.');
      actions.replaceChildren(btn('Neu beginnen', step));
      return;
    }

    if (st.type === 'move') {
      const line = st.then || [];
      let at = -1; // -1: erster Zug, danach Index des erwarteten Zugs in line
      const reset = async () => {
        await wait(900);
        if (live()) board.set({ fen: chess.fen(), last: base.last, movable: 'w', wrong: null });
      };
      const onMove = async (m, u) => {
        const test = new Chess(chess.fen(), { skipValidation: true });
        test.move(m);
        const ok = at >= 0 ? line[at] === u : st.accept === 'any' ? true : st.accept === 'mate' ? test.isCheckmate() : st.accept.includes(u);
        board.set({ fen: test.fen(), last: u, movable: null, arrows: [], marks: [], wrong: ok ? null : m.to });
        if (!ok) {
          if (test.isStalemate()) say('Patt', 'Schwarz hat keinen Zug mehr, steht aber nicht im Schach. Nur remis.');
          else say('Noch nicht', st.accept === 'mate' ? 'Der König hat noch eine Abwehr.' : st.hint);
          reset();
          return;
        }
        chess.move(m);
        if (at + 1 >= line.length) { finish(st.done); return; }
        say('Richtig', 'Und jetzt?');
        await wait(700);
        if (!live()) return;
        chess.move(parseUci(line[at + 1]));
        base.last = line[at + 1];
        at += 2;
        board.set({ fen: chess.fen(), last: base.last, movable: 'w' });
      };
      board.set({ ...base, movable: 'w', onMove });
      say('Weiß ist am Zug');
      actions.replaceChildren(btn('Tipp', () => say('Tipp', st.hint)));
      return;
    }

    // play: gegen die Engine zu Ende spielen
    const over = (a, b) => { run++; say(a, b); board.set({ movable: null }); actions.replaceChildren(btn('Noch einmal', step, 'main')); };
    const onMove = async (m) => {
      chess.move(m);
      board.set({ fen: chess.fen(), last: uci(m), movable: null, marks: [] });
      if (chess.isCheckmate()) { finish(`Matt in ${chess.moveNumber() - 1} Zügen.`); return; }
      if (chess.isStalemate()) { over('Patt', 'Schwarz hat keinen Zug mehr. Lass dem König immer ein Feld, solange du kein Schach gibst.'); return; }
      const r = await engine.go(chess.fen(), { depth: 10 }).catch(() => null);
      if (!live()) return;
      if (!r?.best) { over('Engine nicht geladen', 'Prüfe deine Verbindung und versuch es erneut.'); return; }
      await wait(250);
      if (!live()) return;
      const reply = chess.move(parseUci(r.best));
      board.set({ fen: chess.fen(), last: uci(reply) });
      // Erst nach der Antwort werten: Die neue Figur darf nicht sofort geschlagen werden.
      if (st.goal === 'promote' && m.promotion && 'qr'.includes(m.promotion) && chess.get(m.to)?.color === 'w') { finish('Der Bauer ist durch.'); return; }
      if (chess.isInsufficientMaterial()) { over('Remis', 'Deine Figur ist verloren. Achte darauf, dass der König sie nicht schlagen kann.'); return; }
      if (chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves()) { over('Remis', 'Die Stellung hat sich wiederholt oder es ging zu lange. Versuch es mit mehr Plan.'); return; }
      board.set({ movable: 'w' });
    };
    board.set({ ...base, movable: 'w', onMove });
    say('Du spielst Weiß', st.goal === 'mate' ? 'Ziel: Schachmatt.' : 'Ziel: Bauer auf die achte Reihe.');
    actions.replaceChildren(btn('Neu beginnen', step), btn('Tipp', async () => {
      const fen = chess.fen();
      if (chess.turn() !== 'w') return;
      const r = await engine.go(fen, { depth: 14 }).catch(() => null);
      if (live() && r?.best && chess.fen() === fen) board.set({ arrows: [r.best.slice(0, 4)] });
    }));
  }
  step();
  return () => { run++; engine.stop(); };
}

export function opening(root, id) {
  const o = [...OPENINGS, ...TRAPS].find((x) => x.id === id);
  const group = TRAPS.includes(o) ? TRAPS : OPENINGS;
  if (!o) { location.replace('#/lernen'); return undefined; }
  const chess = new Chess();
  const line = o.line.split(' ').map((m) => chess.move(m));
  let mode = 'watch';
  let at = 0;
  let errors = 0;
  let run = 0;
  const board = new Board({ flip: o.side === 'b' });
  const status = h('div', { class: 'status', role: 'status' });
  const list = h('p', { class: 'line' });
  const actions = h('div', { class: 'actions' });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Modus' }, h('button', { onclick: () => start('watch') }, 'Ansehen'), h('button', { onclick: () => start('drill') }, 'Üben'));
  root.append(h('section', { class: 'table band' }, h('div', { class: 'boardcol' }, board.root),
    h('aside', { class: 'panel' }, h('a', { href: '#/lernen', class: 'back' }, group === TRAPS ? 'Fallen und Tricks' : 'Eröffnungen'), h('h1', {}, o.name), h('p', { class: 'explain' }, o.idea), o.defense ? h('p', {}, h('b', {}, 'So entgehst du ihr: '), o.defense) : '', seg, status, list, actions)));
  const btn = (t, f, cls = 'second', off = false) => h('button', { class: cls, onclick: f, disabled: off }, t);
  const say = (a, b = '') => status.replaceChildren(h('b', {}, a), h('p', {}, b));
  const mine = (k) => line[k]?.color === o.side;
  const label = (k) => `${Math.floor(k / 2) + 1}.${k % 2 ? '..' : ''} ${san(line[k].san)}`;

  function draw(extra = {}) {
    board.set({ fen: at ? line[at - 1].after : line[0].before, last: at ? uci(line[at - 1]) : null, movable: null, arrows: [], wrong: null, ...extra });
    list.textContent = line.slice(0, at).map((m, k) => (k % 2 ? '' : `${k / 2 + 1}. `) + san(m.san)).join(' ');
  }
  function watch(n) {
    at = Math.max(0, Math.min(line.length, n));
    draw();
    say(at ? label(at - 1) : 'Grundstellung', at ? o.notes[at - 1] || '' : `${line.length} Halbzüge, Zug für Zug erklärt.`);
    actions.replaceChildren(btn('Zurück', () => watch(at - 1), 'second', !at), at < line.length ? btn('Nächster Zug', () => watch(at + 1), 'main') : btn('Jetzt üben', () => start('drill'), 'main'));
  }
  async function drill() {
    const me = run;
    if (at >= line.length) {
      draw();
      touchDay();
      if (!errors) { const k = new Set(store.get('openings', [])); k.add(o.id); store.set('openings', [...k]); }
      say(errors ? 'Durchgespielt' : 'Fehlerfrei', errors ? `${errors} Fehler. Beim nächsten Mal sitzt es.` : 'Diese Variante kannst du.');
      const other = group[(group.indexOf(o) + 1) % group.length];
      actions.replaceChildren(btn('Noch einmal', () => start('drill'), 'main'), h('a', { class: 'btn second', href: `#/${group === TRAPS ? 'falle' : 'eroeffnung'}/${other.id}` }, other.name));
      return;
    }
    if (!mine(at)) {
      draw();
      await wait(550);
      if (me !== run) return;
      at++;
      drill();
      return;
    }
    draw({ movable: o.side, onMove: async (m, u) => {
      if (u === uci(line[at])) { at++; say(label(at - 1), o.notes[at - 1] || 'Richtig.'); drill(); return; }
      errors++;
      const again = new Chess(m.before);
      again.move(m);
      board.set({ fen: again.fen(), last: u, movable: null, wrong: m.to });
      say('Nicht der Zug dieser Variante', 'Er muss nicht schlecht sein, aber hier üben wir eine andere Fortsetzung.');
      await wait(900);
      if (me === run) drill();
    } });
    if (!status.childNodes.length) say('Du bist am Zug', `Spiele die Züge von ${o.side === 'w' ? 'Weiß' : 'Schwarz'}.`);
    actions.replaceChildren(btn('Zug zeigen', () => { errors++; board.set({ arrows: [uci(line[at])] }); }));
  }
  function start(m) {
    run++;
    mode = m;
    [...seg.children].forEach((b, k) => b.setAttribute('aria-pressed', (k === 0) === (mode === 'watch')));
    status.replaceChildren();
    at = 0;
    errors = 0;
    if (mode === 'watch') watch(0); else drill();
  }
  const keys = (e) => {
    if (mode !== 'watch') return;
    if (e.key === 'ArrowRight') watch(at + 1);
    if (e.key === 'ArrowLeft') watch(at - 1);
  };
  addEventListener('keydown', keys);
  start('watch');
  return () => { run++; removeEventListener('keydown', keys); };
}
