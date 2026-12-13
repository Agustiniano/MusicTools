// Lógica pura de la calculadora de intervalos (sin DOM).
// Una nota con octava es { l, a, o }: l = letra (0=C … 6=B), a = alteración, o = octava científica (C4 = Do central).
// Un intervalo es { number, quality, semis }: number = 1 (unísono), 2 (segunda)…; quality = 'dd' | 'd' | 'm' | 'M' | 'P' | 'A' | 'AA'.
import { LETTERS, noteName, parseNote } from '../chord-wheel/theory.js';

export { noteName };

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
// Semitonos de los intervalos mayores o justos desde la raíz (unísono … séptima).
const REF = [0, 2, 4, 5, 7, 9, 11];

// ---------- Notas ----------
export const pitch = (l, a = 0, o = 4) => ({ l: ((l % 7) + 7) % 7, a, o });
export const midiOf = (n) => 12 * (n.o + 1) + LETTER_PC[n.l] + n.a;
// Posición en la escala de letras, contando octavas (C4 = 28, D4 = 29…).
const diatonic = (n) => n.o * 7 + n.l;
export const samePitch = (x, y) => x.l === y.l && x.a === y.a && x.o === y.o;

// Nombre con octava: "E♭4". La octava es la de la letra, así que B♯3 suena igual que C4.
export const pitchName = (n, latin = false) => noteName(n, latin) + n.o;

// Lee "C4", "Eb5", "Do#3" o "Sol" (octava 4 por omisión). Devuelve null si no es una nota.
export function parsePitch(text, defaultOctave = 4) {
  const t = String(text || '').trim();
  const p = parseNote(t);
  if (!p) return null;
  if (p.rest === '') return pitch(p.note.l, p.note.a, defaultOctave);
  if (!/^-?\d$/.test(p.rest)) return null;
  return pitch(p.note.l, p.note.a, Number(p.rest));
}

// ---------- Calidades ----------
export const QUALITIES = ['dd', 'd', 'm', 'M', 'P', 'A', 'AA'];
const Q_NAME = {
  dd: 'doble disminuida', d: 'disminuida', m: 'menor', M: 'mayor', P: 'justa', A: 'aumentada', AA: 'doble aumentada',
};
const Q_NAME_M = { dd: 'doble disminuido', d: 'disminuido', P: 'justo', A: 'aumentado', AA: 'doble aumentado' };
const Q_ES = { dd: 'dd', d: 'd', m: 'm', M: 'M', P: 'J', A: 'A', AA: 'AA' };
const Q_EN = { dd: 'dd', d: 'd', m: 'm', M: 'M', P: 'P', A: 'A', AA: 'AA' };

// Reduce un número de intervalo a su forma simple: { simple: 1…8, octaves }. La 8.ª y la 15.ª reducen a 8.
export function reduce(number) {
  let octaves = Math.floor((number - 1) / 7);
  let simple = number - 7 * octaves;
  if (simple === 1 && octaves > 0) { simple = 8; octaves -= 1; }
  return { simple, octaves };
}

// Unísono, cuarta, quinta y octava son "justas"; las demás, mayores o menores.
export const isPerfectClass = (number) => [1, 4, 5].includes(((number - 1) % 7) + 1);

export function qualitiesFor(number) {
  return isPerfectClass(number) ? ['dd', 'd', 'P', 'A', 'AA'] : ['dd', 'd', 'm', 'M', 'A', 'AA'];
}

// Diferencia en semitonos de cada calidad respecto del intervalo mayor o justo.
function offsetOf(number, quality) {
  if (isPerfectClass(number)) return { dd: -2, d: -1, P: 0, A: 1, AA: 2 }[quality];
  return { dd: -3, d: -2, m: -1, M: 0, A: 1, AA: 2 }[quality];
}

// Semitonos de la referencia (mayor o justa) para cualquier número, simple o compuesto.
const refSemis = (number) => {
  const steps = number - 1;
  return REF[steps % 7] + 12 * Math.floor(steps / 7);
};

// Semitonos de un intervalo; null si la calidad no existe para ese número (p. ej. "tercera justa").
export function semisOf(number, quality) {
  const off = offsetOf(number, quality);
  return off === undefined ? null : refSemis(number) + off;
}

// Calidad de un intervalo dado su número y sus semitonos; null si haría falta más que "doble".
export function qualityOf(number, semis) {
  const diff = semis - refSemis(number);
  return qualitiesFor(number).find((q) => offsetOf(number, q) === diff) || null;
}

export const makeInterval = (number, quality) => {
  const semis = semisOf(number, quality);
  return semis === null ? null : { number, quality, semis };
};

// ---------- Nombres ----------
const ORDINAL = [
  null, 'unísono', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava',
  'novena', 'décima', 'undécima', 'duodécima', 'decimotercera', 'decimocuarta', 'decimoquinta',
];

export const ordinal = (number) => ORDINAL[number] || `${number}.ª`;

// "tercera mayor", "unísono justo", "decimoquinta justa (doble octava)".
export function intervalName(iv) {
  if (!iv.quality) return `${ordinal(iv.number)} (${iv.semis} semitonos)`;
  const q = iv.number === 1 ? Q_NAME_M[iv.quality] : Q_NAME[iv.quality];
  const name = `${ordinal(iv.number)} ${q}`;
  if (iv.number === 15 && iv.quality === 'P') return `${name} (doble octava)`;
  if (iv.number === 22 && iv.quality === 'P') return `${name} (triple octava)`;
  return name;
}

export const qualityName = (iv) => (iv.number === 1 ? Q_NAME_M : Q_NAME)[iv.quality] || '';

// Abreviaturas: "3M" en español y "M3" en la notación internacional.
export const abbr = (iv) => `${iv.number}${Q_ES[iv.quality] ?? '?'}`;
export const abbrIntl = (iv) => `${Q_EN[iv.quality] ?? '?'}${iv.number}`;

// ---------- Intervalo entre dos notas ----------
// Devuelve { number, quality, semis, descending, lower, upper, letters }.
// La dirección la deciden las letras; si son la misma letra en la misma octava, deciden los semitonos.
export function between(a, b) {
  let steps = diatonic(b) - diatonic(a);
  let semis = midiOf(b) - midiOf(a);
  const descending = steps < 0 || (steps === 0 && semis < 0);
  const [lower, upper] = descending ? [b, a] : [a, b];
  if (descending) { steps = -steps; semis = -semis; }
  const number = steps + 1;
  const letters = [];
  for (let i = 0; i <= Math.min(steps, 7); i++) letters.push(LETTERS[(lower.l + i) % 7]);
  return { number, quality: qualityOf(number, semis), semis, descending, lower, upper, letters };
}

// Nota a un intervalo de distancia (hacia arriba o hacia abajo). null si necesita triple alteración.
export function transpose(n, iv, descending = false) {
  const steps = (iv.number - 1) * (descending ? -1 : 1);
  const d = diatonic(n) + steps;
  const l = ((d % 7) + 7) % 7;
  const o = Math.floor(d / 7);
  const target = midiOf(n) + (descending ? -iv.semis : iv.semis);
  const a = target - (12 * (o + 1) + LETTER_PC[l]);
  if (Math.abs(a) > 2) return null;
  return { l, a, o };
}

// ---------- Inversión, compuestos y enarmonías ----------
const SWAP = { dd: 'AA', d: 'A', m: 'M', M: 'm', P: 'P', A: 'd', AA: 'dd' };

// Inversión de la parte simple: 9 − número, la calidad se refleja y los semitonos suman 12.
export function invert(iv) {
  const { simple, octaves } = reduce(iv.number);
  const number = 9 - simple;
  const semis = 12 - (iv.semis - 12 * octaves);
  return { number, quality: iv.quality ? SWAP[iv.quality] : qualityOf(number, semis), semis };
}

// Forma simple de un intervalo compuesto (la 10.ª mayor es una 3.ª mayor más una octava).
export function simpleOf(iv) {
  const { simple, octaves } = reduce(iv.number);
  return { number: simple, quality: iv.quality, semis: iv.semis - 12 * octaves, octaves };
}

// El mismo intervalo con una y dos octavas más.
export function compounds(iv, count = 2) {
  const s = simpleOf(iv);
  const out = [];
  for (let k = 1; k <= count + s.octaves; k++) {
    const c = { number: s.number + 7 * k, quality: s.quality, semis: s.semis + 12 * k };
    if (c.number !== iv.number) out.push(c);
  }
  return out.slice(0, count);
}

// Otras formas de escribir la nota de llegada (misma altura, otra letra) y el intervalo que forma cada una.
export function enharmonics(from, to) {
  const target = midiOf(to);
  const out = [];
  for (let off = -2; off <= 2; off++) {
    const d = diatonic(to) + off;
    const l = ((d % 7) + 7) % 7;
    const o = Math.floor(d / 7);
    const a = target - (12 * (o + 1) + LETTER_PC[l]);
    if (Math.abs(a) > 2) continue;
    const n = { l, a, o };
    out.push({ note: n, interval: between(from, n), current: samePitch(n, to) });
  }
  return out;
}

// Intervalos con los mismos semitonos pero otro número (la 4.ª aumentada y la 5.ª disminuida).
export function sameSound(iv) {
  const out = [];
  for (let n = Math.max(1, iv.number - 2); n <= iv.number + 2; n++) {
    if (n === iv.number) continue;
    const q = qualityOf(n, iv.semis);
    if (q) out.push({ number: n, quality: q, semis: iv.semis });
  }
  return out;
}

// ---------- Ortografía al tocar una tecla ----------
// Elige cómo escribir una tecla (MIDI) para que forme el intervalo más sencillo con la otra nota.
export function bestSpelling(midi, other = null, preferFlats = false) {
  const cands = [];
  for (let l = 0; l < 7; l++) {
    for (const a of [0, 1, -1]) {
      const base = LETTER_PC[l] + a;
      if ((((midi - base) % 12) + 12) % 12 !== 0) continue;
      cands.push({ l, a, o: (midi - base) / 12 - 1 });
    }
  }
  const score = (n) => {
    let s = Math.abs(n.a) * 2;
    if (other) {
      const q = between(other, n).quality;
      if (!q) s += 20;
      else if (q === 'A' || q === 'd') s += 5;
      else if (q !== 'P' && q !== 'M' && q !== 'm') s += 10;
    }
    if (n.a === (preferFlats ? -1 : 1)) s -= 0.5;
    return s;
  };
  return cands.sort((x, y) => score(x) - score(y))[0];
}

// ---------- Datos para aprender ----------
// Intervalos simples más usados, por semitonos (el tritono tiene dos nombres).
export const CHROMATIC = [
  [[1, 'P']], [[2, 'm']], [[2, 'M']], [[3, 'm']], [[3, 'M']], [[4, 'P']],
  [[4, 'A'], [5, 'd']], [[5, 'P']], [[6, 'm']], [[6, 'M']], [[7, 'm']], [[7, 'M']], [[8, 'P']],
].map((list, semis) => ({ semis, intervals: list.map(([n, q]) => ({ number: n, quality: q, semis })) }));

// Proporciones de la afinación justa (aproximación con números pequeños) para cada semitono simple.
const RATIOS = ['1:1', '16:15', '9:8', '6:5', '5:4', '4:3', '45:32', '3:2', '8:5', '5:3', '16:9', '15:8', '2:1'];

export function ratioOf(semis) {
  if (semis < 0) return null;
  const [p, q] = RATIOS[semis % 12].split(':').map(Number);
  let num = p * 2 ** Math.floor(semis / 12);
  let den = q;
  while (num % 2 === 0 && den % 2 === 0) { num /= 2; den /= 2; }
  return { text: `${num}:${den}`, cents: Math.round(1200 * Math.log2(num / den)) };
}

// Consonancia según la teoría tradicional.
export function consonance(iv) {
  const s = simpleOf(iv);
  if ([1, 5, 8].includes(s.number) && s.quality === 'P') return { kind: 'perfect', text: 'Consonancia perfecta' };
  if ((s.number === 3 || s.number === 6) && (s.quality === 'M' || s.quality === 'm')) {
    return { kind: 'imperfect', text: 'Consonancia imperfecta' };
  }
  if (s.number === 4 && s.quality === 'P') {
    return { kind: 'fourth', text: 'Consonancia perfecta (disonante sobre el bajo, en la armonía clásica)' };
  }
  // Intervalos que suenan como una consonancia pero se escriben de otra forma (la 2.ª aumentada suena como 3.ª menor).
  const soundsLike = [0, 3, 4, 5, 7, 8, 9, 12].includes(s.semis);
  return { kind: 'dis', text: soundsLike ? 'Disonancia por escritura (suena como una consonancia)' : 'Disonancia' };
}

// Cómo se cuenta el intervalo, paso a paso, para la explicación.
export function explain(res, latin = false) {
  const { number, semis, quality, lower, upper, letters } = res;
  const names = (latin ? letters.map((L) => ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'][LETTERS.indexOf(L)]) : letters);
  const lo = noteName(lower, latin);
  const up = noteName(upper, latin);
  const parts = [];
  if (number <= 8) {
    parts.push(`De ${lo} a ${up} hay ${number} ${number === 1 ? 'letra' : 'letras'} (${names.join(' ')}): es ${number === 1 ? 'un' : 'una'} ${ordinal(number)}.`);
  } else {
    const r = reduce(number);
    parts.push(`De ${lo} a ${up} hay ${number} letras contando las octavas: es una ${ordinal(number)}, es decir, una ${ordinal(r.simple)} más ${r.octaves === 1 ? 'una octava' : `${r.octaves} octavas`}.`);
  }
  const ref = refSemis(number);
  const refQ = isPerfectClass(number) ? 'justa' : 'mayor';
  const refName = number === 1 ? 'Un unísono justo tiene' : `Una ${ordinal(number)} ${refQ} tiene`;
  if (!quality) {
    parts.push(`${refName} ${ref} semitonos y aquí hay ${semis}: haría falta una calidad más que doble, algo que no se usa.`);
  } else if (semis === ref) {
    parts.push(`${refName} ${ref} ${ref === 1 ? 'semitono' : 'semitonos'}, y aquí hay justo ${semis}: es ${qualityName(res)}.`);
  } else {
    const diff = semis - ref;
    const how = diff > 0 ? `${diff} más` : `${-diff} menos`;
    parts.push(`${refName} ${ref} ${ref === 1 ? 'semitono' : 'semitonos'}; aquí hay ${semis} (${how}), así que es ${qualityName(res)}.`);
  }
  return parts;
}
