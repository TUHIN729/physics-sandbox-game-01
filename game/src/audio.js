// audio.js — every sound in Moonbridge Yard is synthesized live with
// WebAudio. No audio files, no network: a thud is a filtered noise burst,
// a snap is a short crack, the win fanfare is three little sine notes.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function noiseBuffer(seconds = 0.2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return buf;
}

function playNoise({ freq = 800, dur = 0.12, gain = 0.2, type = 'lowpass' }) {
  if (!ctx || muted) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.05);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start();
}

function playTone({ freq = 440, dur = 0.15, gain = 0.15, type = 'sine', slideTo = null }) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

export const sfx = {
  // A soft wooden thud when something lands hard.
  thud(strength = 0.5) {
    playNoise({ freq: 300 + strength * 300, dur: 0.1 + strength * 0.08, gain: 0.08 + strength * 0.2 });
  },
  // The sharp crack of a beam snapping.
  snap() {
    playNoise({ freq: 2400, dur: 0.07, gain: 0.25, type: 'highpass' });
    playTone({ freq: 180, dur: 0.08, gain: 0.12, type: 'square', slideTo: 70 });
  },
  // A click when a part is placed or a tool is picked.
  place() {
    playTone({ freq: 520, dur: 0.06, gain: 0.1, type: 'triangle' });
    playTone({ freq: 780, dur: 0.05, gain: 0.06, type: 'triangle' });
  },
  // The welding zap when two parts join.
  weld() {
    playTone({ freq: 1200, dur: 0.09, gain: 0.1, type: 'sawtooth', slideTo: 300 });
  },
  // A low rumble while the quake shakes the yard.
  quake() {
    playNoise({ freq: 120, dur: 0.7, gain: 0.3 });
  },
  // A rising blip as the orb nears the beacon.
  nearGoal() {
    playTone({ freq: 660, dur: 0.12, gain: 0.08, type: 'sine', slideTo: 990 });
  },
  // Three-note fanfare when the orb is delivered.
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone({ freq: f, dur: 0.22, gain: 0.14 }), i * 110);
    });
  },
  // A sad descending buzz when the orb is lost.
  lose() {
    playTone({ freq: 220, dur: 0.4, gain: 0.12, type: 'sawtooth', slideTo: 110 });
  },
};
