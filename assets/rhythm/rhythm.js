// Lógica rítmica pura (sin DOM ni audio): compases, acentos, subdivisiones,
// tap tempo y utilidades de tiempo. La comparten el metrónomo y las futuras
// herramientas de ritmo. Se puede importar y probar con Node.

export const BPM_MIN = 20;
export const BPM_MAX = 300;

/** Niveles de acento, de más fuerte a silencio. */
export const LEVELS = ['fuerte', 'medio', 'debil', 'silencio'];

/**
 * Compases disponibles. `beats` es la cantidad de pulsos escritos, `unit` la
 * figura que vale un pulso (4 = negra, 8 = corchea) y `groups` cómo se agrupan
 * los pulsos: el primero de cada grupo lleva acento medio.
 */
export const METERS = [
  { id: '2/4', beats: 2, unit: 4, groups: [2] },
  { id: '3/4', beats: 3, unit: 4, groups: [3] },
  { id: '4/4', beats: 4, unit: 4, groups: [4] },
  { id: '5/4', beats: 5, unit: 4, groups: [3, 2] },
  { id: '6/8', beats: 6, unit: 8, groups: [3, 3] },
  { id: '7/8', beats: 7, unit: 8, groups: [2, 2, 3] },
  { id: '9/8', beats: 9, unit: 8, groups: [3, 3, 3] },
  { id: '12/8', beats: 12, unit: 8, groups: [3, 3, 3, 3] },
];

/**
 * Subdivisiones de cada pulso. `offsets` son fracciones del pulso (0 a 1)
 * en las que suena un clic.
 */
export const SUBDIVISIONS = [
  { id: '1', name: 'Sin subdivisión', symbol: '♩', offsets: [0] },
  { id: '2', name: 'Corcheas', symbol: '♫', offsets: [0, 1 / 2] },
  { id: '3', name: 'Tresillos', symbol: '3', offsets: [0, 1 / 3, 2 / 3] },
  { id: '4', name: 'Semicorcheas', symbol: '♬', offsets: [0, 1 / 4, 2 / 4, 3 / 4] },
  { id: 'swing', name: 'Swing', symbol: '♩♪', offsets: [0, 2 / 3] },
  { id: 'galope', name: 'Galope', symbol: '♪♬', offsets: [0, 1 / 2, 3 / 4] },
];

/** Indicaciones de tempo tradicionales (rangos aproximados). */
const MARKINGS = [
  [40, 'Grave'],
  [60, 'Largo'],
  [66, 'Larghetto'],
  [76, 'Adagio'],
  [108, 'Andante'],
  [120, 'Moderato'],
  [156, 'Allegro'],
  [176, 'Vivace'],
  [200, 'Presto'],
  [Infinity, 'Prestissimo'],
];

export const findMeter = (id) => METERS.find((m) => m.id === id) || METERS[2];
export const findSubdivision = (id) => SUBDIVISIONS.find((s) => s.id === id) || SUBDIVISIONS[0];

/** Limita y redondea un BPM al rango permitido. */
export function clampBpm(bpm) {
  const n = Math.round(Number(bpm));
  if (!Number.isFinite(n)) return 120;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, n));
}

/** Segundos que dura un pulso a un BPM dado. */
export const secondsPerBeat = (bpm) => 60 / bpm;

/** Nombre italiano del tempo para un BPM. */
export function tempoMarking(bpm) {
  return MARKINGS.find(([max]) => bpm < max)[1];
}

/** Acentos por defecto de un compás: fuerte en el 1, medio al inicio de cada grupo. */
export function defaultAccents(meter) {
  const accents = Array(meter.beats).fill('debil');
  let i = 0;
  for (const g of meter.groups) {
    accents[i] = 'medio';
    i += g;
  }
  accents[0] = 'fuerte';
  return accents;
}

/** Siguiente nivel de acento al tocar un pulso (fuerte → medio → débil → silencio → fuerte). */
export function nextLevel(level) {
  return LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length];
}

/**
 * Eventos de un compás, ordenados en el tiempo.
 * Cada evento: { beat, sub, offset (en pulsos desde el inicio), level }.
 * Las subdivisiones que no caen en el pulso tienen nivel 'sub'
 * (o 'silencio' si el pulso está silenciado).
 */
export function buildMeasure(accents, subdivision) {
  const events = [];
  accents.forEach((level, beat) => {
    subdivision.offsets.forEach((frac, sub) => {
      events.push({
        beat,
        sub,
        offset: beat + frac,
        level: sub === 0 ? level : level === 'silencio' ? 'silencio' : 'sub',
      });
    });
  });
  return events;
}

/**
 * Indica si un compás debe sonar con el modo "compases en silencio":
 * suenan `play` compases y luego se callan `mute`. `bar` empieza en 0.
 */
export function isMutedBar(bar, play, mute) {
  if (!mute || mute <= 0 || play <= 0) return false;
  return bar % (play + mute) >= play;
}

/**
 * Tempo para el compás `bar` con un aumento progresivo: suma `step` BPM cada
 * `every` compases, sin pasar de `max`.
 */
export function rampedBpm(start, bar, step, every, max = BPM_MAX) {
  if (!step || !every) return clampBpm(start);
  const bpm = start + Math.floor(bar / every) * step;
  return clampBpm(step > 0 ? Math.min(bpm, max) : Math.max(bpm, max));
}

/** Formatea segundos como m:ss (o h:mm:ss). */
export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * Tap tempo: registra marcas de tiempo (ms) y calcula el BPM promedio de los
 * últimos intervalos. Si pasan más de `resetAfter` ms entre toques, empieza de nuevo.
 */
export class TapTempo {
  constructor({ maxTaps = 6, resetAfter = 2000 } = {}) {
    this.maxTaps = maxTaps;
    this.resetAfter = resetAfter;
    this.taps = [];
  }

  /** Registra un toque y devuelve el BPM estimado, o null si aún no hay suficientes. */
  tap(timeMs) {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && (timeMs - last > this.resetAfter || timeMs <= last)) this.taps = [];
    this.taps.push(timeMs);
    if (this.taps.length > this.maxTaps) this.taps.shift();
    if (this.taps.length < 2) return null;
    const span = this.taps[this.taps.length - 1] - this.taps[0];
    return clampBpm(60000 / (span / (this.taps.length - 1)));
  }

  reset() {
    this.taps = [];
  }
}
