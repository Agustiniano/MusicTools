// Teoría musical para la Rueda de Acordes.
// Una nota se representa como { l, a }: l = índice de letra (0=C … 6=B), a = alteración (-1 bemol, +1 sostenido…).

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const LATIN = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

export const note = (l, a = 0) => ({ l: ((l % 7) + 7) % 7, a });
export const pc = (n) => (((LETTER_PC[n.l] + n.a) % 12) + 12) % 12;

// Alteración necesaria para que la letra l suene como la clase de altura p.
function accidentalFor(l, p) {
  let a = (((p - LETTER_PC[l]) % 12) + 12) % 12;
  if (a > 6) a -= 12;
  return a;
}

// Ortografía más simple de una clase de altura (para casos con dobles alteraciones).
export function simplest(p, preferFlats) {
  for (let l = 0; l < 7; l++) if (LETTER_PC[l] === p) return note(l, 0);
  for (let l = 0; l < 7; l++) {
    const a = accidentalFor(l, p);
    if (preferFlats ? a === -1 : a === 1) return note(l, a);
  }
  return note(0, 0);
}

// Tonalidades mayores en orden de quintas (posición 0 = C, arriba en la rueda).
// La posición 6 admite F♯ o G♭.
const KEY_TONICS = [
  note(0), note(4), note(1), note(5), note(2), note(6),
  note(3, 1), note(1, -1), note(5, -1), note(2, -1), note(6, -1), note(3),
];
const GFLAT = note(4, -1);

export function keyTonic(pos, useGb = false) {
  const p = ((pos % 12) + 12) % 12;
  return p === 6 && useGb ? GFLAT : KEY_TONICS[p];
}

export function majorScale(tonic) {
  const t = pc(tonic);
  return MAJOR_STEPS.map((step, i) => {
    const l = (tonic.l + i) % 7;
    return note(l, accidentalFor(l, (t + step) % 12));
  });
}

// Grados de la escala mayor (índices 0-6) y sus datos didácticos.
export const DEGREES = [
  { roman: 'I', roman7: 'Imaj7', fn: 'tonica' },
  { roman: 'ii', roman7: 'ii7', fn: 'subdominante' },
  { roman: 'iii', roman7: 'iii7', fn: 'tonica' },
  { roman: 'IV', roman7: 'IVmaj7', fn: 'subdominante' },
  { roman: 'V', roman7: 'V7', fn: 'dominante' },
  { roman: 'vi', roman7: 'vi7', fn: 'tonica' },
  { roman: 'vii°', roman7: 'viiø7', fn: 'dominante' },
];
// Los mismos acordes vistos desde la relativa menor (eólica): vi pasa a ser i.
export const MINOR_ROMAN = {
  5: { roman: 'i', roman7: 'i7', fn: 'tonica' },
  6: { roman: 'ii°', roman7: 'iiø7', fn: 'subdominante' },
  0: { roman: 'III', roman7: 'IIImaj7', fn: 'tonica' },
  1: { roman: 'iv', roman7: 'iv7', fn: 'subdominante' },
  2: { roman: 'v', roman7: 'v7', fn: 'dominante' },
  3: { roman: 'VI', roman7: 'VImaj7', fn: 'subdominante' },
  4: { roman: 'VII', roman7: 'VII7', fn: 'dominante' },
};
export const MINOR_ORDER = [5, 6, 0, 1, 2, 3, 4];

export const FUNCTION_NAMES = {
  tonica: 'Tónica',
  subdominante: 'Subdominante',
  dominante: 'Dominante',
};

const QUALITY = {
  '4,3': { q: 'maj', suffix: '' },
  '3,4': { q: 'min', suffix: 'm' },
  '3,3': { q: 'dim', suffix: '°' },
  '4,4': { q: 'aug', suffix: '+' },
};
const SEVENTH = {
  'maj,11': 'maj7',
  'min,10': 'm7',
  'maj,10': '7',
  'dim,10': 'm7♭5',
  'dim,9': '°7',
};

const interval = (a, b) => (((pc(b) - pc(a)) % 12) + 12) % 12;

// Acorde diatónico sobre el grado d (0-6) de una escala mayor.
export function diatonicChord(scale, d, seventh = false) {
  const notes = [scale[d], scale[(d + 2) % 7], scale[(d + 4) % 7]];
  const { q, suffix } = QUALITY[`${interval(notes[0], notes[1])},${interval(notes[1], notes[2])}`];
  if (!seventh) return { root: notes[0], quality: q, suffix, notes };
  const n7 = scale[(d + 6) % 7];
  notes.push(n7);
  return { root: notes[0], quality: q, suffix: SEVENTH[`${q},${interval(notes[0], n7)}`], notes };
}

// Armadura: alteraciones de la escala, en el orden estándar.
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
export function keySignature(scale) {
  const sharps = scale.filter((n) => n.a > 0);
  const flats = scale.filter((n) => n.a < 0);
  if (sharps.length) {
    return { type: 'sharp', count: sharps.length, notes: SHARP_ORDER.slice(0, sharps.length).map((l) => note(l, 1)) };
  }
  if (flats.length) {
    return { type: 'flat', count: flats.length, notes: FLAT_ORDER.slice(0, flats.length).map((l) => note(l, -1)) };
  }
  return { type: 'none', count: 0, notes: [] };
}

// ---------- Nombres ----------
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
export function noteName(n, latin = false) {
  return (latin ? LATIN : LETTERS)[n.l] + (ACC[n.a] ?? '');
}
export function chordName(chord, latin = false) {
  return noteName(chord.root, latin) + chord.suffix;
}

// ---------- Análisis de cifrados ----------
const LATIN_RE = /^(Do|Re|Mi|Fa|Sol|La|Si)/;
const ACC_RE = /^(##|bb|x|#|b|♯|♭|𝄪|𝄫)/;
const ACC_VAL = { '#': 1, '♯': 1, b: -1, '♭': -1, '##': 2, x: 2, '𝄪': 2, bb: -2, '𝄫': -2 };

// Lee una nota al inicio del texto. Devuelve { note, rest } o null.
export function parseNote(text) {
  let l = -1;
  let rest = text;
  const lat = rest.match(LATIN_RE);
  if (lat) {
    l = LATIN.indexOf(lat[1]);
    rest = rest.slice(lat[1].length);
  } else if (/^[A-G]/.test(rest)) {
    l = LETTERS.indexOf(rest[0]);
    rest = rest.slice(1);
  } else {
    return null;
  }
  let a = 0;
  const acc = rest.match(ACC_RE);
  if (acc) {
    a = ACC_VAL[acc[1]];
    rest = rest.slice(acc[1].length);
  }
  return { note: note(l, a), rest };
}

// Sufijos de cifrado aceptados (evita confundir palabras con acordes).
const SUFFIX_RE = /^(m|min|-|M|maj|dim|°|o|ø|aug|\+)?(maj|M)?(\d{1,2})?((sus[24]?)|(add\d{1,2})|([#b♯♭+\-]\d{1,2})|(\([^)]*\))|(\d{1,2}))*$/;

// Interpreta un cifrado como "Am7", "F#m", "Sol7", "D/F#". Devuelve null si no es un acorde.
export function parseChord(token) {
  const first = parseNote(token);
  if (!first) return null;
  let suffix = first.rest;
  let bass = null;
  const slash = suffix.lastIndexOf('/');
  if (slash >= 0) {
    const b = parseNote(suffix.slice(slash + 1));
    if (b && b.rest === '') {
      bass = b.note;
      suffix = suffix.slice(0, slash);
    }
  }
  // Un sufijo razonable: sólo caracteres típicos de cifrado.
  if (!SUFFIX_RE.test(suffix)) return null;
  return { root: first.note, suffix, bass };
}

// Transporta una nota de una tónica a otra manteniendo la ortografía por letras.
export function transposeNote(n, fromTonic, toTonic, preferFlats) {
  const letterShift = toTonic.l - fromTonic.l;
  const semis = pc(toTonic) - pc(fromTonic);
  const l = (n.l + letterShift + 7) % 7;
  const target = (((pc(n) + semis) % 12) + 12) % 12;
  const a = accidentalFor(l, target);
  if (Math.abs(a) > 1) return simplest(target, preferFlats);
  return note(l, a);
}

export function transposeText(text, fromTonic, toTonic, latin = false) {
  const preferFlats = majorScaleIsFlat(toTonic);
  return text
    .split('\n')
    .map((line) =>
      line
        .split(/(\s+)/)
        .map((tok) => {
          if (!tok.trim()) return tok;
          const c = parseChord(tok);
          if (!c) return tok;
          const root = transposeNote(c.root, fromTonic, toTonic, preferFlats);
          const bass = c.bass ? '/' + noteName(transposeNote(c.bass, fromTonic, toTonic, preferFlats), latin) : '';
          return noteName(root, latin) + c.suffix + bass;
        })
        .join(''),
    )
    .join('\n');
}

function majorScaleIsFlat(tonic) {
  return tonic.a < 0 || (tonic.l === 3 && tonic.a === 0);
}

// Calidad simplificada de un sufijo de cifrado: 'maj', 'min', 'dim' u otra.
export function suffixQuality(suffix) {
  if (/^(°|dim|o)/.test(suffix) || /m7♭5|m7b5|ø/.test(suffix)) return 'dim';
  if (/^(m(?!aj)|min|-)/.test(suffix)) return 'min';
  return 'maj';
}

// Busca la tonalidad (mayor, o su relativa menor) que mejor explica una lista de cifrados.
export function detectKey(text, useGb = false) {
  const chords = text.split(/\s+/).map(parseChord).filter(Boolean);
  if (!chords.length) return null;
  let best = null;
  for (let pos = 0; pos < 12; pos++) {
    const scale = majorScale(keyTonic(pos, useGb));
    const set = scale.map((_, d) => diatonicChord(scale, d));
    let score = 0;
    for (const c of chords) {
      const q = suffixQuality(c.suffix);
      if (set.some((s) => pc(s.root) === pc(c.root) && s.quality === q)) score += 1;
    }
    const first = chords[0];
    const firstQ = suffixQuality(first.suffix);
    const startsMajor = pc(first.root) === pc(scale[0]) && firstQ === 'maj';
    const startsMinor = pc(first.root) === pc(scale[5]) && firstQ === 'min';
    const last = chords[chords.length - 1];
    const endsMajor = pc(last.root) === pc(scale[0]);
    const endsMinor = pc(last.root) === pc(scale[5]);
    const bonusMajor = (startsMajor ? 0.5 : 0) + (endsMajor ? 0.4 : 0);
    const bonusMinor = (startsMinor ? 0.5 : 0) + (endsMinor ? 0.4 : 0);
    const cand = [
      { pos, minor: false, score: score + bonusMajor },
      { pos, minor: true, score: score + bonusMinor - 0.05 },
    ];
    for (const c of cand) if (!best || c.score > best.score) best = c;
  }
  return best;
}

// ---------- Más allá de la tonalidad: dominantes secundarias y acordes prestados ----------
// Un elemento de la progresión es un número (grado diatónico 0-6 de la escala mayor de la rueda)
// o un texto "tipo:grado":
//   'sd:d' dominante secundaria (V/x) que resuelve al grado d
//   'lt:d' sensible secundaria (vii°/x) que resuelve al grado d
//   'pm:d' grado d de la menor paralela de la tónica mayor (préstamo en modo mayor)
//   'pM:d' grado d de la mayor paralela de la tónica menor (préstamo en modo menor)
// Todo se expresa respecto de la escala mayor de la rueda, así la progresión se transporta al girar.

const TRIAD_STEPS = { maj: [4, 7], min: [3, 7], dim: [3, 6], aug: [4, 8] };
const TRIAD_SUFFIX = { maj: '', min: 'm', dim: '°', aug: '+' };
const SEVENTH_STEP = { maj7: 11, 7: 10, m7: 10, 'm7♭5': 10, '°7': 9 };

// Arma un acorde por terceras desde una fundamental, respetando las letras.
// seventh: null o uno de 'maj7', '7', 'm7', 'm7♭5', '°7'.
export function buildChord(root, quality, seventh = null) {
  const p = pc(root);
  const steps = [...TRIAD_STEPS[quality]];
  if (seventh) steps.push(SEVENTH_STEP[seventh]);
  const notes = [root];
  steps.forEach((s, i) => {
    const l = (root.l + 2 * (i + 1)) % 7;
    notes.push(note(l, accidentalFor(l, (p + s) % 12)));
  });
  return { root, quality, suffix: seventh || TRIAD_SUFFIX[quality], notes };
}

const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10];
export function naturalMinorScale(tonic) {
  const t = pc(tonic);
  return MINOR_STEPS.map((step, i) => {
    const l = (tonic.l + i) % 7;
    return note(l, accidentalFor(l, (t + step) % 12));
  });
}

// Si la fundamental quedó con doble alteración, usa su enarmónico más simple.
function tidy(chord, seventh) {
  if (Math.abs(chord.root.a) < 2) return chord;
  const root = simplest(pc(chord.root), chord.root.a < 0);
  return buildChord(root, chord.quality, seventh ? chord.suffix : null);
}

// V/x: acorde mayor (o V7) una quinta justa arriba del grado d.
export function secondaryDominant(scale, d, seventh = false) {
  const t = scale[d];
  const l = (t.l + 4) % 7;
  return tidy(buildChord(note(l, accidentalFor(l, (pc(t) + 7) % 12)), 'maj', seventh ? '7' : null), seventh);
}

// vii°/x: acorde disminuido medio tono abajo del grado d. Con séptima es °7 si el destino
// es menor y ø7 (m7♭5) si es mayor.
export function secondaryLeadingTone(scale, d, seventh = false) {
  const t = scale[d];
  const l = (t.l + 6) % 7;
  const targetMinor = diatonicChord(scale, d).quality === 'min';
  const sev = seventh ? (targetMinor ? '°7' : 'm7♭5') : null;
  return tidy(buildChord(note(l, accidentalFor(l, (pc(t) + 11) % 12)), 'dim', sev), seventh);
}

// Escala paralela: menor natural de la tónica mayor, o mayor de la tónica menor (scale[5]).
export function parallelScale(scale, fromMinor) {
  return fromMinor ? majorScale(scale[5]) : naturalMinorScale(scale[0]);
}

export function borrowedChord(scale, d, fromMinor, seventh = false) {
  return tidy(diatonicChord(parallelScale(scale, fromMinor), d, seventh), seventh);
}

// Cifrado romano de un acorde respecto de una tónica, con ♭/♯ si su fundamental no está en
// la escala de referencia (mayor, o menor natural si minorRef).
const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROMAN_SEVENTH = { maj7: 'maj7', 7: '7', m7: '7', 'm7♭5': 'ø7', '°7': '°7' };
export function romanNumeral(chord, tonic, minorRef = false) {
  const ref = minorRef ? naturalMinorScale(tonic) : majorScale(tonic);
  const deg = (((chord.root.l - tonic.l) % 7) + 7) % 7;
  let diff = (((pc(chord.root) - pc(ref[deg])) % 12) + 12) % 12;
  if (diff > 6) diff -= 12;
  const acc = diff < 0 ? '♭'.repeat(-diff) : '♯'.repeat(diff);
  const base = chord.quality === 'min' || chord.quality === 'dim' ? ROMANS[deg].toLowerCase() : ROMANS[deg];
  const tail = ROMAN_SEVENTH[chord.suffix] ?? { dim: '°', aug: '+' }[chord.quality] ?? '';
  return acc + base + tail;
}

// ¿Todas las notas del acorde están en la escala? (por ejemplo, V/IV en tríada es el mismo I).
export function isDiatonic(chord, scale) {
  const set = new Set(scale.map(pc));
  return chord.notes.every((n) => set.has(pc(n)));
}

// Grados que se pueden tonicizar: todos menos la tónica y el acorde disminuido.
export function secondaryTargets(minor) {
  return minor ? [0, 1, 2, 3, 4] : [1, 2, 3, 4, 5];
}

// Préstamos del modo paralelo, del más usado al menos usado.
// En mayor: iv, ♭VII, ♭VI, ♭III, ii°, i, v. En menor: V, IV, I (picardía), ii, vii°, iii, vi.
const BORROWED_MAJOR = [3, 6, 5, 2, 1, 0, 4];
const BORROWED_MINOR = [4, 3, 0, 1, 6, 2, 5];
export function borrowedTokens(minor) {
  return minor ? BORROWED_MINOR.map((d) => `pM:${d}`) : BORROWED_MAJOR.map((d) => `pm:${d}`);
}

// Función de cada grado de la menor paralela: los préstamos más típicos (iv, ♭VI, ♭VII, ii°)
// forman la familia de la "subdominante menor".
const PARALLEL_MINOR_FN = ['tonica', 'subdominante', 'tonica', 'subdominante', 'dominante', 'subdominante', 'subdominante'];

export const EXT_KINDS = {
  sd: 'Dominante secundaria',
  lt: 'Sensible secundaria',
  pm: 'Prestado de la menor paralela',
  pM: 'Prestado de la mayor paralela',
};

const TOKEN_RE = /^(sd|lt|pm|pM):([0-6])$/;
export function isProgressionToken(t) {
  return (Number.isInteger(t) && t >= 0 && t < 7) || (typeof t === 'string' && TOKEN_RE.test(t));
}

// Resuelve un elemento de la progresión en la tonalidad de la escala mayor dada.
// Devuelve { chord, roman, fn, kind, target? }.
export function progressionItem(scale, token, { seventh = false, minor = false } = {}) {
  const tonic = minor ? scale[5] : scale[0];
  if (Number.isInteger(token) && token >= 0 && token < 7) {
    const info = minor ? MINOR_ROMAN[token] : DEGREES[token];
    return { chord: diatonicChord(scale, token, seventh), roman: seventh ? info.roman7 : info.roman, fn: info.fn, kind: 'diatonic' };
  }
  if (!isProgressionToken(token)) throw new TypeError(`Elemento de progresión no válido: ${String(token)}`);
  const [, kind, ds] = token.match(TOKEN_RE);
  const d = Number(ds);
  if (kind === 'sd' || kind === 'lt') {
    const chord = kind === 'sd' ? secondaryDominant(scale, d, seventh) : secondaryLeadingTone(scale, d, seventh);
    const target = diatonicChord(scale, d);
    const targetRoman = (minor ? MINOR_ROMAN[d] : DEGREES[d]).roman;
    const head = kind === 'sd' ? (seventh ? 'V7' : 'V') : seventh ? (chord.suffix === '°7' ? 'vii°7' : 'viiø7') : 'vii°';
    return { chord, roman: `${head}/${targetRoman}`, fn: 'dominante', kind, target };
  }
  const fromMinor = kind === 'pM';
  // El cifrado romano se calcula antes de simplificar la ortografía (B𝄫 sigue siendo ♭VI).
  const raw = diatonicChord(parallelScale(scale, fromMinor), d, seventh);
  const fn = fromMinor ? DEGREES[d].fn : PARALLEL_MINOR_FN[d];
  return { chord: tidy(raw, seventh), roman: romanNumeral(raw, tonic, minor), fn, kind };
}
