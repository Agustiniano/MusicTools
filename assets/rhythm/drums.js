// Batería sintetizada con Web Audio (sin archivos de sonido): bombo, caja,
// hi-hat, palmas, clave y un sonido de guía para leer ritmos.
// Usa el mismo contexto y volumen que los clics (clicks.js).

import { audioContext, outputNode } from './clicks.js';

let noise = null;

function noiseBuffer(ctx) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** Envolvente de ataque rápido y caída exponencial, conectada a la salida. */
function env(ctx, time, peak, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(peak, time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  g.connect(outputNode());
  return g;
}

function noiseHit(ctx, time, { type, freq, q = 1, peak, decay }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  src.connect(filter).connect(env(ctx, time, peak, decay));
  src.start(time);
  src.stop(time + decay + 0.02);
}

function tone(ctx, time, { type = 'sine', from, to = from, peak, decay }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, time);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, time + decay * 0.6);
  o.connect(env(ctx, time, peak, decay));
  o.start(time);
  o.stop(time + decay + 0.02);
}

const VOICES = {
  bombo: (ctx, t, g) => tone(ctx, t, { from: 140, to: 42, peak: 1.1 * g, decay: 0.38 }),
  caja: (ctx, t, g) => {
    noiseHit(ctx, t, { type: 'highpass', freq: 1200, peak: 0.55 * g, decay: 0.18 });
    tone(ctx, t, { type: 'triangle', from: 210, to: 160, peak: 0.45 * g, decay: 0.09 });
  },
  hihat: (ctx, t, g) => noiseHit(ctx, t, { type: 'highpass', freq: 7500, peak: 0.32 * g, decay: 0.05 }),
  abierto: (ctx, t, g) => noiseHit(ctx, t, { type: 'highpass', freq: 6500, peak: 0.28 * g, decay: 0.32 }),
  palmas: (ctx, t, g) => {
    for (const dt of [0, 0.011, 0.022]) {
      noiseHit(ctx, t + dt, { type: 'bandpass', freq: 1400, q: 1.5, peak: 0.6 * g, decay: dt === 0.022 ? 0.14 : 0.012 });
    }
  },
  clave: (ctx, t, g) => tone(ctx, t, { type: 'triangle', from: 2300, peak: 0.45 * g, decay: 0.06 }),
  guia: (ctx, t, g) => tone(ctx, t, { type: 'triangle', from: 520, to: 500, peak: 0.6 * g, decay: 0.16 }),
  toque: (ctx, t, g) => noiseHit(ctx, t, { type: 'bandpass', freq: 900, q: 2, peak: 0.5 * g, decay: 0.05 }),
};

export const DRUMS = Object.keys(VOICES);

/** Agenda un golpe del instrumento `id` en el instante `time` del reloj de audio. */
export function playDrum(id, time, gain = 1) {
  const ctx = audioContext();
  const voice = VOICES[id];
  if (!ctx || !voice || !outputNode()) return;
  voice(ctx, Math.max(time, ctx.currentTime), gain);
}
