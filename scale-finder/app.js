// Interfaz del buscador de escalas. La lógica está en finder.js; el sonido viene de las otras herramientas.
import * as S from './finder.js';
import { chromaticNote, positions, fretX, INLAYS, isDoubleInlay, findTuning } from '../fretboard/fretboard.js';
import { playNotes, playSequence } from '../chord-wheel/audio.js';
import { playNote as pluck } from '../fretboard/audio.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const STORE = 'scaleFinder';

// ---------- Estado ----------
const saved = (() => {
  try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; }
})();
const state = {
  latin: !!saved.latin,
  instrument: saved.instrument === 'guitar' ? 'guitar' : 'piano',
  tmode: ['auto', 'notes', 'chords'].includes(saved.tmode) ? saved.tmode : 'auto',
  partial: !!saved.partial,
  tonic: Number.isInteger(saved.tonic) ? saved.tonic : null,
  order: Array.isArray(saved.order) ? saved.order.filter((p) => Number.isInteger(p) && p >= 0 && p < 12) : [],
  text: typeof saved.text === 'string' ? saved.text : '',
  // De la sesión
  chords: [],
  spellings: new Map(),
  selectedId: null,
  showAll: false,
  results: [],
};

function save() {
  const { latin, instrument, tmode, partial, tonic, order, text } = state;
  try { localStorage.setItem(STORE, JSON.stringify({ latin, instrument, tmode, partial, tonic, order, text })); } catch { /* sin almacenamiento */ }
}

// ---------- Nombres ----------
const nn = (n, latin = state.latin) => S.noteName(n, latin);
const selected = () => state.results.find((r) => r.id === state.selectedId) || null;

// Nombre de una clase de altura: según la escala elegida, o como la escribiste, o con sostenidos.
function pcName(p, latin = state.latin) {
  const r = selected();
  const d = r && r.spelled.find((x) => x.pc === p);
  if (d) return nn(d.note, latin);
  const u = state.spellings.get(p);
  return nn(u || chromaticNote(p, false), latin);
}

function scaleTitle(r, latin = state.latin) {
  return `${nn(r.root, latin)} ${r.scale.name.charAt(0).toLowerCase()}${r.scale.name.slice(1)}`;
}

// ---------- Búsqueda ----------
function search() {
  const first = state.order.length ? state.order[0] : null;
  state.results = S.findScales(state.order, {
    tonic: state.tonic,
    chords: state.chords,
    first: state.chords.length ? null : first,
    spellings: state.spellings,
    maxMissing: state.partial ? 1 : 0,
  });
  if (!state.results.some((r) => r.id === state.selectedId)) {
    const full = state.results.find((r) => !r.missing.length);
    state.selectedId = (full || state.results[0])?.id ?? null;
  }
}

function update() {
  search();
  save();
  render();
}

// Alternar una nota desde el teclado, el mástil o los botones. Deja de lado los acordes escritos.
function toggle(p) {
  const i = state.order.indexOf(p);
  if (i >= 0) state.order.splice(i, 1);
  else state.order.push(p);
  // Al tocar notas a mano, el texto escrito deja de describir la selección.
  state.chords = [];
  state.text = '';
  $('text').value = '';
  $('parse').textContent = '';
  update();
}

function applyText() {
  state.text = $('text').value;
  const parsed = S.parseInput(state.text, state.tmode);
  state.order = parsed.pcs;
  state.chords = parsed.chords;
  state.spellings = new Map();
  for (const n of parsed.notes) state.spellings.set(n.pc, n.note);
  for (const c of parsed.chords) if (!state.spellings.has(S.pc(c.root))) state.spellings.set(S.pc(c.root), c.root);
  state.showAll = false;
  state.selectedId = null;
  renderParse(parsed);
  update();
}

function renderParse(parsed) {
  const out = $('parse');
  if (!state.text.trim()) { out.textContent = ''; return; }
  const parts = [];
  if (parsed.notes.length) parts.push(`Notas: ${parsed.notes.map((n) => nn(n.note)).join(' ')}`);
  if (parsed.chords.length) {
    parts.push(`Acordes: ${parsed.chords.map((c) => `${nn(c.root)}${c.suffix}${c.bass ? '/' + nn(c.bass) : ''} (${c.pcs.map((p) => pcName(p)).join(' ')})`).join(' · ')}`);
  }
  if (parsed.invalid.length) parts.push(`No reconozco: ${parsed.invalid.join(', ')}`);
  out.textContent = parts.join('. ') + (parts.length ? '.' : '');
}

// ---------- Teclado ----------
const PIANO_LOW = 60; // C4
const PIANO_KEYS = 24;
const WHITE = [0, 2, 4, 5, 7, 9, 11];

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function keyClass(p) {
  const r = selected();
  const chosen = state.order.includes(p);
  const inScale = r && r.spelled.some((d) => d.pc === p);
  const cls = [];
  if (chosen) cls.push('chosen');
  else if (inScale) cls.push('in-scale');
  if (r && r.rootPc === p) cls.push('is-root');
  if (r && chosen && !inScale) cls.push('outside');
  return cls.join(' ');
}

function renderPiano() {
  const svg = $('piano');
  const ww = 34;
  const wh = 132;
  const bw = 22;
  const bh = 84;
  const whites = [];
  const blacks = [];
  let x = 0;
  for (let m = PIANO_LOW; m < PIANO_LOW + PIANO_KEYS; m++) {
    const p = m % 12;
    if (WHITE.includes(p)) { whites.push({ m, p, x }); x += ww; } else blacks.push({ m, p, x: x - bw / 2 });
  }
  svg.setAttribute('viewBox', `0 0 ${x + 2} ${wh + 2}`);
  svg.replaceChildren();
  const r = selected();
  const inScale = (p) => !!r && r.spelled.some((d) => d.pc === p);
  const label = (k, cx, y, black) => {
    const chosen = state.order.includes(k.p);
    const show = chosen || inScale(k.p);
    if (!show && k.p !== 0) return;
    const cls = `key-label${chosen ? ' on-chosen' : black ? ' on-black' : ''}${show ? '' : ' faint'}`;
    const t = el('text', { class: cls, x: cx, y }, svg);
    t.textContent = show ? pcName(k.p) : pcName(k.p) + Math.floor(k.m / 12 - 1);
  };
  // Marca de las notas de la escala elegida que no tocaste.
  const marker = (k, cx, y) => {
    if (inScale(k.p) && !state.order.includes(k.p)) el('circle', { class: 'marker', cx, cy: y, r: 5 }, svg);
  };
  for (const k of whites) {
    el('rect', { class: `key white ${keyClass(k.p)}`, x: k.x + 1, y: 1, width: ww, height: wh, rx: 4, 'data-midi': k.m }, svg);
  }
  for (const k of whites) {
    label(k, k.x + 1 + ww / 2, wh - 12, false);
    marker(k, k.x + 1 + ww / 2, wh - 34);
  }
  for (const k of blacks) {
    el('rect', { class: `key black ${keyClass(k.p)}`, x: k.x + 1, y: 1, width: bw, height: bh, rx: 3, 'data-midi': k.m }, svg);
    if (state.order.includes(k.p) || inScale(k.p)) label(k, k.x + 1 + bw / 2, bh - 12, true);
    marker(k, k.x + 1 + bw / 2, bh - 32);
  }
}

// ---------- Mástil ----------
const STD = findTuning('standard').strings;
const FRETS = 12;
const G = { lm: 28, open: 40, cell: 56, top: 18, sp: 28, bottom: 28 };

function renderGuitar() {
  const svg = $('guitar');
  const n = STD.length;
  const nutX = G.lm + G.open;
  const boardW = G.cell * FRETS;
  const W = nutX + boardW + 12;
  const H = G.top + (n - 1) * G.sp + G.bottom;
  const wire = (f) => nutX + boardW * fretX(f, FRETS);
  const cx = (f) => (f === 0 ? nutX - G.open / 2 : (wire(f - 1) + wire(f)) / 2);
  const y = (s) => G.top + (n - 1 - s) * G.sp;
  const yTop = y(n - 1) - G.sp / 2;
  const yBot = y(0) + G.sp / 2;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.minWidth = `${Math.round(W * 0.7)}px`;
  svg.replaceChildren();

  el('rect', { class: 'fb-wood', x: nutX, y: yTop, width: boardW, height: yBot - yTop, rx: 4 }, svg);
  const midY = (y(0) + y(n - 1)) / 2;
  for (const f of INLAYS) {
    if (f > FRETS) continue;
    const ys = isDoubleInlay(f) ? [midY - G.sp, midY + G.sp] : [midY];
    for (const yy of ys) el('circle', { class: 'fb-inlay', cx: cx(f), cy: yy, r: 5 }, svg);
  }
  for (let f = 1; f <= FRETS; f++) {
    el('line', { class: 'fb-wire', x1: wire(f), x2: wire(f), y1: yTop, y2: yBot }, svg);
    const t = el('text', { class: 'fb-num', x: cx(f), y: yBot + 16 }, svg);
    t.textContent = f;
  }
  el('line', { class: 'fb-nut', x1: nutX, x2: nutX, y1: yTop + 2, y2: yBot - 2 }, svg);
  for (let s = 0; s < n; s++) {
    el('line', { class: 'fb-string', x1: nutX - G.open + 6, x2: wire(FRETS), y1: y(s), y2: y(s), 'stroke-width': 1 + (s < 3 ? 1.2 - s * 0.3 : 0.2) }, svg);
  }
  for (const p of positions(STD, FRETS)) {
    const x1 = p.fret === 0 ? G.lm - 8 : wire(p.fret - 1);
    const x2 = p.fret === 0 ? nutX : wire(p.fret);
    el('rect', { class: 'fb-cell', x: x1, y: y(p.string) - G.sp / 2, width: x2 - x1, height: G.sp, 'data-midi': p.midi }, svg);
    const cls = keyClass(p.pc);
    if (!cls || cls === 'is-root') continue;
    const g = el('g', { class: `dot ${cls}` }, svg);
    el('circle', { cx: cx(p.fret), cy: y(p.string), r: 11 }, g);
    const t = el('text', { x: cx(p.fret), y: y(p.string) + 0.5 }, g);
    t.textContent = pcName(p.pc);
    if (t.textContent.length > 2) t.setAttribute('style', 'font-size: 8.5px');
  }
}

// ---------- Botones de notas y controles ----------
function renderChips() {
  const box = $('chips');
  box.replaceChildren(...[...Array(12).keys()].map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `chip ${keyClass(p)}`;
    b.dataset.pc = p;
    b.setAttribute('aria-pressed', state.order.includes(p));
    const sharp = chromaticNote(p, false);
    const flat = chromaticNote(p, true);
    b.textContent = sharp.a === 0 ? nn(sharp) : `${nn(sharp)}/${nn(flat)}`;
    return b;
  }));
}

function renderControls() {
  for (const [id, attr, value] of [
    ['notation', 'latin', String(state.latin)],
    ['instrument', 'instrument', state.instrument],
    ['text-mode', 'tmode', state.tmode],
  ]) {
    for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
  }
  // En SVG, `hidden` no es una propiedad: hay que poner o quitar el atributo.
  $('piano').toggleAttribute('hidden', state.instrument !== 'piano');
  $('guitar').toggleAttribute('hidden', state.instrument !== 'guitar');
  $('partial').checked = state.partial;
  const sel = $('tonic');
  const opts = [['', 'Cualquiera'], ...[...Array(12).keys()].map((p) => {
    const s = chromaticNote(p, false);
    const f = chromaticNote(p, true);
    return [String(p), s.a === 0 ? nn(s) : `${nn(s)}/${nn(f)}`];
  })];
  sel.replaceChildren(...opts.map(([v, t]) => new Option(t, v)));
  sel.value = state.tonic === null ? '' : String(state.tonic);
  $('play-input').disabled = !state.order.length;
  $('clear').disabled = !state.order.length && !state.text;
}

// ---------- Resultados ----------
const LIMIT = 12;

function resultItem(r) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'result';
  b.setAttribute('role', 'listitem');
  b.dataset.id = r.id;
  b.setAttribute('aria-pressed', String(r.id === state.selectedId));
  const title = document.createElement('span');
  title.className = 'r-title';
  title.textContent = scaleTitle(r);
  const notes = document.createElement('span');
  notes.className = 'r-notes';
  notes.textContent = r.spelled.map((d) => nn(d.note)).join(' ');
  const extra = document.createElement('span');
  extra.className = 'r-extra';
  if (r.missing.length) {
    extra.textContent = `le falta: ${r.missing.map((p) => pcName(p)).join(' ')}`;
    extra.classList.add('missing');
  } else if (r.extra.length) {
    const names = r.extra.map((p) => nn(r.spelled.find((d) => d.pc === p).note));
    extra.textContent = `+ ${names.join(' ')}`;
  } else {
    extra.textContent = 'exactamente tus notas';
  }
  b.append(title, notes, extra);
  return b;
}

function renderResults() {
  const full = state.results.filter((r) => !r.missing.length);
  const part = state.results.filter((r) => r.missing.length);
  const has = state.order.length > 0;
  $('results-empty').hidden = has;
  $('results-empty').textContent = 'Elige al menos una nota en el teclado, en el mástil o con los botones, o escribe notas o acordes.';
  if (has && !full.length) {
    $('results-empty').hidden = false;
    $('results-empty').textContent = state.tonic === null
      ? 'Ninguna de estas escalas contiene todas tus notas. Prueba a quitar una nota o activa «Mostrar escalas a las que les falta una nota».'
      : 'Ninguna escala con esa tónica contiene todas tus notas. Prueba con «Cualquiera».';
  }
  $('results-title').textContent = has
    ? `Escalas que contienen tus notas (${full.length})`
    : 'Escalas que contienen tus notas';
  const shown = state.showAll ? full : full.slice(0, LIMIT);
  $('results').replaceChildren(...shown.map(resultItem));
  $('more').hidden = full.length <= LIMIT;
  $('more').textContent = state.showAll ? 'Ver menos' : `Ver todas (${full.length})`;
  $('partial-wrap').hidden = !state.partial || !part.length;
  $('partial-results').replaceChildren(...part.slice(0, LIMIT).map(resultItem));
}

function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

const KIND = { root: 'root', third: 'third', fifth: 'fifth', seventh: 'seventh', other: 'other' };

function renderDetail() {
  const box = $('detail');
  const r = selected();
  if (!r) { box.hidden = true; return; }
  box.hidden = false;
  const chosen = new Set(state.order);
  const spelled = r.spelled.map((d) => `<li class="${KIND[d.kind]}${chosen.has(d.pc) ? ' chosen' : ''}"><b>${esc(nn(d.note))}</b><span>${esc(d.degree)}</span></li>`).join('');
  const same = S.sameNotes(r, state.results.filter((x) => !x.missing.length));
  const sameAll = same.length ? same : S.sameNotes(r, S.findScales(S.scalePcs(r.rootPc, r.scale), { maxMissing: 0 }));
  const tri = S.triads(r.spelled);
  const chordHits = state.chords.map((c) => ({ c, t: S.chordDegree(c, tri) }));

  let html = `<h2>${esc(scaleTitle(r))}</h2>`;
  html += `<p class="muted small">${esc(scaleTitle(r, !state.latin))}</p>`;
  html += `<ul class="spelled">${spelled}</ul>`;
  html += `<p>${esc(r.scale.info)}</p>`;
  if (r.missing.length) {
    html += `<p class="warn">No contiene ${esc(r.missing.map((p) => pcName(p)).join(', '))}: esa nota quedaría fuera de la escala.</p>`;
  } else if (r.extra.length) {
    html += `<p>Tus notas son ${state.order.length} de sus ${r.spelled.length}. Le faltan por tocar: <b>${esc(r.extra.map((p) => nn(r.spelled.find((d) => d.pc === p).note)).join(' '))}</b>.</p>`;
  } else {
    html += '<p>Tus notas son exactamente las de esta escala.</p>';
  }
  if (sameAll.length) {
    html += `<p class="small"><b>Mismas notas que:</b> ${sameAll.map((x) => esc(scaleTitle(x))).join(' · ')}. Cambia la tónica y cambia el color.</p>`;
  }
  if (tri.length) {
    html += '<h3>Acordes de la escala</h3><ul class="triads">';
    for (const t of tri) {
      const hit = chordHits.some((h) => h.t === t);
      html += `<li${hit ? ' class="hit"' : ''}><span class="roman">${esc(t.roman)}</span><b>${esc(nn(t.root) + t.suffix)}</b></li>`;
    }
    html += '</ul>';
    if (state.chords.length) {
      const outside = chordHits.filter((h) => !h.t).map((h) => h.c);
      html += `<p class="small muted">Resaltados: tus acordes.${outside.length ? ` ${esc(outside.map((c) => nn(c.root) + c.suffix).join(', '))} no ${outside.length > 1 ? 'son tríadas' : 'es una tríada'} de esta escala (o lleva notas extra).` : ''}</p>`;
    }
  }
  html += '<div class="detail-actions">';
  html += '<button class="btn primary" type="button" id="play-scale">▶ Tocar la escala</button>';
  if (tri.length) html += '<button class="btn" type="button" id="play-chords">▶ Tocar los acordes</button>';
  html += `<a class="btn" href="${esc(S.fretboardHref(r))}">Ver en el mástil</a>`;
  const wheel = S.wheelHref(r);
  const wk = S.wheelKey(r);
  if (wheel) html += `<a class="btn" href="${esc(wheel)}">Ver ${esc(nn(wk.root) + (wk.minor ? ' menor' : ' mayor'))} en la rueda</a>`;
  html += '</div>';
  if (wk && wk.parent) html += `<p class="muted small">${esc(scaleTitle(r))} usa las notas de ${esc(nn(wk.root))} mayor, que es la tonalidad que muestra la rueda.</p>`;
  box.innerHTML = html;

  $('play-scale').addEventListener('click', () => {
    playSequence(S.ascendingMidi(r.spelled, 57).map((m) => [m]), { step: 0.34, dur: 0.4, strum: 0 });
  });
  $('play-chords')?.addEventListener('click', () => {
    // Cada tríada apilada en terceras desde su grado, a partir de la raíz más cercana a C3.
    const base = 48 + ((r.rootPc % 12) > 6 ? r.rootPc - 12 : r.rootPc);
    const groups = tri.map((_, i) => {
      const at = (k) => base + r.spelled[(i + k) % 7].semis + ((i + k) >= 7 ? 12 : 0);
      return [at(0), at(2), at(4)];
    });
    playSequence(groups, { step: 0.75, dur: 0.7 });
  });
}

function render() {
  renderControls();
  renderChips();
  if (state.instrument === 'piano') renderPiano(); else renderGuitar();
  renderResults();
  renderDetail();
}

// ---------- Eventos ----------
function onGroup(id, attr, fn) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset[attr] !== undefined) fn(b.dataset[attr]);
  });
}

onGroup('notation', 'latin', (v) => {
  state.latin = v === 'true';
  save();
  render();
  if (state.text.trim()) renderParse(S.parseInput(state.text, state.tmode));
});
onGroup('instrument', 'instrument', (v) => { state.instrument = v; save(); render(); });
onGroup('text-mode', 'tmode', (v) => { state.tmode = v; if (state.text.trim()) applyText(); else { save(); render(); } });

$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-pc]');
  if (!b) return;
  const p = Number(b.dataset.pc);
  playNotes([PIANO_LOW + p], { dur: 0.6 });
  toggle(p);
});

$('piano').addEventListener('pointerdown', (e) => {
  const k = e.target.closest('[data-midi]');
  if (!k) return;
  const m = Number(k.dataset.midi);
  playNotes([m], { dur: 0.7 });
  toggle(m % 12);
});

$('guitar').addEventListener('pointerdown', (e) => {
  const k = e.target.closest('[data-midi]');
  if (!k) return;
  const m = Number(k.dataset.midi);
  pluck(m);
  toggle(m % 12);
});

$('text-form').addEventListener('submit', (e) => { e.preventDefault(); applyText(); });

$('tonic').addEventListener('change', (e) => {
  state.tonic = e.target.value === '' ? null : Number(e.target.value);
  state.selectedId = null;
  update();
});
$('partial').addEventListener('change', (e) => { state.partial = e.target.checked; update(); });

$('play-input').addEventListener('click', () => {
  // Tus notas en orden ascendente desde la primera que elegiste.
  if (!state.order.length) return;
  const start = state.order[0];
  const base = 60 + start - (start > 6 ? 12 : 0);
  const midis = state.order.map((p) => base + ((p - start + 12) % 12)).sort((a, b) => a - b);
  playSequence(midis.map((m) => [m]), { step: 0.34, dur: 0.4, strum: 0 });
  setTimeout(() => playNotes(midis, { dur: 1.4, strum: 0.03 }), midis.length * 340 + 120);
});

$('clear').addEventListener('click', () => {
  state.order = [];
  state.chords = [];
  state.spellings = new Map();
  state.text = '';
  $('text').value = '';
  $('parse').textContent = '';
  state.selectedId = null;
  update();
});

$('more').addEventListener('click', () => { state.showAll = !state.showAll; renderResults(); });

for (const id of ['results', 'partial-results']) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    state.selectedId = b.dataset.id;
    render();
  });
}

// ---------- Inicio ----------
// ?q=Am F C G (o ?q=C E G) llena el texto y busca directamente.
const q = new URLSearchParams(location.search).get('q');
if (q) state.text = q;
$('text').value = state.text;
if (state.text.trim()) applyText();
else update();
