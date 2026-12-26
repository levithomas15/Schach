import { store, token, STATIC } from './util.js';

/** Eine WebSocket-Verbindung für die ganze Seite, verbindet sich bei Abbruch selbst neu. */
class Net extends EventTarget {
  connect() {
    if (STATIC) return;
    if (this.ws && this.ws.readyState <= 1) return;
    clearTimeout(this.timer);
    this.up = false;
    const ws = new WebSocket(new URL('ws', document.baseURI).href.replace(/^http/, 'ws'));
    this.ws = ws;
    ws.onopen = () => this.hello();
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.t === 'welcome') { this.up = true; this.tries = 0; }
      if (msg.t === 'stats') this.stats = msg;
      this.dispatchEvent(new CustomEvent('msg', { detail: msg }));
    };
    ws.onclose = () => {
      this.up = false;
      this.dispatchEvent(new CustomEvent('msg', { detail: { t: 'offline' } }));
      this.tries = (this.tries || 0) + 1;
      this.timer = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.tries));
    };
  }
  /** Neu verbinden, damit der Server An- oder Abmeldung bemerkt. */
  restart() {
    if (!this.ws) return;
    this.ws.onclose = this.ws.onmessage = this.ws.onopen = null;
    this.ws.close();
    this.ws = null;
    this.connect();
  }
  hello() { this.ws.send(JSON.stringify({ t: 'hello', token: token(), name: store.get('name', '') })); }
  send(msg) { if (this.up && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); }
  /** Meldet einen Zuhörer an und gibt die Abmeldung zurück. */
  listen(fn) {
    const f = (e) => fn(e.detail);
    this.addEventListener('msg', f);
    this.connect();
    return () => this.removeEventListener('msg', f);
  }
}
export const net = new Net();
