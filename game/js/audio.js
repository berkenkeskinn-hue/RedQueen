// Kodla üretilen sesler: ortam (rüzgar, uğultu, damla, uzak çığlık), silah, enfekte.
let ctx = null, master = null, windGain = null, humGain = null, noiseBuf = null;
let volume = 0.8;

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // rüzgar
  const wn = ctx.createBufferSource(); wn.buffer = noiseBuf; wn.loop = true;
  const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 400; wf.Q.value = 0.6;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
  const lfoG = ctx.createGain(); lfoG.gain.value = 250;
  lfo.connect(lfoG).connect(wf.frequency);
  windGain = ctx.createGain(); windGain.gain.value = 0;
  wn.connect(wf).connect(windGain).connect(master);
  wn.start(); lfo.start();

  // iç mekan uğultusu
  const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 55;
  const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 140;
  humGain = ctx.createGain(); humGain.gain.value = 0;
  hum.connect(hf).connect(humGain).connect(master);
  hum.start();
}

export function setVolume(v) { volume = v; if (master) master.gain.value = v; }

export function setAmbience(outdoor, powered) {
  if (!ctx) return;
  const t = ctx.currentTime;
  windGain.gain.setTargetAtTime(outdoor ? 0.22 : 0.05, t, 0.8);
  humGain.gain.setTargetAtTime(outdoor ? 0 : (powered ? 0.05 : 0.015), t, 0.8);
}

function noise(dur, type, freq, gain, q = 1, when = 0) {
  const t = ctx.currentTime + when;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
  return f;
}

function tone(type, f0, f1, dur, gain, when = 0) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  rifle() { if (!ctx) return; noise(0.35, 'lowpass', 1800, 0.9); tone('square', 140, 40, 0.18, 0.35); },
  shotgun() { if (!ctx) return; noise(0.6, 'lowpass', 1200, 1.2); tone('square', 90, 30, 0.3, 0.5); },
  empty() { if (!ctx) return; tone('square', 900, 700, 0.05, 0.15); },
  reload() { if (!ctx) return; tone('square', 300, 200, 0.06, 0.15); tone('square', 500, 400, 0.06, 0.15, 0.25); },
  hit() { if (!ctx) return; noise(0.12, 'bandpass', 600, 0.5, 2); },
  growl(dist = 5) {
    if (!ctx) return;
    const g = Math.max(0.05, 0.4 - dist * 0.02);
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110 + Math.random() * 40, t);
    o.frequency.linearRampToValueAtTime(70, t + 0.7);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3;
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(g, t + 0.05); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(f).connect(gg).connect(master); o.start(t); o.stop(t + 0.9);
  },
  shriek() { if (!ctx) return; tone('sawtooth', 600, 1400, 0.4, 0.25); noise(0.5, 'highpass', 1500, 0.3); },
  bite() { if (!ctx) return; noise(0.25, 'bandpass', 900, 0.8, 4); tone('sawtooth', 200, 60, 0.25, 0.3); },
  hurt() { if (!ctx) return; tone('triangle', 220, 120, 0.3, 0.3); },
  door() { if (!ctx) return; noise(0.5, 'lowpass', 300, 0.4); tone('sine', 80, 50, 0.4, 0.2); },
  locked() { if (!ctx) return; tone('square', 160, 150, 0.12, 0.2); tone('square', 120, 110, 0.12, 0.2, 0.15); },
  beep() { if (!ctx) return; tone('square', 1200, 1200, 0.05, 0.1); },
  pick() { if (!ctx) return; tone('sine', 700, 900, 0.08, 0.15); },
  power() { if (!ctx) return; tone('sawtooth', 40, 120, 1.5, 0.3); noise(1.2, 'lowpass', 500, 0.3); },
  drip() { if (!ctx) return; tone('sine', 1400 + Math.random() * 600, 600, 0.12, 0.06); },
  distantScream() { if (!ctx) return; const f = noise(2.2, 'bandpass', 900, 0.08, 6); f.frequency.linearRampToValueAtTime(1600, ctx.currentTime + 1.5); },
  elevator() { if (!ctx) return; tone('sawtooth', 50, 35, 4, 0.25); noise(4, 'lowpass', 250, 0.25); }
};
