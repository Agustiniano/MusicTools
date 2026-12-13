// Interfaz del explorador del mástil. La teoría está en fretboard.js; el sonido, en audio.js.
import * as F from './fretboard.js';
import * as A from './audio.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const STORE = 'fretboard';

// ---------- Estado ----------
function load() {
  try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; }
}
const saved = load();
const MODES = ['notes', 'scales', 'arps', 'caged', 'quiz'];
const state = {
  mode: MODES.includes(saved.mode) ? saved.mode : 'notes',
  latin: !!saved.latin,
  rootId: saved.rootId || 'C',
  scaleId: saved.scaleId || 'major',
  chordId: saved.chordId || 'maj',
  quality: saved.quality === 'min' ? 'min' : 'maj',
  shape: saved.shape || 'all',
  cagedBg: saved.cagedBg || 'none',
  labels: saved.labels === 'degrees' ? 'degrees' : 'names',
  naturals: !!saved.naturals,
  highlight: Number.isInteger(saved.highlight) ? saved.highlight : null,
  tuningId: F.findTuning(saved.tuningId).id,
  frets: [12, 15, 19, 22, 24].includes(saved.frets) ? saved.frets : 15,
  flats: !!saved.flats,
  lefty: !!saved.lefty,
  qtype: saved.qtype === 'find' ? 'find' : 'name',
  qmax: saved.qmax || 5,
  qnaturals: saved.qnaturals ?? true,
  qstrings: Array.isArray(saved.qstrings) ? saved.qstrings : null, // null = todas
  // Estado de la sesión (no se guarda)
  selected: null,
  cursor: { s: 0, f: 0 },
  focused: false,
  flash: new Set(),
};

// Parámetros de la URL (por ejemplo, desde el Buscador de escalas): ?mode=scales&root=Eb&scale=minor
{
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode');
  if (MODES.includes(mode) && mode !== 'quiz') state.mode = mode;
  if (F.ROOTS.some((r) => r.id === params.get('root'))) state.rootId = params.get('root');
  if (F.SCALES.some((x) => x.id === params.get('scale'))) state.scaleId = params.get('scale');
  if (F.CHORDS.some((x) => x.id === params.get('chord'))) state.chordId = params.get('chord');
}

function save() {
  const keys = ['mode', 'latin', 'rootId', 'scaleId', 'chordId', 'quality', 'shape', 'cagedBg', 'labels',
    'naturals', 'highlight', 'tuningId', 'frets', 'flats', 'lefty', 'qtype', 'qmax', 'qnaturals', 'qstrings'];
  try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(keys.map((k) => [k, state[k]])))); } catch { /* sin almacenamiento */ }
}

const quiz = { running: false, q: null, results: [], t0: 0, locked: false, answered: null, wrong: null, timer: 0 };

// ---------- Utilidades ----------
const strings = () => F.findTuning(state.tuningId).strings;
const root = () => F.findRoot(state.rootId);
const nn = (n, latin = state.latin) => F.noteName(n, latin);
const chromName = (p, latin = state.latin) => nn(F.chromaticNote(p, state.flats), latin);
const key = (s, f) => `${s}:${f}`;
const stringNum = (s) => F.stringNumber(strings(), s);
const qStringSet = () => {
  const n = strings().length;
  const all = [...Array(n).keys()];
  const set = (state.qstrings || all).filter((s) => s < n);
  return set.length ? set : all;
};
const qMaxFret = () => Math.min(state.qmax, state.frets);

// Nota deletreada para el modo actual (escala, arpegio o acorde CAGED), o null.
function currentSpelled() {
  if (state.mode === 'scales') return F.spell(root(), F.findScale(state.scaleId).f);
  if (state.mode === 'arps') return F.spell(root(), F.findChord(state.chordId).f);
  if (state.mode === 'caged') return F.spell(root(), F.findChord(state.quality).f);
  return null;
}

function nameFor(p) {
  const sp = currentSpelled();
  const d = sp && sp.find((x) => x.pc === p);
  return d ? d.note : F.chromaticNote(p, state.flats);
}

function withOctave(midi, n, latin = state.latin) {
  return nn(n, latin) + F.octaveOf(midi, n);
}

// ---------- Qué se dibuja en cada modo ----------
// Devuelve { dots: Map(clave -> { cls, label }), zones: [], muted: [] }.
function scene() {
  const st = strings();
  const fc = state.frets;
  const dots = new Map();
  const zones = [];
  const muted = [];
  const all = F.positions(st, fc);

  const paint = (spelled, filter = () => true, extra = '') => {
    const map = F.pcMap(spelled);
    for (const p of all) {
      const d = map.get(p.pc);
      if (!d || !filter(p)) continue;
      const label = state.labels === 'degrees' ? d.degree : nn(d.note);
      dots.set(key(p.string, p.fret), { cls: `${d.kind}${extra}`, label });
    }
  };

  if (state.mode === 'notes') {
    for (const p of all) {
      const natural = F.isNatural(p.pc);
      if (state.naturals && !natural) continue;
      let cls = natural ? 'plain' : 'sharp';
      if (state.highlight !== null) cls = p.pc === state.highlight ? 'root' : `${cls} faint`;
      dots.set(key(p.string, p.fret), { cls, label: chromName(p.pc) });
    }
  } else if (state.mode === 'scales' || state.mode === 'arps') {
    paint(currentSpelled());
  } else if (state.mode === 'caged') {
    const shapes = F.cagedShapes(st, root(), state.quality, fc);
    const visible = shapes.filter((s) => state.shape === 'all' || s.shape === state.shape);
    for (const sh of shapes) zones.push({ ...sh, dim: !visible.includes(sh) });
    if (state.cagedBg !== 'none') {
      const id = state.cagedBg === 'pent'
        ? (state.quality === 'maj' ? 'pent-major' : 'pent-minor')
        : (state.quality === 'maj' ? 'major' : 'minor');
      const wins = visible.map(F.shapeWindow);
      const inside = (p) => state.shape === 'all' || wins.some((w) => p.fret >= w.from && p.fret <= w.to);
      paint(F.spell(root(), F.findScale(id).f), inside, ' faint');
    }
    const chord = F.pcMap(currentSpelled());
    for (const sh of visible) {
      sh.frets.forEach((f, s) => {
        if (f === null) {
          if (state.shape !== 'all') muted.push(s);
          return;
        }
        const d = chord.get((st[s] + f) % 12);
        dots.set(key(s, f), { cls: d.kind, label: state.labels === 'degrees' ? d.degree : nn(d.note) });
      });
    }
  } else if (state.mode === 'quiz' && quiz.q) {
    const q = quiz.q;
    if (state.qtype === 'name') {
      dots.set(key(q.string, q.fret), quiz.answered
        ? { cls: quiz.answered.ok ? 'right' : 'root', label: chromName(q.pc) }
        : { cls: 'question', label: '?' });
    } else {
      if (quiz.wrong) dots.set(key(quiz.wrong.s, quiz.wrong.f), { cls: 'wrong', label: chromName((st[quiz.wrong.s] + quiz.wrong.f) % 12) });
      if (quiz.answered) {
        for (const f of F.fretsOf(st, q.string, q.pc, qMaxFret())) dots.set(key(q.string, f), { cls: 'right', label: chromName(q.pc) });
      }
    }
  }
  return { dots, zones, muted };
}

// ---------- Dibujo del mástil ----------
const G = { lm: 30, open: 46, cell: 58, top: 42, sp: 32, bottom: 40 };

function geometry() {
  const n = strings().length;
  const fc = state.frets;
  const boardW = G.cell * fc;
  const nutX = G.lm + G.open;
  const W = nutX + boardW + 16;
  const H = G.top + (n - 1) * G.sp + G.bottom;
  const wire = (f) => nutX + boardW * F.fretX(f, fc);
  const cx = (f) => (f === 0 ? nutX - G.open / 2 : (wire(f - 1) + wire(f)) / 2);
  const mx = (x) => (state.lefty ? W - x : x);
  const y = (s) => G.top + (n - 1 - s) * G.sp;
  return { n, fc, W, H, nutX, wire, cx, mx, y };
}

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function renderBoard() {
  const svg = $('board');
  const g = geometry();
  const st = strings();
  const { dots, zones, muted } = scene();
  svg.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`);
  svg.style.minWidth = `${Math.round(g.W * 0.75)}px`;
  svg.replaceChildren();

  const yTop = g.y(g.n - 1) - G.sp / 2;
  const yBot = g.y(0) + G.sp / 2;
  const xs = (x1, x2) => { const a = g.mx(x1); const b = g.mx(x2); return { x: Math.min(a, b), width: Math.abs(b - a) }; };

  // Madera, marcadores y trastes
  el('rect', { class: 'fb-wood', ...xs(g.nutX, g.wire(g.fc)), y: yTop, height: yBot - yTop, rx: 4 }, svg);
  const midY = (g.y(0) + g.y(g.n - 1)) / 2;
  for (const f of F.INLAYS) {
    if (f > g.fc) continue;
    if (F.isDoubleInlay(f)) {
      el('circle', { class: 'fb-inlay', cx: g.mx(g.cx(f)), cy: midY - G.sp, r: 6 }, svg);
      el('circle', { class: 'fb-inlay', cx: g.mx(g.cx(f)), cy: midY + G.sp, r: 6 }, svg);
    } else {
      el('circle', { class: 'fb-inlay', cx: g.mx(g.cx(f)), cy: midY, r: 6 }, svg);
    }
  }
  for (let f = 1; f <= g.fc; f++) {
    el('line', { class: 'fb-wire', x1: g.mx(g.wire(f)), x2: g.mx(g.wire(f)), y1: yTop, y2: yBot }, svg);
    const num = el('text', { class: 'fb-num', x: g.mx(g.cx(f)), y: yBot + 18 }, svg);
    num.textContent = f;
  }
  el('line', { class: 'fb-nut', x1: g.mx(g.nutX), x2: g.mx(g.nutX), y1: yTop + 2, y2: yBot - 2 }, svg);

  // Zonas CAGED (detrás de las cuerdas)
  for (const z of zones) {
    const x1 = z.min === 0 ? g.nutX - G.open + 4 : g.wire(z.min - 1) + 2;
    const x2 = g.wire(z.max) - 2;
    const used = z.frets.map((f, s) => (f === null ? null : s)).filter((s) => s !== null);
    const sTop = Math.max(...used);
    const sBot = Math.min(...used);
    el('rect', {
      class: `zone z-${z.shape}${z.dim ? ' dim' : ''}`, ...xs(x1, x2),
      y: g.y(sTop) - G.sp / 2 + 3, height: g.y(sBot) - g.y(sTop) + G.sp - 6, rx: 10,
    }, svg);
    const tag = el('text', { class: `zone-tag z-${z.shape}${z.dim ? ' dim' : ''}`, x: g.mx((x1 + x2) / 2), y: yTop - 10 }, svg);
    tag.textContent = z.shape;
  }

  // Cuerdas y nombres al aire
  for (let s = 0; s < g.n; s++) {
    const w = 1 + (st[s] < 50 ? 1.4 : st[s] < 56 ? 0.8 : 0.2);
    const isTarget = state.mode === 'quiz' && state.qtype === 'find' && quiz.q && quiz.q.string === s;
    el('line', {
      class: 'fb-string', x1: g.mx(g.nutX - G.open + 6), x2: g.mx(g.wire(g.fc)), y1: g.y(s), y2: g.y(s),
      'stroke-width': isTarget ? w + 2 : w, ...(isTarget ? { style: 'stroke: var(--accent)' } : {}),
    }, svg);
    const name = el('text', { class: 'fb-sname', x: g.mx(G.lm / 2), y: g.y(s) }, svg);
    name.textContent = chromName(st[s] % 12);
  }

  // Zona fuera del quiz (trastes o cuerdas excluidas)
  if (state.mode === 'quiz') {
    const max = qMaxFret();
    if (max < g.fc) el('rect', { class: 'fb-out', ...xs(g.wire(max), g.wire(g.fc)), y: yTop, height: yBot - yTop }, svg);
    const set = qStringSet();
    for (let s = 0; s < g.n; s++) {
      if (!set.includes(s)) el('rect', { class: 'fb-out', ...xs(G.lm, g.wire(Math.min(max, g.fc))), y: g.y(s) - G.sp / 2, height: G.sp }, svg);
    }
  }

  // Celdas para hacer clic
  for (let s = 0; s < g.n; s++) {
    for (let f = 0; f <= g.fc; f++) {
      const x1 = f === 0 ? G.lm : g.wire(f - 1);
      const x2 = f === 0 ? g.nutX : g.wire(f);
      el('rect', { class: 'fb-cell', ...xs(x1, x2), y: g.y(s) - G.sp / 2, height: G.sp, 'data-s': s, 'data-f': f }, svg);
    }
  }

  // Cuerdas que no suenan en la forma CAGED elegida
  for (const s of muted) {
    const t = el('text', { class: 'fb-sname', x: g.mx(g.nutX - G.open / 2), y: g.y(s) }, svg);
    t.textContent = '×';
  }

  // Puntos
  for (const [k, d] of dots) {
    const [s, f] = k.split(':').map(Number);
    const grp = el('g', { class: `dot ${d.cls}${state.flash.has(k) ? ' flash' : ''}` }, svg);
    el('circle', { cx: g.mx(g.cx(f)), cy: g.y(s), r: 12.5 }, grp);
    const t = el('text', { x: g.mx(g.cx(f)), y: g.y(s) + 0.5 }, grp);
    t.textContent = d.label;
    if (d.label.length > 2) t.setAttribute('style', 'font-size: 9.5px');
  }

  // Selección, unísonos y cursor del teclado
  if (state.selected && state.mode !== 'quiz') {
    const { s, f } = state.selected;
    for (const u of F.unisons(st, g.fc, st[s] + f)) {
      const same = u.string === s && u.fret === f;
      el('circle', { class: `ring${same ? '' : ' unison'}`, cx: g.mx(g.cx(u.fret)), cy: g.y(u.string), r: 16 }, svg);
    }
  }
  if (state.focused) {
    el('circle', { class: 'ring cursor', cx: g.mx(g.cx(state.cursor.f)), cy: g.y(state.cursor.s), r: 18 }, svg);
  }
}

// ---------- Leyenda, información y explicación ----------
const KIND_NAMES = { root: 'Raíz', third: '3.ª', fifth: '5.ª', seventh: '7.ª', other: 'Otros grados' };

function renderLegend() {
  const items = [];
  if (state.mode === 'notes') {
    items.push(['plain', 'Natural'], ['sharp', 'Alterada']);
    if (state.highlight !== null) items.push(['root', `Resaltada: ${chromName(state.highlight)}`]);
  } else if (state.mode === 'scales' || state.mode === 'arps' || state.mode === 'caged') {
    if (state.mode === 'caged') for (const s of F.CAGED_ORDER) items.push([`zone z-${s}`, `Forma ${s}`]);
    const kinds = new Set(currentSpelled().map((d) => d.kind));
    for (const k of ['root', 'third', 'fifth', 'seventh', 'other']) if (kinds.has(k)) items.push([k, KIND_NAMES[k]]);
  }
  $('legend').replaceChildren(...items.map(([cls, label]) => {
    const li = document.createElement('li');
    const sw = document.createElement('span');
    sw.className = `swatch ${cls === 'plain' ? 'other' : cls}`;
    li.append(sw, label);
    return li;
  }));
}

function renderInfo() {
  const info = $('info');
  if (state.mode === 'quiz') { info.textContent = 'Las zonas sombreadas quedan fuera del quiz.'; return; }
  if (!state.selected) { info.textContent = 'Toca cualquier traste para oír la nota y ver dónde más suena igual.'; return; }
  const st = strings();
  const { s, f } = state.selected;
  const midi = st[s] + f;
  const n = nameFor(midi % 12);
  const others = F.unisons(st, state.frets, midi).filter((u) => !(u.string === s && u.fret === f));
  const where = others.length
    ? ` Misma altura en: ${others.map((u) => `cuerda ${stringNum(u.string)}, traste ${u.fret}`).join(' · ')}.`
    : ' No hay otra posición con la misma altura en este rango.';
  info.textContent = `Cuerda ${stringNum(s)}, ${f === 0 ? 'al aire' : `traste ${f}`}: ${withOctave(midi, n)} (${withOctave(midi, n, !state.latin)}).${where}`;
}

function esc(t) { return String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]); }

function spelledList(sp) {
  return `<ul class="spelled">${sp.map((d) => `<li><b>${esc(nn(d.note))}</b><span>${esc(d.degree)}</span></li>`).join('')}</ul>`;
}

function renderLearn() {
  const box = $('learn');
  const r = nn(root());
  let html = '';
  if (state.mode === 'notes') {
    html = `<h2>Las notas del mástil</h2>
      <p>Cada traste sube un semitono. Entre Mi y Fa, y entre Si y Do, no hay nota intermedia: por eso esos pares quedan en trastes vecinos.</p>
      <p>En el traste 12 (marcado con dos puntos) se repite la cuerda al aire una octava más aguda, y todo el mástil vuelve a empezar.</p>
      <p>Toca una nota: los anillos punteados muestran dónde suena <em>exactamente</em> la misma altura en otras cuerdas. En afinación estándar es el traste 5 de la cuerda de abajo (el traste 4 entre la 3.ª y la 2.ª).</p>
      <p class="muted small">Prueba a resaltar una sola nota para ver su dibujo a lo largo del mástil, o a mostrar solo las naturales.</p>`;
  } else if (state.mode === 'scales') {
    const sc = F.findScale(state.scaleId);
    const sp = currentSpelled();
    html = `<h2>${esc(r)} ${esc(sc.name.toLowerCase())}</h2>${spelledList(sp)}
      <p>${esc(sc.info)}</p>
      <p class="muted small">Cambia a «Grados» para ver la función de cada nota en lugar de su nombre. La raíz va en color de acento; las 3.ª, 5.ª y 7.ª, con los colores de la leyenda.</p>`;
  } else if (state.mode === 'arps') {
    const ch = F.findChord(state.chordId);
    html = `<h2>Arpegio de ${esc(r + ch.suffix)} · ${esc(ch.name.toLowerCase())}</h2>${spelledList(currentSpelled())}
      <p>Un arpegio son las notas de un acorde tocadas una a una. Aprender dónde están la raíz, la 3.ª y la 5.ª en cada zona del mástil te permite improvisar siguiendo los acordes.</p>
      <p class="muted small">Pulsa «Tocar» para oírlo de grave a agudo.</p>`;
  } else if (state.mode === 'caged') {
    const ok = F.hasStandardIntervals(strings());
    html = `<h2>Sistema CAGED · ${esc(r)}${state.quality === 'min' ? 'm' : ''}</h2>
      <p>Las cinco formas abiertas de acorde (C, A, G, E y D) se pueden mover por el mástil con cejilla. Encadenadas en ese orden cubren todo el mástil y se repiten cada 12 trastes: cada forma comparte notas con la siguiente.</p>
      <p>Elige una forma para verla sola, con la escala de fondo en su zona: así aprendes la escala alrededor de una digitación de acorde que ya conoces. Las cuerdas con × no suenan.</p>
      ${ok ? '' : '<p><b>Esta afinación no admite las formas CAGED.</b> Usa la estándar, medio tono abajo o un tono abajo.</p>'}
      <p class="credit">CAGED es un método de enseñanza tradicional de la guitarra; los dibujos de esta página son originales.</p>`;
  } else {
    html = `<h2>Quiz de notas</h2>
      <p><b>¿Qué nota es?</b> Se marca un traste y eliges su nombre. Con el teclado puedes responder las naturales con las letras C D E F G A B.</p>
      <p><b>Encuentra la nota:</b> se resalta una cuerda y tocas un traste donde esté la nota pedida (cualquier octava vale).</p>
      <p class="muted small">Empieza con pocos trastes, solo naturales y una o dos cuerdas; amplía el rango cuando aciertes casi siempre. Un buen truco: aprende primero las notas de las cuerdas 6 y 5, que son las raíces de casi todas las formas de acorde.</p>`;
  }
  box.innerHTML = html;
}

// ---------- Controles ----------
function fillSelect(sel, items, value) {
  sel.replaceChildren(...items.map(([v, label]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    o.selected = String(v) === String(value);
    return o;
  }));
}

function setPressed(groupId, attr, value) {
  for (const b of $(groupId).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value)));
}

function renderControls() {
  setPressed('mode', 'mode', state.mode);
  setPressed('notation', 'latin', state.latin);
  setPressed('quality', 'quality', state.quality);
  setPressed('shape', 'shape', state.shape);
  setPressed('labels', 'labels', state.labels);
  setPressed('acc', 'flats', state.flats);
  setPressed('qtype', 'qtype', state.qtype);
  for (const node of document.querySelectorAll('[data-show]')) node.hidden = !node.dataset.show.split(' ').includes(state.mode);

  fillSelect($('root'), F.ROOTS.map((r) => [r.id, nn(r)]), state.rootId);
  fillSelect($('scale'), F.SCALES.map((s) => [s.id, s.name]), state.scaleId);
  fillSelect($('chord'), F.CHORDS.map((c) => [c.id, `${c.name} (${nn(root())}${c.suffix})`]), state.chordId);
  fillSelect($('tuning'), F.TUNINGS.map((t) => [t.id, t.name]), state.tuningId);
  $('frets').value = state.frets;
  $('caged-bg').value = state.cagedBg;
  $('qmax').value = state.qmax;
  $('naturals').checked = state.naturals;
  $('qnaturals').checked = state.qnaturals;
  $('lefty').checked = state.lefty;
  $('caged-unsupported').hidden = !(state.mode === 'caged' && !F.hasStandardIntervals(strings()));

  // Chips de resaltado
  const pcs = [...Array(12).keys()].filter((p) => !state.naturals || F.isNatural(p));
  const chip = (label, value) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.pc = value;
    b.textContent = label;
    b.setAttribute('aria-pressed', String(String(state.highlight) === String(value)));
    return b;
  };
  $('highlight').replaceChildren(chip('Ninguna', 'null'), ...pcs.map((p) => chip(chromName(p), p)));

  // Chips de cuerdas del quiz
  const set = qStringSet();
  $('qstrings').replaceChildren(...strings().map((open, s) => {
    const b = chip(`${stringNum(s)} (${chromName(open % 12)})`, s);
    b.dataset.string = s;
    delete b.dataset.pc;
    b.setAttribute('aria-pressed', String(set.includes(s)));
    return b;
  }).reverse());
}

function renderQuiz() {
  if (state.mode !== 'quiz') return;
  const stats = F.quizStats(quiz.results);
  const avg = stats.avgMs != null ? ` · Tiempo medio: ${(stats.avgMs / 1000).toFixed(1)} s` : '';
  $('quiz-score').textContent = `Aciertos: ${stats.right} de ${stats.total}${stats.total ? ` (${stats.pct} %)` : ''} · Racha: ${stats.streak}${avg}`;
  $('quiz-start').textContent = quiz.running ? 'Reiniciar' : 'Empezar';

  const answers = $('answers');
  answers.hidden = state.qtype !== 'name';
  const pcs = [...Array(12).keys()].filter((p) => !state.qnaturals || F.isNatural(p));
  answers.replaceChildren(...pcs.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.dataset.pc = p;
    b.textContent = F.pitchLabel(p, state.latin);
    b.disabled = !quiz.running || !!quiz.answered;
    if (quiz.answered && quiz.q) {
      if (p === quiz.q.pc) b.classList.add('right');
      else if (p === quiz.answered.pc) b.classList.add('wrong');
    }
    return b;
  }));
}

function render() {
  renderControls();
  renderBoard();
  renderLegend();
  renderInfo();
  renderLearn();
  renderQuiz();
}

// ---------- Interacción con el mástil ----------
function activate(s, f) {
  const midi = strings()[s] + f;
  state.cursor = { s, f };
  if (state.mode === 'quiz') {
    if (state.qtype === 'find' && quiz.running && quiz.q && !quiz.answered) answerFind(s, f);
    else A.playNote(midi);
    renderBoard();
    return;
  }
  A.playNote(midi);
  state.selected = { s, f };
  renderBoard();
  renderInfo();
}

// pointerdown en lugar de click: el mástil se vuelve a dibujar al tomar el foco y el clic se perdería.
$('board').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const cell = e.target.closest('.fb-cell');
  if (cell) activate(Number(cell.dataset.s), Number(cell.dataset.f));
});
// El cursor solo se muestra al llegar con el teclado.
$('board').addEventListener('focus', () => {
  state.focused = $('board').matches(':focus-visible');
  if (state.focused) renderBoard();
});
$('board').addEventListener('blur', () => { state.focused = false; renderBoard(); });
$('board').addEventListener('keydown', (e) => {
  const c = state.cursor;
  const n = strings().length;
  const dir = state.lefty ? -1 : 1;
  let handled = true;
  if (e.key === 'ArrowRight') c.f = Math.min(state.frets, Math.max(0, c.f + dir));
  else if (e.key === 'ArrowLeft') c.f = Math.min(state.frets, Math.max(0, c.f - dir));
  else if (e.key === 'ArrowUp') c.s = Math.min(n - 1, c.s + 1);
  else if (e.key === 'ArrowDown') c.s = Math.max(0, c.s - 1);
  else if (e.key === 'Enter' || e.key === ' ') activate(c.s, c.f);
  else handled = false;
  if (!handled) return;
  e.preventDefault();
  state.focused = true;
  if (e.key.startsWith('Arrow')) {
    const midi = strings()[c.s] + c.f;
    $('info').textContent = `Cursor: cuerda ${stringNum(c.s)}, ${c.f === 0 ? 'al aire' : `traste ${c.f}`}. Pulsa Enter para tocar.`;
    if (state.mode !== 'quiz') $('info').textContent += ` ${withOctave(midi, nameFor(midi % 12))}`;
    renderBoard();
  }
});

// ---------- Reproducción ----------
// Elige una posición para cada nota, cerca de la anterior, para resaltarla mientras suena.
function pathFor(midis) {
  const st = strings();
  let prev = null;
  return midis.map((m) => {
    const opts = F.unisons(st, state.frets, m);
    if (!opts.length) return null;
    const best = prev
      ? opts.reduce((a, b) => (Math.abs(b.fret - prev.fret) + Math.abs(b.string - prev.string) * 0.5
        < Math.abs(a.fret - prev.fret) + Math.abs(a.string - prev.string) * 0.5 ? b : a))
      : opts.reduce((a, b) => (b.fret < a.fret ? b : a));
    prev = best;
    return key(best.string, best.fret);
  });
}

function flashSteps(stepsKeys) {
  return (i) => {
    state.flash = new Set(i < 0 ? [] : stepsKeys[i]);
    renderBoard();
  };
}

function play() {
  const st = strings();
  if (state.mode === 'scales' || state.mode === 'arps') {
    const midis = F.ascending(currentSpelled(), Math.min(...st));
    const path = pathFor(midis).map((k) => (k ? [k] : []));
    A.sequence(midis, { step: state.mode === 'arps' ? 0.38 : 0.3, onStep: flashSteps(path) });
  } else if (state.mode === 'caged') {
    const shapes = F.cagedShapes(st, root(), state.quality, state.frets)
      .filter((s) => state.shape === 'all' || s.shape === state.shape);
    if (!shapes.length) return;
    const groups = shapes.map((sh) => sh.frets.map((f, s) => (f === null ? null : st[s] + f)).filter((m) => m !== null));
    const keys = shapes.map((sh) => sh.frets.map((f, s) => (f === null ? null : key(s, f))).filter(Boolean));
    A.sequence(groups, { step: 1.1, onStep: flashSteps(keys) });
  }
}

// ---------- Quiz ----------
function nextQuestion() {
  clearTimeout(quiz.timer);
  const st = strings();
  const prev = quiz.q;
  const pos = F.pickPosition(Math.random, {
    strings: st, stringSet: qStringSet(), maxFret: qMaxFret(), naturalsOnly: state.qnaturals,
    avoid: prev && prev.fret != null ? prev : null,
  });
  quiz.answered = null;
  quiz.wrong = null;
  quiz.q = pos;
  quiz.t0 = performance.now();
  if (!pos) {
    $('quiz-prompt').textContent = 'No hay notas que preguntar con estas opciones.';
  } else if (state.qtype === 'name') {
    $('quiz-prompt').textContent = `¿Qué nota es? Cuerda ${stringNum(pos.string)}, ${pos.fret === 0 ? 'al aire' : `traste ${pos.fret}`}.`;
  } else {
    quiz.q = { string: pos.string, pc: pos.pc, fret: null };
    $('quiz-prompt').textContent = `Encuentra ${chromName(pos.pc)} en la cuerda ${stringNum(pos.string)}.`;
  }
  renderBoard();
  renderQuiz();
}

function finish(ok, extra) {
  quiz.results.push({ ok, ms: ok ? performance.now() - quiz.t0 : null });
  const p = $('quiz-prompt');
  p.replaceChildren();
  const mark = document.createElement('span');
  mark.className = ok ? 'ok' : 'ko';
  mark.textContent = ok ? '¡Bien! ' : 'Casi. ';
  p.append(mark, extra);
  renderBoard();
  renderQuiz();
  quiz.timer = setTimeout(nextQuestion, ok ? 900 : 2000);
}

function answerName(p) {
  if (!quiz.running || !quiz.q || quiz.answered) return;
  const q = quiz.q;
  const ok = p === q.pc;
  quiz.answered = { ok, pc: p };
  A.playNote(strings()[q.string] + q.fret);
  finish(ok, ok ? `Es ${chromName(q.pc)}.` : `Era ${F.pitchLabel(q.pc, state.latin)}.`);
}

function answerFind(s, f) {
  const st = strings();
  const q = quiz.q;
  A.playNote(st[s] + f);
  if (s !== q.string) {
    $('quiz-prompt').textContent = `Esa es la cuerda ${stringNum(s)}. Busca ${chromName(q.pc)} en la cuerda ${stringNum(q.string)}.`;
    return;
  }
  const ok = (st[s] + f) % 12 === q.pc;
  quiz.answered = { ok };
  if (!ok) quiz.wrong = { s, f };
  const frets = F.fretsOf(st, q.string, q.pc, qMaxFret());
  finish(ok, ok
    ? `${chromName(q.pc)} está en ${frets.length > 1 ? 'los trastes' : 'el traste'} ${frets.join(' y ')} de esa cuerda.`
    : `Tocaste ${chromName((st[s] + f) % 12)}. ${chromName(q.pc)} está en ${frets.length > 1 ? 'los trastes' : 'el traste'} ${frets.join(' y ')}.`);
}

function resetQuiz() {
  clearTimeout(quiz.timer);
  Object.assign(quiz, { running: false, q: null, results: [], answered: null, wrong: null });
  $('quiz-prompt').textContent = 'Pulsa «Empezar» para la primera pregunta.';
}

$('quiz-start').addEventListener('click', () => {
  quiz.running = true;
  quiz.results = [];
  nextQuestion();
});
$('answers').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-pc]');
  if (b) answerName(Number(b.dataset.pc));
});
document.addEventListener('keydown', (e) => {
  if (state.mode !== 'quiz' || state.qtype !== 'name' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input, select, textarea')) return;
  const i = 'cdefgab'.indexOf(e.key.toLowerCase());
  if (i < 0 || e.key.length !== 1) return;
  answerName([0, 2, 4, 5, 7, 9, 11][i]);
});

// ---------- Eventos de los controles ----------
function update(changes, { keepSelection = true } = {}) {
  Object.assign(state, changes);
  if (!keepSelection) state.selected = null;
  A.stop();
  state.flash = new Set();
  save();
  render();
}

function onGroup(id, attr, fn) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset[attr] !== undefined) fn(b.dataset[attr]);
  });
}

onGroup('mode', 'mode', (mode) => { if (mode !== 'quiz') resetQuiz(); update({ mode }, { keepSelection: false }); });
onGroup('notation', 'latin', (v) => update({ latin: v === 'true' }));
onGroup('quality', 'quality', (quality) => update({ quality }));
onGroup('shape', 'shape', (shape) => update({ shape }));
onGroup('labels', 'labels', (labels) => update({ labels }));
onGroup('acc', 'flats', (v) => update({ flats: v === 'true' }));
onGroup('qtype', 'qtype', (qtype) => { resetQuiz(); update({ qtype }); });
onGroup('highlight', 'pc', (v) => update({ highlight: v === 'null' ? null : Number(v) }));
onGroup('qstrings', 'string', (v) => {
  const s = Number(v);
  const set = qStringSet();
  const next = set.includes(s) ? set.filter((x) => x !== s) : [...set, s];
  if (!next.length) return; // siempre al menos una cuerda
  update({ qstrings: next.length === strings().length ? null : next });
  if (quiz.running) nextQuestion();
});

$('root').addEventListener('change', (e) => update({ rootId: e.target.value }));
$('scale').addEventListener('change', (e) => update({ scaleId: e.target.value }));
$('chord').addEventListener('change', (e) => update({ chordId: e.target.value }));
$('caged-bg').addEventListener('change', (e) => update({ cagedBg: e.target.value }));
$('tuning').addEventListener('change', (e) => {
  resetQuiz();
  state.cursor = { s: 0, f: 0 };
  update({ tuningId: e.target.value, qstrings: null }, { keepSelection: false });
});
$('frets').addEventListener('change', (e) => {
  const frets = Number(e.target.value);
  state.cursor.f = Math.min(state.cursor.f, frets);
  const sel = state.selected && state.selected.f > frets;
  update({ frets }, { keepSelection: !sel });
});
$('naturals').addEventListener('change', (e) => {
  const highlight = e.target.checked && state.highlight !== null && !F.isNatural(state.highlight) ? null : state.highlight;
  update({ naturals: e.target.checked, highlight });
});
$('lefty').addEventListener('change', (e) => update({ lefty: e.target.checked }));
$('qmax').addEventListener('change', (e) => { update({ qmax: Number(e.target.value) }); if (quiz.running) nextQuestion(); });
$('qnaturals').addEventListener('change', (e) => { update({ qnaturals: e.target.checked }); if (quiz.running) nextQuestion(); });
$('play').addEventListener('click', play);

render();
