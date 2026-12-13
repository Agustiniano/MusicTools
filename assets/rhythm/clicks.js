// Sonidos de clic sintetizados con Web Audio (sin archivos de sonido).
// Cada nivel de acento tiene su altura y volumen.

let ctx = null;
let master = null;
let noise = null;

/** Crea (o reanuda) el contexto de audio. Llamar tras una acción del usuario. */
export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const audioContext = () => ctx;

/** Nodo de salida general (con el volumen), para conectar otros sonidos. */
export const outputNode = () => master;

/** Volumen general, de 0 a 1. */
export function setVolume(v) {
  if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
}

// Altura (Hz) y ganancia por nivel.
const VOICES = {
  fuerte: { freq: 1760, gain: 1 },
  medio: { freq: 1320, gain: 0.75 },
  debil: { freq: 880, gain: 0.6 },
  sub: { freq: 660, gain: 0.3 },
};

export const SOUNDS = [
  { id: 'beep', name: 'Electrónico' },
  { id: 'madera', name: 'Madera' },
  { id: 'cencerro', name: 'Cencerro' },
];

function noiseBuffer() {
  if (!noise) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

function envelope(time, peak, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(peak, time + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  g.connect(master);
  return g;
}

/** Agenda un clic del nivel indicado en el instante `time` del reloj de audio. */
export function playClick(level, time, sound = 'beep') {
  const v = VOICES[level];
  if (!ctx || !v) return;
  if (sound === 'madera') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = v.freq * 1.2;
    bp.Q.value = 6;
    src.connect(bp).connect(envelope(time, v.gain * 1.6, 0.045));
    src.start(time);
    src.stop(time + 0.05);
    return;
  }
  const out = envelope(time, v.gain * 0.5, sound === 'cencerro' ? 0.12 : 0.04);
  const freqs = sound === 'cencerro' ? [v.freq * 0.45, v.freq * 0.67] : [v.freq];
  for (const f of freqs) {
    const o = ctx.createOscillator();
    o.type = sound === 'cencerro' ? 'square' : 'sine';
    o.frequency.value = f;
    if (sound === 'cencerro') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 1.5;
      bp.Q.value = 2;
      o.connect(bp).connect(out);
    } else {
      o.connect(out);
    }
    o.start(time);
    o.stop(time + 0.15);
  }
}
