import { Board } from './board.js';
import { h, piece, store, STATIC } from './util.js';
import { dailyPuzzle, PuzzleRun } from './view-puzzles.js';
import { CHAPTERS } from './lessons.js';
import { doneLessons, nextLesson } from './view-learn.js';

export default function home(root) {
  const board = new Board({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' });
  const caption = h('p', { class: 'caption', role: 'status' }, 'Aufgabe des Tages');
  let run = null;
  let alive = true;
  const done = doneLessons();
  const next = nextLesson();
  root.append(
    h('section', { class: 'hero band' },
      h('div', { class: 'pitch' }, h('h1', {}, 'Schach spielen und lernen'),
        h('p', {}, STATIC ? 'Fordere 190 Computergegner heraus, trainiere Taktik oder lerne das Spiel von Grund auf. Kostenlos und ohne Anmeldung.' : 'Tritt online gegen andere an, übe gegen den Computer oder lerne das Spiel von Grund auf. Kostenlos, auch ohne Konto.'),
        h('div', { class: 'row' }, STATIC ? '' : h('a', { class: 'btn main', href: '#/online' }, 'Online spielen'), h('a', { class: STATIC ? 'btn main' : 'btn ghost', href: '#/computer' }, store.get('computer', null)?.over === null ? 'Partie fortsetzen' : 'Gegen den Computer')),
        h('a', { class: 'plain', href: next ? `#/lektion/${next.key}` : '#/lernen' }, done.size && next ? `Weiterlernen: ${next.title}` : 'Neu beim Schach? Hier anfangen')),
      h('div', { class: 'daily' }, board.root, caption)),
    h('section', { class: 'band' }, h('h2', { class: 'big' }, 'Dein Weg zum starken Spiel'),
      h('div', { class: 'path' }, ...CHAPTERS.map((c) => {
        const n = c.lessons.filter((l) => done.has(`${c.id}/${l.id}`)).length;
        const first = c.lessons.find((l) => !done.has(`${c.id}/${l.id}`)) || c.lessons[0];
        return h('a', { href: `#/lektion/${c.id}/${first.id}` }, piece(c.piece), h('b', {}, c.title), h('span', {}, `${n} von ${c.lessons.length} Lektionen`),
          h('i', { class: 'meter' }, h('i', { style: `width:${(n / c.lessons.length) * 100}%` })));
      }))),
    h('section', { class: 'yellow band' }, h('div', {}, h('h2', { class: 'big' }, 'Aus Fehlern lernen'), h('p', { class: 'lead' }, 'Stockfish prüft deine Partie Zug für Zug, markiert Patzer und zeigt, was besser gewesen wäre.')),
      h('div', { class: 'row' }, h('a', { class: 'btn dark', href: '#/analyse' }, 'Partie analysieren'), h('a', { class: 'btn dark', href: '#/taktik' }, 'Taktik trainieren'))));

  dailyPuzzle().then((p) => {
    if (!alive) return;
    run = new PuzzleRun(board, p, (state) => {
      const side = run.you === 'w' ? 'Weiß' : 'Schwarz';
      caption.replaceChildren(...{
        play: [`Aufgabe des Tages: ${side} am Zug. Finde den besten Zug.`],
        good: ['Richtig. Und weiter?'],
        wrong: ['Das war es nicht. Versuch es noch einmal.'],
        solved: ['Gelöst! ', h('a', { href: '#/taktik' }, 'Mehr Aufgaben')],
      }[state]);
    });
  }).catch(() => { caption.textContent = ''; });
  return () => { alive = false; run?.stop(); };
}
