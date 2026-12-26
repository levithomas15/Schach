import { randomInt } from 'node:crypto';
import { Game, TIME_CONTROLS } from './game.js';

const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const newId = () => Array.from({ length: 10 }, () => ABC[randomInt(ABC.length)]).join('');
const KEEP_MS = 30 * 60_000;
const MAX_GAMES = 5000;

const cleanName = (n) => String(n ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 20) || 'Gast';

/** Verwaltet Verbindungen, Gegnersuche und laufende Partien (im Arbeitsspeicher). */
export class Lobby {
  constructor({ onFinish = () => {}, isAdmin = () => false, standing = () => null } = {}) {
    Object.assign(this, { onFinish, isAdmin, standing });
    this.clients = new Set();
    this.games = new Map();
    this.seeks = new Map(); // tc -> client
  }

  /** user kommt aus der geprüften Sitzung, nie aus Nachrichten. */
  connect(send, user = null) {
    const client = { send, user, token: null, name: 'Gast', watching: null, budget: 40, refilled: Date.now() };
    this.clients.add(client);
    return client;
  }

  playerOf({ token, name, user }) { return { token, name, user: user?.id ?? null, ...(user && this.standing(user.id)) }; }

  disconnect(client) {
    this.clients.delete(client);
    this.unseek(client);
    this.leave(client);
    this.broadcastStats();
  }

  allow(client) {
    const now = Date.now();
    client.budget = Math.min(40, client.budget + (now - client.refilled) / 100);
    client.refilled = now;
    if (client.budget < 1) return false;
    client.budget -= 1;
    return true;
  }

  receive(client, raw) {
    if (!this.allow(client)) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      if (typeof msg.token !== 'string' || !/^[a-f0-9]{32}$/.test(msg.token)) return;
      const token = client.user ? `user:${client.user.id}` : msg.token;
      if (client.token && client.token !== token) return;
      client.token = token;
      client.name = client.user ? client.user.name : cleanName(msg.name);
      client.send({ t: 'welcome' });
      this.broadcastStats();
      return;
    }
    if (!client.token) return;
    const game = client.watching && this.games.get(client.watching);
    const color = game?.colorOf(client.token);

    switch (msg.t) {
      case 'seek': return this.seek(client, msg.tc);
      case 'unseek': return this.unseek(client);
      case 'create': return this.create(client, msg);
      case 'open': return this.open(client, String(msg.id));
      case 'leave': return this.leave(client);
      case 'admin': return this.admin(client, msg);
    }
    if (!color || msg.id !== game.id) return;
    let changed = false;
    switch (msg.t) {
      case 'move':
        // Auch bei abgelehntem Zug den Stand senden, damit das Brett zurückspringt.
        game.move(color, msg.m);
        changed = true;
        break;
      case 'resign': changed = game.resign(color); break;
      case 'draw': changed = game.draw(color); break;
      case 'decline': changed = game.declineDraw(color); break;
      case 'say': {
        // Nur feste Sprüche, kein freier Text. Höchstens einer alle zwei Sekunden.
        const now = Date.now();
        if (!Number.isInteger(msg.n) || msg.n < 0 || msg.n > 7 || now - (client.said || 0) < 2000) return;
        client.said = now;
        for (const c of this.clients) if (c.watching === game.id) c.send({ t: 'say', id: game.id, color, n: msg.n });
        return;
      }
      case 'rematch': changed = this.rematch(game, client); break;
    }
    if (changed) this.publish(game);
  }

  validTc(client, tc) {
    if (TIME_CONTROLS.includes(tc)) return true;
    client.send({ t: 'error', code: 'tc' });
    return false;
  }

  addGame(opts) {
    const game = new Game({ id: newId(), ...opts });
    this.games.set(game.id, game);
    return game;
  }

  full(client) {
    if (this.games.size < MAX_GAMES) return false;
    client.send({ t: 'error', code: 'full' });
    return true;
  }

  seek(client, tc) {
    if (!this.validTc(client, tc) || this.full(client)) return;
    this.unseek(client);
    const rival = this.seeks.get(tc);
    if (rival && rival.token !== client.token) {
      this.seeks.delete(tc);
      const pair = [client, rival].map((c) => this.playerOf(c));
      if (randomInt(2)) pair.reverse();
      const game = this.addGame({ tc, white: pair[0], black: pair[1] });
      for (const c of [client, rival]) c.send({ t: 'matched', id: game.id });
    } else {
      this.seeks.set(tc, client);
      client.send({ t: 'seeking', tc });
    }
  }

  unseek(client) {
    for (const [tc, c] of this.seeks) if (c === client) this.seeks.delete(tc);
  }

  create(client, { tc, color }) {
    if (!this.validTc(client, tc) || this.full(client)) return;
    // Pro Person nur eine offene Einladung.
    for (const [id, g] of this.games) if (g.status === 'waiting' && g.colorOf(client.token)) this.games.delete(id);
    const me = this.playerOf(client);
    const white = color === 'w' || (color !== 'b' && randomInt(2) === 0);
    const game = this.addGame({ tc, [white ? 'white' : 'black']: me });
    client.send({ t: 'created', id: game.id });
  }

  open(client, id) {
    const game = this.games.get(id);
    if (!game) return client.send({ t: 'error', code: 'missing', id });
    if (client.watching !== id) this.leave(client);
    client.watching = id;
    game.join(this.playerOf(client));
    const color = game.colorOf(client.token);
    if (color) game.setConnected(color, true);
    this.publish(game);
  }

  leave(client) {
    const game = client.watching && this.games.get(client.watching);
    client.watching = null;
    const color = game?.colorOf(client.token);
    if (!color) return;
    const still = [...this.clients].some((c) => c.watching === game.id && c.token === client.token);
    if (!still) {
      game.setConnected(color, false);
      this.publish(game);
    }
  }

  /** Eingriffe. Das Recht wird bei jeder Nachricht neu in der Datenbank geprüft. */
  admin(client, msg) {
    if (!client.user || !this.isAdmin(client.user.id)) return;
    if (msg.do === 'list') {
      const games = [...this.games.values()].filter((g) => g.status === 'playing').slice(0, 100)
        .map((g) => ({ id: g.id, tc: g.tc, w: g.players.w.name, b: g.players.b.name, moves: g.moves.length }));
      client.send({ t: 'adminGames', games });
      return;
    }
    if (msg.do === 'notice') {
      const text = String(msg.text ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 200);
      if (text) for (const c of this.clients) if (c.token) c.send({ t: 'notice', text });
      return;
    }
    const game = this.games.get(String(msg.id));
    if (game?.adminAct(msg)) this.publish(game);
  }

  rematch(game, client) {
    if (game.status !== 'over' || game.next) return false;
    game.rematch.add(client.token);
    if (game.rematch.size === 2) {
      // Farben tauschen
      game.next = this.addGame({ tc: game.tc, white: game.players.b, black: game.players.w }).id;
    }
    return true;
  }

  publish(game) {
    if (game.status === 'over' && !game.saved) {
      game.saved = true;
      if (game.reason !== 'aborted') {
        try {
          const gained = this.onFinish(game) || {};
          for (const c of this.clients) {
            const gain = c.watching === game.id && gained[game.colorOf(c.token)];
            if (gain) c.send({ t: 'xp', ...gain });
          }
        } catch (e) { console.error('Partie nicht gespeichert', e); }
      }
    }
    for (const c of this.clients) if (c.watching === game.id) c.send({ t: 'game', game: game.view(c.token) });
  }

  stats() {
    let playing = 0;
    for (const g of this.games.values()) if (g.status === 'playing') playing++;
    return { t: 'stats', online: new Set([...this.clients].map((c) => c.token).filter(Boolean)).size, playing };
  }

  broadcastStats() {
    const s = this.stats();
    for (const c of this.clients) if (c.token) c.send(s);
  }

  tick(now = Date.now()) {
    for (const [id, g] of this.games) {
      if (g.tick(now)) this.publish(g);
      if (g.status !== 'playing' && now - g.touched > KEEP_MS && ![...this.clients].some((c) => c.watching === id)) {
        this.games.delete(id);
      }
    }
  }
}
