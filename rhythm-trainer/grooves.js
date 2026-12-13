// Lógica pura del secuenciador de grooves: pistas, patrones prediseñados y
// conversión de la cuadrícula en eventos para el programador. Se puede probar con Node.

export const TRACKS = [
  { id: 'abierto', name: 'Hi-hat abierto' },
  { id: 'hihat', name: 'Hi-hat' },
  { id: 'clave', name: 'Clave' },
  { id: 'palmas', name: 'Palmas' },
  { id: 'caja', name: 'Caja' },
  { id: 'bombo', name: 'Bombo' },
];

/**
 * Formatos de cuadrícula: `beats` pulsos de negra (o de negra con puntillo en
 * 12/8) divididos en `sub` pasos.
 */
export const GRIDS = [
  { id: '4x4', name: '4/4 · semicorcheas', beats: 4, sub: 4 },
  { id: '3x4', name: '3/4 · semicorcheas', beats: 3, sub: 4 },
  { id: '4x3', name: '12/8 · corcheas', beats: 4, sub: 3 },
];
export const findGrid = (id) => GRIDS.find((g) => g.id === id) || GRIDS[0];

/**
 * Patrones prediseñados, ordenados por nivel. En cada pista: 'x' golpe,
 * 'X' golpe acentuado, '.' silencio.
 */
export const PRESETS = [
  {
    id: 'rock', name: 'Rock básico', level: 1, grid: '4x4', bpm: 100,
    info: 'Bombo en 1 y 3, caja en 2 y 4 y hi-hat en corcheas: la base de casi todo el rock y el pop.',
    tracks: { hihat: 'x.x.x.x.x.x.x.x.', caja: '....X.......X...', bombo: 'x.......x.......' },
  },
  {
    id: 'piso', name: 'Cuatro al piso', level: 1, grid: '4x4', bpm: 120,
    info: 'El bombo marca los cuatro pulsos y el hi-hat abierto va a contratiempo, como en la música de baile.',
    tracks: { abierto: '..x...x...x...x.', palmas: '....x.......x...', bombo: 'X...x...X...x...' },
  },
  {
    id: 'vals', name: 'Vals', level: 1, grid: '3x4', bpm: 90,
    info: 'Compás de tres: un golpe grave en el 1 y dos golpes livianos en el 2 y el 3.',
    tracks: { hihat: '....x...x...', bombo: 'X...........' },
  },
  {
    id: 'pop', name: 'Pop con síncopa', level: 2, grid: '4x4', bpm: 96,
    info: 'El segundo bombo se adelanta a la segunda corchea del 2 y empuja el groove hacia adelante.',
    tracks: { hihat: 'x.x.x.x.x.x.x.x.', caja: '....X.......X...', bombo: 'x.....x.x.......' },
  },
  {
    id: 'shuffle', name: 'Shuffle', level: 2, grid: '4x3', bpm: 80,
    info: 'Cada pulso se divide en tres; el hi-hat toca la primera y la tercera parte, el "galope" del blues.',
    tracks: { hihat: 'x.xx.xx.xx.x', caja: '...X.....X..', bombo: 'x.....x.....' },
  },
  {
    id: 'dembow', name: 'Dembow', level: 2, grid: '4x4', bpm: 92,
    info: 'Bombo en los cuatro pulsos y una caja que repite el patrón 3 + 3 + 2 de semicorcheas.',
    tracks: { caja: '...x..x....x..x.', bombo: 'X...x...X...x...' },
  },
  {
    id: 'funk', name: 'Funk', level: 3, grid: '4x4', bpm: 92,
    info: 'Semicorcheas en el hi-hat, bombos sincopados y notas fantasma suaves en la caja.',
    tracks: { hihat: 'xxxXxxxXxxxXxxxX', caja: '....X..x.x..X..x', bombo: 'x.x.......xx....' },
  },
  {
    id: 'bossa', name: 'Bossa nova', level: 3, grid: '4x4', bpm: 120,
    info: 'El bombo alterna negra con puntillo y corchea mientras la clave dibuja un patrón de dos compases comprimido en uno.',
    tracks: { hihat: 'xxxxxxxxxxxxxxxx', clave: 'x..x..x...x..x..', bombo: 'x..xx..xx..xx..x' },
  },
  {
    id: 'son', name: 'Clave de son 3-2', level: 3, grid: '4x4', bpm: 100,
    info: 'Tres golpes y luego dos: la clave organiza el ritmo de la salsa y el son. El bombo toca el "tumbao".',
    tracks: { clave: 'x..x..x...x.x...', bombo: '......x.....x...' },
  },
  {
    id: 'seis', name: '12/8 afro', level: 3, grid: '4x3', bpm: 70,
    info: 'La campana (clave) de siete golpes sobre doce corcheas; se siente a la vez en dos y en tres.',
    tracks: { clave: 'x.x.xx.x.x.x', palmas: '..x..x..x..x', bombo: 'x.....x.....' },
  },
];
export const findPreset = (id) => PRESETS.find((p) => p.id === id);

/** Cuadrícula vacía: un arreglo de pasos (0 nada, 1 golpe, 2 acento) por pista. */
export function emptyPattern(steps) {
  return Object.fromEntries(TRACKS.map((t) => [t.id, Array(steps).fill(0)]));
}

/** Convierte un patrón prediseñado en cuadrícula. */
export function presetPattern(preset) {
  const g = findGrid(preset.grid);
  const steps = g.beats * g.sub;
  const pattern = emptyPattern(steps);
  for (const [track, str] of Object.entries(preset.tracks)) {
    pattern[track] = Array.from({ length: steps }, (_, i) => (str[i] === 'X' ? 2 : str[i] === 'x' ? 1 : 0));
  }
  return pattern;
}

/** Ajusta una cuadrícula a otra cantidad de pasos (recorta o rellena). */
export function resizePattern(pattern, steps) {
  const out = emptyPattern(steps);
  for (const t of TRACKS) {
    const src = pattern?.[t.id] || [];
    for (let i = 0; i < steps; i++) out[t.id][i] = src[i] || 0;
  }
  return out;
}

/** Siguiente estado de un paso al tocarlo: vacío → golpe → acento → vacío. */
export const nextStep = (v) => (v + 1) % 3;

/**
 * Eventos de un compás para el programador: uno por paso (aunque esté vacío,
 * para mover el cursor), con sus golpes. `swing` (50 a 75) retrasa la segunda
 * semicorchea de cada par: 50 = recto, 66 ≈ tresillo. Solo aplica con sub = 4.
 */
export function grooveEvents(pattern, grid, { swing = 50, muted = [] } = {}) {
  const steps = grid.beats * grid.sub;
  const events = [];
  for (let step = 0; step < steps; step++) {
    let offset = step / grid.sub;
    if (grid.sub === 4 && step % 2 === 1) offset = (step - 1) / 4 + 0.5 * (swing / 100);
    const hits = [];
    for (const t of TRACKS) {
      const v = pattern[t.id]?.[step] || 0;
      if (v && !muted.includes(t.id)) hits.push({ track: t.id, accent: v === 2 });
    }
    events.push({ step, offset, hits });
  }
  return { events, length: grid.beats };
}
