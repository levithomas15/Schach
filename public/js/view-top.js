import { account } from './account.js';
import { h } from './util.js';

export default function top(root) {
  let alive = true;
  const box = h('div', {}, h('p', { class: 'note' }, 'Wird geladen …'));
  root.append(h('section', { class: 'band' }, h('h1', {}, 'Rangliste'),
    h('p', { class: 'lead' }, 'Gewertet werden Online-Partien zwischen zwei Konten. Alle beginnen bei 1200.'), box));
  account.top().then(({ list }) => {
    if (!alive) return;
    if (!list.length) { box.replaceChildren(h('p', {}, 'Noch hat niemand gewertet gespielt. Der erste Platz ist frei.'), h('p', {}, h('a', { class: 'btn main', href: '#/online' }, 'Online spielen'))); return; }
    box.replaceChildren(h('table', { class: 'ranks' }, h('thead', {}, h('tr', {}, ...['Platz', 'Name', 'Wertung', 'Partien'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...list.map((u, i) => h('tr', { class: u.name === account.user?.name ? 'me' : '' }, h('td', {}, String(i + 1)), h('td', {}, h('b', {}, u.name), h('span', { class: 'lvl' }, String(u.level))), h('td', {}, String(u.rating)), h('td', {}, String(u.rated)))))));
  }).catch((e) => { if (alive) box.replaceChildren(h('p', { class: 'error' }, e.message)); });
  return () => { alive = false; };
}
