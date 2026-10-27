// Original inline SVG artwork. Art shows only what the player can observe.
import { stageOf } from '../core/engine.js';

const svg = (body, label = '', vb = '0 0 100 100') =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"'}>${body}</svg>`;

const C = {
  soil: '#7a5536', soilDark: '#5c3d25', leaf: '#3f8f3a', leafDark: '#2d6b2a', stalk: '#6aa84f', dry: '#b98b4e',
  tassel: '#e3c14a', silk: '#d98c5f', husk: '#9cc46a', bag: '#efe3c8', bagLine: '#b9a77f', flower: '#f2c230',
  water: '#4a90d9', mulch: '#9b7b4f', darkSquash: '#2f6b2f', lightSquash: '#d9e6a3', pod: '#7fb24a', podDry: '#c2a56b',
};

function ground(plot) {
  let g = `<rect x="0" y="80" width="100" height="20" fill="${C.soil}"/>`;
  if (plot && plot.mulched) g += `<g fill="${C.mulch}">${[8, 22, 36, 58, 72, 88].map((x, i) => `<rect x="${x}" y="${80 + (i % 2) * 3}" width="9" height="3" rx="1.5"/>`).join('')}</g>`;
  if (plot && plot.wateredAt !== null && plot.wateredAt !== undefined && plot.watered) g += `<path d="M84 70 q4 6 0 9 q-4 -3 0 -9z" fill="${C.water}"/>`;
  return g;
}

function sprout(h = 12) {
  return `<path d="M50 80 v-${h}" stroke="${C.stalk}" stroke-width="3"/><path d="M50 ${80 - h} q-10 -6 -14 2 q8 2 14 -2z M50 ${80 - h} q10 -6 14 2 q-8 2 -14 -2z" fill="${C.leaf}"/>`;
}

function bagShape(x, y, w, h) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${C.bag}" stroke="${C.bagLine}" stroke-width="1.2"/><path d="M${x} ${y + 3} h${w}" stroke="${C.bagLine}" stroke-width="1"/>`;
}

function cornArt(plot, stage) {
  if (stage === 'seedling') return sprout(10);
  if (stage === 'growing') return `<path d="M50 80 v-34" stroke="${C.stalk}" stroke-width="4"/><path d="M50 62 q-18 -4 -22 6 q12 0 22 -6z M50 52 q18 -4 22 6 q-12 0 -22 -6z" fill="${C.leaf}"/>`;
  const dry = stage === 'dry-ear';
  const stalkColor = dry ? C.dry : C.stalk;
  let s = `<path d="M50 80 V18" stroke="${stalkColor}" stroke-width="4"/>`;
  s += `<path d="M50 66 q-22 -6 -27 6 q14 0 27 -6z M50 52 q22 -6 27 6 q-14 0 -27 -6z M50 38 q-18 -4 -22 4 q12 0 22 -4z" fill="${dry ? C.dry : C.leaf}"/>`;
  // tassel
  if (plot.tasselBagged) s += bagShape(42, 6, 16, 16);
  else if (stage !== 'bag-stage') s += `<g stroke="${dry ? C.dry : C.tassel}" stroke-width="2" fill="none"><path d="M50 18 l-8 -10 M50 18 l0 -12 M50 18 l8 -10 M50 18 l-12 -4 M50 18 l12 -4"/></g>`;
  else s += `<path d="M50 18 v-8" stroke="${C.leafDark}" stroke-width="3"/>`;
  // ear
  const earFill = dry ? C.dry : stage === 'fresh-ear' ? C.husk : C.leafDark;
  const ear = `<ellipse cx="60" cy="50" rx="6" ry="11" fill="${earFill}" stroke="${C.leafDark}" stroke-width="1"/>`;
  if (plot.earBagged) s += ear + bagShape(53, 37, 14, 24);
  else {
    s += ear;
    if (stage === 'flowering' || stage === 'pollinated') s += `<path d="M60 39 q4 -6 8 -6 M60 39 q2 -7 5 -9 M60 39 q6 -4 10 -2" stroke="${stage === 'pollinated' ? C.dry : C.silk}" stroke-width="1.5" fill="none"/>`;
  }
  return s;
}

function beanArt(plot, plant, stage) {
  if (stage === 'seedling') return sprout(9);
  if (stage === 'growing') return `<path d="M50 80 v-22" stroke="${C.stalk}" stroke-width="3"/><g fill="${C.leaf}"><ellipse cx="42" cy="62" rx="8" ry="5"/><ellipse cx="58" cy="58" rx="8" ry="5"/></g>`;
  const det = plant.look === 'determinate';
  const dry = stage === 'dry-pods';
  const leaf = dry ? C.dry : C.leaf;
  let s = '';
  if (det) {
    s += `<path d="M50 80 v-34" stroke="${dry ? C.dry : C.stalk}" stroke-width="3"/>`;
    s += `<g fill="${leaf}"><ellipse cx="38" cy="62" rx="10" ry="6"/><ellipse cx="62" cy="58" rx="10" ry="6"/><ellipse cx="42" cy="50" rx="9" ry="5"/><ellipse cx="58" cy="46" rx="9" ry="5"/></g>`;
    if (stage === 'buds' || stage === 'flowering') s += `<g fill="#f4f0ff" stroke="#9a7fc9" stroke-width="1"><circle cx="50" cy="40" r="4"/><circle cx="44" cy="37" r="3.5"/><circle cx="56" cy="37" r="3.5"/><circle cx="50" cy="33" r="3.5"/></g>`;
    else s += `<rect x="47" y="34" width="6" height="6" rx="2" fill="${leaf}"/>`;
  } else {
    s += `<path d="M30 80 V10 M30 18 h14 M30 40 h10" stroke="#a88a5a" stroke-width="2"/>`;
    s += `<path d="M50 80 C44 66 58 58 50 46 C42 34 58 26 52 12" stroke="${dry ? C.dry : C.stalk}" stroke-width="3" fill="none"/>`;
    s += `<path d="M52 12 l-3 -5 l6 1z" fill="${dry ? C.dry : C.stalk}"/>`;
    s += `<g fill="${leaf}"><ellipse cx="42" cy="66" rx="8" ry="5"/><ellipse cx="58" cy="52" rx="8" ry="5"/><ellipse cx="42" cy="38" rx="8" ry="5"/><ellipse cx="60" cy="24" rx="7" ry="4"/></g>`;
    if (stage === 'buds' || stage === 'flowering') s += `<g fill="#f4f0ff" stroke="#9a7fc9" stroke-width="1"><circle cx="60" cy="44" r="3"/><circle cx="40" cy="30" r="3"/></g>`;
  }
  if (stage === 'green-pods' || stage === 'dry-pods') {
    const pc = dry ? C.podDry : C.pod;
    s += `<g fill="${pc}" stroke="${dry ? '#8a6d3b' : C.leafDark}" stroke-width="0.8"><path d="M58 60 q8 6 6 16 q-6 -6 -6 -16z"/><path d="M40 52 q-8 6 -6 16 q6 -6 6 -16z"/><path d="M60 40 q8 6 6 14 q-6 -6 -6 -14z"/></g>`;
  }
  return s;
}

function squashArt(plot, plant, stage, opts) {
  if (stage === 'seedling') return sprout(8);
  let s = `<path d="M50 80 q-10 -8 -26 -4 M50 80 q12 -10 28 -6" stroke="${C.stalk}" stroke-width="3" fill="none"/>`;
  s += `<g fill="${C.leaf}"><path d="M30 70 q-12 -16 4 -22 q10 8 -4 22z"/><path d="M66 68 q8 -18 22 -12 q-6 12 -22 12z"/><path d="M50 74 q-4 -22 10 -26 q6 12 -10 26z"/></g>`;
  if (stage === 'growing') return s;
  // male flowers stay open from age 3
  if (plot.age >= 3) s += `<g fill="${C.flower}"><path d="M78 46 l3 -6 l3 6 l6 1 l-5 4 l1 6 l-5 -3 l-5 3 l1 -6 l-5 -4z"/></g>`;
  if (stage === 'bud') {
    s += `<ellipse cx="44" cy="52" rx="4" ry="6" fill="${C.husk}" stroke="${C.leafDark}"/>`;
    if (plot.budTaped) s += `<rect x="39" y="49" width="10" height="3" fill="#f7f7f7" stroke="#999" stroke-width="0.6"/>`;
  } else if (stage === 'open') {
    s += `<g fill="${C.flower}" stroke="#c08f12" stroke-width="0.8"><path d="M44 40 l4 8 l9 1 l-7 6 l2 9 l-8 -5 l-8 5 l2 -9 l-7 -6 l9 -1z"/></g>`;
    if (plot.budTaped) s += `<rect x="38" y="48" width="12" height="3" fill="#f7f7f7" stroke="#999" stroke-width="0.6"/>`;
  } else if (stage === 'withered') {
    s += `<path d="M44 46 q-6 6 -2 12 q6 -2 6 -8z" fill="${C.dry}"/>`;
  } else {
    const young = stage === 'young-fruit' || stage === 'mature-fruit';
    if (!young) s += `<ellipse cx="44" cy="58" rx="5" ry="4" fill="${C.husk}"/>`;
    else {
      const dark = plant.look === 'dark';
      const big = stage === 'mature-fruit';
      const rx = big ? 15 : 9, ry = big ? 9 : 6;
      s += `<ellipse cx="44" cy="64" rx="${rx}" ry="${ry}" fill="${dark ? C.darkSquash : C.lightSquash}" stroke="${C.leafDark}" stroke-width="1"/>`;
      if (dark && opts.colorblind) s += `<g stroke="#9fd39f" stroke-width="1.2">${[-6, -2, 2, 6].map(d => `<path d="M${44 + d} ${64 - ry + 1} v${2 * ry - 2}"/>`).join('')}</g>`;
      s += `<text x="44" y="${64 + 3}" font-size="7" text-anchor="middle" fill="${dark ? '#fff' : '#234'}">${dark ? '■' : '□'}</text>`;
    }
  }
  return s;
}

export function plotArt(plot, plant, s, opts = {}) {
  if (!plot) return svg(`${ground(null)}<g stroke="${C.soilDark}" stroke-width="1.5" opacity=".6"><path d="M20 88 h60 M28 94 h44"/></g>`);
  const stage = stageOf(plot, plant);
  const view = { ...plot, watered: plot.wateredAt === s.morning };
  const body = plant.crop === 1 ? cornArt(plot, stage) : plant.crop === 2 ? beanArt(plot, plant, stage) : squashArt(plot, plant, stage, opts);
  return svg(ground(view) + body);
}

export function kernelGrid(groups, total) {
  // groups: [{look, count}] in display order; shapes differ as well as colors
  let i = 0, out = '';
  const cols = 12;
  for (const g of groups) {
    for (let k = 0; k < g.count; k++, i++) {
      const x = 6 + (i % cols) * 8, y = 6 + Math.floor(i / cols) * 9;
      out += g.look === 'wrinkled'
        ? `<path d="M${x - 3} ${y} l1.5 -2.6 l1.5 2 l1.5 -2 l1.5 2.6 l-1.5 2.4 l-1.5 -1.6 l-1.5 1.6z" fill="#e8c26a" stroke="#8a6a2a" stroke-width=".6"/>`
        : `<circle cx="${x}" cy="${y}" r="3.2" fill="#f2cf5b" stroke="#a37f22" stroke-width=".6"/>`;
    }
  }
  const rows = Math.ceil(total / cols);
  return svg(out, '', `0 0 100 ${rows * 9 + 4}`);
}

export function portrait(who, label) {
  if (who === 'lupe') {
    return svg(`<circle cx="50" cy="50" r="48" fill="#f3e2c7"/>
      <path d="M20 100 q30 -38 60 0z" fill="#6d4c7d"/>
      <circle cx="50" cy="44" r="20" fill="#b07a55"/>
      <path d="M30 40 q2 -22 20 -22 q18 0 20 22 q-6 -12 -20 -12 q-14 0 -20 12z" fill="#d9d4cc"/>
      <circle cx="50" cy="20" r="8" fill="#d9d4cc"/>
      <g fill="none" stroke="#3b2a20" stroke-width="1.6"><circle cx="43" cy="44" r="5"/><circle cx="57" cy="44" r="5"/><path d="M48 44 h4"/></g>
      <path d="M43 55 q7 5 14 0" stroke="#5a3424" stroke-width="2" fill="none"/>
      <rect x="58" y="70" width="16" height="20" rx="2" fill="#f7efd9" stroke="#a08a5a"/><path d="M62 76 h8 M62 80 h8" stroke="#a08a5a"/>`, label);
  }
  return svg(`<circle cx="50" cy="50" r="48" fill="#d6ecf2"/>
    <path d="M18 100 q32 -40 64 0z" fill="#c8553d"/>
    <path d="M38 64 h24 v8 h-24z" fill="#c8553d"/>
    <circle cx="50" cy="44" r="19" fill="#9c6b4a"/>
    <path d="M31 44 q0 -24 19 -24 q19 0 19 24 q-4 -14 -19 -14 q-15 0 -19 14z" fill="#22201f"/>
    <path d="M67 30 q14 6 8 30 q-6 -14 -10 -20z" fill="#22201f"/>
    <circle cx="43" cy="45" r="2" fill="#22201f"/><circle cx="57" cy="45" r="2" fill="#22201f"/>
    <path d="M44 54 q6 4 12 0" stroke="#5a3424" stroke-width="2" fill="none"/>
    <rect x="22" y="72" width="18" height="22" rx="2" fill="#fff" stroke="#6a8ca3"/><path d="M25 78 h12 M25 82 h12 M25 86 h8" stroke="#6a8ca3"/>`, label);
}

export function rewardArt(i, done, extra = 0) {
  if (i === 0) {
    const jars = done ? 6 : Math.min(6, Math.floor(extra / 2));
    let s = `<rect x="6" y="56" width="88" height="5" fill="#8b6a45"/><rect x="6" y="86" width="88" height="5" fill="#8b6a45"/>`;
    for (let k = 0; k < 6; k++) s += k < jars ? `<rect x="${10 + k * 14}" y="64" width="10" height="21" rx="2" fill="#f2cf5b" stroke="#a37f22"/>` : `<rect x="${10 + k * 14}" y="64" width="10" height="21" rx="2" fill="none" stroke="#c9b48e" stroke-dasharray="2 2"/>`;
    return svg(s);
  }
  if (i === 2) return svg(`<path d="M4 20 Q50 45 96 20" stroke="#6b4b2a" fill="none" stroke-width="1.5"/>${done ? [0, 1, 2, 3, 4, 5].map(k => `<path d="M${10 + k * 15} ${23 + Math.sin(k) * 2} l6 0 l-3 14z" fill="${['#d9534f', '#f0ad4e', '#5cb85c', '#5bc0de', '#9b59b6', '#f2cf5b'][k]}"/>`).join('') : ''}`);
  if (i === 3) return svg(`<path d="M20 30 h50 l14 20 l-14 20 h-50z" fill="${done ? '#fff7dd' : '#eee'}" stroke="#8a7a50"/><circle cx="74" cy="50" r="3" fill="#8a7a50"/>`);
  if (i === 4) return svg(`<rect x="22" y="14" width="56" height="72" rx="3" fill="${done ? '#fffdf5' : '#eee'}" stroke="#8a9bb0"/>${done ? '<ellipse cx="50" cy="52" rx="16" ry="9" fill="#2f6b2f"/><path d="M30 28 h40 M30 34 h30" stroke="#8a9bb0"/>' : ''}`);
  return svg(`<circle cx="50" cy="50" r="30" fill="${done ? '#e8f4e0' : '#eee'}" stroke="#7a9a6a"/>`);
}

const ICONS = [
  '<path d="M50 80 V45 M50 55 q-18 -4 -20 -20 q16 0 20 20z M50 50 q18 -6 22 -22 q-18 2 -22 22z" stroke="#2d6b2a" stroke-width="4" fill="#3f8f3a"/>',
  '<circle cx="50" cy="50" r="18" fill="#f2c230"/><g stroke="#f2c230" stroke-width="5">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M50 50 m${Math.cos(a * Math.PI / 180) * 26} ${Math.sin(a * Math.PI / 180) * 26} l${Math.cos(a * Math.PI / 180) * 8} ${Math.sin(a * Math.PI / 180) * 8}"/>`).join('') + '</g>',
  '<path d="M60 20 a30 30 0 1 0 20 50 a24 24 0 1 1 -20 -50z" fill="#8a7fc9"/>',
  '<path d="M50 14 l10 24 l26 2 l-20 17 l7 25 l-23 -14 l-23 14 l7 -25 l-20 -17 l26 -2z" fill="#e8a33a"/>',
  '<path d="M20 80 q0 -50 60 -60 q-6 56 -60 60z" fill="#5aa14f"/><path d="M22 78 q22 -24 52 -52" stroke="#2d6b2a" stroke-width="3"/>',
  '<path d="M50 14 q26 34 26 48 a26 26 0 0 1 -52 0 q0 -14 26 -48z" fill="#4a90d9"/>',
  '<path d="M20 60 q20 -30 46 -20 l16 -8 l-6 14 q-4 22 -30 24 q-14 0 -26 -10z" fill="#c8553d"/><circle cx="64" cy="44" r="3" fill="#222"/>',
  '<path d="M50 50 q-30 -30 -34 0 q4 26 34 0z M50 50 q30 -30 34 0 q-4 26 -34 0z" fill="#d97bb0"/><path d="M50 30 v40" stroke="#5a3a4a" stroke-width="4"/>',
];
export function profileIcon(i) { return svg(`<circle cx="50" cy="50" r="48" fill="#fbf6ea" stroke="#d9cfb5" stroke-width="2"/>${ICONS[(i - 1) % 8]}`); }

export function packetArt(crop, kind) {
  const color = { 1: '#e8b64a', 2: '#7fb24a', 3: '#3f8f3a' }[crop];
  if (kind === 'jar') return svg(`<rect x="28" y="24" width="44" height="60" rx="8" fill="#dbeef2" stroke="#7aa" stroke-width="2"/><rect x="32" y="16" width="36" height="10" rx="2" fill="#a77b4a"/><text x="50" y="62" font-size="26" text-anchor="middle" fill="#557">?</text>`);
  return svg(`<path d="M24 16 h52 v68 h-52z" fill="#fbf3dc" stroke="#b49b62" stroke-width="2"/><circle cx="50" cy="46" r="16" fill="${color}"/><path d="M24 22 h52" stroke="#b49b62"/>`);
}
