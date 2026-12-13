// Lógica pura del buscador de escalas (sin DOM): leer notas y cifrados, buscar las escalas que
// contienen un conjunto de notas, ordenarlas y describirlas. Reutiliza la teoría de la Rueda de
// acordes y las escalas del Explorador del mástil.
import { note, pc, parseNote, noteName } from '../chord-wheel/theory.js';
import { SCALES, ROOTS, spell } from '../fretboard/fretboard.js';

export { SCALES, ROOTS, noteName, pc };

const mod12 = (n) => ((n % 12) + 12) % 12;

// ---------- Cifrados ----------
// Semitonos (desde la raíz) de un sufijo de cifrado: "m7", "maj7", "7♭9", "sus4", "m7♭5", "6/9"…
// Devuelve null si el sufijo no se reconoce.
export function chordSemis(suffix) {
  let s = suffix.replace(/\s/g, '').replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[()]/g, '');
  let third = 4;
  let fifth = 7;
  let seventh = null;
  const extra = new Set();
  const take = (re) => {
    const m = s.match(re);
    if (m) s = s.slice(m[0].length);
    return m;
  };

  // Calidad
  if (take(/^(m7b5|ø7?)/)) { third = 3; fifth = 6; seventh = 10; }
  else if (take(/^(dim7|°7|o7)/)) { third = 3; fifth = 6; seventh = 9; }
  else if (take(/^(dim|°|o)/)) { third = 3; fifth = 6; }
  else if (take(/^(aug|\+)/)) { fifth = 8; }
  else if (take(/^(min|m(?!aj)|-)/)) { third = 3; }

  // Séptima mayor y extensiones: maj7, maj9, M7, Δ, 7, 9, 11, 13, 6, 69, 5, 2, 4
  const big = take(/^(maj|M|Δ)/);
  const n = take(/^(69|13|11|9|7|6|5|2|4)/)?.[1] ?? null;
  if (big && (n || big[1] === 'Δ')) seventh = 11; // "Cmaj" o "CM" sin número es la tríada mayor
  if (n === '69') { extra.add(9); extra.add(14); }
  else if (n === '6') extra.add(9);
  else if (n === '5') third = null;
  else if (n === '2') extra.add(2);
  else if (n === '4') { third = null; extra.add(5); }
  else if (n) {
    if (seventh === null) seventh = 10;
    if (Number(n) >= 9) extra.add(14);
    if (Number(n) >= 11) extra.add(17);
    if (Number(n) >= 13) extra.add(21);
  }

  // Modificadores, en cualquier orden
  while (s.length) {
    let m;
    if ((m = take(/^sus(2|4)?/))) { third = null; extra.add(m[1] === '2' ? 2 : 5); continue; }
    if ((m = take(/^add(2|4|6|9|11|13)/))) { extra.add({ 2: 2, 4: 5, 6: 9, 9: 14, 11: 17, 13: 21 }[m[1]]); continue; }
    if ((m = take(/^\/?(b|#|\+|-)(5|9|11|13)/))) {
      const base = { 5: 7, 9: 14, 11: 17, 13: 21 }[m[2]];
      const d = m[1] === 'b' || m[1] === '-' ? -1 : 1;
      if (m[2] === '5') fifth = base + d;
      else {
        extra.add(base + d);
        if (seventh === null) seventh = 10; // C7♭9: los alterados implican séptima
      }
      continue;
    }
    if ((m = take(/^\/?(9|11|13)/))) { extra.add({ 9: 14, 11: 17, 13: 21 }[m[1]]); continue; }
    if (take(/^alt/)) { seventh = 10; extra.add(13); extra.add(15); continue; }
    return null;
  }

  const out = [0];
  if (third !== null) out.push(third);
  if (fifth !== null) out.push(fifth);
  if (seventh !== null) out.push(seventh);
  for (const e of [...extra].sort((a, b) => a - b)) out.push(e);
  return [...new Set(out)];
}

// Lee un acorde como "Am7", "F#maj7", "Sol7", "D/F#". Devuelve { root, bass, semis, pcs, label } o null.
export function parseChordToken(token) {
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
  const semis = chordSemis(suffix);
  if (!semis) return null;
  const r = pc(first.note);
  const pcs = [...new Set(semis.map((x) => mod12(r + x)))];
  if (bass && !pcs.includes(pc(bass))) pcs.push(pc(bass));
  const minorish = semis.includes(3) && !semis.includes(4);
  return { root: first.note, bass, suffix, semis, pcs, quality: minorish ? 'min' : 'maj', label: token };
}

// Interpreta texto libre: notas ("C E G", "Do Mi Sol") o acordes ("Am F C G").
// En modo 'notes', una letra sola es una nota; en modo 'chords', una letra sola es un acorde mayor.
// En modo 'auto' (el predeterminado), las letras solas son acordes si el texto tiene algún otro cifrado
// ("C G Am F"), y notas si no ("C E G").
// Devuelve { notes: [{ note, pc }], chords: [...], pcs: [...] (en orden de aparición), invalid: [...] }.
export function parseInput(text, mode = 'auto') {
  const tokens = text.split(/[\s,;|]+/).filter(Boolean);
  if (mode === 'auto') {
    const bare = (t) => { const n = parseNote(t); return n && n.rest === ''; };
    mode = tokens.some((t) => !bare(t) && parseChordToken(t)) ? 'chords' : 'notes';
  }
  const notes = [];
  const chords = [];
  const invalid = [];
  const order = [];
  const add = (p) => { if (!order.includes(p)) order.push(p); };
  for (const tok of tokens) {
    const n = parseNote(tok);
    if (mode === 'notes' && n && n.rest === '') {
      notes.push({ note: n.note, pc: pc(n.note) });
      add(pc(n.note));
      continue;
    }
    const c = parseChordToken(tok);
    if (c) {
      chords.push(c);
      c.pcs.forEach(add);
      continue;
    }
    invalid.push(tok);
  }
  return { notes, chords, pcs: order, invalid, mode };
}

// ---------- Búsqueda ----------
// Qué tan habitual es cada escala: desempata a favor de las que más se usan.
const COMMON = {
  major: 1, minor: 0.95, 'pent-major': 0.85, 'pent-minor': 0.85, harmonic: 0.7, dorian: 0.7,
  mixolydian: 0.7, blues: 0.65, melodic: 0.6, lydian: 0.55, phrygian: 0.55, locrian: 0.35,
};

export const scalePcs = (rootPc, scale) => scale.f.map(([, s]) => mod12(rootPc + s));

// Ortografía de la raíz: la que da menos alteraciones (y ninguna doble), respetando la del usuario.
export function bestRoot(rootPc, scale, spellings = new Map()) {
  let best = null;
  for (const r of ROOTS) {
    if (pc(r) !== rootPc) continue;
    const sp = spell(r, scale.f);
    const acc = sp.reduce((t, d) => t + Math.abs(d.note.a), 0);
    const dbl = sp.some((d) => Math.abs(d.note.a) > 1) ? 100 : 0;
    const mismatch = sp.filter((d) => {
      const u = spellings.get(d.pc);
      return u && (u.l !== d.note.l || u.a !== d.note.a);
    }).length;
    const cost = dbl + acc + mismatch * 0.75;
    if (!best || cost < best.cost) best = { root: r, spelled: sp, cost };
  }
  return best;
}

// Busca escalas que contengan las notas dadas.
// opts: tonic (clase de altura obligatoria o null), chords (para pistas de tónica), first (primera nota),
// spellings (Map pc -> nota escrita por el usuario), maxMissing (notas que pueden faltar), scales.
// Devuelve una lista ordenada: primero las que contienen todas las notas, luego las que casi.
export function findScales(pcs, opts = {}) {
  const { tonic = null, chords = [], first = null, spellings = new Map(), maxMissing = 1, scales = SCALES } = opts;
  const want = [...new Set(pcs.map(mod12))];
  if (!want.length) return [];
  const firstChord = chords[0];
  const lastChord = chords[chords.length - 1];
  const out = [];
  for (let r = 0; r < 12; r++) {
    if (tonic !== null && r !== tonic) continue;
    for (const scale of scales) {
      const set = scalePcs(r, scale);
      const missing = want.filter((p) => !set.includes(p));
      if (missing.length > maxMissing || missing.length === want.length) continue;
      const matched = want.length - missing.length;
      const { root, spelled } = bestRoot(r, scale, spellings);
      // Tríada sobre la raíz de la escala, para comparar con el primer acorde.
      const third = spelled.find((d) => d.step === 2);
      const rootQuality = third ? (third.semis === 3 ? 'min' : 'maj') : null;
      const reasons = [];
      let score = matched / set.length + 1.5 * (COMMON[scale.id] ?? 0.5);
      if (want.includes(r)) score += 0.8;
      else reasons.push('noRoot');
      // Si tus notas forman la tríada de la tónica (1-3-5), la escala "suena" a esa tónica.
      const triad = spelled.filter((d) => d.step === 0 || d.step === 2 || d.step === 4);
      score += (0.5 * triad.filter((d) => want.includes(d.pc)).length) / triad.length;
      if (first !== null && first === r) { score += 0.4; reasons.push('first'); }
      if (firstChord && pc(firstChord.root) === r) {
        score += rootQuality === firstChord.quality ? 0.8 : 0.2;
        reasons.push('firstChord');
      }
      if (lastChord && chords.length > 1 && pc(lastChord.root) === r) { score += 0.6; reasons.push('lastChord'); }
      out.push({
        id: `${root.id}-${scale.id}`,
        root,
        rootPc: r,
        scale,
        spelled,
        missing,
        extra: set.filter((p) => !want.includes(p)),
        family: [...set].sort((a, b) => a - b).join(','),
        score: Math.round(score * 1000) / 1000,
        reasons,
      });
    }
  }
  return out.sort((a, b) => a.missing.length - b.missing.length || b.score - a.score);
}

// Otras escalas con exactamente las mismas notas (modos relativos, mayor y relativa menor…).
export function sameNotes(result, all) {
  return all.filter((r) => r !== result && r.family === result.family && r.scale.f.length === result.scale.f.length);
}

// ---------- Descripción de una escala ----------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const TRIAD = { '4,7': ['maj', ''], '3,7': ['min', 'm'], '3,6': ['dim', '°'], '4,8': ['aug', '+'] };

// Tríadas diatónicas de una escala de siete notas, con su cifrado romano (♭III, vii°…).
export function triads(spelled) {
  if (spelled.length !== 7) return [];
  return spelled.map((d, i) => {
    const t = spelled[(i + 2) % 7];
    const f = spelled[(i + 4) % 7];
    const k = `${mod12(t.pc - d.pc)},${mod12(f.pc - d.pc)}`;
    const [quality, suffix] = TRIAD[k] || ['other', '?'];
    const acc = d.degree.replace(/\d+/, '');
    let roman = ROMAN[i];
    if (quality === 'min' || quality === 'dim') roman = roman.toLowerCase();
    roman = acc + roman + (quality === 'dim' ? '°' : quality === 'aug' ? '+' : '');
    return { root: d.note, rootPc: d.pc, quality, suffix, roman, notes: [d.note, t.note, f.note] };
  });
}

// Grado de un acorde del usuario dentro de la escala (si su tríada coincide), o null.
export function chordDegree(chord, tri) {
  const r = pc(chord.root);
  const q = triadQuality(chord);
  return tri.find((t) => t.rootPc === r && t.quality === q) || null;
}

function triadQuality(chord) {
  const s = chord.semis;
  if (s.includes(3) && s.includes(6) && !s.includes(7)) return 'dim';
  if (s.includes(4) && s.includes(8) && !s.includes(7)) return 'aug';
  if (s.includes(3) && !s.includes(4)) return 'min';
  return 'maj';
}

// ---------- Enlaces a otras herramientas ----------
const MODE_PARENT = { major: 0, dorian: 2, phrygian: 4, lydian: 5, mixolydian: 7, minor: 9, locrian: 11 };

const rootId = (n) => ROOTS.find((r) => r.l === n.l && r.a === n.a)?.id ?? null;

// Tonalidad de la Rueda de acordes que corresponde a una escala: { root, minor, note } o null.
// Los modos van a su tonalidad mayor "madre"; las menores y la pentatónica menor, a la menor.
export function wheelKey(result) {
  const { scale, spelled } = result;
  if (scale.id === 'minor' || scale.id === 'harmonic' || scale.id === 'melodic' || scale.id === 'pent-minor' || scale.id === 'blues') {
    return { root: spelled[0].note, minor: true, parent: false };
  }
  if (scale.id === 'major' || scale.id === 'pent-major') return { root: spelled[0].note, minor: false, parent: false };
  if (scale.id in MODE_PARENT) {
    // Tónica mayor madre: retroceder el grado del modo, deletreando por letras.
    const back = { dorian: 1, phrygian: 2, lydian: 3, mixolydian: 4, locrian: 6 }[scale.id];
    const r = spelled[0].note;
    const l = (r.l - back + 7) % 7;
    const target = mod12(pc(r) - MODE_PARENT[scale.id]);
    let a = mod12(target - pc(note(l, 0)));
    if (a > 6) a -= 12;
    return { root: note(l, a), minor: false, parent: true };
  }
  return null;
}

export function wheelHref(result) {
  const k = wheelKey(result);
  if (!k) return null;
  const id = rootId(k.root);
  if (!id) return null;
  return `../chord-wheel/?root=${id}${k.minor ? '&minor=1' : ''}`;
}

export function fretboardHref(result) {
  return `../fretboard/?mode=scales&root=${result.root.id}&scale=${result.scale.id}`;
}

// MIDI ascendente de una escala desde la raíz más cercana por encima de `low`.
export function ascendingMidi(spelled, low = 60) {
  const base = low + mod12(spelled[0].pc - low);
  return [...spelled.map((d) => base + d.semis), base + 12];
}
