// Interfaz del entrenador de ritmo: lectura con tapping y secuenciador de grooves.
// La lógica pura está en patterns.js, scoring.js, grooves.js y notation.js;
// el programador de audio y los sonidos, en ../assets/rhythm/.
import { findMeter, defaultAccents } from '../assets/rhythm/rhythm.js';
import { Scheduler, createTicker } from '../assets/rhythm/scheduler.js';
import { ensureAudio, audioContext, playClick, setVolume } from '../assets/rhythm/clicks.js';
import { playDrum } from '../assets/rhythm/drums.js';
import { CELLS, LEVELS, findLevel, generateExercise, flatten, sameExercise } from './patterns.js';
import { matchTaps, summarize } from './scoring.js';
import { renderRhythm } from './notation.js';
import {
  TRACKS, GRIDS, PRESETS, findGrid, findPreset, presetPattern, emptyPattern, resizePattern,
  nextStep, grooveEvents,
} from './grooves.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'musictools.rhythm-trainer';
const METER_IDS = ['2/4', '3/4', '4/4'];
const LENGTHS = [1, 2];
const BPM = { min: 40, max: 160 };
const GBPM = { min: 50, max: 200 };
const clamp = (n, { min, max }) => Math.min(max, Math.max(min, Math.round(Number(n)) || min));

// ---------- Estado ----------
const state = {
  tab: 'read',
  level: 1,
  meter: '4/4',
  measures: 1,
  bpm: 70,
  count: true,
  click: true,
  guide: false,
  tapSound: true,
  latency: 0,
  best: {},
  groove: { preset: 'rock', grid: '4x4', pattern: null, bpm: 100, swing: 50, muted: [] },
};
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
  Object.assign(state, saved, { groove: { ...state.groove, ...(saved.groove || {}) } });
} catch { /* preferencias dañadas: se usan las de fábrica */ }
if (!METER_IDS.includes(state.meter)) state.meter = '4/4';
if (!LENGTHS.includes(state.measures)) state.measures = 1;
const g = state.groove;
if (!g.pattern) g.pattern = presetPattern(findPreset('rock'));
{
  const grid = findGrid(g.grid);
  g.pattern = resizePattern(g.pattern, grid.beats * grid.sub);
}

const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
const beatsPerBar = () => findMeter(state.meter).beats;

// ---------- Motor común ----------
let active = null; // programador que está sonando
const ticker = createTicker(() => {
  active?.tick();
  if (run && run.end !== null && audioContext().currentTime > run.end + 0.35) finishRun();
});

function startAudio() {
  const ctx = ensureAudio();
  if (!ctx) {
    $('result').innerHTML = '<p>Tu navegador no permite reproducir audio con Web Audio.</p>';
    return null;
  }
  setVolume(0.8);
  return ctx;
}

/** Momento del audio que el usuario escuchaba cuando ocurrió un evento (marca de performance.now). */
function heardTimeAt(timeStamp) {
  const ctx = audioContext();
  const o = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  if (o && o.performanceTime > 0) return o.contextTime + (timeStamp - o.performanceTime) / 1000;
  return ctx.currentTime - (performance.now() - timeStamp) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0);
}
const heardNow = () => {
  const ctx = audioContext();
  return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
};

// =====================================================================
// Leer y tocar
// =====================================================================
let exercise = generateExercise(state.level, beatsPerBar(), state.measures);
let run = null; // ejecución en curso
let lastResult = null;
let lastOverlay = {}; // resultados dibujados sobre la partitura
let lines = []; // una línea (con su función de posición) por compás

const notesIn = (cells) => cells.reduce((n, id) => n + CELLS[id].notes.filter((x) => !x.rest).length, 0);

/** Compás al que pertenece una posición en pulsos; un toque un poco antes del compás cuenta para él. */
function lineOf(pos, beats) {
  return Math.min(exercise.length - 1, Math.max(0, Math.floor((pos + 0.25) / beats)));
}

// Cada compás va en su propia línea para que la partitura se lea grande.
function renderSheet(overlay = lastOverlay) {
  lastOverlay = overlay;
  const beats = beatsPerBar();
  let firstOnset = 0;
  const html = [];
  lines = exercise.map((cells, m) => {
    const n = notesIn(cells);
    const r = renderRhythm([cells], beats, {
      count: state.count,
      timeSig: m === 0,
      final: m === exercise.length - 1,
      results: overlay.results?.slice(firstOnset, firstOnset + n),
      taps: overlay.taps
        ?.filter((t) => lineOf(t.beats, beats) === m)
        .map((t) => ({ ...t, beats: t.beats - m * beats })),
    });
    firstOnset += n;
    html.push(r.svg);
    return { xOf: r.xOf };
  });
  $('sheet').innerHTML = html.join('');
}

function newExercise() {
  if (run) stopRun();
  let next;
  let tries = 0;
  do next = generateExercise(state.level, beatsPerBar(), state.measures);
  while (sameExercise(next, exercise) && ++tries < 8);
  exercise = next;
  lastResult = null;
  renderSheet({});
  showIdleHelp();
}

function showIdleHelp() {
  $('result').innerHTML = '<p class="muted">Pulsa <strong>Tocar</strong>: suena un compás de cuenta y luego tocas el ritmo con el clic del metrónomo. ' +
    'Usa <strong>Escuchar</strong> si quieres oírlo antes.</p>';
}

function chips(boxId, items, isOn, onPick) {
  const box = $(boxId);
  box.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = it.html ?? it.label;
    b.setAttribute('aria-pressed', String(isOn(it)));
    b.addEventListener('click', () => onPick(it));
    box.appendChild(b);
  }
}

function renderLevels() {
  chips('levels', LEVELS.map((l) => ({ ...l, html: `<b>${l.id}</b> ${l.name}` })), (l) => l.id === state.level, (l) => {
    state.level = l.id;
    setBpm(l.bpm);
    save();
    renderLevels();
    newExercise();
  });
  const level = findLevel(state.level);
  $('level-help').textContent = `${level.desc} Tempo sugerido: ${level.bpm} BPM.`;
  renderBest();
}

function renderBest() {
  const best = state.best[state.level];
  $('best').textContent = best != null ? `Tu mejor puntaje en este nivel: ${best}%.` : '';
}

function renderOptions() {
  chips('meters', METER_IDS.map((id) => ({ id, label: id })), (m) => m.id === state.meter, (m) => {
    state.meter = m.id;
    save();
    renderOptions();
    newExercise();
  });
  chips('lengths', LENGTHS.map((n) => ({ n, label: n === 1 ? '1 compás' : `${n} compases` })), (x) => x.n === state.measures, (x) => {
    state.measures = x.n;
    save();
    renderOptions();
    newExercise();
  });
}

function setBpm(v) {
  state.bpm = clamp(v, BPM);
  $('bpm').value = state.bpm;
  $('bpm-slider').value = state.bpm;
  save();
}

// ---------- Ejecución ----------
const trainer = new Scheduler({
  now: () => audioContext().currentTime,
  getBpm: () => run.bpm,
  getMeasure: (bar) => runMeasure(bar),
  onEvent: onRunEvent,
});

/** Compás `bar` de la ejecución: 0 = cuenta, luego el ejercicio, al final un evento de cierre. */
function runMeasure(bar) {
  const accents = defaultAccents(findMeter(state.meter));
  const clicks = accents.map((level, beat) => ({ type: bar === 0 ? 'count' : 'click', offset: beat, level, beat }));
  if (bar === 0) return { events: clicks, length: run.beats };
  if (bar <= exercise.length) {
    const notes = run.figs
      .filter((f) => !f.rest && f.measure === bar - 1)
      .map((f) => ({ type: 'note', offset: f.startInMeasure, onset: f.onset }));
    const events = [...clicks, ...notes].sort((a, b) => a.offset - b.offset || (a.type === 'note') - (b.type === 'note'));
    return { events, length: run.beats };
  }
  return { events: [{ type: 'end', offset: 0 }], length: run.beats };
}

function onRunEvent(ev, time) {
  if (ev.type === 'count') {
    if (ev.beat === 0) run.start = time + run.beats * run.spb;
    playClick(ev.level, time);
    run.visual.push({ time, count: ev.beat + 1 });
  } else if (ev.type === 'click') {
    if (state.click || run.mode === 'listen') playClick(ev.level === 'fuerte' ? 'medio' : 'debil', time);
  } else if (ev.type === 'note') {
    run.expected[ev.onset] = time;
    if (run.mode === 'listen' || state.guide) playDrum('guia', time);
  } else if (ev.type === 'end') {
    run.end = time;
    trainer.stop();
  }
}

function startRun(mode) {
  stopGroove();
  if (run) stopRun();
  const ctx = startAudio();
  if (!ctx) return;
  run = {
    mode, beats: beatsPerBar(), bpm: state.bpm, spb: 60 / state.bpm,
    figs: flatten(exercise), expected: [], taps: [], visual: [],
    start: null, end: null,
  };
  renderSheet({});
  active = trainer;
  trainer.start(0.1);
  ticker.start();
  const btn = $(mode === 'play' ? 'play' : 'listen');
  btn.setAttribute('aria-pressed', 'true');
  btn.textContent = '■ Detener';
  $('pad').classList.toggle('armed', mode === 'play');
  $('pad').focus({ preventScroll: true });
  $('result').innerHTML = mode === 'play'
    ? '<p class="muted">Escucha la cuenta y empieza a tocar en el 1 del compás siguiente.</p>'
    : '<p class="muted">Escucha el ritmo mientras sigues la partitura con la vista.</p>';
  requestAnimationFrame(draw);
}

function stopRun() {
  trainer.stop();
  ticker.stop();
  active = null;
  run = null;
  for (const id of ['play', 'listen']) $(id).setAttribute('aria-pressed', 'false');
  $('play').textContent = '● Tocar';
  $('listen').textContent = '▶ Escuchar';
  $('pad').classList.remove('armed');
  $('pad-text').textContent = 'Toca aquí';
  $('sheet').querySelectorAll('.playhead').forEach((ph) => { ph.style.visibility = 'hidden'; });
}

function finishRun() {
  const r = run;
  stopRun();
  if (r.mode !== 'play') {
    if (lastResult) showResult(lastResult); else showIdleHelp();
    return;
  }
  const taps = r.taps.filter((t) => t >= r.start - 0.3 && t <= r.end + 0.3);
  const matched = matchTaps(r.expected, taps);
  const summary = summarize(matched);
  const toBeats = (t) => (t - r.start) / r.spb;
  renderSheet({
    results: matched.notes,
    taps: [
      ...matched.notes.filter((n) => n.tap !== null).map((n) => ({ beats: toBeats(n.tap), grade: n.grade })),
      ...matched.extras.map((t) => ({ beats: toBeats(t), grade: 'extra' })),
    ],
  });
  const prev = state.best[state.level];
  const isBest = prev == null || summary.score > prev;
  if (isBest) state.best[state.level] = summary.score;
  save();
  renderBest();
  lastResult = { summary, isBest };
  showResult(lastResult);
}

function verdict(score) {
  if (score >= 95) return '¡Impecable!';
  if (score >= 85) return '¡Muy bien!';
  if (score >= 70) return 'Bien, sigue así.';
  if (score >= 50) return 'Vas por buen camino.';
  return 'Prueba más lento.';
}

function showResult({ summary, isBest }) {
  const { score, counts, meanError, tendency } = summary;
  const ms = Math.round(Math.abs(meanError) * 1000);
  const tips = [];
  if (tendency === 'adelantado') tips.push(`En promedio te adelantas ${ms} ms: espera el pulso, no lo persigas.`);
  else if (tendency === 'atrasado') tips.push(`En promedio te atrasas ${ms} ms. Si te pasa siempre, prueba la compensación de latencia.`);
  else if (counts.perfecto + counts.bien + counts.cerca) tips.push('Tu tiempo promedio está centrado en el pulso.');
  if (counts.fallo) tips.push('Para las notas que faltaron, activa "Escuchar el ritmo mientras tocas" o cuenta en voz alta.');
  if (counts.extra) tips.push('Los toques de más cuentan en contra: en los silencios, sigue contando sin tocar.');
  if (score >= 90) tips.push(state.level < 4 ? 'Prueba otro ritmo, sube el tempo o pasa al siguiente nivel.' : 'Sube el tempo de a 5 BPM para seguir el desafío.');
  const item = (cls, name, n) => `<li class="c-${cls}"><span class="dot"></span>${name} <b>${n}</b></li>`;
  $('result').innerHTML = `
    <div class="result-head">
      <span class="big-score" data-band="${score >= 85 ? 'hi' : score >= 60 ? 'mid' : 'lo'}">${score}%</span>
      <span class="verdict">${verdict(score)}${isBest ? ' <span class="badge">Nuevo récord</span>' : ''}</span>
    </div>
    <ul class="counts">
      ${item('perfecto', 'Perfectas', counts.perfecto)}${item('bien', 'Bien', counts.bien)}${item('cerca', 'Cerca', counts.cerca)}
      ${item('fallo', 'Faltaron', counts.fallo)}${item('extra', 'De más', counts.extra)}
    </ul>
    <ul class="tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>
    <p class="muted small">Las marcas bajo la línea muestran cuándo tocaste: a la izquierda de la nota es antes, a la derecha es después.</p>`;
}

function registerTap(timeStamp) {
  if (!run || run.mode !== 'play') return;
  if (state.tapSound) playDrum('toque', audioContext().currentTime, 0.8);
  run.taps.push(heardTimeAt(timeStamp) - state.latency / 1000);
  const pad = $('pad');
  pad.classList.remove('hit');
  void pad.offsetWidth; // reinicia la animación
  pad.classList.add('hit');
}

// Cursor sobre la partitura y cuenta regresiva, sincronizados con lo que se oye.
function draw() {
  if (!run) return;
  const heard = heardNow();
  while (run.visual.length && run.visual[0].time <= heard) {
    const v = run.visual.shift();
    $('pad-text').textContent = v.count === run.beats ? `${v.count}… ¡ya!` : `${v.count}…`;
  }
  if (run.start !== null && heard >= run.start) {
    const pos = (heard - run.start) / run.spb;
    const total = exercise.length * run.beats;
    const m = Math.min(exercise.length - 1, Math.floor(pos / run.beats));
    $('sheet').querySelectorAll('.playhead').forEach((ph, i) => {
      const on = i === m && pos <= total;
      ph.style.visibility = on ? 'visible' : 'hidden';
      if (on) ph.setAttribute('transform', `translate(${lines[m].xOf(Math.min(pos - m * run.beats, run.beats - 0.001)) - 6} 0)`);
    });
    if (pos <= total) $('pad-text').textContent = run.mode === 'play' ? 'Toca aquí' : 'Escucha';
  }
  requestAnimationFrame(draw);
}

// ---------- Controles ----------
$('new').addEventListener('click', newExercise);
$('play').addEventListener('click', () => (run?.mode === 'play' ? stopRun() : startRun('play')));
$('listen').addEventListener('click', () => (run?.mode === 'listen' ? stopRun() : startRun('listen')));
$('pad').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (run?.mode === 'play') registerTap(e.timeStamp);
});
// Con el pad enfocado, Enter también cuenta como toque.
$('pad').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (!e.repeat && run?.mode === 'play') registerTap(e.timeStamp);
});

$('bpm-slider').addEventListener('input', (e) => setBpm(e.target.value));
$('bpm').addEventListener('change', (e) => setBpm(e.target.value));

function bindCheck(id, key, onChange) {
  const el = $(id);
  el.checked = state[key];
  el.addEventListener('change', () => {
    state[key] = el.checked;
    save();
    onChange?.();
  });
}
bindCheck('opt-count', 'count', () => renderSheet());
bindCheck('opt-click', 'click');
bindCheck('opt-guide', 'guide');
bindCheck('opt-tapsound', 'tapSound');
$('latency').value = state.latency;
$('latency').addEventListener('change', (e) => {
  state.latency = Math.min(300, Math.max(-300, Math.round(Number(e.target.value)) || 0));
  e.target.value = state.latency;
  save();
});

// =====================================================================
// Secuenciador de grooves
// =====================================================================
let grooveVisual = [];
let grooveOn = false;

const groove = new Scheduler({
  now: () => audioContext().currentTime,
  getBpm: () => g.bpm,
  getMeasure: () => grooveEvents(g.pattern, findGrid(g.grid), { swing: g.swing, muted: g.muted }),
  onEvent(ev, time) {
    for (const h of ev.hits) playDrum(h.track, time, h.accent ? 1 : 0.55);
    grooveVisual.push({ time, step: ev.step });
  },
});

function stepLabel(step, sub) {
  const beat = Math.floor(step / sub);
  const pos = step % sub;
  if (pos === 0) return String(beat + 1);
  return sub === 3 ? ['', 'la', 'li'][pos] : ['', 'e', 'y', 'a'][pos];
}

const STEP_NAMES = ['vacío', 'golpe', 'acento'];
const stepAria = (t, i, sub) => `${t.name}, ${stepLabel(i, sub)} (paso ${i + 1}): ${STEP_NAMES[g.pattern[t.id][i]]}`;

function renderGrid() {
  const grid = findGrid(g.grid);
  const steps = grid.beats * grid.sub;
  const box = $('grid');
  box.style.setProperty('--steps', steps);
  box.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'grid-row head';
  head.setAttribute('role', 'row');
  head.innerHTML = '<span class="track-name" role="columnheader"></span>' + Array.from({ length: steps }, (_, i) =>
    `<span class="step-label${i % grid.sub === 0 ? ' on-beat' : ''}" role="columnheader">${stepLabel(i, grid.sub)}</span>`).join('');
  box.appendChild(head);
  for (const t of TRACKS) {
    const row = document.createElement('div');
    row.className = 'grid-row';
    row.setAttribute('role', 'row');
    const muted = g.muted.includes(t.id);
    row.classList.toggle('muted-row', muted);
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'track-name';
    name.textContent = t.name;
    name.setAttribute('aria-pressed', String(muted));
    name.title = muted ? 'Activar pista' : 'Silenciar pista';
    name.addEventListener('click', () => {
      g.muted = muted ? g.muted.filter((x) => x !== t.id) : [...g.muted, t.id];
      save();
      renderGrid();
    });
    row.appendChild(name);
    for (let i = 0; i < steps; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step';
      b.dataset.step = i;
      b.dataset.v = g.pattern[t.id][i];
      if (Math.floor(i / grid.sub) % 2 === 0) b.classList.add('alt');
      if (i % grid.sub === 0) b.classList.add('on-beat');
      b.setAttribute('role', 'gridcell');
      b.setAttribute('aria-label', stepAria(t, i, grid.sub));
      b.addEventListener('click', () => {
        const v = nextStep(g.pattern[t.id][i]);
        g.pattern[t.id][i] = v;
        b.dataset.v = v;
        b.setAttribute('aria-label', stepAria(t, i, grid.sub));
        if (v && !grooveOn && startAudio()) playDrum(t.id, audioContext().currentTime, v === 2 ? 1 : 0.55);
        if (g.preset) {
          g.preset = null;
          renderPresets();
        }
        save();
      });
      row.appendChild(b);
    }
    box.appendChild(row);
  }
}

function renderPresets() {
  const box = $('presets');
  box.innerHTML = '';
  const names = { 1: 'Nivel 1 · Base', 2: 'Nivel 2 · Síncopa', 3: 'Nivel 3 · Avanzado' };
  for (const level of [1, 2, 3]) {
    const h = document.createElement('h3');
    h.textContent = names[level];
    box.appendChild(h);
    const wrap = document.createElement('div');
    wrap.className = 'chips';
    for (const p of PRESETS.filter((x) => x.level === level)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.name;
      b.setAttribute('aria-pressed', String(g.preset === p.id));
      b.addEventListener('click', () => loadPreset(p));
      wrap.appendChild(b);
    }
    box.appendChild(wrap);
  }
  const p = g.preset && findPreset(g.preset);
  $('g-info').textContent = p ? `${p.name}: ${p.info}` : 'Patrón propio. Elige un groove de la lista para cargar un ejemplo.';
}

function loadPreset(p) {
  g.preset = p.id;
  g.grid = p.grid;
  g.pattern = presetPattern(p);
  g.muted = [];
  g.swing = 50;
  setGrooveBpm(p.bpm);
  syncGrooveControls();
  save();
  renderPresets();
  renderGrid();
}

function setGrooveBpm(v) {
  g.bpm = clamp(v, GBPM);
  $('g-bpm').value = g.bpm;
  $('g-bpm-slider').value = g.bpm;
  save();
}

function syncGrooveControls() {
  $('g-grid').value = g.grid;
  const sub = findGrid(g.grid).sub;
  $('g-swing').disabled = sub !== 4;
  $('g-swing').value = g.swing;
  $('g-swing-val').textContent = sub !== 4 ? 'ya es ternario' : g.swing <= 50 ? 'recto' : `${g.swing}%`;
}

function startGroove() {
  if (run) stopRun();
  const ctx = startAudio();
  if (!ctx) return;
  grooveOn = true;
  grooveVisual = [];
  active = groove;
  groove.start();
  ticker.start();
  $('g-play').setAttribute('aria-pressed', 'true');
  $('g-play').textContent = '■ Detener';
  requestAnimationFrame(drawGroove);
}

function stopGroove() {
  if (!grooveOn) return;
  grooveOn = false;
  groove.stop();
  ticker.stop();
  active = null;
  $('g-play').setAttribute('aria-pressed', 'false');
  $('g-play').textContent = '▶ Iniciar';
  document.querySelectorAll('.step.now').forEach((el) => el.classList.remove('now'));
}

function drawGroove() {
  if (!grooveOn) return;
  const heard = heardNow();
  let ev = null;
  while (grooveVisual.length && grooveVisual[0].time <= heard) ev = grooveVisual.shift();
  if (ev) {
    document.querySelectorAll('.step.now').forEach((el) => el.classList.remove('now'));
    document.querySelectorAll(`.step[data-step="${ev.step}"]`).forEach((el) => el.classList.add('now'));
  }
  requestAnimationFrame(drawGroove);
}

for (const gr of GRIDS) $('g-grid').add(new Option(gr.name, gr.id));
$('g-grid').addEventListener('change', (e) => {
  g.grid = e.target.value;
  const grid = findGrid(g.grid);
  g.pattern = resizePattern(g.pattern, grid.beats * grid.sub);
  g.preset = null;
  syncGrooveControls();
  save();
  renderPresets();
  renderGrid();
});
$('g-swing').addEventListener('input', (e) => {
  g.swing = Number(e.target.value);
  syncGrooveControls();
  save();
});
$('g-clear').addEventListener('click', () => {
  const grid = findGrid(g.grid);
  g.pattern = emptyPattern(grid.beats * grid.sub);
  g.preset = null;
  save();
  renderPresets();
  renderGrid();
});
$('g-play').addEventListener('click', () => (grooveOn ? stopGroove() : startGroove()));
$('g-bpm-slider').addEventListener('input', (e) => setGrooveBpm(e.target.value));
$('g-bpm').addEventListener('change', (e) => setGrooveBpm(e.target.value));

// =====================================================================
// Pestañas y teclado
// =====================================================================
function showTab(tab) {
  state.tab = tab;
  save();
  if (run) stopRun();
  stopGroove();
  for (const [id, panel, name] of [['tab-read', 'panel-read', 'read'], ['tab-groove', 'panel-groove', 'groove']]) {
    const on = tab === name;
    $(id).setAttribute('aria-selected', String(on));
    $(id).setAttribute('aria-pressed', String(on));
    $(panel).hidden = !on;
  }
}
$('tab-read').addEventListener('click', () => showTab('read'));
$('tab-groove').addEventListener('click', () => showTab('groove'));

// Barra espaciadora: tocar (o empezar) en la lectura; iniciar/detener en el secuenciador.
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target.tagName;
  if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && !['range', 'checkbox'].includes(e.target.type))) return;
  e.preventDefault();
  // Quita el foco del botón para que la barra no lo active además al soltarla.
  if (tag === 'BUTTON' && e.target.id !== 'pad') e.target.blur();
  if (e.repeat) return;
  if (state.tab === 'groove') {
    if (grooveOn) stopGroove(); else startGroove();
  } else if (run?.mode === 'play') {
    registerTap(e.timeStamp);
  } else if (!run) {
    startRun('play');
  }
});

// ---------- Inicio ----------
setBpm(state.bpm);
renderLevels();
renderOptions();
renderSheet({});
showIdleHelp();
setGrooveBpm(g.bpm);
syncGrooveControls();
renderPresets();
renderGrid();
showTab(state.tab);
