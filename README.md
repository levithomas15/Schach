# Schach

Website zum Online-Spielen und Lernen, komplett auf Deutsch. Spielen geht als Gast oder mit Konto.

## Starten

```bash
npm install
npm start        # http://localhost:3000, anderer Port mit PORT=8080
npm test
```

## Funktionen

- **Online:** Gegnersuche, Einladungslink, sieben Bedenkzeiten, Remisangebot, Aufgabe, Revanche, Zuschauen, automatische Neuverbindung. Züge und Uhr prüft allein der Server.
- **Konto:** Name und Passwort, keine E-Mail. Lernfortschritt und Online-Partien sind auf jedem Gerät da. Vergessenes Passwort per Wiederherstellungscode, Konto selbst löschbar.
- **Computer:** 190 Gegner von 100 bis 2000 Elo (`public/js/bots.js`), Tipps, Zurücknehmen, Spielstand bleibt erhalten. Die Elo-Werte sind Näherungen, gemessen mit `scripts/check-bots.mjs`.
- **Wertung:** Elo ab 1200 für Partien zwischen Konten, mit Rangliste. Reaktionen aus festen Sprüchen, Vorauszüge, Töne, geschlagene Figuren.
- **App:** auf dem Startbildschirm installierbar (HTTPS nötig). Computer, Lektionen und Taktik gehen auch ohne Internet.
- **Erfolge** und Tagesserie auf der Kontoseite und im Lernbereich.
- **Lernen:** 27 Lektionen am Brett, 7 Eröffnungsfallen, 12 Eröffnungen zum Ansehen und Nachspielen, Koordinatentraining, Taktik-Sprint.
- **Taktik:** 1396 Aufgaben passend zur eigenen Wertung. Nach einem Fehler zeigt die Engine die Widerlegung. Verpatztes kommt nach 1, 3, 7 und 21 Tagen wieder.
- **Level und Designs:** Punkte für Partien, Lektionen und Taktik schalten 7 Figurensätze und 7 Bretter frei (`public/js/designs.js`).
- **Admin-Menü:** drei schnelle Klicks in die linke untere Ecke (am Handy direkt über dem Menü), dann der Code. Ein Konto ist nötig. Beste Züge, Autopilot, Uhr, Rücknahme, Ergebnis, laufende Partien, Punkte vergeben, Ansagen. Partien mit Eingriff zählen nicht; beide sehen das am Ende.
- **Analyse:** Engine-Varianten, Bewertung ganzer Partien, PGN und FEN.

## Veröffentlichen

Nötig ist ein Host, der einen dauerhaften Node-Prozess mit WebSockets erlaubt; reines Datei-Hosting reicht nicht. Ein `Dockerfile` liegt bei. HTTPS übernimmt der Host oder ein Reverse Proxy.

Konten und beendete Partien liegen in einer SQLite-Datei (`data/schach.db`, Ordner per `DATA_DIR` änderbar, im Container `/data`). **Dieser Ordner braucht dauerhaften Speicher und Backups**, sonst sind nach einem Update alle Konten weg.

| Variable | Bedeutung |
| --- | --- |
| `PORT` | Port, Standard 3000 |
| `DATA_DIR` | Ordner der Datenbank |
| `ADMIN_CODE` | Code für das Admin-Menü, Standard 654321. **Vor dem Veröffentlichen ändern**, denn der Standard steht hier im Repository |
| `TRUST_PROXY=1` | Nur hinter einem eigenen Reverse Proxy setzen: nimmt die Adresse für die Anmeldebremse aus `X-Forwarded-For` |

Laufende Partien liegen im Arbeitsspeicher: Ein Neustart beendet sie, und es darf nur eine Instanz laufen. Gäste haben ihren Fortschritt nur im `localStorage`.

Passwörter werden mit scrypt gehasht, Sitzungen und Wiederherstellungscodes nur als Hash gespeichert. Ohne HTTPS gehen Passwörter im Klartext über das Netz, also öffentlich nur mit HTTPS betreiben.

## GitHub Pages

`npm run build:pages` schreibt eine Fassung ohne Server nach `docs/`: Computer, Lernen, Taktik, Analyse und Designs. Online-Partien, Konten, Rangliste und Admin-Menü fehlen dort. Einschalten unter Settings → Pages → Deploy from a branch, Ordner `/docs`. Nach jeder Änderung an `public/` neu bauen, `npm test` prüft das.

## Aufbau

- `server/game.js` Regeln, Uhr und Ende einer Partie; `lobby.js` Gegnersuche und Nachrichten; `index.js` HTTP und WebSocket; `accounts.js` Datenbank und Passwörter; `api.js` Konto-Schnittstelle
- `public/js/lessons.js`, `openings.js` Lerninhalte zum Erweitern
- `scripts/check-lessons.mjs` prüft Lektionszüge mit Stockfish, `scripts/build-puzzles.mjs` erzeugt die Aufgabensammlung

## Fremde Bestandteile

Stockfish.js (GPLv3), chess.js (BSD-2), ws (MIT), Schrift Jost (OFL), Aufgaben von Lichess (CC0), Figuren von Cburnett und Rfc1394, bearbeitet von shaack (CC BY-SA 3.0). Wer die Seite weiterverbreitet, muss besonders GPLv3 und CC BY-SA beachten.
