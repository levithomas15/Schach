// Figurensätze und Brettfarben. level = ab welchem Konto-Level sie nutzbar sind.
// Alle Figuren entstehen aus denselben Formen auf einem Feld von 100 x 100, Licht kommt von links oben.
const foot = (w) => [`M${50 - w + 5} 73H${50 + w - 5}Q${50 + w - 1} 73 ${50 + w - 1} 77T${50 + w - 5} 81H${50 - w + 5}Q${50 - w + 1} 81 ${50 - w + 1} 77T${50 - w + 5} 73Z`,
  `M${50 - w + 1} 80H${50 + w - 1}Q${50 + w + 4} 82 ${50 + w + 4} 88Q${50 + w + 4} 91 ${50 + w + 1} 91H${50 - w - 1}Q${50 - w - 4} 91 ${50 - w - 4} 88Q${50 - w - 4} 82 ${50 - w + 1} 80Z`];
const stem = (y, top, low) => `M${50 - top} ${y}C${50 - top} ${y + 18} ${50 - low} 62 ${50 - low} 75H${50 + low}C${50 + low} 62 ${50 + top} ${y + 18} ${50 + top} ${y}Z`;
const ring = (y, w, h = 5) => `M${50 - w} ${y}H${50 + w}Q${50 + w + 3} ${y + h / 2} ${50 + w} ${y + h}H${50 - w}Q${50 - w - 3} ${y + h / 2} ${50 - w} ${y}Z`;
const ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

/** body: gefüllte Teile von hinten nach vorn; line: feine Innenlinien. */
export const SHAPES = {
  p: { body: [stem(46, 7, 16), ...foot(20), ball(50, 32, 13.5), ring(44, 12)], line: [] },
  r: { body: [stem(38, 14, 19), ...foot(24), 'M29 17Q29 15 31 15H37Q39 15 39 17V22H45V17Q45 15 47 15H53Q55 15 55 17V22H61V17Q61 15 63 15H69Q71 15 71 17V31Q71 36 65 38H35Q29 36 29 31Z', ring(37, 16)], line: ['M31 28H69'] },
  n: { body: ['M33 76C33 63 50 60 51 46C45 51 39 50 35 54C32 58 27 61 23 58C18 55 18 50 21 46C26 40 26 32 32 26C35 22 38 20 41 19L41 9C46 11 50 14 53 18C70 21 80 37 79 56C78 64 76 70 74 76Z', ...foot(24)], line: ['M54 19C67 26 72 42 69 66', 'M51 46C54 42 54 38 53 35', 'M24 52L28 50'], dot: [[39, 31, 2.8]] },
  b: { body: [stem(45, 7, 18), ...foot(22), 'M50 14C62 21 68 32 61 43H39C32 32 38 21 50 14Z', ball(50, 11.5, 4.5), ring(42, 14)], line: ['M58 21L50 31'] },
  q: { body: [stem(46, 10, 19), ...foot(24), 'M35 43L24 20L37 29L41 13L50 27L59 13L63 29L76 20L65 43Z', ball(24, 18, 4), ball(41, 11.5, 4), ball(59, 11.5, 4), ball(76, 18, 4), ring(42, 17)], line: ['M36.5 37H63.5'] },
  k: { body: [stem(47, 11, 19), ...foot(24), 'M47 3H53V8H58V14H53V22H47V14H42V8H47Z', 'M36 44L29 27C36 18 64 18 71 27L64 44Z', ring(43, 17)], line: ['M34 37H66', 'M50 21V37'] },
};
const HARTWIG = {
  p: { body: ['M34 52H66V84H34Z'] }, r: { body: ['M24 32H76V84H24Z'] }, n: { body: ['M24 32H50V58H76V84H24Z'], line: ['M50 58V84', 'M24 58H50'] },
  b: { body: ['M22 38L36 24L50 40L64 24L78 38L63 54L78 70L64 84L50 68L36 84L22 70L37 54Z'] },
  q: { body: ['M24 40H76V86H24Z', ball(50, 24, 16)] }, k: { body: ['M24 40H76V86H24Z', 'M50 4L70 24L50 44L30 24Z'] },
};
// [hell, mittel, dunkel, Kontur, Linie]
export const SETS = {
  staunton: { name: 'Staunton', level: 1, w: ['#ffffff', '#f3ead7', '#c9b691', '#3a2f22', '#8d7a59'], b: ['#6d7285', '#2f3344', '#12141f', '#07080d', '#a4aac2'] },
  klassik: { name: 'Klassik', level: 1, sprite: '/img/pieces.svg' },
  holz: { name: 'Holz', level: 2, w: ['#ffe9bf', '#e8bd78', '#b77f3c', '#5a3511', '#8f5c25'], b: ['#a5674a', '#6a3320', '#37160c', '#1c0a05', '#d99a78'] },
  bauhaus: { name: 'Bauhaus', level: 3, shapes: HARTWIG, w: ['#ffffff', '#ffffff', '#ffffff', '#14172b', '#14172b'], b: ['#14172b', '#14172b', '#14172b', '#ffffff', '#ffffff'] },
  rubin: { name: 'Eis und Rubin', level: 5, w: ['#ffffff', '#cfeeff', '#79b9dd', '#1d4f70', '#4a8fb8'], b: ['#ff7f8d', '#b3132f', '#5c0216', '#2e000a', '#ffb3bc'] },
  metall: { name: 'Gold und Stahl', level: 8, w: ['#fff6c4', '#eebf3a', '#a87008', '#533400', '#7d5200'], b: ['#d3dbe6', '#68758a', '#2c3547', '#10151f', '#e4ebf5'] },
  neon: { name: 'Neon', level: 12, w: ['#0d3b46', '#0a2a33', '#071d24', '#3ff2ff', '#3ff2ff'], b: ['#4a0d3c', '#340a2b', '#22061c', '#ff5bd1', '#ff5bd1'] },
};
export const BOARDS = {
  blau: { name: 'Blau', level: 1, light: '#eef1fb', dark: '#7b93de' },
  turnier: { name: 'Turnier', level: 1, light: '#f0efd8', dark: '#6f9a58' },
  nuss: { name: 'Nussbaum', level: 2, light: '#efd6ae', dark: '#b07d4f' },
  stein: { name: 'Stein', level: 4, light: '#e6e8ea', dark: '#8f9aa5' },
  koralle: { name: 'Koralle', level: 6, light: '#fff0ea', dark: '#ea8e79' },
  tuerkis: { name: 'Türkis', level: 9, light: '#e6f7f4', dark: '#4fa9a3' },
  nacht: { name: 'Nacht', level: 12, light: '#a9afd0', dark: '#5f6796' },
};

const NAMES = 'kqrbnp';
/** Alle eigenen Figurensätze als ein SVG-Vorrat für <use>. */
export function sprite() {
  let out = '';
  for (const [id, set] of Object.entries(SETS)) {
    if (set.sprite) continue;
    for (const c of 'wb') {
      const [light, mid, dark, edge, line] = set[c];
      const g = `${id}-${c}`;
      out += `<linearGradient id="${g}" x1="20" x2="80" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${mid}"/><stop offset=".3" stop-color="${light}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`;
      for (const n of NAMES) {
        const s = (set.shapes || SHAPES)[n];
        out += `<symbol id="${id}-${c}${n}" viewBox="0 0 100 100"><ellipse cx="52" cy="90" rx="31" ry="5" fill="#000" opacity=".2"/>`
          + `<g fill="url(#${g})" stroke="${edge}" stroke-width="2.6" stroke-linejoin="round">${s.body.map((d) => `<path d="${d}"/>`).join('')}</g>`
          + `<g fill="none" stroke="${line}" stroke-width="2.2" stroke-linecap="round">${(s.line || []).map((d) => `<path d="${d}"/>`).join('')}</g>`
          + `${(s.dot || []).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c === 'w' ? edge : line}"/>`).join('')}</symbol>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">${out}</svg>`;
}
