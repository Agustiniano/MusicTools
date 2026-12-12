// Pruebas de la lógica rítmica compartida. Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampBpm, tempoMarking, defaultAccents, findMeter, findSubdivision, buildMeasure,
  nextLevel, isMutedBar, rampedBpm, formatTime, TapTempo,
} from '../assets/rhythm/rhythm.js';
import { Scheduler } from '../assets/rhythm/scheduler.js';

test('clampBpm limita y redondea', () => {
  assert.equal(clampBpm(5), 20);
  assert.equal(clampBpm(999), 300);
  assert.equal(clampBpm('120.6'), 121);
  assert.equal(clampBpm('abc'), 120);
});

test('tempoMarking', () => {
  assert.equal(tempoMarking(50), 'Largo');
  assert.equal(tempoMarking(100), 'Andante');
  assert.equal(tempoMarking(130), 'Allegro');
  assert.equal(tempoMarking(250), 'Prestissimo');
});

test('acentos por defecto según agrupación', () => {
  assert.deepEqual(defaultAccents(findMeter('4/4')), ['fuerte', 'debil', 'debil', 'debil']);
  assert.deepEqual(defaultAccents(findMeter('6/8')), ['fuerte', 'debil', 'debil', 'medio', 'debil', 'debil']);
  assert.deepEqual(defaultAccents(findMeter('7/8')), ['fuerte', 'debil', 'medio', 'debil', 'medio', 'debil', 'debil']);
});

test('nextLevel recorre los niveles', () => {
  assert.equal(nextLevel('fuerte'), 'medio');
  assert.equal(nextLevel('silencio'), 'fuerte');
});

test('buildMeasure con tresillos', () => {
  const ev = buildMeasure(['fuerte', 'silencio'], findSubdivision('3'));
  assert.equal(ev.length, 6);
  assert.deepEqual(ev.map((e) => e.level), ['fuerte', 'sub', 'sub', 'silencio', 'silencio', 'silencio']);
  assert.ok(Math.abs(ev[4].offset - (1 + 1 / 3)) < 1e-9);
});

test('isMutedBar alterna compases con y sin sonido', () => {
  const pattern = [0, 1, 2, 3, 4, 5].map((b) => isMutedBar(b, 2, 1));
  assert.deepEqual(pattern, [false, false, true, false, false, true]);
  assert.equal(isMutedBar(5, 2, 0), false);
});

test('rampedBpm sube por escalones y respeta el máximo', () => {
  assert.equal(rampedBpm(100, 0, 5, 4, 120), 100);
  assert.equal(rampedBpm(100, 4, 5, 4, 120), 105);
  assert.equal(rampedBpm(100, 40, 5, 4, 120), 120);
  assert.equal(rampedBpm(100, 40, 0, 4), 100);
});

test('formatTime', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65.9), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
});

test('TapTempo promedia y se reinicia tras una pausa', () => {
  const t = new TapTempo();
  assert.equal(t.tap(0), null);
  assert.equal(t.tap(500), 120);
  assert.equal(t.tap(1000), 120);
  assert.equal(t.tap(1700), 106); // promedio de 500, 500 y 700 ms
  assert.equal(t.tap(10000), null); // pausa larga: empieza de nuevo
  assert.equal(t.tap(10250), 240);
});

test('Scheduler agenda eventos con tiempos exactos y cambia de compás', () => {
  let clock = 0;
  const got = [];
  const measure = { events: buildMeasure(['fuerte', 'debil'], findSubdivision('2')), length: 2 };
  const s = new Scheduler({
    now: () => clock,
    getBpm: () => 120, // 0,5 s por pulso
    getMeasure: () => measure,
    onEvent: (ev, time, bar) => got.push([bar, ev.beat, ev.sub, +time.toFixed(4)]),
  });
  s.start(0);
  for (; clock < 2.05; clock += 0.025) s.tick();
  assert.deepEqual(got.slice(0, 6), [
    [0, 0, 0, 0], [0, 0, 1, 0.25], [0, 1, 0, 0.5], [0, 1, 1, 0.75],
    [1, 0, 0, 1], [1, 0, 1, 1.25],
  ]);
  // Nunca agenda más allá de la ventana de lookahead.
  assert.ok(got.at(-1)[3] < clock + 0.1);
});

test('Scheduler respeta un cambio de tempo en el siguiente evento', () => {
  let clock = 0;
  let bpm = 60;
  const times = [];
  const s = new Scheduler({
    now: () => clock,
    getBpm: () => bpm,
    getMeasure: () => ({ events: buildMeasure(['fuerte', 'debil', 'debil', 'debil'], findSubdivision('1')), length: 4 }),
    onEvent: (_e, time) => times.push(time),
  });
  s.start(0);
  for (; clock < 1.5; clock += 0.025) s.tick();
  bpm = 120;
  for (; clock < 3; clock += 0.025) s.tick();
  assert.deepEqual(times.slice(0, 4).map((t) => +t.toFixed(3)), [0, 1, 2, 2.5]);
});
