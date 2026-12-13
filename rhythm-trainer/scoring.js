// Evaluación pura de los toques del usuario frente a las notas esperadas.
// Los tiempos están en segundos, en el mismo reloj. Se puede probar con Node.

/** Calificaciones por error absoluto (segundos) y los puntos que valen. */
export const GRADES = [
  { id: 'perfecto', name: 'Perfecta', max: 0.035, points: 100 },
  { id: 'bien', name: 'Bien', max: 0.075, points: 75 },
  { id: 'cerca', name: 'Cerca', max: Infinity, points: 40 },
];

export function gradeFor(error) {
  const abs = Math.abs(error);
  return GRADES.find((g) => abs <= g.max).id;
}

/**
 * Ventana de captura de cada nota: la mitad de la distancia a la nota vecina
 * más cercana, entre 50 y 200 ms. Así un toque no puede contar para dos notas.
 */
export function windows(expected, { min = 0.05, max = 0.2 } = {}) {
  return expected.map((t, i) => {
    const gaps = [];
    if (i > 0) gaps.push(t - expected[i - 1]);
    if (i < expected.length - 1) gaps.push(expected[i + 1] - t);
    const half = gaps.length ? Math.min(...gaps) / 2 : max;
    return Math.min(max, Math.max(min, half));
  });
}

/**
 * Empareja toques con notas. Primero se asignan los pares más cercanos;
 * cada toque y cada nota se usan una sola vez.
 * Devuelve { notes: [{ expected, tap, error, grade }], extras: [tiempos] }.
 * `grade` es 'perfecto' | 'bien' | 'cerca' | 'fallo'; `error` > 0 es tarde.
 */
export function matchTaps(expected, taps) {
  const win = windows(expected);
  const pairs = [];
  expected.forEach((t, i) => {
    taps.forEach((tap, j) => {
      const err = tap - t;
      if (Math.abs(err) <= win[i]) pairs.push({ i, j, err });
    });
  });
  pairs.sort((a, b) => Math.abs(a.err) - Math.abs(b.err));
  const noteTap = new Array(expected.length).fill(-1);
  const usedTap = new Array(taps.length).fill(false);
  for (const p of pairs) {
    if (noteTap[p.i] !== -1 || usedTap[p.j]) continue;
    noteTap[p.i] = p.j;
    usedTap[p.j] = true;
  }
  const notes = expected.map((t, i) => {
    const j = noteTap[i];
    if (j === -1) return { expected: t, tap: null, error: null, grade: 'fallo' };
    const error = taps[j] - t;
    return { expected: t, tap: taps[j], error, grade: gradeFor(error) };
  });
  const extras = taps.filter((_, j) => !usedTap[j]);
  return { notes, extras };
}

/**
 * Resume un resultado: puntaje de 0 a 100 (los toques de más cuentan como
 * notas con 0 puntos), cantidad por calificación, error medio con signo
 * y tendencia ('adelantado', 'atrasado' o 'a tiempo').
 */
export function summarize({ notes, extras }) {
  const counts = { perfecto: 0, bien: 0, cerca: 0, fallo: 0, extra: extras.length };
  let points = 0;
  const errors = [];
  for (const n of notes) {
    counts[n.grade]++;
    const g = GRADES.find((x) => x.id === n.grade);
    if (g) {
      points += g.points;
      errors.push(n.error);
    }
  }
  const total = notes.length + extras.length;
  const score = total ? Math.round(points / total) : 0;
  const meanError = errors.length ? errors.reduce((s, e) => s + e, 0) / errors.length : 0;
  let tendency = 'a tiempo';
  if (errors.length && meanError <= -0.015) tendency = 'adelantado';
  if (errors.length && meanError >= 0.015) tendency = 'atrasado';
  return { score, counts, meanError, tendency };
}
