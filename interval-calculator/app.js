// Interfaz de la calculadora de intervalos. La lógica está en intervals.js; el sonido viene de las otras herramientas.
import * as I from './intervals.js';
import { positions, fretX, INLAYS, isDoubleInlay, findTuning } from '../fretboard/fretboard.js';
import { playNotes, playSequence } from '../chord-wheel/audio.js';
import { playNote as pluck, strum, sequence as pluckSequence } from '../fretboard/audio.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const STORE = 'intervalCalculator';
const OCTAVES = [1, 2, 3, 4, 5, 6, 7];
const ACCS = [[-2, '𝄫'], [-1, '♭'], [0, '♮'], [1, '♯'], [2, '𝄪']];
const ACC_LABEL = { '-2': 'doble bemol', '-1': 'bemol', 0: 'natural', 1: 'sostenido', 2: 'doble sostenido' };

// ---------- Estado ----------
const validPitch = (n) => n && Number.isInteger(n.l) && n.l >= 0 && n.l < 7 && Number.isInteger(n.a)
  && Math.abs(n.a) <= 2 && OCTAVES.includes(n.o);
const saved = (() => {
  try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; }
})();
const state = {
  latin: !!saved.latin,
  mode: saved.mode === 'interval' ? 'interval' : 'notes',
  instrument: saved.instrument === 'guitar' ? 'guitar' : 'piano',
  a: validPitch(saved.a) ? saved.a : I.pitch(0, 0, 4),
  b: validPitch(saved.b) ? saved.b : I.pitch(2, 0, 4),
  ivNumber: Number.isInteger(saved.ivNumber) && saved.ivNumber >= 1 && saved.ivNumber <= 15 ? saved.ivNumber : 3,
  ivQuality: typeof saved.ivQuality === 'string' ? saved.ivQuality : 'M',
  dir: saved.dir === 'down' ? 'down' : 'up',
  slot: 'a',
};
if (!I.qualitiesFor(state.ivNumber).includes(state.ivQuality)) state.ivQuality = I.isPerfectClass(state.ivNumber) ? 'P' : 'M';

// ?a=C4&b=E4 abre directamente ese intervalo.
const params = new URLSearchParams(location.search);
const pa = I.parsePitch(params.get('a'));
const pb = I.parsePitch(params.get('b'));
if (validPitch(pa)) state.a = pa;
if (validPitch(pb)) { state.b = pb; state.mode = 'notes'; }

function save() {
  const { latin, mode, instrument, a, b, ivNumber, ivQuality, dir } = state;
  try { localStorage.setItem(STORE, JSON.stringify({ latin, mode, instrument, a, b, ivNumber, ivQuality, dir })); } catch { /* sin almacenamiento */ }
}

// La nota 2 y el intervalo actuales. En modo "Nota + intervalo" la nota 2 se calcula.
function current() {
  if (state.mode === 'interval') {
    const iv = I.makeInterval(state.ivNumber, state.ivQuality);
    const b = iv && I.transpose(state.a, iv, state.dir === 'down');
    if (!b || !validPitch(b)) return { a: state.a, b: null, res: null };
    return { a: state.a, b, res: I.between(state.a, b) };
  }
  return { a: state.a, b: state.b, res: I.between(state.a, state.b) };
}

// ---------- Nombres ----------
const nn = (n, latin = state.latin) => I.noteName(n, latin);
const pn = (n, latin = state.latin) => I.pitchName(n, latin);
const both = (iv) => `${I.abbr(iv)} (${I.abbrIntl(iv)})`;
const semitones = (s) => `${s} ${Math.abs(s) === 1 ? 'semitono' : 'semitonos'}`;
function tones(s) {
  const whole = Math.floor(s / 2);
  const half = s % 2 === 1;
  if (s === 0) return '0 tonos';
  if (whole === 0) return 'medio tono';
  return `${whole}${half ? ' ½' : ''} ${whole === 1 && !half ? 'tono' : 'tonos'}`;
}
function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

// ---------- Cambios ----------
function update() { save(); render(); }

// Fija las dos notas; en modo "Nota + intervalo" convierte la nota 2 en el intervalo correspondiente.
function setPair(a, b) {
  if (!validPitch(a) || !validPitch(b)) return;
  state.a = a;
  if (state.mode === 'interval') {
    const r = I.between(a, b);
    if (!r.quality || r.number > 15) return;
    state.ivNumber = r.number;
    state.ivQuality = r.quality;
    state.dir = r.descending ? 'down' : 'up';
  } else {
    state.b = b;
  }
  update();
}

// Una tecla o un traste: cambia la nota elegida y la escribe de la forma más sencilla.
function pressMidi(midi) {
  const { a, b } = current();
  if (state.mode === 'interval' || state.slot === 'a') {
    const n = I.bestSpelling(midi, state.mode === 'notes' ? b : null, state.a.a < 0);
    if (!validPitch(n)) return;
    state.a = n;
    if (state.mode === 'notes') state.slot = 'b';
  } else {
    const n = I.bestSpelling(midi, a, a.a < 0);
    if (!validPitch(n)) return;
    state.b = n;
  }
  update();
}

// ---------- Sonido ----------
const isGuitar = () => state.instrument === 'guitar';
function playMelodic(m1, m2) {
  if (isGuitar()) pluckSequence([m1, m2], { step: 0.6 });
  else playSequence([[m1], [m2]], { step: 0.6, dur: 0.6, strum: 0 });
}
function playHarmonic(m1, m2) {
  if (isGuitar()) strum([Math.min(m1, m2), Math.max(m1, m2)], { gap: 0.02, dur: 2 });
  else playNotes([m1, m2], { dur: 1.6, strum: 0 });
}
function playOne(m) {
  if (isGuitar()) pluck(m, { dur: 1.2 });
  else playNotes([m], { dur: 0.7 });
}

// ---------- Selectores ----------
function renderPicker(id, n, disabled = false) {
  const box = $(id);
  const l = box.querySelector('select[data-part="l"]');
  const o = box.querySelector('select[data-part="o"]');
  const acc = box.querySelector('[data-part="a"]');
  l.replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map((i) => new Option(nn(I.pitch(i, 0)), String(i))));
  o.replaceChildren(...OCTAVES.map((x) => new Option(String(x), String(x))));
  acc.replaceChildren(...ACCS.map(([v, t]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.acc = v;
    b.textContent = t;
    b.setAttribute('aria-label', ACC_LABEL[v]);
    b.setAttribute('aria-pressed', String(n ? n.a === v : false));
    b.disabled = disabled;
    return b;
  }));
  if (n) { l.value = String(n.l); o.value = String(n.o); }
  l.disabled = disabled;
  o.disabled = disabled;
}

function renderControls() {
  for (const [id, attr, value] of [
    ['notation', 'latin', String(state.latin)],
    ['mode', 'mode', state.mode],
    ['instrument', 'instrument', state.instrument],
    ['slot', 'slot', state.slot],
    ['iv-dir', 'dir', state.dir],
  ]) {
    for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
  }
  const intervalMode = state.mode === 'interval';
  renderPicker('picker-a', state.a);
  $('legend-a').textContent = intervalMode ? 'Nota de partida' : 'Nota 1';
  $('picker-b').hidden = intervalMode;
  $('swap').hidden = intervalMode;
  $('picker-iv').hidden = !intervalMode;
  $('slot').hidden = intervalMode;
  $('slot-label').textContent = intervalMode ? 'Toca una tecla para cambiar la nota de partida' : 'Al tocar una tecla cambias';
  $('picker-a').classList.toggle('active', !intervalMode && state.slot === 'a');
  $('picker-b').classList.toggle('active', !intervalMode && state.slot === 'b');
  if (!intervalMode) renderPicker('picker-b', state.b);

  const num = $('iv-number');
  num.replaceChildren(...Array.from({ length: 15 }, (_, i) => new Option(I.ordinal(i + 1), String(i + 1))));
  num.value = String(state.ivNumber);
  const q = $('iv-quality');
  q.replaceChildren(...I.qualitiesFor(state.ivNumber).map((x) => {
    const name = I.qualityName({ number: state.ivNumber, quality: x });
    return new Option(name.charAt(0).toUpperCase() + name.slice(1), x);
  }));
  q.value = state.ivQuality;
  // En SVG, `hidden` no es una propiedad: hay que poner o quitar el atributo.
  $('piano').toggleAttribute('hidden', state.instrument !== 'piano');
  $('guitar').toggleAttribute('hidden', state.instrument !== 'guitar');
}

// ---------- Teclado ----------
const WHITE = [0, 2, 4, 5, 7, 9, 11];

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function renderPiano(a, b) {
  const svg = $('piano');
  const ma = I.midiOf(a);
  const mb = b ? I.midiOf(b) : ma;
  // Siempre de C3 a B5, y más si alguna nota queda fuera.
  const lo = Math.min(48, Math.floor(Math.min(ma, mb) / 12) * 12);
  const hi = Math.max(84, (Math.floor(Math.max(ma, mb) / 12) + 1) * 12);
  const ww = 26;
  const wh = 120;
  const bw = 16;
  const bh = 76;
  const top = 26;
  const whites = [];
  const blacks = [];
  let x = 0;
  for (let m = lo; m < hi; m++) {
    const p = m % 12;
    if (WHITE.includes(p)) { whites.push({ m, x }); x += ww; } else blacks.push({ m, x: x - bw / 2 });
  }
  svg.setAttribute('viewBox', `0 0 ${x + 2} ${wh + top + 2}`);
  svg.style.minWidth = `${Math.max(560, Math.round(x * 0.62))}px`;
  svg.replaceChildren();
  const [m1, m2] = [Math.min(ma, mb), Math.max(ma, mb)];
  const cls = (m) => {
    if (m === ma) return ' note-a';
    if (b && m === mb) return ' note-b';
    if (b && m > m1 && m < m2) return ' span';
    return '';
  };
  const centers = new Map();
  for (const k of whites) {
    el('rect', { class: `key white${cls(k.m)}`, x: k.x + 1, y: top + 1, width: ww, height: wh, rx: 3, 'data-midi': k.m }, svg);
    centers.set(k.m, k.x + 1 + ww / 2);
  }
  for (const k of blacks) {
    el('rect', { class: `key black${cls(k.m)}`, x: k.x + 1, y: top + 1, width: bw, height: bh, rx: 2, 'data-midi': k.m }, svg);
    centers.set(k.m, k.x + 1 + bw / 2);
  }
  const label = (m, text, black) => {
    const t = el('text', { class: 'key-label on-note', x: centers.get(m), y: top + (black ? bh - 10 : wh - 10) }, svg);
    t.textContent = text;
    if (text.length > 3) t.setAttribute('style', `font-size: ${black ? 8 : 9.5}px`);
  };
  const isBlack = (m) => !WHITE.includes(m % 12);
  // Las C llevan su octava, como referencia.
  for (const k of whites) {
    if (k.m % 12 !== 0 || k.m === ma || (b && k.m === mb)) continue;
    const t = el('text', { class: 'key-label faint', x: centers.get(k.m), y: top + wh - 10 }, svg);
    t.textContent = nn(I.pitch(0)) + (k.m / 12 - 1);
  }
  if (b && ma === mb) label(ma, `${nn(a)}=${nn(b)}`, isBlack(ma));
  else {
    label(ma, nn(a), isBlack(ma));
    if (b) label(mb, nn(b), isBlack(mb));
  }
  // Llave con la distancia en semitonos.
  if (b && m1 !== m2) {
    const x1 = centers.get(m1);
    const x2 = centers.get(m2);
    el('path', { class: 'span-arc', d: `M ${x1} ${top - 2} V ${top - 8} H ${x2} V ${top - 2}` }, svg);
    const t = el('text', { class: 'span-text', x: (x1 + x2) / 2, y: top - 12 }, svg);
    t.textContent = semitones(m2 - m1);
  }
  // En pantallas angostas el teclado se desplaza: centra el intervalo.
  const wrap = svg.parentElement;
  if (wrap.scrollWidth > wrap.clientWidth) {
    const scale = svg.getBoundingClientRect().width / (x + 2);
    const mid = ((centers.get(m1) + centers.get(b ? m2 : m1)) / 2) * scale;
    wrap.scrollLeft = mid - wrap.clientWidth / 2;
  }
}

// ---------- Mástil ----------
const STD = findTuning('standard').strings;
const FRETS = 15;
const G = { lm: 28, open: 40, cell: 52, top: 18, sp: 28, bottom: 28 };
const G_LOW = STD[0];
const G_HIGH = STD[STD.length - 1] + FRETS;

function renderGuitar(a, b) {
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
  const all = positions(STD, FRETS);
  for (const p of all) {
    const x1 = p.fret === 0 ? G.lm - 8 : wire(p.fret - 1);
    const x2 = p.fret === 0 ? nutX : wire(p.fret);
    el('rect', { class: 'fb-cell', x: x1, y: y(p.string) - G.sp / 2, width: x2 - x1, height: G.sp, 'data-midi': p.midi }, svg);
  }
  const ma = I.midiOf(a);
  const mb = b ? I.midiOf(b) : null;
  const posA = all.filter((p) => p.midi === ma);
  const posB = b ? all.filter((p) => p.midi === mb) : [];
  // Formas cómodas: las dos notas en cuerdas vecinas (o en la misma) a pocos trastes de distancia.
  for (const p of posA) {
    for (const q of posB) {
      const ds = Math.abs(p.string - q.string);
      const df = Math.abs(p.fret - q.fret);
      if ((ds >= 1 && ds <= 2 && df <= 4) || (ds === 0 && df > 0 && df <= 5)) {
        el('line', { class: 'fb-link', x1: cx(p.fret), y1: y(p.string), x2: cx(q.fret), y2: y(q.string) }, svg);
      }
    }
  }
  const dot = (p, cls, text, r = 11) => {
    const g = el('g', { class: `dot ${cls}` }, svg);
    el('circle', { cx: cx(p.fret), cy: y(p.string), r }, g);
    const t = el('text', { x: cx(p.fret), y: y(p.string) + 0.5 }, g);
    t.textContent = text;
    if (text.length > 2) t.setAttribute('style', 'font-size: 8.5px');
  };
  // La misma nota en otras octavas, con borde punteado.
  const pa = ma % 12;
  const pb = b ? mb % 12 : null;
  for (const p of all) {
    if (p.midi === ma || p.midi === mb) continue;
    if (p.pc === pa) dot(p, 'note-a faint', nn(a), 9);
    else if (p.pc === pb) dot(p, 'note-b faint', nn(b), 9);
  }
  for (const p of posA) dot(p, 'note-a', nn(a));
  for (const p of posB) dot(p, 'note-b', nn(b), ma === mb ? 7 : 11);
}

function renderViewNote(a, b) {
  const out = $('view-note');
  const msgs = [];
  if (state.instrument === 'guitar') {
    const off = [a, b].filter((n) => n && (I.midiOf(n) < G_LOW || I.midiOf(n) > G_HIGH));
    if (off.length) msgs.push(`${off.map((n) => pn(n)).join(' y ')} ${off.length > 1 ? 'quedan' : 'queda'} fuera del registro de la guitarra (de ${pn(I.pitch(2, 0, 2))} a ${pn(I.pitch(4, 0, 5))}); las notas con borde punteado son la misma nota en otras octavas.`);
    else msgs.push('Las líneas unen formas cómodas para tocar el intervalo. Las notas con borde punteado son las mismas en otras octavas.');
  }
  out.textContent = msgs.join(' ');
}

// ---------- Resultado ----------
function renderResult(a, b, res) {
  const box = $('result');
  if (!res) {
    const iv = I.makeInterval(state.ivNumber, state.ivQuality);
    box.innerHTML = `<div><h2>${esc(I.intervalName(iv))}</h2><p class="warn">Desde ${esc(pn(a))} esta nota necesitaría más de dos alteraciones o queda fuera del rango de octavas (1 a 7). Prueba con otra nota de partida.</p></div>`;
    return;
  }
  const dirText = res.number === 1 && res.semis === 0 ? '' : res.descending ? ' descendente' : ' ascendente';
  const cons = I.consonance(res);
  const ratio = I.ratioOf(res.semis);
  let html = '<div>';
  html += `<p class="muted small">${esc(res.descending ? 'Intervalo descendente' : 'Intervalo')}</p>`;
  html += `<h2>${esc(I.intervalName(res))}${esc(dirText)}</h2>`;
  html += `<p class="notes-line"><span class="abbr">${esc(both(res))}</span> <span class="a">${esc(pn(a))}</span> → <span class="b">${esc(pn(b))}</span></p>`;
  html += '<div class="facts">';
  html += `<div class="fact"><b>${esc(res.semis)}</b><span>${res.semis === 1 ? 'semitono' : 'semitonos'}</span></div>`;
  html += `<div class="fact"><b>${esc(tones(res.semis))}</b><span>en tonos</span></div>`;
  html += `<div class="fact"><b>${esc(res.semis * 100)}</b><span>cents (temperamento igual)</span></div>`;
  if (ratio) html += `<div class="fact"><b>${esc(ratio.text)}</b><span>proporción justa (${esc(ratio.cents)} cents)</span></div>`;
  html += `<div class="fact ${cons.kind}"><b>${esc(cons.text.split(' (')[0])}</b><span>${esc(cons.text.includes('(') ? cons.text.slice(cons.text.indexOf('(') + 1, -1) : 'según la armonía tradicional')}</span></div>`;
  html += '</div>';
  html += '<div class="play">';
  html += '<button class="btn primary" type="button" id="play-mel">▶ Melódico</button>';
  html += '<button class="btn" type="button" id="play-harm">▶ Armónico</button>';
  html += '<button class="btn" type="button" id="play-both">▶ Los dos</button>';
  html += '</div></div>';
  html += '<div><h3>Cómo se cuenta</h3><ol class="explain">';
  for (const line of I.explain(res, state.latin)) html += `<li>${esc(line)}</li>`;
  if (res.descending) html += `<li>${esc(`La nota 2 está debajo, así que el intervalo es descendente: se nombra igual que de ${pn(res.lower)} a ${pn(res.upper)}.`)}</li>`;
  html += '</ol></div>';
  box.innerHTML = html;

  const m1 = I.midiOf(a);
  const m2 = I.midiOf(b);
  $('play-mel').addEventListener('click', () => playMelodic(m1, m2));
  $('play-harm').addEventListener('click', () => playHarmonic(m1, m2));
  $('play-both').addEventListener('click', () => {
    playMelodic(m1, m2);
    setTimeout(() => playHarmonic(m1, m2), 1400);
  });
}

// Un botón que elige otro par de notas.
function pickButton(main, sub, onClick, currentFlag = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pick';
  if (currentFlag) b.setAttribute('aria-current', 'true');
  const t = document.createElement('b');
  t.textContent = main;
  const s = document.createElement('span');
  s.textContent = sub;
  b.append(t, s);
  b.addEventListener('click', onClick);
  return b;
}

function chipList(items) {
  const ul = document.createElement('ul');
  ul.className = 'chips';
  for (const it of items) {
    const li = document.createElement('li');
    li.append(it);
    ul.append(li);
  }
  return ul;
}

function section(box, titleId, title, intro) {
  box.replaceChildren();
  const h = document.createElement('h2');
  h.id = titleId;
  h.textContent = title;
  box.append(h);
  if (intro) {
    const p = document.createElement('p');
    p.textContent = intro;
    box.append(p);
  }
}

function para(box, text, cls) {
  const p = document.createElement('p');
  p.textContent = text;
  if (cls) p.className = cls;
  box.append(p);
}

function renderInversion(res) {
  const box = $('inversion');
  section(box, 'inv-title', 'Inversión');
  if (!res) return para(box, 'Elige un intervalo que se pueda escribir.', 'muted');
  const inv = I.invert(res);
  const { lower, upper } = res;
  const top = inv.quality ? I.transpose(upper, inv) : null;
  para(box, `${I.intervalName(inv).replace(/^./, (c) => c.toUpperCase())} · ${both(inv)} · ${semitones(inv.semis)}.`);
  if (top) {
    const octaves = I.reduce(res.number).octaves;
    const how = octaves ? `la parte simple (${I.abbr(I.simpleOf(res))})` : 'el intervalo';
    const up = Math.round((I.midiOf(top) - I.midiOf(lower)) / 12);
    const by = up === 1 ? 'una octava' : `${up} octavas`;
    para(box, `Para invertir ${how}, ${pn(lower)} sube ${by} y queda por encima de ${pn(upper)}: el nuevo intervalo va de ${pn(upper)} a ${pn(top)}.`);
    para(box, `${I.abbr(I.simpleOf(res))} + ${I.abbr(inv)}: los números suman 9 y los semitonos ${I.simpleOf(res).semis} + ${inv.semis} = 12.`, 'muted small');
    const row = document.createElement('div');
    row.className = 'play';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'btn';
    play.textContent = '▶ Escuchar la inversión';
    play.addEventListener('click', () => playHarmonic(I.midiOf(upper), I.midiOf(top)));
    const use = document.createElement('button');
    use.type = 'button';
    use.className = 'btn';
    use.textContent = 'Usar la inversión';
    use.addEventListener('click', () => setPair(upper, top));
    row.append(play, use);
    box.append(row);
  }
}

function renderCompound(a, res) {
  const box = $('compound');
  if (!res) { section(box, 'comp-title', 'Simple y compuesto'); return; }
  const simple = I.simpleOf(res);
  const isCompound = simple.octaves > 0;
  section(box, 'comp-title', isCompound ? 'Intervalo compuesto' : 'Intervalos compuestos',
    isCompound
      ? `Es ${I.abbr(simple)} más ${simple.octaves === 1 ? 'una octava' : `${simple.octaves} octavas`}: suena con el mismo color que ${I.intervalName(simple)}.`
      : 'Sumando octavas el intervalo se vuelve compuesto, pero conserva su color:');
  const down = res.descending;
  const target = (iv) => I.transpose(a, iv, down);
  const items = [];
  const list = isCompound ? [simple, ...I.compounds(res)] : I.compounds(res);
  for (const iv of list) {
    const n = target(iv);
    if (!n || !validPitch(n)) continue;
    items.push(pickButton(`${I.abbr(iv)} · ${pn(n)}`, `${I.intervalName(iv)}, ${semitones(iv.semis)}`, () => setPair(a, n)));
  }
  if (items.length) box.append(chipList(items));
  else para(box, 'Con una octava más, la nota quedaría fuera del rango (octavas 1 a 7).', 'muted small');
}

function renderEnharmonic(a, b, res) {
  const box = $('enharmonic');
  section(box, 'enh-title', 'Enarmonías');
  if (!res) return;
  para(box, `Mismo sonido (${semitones(res.semis)}), otro nombre. Escribiendo distinto la nota 2:`);
  const ofB = I.enharmonics(a, b).filter((e) => validPitch(e.note) && e.interval.quality);
  box.append(chipList(ofB.map((e) => pickButton(`${pn(e.note)} · ${I.abbr(e.interval)}`, I.intervalName(e.interval), () => setPair(a, e.note), e.current))));
  if (state.mode === 'notes') {
    para(box, 'Escribiendo distinto la nota 1:');
    const ofA = I.enharmonics(b, a).filter((e) => validPitch(e.note) && e.interval.quality);
    // El intervalo se sigue leyendo de la nota 1 a la nota 2.
    box.append(chipList(ofA.map((e) => {
      const iv = I.between(e.note, b);
      return pickButton(`${pn(e.note)} · ${I.abbr(iv)}`, I.intervalName(iv), () => setPair(e.note, b), e.current);
    })));
  }
}

function renderTable(a, res) {
  $('table-root').textContent = pn(a);
  const body = $('table');
  body.replaceChildren();
  for (const row of I.CHROMATIC) {
    for (const iv of row.intervals) {
      const n = I.transpose(a, iv);
      const tr = document.createElement('tr');
      const td0 = document.createElement('td');
      td0.className = 'num';
      td0.textContent = row.semis;
      const td1 = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = `<b>${esc(I.abbr(iv))}</b> ${esc(I.intervalName(iv))} <span class="muted">${esc(I.abbrIntl(iv))}</span>`;
      const isCur = res && !res.descending && res.number === iv.number && res.quality === iv.quality;
      if (isCur) btn.setAttribute('aria-current', 'true');
      btn.disabled = !n || !validPitch(n);
      if (n) btn.addEventListener('click', () => { setPair(a, n); playMelodic(I.midiOf(a), I.midiOf(n)); });
      td1.append(btn);
      const td2 = document.createElement('td');
      td2.className = 'num';
      td2.textContent = n ? pn(n) : '—';
      const td3 = document.createElement('td');
      td3.className = 'num';
      td3.textContent = I.ratioOf(iv.semis).text;
      tr.append(td0, td1, td2, td3);
      body.append(tr);
    }
  }
}

function render() {
  const { a, b, res } = current();
  renderControls();
  if (state.instrument === 'piano') renderPiano(a, b); else renderGuitar(a, b);
  renderViewNote(a, b);
  renderResult(a, b, res);
  renderInversion(res);
  renderCompound(a, res);
  renderEnharmonic(a, b, res);
  renderTable(a, res);
}

// ---------- Eventos ----------
function onGroup(id, attr, fn) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset[attr] !== undefined) fn(b.dataset[attr]);
  });
}

onGroup('notation', 'latin', (v) => { state.latin = v === 'true'; update(); });
onGroup('instrument', 'instrument', (v) => { state.instrument = v; update(); });
onGroup('slot', 'slot', (v) => { state.slot = v; render(); });
onGroup('iv-dir', 'dir', (v) => { state.dir = v; update(); });
onGroup('mode', 'mode', (v) => {
  if (v === state.mode) return;
  // Al cambiar de modo se conserva el intervalo que estaba en pantalla.
  const { b, res } = current();
  if (v === 'interval' && res && res.quality && res.number <= 15) {
    state.ivNumber = res.number;
    state.ivQuality = res.quality;
    state.dir = res.descending ? 'down' : 'up';
  }
  if (v === 'notes' && b) state.b = b;
  state.mode = v;
  update();
});

// Cambios en los selectores de nota 1 y nota 2.
for (const slot of ['a', 'b']) {
  const box = $(`picker-${slot}`);
  const change = (part, value) => {
    const n = { ...state[slot], [part]: value };
    state[slot] = n;
    state.slot = slot;
    update();
    playOne(I.midiOf(n));
  };
  box.addEventListener('change', (e) => {
    const part = e.target.dataset.part;
    if (part === 'l' || part === 'o') change(part, Number(e.target.value));
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-acc]');
    if (b) change('a', Number(b.dataset.acc));
  });
}

$('iv-number').addEventListener('change', (e) => {
  state.ivNumber = Number(e.target.value);
  if (!I.qualitiesFor(state.ivNumber).includes(state.ivQuality)) {
    // Mayor ↔ justa al pasar de una 3.ª a una 4.ª, conservando el sentido de menor y disminuida.
    state.ivQuality = I.isPerfectClass(state.ivNumber) ? (state.ivQuality === 'm' ? 'd' : 'P') : 'M';
  }
  update();
});
$('iv-quality').addEventListener('change', (e) => { state.ivQuality = e.target.value; update(); });

$('swap').addEventListener('click', () => {
  [state.a, state.b] = [state.b, state.a];
  update();
});

for (const id of ['piano', 'guitar']) {
  $(id).addEventListener('pointerdown', (e) => {
    const k = e.target.closest('[data-midi]');
    if (!k) return;
    const m = Number(k.dataset.midi);
    playOne(m);
    pressMidi(m);
  });
}

// ---------- Inicio ----------
update();
