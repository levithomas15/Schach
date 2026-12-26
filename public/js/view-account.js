import { Chess } from '/vendor/chess.js';
import { account } from './account.js';
import { achievements } from './achievements.js';
import { h, piece, analyse, parseUci, swap } from './util.js';

const field = (id, label, props = {}) => [h('label', { for: id }, label), h('input', { id, name: id, required: true, ...props })];
const PW = { type: 'password', minlength: 8, maxlength: 200, autocomplete: 'new-password' };

/** Formular mit Fehlermeldung; sperrt den Knopf, solange die Anfrage läuft. */
function form(label, fields, submit, cls = 'main') {
  const error = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { class: cls, type: 'submit' }, label);
  return h('form', { onsubmit: async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const v = Object.fromEntries(new FormData(e.target));
    error.textContent = '';
    button.disabled = true;
    try { await submit(v, e.target); } catch (x) { error.textContent = x.message; } finally { button.disabled = false; }
  } }, ...fields, error, button);
}

export default function konto(root, mode) {
  let alive = true;

  function showCode(code) {
    const copy = h('button', { class: 'second', onclick: async () => {
      try { await navigator.clipboard.writeText(code); copy.textContent = 'Kopiert'; } catch { copy.textContent = 'Bitte abschreiben'; }
    } }, 'Kopieren');
    const head = h('h1', { tabindex: '-1' }, 'Sichere deinen Code');
    swap(root, h('section', { class: 'band narrow' }, head,
      h('p', { class: 'lead' }, 'Falls du dein Passwort vergisst, kommst du nur mit diesem Wiederherstellungscode wieder in dein Konto. Er wird nur jetzt angezeigt.'),
      h('div', { class: 'card' }, h('output', { class: 'code' }, code), h('div', { class: 'row' }, copy, h('button', { class: 'main', onclick: () => profile() }, 'Ich habe ihn gesichert')))));
    head.focus({ preventScroll: true });
  }

  function enter(which) {
    const name = field('username', 'Name', { autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 20 });
    const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Anmelden oder registrieren' },
      ...[['login', 'Anmelden'], ['register', 'Registrieren']].map(([k, t]) => h('button', { 'aria-pressed': String(k === which), onclick: () => enter(k) }, t)));
    const body = {
      register: () => [
        form('Konto erstellen', [...name, h('p', { class: 'note' }, '3 bis 20 Zeichen. Andere sehen diesen Namen, nimm also besser nicht deinen vollen.'), ...field('password', 'Passwort, mindestens 8 Zeichen', PW)],
          async (v) => { const r = await account.register(v.username, v.password); if (alive) showCode(r.code); }),
        h('p', { class: 'note' }, 'Dein bisheriger Fortschritt in diesem Browser wird übernommen. Eine E-Mail-Adresse brauchst du nicht.')],
      login: () => [
        form('Anmelden', [...name, ...field('password', 'Passwort', { type: 'password', autocomplete: 'current-password' })],
          async (v) => { await account.login(v.username, v.password); if (alive) profile(); }),
        h('button', { class: 'link', onclick: () => enter('reset') }, 'Passwort vergessen?')],
      reset: () => [
        form('Neues Passwort setzen', [...name, ...field('code', 'Wiederherstellungscode', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX' }), ...field('password', 'Neues Passwort, mindestens 8 Zeichen', PW)],
          async (v) => { const r = await account.reset(v.username, v.code, v.password); if (alive) showCode(r.code); }),
        h('p', { class: 'note' }, 'Danach bekommst du einen neuen Code, und alle Geräte werden abgemeldet.')],
    }[which]();
    swap(root, h('section', { class: 'band narrow' }, h('h1', {}, which === 'reset' ? 'Passwort vergessen' : 'Dein Konto'),
      h('p', { class: 'lead' }, 'Mit Konto sind dein Lernfortschritt und deine Online-Partien auf jedem Gerät da.'),
      h('div', { class: 'card' }, tabs, ...body)));
  }

  function levelCard() {
    const l = account.level;
    return h('a', { class: 'levelcard', href: '#/design' }, h('b', { class: 'lvl big' }, String(l.level)), h('div', {}, h('b', {}, `Level ${l.level}`),
      h('span', { class: 'meter' }, h('i', { style: `width:${Math.min(100, (l.into / l.need) * 100)}%` })),
      h('span', { class: 'sub' }, `${l.into} von ${l.need} Punkten bis zum nächsten Level. Sieg 50, Remis 25, Niederlage 15, Lektion 30, Eröffnung 20, Taktikaufgabe 5, neuer Computergegner 20.`)), h('span', { class: 'btn main' }, 'Figuren und Bretter'));
  }

  function profile() {
    if (!account.user) { enter('login'); return; }
    const games = h('div', {}, h('p', { class: 'note' }, 'Partien werden geladen …'));
    const badges = h('div', { class: 'badges' });
    const drawBadges = (stats) => badges.replaceChildren(...achievements(account.progress, stats).map((a) => h('div', { class: a.done ? 'done' : '' }, piece(a.icon), h('div', {}, h('b', {}, a.name), h('span', { class: 'sub' }, a.about), a.done ? h('span', {}, 'Geschafft') : h('span', { class: 'meter', role: 'img', 'aria-label': `${a.n} von ${a.goal}` }, h('i', { style: `width:${(a.n / a.goal) * 100}%` }))))));
    drawBadges(null);
    const numbers = h('dl', { class: 'figures wide' });
    const card = h('div', {}, levelCard());
    // Punkte können inzwischen auf dem Server dazugekommen sein.
    account.refresh().then(() => { if (alive && account.user) card.replaceChildren(levelCard()); });
    const saved = h('p', { class: 'note', role: 'status' });
    const out = h('button', { class: 'second', onclick: async () => {
      out.disabled = true;
      try { await account.logout(); if (alive) enter('login'); } catch (e) { saved.textContent = e.message; out.disabled = false; }
    } }, 'Abmelden');
    swap(root,
      h('section', { class: 'band' }, h('div', { class: 'profile' }, h('h1', {}, account.user.name), out), saved, card, numbers, h('h2', { class: 'gap' }, 'Letzte Online-Partien'), games, h('h2', { class: 'gap' }, 'Erfolge'), badges),
      h('section', { class: 'band chapters' }, h('div', { class: 'two' },
        h('div', { class: 'settings' }, h('h2', {}, 'Passwort ändern'), form('Passwort ändern', [
          h('input', { type: 'text', name: 'username', autocomplete: 'username', value: account.user.name, hidden: true }),
          ...field('old', 'Bisheriges Passwort', { type: 'password', autocomplete: 'current-password' }), ...field('password', 'Neues Passwort, mindestens 8 Zeichen', PW)],
        async (v, f) => { await account.password(v.old, v.password); f.reset(); f.querySelector('.error').textContent = 'Geändert. Andere Geräte wurden abgemeldet.'; }, 'second')),
        h('div', { class: 'settings' }, h('h2', {}, 'Konto löschen'), h('p', {}, 'Entfernt Konto und Lernfortschritt endgültig, auch in diesem Browser. In Partien anderer steht dann „Gelöschtes Konto“.'),
          form('Konto endgültig löschen', field('confirm', 'Passwort zur Bestätigung', { type: 'password', autocomplete: 'current-password' }),
            async (v) => { await account.remove(v.confirm); if (alive) enter('register'); }, 'danger')))));

    account.games().then(({ list, stats }) => {
      if (!alive || !account.user) return;
      drawBadges(stats);
      numbers.replaceChildren(...[['Wertung', account.user.rating], ['Partien', stats.total], ['Gewonnen', stats.won], ['Remis', stats.drawn], ['Verloren', stats.lost]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))));
      if (!list.length) { games.replaceChildren(h('p', { class: 'note' }, 'Noch keine. Beendete Online-Partien erscheinen hier.'), h('a', { class: 'btn main', href: '#/online' }, 'Online spielen')); return; }
      games.replaceChildren(h('ul', { class: 'games' }, ...list.map((g) => {
        const end = g.result === 'draw' ? 'Remis' : g.result === g.you ? 'Gewonnen' : 'Verloren';
        return h('li', {}, h('button', { onclick: () => {
          const c = new Chess();
          for (const [k, v] of Object.entries({ White: g.w, Black: g.b, Result: g.result === 'draw' ? '1/2-1/2' : g.result === 'w' ? '1-0' : '0-1' })) c.setHeader(k, v);
          for (const m of g.moves) c.move(parseUci(m));
          analyse(c.pgn(), g.you === 'b');
        } }, piece(`${g.you}k`), h('b', {}, `gegen ${g.you === 'w' ? g.b : g.w}`), h('span', { class: 'sub' }, `${g.tc}, ${new Date(g.played).toLocaleDateString('de-DE')}`), h('span', { class: `end ${end}` }, end), h('span', { class: 'sub go' }, 'Analysieren')));
      })));
    }).catch((e) => { if (alive) games.replaceChildren(h('p', { class: 'error' }, e.message)); });
  }

  if (account.user) profile(); else enter(mode === 'registrieren' ? 'register' : 'login');
  return () => { alive = false; };
}
