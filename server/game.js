import { Chess } from 'chess.js';

export const TIME_CONTROLS = ['1+0', '3+2', '5+0', '5+3', '10+0', '15+10', '30+0'];
export const FIRST_MOVE_MS = 60_000; // Zeit für den jeweils ersten Zug, sonst Abbruch
export const DISCONNECT_MS = 60_000; // danach verliert, wer die Verbindung verloren hat

const other = (c) => (c === 'w' ? 'b' : 'w');

/** Eine Partie zwischen zwei Personen. Der Server ist die einzige Instanz, die Züge und Zeit prüft. */
export class Game {
  constructor({ id, tc, white = null, black = null, now = Date.now() }) {
    const [min, inc] = tc.split('+').map(Number);
    Object.assign(this, { id, tc, inc: inc * 1000, players: { w: white, b: black } });
    this.clocks = { w: min * 60_000, b: min * 60_000 };
    this.chess = new Chess();
    this.moves = [];
    this.status = 'waiting';
    this.result = null;
    this.reason = null;
    this.drawOffer = null;
    this.rematch = new Set();
    this.gone = { w: null, b: null };
    this.touched = now;
    this.turnStarted = now;
    if (white && black) this.start(now);
  }

  start(now = Date.now()) {
    this.status = 'playing';
    this.turnStarted = this.touched = now;
  }

  colorOf(token) {
    if (this.players.w?.token === token) return 'w';
    if (this.players.b?.token === token) return 'b';
    return null;
  }

  join(player, now = Date.now()) {
    if (this.status !== 'waiting' || this.colorOf(player.token)) return false;
    this.players[this.players.w ? 'b' : 'w'] = player;
    this.start(now);
    return true;
  }

  /** Die Uhr läuft erst, wenn beide Seiten einmal gezogen haben. */
  get ticking() {
    return this.status === 'playing' && this.moves.length >= 2;
  }

  remaining(color, now = Date.now()) {
    const running = this.ticking && this.chess.turn() === color;
    return Math.max(0, this.clocks[color] - (running ? now - this.turnStarted : 0));
  }

  move(color, uci, now = Date.now()) {
    if (this.status !== 'playing' || this.chess.turn() !== color) return false;
    if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return false;
    if (this.tick(now)) return false;
    try {
      this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return false;
    }
    if (this.ticking) this.clocks[color] = this.remainingBeforeMove(color, now) + this.inc;
    this.moves.push(uci);
    this.turnStarted = this.touched = now;
    // Wer weiterzieht, lehnt ein Remisangebot der Gegenseite ab.
    if (this.drawOffer === other(color)) this.drawOffer = null;

    const c = this.chess;
    if (c.isCheckmate()) this.end(color, 'mate', now);
    else if (c.isStalemate()) this.end('draw', 'stalemate', now);
    else if (c.isInsufficientMaterial()) this.end('draw', 'material', now);
    else if (c.isThreefoldRepetition()) this.end('draw', 'repetition', now);
    else if (c.isDrawByFiftyMoves()) this.end('draw', 'fifty', now);
    return true;
  }

  remainingBeforeMove(color, now) {
    return Math.max(0, this.clocks[color] - (now - this.turnStarted));
  }

  resign(color, now = Date.now()) {
    if (this.status !== 'playing') return false;
    if (this.moves.length < 2) this.end(null, 'aborted', now);
    else this.end(other(color), 'resign', now);
    return true;
  }

  /** Bietet Remis an oder nimmt ein bestehendes Angebot der Gegenseite an. */
  draw(color, now = Date.now()) {
    if (this.status !== 'playing' || this.moves.length < 2) return false;
    if (this.drawOffer === other(color)) this.end('draw', 'agreement', now);
    else if (this.drawOffer === color) return false;
    else this.drawOffer = color;
    return true;
  }

  declineDraw(color) {
    if (this.status !== 'playing' || this.drawOffer !== other(color)) return false;
    this.drawOffer = null;
    return true;
  }

  setConnected(color, connected, now = Date.now()) {
    this.gone[color] = connected ? null : (this.gone[color] ?? now);
  }

  /** Prüft Zeitablauf und Verbindungsabbruch. Gibt true zurück, wenn die Partie dadurch endet. */
  tick(now = Date.now()) {
    if (this.status !== 'playing') return false;
    const turn = this.chess.turn();
    if (!this.ticking) {
      if (now - this.turnStarted < FIRST_MOVE_MS) return false;
      this.end(null, 'aborted', now);
      return true;
    }
    if (this.remaining(turn, now) <= 0) {
      this.clocks[turn] = 0;
      if (this.canMate(other(turn))) this.end(other(turn), 'time', now);
      else this.end('draw', 'timeMaterial', now);
      return true;
    }
    for (const c of ['w', 'b']) {
      if (this.gone[c] && now - this.gone[c] >= DISCONNECT_MS && !this.gone[other(c)]) {
        this.end(other(c), 'disconnect', now);
        return true;
      }
    }
    return false;
  }

  canMate(color) {
    const pieces = this.chess.board().flat().filter((p) => p && p.color === color && p.type !== 'k');
    return !(pieces.length === 0 || (pieces.length === 1 && 'bn'.includes(pieces[0].type)));
  }

  /** Eingriff eines Admins. Danach zählt die Partie nicht mehr für Punkte und Statistik. */
  adminAct({ do: what, color, ms }, now = Date.now()) {
    if (this.status !== 'playing') return false;
    const side = color === 'w' || color === 'b';
    if (what === 'assist') { /* nur vermerken */ } else if (what === 'time' && side && Number.isInteger(ms) && Math.abs(ms) <= 600_000) {
      const left = this.remaining(color, now) + ms;
      // Mindestens fünf Sekunden lassen, höchstens drei Stunden.
      const next = Math.max(Math.min(5000, this.remaining(color, now)), Math.min(left, 3 * 3600_000));
      this.clocks[color] += next - this.remaining(color, now);
    } else if (what === 'win' && side) this.end(color, 'admin', now);
    else if (what === 'drawn') this.end('draw', 'admin', now);
    else if (what === 'abort') this.end(null, 'aborted', now);
    else if (what === 'undo' && this.moves.length) {
      const turn = this.chess.turn();
      this.clocks[turn] = this.remaining(turn, now);
      this.chess.undo();
      this.moves.pop();
      this.drawOffer = null;
      this.turnStarted = now;
    } else return false;
    this.assisted = true;
    return true;
  }

  end(result, reason, now) {
    for (const c of ['w', 'b']) this.clocks[c] = this.remaining(c, now);
    this.status = 'over';
    this.result = result;
    this.reason = reason;
    this.drawOffer = null;
    this.touched = now;
  }

  /** Öffentlicher Zustand. Enthält nie die geheimen Spieler-Token. */
  view(token, now = Date.now()) {
    const side = (c) => this.players[c] && { name: this.players[c].name, member: this.players[c].user != null, level: this.players[c].level ?? null, rating: this.players[c].rating ?? null, online: !this.gone[c] };
    return {
      id: this.id, tc: this.tc, status: this.status, result: this.result, reason: this.reason,
      moves: this.moves, players: { w: side('w'), b: side('b') }, you: this.colorOf(token),
      clocks: { w: this.remaining('w', now), b: this.remaining('b', now) },
      ticking: this.ticking, drawOffer: this.drawOffer,
      assisted: this.status === 'over' && !!this.assisted,
      rematch: [...this.rematch].map((t) => this.colorOf(t)), next: this.next || null,
    };
  }
}
