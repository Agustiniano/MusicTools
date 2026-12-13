// Pruebas de la lógica del explorador del mástil. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TUNINGS, findTuning, findRoot, findScale, findChord, spell, noteName, octaveOf, pitchLabel,
  hasStandardIntervals, cagedShapes, unisons, ascending, pickPosition, fretsOf, quizStats,
  degreeLabel, stringNumber, fretX, positions,
} from '../fretboard/fretboard.js';

const names = (sp) => sp.map((d) => noteName(d.note)).join(' ');
const std = findTuning('standard').strings;

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

test('escalas bien deletreadas', () => {
  assert.equal(names(spell(findRoot('C'), findScale('major').f)), 'C D E F G A B');
  assert.equal(names(spell(findRoot('Fs'), findScale('major').f)), 'F♯ G♯ A♯ B C♯ D♯ E♯');
  assert.equal(names(spell(findRoot('Eb'), findScale('minor').f)), 'E♭ F G♭ A♭ B♭ C♭ D♭');
  assert.equal(names(spell(findRoot('A'), findScale('pent-minor').f)), 'A C D E G');
  assert.equal(names(spell(findRoot('C'), findScale('blues').f)), 'C E♭ F G♭ G B♭');
  assert.equal(names(spell(findRoot('A'), findScale('harmonic').f)), 'A B C D E F G♯');
});

test('arpegios y grados', () => {
  assert.equal(names(spell(findRoot('B'), findChord('dim7').f)), 'B D F A♭');
  assert.deepEqual(spell(findRoot('C'), findChord('m7b5').f).map((d) => d.degree), ['1', '♭3', '♭5', '♭7']);
  assert.equal(degreeLabel([6, 9]), '𝄫7');
  assert.equal(degreeLabel([3, 6]), '♯4');
});

test('nombres y octavas', () => {
  assert.equal(octaveOf(60, findRoot('C')), 4);
  assert.equal(octaveOf(60, { l: 6, a: 1 }), 3); // B♯3
  assert.equal(pitchLabel(1), 'C♯/D♭');
  assert.equal(pitchLabel(1, true), 'Do♯/Re♭');
  assert.equal(pitchLabel(7, true), 'Sol');
  assert.equal(stringNumber(std, 0), 6);
});

test('intervalos estándar para CAGED', () => {
  assert.ok(hasStandardIntervals(std));
  assert.ok(hasStandardIntervals(findTuning('half-down').strings));
  assert.ok(!hasStandardIntervals(findTuning('drop-d').strings));
  assert.ok(!hasStandardIntervals(findTuning('bass4').strings));
  assert.deepEqual(cagedShapes(findTuning('dadgad').strings, findRoot('C')), []);
});

test('formas CAGED de Do mayor en orden', () => {
  const shapes = cagedShapes(std, findRoot('C'), 'maj', 15);
  assert.deepEqual(shapes.map((s) => s.shape).slice(0, 5), ['C', 'A', 'G', 'E', 'D']);
  assert.deepEqual(shapes.map((s) => s.min).slice(0, 5), [0, 3, 5, 8, 10]);
  // Todas las notas de cada forma son C, E o G.
  for (const sh of shapes) {
    sh.frets.forEach((f, s) => { if (f !== null) assert.ok([0, 4, 7].includes((std[s] + f) % 12)); });
  }
  // La forma C repetida una octava arriba entra en 15 trastes.
  assert.ok(shapes.some((s) => s.shape === 'C' && s.shift === 12));
});

test('formas CAGED menores con medio tono abajo', () => {
  const t = findTuning('half-down').strings;
  const shapes = cagedShapes(t, findRoot('A'), 'min', 22);
  assert.equal(new Set(shapes.map((s) => s.shape)).size, 5);
  for (const sh of shapes) {
    sh.frets.forEach((f, s) => { if (f !== null) assert.ok([9, 0, 4].includes((t[s] + f) % 12)); });
  }
});

test('unísonos y escala ascendente', () => {
  assert.deepEqual(unisons(std, 15, 64), [
    { string: 2, fret: 14 }, { string: 3, fret: 9 }, { string: 4, fret: 5 }, { string: 5, fret: 0 },
  ]);
  assert.deepEqual(ascending(spell(findRoot('A'), findChord('min').f), 40), [45, 48, 52, 57]);
});

test('quiz: posiciones al azar respetan restricciones', () => {
  const rng = seeded(7);
  for (let i = 0; i < 200; i++) {
    const p = pickPosition(rng, { strings: std, stringSet: [0, 5], maxFret: 5, naturalsOnly: true });
    assert.ok([0, 5].includes(p.string));
    assert.ok(p.fret <= 5);
    assert.ok([0, 2, 4, 5, 7, 9, 11].includes(p.pc));
  }
  const avoid = { string: 0, fret: 0 };
  for (let i = 0; i < 50; i++) {
    const p = pickPosition(rng, { strings: std, stringSet: [0], maxFret: 1, avoid });
    assert.deepEqual([p.string, p.fret], [0, 1]);
  }
  assert.equal(pickPosition(rng, { strings: std, stringSet: [], maxFret: 5 }), null);
  assert.deepEqual(fretsOf(std, 0, 0, 12), [8]);
  assert.deepEqual(fretsOf(std, 5, 4, 12), [0, 12]);
});

test('estadísticas del quiz', () => {
  const s = quizStats([{ ok: true, ms: 1000 }, { ok: false }, { ok: true, ms: 2000 }, { ok: true, ms: 3000 }]);
  assert.deepEqual(s, { total: 4, right: 3, pct: 75, streak: 2, avgMs: 2000 });
});

test('geometría y afinaciones', () => {
  assert.equal(fretX(0, 15), 0);
  assert.equal(fretX(15, 15), 1);
  for (let f = 1; f <= 15; f++) {
    assert.ok(fretX(f, 15) - fretX(f - 1, 15) >= fretX(f + 1, 15) - fretX(f, 15) - 1e-12);
  }
  assert.equal(positions(std, 12).length, 6 * 13);
  for (const t of TUNINGS) assert.ok(t.strings.length >= 4);
});
