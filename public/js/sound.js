// Sounds made in code, and vibration. Browsers allow sound only after a tap.
let ac; const ctx = () => (ac ??= new (window.AudioContext ?? window.webkitAudioContext)());
export const unlock = () => { try { void ctx().resume(); } catch { /* no sound */ } };
addEventListener('pointerdown', unlock, { passive: true });
function tone(f, at, len, type = 'square', vol = .15, to = f) { const c = ctx(), o = c.createOscillator(), g = c.createGain(), s = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + len); g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.001, s + len); o.connect(g).connect(c.destination); o.start(s); o.stop(s + len + .02); }
const S = {
  tap: () => tone(500, 0, .06, 'triangle', .1), done: () => [523, 659, 784].forEach((f, i) => tone(f, i * .09, .16, 'triangle', .2)), no: () => tone(180, 0, .25, 'sawtooth', .12, 120), kill: () => { tone(900, 0, .15, 'sawtooth', .25, 90); tone(120, .14, .5, 'square', .25, 40); },
  meeting: () => { for (let i = 0; i < 4; i++) { tone(880, i * .4, .18, 'square', .25); tone(620, i * .4 + .2, .18, 'square', .25); } }, vote: () => tone(700, 0, .1, 'triangle', .2, 1000), sab: () => { for (let i = 0; i < 3; i++) tone(300, i * .7, .6, 'sawtooth', .18, 620); }, noise: () => { for (let i = 0; i < 12; i++) tone(i % 2 ? 1300 : 900, i * .18, .17, 'square', .35); },
  warn: () => { tone(1100, 0, .16, 'square', .3); tone(800, .2, .16, 'square', .3); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .14, .4, 'triangle', .25)), lose: () => [392, 349, 311, 233].forEach((f, i) => tone(f, i * .2, .45, 'sawtooth', .13)), start: () => [196, 196, 294].forEach((f, i) => tone(f, i * .25, .5, 'sawtooth', .15)),
};
export function play(name, buzz) { try { if (ac?.state === 'running') S[name]?.(); } catch { /* no sound */ } if (buzz) navigator.vibrate?.(buzz); }
