import { h, paintBoard, STATIC } from './util.js';
import { sprite } from './designs.js';
import { openAdmin } from './admin.js';
import top from './view-top.js';
import { soundOn, setSound } from './sound.js';
import designs from './view-design.js';
import { account } from './account.js';
import konto from './view-account.js';
import home from './view-home.js';
import computer from './view-computer.js';
import puzzles from './view-puzzles.js';
import { sprint, coords } from './view-drills.js';
import analysis from './view-analysis.js';
import { lobby, game } from './view-online.js';
import { learn, lesson, opening } from './view-learn.js';

const ROUTES = {
  '': [home, 'Schach spielen und lernen'], konto: [konto, 'Konto', 'konto'], design: [designs, 'Figuren und Bretter', 'konto'], online: [lobby, 'Online spielen', 'online'], partie: [game, 'Partie', 'online'],
  computer: [computer, 'Gegen den Computer', 'computer'], lernen: [learn, 'Schach lernen', 'lernen'], lektion: [lesson, 'Lektion', 'lernen'],
  eroeffnung: [opening, 'Eröffnung', 'lernen'], falle: [opening, 'Falle', 'lernen'], sprint: [sprint, 'Taktik-Sprint', 'lernen'], koordinaten: [coords, 'Koordinaten', 'lernen'],
  rangliste: [top, 'Rangliste', 'online'], taktik: [puzzles, 'Taktik', 'taktik'], analyse: [analysis, 'Analyse', 'analyse'],
};
/** Ersatz für alles, was einen Server braucht. */
const offline = (root) => root.append(h('section', { class: 'band narrow' }, h('h1', {}, 'Hier nicht verfügbar'),
  h('p', { class: 'lead' }, 'Online-Partien, Konten und die Rangliste brauchen einen Server. Diese Fassung der Seite läuft ohne. Alles andere kannst du ganz normal nutzen.'),
  h('div', { class: 'row' }, h('a', { class: 'btn main', href: '#/computer' }, 'Gegen 190 Computergegner'), h('a', { class: 'btn second', href: '#/lernen' }, 'Schach lernen'))));
if (STATIC) for (const k of ['online', 'partie', 'konto', 'rangliste']) ROUTES[k][0] = offline;
const main = document.getElementById('main');
let cleanup;
document.body.insertAdjacentHTML('afterbegin', sprite());
paintBoard();

function route() {
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  const [view, title, tab] = ROUTES[name] || ROUTES[''];
  cleanup?.();
  cleanup = null;
  // Eigener Behälter je Ansicht: Späte Antworten einer alten Ansicht landen im Leeren.
  const root = h('div', { class: 'view' });
  main.replaceChildren(root);
  document.title = name ? `${title} · Schach` : title;
  for (const a of document.querySelectorAll('header nav a, #account')) a.toggleAttribute('aria-current', a.hash === `#/${tab}`);
  scrollTo(0, 0);
  cleanup = view(root, ...args);
}
const link = document.getElementById('account');
// Drei schnelle Klicks in die rechte obere Ecke öffnen das Admin-Menü.
// Am Handy liegt dort das Menü, deshalb zählt auch der Bereich direkt darüber.
const inCorner = (e) => e.clientX > document.documentElement.clientWidth - 80 && e.clientY < 80;
let taps = [];
let leaving;
addEventListener('pointerdown', (e) => {
  if (STATIC) return;
  taps = inCorner(e) ? [...taps, e.timeStamp].filter((t) => e.timeStamp - t < 1500) : [];
  if (taps.length < 3 || document.querySelector('dialog[open]')) return;
  taps = [];
  clearTimeout(leaving);
  // Erst nach dem Klick öffnen, damit er nicht im Menü landet.
  setTimeout(openAdmin, 250);
}, true);
// In der Ecke liegt der Konto-Link. Er wartet kurz, damit drei Klicks nicht aus der Partie führen.
link.addEventListener('click', (e) => {
  if (STATIC || !e.detail || !inCorner(e) || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  clearTimeout(leaving);
  if (taps.length) leaving = setTimeout(() => { location.hash = link.hash; }, 450);
});
const sound = document.getElementById('sound');
const showSound = () => { sound.classList.toggle('mute', !soundOn()); sound.setAttribute('aria-label', soundOn() ? 'Ton ausschalten' : 'Ton einschalten'); };
sound.addEventListener('click', () => { setSound(!soundOn()); showSound(); });
showSound();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const showUser = () => {
  link.replaceChildren(...(account.user ? [h('span', { class: 'who' }, account.user.name), h('span', { class: 'lvl', title: 'Dein Level' }, String(account.level.level))] : STATIC ? ['Level', h('span', { class: 'lvl' }, String(account.level.level))] : ['Anmelden']));
  if (STATIC) link.hash = '#/design';
};
account.addEventListener('change', showUser);
await account.init();
showUser();
addEventListener('hashchange', route);
route();
