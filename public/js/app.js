import { h } from './util.js';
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
  '': [home, 'Schach spielen und lernen'], konto: [konto, 'Konto', 'konto'], online: [lobby, 'Online spielen', 'online'], partie: [game, 'Partie', 'online'],
  computer: [computer, 'Gegen den Computer', 'computer'], lernen: [learn, 'Schach lernen', 'lernen'], lektion: [lesson, 'Lektion', 'lernen'],
  eroeffnung: [opening, 'Eröffnung', 'lernen'], falle: [opening, 'Falle', 'lernen'], sprint: [sprint, 'Taktik-Sprint', 'lernen'], koordinaten: [coords, 'Koordinaten', 'lernen'],
  taktik: [puzzles, 'Taktik', 'taktik'], analyse: [analysis, 'Analyse', 'analyse'],
};
const main = document.getElementById('main');
let cleanup;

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
const showUser = () => { link.textContent = account.user?.name ?? 'Anmelden'; };
account.addEventListener('change', showUser);
await account.init();
showUser();
addEventListener('hashchange', route);
route();
