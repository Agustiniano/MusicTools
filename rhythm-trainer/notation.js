// Dibuja un ejercicio rítmico como partitura de percusión (una sola línea) en SVG.
// Es puro: devuelve el SVG como texto y una función para ubicar posiciones,
// así que se puede probar con Node. Los colores salen de clases CSS (tema).

import { flatten, countSyllable } from './patterns.js';

const LEFT = 60; // clave y cifra de compás
const BW = 72; // ancho de un pulso
const PADL = 16; // margen al inicio de cada compás
const LINE = 60; // altura de la línea del pentagrama
const STEM_TOP = 26;
const HEIGHT = 112;

const near = (a, b) => Math.abs(a - b) < 1e-6;
const beamCount = (d) => (d >= 1 ? 0 : near(d, 1 / 4) ? 2 : 1);
const isDotted = (d) => near(d, 3 / 4) || near(d, 3 / 2);
const f = (n) => Math.round(n * 10) / 10;

/** Silencios dibujados con trazos propios, centrados en x. */
function restGlyph(d, x) {
  if (near(d, 2)) return `<rect class="rest-fill" x="${f(x - 7)}" y="${LINE - 6}" width="14" height="6"/>`;
  if (near(d, 1)) {
    return `<path class="rest" d="M${f(x - 3)} 42 L${f(x + 4)} 51 L${f(x - 3)} 59 L${f(x + 4)} 67 ` +
      `Q${f(x - 5)} 64 ${f(x - 1)} 75" />`;
  }
  const dots = near(d, 1 / 4) ? [54, 63] : [56];
  const top = dots[0] - 4;
  let s = `<path class="rest" d="M${f(x + 5)} ${top} L${f(x - 1)} 74" />`;
  for (const y of dots) {
    s += `<circle class="rest-fill" cx="${f(x - 3)}" cy="${y}" r="2.8"/>` +
      `<path class="rest" d="M${f(x - 4)} ${y + 1} Q${f(x + 1)} ${y + 4} ${f(x + 5 - (y - top) * 0.25)} ${y - 3}" />`;
  }
  return s;
}

/**
 * @param {string[][]} exercise  Compases con sus celdas (ver patterns.js).
 * @param {number} beats  Pulsos de negra por compás.
 * @param {object} [o]
 * @param {boolean} [o.count]  Muestra el conteo bajo cada figura.
 * @param {Array<{grade: string}>} [o.results]  Calificación de cada nota (por índice de nota).
 * @param {Array<{beats: number, grade: string}>} [o.taps]  Toques del usuario, en pulsos desde el inicio.
 * @param {boolean} [o.timeSig=true]  Dibuja la cifra de compás.
 * @param {boolean} [o.final=true]  Termina con doble barra final.
 * @returns {{ svg: string, width: number, height: number, xOf: (beats: number) => number }}
 */
export function renderRhythm(exercise, beats, { count = false, results = null, taps = null, timeSig = true, final = true } = {}) {
  const measureW = PADL + beats * BW;
  const width = LEFT + exercise.length * measureW + 10;
  const xOf = (pos) => {
    const m = Math.min(exercise.length - 1, Math.max(0, Math.floor(pos / beats + 1e-9)));
    return LEFT + m * measureW + PADL + (pos - m * beats) * BW + 6;
  };

  const parts = [];
  // Línea, clave de percusión y cifra de compás.
  parts.push(`<line class="staff" x1="6" y1="${LINE}" x2="${width - 4}" y2="${LINE}" />`);
  parts.push(`<rect class="ink" x="14" y="50" width="4" height="20"/><rect class="ink" x="22" y="50" width="4" height="20"/>`);
  if (timeSig) parts.push(`<text class="timesig" x="44" y="56">${beats}</text><text class="timesig" x="44" y="78">4</text>`);

  // Barras de compás.
  for (let m = 1; m <= exercise.length; m++) {
    const x = LEFT + m * measureW;
    if (m < exercise.length || !final) parts.push(`<line class="bar" x1="${x}" y1="44" x2="${x}" y2="76" />`);
    else parts.push(`<line class="bar" x1="${x - 6}" y1="44" x2="${x - 6}" y2="76" /><rect class="ink" x="${x - 3}" y="44" width="4" height="32"/>`);
  }

  const figs = flatten(exercise);
  // Agrupa por celda para las barras de unión.
  const groups = new Map();
  for (const fig of figs) {
    const key = `${fig.measure}-${fig.cell}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fig);
  }

  for (const group of groups.values()) {
    const beamed = group.filter((g) => !g.rest && g.d < 1);
    const useBeam = beamed.length >= 2;
    for (const fig of group) {
      const x = xOf(fig.start);
      if (fig.rest) {
        parts.push(restGlyph(fig.d, x));
      } else {
        const grade = results?.[fig.onset]?.grade;
        const cls = `note${fig.d >= 2 ? ' hollow' : ''}${grade ? ` grade-${grade}` : ''}`;
        const sx = f(x + 5.6);
        parts.push(`<g class="${cls}" data-onset="${fig.onset}">` +
          `<ellipse cx="${f(x)}" cy="${LINE}" rx="6.6" ry="4.6" transform="rotate(-20 ${f(x)} ${LINE})"/>` +
          `<line class="stem" x1="${sx}" y1="${LINE - 1}" x2="${sx}" y2="${STEM_TOP}" /></g>`);
        if (isDotted(fig.d)) parts.push(`<circle class="ink" cx="${f(x + 12)}" cy="${LINE - 3}" r="2"/>`);
        if (!useBeam) {
          for (let k = 0; k < beamCount(fig.d); k++) {
            const y = STEM_TOP + k * 7;
            parts.push(`<path class="flag" d="M${sx} ${y} q2 7 8 11 q3 3 0 9" />`);
          }
        }
      }
      if (count) {
        const syl = countSyllable(fig.startInMeasure, fig.tuplet);
        parts.push(`<text class="count${fig.rest ? ' rest-count' : ''}" x="${f(x)}" y="104">${fig.rest ? `(${syl})` : syl}</text>`);
      }
    }
    if (useBeam) {
      const sxs = beamed.map((g) => xOf(g.start) + 5.6);
      const x1 = sxs[0];
      const x2 = sxs[sxs.length - 1];
      parts.push(`<rect class="ink" x="${f(x1 - 0.8)}" y="${STEM_TOP}" width="${f(x2 - x1 + 1.6)}" height="5"/>`);
      // Segunda barra para las semicorcheas: une vecinas o deja un trazo corto.
      beamed.forEach((g, i) => {
        if (beamCount(g.d) < 2) return;
        const next = beamed[i + 1];
        const prev = beamed[i - 1];
        if (next && beamCount(next.d) === 2) {
          parts.push(`<rect class="ink" x="${f(sxs[i] - 0.8)}" y="${STEM_TOP + 7}" width="${f(sxs[i + 1] - sxs[i] + 1.6)}" height="5"/>`);
        } else if (!(prev && beamCount(prev.d) === 2)) {
          const left = i > 0;
          const x = left ? sxs[i] - 9 : sxs[i] - 0.8;
          parts.push(`<rect class="ink" x="${f(x)}" y="${STEM_TOP + 7}" width="9.8" height="5"/>`);
        }
      });
      if (group[0].tuplet) {
        parts.push(`<text class="tuplet" x="${f((x1 + x2) / 2)}" y="${STEM_TOP - 5}">${group[0].tuplet}</text>`);
      }
    }
  }

  // Toques del usuario: una marca bajo la línea en el momento en que tocó.
  if (taps) {
    for (const t of taps) {
      const x = f(xOf(t.beats));
      parts.push(t.grade === 'extra'
        ? `<path class="tap tap-extra" d="M${x - 4} 81 l8 8 m0 -8 l-8 8" />`
        : `<line class="tap tap-${t.grade}" x1="${x}" y1="80" x2="${x}" y2="91" />`);
    }
  }

  parts.push(`<line class="playhead" x1="0" y1="20" x2="0" y2="92" />`);
  const svg = `<svg class="rhythm" viewBox="0 0 ${width} ${HEIGHT}" width="${width}" height="${HEIGHT}" ` +
    `role="img" aria-label="Ritmo de ${exercise.length === 1 ? 'un compás' : `${exercise.length} compases`} de ${beats}/4">${parts.join('')}</svg>`;
  return { svg, width, height: HEIGHT, xOf };
}
