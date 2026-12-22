// All sound is synthesised with WebAudio — no audio files, no network.
// The context only starts after the first key press or click (browser rule),
// and M mutes. Engine pitch follows the player kart's speed.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function setEngine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(70 + speedRatio * 190, t, 0.08);
  engineGain.gain.setTargetAtTime(muted || !racing ? 0 : 0.015 + speedRatio * 0.03, t, 0.1);
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  count: (go) => tone(go ? 880 : 440, go ? 0.45 : 0.18, 'square', 0.1),
  pickup: () => { tone(660, 0.12, 'sine', 0.12); setTimeout(() => tone(990, 0.16, 'sine', 0.12), 70); },
  boost: () => tone(300, 0.5, 'sawtooth', 0.1, 1100),
  hit: () => tone(220, 0.35, 'square', 0.14, 70),
  shield: () => tone(520, 0.3, 'sine', 0.1, 780),
  lap: () => { tone(784, 0.16, 'triangle', 0.13); setTimeout(() => tone(1047, 0.22, 'triangle', 0.13), 110); },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.14), i * 140)),
  click: () => tone(700, 0.06, 'sine', 0.08),
};

export function toggleMute() {
  muted = !muted;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  return muted;
}
export const isMuted = () => muted;
