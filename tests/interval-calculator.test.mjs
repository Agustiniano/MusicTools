// Pruebas de la lógica de la calculadora de intervalos. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePitch, pitchName, midiOf, between, transpose, makeInterval, semisOf, qualityOf, invert,
  simpleOf, compounds, enharmonics, sameSound, bestSpelling, intervalName, abbr, abbrIntl,
  ratioOf, consonance, explain, reduce, CHROMATIC,
} from '../interval-calculator/intervals.js';

const P = (t) => parsePitch(t);
const iv = (a, b) => {
  const r = between(P(a), P(b));
  return `${r.descending ? '-' : ''}${abbr(r)}`;
};

test('lee notas con octava', () => {
  assert.deepEqual(P('C4'), { l: 0, a: 0, o: 4 });
  assert.deepEqual(P('Eb5'), { l: 2, a: -1, o: 5 });
  assert.deepEqual(P('Sol#3'), { l: 4, a: 1, o: 3 });
  assert.deepEqual(P('Fa'), { l: 3, a: 0, o: 4 });
  assert.equal(P('H4'), null);
  assert.equal(P('C4x'), null);
  assert.equal(midiOf(P('C4')), 60);
  assert.equal(midiOf(P('B#3')), 60);
  assert.equal(midiOf(P('Cb4')), 59);
  assert.equal(pitchName(P('F#2')), 'F♯2');
  assert.equal(pitchName(P('Bb3'), true), 'Si♭3');
});

test('intervalos simples entre dos notas', () => {
  assert.equal(iv('C4', 'C4'), '1J');
  assert.equal(iv('C4', 'E4'), '3M');
  assert.equal(iv('C4', 'Eb4'), '3m');
  assert.equal(iv('C4', 'D#4'), '2A');
  assert.equal(iv('C4', 'F#4'), '4A');
  assert.equal(iv('C4', 'Gb4'), '5d');
  assert.equal(iv('C4', 'G4'), '5J');
  assert.equal(iv('E4', 'C5'), '6m');
  assert.equal(iv('B3', 'F4'), '5d');
  assert.equal(iv('F4', 'B4'), '4A');
  assert.equal(iv('C4', 'B4'), '7M');
  assert.equal(iv('C#4', 'Bb4'), '7d');
  assert.equal(iv('C4', 'C5'), '8J');
  assert.equal(iv('C4', 'C#4'), '1A');
  assert.equal(iv('B#3', 'C4'), '2d');
  assert.equal(iv('Cb4', 'G#4'), '5AA');
  assert.equal(iv('C#4', 'Gb4'), '5dd');
});

test('dirección descendente y compuestos', () => {
  assert.equal(iv('G4', 'C4'), '-5J');
  assert.equal(iv('C4', 'Cb4'), '-1A');
  assert.equal(iv('C4', 'B3'), '-2m');
  assert.equal(iv('C4', 'E5'), '10M');
  assert.equal(iv('C3', 'C5'), '15J');
  assert.equal(iv('C4', 'D5'), '9M');
  assert.equal(iv('C4', 'Bb5'), '14m');
  const r = between(P('C4'), P('E5'));
  assert.equal(r.semis, 16);
  assert.deepEqual(reduce(10), { simple: 3, octaves: 1 });
  assert.deepEqual(reduce(8), { simple: 8, octaves: 0 });
  assert.deepEqual(reduce(15), { simple: 8, octaves: 1 });
});

test('semitonos y calidad', () => {
  assert.equal(semisOf(3, 'M'), 4);
  assert.equal(semisOf(5, 'd'), 6);
  assert.equal(semisOf(3, 'P'), null);
  assert.equal(semisOf(4, 'M'), null);
  assert.equal(semisOf(10, 'm'), 15);
  assert.equal(qualityOf(6, 8), 'm');
  assert.equal(qualityOf(3, 7), null);
  assert.equal(qualityOf(12, 19), 'P');
});

test('nota más intervalo', () => {
  const t = (n, number, q, down = false) => {
    const r = transpose(P(n), makeInterval(number, q), down);
    return r ? pitchName(r) : null;
  };
  assert.equal(t('C4', 3, 'M'), 'E4');
  assert.equal(t('D4', 3, 'M'), 'F♯4');
  assert.equal(t('Eb4', 5, 'P'), 'B♭4');
  assert.equal(t('B3', 2, 'm'), 'C4');
  assert.equal(t('A4', 6, 'M'), 'F♯5');
  assert.equal(t('C4', 5, 'P', true), 'F3');
  assert.equal(t('E4', 3, 'm', true), 'C♯4');
  assert.equal(t('C4', 10, 'M'), 'E5');
  assert.equal(t('F#4', 3, 'A'), 'A𝄪4');
  assert.equal(t('B#4', 3, 'AA'), null);
  assert.equal(t('C4', 1, 'A', true), 'C♭4');
});

test('inversiones', () => {
  const inv = (n, q) => abbr(invert(makeInterval(n, q)));
  assert.equal(inv(3, 'M'), '6m');
  assert.equal(inv(4, 'P'), '5J');
  assert.equal(inv(4, 'A'), '5d');
  assert.equal(inv(2, 'm'), '7M');
  assert.equal(inv(1, 'P'), '8J');
  assert.equal(inv(8, 'P'), '1J');
  assert.equal(inv(5, 'AA'), '4dd');
  assert.equal(inv(10, 'M'), '6m');
  for (let n = 1; n <= 8; n++) {
    const q = n === 1 || n === 4 || n === 5 || n === 8 ? 'P' : 'M';
    const x = makeInterval(n, q);
    const y = invert(x);
    assert.equal(x.number + y.number, 9);
    assert.equal(x.semis + y.semis, 12);
    assert.equal(y.semis, semisOf(y.number, y.quality));
  }
});

test('compuestos y forma simple', () => {
  assert.deepEqual(compounds(makeInterval(3, 'M')).map(abbr), ['10M', '17M']);
  assert.deepEqual(compounds(makeInterval(10, 'M')).map(abbr), ['17M', '24M']);
  assert.deepEqual(compounds(makeInterval(8, 'P')).map(abbr), ['15J', '22J']);
  const s = simpleOf(makeInterval(9, 'm'));
  assert.equal(abbr(s), '2m');
  assert.equal(s.semis, 1);
  assert.equal(s.octaves, 1);
});

test('enarmonías y mismos semitonos', () => {
  const e = enharmonics(P('C4'), P('E4'));
  assert.deepEqual(e.map((x) => `${pitchName(x.note)} ${abbr(x.interval)}`), ['D𝄪4 2AA', 'E4 3M', 'F♭4 4d']);
  assert.ok(e[1].current);
  const t = enharmonics(P('C4'), P('F#4')).map((x) => abbr(x.interval));
  assert.deepEqual(t, ['3AA', '4A', '5d']);
  assert.deepEqual(sameSound(makeInterval(4, 'A')).map(abbr), ['3AA', '5d', '6dd']);
  assert.deepEqual(sameSound(makeInterval(3, 'm')).map(abbr), ['2A', '4dd']);
});

test('ortografía de la tecla tocada', () => {
  const sp = (midi, other, flats) => pitchName(bestSpelling(midi, other ? P(other) : null, flats));
  assert.equal(sp(61), 'C♯4');
  assert.equal(sp(61, null, true), 'D♭4');
  assert.equal(sp(63, 'C4'), 'E♭4');
  assert.equal(sp(66, 'D4'), 'F♯4');
  assert.equal(sp(68, 'E4'), 'G♯4');
  assert.equal(sp(70, 'F4'), 'B♭4');
  assert.equal(sp(66, 'C4'), 'F♯4');
  assert.equal(sp(66, 'C4', true), 'G♭4');
  assert.equal(sp(64, 'C4'), 'E4');
  assert.equal(sp(60, 'A3'), 'C4');
});

test('nombres', () => {
  assert.equal(intervalName(makeInterval(3, 'M')), 'tercera mayor');
  assert.equal(intervalName(makeInterval(1, 'P')), 'unísono justo');
  assert.equal(intervalName(makeInterval(1, 'A')), 'unísono aumentado');
  assert.equal(intervalName(makeInterval(5, 'd')), 'quinta disminuida');
  assert.equal(intervalName(makeInterval(11, 'A')), 'undécima aumentada');
  assert.equal(intervalName(makeInterval(15, 'P')), 'decimoquinta justa (doble octava)');
  assert.equal(abbrIntl(makeInterval(5, 'P')), 'P5');
  assert.equal(abbrIntl(makeInterval(6, 'm')), 'm6');
  assert.equal(CHROMATIC.length, 13);
  assert.deepEqual(CHROMATIC[6].intervals.map(abbr), ['4A', '5d']);
});

test('proporción, consonancia y explicación', () => {
  assert.deepEqual(ratioOf(7), { text: '3:2', cents: 702 });
  assert.deepEqual(ratioOf(4), { text: '5:4', cents: 386 });
  assert.deepEqual(ratioOf(12), { text: '2:1', cents: 1200 });
  assert.deepEqual(ratioOf(19), { text: '3:1', cents: 1902 });
  assert.equal(consonance(makeInterval(5, 'P')).kind, 'perfect');
  assert.equal(consonance(makeInterval(6, 'm')).kind, 'imperfect');
  assert.equal(consonance(makeInterval(10, 'M')).kind, 'imperfect');
  assert.equal(consonance(makeInterval(4, 'P')).kind, 'fourth');
  assert.equal(consonance(makeInterval(2, 'M')).kind, 'dis');
  assert.match(consonance(makeInterval(2, 'A')).text, /suena como/);
  const ex = explain(between(P('C4'), P('Eb4')));
  assert.match(ex[0], /3 letras \(C D E\)/);
  assert.match(ex[1], /3 \(1 menos\), así que es menor/);
  assert.match(explain(between(P('C4'), P('E5')), true)[0], /décima.*tercera más una octava/);
});
