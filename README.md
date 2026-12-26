# Schach

Website zum Online-Spielen und Lernen, komplett auf Deutsch und ohne Anmeldung.

## Starten

```bash
npm install
npm start        # http://localhost:3000, anderer Port mit PORT=8080
npm test
```

## Funktionen

- **Online:** Gegnersuche, Einladungslink, sieben Bedenkzeiten, Remisangebot, Aufgabe, Revanche, Zuschauen, automatische Neuverbindung. Züge und Uhr prüft allein der Server.
- **Computer:** acht Stufen, Tipps, Zurücknehmen, Spielstand bleibt erhalten.
- **Lernen:** 27 Lektionen am Brett, 7 Eröffnungsfallen, 12 Eröffnungen zum Ansehen und Nachspielen, Koordinatentraining, Taktik-Sprint.
- **Taktik:** 1396 Aufgaben passend zur eigenen Wertung. Nach einem Fehler zeigt die Engine die Widerlegung. Verpatztes kommt nach 1, 3, 7 und 21 Tagen wieder.
- **Analyse:** Engine-Varianten, Bewertung ganzer Partien, PGN und FEN.

## Veröffentlichen

Nötig ist ein Host, der einen dauerhaften Node-Prozess mit WebSockets erlaubt; reines Datei-Hosting reicht nicht. Ein `Dockerfile` liegt bei. HTTPS übernimmt der Host oder ein Reverse Proxy.

Partien liegen im Arbeitsspeicher: Ein Neustart beendet laufende Partien, und es darf nur eine Instanz laufen. Lernfortschritt und Name liegen im `localStorage` des Browsers.

## Aufbau

- `server/game.js` Regeln, Uhr und Ende einer Partie; `lobby.js` Gegnersuche und Nachrichten; `index.js` HTTP und WebSocket
- `public/js/lessons.js`, `openings.js` Lerninhalte zum Erweitern
- `scripts/check-lessons.mjs` prüft Lektionszüge mit Stockfish, `scripts/build-puzzles.mjs` erzeugt die Aufgabensammlung

## Fremde Bestandteile

Stockfish.js (GPLv3), chess.js (BSD-2), ws (MIT), Schrift Jost (OFL), Aufgaben von Lichess (CC0), Figuren von Cburnett und Rfc1394, bearbeitet von shaack (CC BY-SA 3.0). Wer die Seite weiterverbreitet, muss besonders GPLv3 und CC BY-SA beachten.
