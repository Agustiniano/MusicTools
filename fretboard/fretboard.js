// Lógica pura del explorador del mástil (sin DOM): afinaciones, escalas, arpegios,
// formas CAGED y preguntas del quiz. Reutiliza la representación de notas de la Rueda de acordes.
import { note, pc, simplest, noteName, LETTERS } from '../chord-wheel/theory.js';

export { noteName };

// ---------- Afinaciones ----------
// Cada afinación es una lista de notas MIDI en orden físico: de la cuerda de más número (la 6.ª en la
// guitarra) a la 1.ª. Normalmente va de grave a agudo; el ukelele es reentrante (la 4.ª es aguda).
export const TUNINGS = [
  { id: 'standard', name: 'Estándar (E A D G B E)', strings: [40, 45, 50, 55, 59, 64] },
  { id: 'half-down', name: 'Medio tono abajo (E♭)', strings: [39, 44, 49, 54, 58, 63] },
  { id: 'full-down', name: 'Un tono abajo (D)', strings: [38, 43, 48, 53, 57, 62] },
  { id: 'drop-d', name: 'Drop D (D A D G B E)', strings: [38, 45, 50, 55, 59, 64] },
  { id: 'dadgad', name: 'DADGAD', strings: [38, 45, 50, 55, 57, 62] },
  { id: 'open-g', name: 'Sol abierta (D G D G B D)', strings: [38, 43, 50, 55, 59, 62] },
  { id: 'open-d', name: 'Re abierta (D A D F♯ A D)', strings: [38, 45, 50, 54, 57, 62] },
  { id: 'seven', name: 'Guitarra de 7 cuerdas (B E A D G B E)', strings: [35, 40, 45, 50, 55, 59, 64] },
  { id: 'bass4', name: 'Bajo de 4 cuerdas (E A D G)', strings: [28, 33, 38, 43] },
  { id: 'bass5', name: 'Bajo de 5 cuerdas (B E A D G)', strings: [23, 28, 33, 38, 43] },
  { id: 'ukulele', name: 'Ukelele (G C E A)', strings: [67, 60, 64, 69] },
];

export const findTuning = (id) => TUNINGS.find((t) => t.id === id) || TUNINGS[0];

export const midiAt = (strings, s, fret) => strings[s] + fret;

// Las formas CAGED usan los intervalos de la afinación estándar (4.ª, 4.ª, 4.ª, 3.ª mayor, 4.ª).
export function hasStandardIntervals(strings) {
  if (strings.length !== 6) return false;
  const std = [5, 5, 5, 4, 5];
  return std.every((d, i) => strings[i + 1] - strings[i] === d);
}

// Número de cuerda como lo dicen los guitarristas: 1 = la más aguda.
export const stringNumber = (strings, s) => strings.length - s;

// ---------- Nombres ----------
// Octava científica (C4 = Do central = MIDI 60), respetando la ortografía (B♯3 = MIDI 60).
export const octaveOf = (midi, n) => Math.floor((midi - n.a) / 12) - 1;

export function chromaticNote(p, preferFlats = false) {
  return simplest(((p % 12) + 12) % 12, preferFlats);
}

export const isNatural = (p) => chromaticNote(p).a === 0;

// Etiqueta de las 12 clases de altura para botones: "C♯/D♭".
export function pitchLabel(p, latin = false) {
  const s = chromaticNote(p, false);
  if (s.a === 0) return noteName(s, latin);
  return `${noteName(s, latin)}/${noteName(chromaticNote(p, true), latin)}`;
}

// ---------- Raíces ----------
// Raíces ofrecidas en los selectores, con ortografía explícita.
export const ROOTS = [
  note(0), note(0, 1), note(1, -1), note(1), note(1, 1), note(2, -1), note(2), note(3), note(3, 1),
  note(4, -1), note(4), note(4, 1), note(5, -1), note(5), note(5, 1), note(6, -1), note(6),
].map((n) => ({ ...n, id: LETTERS[n.l] + (n.a > 0 ? 's' : n.a < 0 ? 'b' : '') }));

export const findRoot = (id) => ROOTS.find((r) => r.id === id) || ROOTS[0];

// ---------- Fórmulas ----------
// Cada grado es [paso de letra, semitonos desde la raíz]; así se deletrea bien cada nota.
const MAJOR_SEMIS = [0, 2, 4, 5, 7, 9, 11];
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

export function degreeLabel([step, semis]) {
  return (ACC[semis - MAJOR_SEMIS[step]] ?? '') + (step + 1);
}

// Tipo de grado para colorear: raíz, tercera, quinta, séptima u otro.
export function degreeKind(step) {
  return ['root', 'other', 'third', 'other', 'fifth', 'other', 'seventh'][step];
}

export const SCALES = [
  { id: 'major', name: 'Mayor (jónica)', f: [[0, 0], [1, 2], [2, 4], [3, 5], [4, 7], [5, 9], [6, 11]],
    info: 'La escala de referencia: tono, tono, semitono, tono, tono, tono, semitono.' },
  { id: 'minor', name: 'Menor natural (eólica)', f: [[0, 0], [1, 2], [2, 3], [3, 5], [4, 7], [5, 8], [6, 10]],
    info: 'Como la mayor, pero con 3.ª, 6.ª y 7.ª menores. Es la relativa menor de la mayor que está una 3.ª menor arriba.' },
  { id: 'harmonic', name: 'Menor armónica', f: [[0, 0], [1, 2], [2, 3], [3, 5], [4, 7], [5, 8], [6, 11]],
    info: 'Menor natural con la 7.ª elevada: aparece la sensible y el salto de 2.ª aumentada entre ♭6 y 7.' },
  { id: 'melodic', name: 'Menor melódica', f: [[0, 0], [1, 2], [2, 3], [3, 5], [4, 7], [5, 9], [6, 11]],
    info: 'Menor con 6.ª y 7.ª mayores (la versión ascendente clásica, usada así en el jazz).' },
  { id: 'pent-major', name: 'Pentatónica mayor', f: [[0, 0], [1, 2], [2, 4], [4, 7], [5, 9]],
    info: 'Cinco notas sin semitonos: la mayor sin 4.ª ni 7.ª. Suena abierta y nunca choca.' },
  { id: 'pent-minor', name: 'Pentatónica menor', f: [[0, 0], [2, 3], [3, 5], [4, 7], [6, 10]],
    info: 'La base del rock y el blues: la menor natural sin 2.ª ni ♭6.' },
  { id: 'blues', name: 'Blues', f: [[0, 0], [2, 3], [3, 5], [4, 6], [4, 7], [6, 10]],
    info: 'Pentatónica menor más la "blue note" (♭5) entre la 4.ª y la 5.ª.' },
  { id: 'dorian', name: 'Dórica', f: [[0, 0], [1, 2], [2, 3], [3, 5], [4, 7], [5, 9], [6, 10]],
    info: 'Modo menor con 6.ª mayor: es la mayor empezando desde el 2.º grado.' },
  { id: 'phrygian', name: 'Frigia', f: [[0, 0], [1, 1], [2, 3], [3, 5], [4, 7], [5, 8], [6, 10]],
    info: 'Modo menor con ♭2, de sonido flamenco: la mayor desde el 3.er grado.' },
  { id: 'lydian', name: 'Lidia', f: [[0, 0], [1, 2], [2, 4], [3, 6], [4, 7], [5, 9], [6, 11]],
    info: 'Modo mayor con ♯4, luminoso: la mayor desde el 4.º grado.' },
  { id: 'mixolydian', name: 'Mixolidia', f: [[0, 0], [1, 2], [2, 4], [3, 5], [4, 7], [5, 9], [6, 10]],
    info: 'Modo mayor con ♭7, el sonido del acorde de dominante: la mayor desde el 5.º grado.' },
  { id: 'locrian', name: 'Locria', f: [[0, 0], [1, 1], [2, 3], [3, 5], [4, 6], [5, 8], [6, 10]],
    info: 'El modo más inestable, con ♭2 y ♭5: la mayor desde el 7.º grado.' },
];

export const CHORDS = [
  { id: 'maj', name: 'Mayor', suffix: '', f: [[0, 0], [2, 4], [4, 7]] },
  { id: 'min', name: 'Menor', suffix: 'm', f: [[0, 0], [2, 3], [4, 7]] },
  { id: 'dim', name: 'Disminuido', suffix: '°', f: [[0, 0], [2, 3], [4, 6]] },
  { id: 'aug', name: 'Aumentado', suffix: '+', f: [[0, 0], [2, 4], [4, 8]] },
  { id: 'sus2', name: 'Sus2', suffix: 'sus2', f: [[0, 0], [1, 2], [4, 7]] },
  { id: 'sus4', name: 'Sus4', suffix: 'sus4', f: [[0, 0], [3, 5], [4, 7]] },
  { id: '6', name: 'Sexta', suffix: '6', f: [[0, 0], [2, 4], [4, 7], [5, 9]] },
  { id: 'm6', name: 'Menor sexta', suffix: 'm6', f: [[0, 0], [2, 3], [4, 7], [5, 9]] },
  { id: 'maj7', name: 'Séptima mayor', suffix: 'maj7', f: [[0, 0], [2, 4], [4, 7], [6, 11]] },
  { id: '7', name: 'Séptima de dominante', suffix: '7', f: [[0, 0], [2, 4], [4, 7], [6, 10]] },
  { id: 'm7', name: 'Menor séptima', suffix: 'm7', f: [[0, 0], [2, 3], [4, 7], [6, 10]] },
  { id: 'mmaj7', name: 'Menor con séptima mayor', suffix: 'm(maj7)', f: [[0, 0], [2, 3], [4, 7], [6, 11]] },
  { id: 'm7b5', name: 'Semidisminuido', suffix: 'm7♭5', f: [[0, 0], [2, 3], [4, 6], [6, 10]] },
  { id: 'dim7', name: 'Disminuido séptima', suffix: '°7', f: [[0, 0], [2, 3], [4, 6], [6, 9]] },
];

export const findScale = (id) => SCALES.find((s) => s.id === id) || SCALES[0];
export const findChord = (id) => CHORDS.find((c) => c.id === id) || CHORDS[0];

// Deletrea una fórmula desde una raíz: [{ note, pc, step, semis, degree, kind }].
export function spell(root, formula) {
  const r = pc(root);
  return formula.map(([step, semis]) => {
    const l = (root.l + step) % 7;
    const target = (r + semis) % 12;
    let a = (((target - pc(note(l, 0))) % 12) + 12) % 12;
    if (a > 6) a -= 12;
    const n = note(l, a);
    return { note: n, pc: target, step, semis, degree: degreeLabel([step, semis]), kind: degreeKind(step) };
  });
}

// Mapa clase de altura -> nota deletreada, para pintar el mástil.
export const pcMap = (spelled) => new Map(spelled.map((d) => [d.pc, d]));

// Todas las posiciones del mástil: [{ string, fret, midi, pc }].
export function positions(strings, fretCount) {
  const out = [];
  strings.forEach((open, s) => {
    for (let f = 0; f <= fretCount; f++) out.push({ string: s, fret: f, midi: open + f, pc: (open + f) % 12 });
  });
  return out;
}

// Otras posiciones con exactamente la misma altura (unísonos en otras cuerdas).
export function unisons(strings, fretCount, midi) {
  const out = [];
  strings.forEach((open, s) => {
    const f = midi - open;
    if (f >= 0 && f <= fretCount) out.push({ string: s, fret: f });
  });
  return out;
}

// MIDI de una escala o arpegio ascendente de una octava, empezando en la raíz más grave posible.
export function ascending(spelled, lowestMidi) {
  const r = spelled[0].pc;
  let base = lowestMidi + ((r - (lowestMidi % 12) + 12) % 12);
  const notes = spelled.map((d) => base + d.semis);
  notes.push(base + 12);
  return notes;
}

// ---------- CAGED ----------
// Formas abiertas en afinación estándar (de la 6.ª a la 1.ª cuerda; null = cuerda que no suena).
// rs = cuerda donde está la raíz que da nombre a la forma.
const CAGED = {
  maj: {
    C: { grip: [null, 3, 2, 0, 1, 0], rs: 1 },
    A: { grip: [null, 0, 2, 2, 2, 0], rs: 1 },
    G: { grip: [3, 2, 0, 0, 0, 3], rs: 0 },
    E: { grip: [0, 2, 2, 1, 0, 0], rs: 0 },
    D: { grip: [null, null, 0, 2, 3, 2], rs: 2 },
  },
  min: {
    C: { grip: [null, 3, 1, 0, 1, null], rs: 1 },
    A: { grip: [null, 0, 2, 2, 1, 0], rs: 1 },
    G: { grip: [3, 1, 0, 0, 3, 3], rs: 0 },
    E: { grip: [0, 2, 2, 0, 0, 0], rs: 0 },
    D: { grip: [null, null, 0, 2, 3, 1], rs: 2 },
  },
};
export const CAGED_ORDER = ['C', 'A', 'G', 'E', 'D'];

// Formas CAGED de un acorde mayor o menor, ordenadas a lo largo del mástil.
// Cada forma: { shape, shift, frets: [...], min, max }. Una forma puede aparecer dos veces (+12).
export function cagedShapes(strings, root, quality = 'maj', fretCount = 15) {
  if (!hasStandardIntervals(strings)) return [];
  const r = pc(root);
  const out = [];
  for (const shape of CAGED_ORDER) {
    const { grip, rs } = CAGED[quality][shape];
    const shapeRoot = (strings[rs] + grip[rs]) % 12;
    const t = (r - shapeRoot + 12) % 12;
    for (const shift of [t, t + 12]) {
      const frets = grip.map((f) => (f === null ? null : f + shift));
      const used = frets.filter((f) => f !== null);
      const min = Math.min(...used);
      const max = Math.max(...used);
      if (max <= fretCount) out.push({ shape, shift, frets, min, max, rootString: rs });
    }
  }
  return out.sort((a, b) => a.min - b.min || a.max - b.max);
}

// Zona aproximada de una forma para ver la escala alrededor (un traste a cada lado).
export const shapeWindow = (shape) => ({ from: Math.max(0, shape.min - 1), to: shape.max + 1 });

// ---------- Quiz ----------
// rng: función que devuelve [0, 1). Elige una posición al azar con las restricciones dadas.
export function pickPosition(rng, { strings, stringSet, maxFret, naturalsOnly = false, avoid = null }) {
  const pool = [];
  for (const s of stringSet) {
    for (let f = 0; f <= maxFret; f++) {
      const p = (strings[s] + f) % 12;
      if (naturalsOnly && !isNatural(p)) continue;
      if (avoid && avoid.string === s && avoid.fret === f) continue;
      pool.push({ string: s, fret: f, midi: strings[s] + f, pc: p });
    }
  }
  if (!pool.length) return null;
  return pool[Math.floor(rng() * pool.length)];
}

// Trastes donde aparece una clase de altura en una cuerda, dentro del rango.
export function fretsOf(strings, s, p, maxFret) {
  const out = [];
  for (let f = 0; f <= maxFret; f++) if ((strings[s] + f) % 12 === p) out.push(f);
  return out;
}

// Resumen de una ronda de quiz.
export function quizStats(results) {
  const total = results.length;
  const right = results.filter((r) => r.ok).length;
  let streak = 0;
  for (let i = results.length - 1; i >= 0 && results[i].ok; i--) streak++;
  const okTimes = results.filter((r) => r.ok && r.ms != null).map((r) => r.ms);
  const avgMs = okTimes.length ? okTimes.reduce((a, b) => a + b, 0) / okTimes.length : null;
  return { total, right, pct: total ? Math.round((right / total) * 100) : 0, streak, avgMs };
}

// ---------- Geometría ----------
// Posición x (0..1) de cada traste: mezcla de espaciado real y uniforme, para que se lea bien.
export function fretX(fret, fretCount) {
  const real = (f) => 1 - Math.pow(2, -f / 12);
  const mix = (f) => 0.55 * (real(f) / real(fretCount)) + 0.45 * (f / fretCount);
  return mix(fret);
}

export const INLAYS = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
export const isDoubleInlay = (f) => f % 12 === 0;
