// Pruebas de la lógica del buscador de escalas. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chordSemis, parseChordToken, parseInput, findScales, sameNotes, triads, chordDegree,
  wheelKey, wheelHref, fretboardHref, ascendingMidi, noteName,
} from '../scale-finder/finder.js';

const top = (r, n = 1) => r.slice(0, n).map((x) => `${noteName(x.root)} ${x.scale.id}`);
const search = (text, opts = {}) => {
  const p = parseInput(text);
  return findScales(p.pcs, {
    chords: p.chords,
    first: p.chords.length ? null : p.pcs[0],
    spellings: new Map(p.notes.map((n) => [n.pc, n.note])),
    ...opts,
  });
};

test('sufijos de cifrado', () => {
  assert.deepEqual(chordSemis(''), [0, 4, 7]);
  assert.deepEqual(chordSemis('m7'), [0, 3, 7, 10]);
  assert.deepEqual(chordSemis('maj7'), [0, 4, 7, 11]);
  assert.deepEqual(chordSemis('Δ'), [0, 4, 7, 11]);
  assert.deepEqual(chordSemis('m7♭5'), [0, 3, 6, 10]);
  assert.deepEqual(chordSemis('°7'), [0, 3, 6, 9]);
  assert.deepEqual(chordSemis('m(maj7)'), [0, 3, 7, 11]);
  assert.deepEqual(chordSemis('7b9'), [0, 4, 7, 10, 13]);
  assert.deepEqual(chordSemis('sus4'), [0, 7, 5]);
  assert.deepEqual(chordSemis('6/9'), [0, 4, 7, 9, 14]);
  assert.deepEqual(chordSemis('5'), [0, 7]);
  assert.equal(chordSemis('hola'), null);
});

test('acordes con bajo y en notación latina', () => {
  const c = parseChordToken('D/F#');
  assert.deepEqual(c.pcs, [2, 6, 9]);
  assert.equal(parseChordToken('Sol7').pcs.join(','), '7,11,2,5');
  assert.equal(parseChordToken('Lam').quality, 'min');
});

test('lectura automática de notas y acordes', () => {
  assert.equal(parseInput('C E G').mode, 'notes');
  assert.equal(parseInput('C G Am F').mode, 'chords');
  assert.equal(parseInput('C G Am F').chords.length, 4);
  assert.equal(parseInput('A', 'chords').pcs.join(','), '9,1,4');
  assert.deepEqual(parseInput('Do Mi xyz').invalid, ['xyz']);
});

test('orden de los resultados', () => {
  assert.deepEqual(top(search('C E G')), ['C major']);
  assert.deepEqual(top(search('C D E F G A B')), ['C major']);
  assert.deepEqual(top(search('A C D E G')), ['A pent-minor']);
  assert.deepEqual(top(search('C G Am F')), ['C major']);
  assert.deepEqual(top(search('Am F C G')), ['A minor']);
  assert.deepEqual(top(search('Do Mi Sol Si♭')), ['C mixolydian']);
  assert.deepEqual(top(search('Dm7 G7 Cmaj7')), ['C major']);
});

test('todas contienen las notas, y las parciales van al final', () => {
  const r = search('C E G B♭', { maxMissing: 1 });
  const firstPartial = r.findIndex((x) => x.missing.length);
  assert.ok(firstPartial > 0);
  assert.ok(r.slice(firstPartial).every((x) => x.missing.length === 1));
  assert.ok(r.slice(0, firstPartial).every((x) => [0, 4, 7, 10].every((p) => x.spelled.some((d) => d.pc === p))));
});

test('filtro por tónica', () => {
  const r = search('C E G', { tonic: 7 });
  assert.ok(r.length && r.every((x) => x.rootPc === 7));
});

test('ortografía de la raíz', () => {
  assert.equal(noteName(search('D♭ E♭ F G♭ A♭ B♭ C')[0].root), 'D♭');
  assert.equal(noteName(search('F♯ G♯ A♯ B C♯ D♯ E♯')[0].root), 'F♯');
  assert.equal(noteName(search('G♭ A♭ B♭ C♭ D♭ E♭ F')[0].root), 'G♭');
});

test('mismas notas y tríadas', () => {
  const r = search('E♭ F G A♭ B♭ C D');
  const same = sameNotes(r[0], r).map((x) => `${noteName(x.root)} ${x.scale.id}`);
  assert.ok(same.includes('C minor') && same.includes('F dorian'));
  const dor = r.find((x) => x.scale.id === 'dorian');
  assert.equal(triads(dor.spelled).map((t) => t.roman).join(' '), 'i ii ♭III IV v vi° ♭VII');
  const cMajor = search('C D E F G A B')[0];
  const tri = triads(cMajor.spelled);
  assert.equal(chordDegree(parseChordToken('Am7'), tri).roman, 'vi');
  assert.equal(chordDegree(parseChordToken('D'), tri), null);
});

test('enlaces a la rueda y al mástil', () => {
  const r = search('E♭ F G A♭ B♭ C D');
  const dor = r.find((x) => x.scale.id === 'dorian');
  assert.deepEqual({ root: noteName(wheelKey(dor).root), parent: wheelKey(dor).parent }, { root: 'E♭', parent: true });
  assert.equal(wheelHref(dor), '../chord-wheel/?root=Eb');
  assert.equal(fretboardHref(dor), '../fretboard/?mode=scales&root=F&scale=dorian');
  const cm = r.find((x) => x.scale.id === 'minor');
  assert.equal(wheelHref(cm), '../chord-wheel/?root=C&minor=1');
});

test('escala ascendente en MIDI', () => {
  const r = search('C D E F G A B')[0];
  assert.deepEqual(ascendingMidi(r.spelled, 57), [60, 62, 64, 65, 67, 69, 71, 72]);
});
