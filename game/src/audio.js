// audio.js — every sound is synthesized with WebAudio oscillators: no audio
// files, no network. One job: make the world sound alive.
export function createAudio() {
  return {
    ctx: null,
    musicTimer: 0,
    muted: false,
    started: false,
  };
}

function ensureCtx(audio) {
  if (!audio.ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
    } catch (e) {
      audio.ctx = null;
    }
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

export function startAudio(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  audio.started = true;
}

// A short tone: frequency slide, gain envelope, oscillator type.
function blip(audio, freq, freqEnd, dur, type, gain) {
  if (audio.muted) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
  g.gain.setValueAtTime(gain || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function soundChop(audio) {
  blip(audio, 180, 90, 0.09, 'square', 0.1);
  blip(audio, 90, 50, 0.12, 'triangle', 0.14);
}

export function soundPickup(audio) {
  blip(audio, 660, 990, 0.12, 'sine', 0.12);
}

export function soundCraft(audio) {
  blip(audio, 330, 330, 0.1, 'triangle', 0.12);
  setTimeout(() => blip(audio, 495, 495, 0.14, 'triangle', 0.12), 90);
  setTimeout(() => blip(audio, 660, 660, 0.18, 'triangle', 0.12), 180);
}

export function soundHurt(audio) {
  blip(audio, 220, 70, 0.25, 'sawtooth', 0.16);
}

export function soundGrowl(audio) {
  blip(audio, 80, 55, 0.5, 'sawtooth', 0.1);
}

export function soundEat(audio) {
  blip(audio, 520, 700, 0.1, 'sine', 0.1);
}

export function soundFire(audio) {
  blip(audio, 1200, 300, 0.3, 'sine', 0.05);
}

// A slow, quiet two-note pad that drifts under play; night drops a semitone.
export function updateMusic(audio, dt, isNightTime) {
  if (!audio.started || audio.muted) return;
  audio.musicTimer -= dt;
  if (audio.musicTimer > 0) return;
  audio.musicTimer = 2.4;
  const root = isNightTime ? 110 : 130.8;
  blip(audio, root, root, 2.0, 'sine', 0.035);
  blip(audio, root * 1.5, root * 1.5, 2.0, 'sine', 0.025);
}
