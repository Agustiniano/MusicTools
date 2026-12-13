// Pruebas de la teoría de la rueda de acordes. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  keyTonic, majorScale, naturalMinorScale, diatonicChord, chordName, noteName, buildChord, note,
  secondaryDominant, secondaryLeadingTone, borrowedChord, romanNumeral, isDiatonic,
  secondaryTargets, borrowedTokens, isProgressionToken, progressionItem,
} from '../chord-wheel/theory.js';

const scaleAt = (pos, gb = false) => majorScale(keyTonic(pos, gb));
const C = scaleAt(0);
const names = (notes) => notes.map((n) => noteName(n)).join(' ');
const item = (scale, token, opts) => {
  const it = progressionItem(scale, token, opts);
  return `${it.roman}=${chordName(it.chord)}`;
};

test('acordes diatónicos de C mayor', () => {
  assert.equal(C.map((_, d) => chordName(diatonicChord(C, d))).join(' '), 'C Dm Em F G Am B°');
  assert.equal(C.map((_, d) => chordName(diatonicChord(C, d, true))).join(' '), 'Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7♭5');
});

test('buildChord respeta las letras', () => {
  assert.equal(names(buildChord(note(1, 0), 'maj', '7').notes), 'D F♯ A C');
  assert.equal(names(buildChord(note(4, 1), 'dim', '°7').notes), 'G♯ B D F');
  assert.equal(names(buildChord(note(6, -1), 'min', 'm7').notes), 'B♭ D♭ F A♭');
});

test('menor natural', () => {
  assert.equal(names(naturalMinorScale(note(0))), 'C D E♭ F G A♭ B♭');
  assert.equal(names(naturalMinorScale(note(3, 1))), 'F♯ G♯ A B C♯ D E');
});

test('dominantes secundarias en C mayor', () => {
  const sd = secondaryTargets(false).map((d) => chordName(secondaryDominant(C, d, true)));
  assert.deepEqual(sd, ['A7', 'B7', 'C7', 'D7', 'E7']);
  assert.equal(names(secondaryDominant(C, 1, true).notes), 'A C♯ E G');
});

test('dominantes secundarias bien deletreadas en tonalidades con bemoles y sostenidos', () => {
  const Eb = scaleAt(-3);
  assert.deepEqual(secondaryTargets(false).map((d) => chordName(secondaryDominant(Eb, d))), ['C', 'D', 'E♭', 'F', 'G']);
  const E = scaleAt(4);
  assert.equal(names(secondaryDominant(E, 2, true).notes), 'D♯ F𝄪 A♯ C♯'); // V7/iii de E mayor
});

test('sensibles secundarias: °7 hacia menor, ø7 hacia mayor', () => {
  assert.equal(chordName(secondaryLeadingTone(C, 1)), 'C♯°');
  assert.equal(chordName(secondaryLeadingTone(C, 1, true)), 'C♯°7');
  assert.equal(chordName(secondaryLeadingTone(C, 4, true)), 'F♯m7♭5');
});

test('préstamos de la menor paralela en C mayor', () => {
  const got = borrowedTokens(false).map((t) => item(C, t));
  assert.deepEqual(got, ['iv=Fm', '♭VII=B♭', '♭VI=A♭', '♭III=E♭', 'ii°=D°', 'i=Cm', 'v=Gm']);
  assert.equal(chordName(borrowedChord(C, 5, false, true)), 'A♭maj7');
});

test('préstamos de la mayor paralela en A menor', () => {
  const got = borrowedTokens(true).map((t) => item(C, t, { minor: true }));
  assert.deepEqual(got, ['V=E', 'IV=D', 'I=A', 'ii=Bm', '♯vii°=G♯°', '♯iii=C♯m', '♯vi=F♯m']);
  assert.equal(item(C, 'pM:4', { minor: true, seventh: true }), 'V7=E7');
});

test('fundamentales con doble alteración se simplifican, pero el cifrado se mantiene', () => {
  const Db = scaleAt(7);
  assert.equal(item(Db, 'pm:5'), '♭VI=A'); // B𝄫 se escribe A
  assert.equal(item(Db, 'pm:2'), '♭III=F♭');
});

test('cifrado romano relativo a la tónica', () => {
  assert.equal(romanNumeral(buildChord(note(6, -1), 'maj', '7'), note(0)), '♭VII7');
  assert.equal(romanNumeral(buildChord(note(1), 'dim', 'm7♭5'), note(0)), 'iiø7');
  assert.equal(romanNumeral(buildChord(note(4, 1), 'dim'), note(5), true), '♯vii°');
});

test('fichas de la progresión', () => {
  assert.equal(item(C, 'sd:1'), 'V/ii=A');
  assert.equal(item(C, 'sd:4', { seventh: true }), 'V7/V=D7');
  assert.equal(item(C, 'lt:5', { seventh: true }), 'vii°7/vi=G♯°7');
  assert.equal(item(C, 'sd:3', { minor: true }), 'V/VI=C');
  assert.equal(item(C, 4), 'V=G');
  assert.equal(item(C, 5, { minor: true }), 'i=Am');
  assert.equal(progressionItem(C, 'sd:1').target.root.l, 1);
  for (const t of [0, 6, 'sd:1', 'lt:5', 'pm:6', 'pM:0']) assert.ok(isProgressionToken(t), t);
  for (const t of [7, -1, 1.5, 'sd:7', 'xx:1', 'sd1', null]) assert.ok(!isProgressionToken(t), String(t));
});

test('la progresión se transporta al girar la rueda', () => {
  const prog = [0, 'sd:4', 'pm:6', 4];
  const G = scaleAt(1);
  assert.deepEqual(prog.map((t) => chordName(progressionItem(G, t).chord)), ['G', 'A', 'F', 'D']);
  const Bb = scaleAt(-2);
  assert.deepEqual(prog.map((t) => chordName(progressionItem(Bb, t).chord)), ['B♭', 'C', 'A♭', 'F']);
});

test('V/IV en tríada es diatónico; con séptima ya no', () => {
  assert.ok(isDiatonic(secondaryDominant(C, 3), C));
  assert.ok(!isDiatonic(secondaryDominant(C, 3, true), C));
  assert.ok(!isDiatonic(secondaryDominant(C, 1), C));
});

test('un elemento no válido da un error claro', () => {
  for (const t of [7, 'xx:1', null]) assert.throws(() => progressionItem(C, t), /no válido/);
});
