// audio.js — every sound in Ember & Tide is synthesized with WebAudio.
// No audio files, no network: short oscillator envelopes for clicks, card
// plays, hits, heals and the win/lose jingles. The context is created lazily
// on the first user gesture (browser autoplay rules), and M toggles mute.

let ctx = null;
let master = null;
let muted = false;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

// One enveloped oscillator note. freq may glide to freqEnd over the note.
function tone({ freq, freqEnd = null, type = 'sine', dur = 0.15, vol = 0.2, delay = 0 }) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A short burst of filtered noise, for impacts and card whooshes.
function noise({ dur = 0.12, vol = 0.15, delay = 0, low = 400, high = 2400 }) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(high, t0);
  filter.frequency.exponentialRampToValueAtTime(low, t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  // Call from any pointer/key handler so the context unlocks on a gesture.
  unlock() {
    ensureContext();
  },
  toggleMute() {
    muted = !muted;
    return muted;
  },
  isMuted() {
    return muted;
  },
  click() {
    tone({ freq: 660, freqEnd: 520, type: 'triangle', dur: 0.07, vol: 0.12 });
  },
  select() {
    tone({ freq: 880, type: 'triangle', dur: 0.08, vol: 0.1 });
    tone({ freq: 1320, type: 'sine', dur: 0.1, vol: 0.06, delay: 0.04 });
  },
  playCard() {
    noise({ dur: 0.16, vol: 0.12, low: 500, high: 3200 });
    tone({ freq: 392, type: 'triangle', dur: 0.12, vol: 0.1, delay: 0.03 });
    tone({ freq: 587, type: 'triangle', dur: 0.14, vol: 0.1, delay: 0.09 });
  },
  spell() {
    tone({ freq: 523, freqEnd: 1046, type: 'sine', dur: 0.28, vol: 0.14 });
    tone({ freq: 784, freqEnd: 1568, type: 'sine', dur: 0.24, vol: 0.07, delay: 0.06 });
    noise({ dur: 0.25, vol: 0.05, low: 1200, high: 5200 });
  },
  attack() {
    noise({ dur: 0.14, vol: 0.18, low: 300, high: 1800 });
    tone({ freq: 180, freqEnd: 70, type: 'square', dur: 0.16, vol: 0.1 });
  },
  hit() {
    tone({ freq: 140, freqEnd: 55, type: 'triangle', dur: 0.22, vol: 0.24 });
    noise({ dur: 0.1, vol: 0.14, low: 200, high: 900 });
  },
  death() {
    tone({ freq: 440, freqEnd: 110, type: 'sawtooth', dur: 0.35, vol: 0.07 });
    noise({ dur: 0.3, vol: 0.08, low: 150, high: 700 });
  },
  heal() {
    tone({ freq: 659, type: 'sine', dur: 0.2, vol: 0.1 });
    tone({ freq: 988, type: 'sine', dur: 0.26, vol: 0.09, delay: 0.09 });
  },
  shield() {
    tone({ freq: 1046, type: 'triangle', dur: 0.16, vol: 0.09 });
    tone({ freq: 1568, type: 'sine', dur: 0.2, vol: 0.06, delay: 0.05 });
  },
  freeze() {
    tone({ freq: 2093, freqEnd: 1568, type: 'sine', dur: 0.3, vol: 0.08 });
    noise({ dur: 0.2, vol: 0.05, low: 3000, high: 7000 });
  },
  draw() {
    noise({ dur: 0.1, vol: 0.07, low: 800, high: 3600 });
  },
  invalid() {
    tone({ freq: 196, type: 'square', dur: 0.1, vol: 0.07 });
    tone({ freq: 185, type: 'square', dur: 0.14, vol: 0.07, delay: 0.09 });
  },
  turn() {
    tone({ freq: 523, type: 'triangle', dur: 0.12, vol: 0.1 });
    tone({ freq: 784, type: 'triangle', dur: 0.16, vol: 0.1, delay: 0.1 });
  },
  win() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: 0.32, vol: 0.16, delay: i * 0.14 }));
    tone({ freq: 262, type: 'sine', dur: 1.1, vol: 0.1, delay: 0.1 });
  },
  lose() {
    const notes = [392, 370, 349, 311, 262];
    notes.forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: 0.4, vol: 0.14, delay: i * 0.2 }));
    tone({ freq: 131, freqEnd: 98, type: 'sine', dur: 1.2, vol: 0.12, delay: 0.2 });
  },
};
