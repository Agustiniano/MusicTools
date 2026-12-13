// Pruebas de la lógica del entrenador de ritmo. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CELLS, LEVELS, generateMeasure, generateExercise, flatten, onsets, countSyllable,
} from '../rhythm-trainer/patterns.js';
import { matchTaps, summarize, gradeFor, windows } from '../rhythm-trainer/scoring.js';
import {
  PRESETS, TRACKS, findGrid, presetPattern, resizePattern, grooveEvents, nextStep,
} from '../rhythm-trainer/grooves.js';
import { renderRhythm } from '../rhythm-trainer/notation.js';

// Generador pseudoaleatorio con semilla, para pruebas repetibles.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const close = (a, b) => Math.abs(a - b) < 1e-9;

test('cada celda dura exactamente los pulsos que declara', () => {
  for (const [id, c] of Object.entries(CELLS)) {
    const sum = c.notes.reduce((s, n) => s + n.d, 0);
    assert.ok(close(sum, c.beats), id);
  }
});

test('los compases generados llenan el compás y usan solo celdas del nivel', () => {
  const rng = seeded(7);
  for (const level of LEVELS) {
    for (const beats of [2, 3, 4]) {
      for (let i = 0; i < 200; i++) {
        const m = generateMeasure(level.id, beats, rng);
        const total = m.reduce((s, id) => s + CELLS[id].beats, 0);
        assert.equal(total, beats);
        for (const id of m) assert.ok(id in level.cells, `${id} no es del nivel ${level.id}`);
        const notes = m.reduce((n, id) => n + CELLS[id].notes.filter((x) => !x.rest).length, 0);
        assert.ok(notes >= Math.min(2, beats - 1));
      }
    }
  }
});

test('flatten y onsets ubican cada nota en pulsos', () => {
  const ex = [['q', 'ee', 'qr', 'ess'], ['h', 'dqe']];
  assert.deepEqual(onsets(ex).map((x) => +x.toFixed(3)), [0, 1, 1.5, 3, 3.5, 3.75, 4, 6, 7.5]);
  const figs = flatten(ex);
  assert.equal(figs.filter((f) => f.rest).length, 1);
  assert.equal(figs[figs.length - 1].startInMeasure, 3.5);
  assert.equal(generateExercise(2, 3, 4, seeded(1)).length, 4);
});

test('countSyllable nombra cada parte del pulso', () => {
  assert.equal(countSyllable(0), '1');
  assert.equal(countSyllable(2.5), 'y');
  assert.equal(countSyllable(1.25), 'e');
  assert.equal(countSyllable(1.75), 'a');
  assert.equal(countSyllable(3 + 1 / 3, 3), 'la');
  assert.equal(countSyllable(3 + 2 / 3, 3), 'li');
});

test('gradeFor y ventanas de captura', () => {
  assert.equal(gradeFor(0.02), 'perfecto');
  assert.equal(gradeFor(-0.06), 'bien');
  assert.equal(gradeFor(0.15), 'cerca');
  const w = windows([0, 0.125, 1, 3]);
  assert.equal(w[0], 0.0625);
  assert.equal(w[2], 0.2);
});

test('matchTaps empareja cada toque con una sola nota', () => {
  const expected = [0, 0.5, 1, 1.5];
  const taps = [0.01, 0.56, 0.6, 1.25, 1.48];
  const { notes, extras } = matchTaps(expected, taps);
  assert.deepEqual(notes.map((n) => n.grade), ['perfecto', 'bien', 'fallo', 'perfecto']);
  assert.ok(close(notes[1].error, 0.06));
  assert.deepEqual(extras, [0.6, 1.25]);
});

test('summarize calcula puntaje, conteos y tendencia', () => {
  const perfect = summarize(matchTaps([0, 1, 2], [0, 1, 2]));
  assert.equal(perfect.score, 100);
  assert.equal(perfect.tendency, 'a tiempo');
  const late = summarize(matchTaps([0, 1, 2, 3], [0.05, 1.05, 2.05, 3.3, 3.31]));
  assert.equal(late.counts.bien, 3);
  assert.equal(late.counts.fallo, 1);
  assert.equal(late.counts.extra, 2);
  assert.equal(late.score, Math.round((75 * 3) / 6));
  assert.equal(late.tendency, 'atrasado');
  assert.equal(summarize(matchTaps([0, 1], [])).score, 0);
});

test('los patrones prediseñados tienen el largo de su cuadrícula', () => {
  for (const p of PRESETS) {
    const g = findGrid(p.grid);
    for (const [track, str] of Object.entries(p.tracks)) {
      assert.ok(TRACKS.some((t) => t.id === track), `${p.id}: pista ${track}`);
      assert.equal(str.length, g.beats * g.sub, `${p.id}: ${track}`);
    }
    const pat = presetPattern(p);
    assert.equal(pat.bombo.length, g.beats * g.sub);
  }
});

test('grooveEvents aplica swing y silencia pistas', () => {
  const pat = presetPattern(PRESETS.find((p) => p.id === 'rock'));
  const grid = findGrid('4x4');
  const straight = grooveEvents(pat, grid);
  assert.equal(straight.events.length, 16);
  assert.equal(straight.length, 4);
  assert.equal(straight.events[1].offset, 0.25);
  assert.deepEqual(straight.events[4].hits, [{ track: 'hihat', accent: false }, { track: 'caja', accent: true }]);
  const swung = grooveEvents(pat, grid, { swing: 66, muted: ['caja'] });
  assert.ok(close(swung.events[1].offset, 0.33));
  assert.deepEqual(swung.events[4].hits.map((h) => h.track), ['hihat']);
  const ternary = grooveEvents(resizePattern(pat, 12), findGrid('4x3'), { swing: 70 });
  assert.ok(close(ternary.events[1].offset, 1 / 3));
  assert.equal(nextStep(2), 0);
});

test('renderRhythm dibuja notas, silencios y resultados', () => {
  const ex = [['q', 'qr', 'ssss', 'trip']];
  const { svg, xOf } = renderRhythm(ex, 4, { count: true, results: [{ grade: 'perfecto' }], taps: [{ beats: 0, grade: 'extra' }] });
  assert.equal((svg.match(/<ellipse/g) || []).length, 8);
  assert.ok(svg.includes('grade-perfecto'));
  assert.ok(svg.includes('tap-extra'));
  assert.ok(svg.includes('>3</text>'));
  assert.ok(svg.includes('(2)'));
  assert.ok(xOf(1) > xOf(0));
});
