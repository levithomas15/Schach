/** Stockfish im Web Worker. Anfragen laufen nacheinander; stop() bricht laufende und wartende ab. */
class Engine {
  boot() {
    this.ready ??= new Promise((ok, fail) => {
      this.worker = new Worker('/vendor/stockfish-19-lite-single.js');
      this.worker.onmessage = (e) => {
        const line = String(e.data);
        if (line === 'uciok') this.send('isready');
        else if (line === 'readyok') ok();
        else this.read(line);
      };
      this.worker.onerror = () => {
        this.ready = null;
        this.finish?.(null);
        fail(new Error('Engine nicht geladen'));
      };
      this.send('uci');
    });
    return this.ready;
  }

  send(cmd) { this.worker.postMessage(cmd); }

  /** Ergebnis: { best, lines: [{ cp|mate, pv, depth }] } aus Sicht der Seite am Zug, oder null nach Abbruch. */
  go(fen, opts = {}) {
    const ticket = (this.epoch ??= 0);
    const run = async () => {
      if (ticket !== this.epoch) return null;
      await this.boot();
      if (ticket !== this.epoch) return null;
      return new Promise((resolve) => {
        this.lines = [];
        this.onInfo = opts.onInfo;
        this.finish = (r) => { this.finish = null; resolve(ticket === this.epoch ? r : null); };
        this.send(`setoption name Skill Level value ${opts.skill ?? 20}`);
        this.send(`setoption name MultiPV value ${opts.multipv ?? 1}`);
        this.send(`position fen ${fen}`);
        this.send(`go${opts.depth ? ` depth ${opts.depth}` : ''}${opts.movetime ? ` movetime ${opts.movetime}` : ''}`);
      });
    };
    const job = (this.tail ?? Promise.resolve()).then(run);
    this.tail = job.catch(() => null);
    return job;
  }

  stop() {
    this.epoch = (this.epoch ?? 0) + 1;
    this.onInfo = null;
    if (this.finish) this.send('stop');
  }

  read(line) {
    if (line.startsWith('info') && line.includes(' pv ') && !/bound/.test(line)) {
      const n = +(line.match(/ multipv (\d+)/)?.[1] ?? 1);
      const [, kind, val] = line.match(/ score (cp|mate) (-?\d+)/) || [];
      if (!kind) return;
      this.lines[n - 1] = { [kind]: +val, depth: +line.match(/ depth (\d+)/)[1], pv: line.split(' pv ')[1].trim().split(' ') };
      this.onInfo?.(this.lines.filter(Boolean));
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1];
      this.finish?.({ best: best === '(none)' ? null : best, lines: this.lines.filter(Boolean) });
    }
  }
}
export const engine = new Engine();
