// Lógica pura de los ejercicios de lectura rítmica (sin DOM ni audio).
// Un ejercicio es una lista de compases; cada compás, una lista de "celdas"
// rítmicas que ocupan uno o dos pulsos de negra. Se puede probar con Node.

const N = (d) => ({ d }); // nota de `d` pulsos
const R = (d) => ({ d, rest: true }); // silencio de `d` pulsos

/**
 * Celdas rítmicas. `beats` = pulsos que ocupa; `notes` = figuras en orden;
 * `tuplet` = grupo irregular (3 = tresillo).
 */
export const CELLS = {
  q: { beats: 1, notes: [N(1)] }, // negra
  qr: { beats: 1, notes: [R(1)] }, // silencio de negra
  h: { beats: 2, notes: [N(2)] }, // blanca
  ee: { beats: 1, notes: [N(1 / 2), N(1 / 2)] }, // dos corcheas
  re: { beats: 1, notes: [R(1 / 2), N(1 / 2)] }, // silencio de corchea + corchea
  er: { beats: 1, notes: [N(1 / 2), R(1 / 2)] }, // corchea + silencio de corchea
  dqe: { beats: 2, notes: [N(3 / 2), N(1 / 2)] }, // negra con puntillo + corchea
  ssss: { beats: 1, notes: [N(1 / 4), N(1 / 4), N(1 / 4), N(1 / 4)] }, // cuatro semicorcheas
  ess: { beats: 1, notes: [N(1 / 2), N(1 / 4), N(1 / 4)] }, // corchea + dos semicorcheas
  sse: { beats: 1, notes: [N(1 / 4), N(1 / 4), N(1 / 2)] }, // dos semicorcheas + corchea
  des: { beats: 1, notes: [N(3 / 4), N(1 / 4)] }, // corchea con puntillo + semicorchea
  sde: { beats: 1, notes: [N(1 / 4), N(3 / 4)] }, // semicorchea + corchea con puntillo
  ses: { beats: 1, notes: [N(1 / 4), N(1 / 2), N(1 / 4)] }, // síncopa de semicorcheas
  rsss: { beats: 1, notes: [R(1 / 4), N(1 / 4), N(1 / 4), N(1 / 4)] }, // silencio + tres semicorcheas
  trip: { beats: 1, tuplet: 3, notes: [N(1 / 3), N(1 / 3), N(1 / 3)] }, // tresillo de corcheas
};

/** Niveles de dificultad: qué celdas aparecen (con su peso) y un tempo sugerido. */
export const LEVELS = [
  {
    id: 1, name: 'Principiante', bpm: 70,
    desc: 'Negras, blancas y silencios de negra.',
    cells: { q: 6, qr: 2, h: 2 },
  },
  {
    id: 2, name: 'Básico', bpm: 75,
    desc: 'Suma corcheas, silencios de corchea y la negra con puntillo.',
    cells: { q: 3, qr: 1, h: 1, ee: 4, re: 2, er: 2, dqe: 2 },
  },
  {
    id: 3, name: 'Intermedio', bpm: 70,
    desc: 'Suma semicorcheas y sus combinaciones con corcheas.',
    cells: { q: 2, qr: 1, ee: 3, re: 1, er: 1, dqe: 1, ssss: 2, ess: 3, sse: 3 },
  },
  {
    id: 4, name: 'Avanzado', bpm: 65,
    desc: 'Corcheas con puntillo, síncopas de semicorchea y tresillos.',
    cells: { q: 1, ee: 2, re: 1, dqe: 1, ssss: 1, ess: 2, sse: 2, des: 3, sde: 2, ses: 2, rsss: 2, trip: 2 },
  },
];

export const findLevel = (id) => LEVELS.find((l) => l.id === Number(id)) || LEVELS[0];

/** Elige una clave de `weights` al azar según su peso. */
function pickWeighted(weights, rng) {
  const entries = Object.entries(weights);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r < 0) return key;
  }
  return entries[entries.length - 1][0];
}

const countNotes = (cells) => cells.reduce((n, id) => n + CELLS[id].notes.filter((x) => !x.rest).length, 0);

/**
 * Genera un compás de `beats` pulsos de negra para un nivel.
 * Siempre tiene al menos dos notas (o una, en compases de 2 pulsos).
 * `rng` devuelve números en [0, 1) (por defecto Math.random).
 */
export function generateMeasure(levelId, beats, rng = Math.random) {
  const level = findLevel(levelId);
  const minNotes = Math.min(2, beats - 1);
  for (let attempt = 0; attempt < 50; attempt++) {
    const cells = [];
    let left = beats;
    while (left > 0) {
      const options = Object.fromEntries(
        Object.entries(level.cells).filter(([id]) => CELLS[id].beats <= left),
      );
      const id = pickWeighted(options, rng);
      cells.push(id);
      left -= CELLS[id].beats;
    }
    if (countNotes(cells) >= minNotes) return cells;
  }
  return Array(beats).fill('q');
}

/** Genera un ejercicio de `measures` compases. */
export function generateExercise(levelId, beats, measures, rng = Math.random) {
  return Array.from({ length: measures }, () => generateMeasure(levelId, beats, rng));
}

/**
 * Aplana un ejercicio en figuras con su posición.
 * Cada figura: { measure, cell, cellId, index, start (pulsos desde el inicio),
 * startInMeasure, d, rest, tuplet, onset (índice de nota o -1 si es silencio) }.
 */
export function flatten(exercise) {
  const out = [];
  let start = 0;
  let onset = 0;
  exercise.forEach((cells, measure) => {
    let startInMeasure = 0;
    cells.forEach((cellId, cell) => {
      const c = CELLS[cellId];
      c.notes.forEach((n, index) => {
        out.push({
          measure, cell, cellId, index, start, startInMeasure,
          d: n.d, rest: !!n.rest, tuplet: c.tuplet || 0,
          onset: n.rest ? -1 : onset++,
        });
        start += n.d;
        startInMeasure += n.d;
      });
    });
  });
  return out;
}

/** Posiciones (en pulsos desde el inicio) de cada nota que hay que tocar. */
export const onsets = (exercise) => flatten(exercise).filter((f) => !f.rest).map((f) => f.start);

/** Indica si dos ejercicios son idénticos. */
export const sameExercise = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const near = (a, b) => Math.abs(a - b) < 1e-6;

/**
 * Sílaba de conteo para una posición dentro del pulso: el número del pulso
 * en la parte fuerte, "y" a la mitad, "e" y "a" en las semicorcheas, y
 * "la" / "li" en los tresillos.
 */
export function countSyllable(startInMeasure, tuplet = 0) {
  const beat = Math.floor(startInMeasure + 1e-6);
  const frac = startInMeasure - beat;
  if (near(frac, 0)) return String(beat + 1);
  if (tuplet === 3) return near(frac, 1 / 3) ? 'la' : 'li';
  if (near(frac, 1 / 2)) return 'y';
  if (near(frac, 1 / 4)) return 'e';
  if (near(frac, 3 / 4)) return 'a';
  return '';
}
