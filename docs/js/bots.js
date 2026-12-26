// 190 Computergegner von 100 bis 2000. Die Liste entsteht aus festem Startwert und ist überall gleich.
const FIRST = ('Lotte Emil Frieda Oskar Mila Anton Greta Paul Ida Bruno Romy Karl Juna Theo Wilma Hugo Elsa Fritz Tilda Moritz Nele Otto Pia Kurt Zoe Ali Yara Kemal Amira Luca Sofia Mateo Chiara '
  + 'Noah Aylin Ivan Olga Jan Katja Milan Hana Kofi Ama Kenji Yuki Ravi Priya Omar Leila Diego Carmen Pierre Amelie Sven Astrid Lars Freya Finn Maeve Igor Vera Tariq Nora Jonas Klara Ben Rosa Max Lilly Tom').split(' ');
const LAST = ('Rochade Gabel Zugzwang Patzer Bauernsturm Springer Turmhart Läuferin Damenflug Endspiel Blitz Remis Gambit Matthias Fessel Spieß Abzug Schachuhr Königsjagd Eckfeld Freibauer Doppelturm '
  + 'Zwischenzug Grundreihe Opferlamm Tempo Langschritt Diagonale Hebel Vorposten Bollwerk Luftloch').split(' ');
const COUNT = 190;
const BEAST = 95;

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const BOTS = (() => {
  const rnd = seeded(1923);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const used = new Set();
  return Array.from({ length: COUNT }, (_, i) => {
    let name;
    do name = `${pick(FIRST)} ${pick(LAST)}`; while (used.has(name));
    used.add(name);
    const elo = Math.round(100 + (i * 1900) / (COUNT - 1));
    return { id: i + 1, name: i === BEAST ? 'Mr Beast' : name, elo, hue: Math.floor(rnd() * 360), icon: elo < 500 ? 'p' : elo < 1000 ? 'n' : elo < 1400 ? 'b' : elo < 1700 ? 'r' : i === COUNT - 1 ? 'k' : 'q' };
  });
})();
export const GROUPS = [['Einsteiger', 100, 499], ['Hobby', 500, 999], ['Geübt', 1000, 1399], ['Stark', 1400, 1699], ['Meister', 1700, 2000]];

// Stützpunkte [Elo, Streuung in Hundertstelbauern, Rechentiefe], geeicht mit scripts/check-bots.mjs.
const CURVE = [[100, 800, 1], [400, 430, 1], [700, 290, 2], [1000, 210, 3], [1300, 155, 4], [1600, 108, 5], [2000, 65, 6]];
export function strength(elo) {
  let i = 1;
  while (i < CURVE.length - 1 && elo > CURVE[i][0]) i++;
  const [[e1, s1, d1], [e2, s2, d2]] = [CURVE[i - 1], CURVE[i]];
  const t = Math.max(0, Math.min(1, (elo - e1) / (e2 - e1)));
  return { noise: s1 * (s2 / s1) ** t, depth: Math.round(d1 + (d2 - d1) * t) };
}
/** Bewertet jeden Zug mit einem Irrtum. Je schwächer der Bot, desto größer der Irrtum. lines aus Sicht der Seite am Zug. */
export function choose(lines, noise, random = Math.random) {
  let best = null;
  let top = -Infinity;
  for (const l of lines) {
    const value = l.mate != null ? (l.mate > 0 ? 1500 - l.mate * 10 : -1500 - l.mate * 10) : Math.max(-1200, Math.min(1200, l.cp));
    const error = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()) * noise;
    if (value + error > top) { top = value + error; [best] = l.pv; }
  }
  return best;
}
