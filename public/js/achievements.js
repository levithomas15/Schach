import { h, piece, STATIC } from './util.js';
import { CHAPTERS, LESSONS } from './lessons.js';
import { BOTS } from './bots.js';
import { TRAPS, OPENINGS } from './openings.js';

const has = (list, ids) => ids.filter((x) => (list || []).includes(x)).length;
const ids = (list) => list.map((o) => o.id);
/** [Figur, Name, Bedingung, Stand, Ziel]. p: Fortschritt, s: Online-Statistik */
const LIST = [
  ['wp', 'Erster Schritt', 'Eine Lektion geschafft', (p) => (p.lessons || []).length, 1],
  ['wn', 'Figurenkenner', 'Alle Figuren gelernt', (p) => has(p.lessons, CHAPTERS[0].lessons.map((l) => `${CHAPTERS[0].id}/${l.id}`)), CHAPTERS[0].lessons.length],
  ['wk', 'Ausgelernt', 'Alle Lektionen geschafft', (p) => has(p.lessons, LESSONS.map((l) => l.key)), LESSONS.length],
  ['bn', 'Fallensteller', 'Drei Fallen fehlerfrei', (p) => has(p.openings, ids(TRAPS)), 3],
  ['wb', 'Eröffnungskenner', 'Sechs Eröffnungen fehlerfrei', (p) => has(p.openings, ids(OPENINGS)), 6],
  ['bp', 'Taktiker', '10 Aufgaben gelöst', (p) => p.puzzles?.solved || 0, 10],
  ['bb', 'Kombinierer', '100 Aufgaben gelöst', (p) => p.puzzles?.solved || 0, 100],
  ['br', 'Sprinter', '15 im Taktik-Sprint', (p) => p.sprint || 0, 15],
  ['wr', 'Adlerauge', '15 Koordinaten in 30 Sekunden', (p) => p.coords || 0, 15],
  ['bk', 'Dranbleiber', 'Sieben Tage in Folge geübt', (p) => p.days?.best || 0, 7],
  ['wp', 'Aufsteiger', '25 Computergegner besiegt', (p) => (p.bots || []).length, 25],
  ['wk', 'Beast Mode', 'Mr Beast gefunden und besiegt', (p) => has((p.bots || []).map(String), [String(BOTS.find((b) => b.name === 'Mr Beast').id)]), 1],
  ['wq', 'Erster Sieg', 'Eine Online-Partie gewonnen', (p, s) => s?.won || 0, 1],
  ['bq', 'Siegertyp', 'Zehn Online-Partien gewonnen', (p, s) => s?.won || 0, 10],
];
export const achievements = (p, s) => LIST.map(([icon, name, about, get, goal]) => {
  const n = Math.min(goal, get(p, s));
  return { icon, name, about, n, goal, done: n >= goal };
});
export const badges = (p, s) => h('div', { class: 'badges' }, ...achievements(p, s).filter((a) => !STATIC || !a.about.includes('Online')).map((a) =>
  h('div', { class: a.done ? 'done' : '' }, piece(a.icon), h('div', {}, h('b', {}, a.name), h('span', { class: 'sub' }, a.about),
    a.done ? h('span', {}, 'Geschafft') : h('span', { class: 'meter', role: 'img', 'aria-label': `${a.n} von ${a.goal}` }, h('i', { style: `width:${(a.n / a.goal) * 100}%` }))))));
