// Every sound is made on the spot by Web Audio: oscillators, noise and filters, in a room of
// reverb made of noise. There are no recordings. The music is written for this game, and never
// quite repeats: slow chords in D Dorian under a few bell notes, chosen afresh each bar.
let ctx = null, out = null, sfxBus = null, musicBus = null, wet = null, noise = null, on = true, playing = false, timer = 0, bar = 0;
let volume = 0.7, musicLevel = 0.45;

export function startSound() {
  if (ctx) { ctx.resume(); return; }
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -18; squash.knee.value = 12; squash.ratio.value = 4;
  out = ctx.createGain(); out.gain.value = on ? volume : 0;
  out.connect(squash); squash.connect(ctx.destination);
  const n = ctx.sampleRate, room = ctx.createBuffer(2, n * 3.2, n);
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.6; }
  const verb = ctx.createConvolver(); verb.buffer = room;
  wet = ctx.createGain(); wet.gain.value = 0.4; wet.connect(verb); verb.connect(out);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(out);
  musicBus = ctx.createGain(); musicBus.gain.value = musicLevel; musicBus.connect(out);
  const m = ctx.createGain(); m.gain.value = 0.5; musicBus.connect(m); m.connect(wet);
  noise = ctx.createBuffer(1, n, n);
  const d = noise.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
}
export function setSound(yes) { on = yes; if (out) out.gain.setTargetAtTime(yes ? volume : 0, ctx.currentTime, 0.05); }
export const soundOn = () => on;
export function setMusic(v) { musicLevel = v; if (musicBus) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.1); }

function voice({ type = "sine", from, to = from, time = 0.2, gain = 0.2, at = 0, dest = sfxBus, attack = 0.004, pan = 0, filter = null, q = 1, filterTo = null, send = 0.2, release = null }) {
  if (!ctx || !dest) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  if (release) { g.gain.setValueAtTime(gain, t + time - release); g.gain.linearRampToValueAtTime(0.0001, t + time); }
  else g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(filterTo ? from * 6 : from * 3, t); if (filterTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t + time); node.connect(f); node = f; }
  node.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); end = p; }
  end.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = send; end.connect(s); s.connect(wet); }
  o.start(t); o.stop(t + time + 0.05);
}
function hiss({ time = 0.3, gain = 0.3, at = 0, from = 2000, to = 200, type = "lowpass", q = 0.7, pan = 0, send = 0.3 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + time);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  s.connect(f); f.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; }
  end.connect(sfxBus);
  if (send) { const w = ctx.createGain(); w.gain.value = send; end.connect(w); w.connect(wet); }
  s.start(t, Math.random()); s.stop(t + time + 0.05);
}

const NOTE = (n) => 293.66 * 2 ** (n / 12);
export function sfx(name, o = {}) {
  if (!ctx || !on) return;
  const pan = o.pan ?? 0;
  switch (name) {
    case "click": voice({ type: "triangle", from: 1800, to: 1200, time: 0.05, gain: 0.08, send: 0 }); break;
    case "pick": voice({ type: "sine", from: NOTE(12), time: 0.18, gain: 0.12 }); voice({ type: "sine", from: NOTE(19), time: 0.22, gain: 0.06, at: 0.04 }); break;
    case "open": voice({ type: "sine", from: NOTE(7), to: NOTE(12), time: 0.25, gain: 0.08 }); break;
    case "order": voice({ type: "triangle", from: NOTE(14), time: 0.12, gain: 0.1 }); voice({ type: "triangle", from: NOTE(21), time: 0.16, gain: 0.08, at: 0.07 }); break;
    case "no": voice({ type: "square", from: 180, to: 150, time: 0.18, gain: 0.06, filter: "lowpass" }); break;
    case "batch":
      // A card reader at speed, then the job's end.
      for (let i = 0; i < 14; i++) hiss({ time: 0.03, gain: 0.12, at: i * 0.045, from: 3200 + (i % 3) * 600, to: 1400, type: "bandpass", q: 3, send: 0.05 });
      voice({ type: "sine", from: NOTE(0), time: 0.9, gain: 0.1, at: 0.66 }); voice({ type: "sine", from: NOTE(7), time: 0.9, gain: 0.07, at: 0.7 }); voice({ type: "sine", from: NOTE(12), time: 1.1, gain: 0.06, at: 0.76 });
      break;
    case "learned": [0, 4, 7, 12, 16].forEach((n, i) => voice({ type: "sine", from: NOTE(n + 5), time: 1.2, gain: 0.07, at: i * 0.08 })); break;
    case "colony": [0, 7, 14].forEach((n, i) => voice({ type: "triangle", from: NOTE(n + 2), time: 1.4, gain: 0.07, at: i * 0.12 })); break;
    case "war": voice({ type: "sawtooth", from: 73.4, time: 1.6, gain: 0.12, filter: "lowpass", filterTo: 300, attack: 0.1 }); voice({ type: "sawtooth", from: 110, time: 1.4, gain: 0.08, filter: "lowpass", filterTo: 260, attack: 0.1, at: 0.15 }); break;
    case "peace": [0, 5, 9, 12].forEach((n, i) => voice({ type: "sine", from: NOTE(n), time: 1.6, gain: 0.06, at: i * 0.15 })); break;
    case "slug": voice({ type: "square", from: 900, to: 300, time: 0.07, gain: 0.04, pan, send: 0.1, filter: "lowpass" }); break;
    case "beam": voice({ type: "sawtooth", from: 1500, to: 380, time: 0.22, gain: 0.04, pan, filter: "bandpass", q: 4, filterTo: 900, send: 0.25 }); break;
    case "ball": voice({ type: "sine", from: 220, to: 90, time: 0.4, gain: 0.08, pan, send: 0.3 }); hiss({ time: 0.3, gain: 0.05, from: 900, to: 300, pan }); break;
    case "hit": hiss({ time: 0.12, gain: 0.07, from: 2500, to: 600, pan, send: 0.1 }); break;
    case "ward": voice({ type: "sine", from: 1400, to: 2200, time: 0.25, gain: 0.03, pan, send: 0.5 }); break;
    case "boom": hiss({ time: o.big ? 2.2 : 1.1, gain: o.big ? 0.5 : 0.3, from: o.big ? 1400 : 2200, to: 60, pan, send: 0.5 }); voice({ type: "sine", from: o.big ? 70 : 110, to: 30, time: o.big ? 1.8 : 0.8, gain: o.big ? 0.4 : 0.2, pan }); break;
  }
}

/* ---- the music */
const CHORDS = [[0, 3, 7, 10], [-2, 2, 5, 9], [-4, 0, 3, 7], [-7, -3, 0, 5], [5, 9, 12, 15], [-5, -2, 2, 5]];
function playBar(at, tense) {
  const len = tense ? 4.2 : 6;
  const c = CHORDS[(bar * (tense ? 5 : 1) + (bar % 3 === 2 ? 3 : 0)) % CHORDS.length];
  for (const n of c) {
    voice({ type: "sawtooth", from: NOTE(n - 12) / 2, time: len, gain: 0.035, at, attack: len * 0.35, release: len * 0.4, dest: musicBus, filter: "lowpass", q: 0.4, filterTo: tense ? 700 : 500, send: 0 });
    voice({ type: "triangle", from: NOTE(n - 12) / 2 * 1.003, time: len, gain: 0.03, at, attack: len * 0.4, release: len * 0.4, dest: musicBus, send: 0 });
  }
  voice({ type: "sine", from: NOTE(c[0] - 24) / 2, time: len, gain: tense ? 0.09 : 0.06, at, attack: 1, release: 1.5, dest: musicBus, send: 0 });
  // A few bell notes over it.
  const scale = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15];
  for (let k = 0; k < (tense ? 5 : 3); k++) if (Math.random() < 0.7) {
    const n = scale[Math.floor(Math.random() * scale.length)] + 12;
    voice({ type: "sine", from: NOTE(n), time: 2.6, gain: 0.025, at: at + 0.4 + k * (len / 4) + Math.random() * 0.3, dest: musicBus, send: 0.6 });
    voice({ type: "sine", from: NOTE(n) * 2.01, time: 1.2, gain: 0.008, at: at + 0.4 + k * (len / 4), dest: musicBus, send: 0.6 });
  }
  bar++;
  return len;
}
let tension = false;
export function startMusic() {
  if (!ctx || playing) return;
  playing = true;
  let next = ctx.currentTime + 0.3;
  const go = () => { if (!playing) return; while (next < ctx.currentTime + 2) next += playBar(next - ctx.currentTime, tension); timer = setTimeout(go, 700); };
  go();
}
export function stopMusic() { playing = false; clearTimeout(timer); }
export function tense(yes) { tension = !!yes; }
