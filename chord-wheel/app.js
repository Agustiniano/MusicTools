import * as T from './theory.js';
import { playNotes, playSequence } from './audio.js';

// ---------- Estado ----------
const saved = (() => {
  try { return JSON.parse(localStorage.getItem('chordWheel') || '{}'); } catch { return {}; }
})();
const state = {
  pos: Number.isInteger(saved.pos) ? saved.pos : 0, // posición en el círculo de quintas (0 = C)
  minor: !!saved.minor,
  seventh: !!saved.seventh,
  latin: !!saved.latin,
  useGb: !!saved.useGb,
  // Grados diatónicos (0-6) o fichas como 'sd:1' (V/ii) y 'pm:5' (♭VI prestado): ver theory.js.
  progression: Array.isArray(saved.progression) ? saved.progression.filter(T.isProgressionToken) : [0, 4, 5, 3],
  ext: ['none', 'sec', 'borrow'].includes(saved.ext) ? saved.ext : 'none', // qué se muestra fuera de la ventana
  showLt: !!saved.showLt, // incluir vii°/x en la tabla de dominantes secundarias
  angle: 0, // rotación visible del disco, en grados
};
// Parámetros de la URL (por ejemplo, desde el Buscador de escalas): ?root=Eb&minor=1
{
  const params = new URLSearchParams(location.search);
  const m = (params.get('root') || '').match(/^([A-G])(s|b)?$/);
  if (m) {
    const tonic = T.note(T.LETTERS.indexOf(m[1]), m[2] === 's' ? 1 : m[2] === 'b' ? -1 : 0);
    const minor = params.get('minor') === '1';
    const major = (((T.pc(tonic) + (minor ? 3 : 0)) % 12) + 12) % 12;
    state.pos = (major * 7) % 12;
    state.minor = minor;
    // Posición 6: G♭ (o su relativa E♭ menor) si la tónica se escribe con bemol.
    if (state.pos === 6) state.useGb = tonic.a < 0;
  }
}
state.angle = -state.pos * 30;

function persist() {
  const { pos, minor, seventh, latin, useGb, progression, ext, showLt } = state;
  try {
    localStorage.setItem('chordWheel', JSON.stringify({ pos, minor, seventh, latin, useGb, progression, ext, showLt }));
  } catch {
    // Sin almacenamiento disponible: la rueda sigue funcionando sin guardar.
  }
}

const mod = (n, m) => ((n % m) + m) % m;
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, children = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of [].concat(children)) e.append(c);
  return e;
};

// ---------- Datos de la tonalidad ----------
const tonicOf = (pos) => T.keyTonic(pos, state.useGb);
const scaleOf = (pos) => T.majorScale(tonicOf(pos));
const nn = (n) => T.noteName(n, state.latin);
const cn = (c) => T.chordName(c, state.latin);
const otherName = (n) => T.noteName(n, !state.latin);

function degreeInfo(d) {
  return state.minor ? T.MINOR_ROMAN[d] : T.DEGREES[d];
}
function degreeOrder() {
  return state.minor ? T.MINOR_ORDER : [0, 1, 2, 3, 4, 5, 6];
}
function keyName(pos, minor = state.minor) {
  const s = scaleOf(pos);
  return minor ? `${nn(s[5])} menor` : `${nn(s[0])} mayor`;
}

// Voicing para escuchar un acorde: bajo + acorde cerrado en registro medio.
function chordMidis(chord) {
  let base = 48 + T.pc(chord.root);
  if (base > 54) base -= 12;
  const out = [base - 12, base];
  let prev = base;
  for (const n of chord.notes.slice(1)) {
    let m = 48 + T.pc(n);
    while (m <= prev) m += 12;
    out.push(m);
    prev = m;
  }
  return out;
}

// ---------- Rueda (SVG) ----------
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const RINGS = {
  outer: { r1: 212, r2: 298, num: 280, label: 244 },
  mid: { r1: 146, r2: 212, num: 199, label: 173 },
  inner: { r1: 96, r2: 146, num: 136, label: 117 },
};
// Celdas de la ventana (desplazamiento respecto de la tónica) → grado de la escala mayor.
const WINDOW = {
  outer: { '-1': 3, 0: 0, 1: 4 },
  mid: { '-1': 1, 0: 5, 1: 2 },
  inner: { 0: 6 },
};

// Posición en el círculo de quintas de la fundamental de cada grado, respecto de la tónica mayor.
const ROOT_POS = [0, 2, 4, -1, 1, 3, 5];
// Celda de la ventana donde está cada grado.
const DEGREE_CELL = { 0: ['outer', 0], 1: ['mid', -1], 2: ['mid', 1], 3: ['outer', -1], 4: ['outer', 1], 5: ['mid', 0], 6: ['inner', 0] };
// El V/x de un grado está en el anillo exterior, un paso en sentido horario desde su fundamental.
const secSource = (d) => ROOT_POS[d] + 1;
// El modo paralelo forma una segunda ventana: tres pasos hacia los bemoles (mayor → menor)
// o hacia los sostenidos (menor → mayor).
const ghostShift = () => (state.minor ? 3 : -3);

const polar = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};
const f = (n) => n.toFixed(2);
function sector(r1, r2, a1, a2) {
  const [x1, y1] = polar(r2, a1);
  const [x2, y2] = polar(r2, a2);
  const [x3, y3] = polar(r1, a2);
  const [x4, y4] = polar(r1, a1);
  return `M${f(x1)} ${f(y1)} A${r2} ${r2} 0 0 1 ${f(x2)} ${f(y2)} L${f(x3)} ${f(y3)} A${r1} ${r1} 0 0 0 ${f(x4)} ${f(y4)} Z`;
}

const svg = $('wheel');
const disk = svgEl('g', { class: 'disk' });
const cells = []; // { pos, ring, path, labelG, label }

function buildWheel() {
  svg.append(svgEl('circle', { r: 302, fill: 'var(--surface)', stroke: 'var(--border)', 'stroke-width': 2 }));
  svg.append(disk);
  for (let pos = 0; pos < 12; pos++) {
    for (const ring of Object.keys(RINGS)) {
      const R = RINGS[ring];
      const a = pos * 30;
      const path = svgEl('path', { d: sector(R.r1, R.r2, a - 15, a + 15), class: 'cell' });
      path.dataset.pos = pos;
      path.dataset.ring = ring;
      const [x, y] = polar(R.label, a);
      const labelG = svgEl('g', { transform: `translate(${f(x)} ${f(y)})` });
      const upright = svgEl('g');
      const label = svgEl('text', { class: `label ${ring}` });
      upright.append(label);
      labelG.append(upright);
      disk.append(path);
      path.addEventListener('pointerenter', () => { const c = cells.find((x) => x.path === path); if (c?.ext) highlightArrow(c.ext); });
      cells.push({ pos, ring, path, upright, label });
    }
  }
  for (const c of cells) disk.append(c.upright.parentNode); // etiquetas encima de las celdas

  // Ventana fija.
  const win = svgEl('g');
  const o = RINGS.outer.r2, m = RINGS.mid.r1, i = RINGS.inner.r1;
  const p = (r, a) => polar(r, a).map(f).join(' ');
  const d = `M${p(o, -45)} A${o} ${o} 0 0 1 ${p(o, 45)} L${p(m, 45)} A${m} ${m} 0 0 0 ${p(m, 15)} L${p(i, 15)} A${i} ${i} 0 0 0 ${p(i, -15)} L${p(m, -15)} A${m} ${m} 0 0 0 ${p(m, -45)} Z`;
  win.append(svgEl('path', { d, class: 'win-outline', id: 'win-path' }));
  // Marca de la tónica dentro de la ventana.
  win.append(svgEl('path', { d: sector(RINGS.outer.r1 + 5, RINGS.outer.r2 - 5, -12, 12), class: 'tonic-ring', id: 'tonic-mark' }));
  numeralsG = svgEl('g');
  win.append(numeralsG);
  svg.append(win);

  // Capa de dominantes secundarias y préstamos (fija, como la ventana).
  const defs = svgEl('defs');
  const marker = svgEl('marker', { id: 'arrow-head', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  marker.append(svgEl('path', { d: 'M0 0 L10 5 L0 10 Z', class: 'arrow-head' }));
  defs.append(marker);
  svg.prepend(defs);
  extG = svgEl('g', { class: 'ext-layer' });
  svg.append(extG);

  // Centro.
  const hub = svgEl('g', { id: 'hub' });
  hub.append(svgEl('circle', { r: 92, class: 'hub' }));
  hubKey = svgEl('text', { class: 'hub-key', y: 4 });
  hubMode = svgEl('text', { class: 'hub-mode', y: -32 });
  hubSig = svgEl('text', { class: 'hub-sig', y: 34 });
  hub.append(hubMode, hubKey, hubSig);
  svg.append(hub);
}
let numeralsG, extG, hubKey, hubMode, hubSig;

// Desplazamiento de una celda respecto de la parte superior según la rotación actual (en pasos).
const offsetOf = (pos, angle) => {
  const rel = mod(pos * 30 + angle + 180, 360) - 180;
  return rel / 30;
};

function renderWheel() {
  disk.setAttribute('transform', `rotate(${f(state.angle)})`);
  const snapped = Math.abs(mod(state.angle + state.pos * 30 + 180, 360) - 180) < 0.01;
  const scale = scaleOf(state.pos);
  for (const c of cells) {
    c.upright.setAttribute('transform', `rotate(${f(-state.angle)})`);
    const off = Math.round(offsetOf(c.pos, state.angle));
    const deg = WINDOW[c.ring][off];
    const inWin = deg !== undefined;
    const ext = !inWin && snapped ? extTokenAt(c.ring, off) : undefined;
    const extItem = ext !== undefined ? item(ext) : null;
    c.path.classList.toggle('in-win', inWin);
    c.label.classList.toggle('in-win', inWin);
    c.path.classList.toggle('ext', !!extItem);
    c.label.classList.toggle('ext', !!extItem);
    const fnOf = inWin ? degreeInfo(deg).fn : extItem?.fn;
    for (const fn of ['tonica', 'subdominante', 'dominante']) c.path.classList.toggle(fn, fnOf === fn);
    // Ortografía: dentro de la ventana (y ya detenida), según la tonalidad elegida.
    let chord;
    if (inWin && snapped) chord = T.diatonicChord(scale, deg, state.seventh);
    else if (extItem) chord = extItem.chord;
    else chord = defaultChord(c.pos, c.ring);
    c.chord = chord;
    c.degree = inWin && snapped ? deg : undefined;
    c.ext = ext;
    c.label.textContent = cn(chord);
  }
  extG.classList.toggle('hidden', !snapped);
}

// Ficha de la extensión (dominante secundaria o préstamo) que ocupa una celda fuera de la ventana.
function extTokenAt(ring, off) {
  if (state.ext === 'sec' && ring === 'outer') {
    const d = T.secondaryTargets(state.minor).find((t) => secSource(t) === off);
    return d === undefined ? undefined : `sd:${d}`;
  }
  if (state.ext === 'borrow') {
    const deg = WINDOW[ring][off - ghostShift()];
    if (deg === undefined) return undefined;
    // En mayor la ventana fantasma es la de la relativa mayor de la menor paralela: su vi es el i.
    return state.minor ? `pM:${deg}` : `pm:${(deg + 2) % 7}`;
  }
  return undefined;
}

function defaultChord(pos, ring) {
  const s = scaleOf(pos);
  const d = ring === 'outer' ? 0 : ring === 'mid' ? 5 : 6;
  return T.diatonicChord(s, d);
}

function renderNumerals() {
  numeralsG.replaceChildren();
  for (const ring of Object.keys(WINDOW)) {
    for (const [off, deg] of Object.entries(WINDOW[ring])) {
      const info = degreeInfo(deg);
      const [x, y] = polar(RINGS[ring].num, Number(off) * 30);
      const t = svgEl('text', { x: f(x), y: f(y), class: `numeral ${info.fn}` });
      t.textContent = state.seventh ? info.roman7 : info.roman;
      numeralsG.append(t);
    }
  }
  renderExtLayer();
  // La marca de tónica: en I (mayor) o en vi (menor).
  const mark = $('tonic-mark');
  const R = state.minor ? RINGS.mid : RINGS.outer;
  mark.setAttribute('d', sector(R.r1 + 5, R.r2 - 5, -12, 12));
}

// Resalta la flecha de una dominante secundaria (al pasar por encima o al tocarla).
let activeArrow = null;
function highlightArrow(token) {
  activeArrow = token;
  for (const a of extG.querySelectorAll('.sec-arrow')) a.classList.toggle('active', a.dataset.token === token);
}

// Flechas de V/x hacia su destino, o la ventana del modo paralelo, con sus cifrados.
function renderExtLayer() {
  extG.replaceChildren();
  if (state.ext === 'sec') {
    for (const d of T.secondaryTargets(state.minor)) {
      const src = secSource(d);
      const [ring, off] = DEGREE_CELL[d];
      const rs = 222;
      const rt = ring === 'outer' ? 222 : 186;
      const span = Math.abs(src - off) * 30;
      const rc = Math.min(rs, rt) - span * 0.6;
      const [x1, y1] = polar(rs, src * 30 - (src > off ? 4 : -4));
      const [x2, y2] = polar(rt, off * 30 + (src > off ? 6 : -6));
      const [cx, cy] = polar(rc, ((src + off) / 2) * 30);
      const path = svgEl('path', {
        d: `M${f(x1)} ${f(y1)} Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`,
        class: 'sec-arrow',
        'marker-end': 'url(#arrow-head)',
      });
      path.dataset.token = `sd:${d}`;
      path.classList.toggle('active', activeArrow === `sd:${d}`);
      extG.append(path);
      // El cifrado va sobre la celda de origen, salvo que esa celda ya esté en la ventana.
      if (WINDOW.outer[src] === undefined) {
        const [x, y] = polar(RINGS.outer.num, src * 30);
        const t = svgEl('text', { x: f(x), y: f(y), class: 'numeral ext-numeral dominante' });
        t.textContent = item(`sd:${d}`).roman;
        extG.append(t);
      }
    }
  } else if (state.ext === 'borrow') {
    const shift = ghostShift();
    const g = svgEl('g', { transform: `rotate(${shift * 30})` });
    g.append(svgEl('path', { d: $('win-path').getAttribute('d'), class: 'win-outline ghost' }));
    extG.append(g);
    for (const ring of Object.keys(WINDOW)) {
      for (const offS of Object.keys(WINDOW[ring])) {
        const off = Number(offS) + shift;
        const it = item(extTokenAt(ring, off));
        const [x, y] = polar(RINGS[ring].num, off * 30);
        const t = svgEl('text', { x: f(x), y: f(y), class: `numeral ext-numeral ${it.fn}` });
        t.textContent = it.roman;
        extG.append(t);
      }
    }
  }
}

function renderHub() {
  const s = scaleOf(state.pos);
  const tonic = state.minor ? s[5] : s[0];
  hubKey.textContent = nn(tonic) + (state.minor ? 'm' : '');
  hubMode.textContent = state.minor ? 'menor' : 'mayor';
  const sig = T.keySignature(s);
  hubSig.textContent = sig.count === 0 ? 'sin alteraciones' : `${sig.count} ${sig.type === 'sharp' ? '♯' : '♭'}`;
}

// ---------- Animación de giro ----------
let anim = null;
function rotateTo(pos, { instant = false } = {}) {
  state.pos = mod(pos, 12);
  let target = -state.pos * 30;
  // Camino más corto desde el ángulo actual.
  target = state.angle + (mod(target - state.angle + 180, 360) - 180);
  cancelAnimationFrame(anim);
  if (instant) {
    state.angle = target;
    afterRotate();
    return;
  }
  const from = state.angle;
  const t0 = performance.now();
  const dur = Math.min(650, 220 + Math.abs(target - from) * 3);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    state.angle = from + (target - from) * e;
    renderWheel();
    if (k < 1) anim = requestAnimationFrame(step);
    else afterRotate();
  };
  anim = requestAnimationFrame(step);
  updateKeyPanels();
}

function afterRotate() {
  state.angle = mod(state.angle + 180, 360) - 180;
  state.angle = Math.round(state.angle / 30) * 30;
  renderWheel();
  updateKeyPanels();
  persist();
}

// ---------- Interacción con la rueda ----------
function pointerAngle(evt) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { deg: (Math.atan2(p.x, -p.y) * 180) / Math.PI, r: Math.hypot(p.x, p.y) };
}

let drag = null;
svg.addEventListener('pointerdown', (e) => {
  const { deg, r } = pointerAngle(e);
  if (r < 92 || r > 302) return;
  cancelAnimationFrame(anim);
  drag = { start: deg, angle0: state.angle, moved: 0, target: e.target, id: e.pointerId };
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { deg } = pointerAngle(e);
  const delta = mod(deg - drag.start + 180, 360) - 180;
  drag.moved = Math.max(drag.moved, Math.abs(delta));
  if (drag.moved > 4) {
    svg.classList.add('dragging');
    state.angle = drag.angle0 + delta;
    renderWheel();
  }
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  svg.classList.remove('dragging');
  if (d.moved > 4) {
    rotateTo(Math.round(-state.angle / 30));
  } else if (d.target.classList?.contains('cell')) {
    const c = cells.find((x) => x.path === d.target);
    if (c) clickCell(c);
  }
};
svg.addEventListener('pointerup', endDrag);
svg.addEventListener('pointercancel', endDrag);
svg.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { rotateTo(state.pos + 1); e.preventDefault(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { rotateTo(state.pos - 1); e.preventDefault(); }
});

function flash(path) {
  path.classList.add('flash');
  setTimeout(() => path.classList.remove('flash'), 350);
}

function clickCell(c) {
  if (c.ext !== undefined) {
    flash(c.path);
    playToken(c.ext);
    return;
  }
  const chord = c.degree !== undefined ? c.chord : T.diatonicChord(scaleOf(c.pos), c.ring === 'outer' ? 0 : c.ring === 'mid' ? 5 : 6, state.seventh);
  flash(c.path);
  playNotes(chordMidis(chord));
  showChordInfo(chord, c);
}

function showChordInfo(chord, c) {
  const box = $('chord-info');
  box.replaceChildren();
  box.append(el('strong', { text: cn(chord) }));
  box.append(el('span', { class: 'muted', text: chord.notes.map(nn).join(' · ') }));
  const deg = c?.degree;
  if (deg !== undefined) {
    const info = degreeInfo(deg);
    box.append(el('span', {
      class: `fn-badge ${info.fn}`,
      text: `${state.seventh ? info.roman7 : info.roman} de ${keyName(state.pos)} · ${T.FUNCTION_NAMES[info.fn]}`,
    }));
  } else {
    box.append(el('span', { class: 'muted', text: `No pertenece a ${keyName(state.pos)}.` }));
    if (c && c.ring !== 'inner') {
      const minor = c.ring === 'mid';
      box.append(el('button', {
        class: 'btn small',
        type: 'button',
        text: `Ir a ${keyName(c.pos, minor)}`,
        onclick: () => { setMode(minor); rotateTo(c.pos); },
      }));
    }
  }
}

// Escucha un elemento de la progresión (diatónico o no) y muestra su ficha.
function playToken(token) {
  const it = item(token);
  highlightArrow(token);
  playNotes(chordMidis(it.chord));
  showItemInfo(token);
}

function addToProg(token) {
  state.progression.push(token);
  renderMyProg();
  persist();
}

function showItemInfo(token) {
  const it = item(token);
  const box = $('chord-info');
  box.replaceChildren();
  box.append(el('strong', { text: cn(it.chord) }));
  box.append(el('span', { class: 'muted', text: it.chord.notes.map(nn).join(' · ') }));
  box.append(el('span', { class: `fn-badge ${it.fn}`, text: `${it.roman} de ${keyName(state.pos)} · ${T.EXT_KINDS[it.kind]}` }));
  if (it.target) box.append(el('span', { class: 'muted', text: `Resuelve a ${cn(it.target)}.` }));
  if (T.isDiatonic(it.chord, scaleOf(state.pos))) {
    box.append(el('span', { class: 'muted', text: 'Sus notas ya están en la escala: suena como un acorde de la tonalidad.' }));
  }
  box.append(el('button', { class: 'btn small', type: 'button', text: '+ Mi progresión', onclick: () => addToProg(token) }));
}

// ---------- Paneles ----------
function updateKeyPanels() {
  const pos = state.pos;
  const s = scaleOf(pos);
  const sig = T.keySignature(s);
  const tonic = state.minor ? s[5] : s[0];
  $('key-title').textContent = keyName(pos);
  const rel = state.minor ? `Relativa mayor: ${keyName(pos, false)}` : `Relativa menor: ${keyName(pos, true)}`;
  $('key-sub').textContent = `${otherName(tonic)} · ${rel}`;
  $('signature').textContent = sig.count === 0
    ? 'Armadura: sin alteraciones'
    : `Armadura: ${sig.count} ${sig.type === 'sharp' ? (sig.count === 1 ? 'sostenido' : 'sostenidos') : (sig.count === 1 ? 'bemol' : 'bemoles')} (${sig.notes.map(nn).join(', ')})`;

  // Escala (en menor, empezando desde el vi).
  const order = state.minor ? [5, 6, 0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6];
  const scaleBox = $('scale');
  scaleBox.replaceChildren();
  order.forEach((d, i) => {
    scaleBox.append(el('button', {
      class: 'note-chip',
      type: 'button',
      onclick: () => playNotes([60 + scaleMidiOffset(order, i)], { dur: 0.7 }),
    }, [nn(s[d]), el('small', { text: String(i + 1) })]));
  });

  // Tabla de acordes.
  const tbody = $('chord-table').querySelector('tbody');
  tbody.replaceChildren();
  for (const d of degreeOrder()) {
    const chord = T.diatonicChord(s, d, state.seventh);
    const info = degreeInfo(d);
    const tr = el('tr', { onclick: () => { playNotes(chordMidis(chord)); showChordInfo(chord, { degree: d }); } }, [
      el('td', { class: `roman ${info.fn}`, text: state.seventh ? info.roman7 : info.roman }),
      el('td', { class: 'chord', text: cn(chord) }),
      el('td', { class: 'notes', text: chord.notes.map(nn).join(' ') }),
      el('td', {}, [el('span', { class: `fn-badge ${info.fn}`, text: T.FUNCTION_NAMES[info.fn] })]),
      el('td', {}, [el('button', {
        class: 'btn small',
        type: 'button',
        title: 'Agregar a mi progresión',
        'aria-label': `Agregar ${cn(chord)} a mi progresión`,
        text: '+',
        onclick: (e) => { e.stopPropagation(); addToProg(d); },
      })]),
    ]);
    tbody.append(tr);
  }

  renderExtTables();

  $('gb-wrap').hidden = pos !== 6;
  $('key-select').value = String(pos);
  renderHub();
  renderMyProg();
  renderProgressions();
}

// Semitonos desde la tónica para la nota i de la escala (ascendente).
function scaleMidiOffset(order, i) {
  const s = scaleOf(state.pos);
  const tonicPc = T.pc(s[order[0]]);
  let base = tonicPc > 6 ? tonicPc - 12 : tonicPc;
  let prev = base;
  for (let k = 1; k <= i; k++) {
    let m = base + mod(T.pc(s[order[k]]) - tonicPc, 12);
    if (m <= prev) m += 12;
    prev = m;
  }
  return i === 0 ? base : prev;
}

function playScale() {
  const order = state.minor ? [5, 6, 0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6];
  const notes = order.map((_, i) => [60 + scaleMidiOffset(order, i)]);
  notes.push([notes[0][0] + 12]);
  playSequence(notes, { step: 0.32, dur: 0.3, strum: 0 });
}

// Tablas de dominantes secundarias y acordes prestados.
function extRow(token, extraCell) {
  const it = item(token);
  return el('tr', { onclick: () => playToken(token), onmouseenter: () => highlightArrow(token) }, [
    el('td', { class: `roman ${it.fn}`, text: it.roman }),
    el('td', { class: 'chord', text: cn(it.chord) }),
    el('td', { class: 'notes', text: it.chord.notes.map(nn).join(' ') }),
    el('td', {}, [extraCell(it)]),
    el('td', {}, [el('button', {
      class: 'btn small',
      type: 'button',
      title: 'Agregar a mi progresión',
      'aria-label': `Agregar ${cn(it.chord)} a mi progresión`,
      text: '+',
      onclick: (e) => { e.stopPropagation(); addToProg(token); },
    })]),
  ]);
}

function renderExtTables() {
  const sec = $('sec-table').querySelector('tbody');
  sec.replaceChildren();
  const targets = T.secondaryTargets(state.minor);
  const tokens = targets.map((d) => `sd:${d}`).concat(state.showLt ? targets.map((d) => `lt:${d}`) : []);
  for (const t of tokens) sec.append(extRow(t, (it) => el('span', { class: 'target', text: cn(it.target) })));

  const s = scaleOf(state.pos);
  const parallel = state.minor ? `${nn(s[5])} mayor` : `${nn(s[0])} menor`;
  $('borrow-hint').textContent = `Se toman de ${parallel}, la tonalidad paralela: la misma tónica en el otro modo. `
    + `En la rueda forman una segunda ventana, tres pasos hacia ${state.minor ? 'los sostenidos' : 'los bemoles'}.`;
  const bor = $('borrow-table').querySelector('tbody');
  bor.replaceChildren();
  for (const t of T.borrowedTokens(state.minor)) {
    bor.append(extRow(t, (it) => el('span', { class: `fn-badge ${it.fn}`, text: T.FUNCTION_NAMES[it.fn] })));
  }
}

const item = (token) => T.progressionItem(scaleOf(state.pos), token, { seventh: state.seventh, minor: state.minor });
const progChords = (tokens) => tokens.map((t) => item(t).chord);
const romanOf = (t) => item(t).roman;

function playProg(degrees, chipBox) {
  const chords = progChords(degrees);
  playSequence(chords.map(chordMidis), {
    step: 1.0,
    dur: 0.95,
    onStep: (i) => {
      if (!chipBox) return;
      [...chipBox.children].forEach((ch, k) => ch.classList.toggle('playing', k === i));
    },
  });
}

function renderMyProg() {
  const box = $('my-prog');
  box.replaceChildren();
  if (!state.progression.length) {
    box.append(el('span', { class: 'muted', text: 'Vacía: usa + en la tabla de acordes.' }));
    return;
  }
  const chords = progChords(state.progression);
  state.progression.forEach((t, i) => {
    const it = item(t);
    box.append(el('span', { class: `prog-chip${it.kind === 'diatonic' ? '' : ' ext'}` }, [el('small', { class: `roman ${it.fn}`, text: it.roman }), cn(chords[i])]));
  });
}

const PROGRESSIONS_MAJOR = [
  { name: 'Pop (la más usada)', degrees: [0, 4, 5, 3] },
  { name: 'Años 50', degrees: [0, 5, 3, 4] },
  { name: 'Cadencia ii–V–I (jazz)', degrees: [1, 4, 0] },
  { name: 'Blues / rock básico', degrees: [0, 3, 4, 0] },
  { name: 'Melancólica', degrees: [5, 3, 0, 4] },
  { name: 'Canon', degrees: [0, 4, 5, 2, 3, 0, 3, 4] },
  { name: 'Dominante de la dominante', degrees: [0, 'sd:4', 4, 0] },
  { name: 'Hacia el relativo menor', degrees: [0, 'sd:5', 5, 3] },
  { name: 'Subdominante menor', degrees: [0, 3, 'pm:3', 0] },
  { name: 'Rock con ♭VII', degrees: [0, 'pm:6', 3, 0] },
  { name: 'Cadencia ♭VI–♭VII–I', degrees: [0, 'pm:5', 'pm:6', 0] },
];
const PROGRESSIONS_MINOR = [
  { name: 'Menor básica', degrees: [5, 1, 2, 5] },
  { name: 'Épica', degrees: [5, 3, 0, 4] },
  { name: 'Descenso andaluz (natural)', degrees: [5, 4, 3, 2] },
  { name: 'Balada menor', degrees: [5, 0, 4, 3] },
  { name: 'ii°–v–i', degrees: [6, 2, 5] },
  { name: 'Con dominante mayor', degrees: [5, 1, 'pM:4', 5] },
  { name: 'Cadencia andaluza', degrees: [5, 4, 3, 'pM:4'] },
  { name: 'Final con tercera de picardía', degrees: [5, 1, 'pM:4', 'pM:0'] },
];

function renderProgressions() {
  const list = $('progressions');
  list.replaceChildren();
  for (const p of state.minor ? PROGRESSIONS_MINOR : PROGRESSIONS_MAJOR) {
    const chords = progChords(p.degrees);
    list.append(el('li', {}, [
      el('div', { class: 'p-text' }, [
        el('div', { class: 'p-name', text: p.name }),
        el('div', { class: 'p-romans', text: p.degrees.map(romanOf).join(' – ') }),
        el('div', { class: 'p-chords', text: chords.map(cn).join('  ') }),
      ]),
      el('button', { class: 'btn small', type: 'button', text: '▶', 'aria-label': `Tocar ${p.name}`, onclick: () => playProg(p.degrees) }),
      el('button', {
        class: 'btn small', type: 'button', text: 'Usar', title: 'Copiar a mi progresión',
        onclick: () => { state.progression = [...p.degrees]; renderMyProg(); persist(); },
      }),
    ]));
  }
}

// ---------- Selectores de tonalidad ----------
function fillKeySelects() {
  const ks = $('key-select');
  const prev = ks.value;
  ks.replaceChildren();
  for (let pos = 0; pos < 12; pos++) {
    const s = scaleOf(pos);
    ks.append(el('option', { value: String(pos), text: `${nn(s[0])} mayor / ${nn(s[5])} menor` }));
  }
  ks.value = prev || String(state.pos);

  for (const id of ['tr-from', 'tr-to']) {
    const sel = $(id);
    const v = sel.value;
    sel.replaceChildren();
    const gMaj = el('optgroup', { label: 'Mayores' });
    const gMin = el('optgroup', { label: 'Menores' });
    for (let pos = 0; pos < 12; pos++) {
      gMaj.append(el('option', { value: `${pos}:M`, text: keyName(pos, false) }));
      gMin.append(el('option', { value: `${pos}:m`, text: keyName(pos, true) }));
    }
    sel.append(gMaj, gMin);
    if (v) sel.value = v;
  }
}

// ---------- Transportador ----------
function trKey(id) {
  const [pos, m] = $(id).value.split(':');
  const s = scaleOf(Number(pos));
  return m === 'm' ? s[5] : s[0];
}
function updateTransposer() {
  const out = T.transposeText($('tr-input').value, trKey('tr-from'), trKey('tr-to'), state.latin);
  $('tr-output').textContent = out;
}
function detectInto() {
  const k = T.detectKey($('tr-input').value, state.useGb);
  if (!k) { $('tr-msg').textContent = 'No encontré acordes.'; return; }
  $('tr-from').value = `${k.pos}:${k.minor ? 'm' : 'M'}`;
  $('tr-msg').textContent = `Parece estar en ${keyName(k.pos, k.minor)}.`;
  updateTransposer();
}

// ---------- Práctica ----------
const quiz = { score: 0, total: 0, current: null };
const rand = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function makeQuestion() {
  const pos = rand(12);
  const s = scaleOf(pos);
  const kn = keyName(pos, false);
  const diat = s.map((_, d) => T.diatonicChord(s, d));
  const type = rand(6);
  const pickDistinct = (correct, pool) => {
    const opts = [correct];
    for (const o of shuffle([...pool])) if (!opts.includes(o) && opts.length < 4) opts.push(o);
    return shuffle(opts);
  };
  if (type === 0) {
    const d = rand(7);
    const correct = cn(diat[d]);
    const others = [];
    for (let p = 0; p < 12; p++) for (const dd of [0, 5, 6]) others.push(cn(T.diatonicChord(scaleOf(p), dd)));
    const pool = [...diat.map(cn), ...others.filter((o) => T.parseChord(o) && Math.random() < 0.15)];
    return { pos, q: `En ${kn}, ¿cuál es el acorde ${T.DEGREES[d].roman}?`, correct, options: pickDistinct(correct, pool) };
  }
  if (type === 1) {
    const d = rand(7);
    const correct = T.DEGREES[d].roman;
    return { pos, q: `En ${kn}, ¿qué grado es ${cn(diat[d])}?`, correct, options: pickDistinct(correct, T.DEGREES.map((x) => x.roman)) };
  }
  if (type === 2) {
    const sig = T.keySignature(s);
    const word = (c, t) => (c === 0 ? 'Sin alteraciones' : `${c} ${t === 'sharp' ? '♯' : '♭'}`);
    const correct = word(sig.count, sig.type);
    const pool = [];
    for (let p = 0; p < 12; p++) { const g = T.keySignature(scaleOf(p)); pool.push(word(g.count, g.type)); }
    return { pos, q: `¿Qué armadura tiene ${kn}?`, correct, options: pickDistinct(correct, pool) };
  }
  if (type === 4) {
    const targets = T.secondaryTargets(false);
    const d = targets[rand(targets.length)];
    const correct = cn(T.secondaryDominant(s, d, true));
    const pool = [...targets.map((t) => cn(T.secondaryDominant(s, t, true))), ...s.map((_, k) => cn(T.diatonicChord(s, k, true)))];
    return { pos, ext: 'sec', q: `En ${kn}, ¿cuál es el V7/${T.DEGREES[d].roman}?`, correct, options: pickDistinct(correct, pool) };
  }
  if (type === 5) {
    const tokens = T.borrowedTokens(false);
    const t = tokens[rand(tokens.length)];
    const it = T.progressionItem(s, t);
    const correct = cn(it.chord);
    const pool = [...tokens.map((x) => cn(T.progressionItem(s, x).chord)), ...diat.map(cn)];
    return { pos, ext: 'borrow', q: `En ${kn}, ¿qué acorde es el ${it.roman} prestado de la menor paralela?`, correct, options: pickDistinct(correct, pool) };
  }
  const correct = keyName(pos, true);
  const pool = [];
  for (let p = 0; p < 12; p++) pool.push(keyName(p, true));
  return { pos, q: `¿Cuál es la relativa menor de ${kn}?`, correct, options: pickDistinct(correct, pool) };
}

function renderQuiz() {
  const q = (quiz.current = makeQuestion());
  $('quiz-q').textContent = q.q;
  $('quiz-feedback').textContent = '';
  const box = $('quiz-options');
  box.replaceChildren();
  for (const o of q.options) {
    box.append(el('button', {
      type: 'button',
      text: o,
      onclick: (e) => answer(e.currentTarget, o),
    }));
  }
  $('quiz-score').textContent = quiz.total ? `Aciertos: ${quiz.score} de ${quiz.total}` : '';
}
function answer(btn, o) {
  const q = quiz.current;
  if (q.answered) return;
  q.answered = true;
  quiz.total++;
  const ok = o === q.correct;
  if (ok) quiz.score++;
  for (const b of $('quiz-options').children) {
    b.disabled = true;
    if (b.textContent === q.correct) b.classList.add('correct');
  }
  if (!ok) btn.classList.add('wrong');
  $('quiz-feedback').textContent = ok ? '¡Correcto!' : `Era ${q.correct}. Mira la rueda en esa tonalidad para verlo.`;
  $('quiz-score').textContent = `Aciertos: ${quiz.score} de ${quiz.total}`;
}

// ---------- Ajustes ----------
function setMode(minor) {
  state.minor = minor;
  for (const b of $('mode').children) b.setAttribute('aria-pressed', String(b.dataset.minor === String(minor)));
  renderNumerals();
  renderWheel();
  updateKeyPanels();
  persist();
}
function setExt(ext) {
  state.ext = ext;
  for (const b of $('ext-mode').children) b.setAttribute('aria-pressed', String(b.dataset.ext === ext));
  renderNumerals();
  renderWheel();
  persist();
}
function setLatin(latin) {
  state.latin = latin;
  for (const b of $('notation').children) b.setAttribute('aria-pressed', String(b.dataset.latin === String(latin)));
  fillKeySelects();
  renderWheel();
  updateKeyPanels();
  updateTransposer();
  if (quiz.current && !quiz.current.answered) renderQuiz();
  persist();
}

// ---------- Inicio ----------
buildWheel();
fillKeySelects();
$('tr-from').value = '0:M';
$('tr-to').value = '1:M';
$('sevenths').checked = state.seventh;
$('use-gb').checked = state.useGb;

$('rot-left').addEventListener('click', () => rotateTo(state.pos - 1));
$('rot-right').addEventListener('click', () => rotateTo(state.pos + 1));
$('key-select').addEventListener('change', (e) => rotateTo(Number(e.target.value)));
$('mode').addEventListener('click', (e) => { if (e.target.dataset.minor) setMode(e.target.dataset.minor === 'true'); });
$('notation').addEventListener('click', (e) => { if (e.target.dataset.latin) setLatin(e.target.dataset.latin === 'true'); });
$('sevenths').addEventListener('change', (e) => { state.seventh = e.target.checked; renderNumerals(); renderWheel(); updateKeyPanels(); persist(); });
$('use-gb').addEventListener('change', (e) => { state.useGb = e.target.checked; fillKeySelects(); renderWheel(); updateKeyPanels(); updateTransposer(); persist(); });
$('play-scale').addEventListener('click', playScale);
$('ext-mode').addEventListener('click', (e) => { if (e.target.dataset.ext) setExt(e.target.dataset.ext); });
$('show-lt').checked = state.showLt;
$('show-lt').addEventListener('change', (e) => { state.showLt = e.target.checked; renderExtTables(); persist(); });

$('my-prog-play').addEventListener('click', () => playProg(state.progression, $('my-prog')));
$('my-prog-undo').addEventListener('click', () => { state.progression.pop(); renderMyProg(); persist(); });
$('my-prog-clear').addEventListener('click', () => { state.progression = []; renderMyProg(); persist(); });
$('my-prog-send').addEventListener('click', () => {
  $('tr-input').value = progChords(state.progression).map(cn).join(' ');
  $('tr-from').value = `${state.pos}:${state.minor ? 'm' : 'M'}`;
  $('tr-msg').textContent = '';
  updateTransposer();
  $('tr-input').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

$('tr-input').addEventListener('input', updateTransposer);
$('tr-from').addEventListener('change', updateTransposer);
$('tr-to').addEventListener('change', updateTransposer);
$('tr-detect').addEventListener('click', detectInto);
$('tr-wheel').addEventListener('click', () => { $('tr-to').value = `${state.pos}:${state.minor ? 'm' : 'M'}`; updateTransposer(); });
$('tr-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('tr-output').textContent);
    $('tr-msg').textContent = 'Copiado.';
  } catch {
    $('tr-msg').textContent = 'No se pudo copiar; selecciónalo a mano.';
  }
});

$('quiz-next').addEventListener('click', renderQuiz);
$('quiz-show').addEventListener('click', () => {
  if (!quiz.current) return;
  setMode(false);
  if (quiz.current.ext) setExt(quiz.current.ext);
  rotateTo(quiz.current.pos);
  $('wheel').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

setLatin(state.latin);
for (const b of $('mode').children) b.setAttribute('aria-pressed', String(b.dataset.minor === String(state.minor)));
for (const b of $('ext-mode').children) b.setAttribute('aria-pressed', String(b.dataset.ext === state.ext));
renderNumerals();
rotateTo(state.pos, { instant: true });
renderQuiz();
