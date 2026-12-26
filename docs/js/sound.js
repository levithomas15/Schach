import { store } from './util.js';

let ctx;
let noise;
export const soundOn = () => store.get('sound', true);
export const setSound = (on) => store.set('sound', on);
// Browser erlauben Ton erst nach einer Berührung.
addEventListener('pointerdown', () => {
  if (!soundOn()) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* kein Ton möglich */ }
}, true);

/** Holzklopfen: kurzes gefiltertes Rauschen und ein tiefer Ton. */
function knock(at, pitch, loud) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
  }
  const src = new AudioBufferSourceNode(ctx, { buffer: noise });
  src.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: pitch * 6, Q: 0.8 })).connect(new GainNode(ctx, { gain: loud })).connect(ctx.destination);
  src.start(at);
  tone(at, pitch, 0.07, loud * 0.5, 'sine');
}
function tone(at, freq, length, loud, type = 'triangle') {
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(loud, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  const o = new OscillatorNode(ctx, { frequency: freq, type });
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + length);
}
const SOUNDS = {
  move: (t) => knock(t, 190, 0.5),
  capture: (t) => { knock(t, 240, 0.7); knock(t + 0.05, 160, 0.5); },
  check: (t) => { knock(t, 190, 0.5); tone(t + 0.03, 740, 0.2, 0.09); },
  win: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.11, f, 0.35, 0.12)),
  lose: (t) => [392, 330, 262].forEach((f, i) => tone(t + i * 0.16, f, 0.4, 0.1)),
  draw: (t) => [440, 440].forEach((f, i) => tone(t + i * 0.18, f, 0.3, 0.1)),
  low: (t) => [880, 880].forEach((f, i) => tone(t + i * 0.12, f, 0.08, 0.08)),
};
export function play(name) {
  if (ctx?.state === 'running' && soundOn()) SOUNDS[name](ctx.currentTime);
}
