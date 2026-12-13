// Sonido de cuerda pulsada con Web Audio (sin archivos de sonido).
// El contexto de audio se crea en la primera acción del usuario.
let ctx = null;
let master = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Una nota pulsada: ataque rápido, brillo que se apaga y caída exponencial.
function pluck(midi, start, dur, vel) {
  const f = freq(midi);
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(Math.min(f * 10, 9000), start);
  lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, 300), start + 0.6);

  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'triangle';
  o1.frequency.value = f;
  o2.frequency.value = f * 2;
  const g2 = ctx.createGain();
  g2.gain.value = 0.25;

  const peak = 0.28 * vel;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + 0.004);
  g.gain.exponentialRampToValueAtTime(peak * 0.3, start + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  o1.connect(lp);
  o2.connect(g2).connect(lp);
  lp.connect(g).connect(master);
  o1.start(start);
  o2.start(start);
  o1.stop(start + dur + 0.05);
  o2.stop(start + dur + 0.05);
}

// Toca una nota MIDI ahora.
export function playNote(midi, { dur = 1.6, vel = 1 } = {}) {
  if (!ensure()) return;
  pluck(midi, ctx.currentTime + 0.01, dur, vel);
}

// Rasguea varias notas (de grave a agudo).
export function strum(midis, { gap = 0.035, dur = 2.2 } = {}) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + 0.02;
  midis.forEach((m, i) => pluck(m, t0 + i * gap, dur, 0.8));
}

// Toca una secuencia de notas o grupos; onStep(i) avisa qué paso suena (-1 al terminar).
let timers = [];
export function sequence(steps, { step = 0.32, onStep } = {}) {
  if (!ensure()) return;
  stop();
  const t0 = ctx.currentTime + 0.03;
  steps.forEach((s, i) => {
    const group = Array.isArray(s) ? s : [s];
    group.forEach((m, j) => pluck(m, t0 + i * step + j * 0.03, group.length > 1 ? 1.8 : 1.1, 0.85));
    if (onStep) timers.push(setTimeout(() => onStep(i), i * step * 1000 + 30));
  });
  if (onStep) timers.push(setTimeout(() => onStep(-1), steps.length * step * 1000 + 250));
}

export function stop() {
  timers.forEach(clearTimeout);
  timers = [];
}
