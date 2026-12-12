// Sintetizador simple con Web Audio (sin archivos de sonido).
let ctx = null;
let master = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function voice(midi, start, dur, vel = 1) {
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  lp.Q.value = 0.4;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'triangle';
  o2.type = 'sine';
  o1.frequency.value = freq(midi);
  o2.frequency.value = freq(midi);
  o2.detune.value = 6;
  const peak = 0.32 * vel;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + 0.012);
  g.gain.exponentialRampToValueAtTime(peak * 0.45, start + 0.35);
  g.gain.setValueAtTime(peak * 0.45, start + Math.max(dur - 0.05, 0.36));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.5);
  o1.connect(lp);
  o2.connect(lp);
  lp.connect(g).connect(master);
  o1.start(start);
  o2.start(start);
  o1.stop(start + dur + 0.6);
  o2.stop(start + dur + 0.6);
}

// Toca un conjunto de notas MIDI. strum: separación entre notas (s).
export function playNotes(midis, { at = 0, dur = 1.2, strum = 0.025 } = {}) {
  if (!ensure()) return 0;
  const t0 = ctx.currentTime + 0.03 + at;
  midis.forEach((m, i) => voice(m, t0 + i * strum, dur, i === 0 ? 0.9 : 0.7));
  return t0;
}

// Toca una secuencia de grupos de notas, uno tras otro.
export function playSequence(groups, { step = 0.9, dur = 0.85, strum = 0.02, onStep } = {}) {
  if (!ensure()) return;
  groups.forEach((g, i) => {
    playNotes(g, { at: i * step, dur, strum });
    if (onStep) setTimeout(() => onStep(i), i * step * 1000 + 30);
  });
  if (onStep) setTimeout(() => onStep(-1), groups.length * step * 1000 + 200);
}
