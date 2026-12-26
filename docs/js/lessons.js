// Kurs. Schrittarten:
//  text  – Erklärung mit Stellung
//  stars – mit der weißen Figur alle Sterne einsammeln
//  move  – Zug finden: accept = Liste erlaubter Züge, 'mate' oder 'any'; then = [Antwort, nächster Zug, ...]
//  play  – Stellung gegen den Computer zu Ende spielen: goal = 'mate' | 'promote'
const E = '8/8/8/8';
export const CHAPTERS = [
  {
    id: 'figuren', title: 'Die Figuren', about: 'Wie jede Figur zieht. Sammle mit ihr alle Sterne ein.', piece: 'wn',
    lessons: [
      { id: 'turm', title: 'Der Turm', steps: [
        { type: 'stars', fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', stars: ['d8', 'h8', 'h2'], text: 'Der Turm zieht gerade: waagerecht oder senkrecht, so weit er will.' },
        { type: 'stars', fen: '8/8/8/3P4/8/8/8/R7 w - - 0 1', stars: ['a5', 'c5', 'e8', 'e5'], text: 'Über andere Figuren kann der Turm nicht springen. Der eigene Bauer steht im Weg, also geh um ihn herum.' },
      ] },
      { id: 'laeufer', title: 'Der Läufer', steps: [
        { type: 'stars', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', stars: ['g7', 'f8', 'a3'], text: 'Der Läufer zieht schräg, so weit er will. Er bleibt dabei immer auf seiner Feldfarbe.' },
        { type: 'stars', fen: '8/8/8/8/8/8/8/2B2B2 w - - 0 1', stars: ['h6', 'a6', 'e3', 'c8'], text: 'Deshalb hast du zwei: einen für die hellen und einen für die dunklen Felder.' },
      ] },
      { id: 'dame', title: 'Die Dame', steps: [
        { type: 'stars', fen: `${E}/8/8/8/3Q4 w - - 0 1`, stars: ['d7', 'g4', 'g1', 'a7'], text: 'Die Dame verbindet Turm und Läufer: gerade und schräg, beliebig weit. Sie ist deine stärkste Figur.' },
      ] },
      { id: 'koenig', title: 'Der König', steps: [
        { type: 'stars', fen: `${E}/8/8/8/4K3 w - - 0 1`, stars: ['e2', 'f3', 'e4'], text: 'Der König zieht in jede Richtung, aber nur ein Feld. Verlierst du ihn, ist die Partie vorbei.' },
      ] },
      { id: 'springer', title: 'Der Springer', steps: [
        { type: 'stars', fen: `${E}/8/8/8/1N6 w - - 0 1`, stars: ['c3', 'e4', 'f6'], text: 'Der Springer zieht im L: zwei Felder gerade, dann eins zur Seite.' },
        { type: 'stars', fen: '8/8/8/8/8/1PPP4/1PNP4/1PPP4 w - - 0 1', stars: ['b4', 'd5', 'f4'], text: 'Er ist die einzige Figur, die über andere springen darf.' },
      ] },
      { id: 'bauer', title: 'Der Bauer', steps: [
        { type: 'stars', fen: `${E}/8/8/4P3/8 w - - 0 1`, stars: ['e4', 'e5', 'e6'], text: 'Der Bauer zieht ein Feld vorwärts. Von seinem Startfeld aus darf er auch zwei Felder gehen.' },
        { type: 'stars', fen: '8/8/3p4/4p3/3P4/8/8/8 w - - 0 1', stars: ['e5', 'd6', 'd7'], text: 'Schlagen darf er nur schräg nach vorn. Schlage dich zu den Sternen durch.' },
      ] },
    ],
  },
  {
    id: 'regeln', title: 'Schach, Matt und Sonderregeln', about: 'Vom Schlagen bis zur Rochade: alles, was du für die erste Partie brauchst.', piece: 'wk',
    lessons: [
      { id: 'schlagen', title: 'Schlagen und Figurenwert', steps: [
        { type: 'text', fen: '8/8/8/8/8/8/8/PNBRQ3 w - - 0 1', text: 'Grobe Richtwerte helfen beim Tauschen: Bauer 1, Springer 3, Läufer 3, Turm 5, Dame 9. Der König ist unbezahlbar.' },
        { type: 'move', fen: '6k1/5ppp/8/3b4/7r/8/5PPP/3Q2K1 w - - 0 1', accept: ['d1d5'], text: 'Eine schwarze Figur ist ungedeckt und steht im Weg deiner Dame. Schlage sie.', hint: 'Schau die d-Linie hinauf.', done: 'Der Läufer war ungedeckt, du gewinnst drei Punkte.' },
      ] },
      { id: 'schach', title: 'Schach abwehren', steps: [
        { type: 'text', fen: '4r1k1/8/8/8/8/8/5PPP/4K3 w - - 0 1', arrows: ['e8e1'], text: 'Der Turm greift deinen König an, das heißt „Schach“. Du musst sofort reagieren: wegziehen, dazwischenziehen oder die angreifende Figur schlagen.' },
        { type: 'move', fen: '4r1k1/8/8/8/8/8/5PPP/4K3 w - - 0 1', accept: 'any', text: 'Zieh den König aus dem Schach.', hint: 'Er muss die e-Linie verlassen.', done: 'Der König ist in Sicherheit.' },
        { type: 'move', fen: '4r1k1/5ppp/8/8/8/8/3P1PPP/3QKB1R w - - 0 1', accept: ['f1e2'], text: 'Diesmal kann der König nicht weg. Stelle eine passende Figur dazwischen.', hint: 'Die Dame wäre zu wertvoll.', done: 'Der Läufer schirmt den König ab.' },
        { type: 'move', fen: '4k3/8/8/8/4r3/3P4/3P1P2/3QKB2 w - - 0 1', accept: ['d3e4'], text: 'Am besten ist es oft, die angreifende Figur zu schlagen. Findest du den Zug?', hint: 'Bauern schlagen schräg.', done: 'Schach abgewehrt und einen Turm gewonnen.' },
      ] },
      { id: 'matt', title: 'Schachmatt', steps: [
        { type: 'move', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', accept: 'mate', text: 'Matt heißt: Der König steht im Schach und es gibt keine Abwehr. Hier versperren ihm die eigenen Bauern den Weg. Setze matt.', hint: 'Greife auf der letzten Reihe an.', done: 'Das ist das Grundreihenmatt.' },
        { type: 'move', fen: '6k1/8/6K1/8/8/8/8/1Q6 w - - 0 1', accept: 'mate', text: 'König und Dame arbeiten zusammen. Matt in einem Zug.', hint: 'Dein König bewacht schon f7, g7 und h7.', done: 'Matt.' },
        { type: 'move', fen: '6k1/R7/1R6/8/8/8/8/6K1 w - - 0 1', accept: 'mate', text: 'Ein Turm sperrt die siebte Reihe. Was macht der andere?', hint: 'Er gibt auf der achten Reihe Schach.', done: 'Dieses Muster heißt Treppenmatt.' },
        { type: 'move', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', accept: 'mate', text: 'Der König ist von eigenen Figuren eingesperrt. Nur eine Figur kann da hineinspringen.', hint: 'Der Springer braucht ein Feld, das h8 angreift.', done: 'Das erstickte Matt.' },
        { type: 'move', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', accept: 'mate', text: 'Das berühmte Schäfermatt. Schwarz hat die Drohung übersehen.', hint: 'Das Feld f7 deckt nur der König.', done: 'Merk dir das Muster, um dich selbst davor zu schützen.' },
      ] },
      { id: 'patt', title: 'Patt', steps: [
        { type: 'text', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', text: 'Schwarz ist am Zug, steht nicht im Schach, hat aber keinen erlaubten Zug. Das ist Patt, und die Partie endet remis.' },
        { type: 'move', fen: '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', accept: 'mate', text: 'Setze matt, ohne in die Pattfalle zu tappen.', hint: 'Die Dame muss Schach geben.', done: 'Matt statt Patt, ein ganzer Punkt.' },
      ] },
      { id: 'rochade', title: 'Die Rochade', steps: [
        { type: 'move', fen: 'r3k2r/pppqbppp/2npbn2/4p3/4P3/2NPBN2/PPPQBPPP/R3K2R w KQkq - 0 1', accept: ['e1g1'], text: 'Bei der Rochade ziehen König und Turm gemeinsam. Rochiere kurz: Zieh den König zwei Felder nach rechts.', hint: 'König von e1 nach g1.', done: 'Der König steht sicher, der Turm ist im Spiel.' },
        { type: 'move', fen: 'r3k2r/pppqbppp/2npbn2/4p3/4P3/2NPBN2/PPPQBPPP/R3K2R w KQkq - 0 1', accept: ['e1c1'], text: 'Es geht auch lang, zur Damenseite.', hint: 'König von e1 nach c1.', done: 'Das war die lange Rochade.' },
        { type: 'text', fen: '4k3/8/8/8/2b5/8/8/4K2R w K - 0 1', arrows: ['c4f1'], text: 'Verboten ist die Rochade, wenn König oder Turm schon gezogen haben, etwas dazwischensteht, der König im Schach steht oder über ein bedrohtes Feld müsste. Hier bewacht der Läufer f1.' },
      ] },
      { id: 'umwandlung', title: 'Umwandlung', steps: [
        { type: 'move', fen: '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', accept: ['e7e8q'], text: 'Erreicht ein Bauer die letzte Reihe, wird er zu einer anderen Figur. Hol dir eine Dame.', hint: 'Zieh nach e8 und wähle die Dame.', done: 'Eine neue Dame. Fast immer die richtige Wahl.' },
        { type: 'move', fen: '8/2q1P1k1/8/8/8/8/8/4K3 w - - 0 1', accept: ['e7e8n'], then: ['g7f7', 'e8c7'], text: 'Fast immer. Welche Figur greift auf e8 König und Dame zugleich an?', hint: 'Wähle den Springer.', done: 'Unterverwandlung mit Gabel, und die Dame ist weg.' },
      ] },
      { id: 'enpassant', title: 'En passant', steps: [
        { type: 'move', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', last: 'd7d5', accept: ['e5d6'], text: 'Schwarz ist gerade mit einem Doppelschritt an deinem Bauern vorbeigezogen. Du darfst ihn so schlagen, als wäre er nur ein Feld gegangen, aber nur sofort.', hint: 'Zieh schräg nach d6.', done: 'Das ist „en passant“, im Vorbeigehen.' },
      ] },
    ],
  },
  {
    id: 'taktik', title: 'Taktische Motive', about: 'Vier Muster, die die meisten Partien entscheiden.', piece: 'wq',
    lessons: [
      { id: 'gabel', title: 'Die Gabel', theme: 'fork', steps: [
        { type: 'move', fen: '2q3k1/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', accept: ['d5e7'], then: ['g8f8', 'e7c8'], text: 'Eine Gabel greift zwei Ziele zugleich an. Finde das Feld, von dem der Springer König und Dame trifft.', hint: 'Das Feld liegt auf der siebten Reihe.', done: 'Der König musste weichen, die Dame ging verloren.' },
        { type: 'move', fen: '6k1/pp3ppp/8/2b1n3/8/8/PP1P1PPP/3R1RK1 w - - 0 1', accept: ['d2d4'], text: 'Auch Bauern können gabeln. Greife Läufer und Springer an.', hint: 'Bauern dürfen vom Startfeld zwei Felder ziehen.', done: 'Eine der beiden Figuren geht verloren.' },
      ] },
      { id: 'fesselung', title: 'Die Fesselung', theme: 'pin', steps: [
        { type: 'move', fen: '4k3/ppp2ppp/2q5/8/8/2N5/PPP2PPP/5BK1 w - - 0 1', accept: ['f1b5'], then: ['c6b5', 'c3b5'], text: 'Eine gefesselte Figur kann nicht weg, weil hinter ihr etwas Wertvolleres steht. Fessle die Dame an den König.', hint: 'Der Springer deckt b5.', done: 'Dame gegen Läufer, ein glänzender Tausch.' },
        { type: 'move', fen: '4k3/ppp2pp1/3p3p/4n3/8/8/PPP2PPP/4R1K1 w - - 0 1', accept: ['f2f4'], then: ['f7f6', 'f4e5'], text: 'Der Springer ist gefesselt und kann nicht fliehen. Greife ihn mit etwas Billigem an.', hint: 'Bauern sind die besten Angreifer auf gefesselte Figuren.', done: 'Der Springer konnte sich nicht retten.' },
      ] },
      { id: 'spiess', title: 'Der Spieß', theme: 'skewer', steps: [
        { type: 'move', fen: '4q3/8/8/4k3/8/8/5PPP/R5K1 w - - 0 1', accept: ['a1e1'], then: ['e5d5', 'e1e8'], text: 'Beim Spieß steht die wertvollere Figur vorn. Sie muss weichen und gibt die hintere preis.', hint: 'König und Dame stehen auf derselben Linie.', done: 'Der König wich aus, die Dame dahinter fiel.' },
      ] },
      { id: 'abzug', title: 'Der Abzugsangriff', theme: 'discoveredAttack', steps: [
        { type: 'move', fen: '3qk3/pp3ppp/8/4N3/8/8/PP3PPP/4R1K1 w - - 0 1', accept: ['e5c6'], then: ['e8f8', 'c6d8'], text: 'Zieht eine Figur weg, öffnet sie die Linie für eine andere. Gib Abzugsschach und greife dabei die Dame an.', hint: 'Der Turm gibt Schach, sobald der Springer zieht.', done: 'Zwei Drohungen in einem Zug.' },
      ] },
    ],
  },
  {
    id: 'tricks', title: 'Tricks und Mattbilder', about: 'Denkhilfen für jede Partie und Opfer, die man einmal gesehen haben muss.', piece: 'bq',
    lessons: [
      { id: 'denkcheck', title: 'Der Drei-Fragen-Check', steps: [
        { type: 'text', fen: '6k1/5ppp/3b4/8/7q/8/PPP2PP1/3R1RK1 w - - 0 1', arrows: ['h4h2'], text: 'Frag dich vor jedem Zug: Was droht mir? Welche Schachs und Schlagzüge habe ich? Steht nach meinem Zug etwas ungedeckt? Hier droht Matt auf h2, weil der Läufer die Dame deckt.' },
        { type: 'move', fen: '6k1/5ppp/3b4/8/7q/8/PPP2PP1/3R1RK1 w - - 0 1', accept: ['d1d6'], text: 'Prüfe nun deine Schlagzüge. Einer beseitigt die Drohung und gewinnt Material.', hint: 'Der Läufer auf d6 ist ungedeckt.', done: 'Drohung erkannt, Schlagzug gefunden. Genau so vermeidest du die meisten Patzer.' },
      ] },
      { id: 'quadrat', title: 'Die Quadratregel', steps: [
        { type: 'move', fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', accept: ['a4a5'], marks: ['a4', 'e4', 'e8', 'a8'], text: 'Rechnen ohne Rechnen: Zeichne vom Bauern ein Quadrat bis zur letzten Reihe. Kommt der König nicht hinein, holt er den Bauern nie ein. Lauf los.', hint: 'Der König steht außerhalb, also einfach vorwärts.', done: 'Das Quadrat schrumpft mit jedem Zug. Der König kommt zu spät.' },
      ] },
      { id: 'grundreihe', title: 'Damenopfer auf der Grundreihe', theme: 'backRankMate', steps: [
        { type: 'move', fen: 'r5k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', accept: ['e2e8'], then: ['a8e8', 'e1e8'], text: 'Der schwarze König hat kein Luftloch. Zähle die Angreifer auf e8 und setze in zwei Zügen matt.', hint: 'Die Dame geht voran, der Turm steht dahinter.', done: 'Merksatz: Gib deinem eigenen König rechtzeitig ein Luftloch, etwa mit h3.' },
      ] },
      { id: 'philidor', title: 'Ersticktes Matt mit Damenopfer', theme: 'sacrifice', steps: [
        { type: 'move', fen: 'r4r1k/6pp/7N/8/2Q5/8/6PP/6K1 w - - 0 1', accept: ['c4g8'], then: ['f8g8', 'h6f7'], text: 'Zwinge Schwarz, sich selbst einzumauern. Matt in zwei Zügen.', hint: 'Der Springer deckt g8, der König darf dort nicht schlagen.', done: 'Philidors Vermächtnis, einer der schönsten Tricks im Schach.' },
      ] },
      { id: 'arabisch', title: 'Turm und Springer', steps: [
        { type: 'move', fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', accept: 'mate', text: 'Das arabische Matt: Der Springer deckt den Turm und nimmt zugleich das Fluchtfeld.', hint: 'Der Springer auf f6 deckt h7 und g8.', done: 'Steht dein Springer auf f6, halte immer nach diesem Matt Ausschau.' },
        { type: 'move', fen: '5r1k/4N1pp/8/7Q/R7/8/6PP/6K1 w - - 0 1', accept: ['h5h7'], then: ['h8h7', 'a4h4'], text: 'Anastasias Matt: Der Springer auf e7 bewacht g8 und g6. Öffne die h-Linie.', hint: 'Locke den König nach h7.', done: 'Dame geopfert, König gefangen.' },
      ] },
    ],
  },
  {
    id: 'eroeffnung', title: 'Gut in die Partie kommen', about: 'Drei Grundsätze, die in jeder Eröffnung gelten.', piece: 'wb',
    lessons: [
      { id: 'grundsaetze', title: 'Zentrum, Entwicklung, Sicherheit', steps: [
        { type: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', accept: ['e2e4', 'd2d4'], marks: ['d4', 'e4', 'd5', 'e5'], text: 'Erstens: Besetze das Zentrum. Zieh einen der Mittelbauern zwei Felder vor.', hint: 'e4 oder d4.', done: 'Mit Raum im Zentrum kommen deine Figuren leichter ins Spiel.' },
        { type: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', accept: ['g1f3'], text: 'Zweitens: Entwickle deine Figuren. Bring den Springer heraus und greife dabei gleich e5 an.', hint: 'Springer gehören zur Mitte, nicht an den Rand.', done: 'Entwickelt mit Tempo.' },
        { type: 'move', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', accept: ['e1g1'], text: 'Drittens: Bring den König in Sicherheit.', hint: 'Rochiere.', done: 'Nun kann das Mittelspiel kommen.' },
        { type: 'text', fen: 'rnbqkb1r/pppp1ppp/5n2/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', arrows: ['f6h5'], text: 'Vorsicht mit der frühen Dame. Sie wird hier angegriffen und muss wieder ziehen, während Schwarz sich entwickelt.' },
      ] },
    ],
  },
  {
    id: 'endspiel', title: 'Endspiele gewinnen', about: 'Spiele gewonnene Stellungen gegen den Computer zu Ende.', piece: 'wr',
    lessons: [
      { id: 'zweituerme', title: 'Matt mit zwei Türmen', steps: [
        { type: 'play', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1', goal: 'mate', text: 'Treibe den König Reihe für Reihe zum Rand: Ein Turm sperrt, der andere gibt Schach. Kommt er einem Turm zu nahe, weiche zur anderen Seite aus.' },
      ] },
      { id: 'damematt', title: 'Matt mit der Dame', steps: [
        { type: 'play', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', goal: 'mate', text: 'Enge den König mit der Dame ein, hole dann deinen König heran und setze am Rand matt. Achte auf Patt.' },
      ] },
      { id: 'turmmatt', title: 'Matt mit einem Turm', steps: [
        { type: 'play', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', goal: 'mate', text: 'Der Turm schneidet den König ab, dein König drängt ihn zurück. Stehen sich die Könige direkt gegenüber, gib mit dem Turm Schach.' },
      ] },
      { id: 'bauer', title: 'Den Bauern verwandeln', steps: [
        { type: 'play', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', goal: 'promote', text: 'Steht dein König auf der sechsten Reihe vor dem Bauern, gewinnst du immer. Mach mit dem König Platz und bringe den Bauern durch.' },
      ] },
    ],
  },
];
export const LESSONS = CHAPTERS.flatMap((c) => c.lessons.map((l) => ({ ...l, key: `${c.id}/${l.id}`, chapter: c })));
