// Interfaz del metrónomo. La lógica rítmica está en ../assets/rhythm/.
import {
  METERS, SUBDIVISIONS, findMeter, findSubdivision, defaultAccents, nextLevel,
  buildMeasure, clampBpm, tempoMarking, isMutedBar, rampedBpm, formatTime, TapTempo,
} from '../assets/rhythm/rhythm.js';
import { Scheduler, createTicker } from '../assets/rhythm/scheduler.js';
import { ensureAudio, audioContext, playClick, setVolume, SOUNDS } from '../assets/rhythm/clicks.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'musictools.metronome';

const LEVEL_NAMES = { fuerte: 'fuerte', medio: 'medio', debil: 'débil', silencio: 'silencio' };
const LEVEL_DOTS = { fuerte: 3, medio: 2, debil: 1, silencio: 0 };

// ---------- Estado ----------
const state = {
  bpm: 100,
  meter: '4/4',
  accents: null,
  sub: '1',
  sound: 'beep',
  volume: 0.8,
  goal: 0,
  silentOn: false,
  silentPlay: 2,
  silentMute: 1,
  rampOn: false,
  rampStep: 2,
  rampEvery: 4,
  rampMax: 140,
};

try {
  Object.assign(state, JSON.parse(localStorage.getItem(STORE_KEY) || '{}'));
} catch { /* preferencias dañadas: se usan las de fábrica */ }
if (!Array.isArray(state.accents) || state.accents.length !== findMeter(state.meter).beats) {
  state.accents = defaultAccents(findMeter(state.meter));
}

const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));

let playing = false;
let currentBpm = state.bpm; // tempo que suena ahora (difiere de state.bpm si hay aumento progresivo)
let elapsed = 0; // segundos de práctica
let lastClock = null;
let visualQueue = [];

// ---------- Tempo ----------
function bpmForBar(bar) {
  if (!state.rampOn) return state.bpm;
  return rampedBpm(state.bpm, bar, state.rampStep, state.rampEvery, Math.max(state.rampMax, state.bpm));
}

function setBpm(value, { fromSlider = false } = {}) {
  state.bpm = clampBpm(value);
  if (!fromSlider) $('bpm-slider').value = state.bpm;
  if (!playing || !state.rampOn) showBpm(state.bpm);
  save();
}

function showBpm(bpm) {
  currentBpm = bpm;
  if (document.activeElement !== $('bpm-input')) $('bpm-input').value = bpm;
  $('marking').textContent = tempoMarking(bpm);
  if (!playing || !state.rampOn) $('bpm-slider').value = bpm;
}

// ---------- Pulsos ----------
function renderBeats() {
  const box = $('beats');
  const sub = findSubdivision(state.sub);
  box.classList.toggle('many', state.accents.length > 7);
  box.classList.toggle('has-subs', sub.offsets.length > 1);
  box.innerHTML = '';
  state.accents.forEach((level, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'beat';
    b.dataset.level = level;
    b.dataset.beat = i;
    b.setAttribute('aria-label', `Pulso ${i + 1}: ${LEVEL_NAMES[level]}`);
    b.innerHTML = `${i + 1}<span class="lvl">${'<i></i>'.repeat(LEVEL_DOTS[level])}</span>` +
      (sub.offsets.length > 1 ? `<span class="subs">${'<i></i>'.repeat(sub.offsets.length)}</span>` : '');
    b.addEventListener('click', () => {
      state.accents[i] = nextLevel(state.accents[i]);
      save();
      renderBeats();
    });
    box.appendChild(b);
  });
}

function renderMeters() {
  const box = $('meters');
  box.innerHTML = '';
  for (const m of METERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m.id;
    b.setAttribute('aria-pressed', String(m.id === state.meter));
    b.addEventListener('click', () => {
      state.meter = m.id;
      state.accents = defaultAccents(m);
      save();
      renderMeters();
      renderBeats();
    });
    box.appendChild(b);
  }
  const m = findMeter(state.meter);
  const figure = m.unit === 4 ? 'negra' : 'corchea';
  const groups = m.groups.length > 1 ? ` Se agrupa como ${m.groups.join(' + ')}.` : '';
  $('meter-help').textContent = `${m.beats} pulsos de ${figure} por compás.${groups} El BPM cuenta ${figure}s por minuto.`;
}

function renderSubdivisions() {
  const box = $('subdivisions');
  box.innerHTML = '';
  for (const s of SUBDIVISIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="sym" aria-hidden="true">${s.symbol}</span>${s.name}`;
    b.setAttribute('aria-pressed', String(s.id === state.sub));
    b.addEventListener('click', () => {
      state.sub = s.id;
      save();
      renderSubdivisions();
      renderBeats();
    });
    box.appendChild(b);
  }
}

// ---------- Motor ----------
const scheduler = new Scheduler({
  now: () => audioContext().currentTime,
  getBpm: bpmForBar,
  getMeasure: () => ({
    events: buildMeasure(state.accents, findSubdivision(state.sub)),
    length: state.accents.length,
  }),
  onEvent(ev, time, bar) {
    const muted = state.silentOn && isMutedBar(bar, state.silentPlay, state.silentMute);
    if (!muted && ev.level !== 'silencio') playClick(ev.level, time, state.sound);
    visualQueue.push({ ...ev, time, bar, muted, bpm: bpmForBar(bar) });
  },
});

const ticker = createTicker(() => {
  scheduler.tick();
  updateTimer();
});

function start() {
  const ctx = ensureAudio();
  if (!ctx) {
    $('timer-msg').textContent = 'Tu navegador no permite reproducir audio con Web Audio.';
    return;
  }
  setVolume(state.volume);
  playing = true;
  visualQueue = [];
  lastClock = ctx.currentTime;
  if (state.goal && elapsed >= state.goal * 60) resetTimer();
  scheduler.start();
  ticker.start();
  $('play').setAttribute('aria-pressed', 'true');
  $('play').textContent = '■ Detener';
  requestAnimationFrame(draw);
}

function stop() {
  playing = false;
  scheduler.stop();
  ticker.stop();
  visualQueue = [];
  $('play').setAttribute('aria-pressed', 'false');
  $('play').textContent = '▶ Iniciar';
  document.querySelectorAll('.beat.on, .subs i.on').forEach((el) => el.classList.remove('on'));
  document.querySelectorAll('.beat.mute-bar').forEach((el) => el.classList.remove('mute-bar'));
  showBpm(state.bpm);
}

const toggle = () => (playing ? stop() : start());

// Dibuja cada pulso cuando realmente suena (reloj de audio + latencia de salida).
function draw() {
  if (!playing) return;
  const ctx = audioContext();
  const heard = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  let ev = null;
  while (visualQueue.length && visualQueue[0].time <= heard) ev = visualQueue.shift();
  if (ev) {
    const beats = $('beats').children;
    if (ev.sub === 0) {
      for (const b of beats) {
        b.classList.toggle('on', Number(b.dataset.beat) === ev.beat);
        b.classList.toggle('mute-bar', ev.muted);
      }
      $('bar-count').textContent = `Compás ${ev.bar + 1}${ev.muted ? ' · silencio' : ''}`;
      if (ev.bpm !== currentBpm) showBpm(ev.bpm);
    }
    document.querySelectorAll('.subs i.on').forEach((el) => el.classList.remove('on'));
    const dot = beats[ev.beat]?.querySelector(`.subs i:nth-child(${ev.sub + 1})`);
    if (dot) dot.classList.add('on');
  }
  requestAnimationFrame(draw);
}

// ---------- Temporizador de práctica ----------
function updateTimer() {
  if (!playing) return;
  const now = audioContext().currentTime;
  elapsed += now - lastClock;
  lastClock = now;
  renderTimer();
  if (state.goal && elapsed >= state.goal * 60) {
    stop();
    $('timer-msg').textContent = `¡Meta cumplida! Practicaste ${formatTime(elapsed)}.`;
  }
}

function renderTimer() {
  const goal = state.goal * 60;
  const done = goal > 0 && elapsed >= goal;
  $('timer-readout').textContent = goal
    ? `${formatTime(Math.min(elapsed, goal))} / ${formatTime(goal)}`
    : formatTime(elapsed);
  $('timer-bar').style.width = goal ? `${Math.min(100, (elapsed / goal) * 100)}%` : '0';
  $('timer-readout').parentElement.classList.toggle('done', done);
}

function resetTimer() {
  elapsed = 0;
  if (playing) lastClock = audioContext().currentTime;
  $('timer-msg').textContent = 'El tiempo corre solo mientras suena el metrónomo.';
  renderTimer();
}

// ---------- Controles ----------
function bindNumber(id, key, min, max, onChange) {
  const el = $(id);
  el.value = state[key];
  el.addEventListener('change', () => {
    const n = Math.round(Number(el.value));
    state[key] = Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
    el.value = state[key];
    save();
    onChange?.();
  });
}

function bindToggle(id, key, fieldsetEl) {
  const el = $(id);
  el.checked = state[key];
  const sync = () => { fieldsetEl.disabled = !el.checked; };
  sync();
  el.addEventListener('change', () => {
    state[key] = el.checked;
    sync();
    save();
  });
}

$('bpm-slider').addEventListener('input', (e) => setBpm(e.target.value, { fromSlider: true }));
$('bpm-input').addEventListener('change', (e) => setBpm(e.target.value));
$('bpm-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.target.blur();
});
$('bpm-input').addEventListener('blur', () => { $('bpm-input').value = currentBpm; });
$('bpm-down').addEventListener('click', () => setBpm(state.bpm - 1));
$('bpm-up').addEventListener('click', () => setBpm(state.bpm + 1));
$('play').addEventListener('click', toggle);

const tapper = new TapTempo();
function tap() {
  const bpm = tapper.tap(performance.now());
  if (bpm) setBpm(bpm);
}
$('tap').addEventListener('click', tap);

$('reset-accents').addEventListener('click', () => {
  state.accents = defaultAccents(findMeter(state.meter));
  save();
  renderBeats();
});

const soundSel = $('sound');
for (const s of SOUNDS) soundSel.add(new Option(s.name, s.id));
soundSel.value = state.sound;
soundSel.addEventListener('change', () => {
  state.sound = soundSel.value;
  save();
});

$('volume').value = state.volume;
$('volume').addEventListener('input', (e) => {
  state.volume = Number(e.target.value);
  setVolume(state.volume);
  save();
});

$('timer-goal').value = String(state.goal);
$('timer-goal').addEventListener('change', (e) => {
  state.goal = Number(e.target.value);
  save();
  renderTimer();
});
$('timer-reset').addEventListener('click', resetTimer);

bindToggle('silent-on', 'silentOn', $('silent-on').closest('fieldset'));
bindNumber('silent-play', 'silentPlay', 1, 16);
bindNumber('silent-mute', 'silentMute', 1, 16);
bindToggle('ramp-on', 'rampOn', $('ramp-on').closest('fieldset'));
bindNumber('ramp-step', 'rampStep', 1, 20);
bindNumber('ramp-every', 'rampEvery', 1, 64);
bindNumber('ramp-max', 'rampMax', 20, 300);

// Atajos de teclado (no actúan mientras se escribe en un campo).
document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (tag === 'SELECT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' && tag !== 'BUTTON') {
    e.preventDefault();
    toggle();
  } else if (e.key === 't' || e.key === 'T') {
    tap();
  } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.type !== 'range') {
    e.preventDefault();
    setBpm(state.bpm + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1));
  }
});

// ---------- Inicio ----------
setBpm(state.bpm);
renderMeters();
renderSubdivisions();
renderBeats();
renderTimer();
