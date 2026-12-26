// Baut die Fassung ohne Server für GitHub Pages. Aufruf: node scripts/build-pages.mjs [Zielordner]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] || join(ROOT, 'docs'));
const put = (from, to) => cpSync(join(ROOT, from), join(out, to), { recursive: true });

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor'), { recursive: true });
put('public', '.');
put('node_modules/chess.js/dist/esm/chess.js', 'vendor/chess.js');
put('node_modules/@fontsource-variable/jost/files/jost-latin-wght-normal.woff2', 'vendor/jost.woff2');
for (const x of ['js', 'wasm']) put(`node_modules/stockfish/bin/stockfish-19-lite-single.${x}`, `vendor/stockfish-19-lite-single.${x}`);
// Die Lizenzen müssen mitgeliefert werden.
put('node_modules/stockfish/Copying.txt', 'vendor/LICENSE-stockfish.txt');
put('node_modules/chess.js/LICENSE', 'vendor/LICENSE-chess.js.txt');
put('node_modules/@fontsource-variable/jost/LICENSE', 'vendor/LICENSE-jost.txt');

const index = join(out, 'index.html');
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; base-uri 'none'; form-action 'none'";
writeFileSync(index, readFileSync(index, 'utf8')
  .replace('<html lang="de">', '<html lang="de" data-static>')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`)
  .replace('Schach online spielen, gegen den Computer üben', 'Schach gegen 190 Computergegner spielen')
  .replace(/Kostenlos, auch ohne Konto\./, 'Kostenlos und ohne Anmeldung.')
  .replace(/Ohne Konto liegt dein Lernfortschritt nur in diesem Browser\. <a[^>]*>[^<]*<\/a>/, 'Dein Lernfortschritt liegt nur in diesem Browser.')
  .replace(' · <a href="#/rangliste">Rangliste</a>', ''));
writeFileSync(join(out, '.nojekyll'), '');
