// Tiny WebAudio feedback: no assets, no network. Created lazily on the first
// user gesture so browsers never block it; every call is safe before that.
let ctx = null;
export function wakeAudio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
function tone(freq, dur, type, gain, slideTo) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + dur);
}
export const sfx = {
  select: () => tone(660, 0.07, 'sine', 0.05),
  move: () => tone(330, 0.12, 'sine', 0.05, 440),
  hit: () => tone(180, 0.16, 'square', 0.07, 90),
  miss: () => tone(520, 0.14, 'sine', 0.04, 300),
  heal: () => { tone(523, 0.14, 'sine', 0.05); setTimeout(() => tone(784, 0.18, 'sine', 0.05), 90); },
  special: () => tone(440, 0.25, 'triangle', 0.08, 880),
  tide: () => tone(140, 0.5, 'sine', 0.06, 90),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.07), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.07), i * 170)),
};
