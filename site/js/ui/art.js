// Original inline SVG artwork. Art shows only what the player can observe.
// Shared gradients live once in a hidden <svg> (see DEFS); every drawing references them by id.
import { stageOf } from '../core/engine.js';

const svg = (body, label = '', vb = '0 0 100 100') =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"'}>${body}</svg>`;

export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe8f6"/><stop offset="1" stop-color="#f6f1df"/></linearGradient>
<linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6f3fb"/><stop offset="1" stop-color="#fbf7ea"/></linearGradient>
<linearGradient id="sk-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6140"/><stop offset="1" stop-color="#5e3f27"/></linearGradient>
<linearGradient id="sk-soil-wet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f412a"/><stop offset="1" stop-color="#3f2a1a"/></linearGradient>
<linearGradient id="sk-stalk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4f9a3e"/><stop offset=".5" stop-color="#7cc25e"/><stop offset="1" stop-color="#3f8530"/></linearGradient>
<linearGradient id="sk-leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc25e"/><stop offset="1" stop-color="#2f7a2a"/></linearGradient>
<linearGradient id="sk-dry" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b77c"/><stop offset="1" stop-color="#a47b45"/></linearGradient>
<linearGradient id="sk-husk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8dbd5a"/><stop offset=".5" stop-color="#b7dc7e"/><stop offset="1" stop-color="#76a84a"/></linearGradient>
<linearGradient id="sk-dark-fruit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7f3a"/><stop offset="1" stop-color="#1f4d22"/></linearGradient>
<linearGradient id="sk-light-fruit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5c4"/><stop offset="1" stop-color="#cfdc8f"/></linearGradient>
<radialGradient id="sk-flower" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#e07b16"/><stop offset=".35" stop-color="#f6b928"/><stop offset="1" stop-color="#ffd85a"/></radialGradient>
<radialGradient id="sk-kernel" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#f2cf5b"/><stop offset="1" stop-color="#c99a2a"/></radialGradient>
<radialGradient id="sk-wrinkled" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#f5dfa0"/><stop offset="1" stop-color="#c49a4c"/></radialGradient>
<radialGradient id="sk-sunglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8" stop-opacity=".95"/><stop offset=".45" stop-color="#ffe9a0" stop-opacity=".45"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient>
<radialGradient id="sk-sun" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff7cf"/><stop offset=".6" stop-color="#ffe08a"/><stop offset="1" stop-color="#f7c65a"/></radialGradient>
<linearGradient id="sc-hill-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe09c"/><stop offset="1" stop-color="#97c57a"/></linearGradient>
<linearGradient id="sc-hill-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3d27e"/><stop offset="1" stop-color="#78ad5c"/></linearGradient>
<linearGradient id="sc-wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9a26b"/><stop offset=".7" stop-color="#c98f5a"/><stop offset="1" stop-color="#b47b49"/></linearGradient>
<linearGradient id="sc-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5604a"/><stop offset="1" stop-color="#7d4535"/></linearGradient>
<radialGradient id="pt-lupe-bg" cx=".5" cy=".38" r=".62"><stop offset="0" stop-color="#fff4df"/><stop offset="1" stop-color="#efd9b6"/></radialGradient>
<radialGradient id="pt-ellie-bg" cx=".5" cy=".38" r=".62"><stop offset="0" stop-color="#eef8fb"/><stop offset="1" stop-color="#c7e3ec"/></radialGradient>
<radialGradient id="pt-lupe-skin" cx=".42" cy=".36" r=".7"><stop offset="0" stop-color="#c8936c"/><stop offset="1" stop-color="#a26e4b"/></radialGradient>
<radialGradient id="pt-ellie-skin" cx=".42" cy=".36" r=".7"><stop offset="0" stop-color="#b58260"/><stop offset="1" stop-color="#8e5f40"/></radialGradient>
<pattern id="sk-stripes" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(90)"><rect width="4" height="4" fill="none"/><rect width="1.4" height="4" fill="#9fd39f" opacity=".75"/></pattern>
</defs></svg>`;

const C = {
  leafDark: '#2d6b2a', dryLine: '#8a6a3a', tassel: '#e3c14a', anther: '#c9971f', silk: '#d98c5f', silkDry: '#9a6b44',
  bag: '#f3ead2', bagLine: '#b9a77f', mulch: '#c9a868', mulchDark: '#a8864a', water: '#4a90d9', tape: '#ffffff',
  bean: '#f6f1ff', beanEdge: '#9a7fc9', pod: '#7fb24a', podDry: '#c8ab70',
};

function backdrop(plot) {
  const wet = plot && plot.watered;
  // Sky and soil run past the square on both sides, so a wide plot card shows more garden instead of empty bands.
  let g = `<rect x="-60" width="220" height="100" fill="url(#sk-sky)"/><circle cx="104" cy="4" r="30" fill="url(#sk-sunglow)"/>`;
  g += `<path d="M-60 77 Q-30 74 0 78 Q25 74 50 77 T100 76 Q130 73 160 77 V100 H-60z" fill="url(#${wet ? 'sk-soil-wet' : 'sk-soil'})"/><path d="M-60 77.6 Q-30 74.6 0 78.6 Q25 74.6 50 77.6 T100 76.6 Q130 73.6 160 77.6" stroke="#fff" stroke-opacity=".18" stroke-width="1.2" fill="none"/>`;
  g += `<g fill="#000" opacity=".12">${[[-34, 90], [-18, 85], [-6, 94], [8, 86], [20, 92], [33, 84], [46, 95], [61, 88], [74, 93], [88, 85], [94, 96], [14, 97], [53, 82], [108, 90], [121, 84], [134, 95]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')}</g>`;
  g += `<path d="M-40 90 Q50 84 140 90" stroke="#000" stroke-opacity=".12" fill="none"/>`;
  if (plot && plot.mulched) {
    g += `<g stroke-linecap="round" stroke-width="1.6">${[[6, 80, 14, 78], [12, 83, 22, 82], [24, 79, 31, 81], [64, 80, 73, 78], [70, 83, 80, 82], [82, 79, 92, 80], [36, 82, 42, 80], [57, 82, 63, 83]]
      .map(([a, b, c, d], i) => `<path d="M${a} ${b} L${c} ${d}" stroke="${i % 2 ? C.mulch : C.mulchDark}"/>`).join('')}</g>`;
  }
  if (wet) g += `<g fill="${C.water}" opacity=".85"><path d="M88 62 q3 5 0 7.5 q-3 -2.5 0 -7.5z"/><path d="M93 68 q2 3.5 0 5 q-2 -1.5 0 -5z"/></g><path d="M8 84 q10 -2 20 0" stroke="#9fc7ee" stroke-width="1" opacity=".6" fill="none"/>`;
  return g;
}

const leaf = (x, y, len, ang, fill = 'url(#sk-leaf)', w = 0.32) => {
  const r = ang * Math.PI / 180;
  const ex = x + Math.cos(r) * len, ey = y + Math.sin(r) * len;
  const nx = -Math.sin(r) * len * w, ny = Math.cos(r) * len * w;
  const mx = (x + ex) / 2, my = (y + ey) / 2;
  return `<path d="M${x} ${y} Q${mx + nx} ${my + ny} ${ex} ${ey} Q${mx - nx * 0.6} ${my - ny * 0.6} ${x} ${y}z" fill="${fill}"/><path d="M${x} ${y} Q${mx + nx * 0.2} ${my + ny * 0.2} ${ex} ${ey}" stroke="#ffffff" stroke-opacity=".35" stroke-width=".6" fill="none"/>`;
};

// A seedling: a short curved stem with two plump seed leaves, softly lit.
function sprout(h = 14) {
  h += 5;
  const top = 78 - h;
  const coty = (dir) => `<g transform="rotate(${-dir * 24} 50 ${top + 1})"><ellipse cx="${50 + dir * 7.5}" cy="${top}" rx="8" ry="4.6" fill="url(#sk-leaf)"/><ellipse cx="${50 + dir * 6.5}" cy="${top - 1.4}" rx="4.2" ry="1.5" fill="#fff" opacity=".28"/><path d="M50 ${top + 1} Q${50 + dir * 7} ${top + 0.5} ${50 + dir * 13} ${top - 0.6}" stroke="#2f7a2a" stroke-opacity=".35" stroke-width=".7" fill="none"/></g>`;
  return `<ellipse cx="50" cy="78.5" rx="7" ry="1.8" fill="#000" opacity=".15"/><path d="M50 78 Q48 ${78 - h * 0.55} 50 ${top + 1}" stroke="#5ea845" stroke-width="3" stroke-linecap="round" fill="none"/>${coty(-1)}${coty(1)}`;
}

function bag(x, y, w, h) {
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${C.bag}" stroke="${C.bagLine}" stroke-width="1"/><path d="M${x + 1} ${y + h * 0.28} h${w - 2}" stroke="${C.bagLine}" stroke-width=".8"/><path d="M${x + w * 0.2} ${y + h} l2 2 l2 -2" stroke="${C.bagLine}" fill="none" stroke-width=".8"/><text x="${x + w / 2}" y="${y + h * 0.7}" font-size="${Math.min(w, h) * 0.32}" text-anchor="middle" fill="#9a8a62" font-family="sans-serif">bag</text></g>`;
}

// A long corn blade that rises from the stalk and arches down.
const blade = (y, dir, len, fill = 'url(#sk-leaf)') => {
  const x = 50, tipX = x + dir * len, tipY = y + len * 0.28;
  const ctrlX = x + dir * len * 0.45, ctrlY = y - len * 0.42;
  return `<path d="M${x} ${y} Q${ctrlX} ${ctrlY - 2} ${tipX} ${tipY} Q${ctrlX - dir * 2} ${ctrlY + 5} ${x} ${y + 3}z" fill="${fill}"/><path d="M${x} ${y + 1.5} Q${ctrlX} ${ctrlY + 1.5} ${tipX} ${tipY}" stroke="#fff" stroke-opacity=".35" stroke-width=".6" fill="none"/>`;
};

function cornArt(plot, stage) {
  if (stage === 'seedling') return sprout(11);
  if (stage === 'growing') {
    return `<path d="M50 78 V40" stroke="#5ea845" stroke-width="3.6" stroke-linecap="round"/>${blade(68, -1, 26)}${blade(60, 1, 26)}${blade(50, -1, 22)}${blade(44, 1, 18)}`;
  }
  const dry = stage === 'dry-ear';
  const stalk = dry ? '#b48a52' : '#5ea845';
  const lf = dry ? 'url(#sk-dry)' : 'url(#sk-leaf)';
  let s = `<path d="M50 79 V17" stroke="${stalk}" stroke-width="4" stroke-linecap="round"/>`;
  s += [64, 52, 40, 28].map(y => `<path d="M48 ${y} h4" stroke="${dry ? C.dryLine : C.leafDark}" stroke-width="1"/>`).join('');
  s += blade(68, -1, 34, lf) + blade(60, 1, 32, lf) + blade(46, -1, 28, lf) + blade(36, 1, 22, lf) + blade(28, -1, 16, lf);
  // tassel
  if (plot.tasselBagged) s += bag(42, 4, 16, 15);
  else if (stage === 'bag-stage') s += `<path d="M50 17 V8" stroke="${C.leafDark}" stroke-width="2.6" stroke-linecap="round"/><path d="M50 9 l-3 4 M50 9 l3 4" stroke="${C.leafDark}" stroke-width="1.4"/>`;
  else {
    const tc = dry ? C.dryLine : C.tassel;
    s += `<g stroke="${tc}" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M50 18 V4"/><path d="M50 15 Q42 9 38 12"/><path d="M50 15 Q58 9 62 12"/><path d="M50 11 Q44 5 41 7"/><path d="M50 11 Q56 5 59 7"/></g>`;
    if (!dry) s += `<g fill="${C.anther}">${[[38, 12], [62, 12], [41, 7], [59, 7], [50, 4], [44, 10], [56, 10]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9"/>`).join('')}</g>`;
  }
  // ear
  const earFill = dry ? 'url(#sk-dry)' : stage === 'fresh-ear' ? 'url(#sk-husk)' : '#5d9c42';
  const ear = `<g><path d="M53 54 q12 -2 10 -18 q-1 -6 -4 -9 q-6 6 -7 14 q-1 7 1 13z" fill="${earFill}" stroke="${dry ? C.dryLine : C.leafDark}" stroke-width=".8"/><path d="M54 52 q6 -6 6 -20" stroke="#fff" stroke-opacity=".35" fill="none" stroke-width=".7"/></g>`;
  if (plot.earBagged) s += ear + bag(53, 30, 14, 24);
  else {
    s += ear;
    if (stage === 'flowering' || stage === 'pollinated' || stage === 'fresh-ear') {
      const sc = stage === 'flowering' ? C.silk : C.silkDry;
      s += `<g stroke="${sc}" stroke-width="1.1" fill="none" stroke-linecap="round"><path d="M59 28 q3 -6 9 -7"/><path d="M59 28 q1 -7 5 -10"/><path d="M59 28 q5 -3 10 -1"/></g>`;
    }
  }
  return s;
}

const trifoliate = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})">${[[-6, -2, -30], [6, -2, 30], [0, -7, 0]].map(([dx, dy, rot]) => `<ellipse cx="${dx}" cy="${dy}" rx="5" ry="3.6" transform="rotate(${rot} ${dx} ${dy})" fill="${fill}"/>`).join('')}</g>`;
const beanFlower = (x, y) => `<g><path d="M${x - 2.4} ${y} q2.4 -4 4.8 0 q-2.4 2.4 -4.8 0z" fill="${C.bean}" stroke="${C.beanEdge}" stroke-width=".6"/><circle cx="${x}" cy="${y - 0.6}" r=".9" fill="#d7c4f3"/></g>`;
const pod = (x, y, len, dry, flip = 1) => `<path d="M${x} ${y} q${3 * flip} ${len * 0.5} ${1 * flip} ${len} q${-2.5 * flip} ${-len * 0.45} ${-1 * flip} ${-len}z" fill="${dry ? C.podDry : C.pod}" stroke="${dry ? C.dryLine : C.leafDark}" stroke-width=".6"/>`;

function beanArt(plot, plant, stage) {
  if (stage === 'seedling') return sprout(9);
  if (stage === 'growing') return `<path d="M50 78 V56" stroke="#5ea845" stroke-width="2.6" stroke-linecap="round"/>${trifoliate(50, 58, 1.3, 'url(#sk-leaf)')}${trifoliate(44, 68, 0.9, 'url(#sk-leaf)')}`;
  const det = plant.look === 'determinate';
  const dry = stage === 'dry-pods';
  const lf = dry ? 'url(#sk-dry)' : 'url(#sk-leaf)';
  const flowers = stage === 'buds' || stage === 'flowering';
  const pods = stage === 'green-pods' || stage === 'dry-pods';
  let s = '';
  if (det) {
    // bush: stem ends in a flower cluster
    s += `<path d="M50 78 V36 M50 64 L40 54 M50 58 L61 50" stroke="${dry ? '#b48a52' : '#5ea845'}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
    s += trifoliate(38, 56, 1.15, lf) + trifoliate(63, 50, 1.15, lf) + trifoliate(44, 44, 1, lf) + trifoliate(57, 40, 1, lf) + trifoliate(50, 66, 1, lf);
    if (flowers) s += beanFlower(50, 34) + beanFlower(46, 31) + beanFlower(54, 31) + beanFlower(50, 28);
    else s += `<path d="M47 36 l3 -5 l3 5z" fill="${dry ? C.dryLine : C.leafDark}"/>`;
    if (pods) s += pod(42, 56, 14, dry) + pod(58, 52, 14, dry, -1) + pod(52, 40, 12, dry);
  } else {
    // indeterminate: the main stem keeps extending, flowers come from the sides, and the tip stays a growing point
    const stem = dry ? '#b48a52' : '#5ea845';
    s += `<path d="M50 78 C49 66 52 56 50 44 C48 32 52 22 50 12" stroke="${stem}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    s += `<path d="M50 12 q3 -5 7 -4 M50 12 q-3 -4 -6 -3" stroke="${dry ? C.dryLine : '#7cc25e'}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
    s += `<g fill="${dry ? C.dryLine : '#9ad37a'}"><ellipse cx="57" cy="8" rx="2.2" ry="1.4"/><ellipse cx="44" cy="9" rx="2" ry="1.3"/></g>`;
    s += trifoliate(39, 66, 1.05, lf) + trifoliate(61, 58, 1.05, lf) + trifoliate(39, 46, 1, lf) + trifoliate(61, 36, 0.95, lf) + trifoliate(40, 26, 0.85, lf) + trifoliate(60, 18, 0.7, lf);
    if (flowers) s += beanFlower(56, 52) + beanFlower(44, 40) + beanFlower(56, 30);
    if (pods) s += pod(56, 50, 13, dry) + pod(44, 38, 12, dry, -1) + pod(56, 28, 11, dry);
  }
  return s;
}

const squashLeaf = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 C-10 -2 -14 -10 -9 -14 C-8 -20 -2 -20 0 -16 C2 -20 8 -20 9 -14 C14 -10 10 -2 0 0z" fill="${fill}"/><path d="M0 0 L0 -15 M0 -3 L-7 -11 M0 -3 L7 -11" stroke="#d9f0c4" stroke-opacity=".6" stroke-width=".8" fill="none"/></g>`;
const star = (x, y, r, fill, stroke = '#c0860e') => {
  const pts = [];
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5; const rr = k % 2 ? r * 0.45 : r; pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`); }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width=".7" stroke-linejoin="round"/>`;
};

function squashArt(plot, plant, stage, opts) {
  if (stage === 'seedling') return sprout(8);
  let s = `<path d="M50 78 q-12 -6 -30 -2 M50 78 q14 -9 32 -4" stroke="#5ea845" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M82 74 q4 -3 2 -6 q-2 -2 -3 1" stroke="#6aa84f" stroke-width=".9" fill="none"/>`;
  s += squashLeaf(30, 72, 1.25, 'url(#sk-leaf)') + squashLeaf(70, 70, 1.3, 'url(#sk-leaf)') + squashLeaf(52, 66, 1.45, 'url(#sk-leaf)');
  if (stage === 'growing') return s;
  if (plot.age >= 3) s += `<path d="M76 58 V48" stroke="#6aa84f" stroke-width="1.2"/>${star(76, 45, 7, 'url(#sk-flower)')}`;
  const fx = 40, fy = 54;
  if (stage === 'bud') {
    s += `<ellipse cx="${fx}" cy="${fy + 4}" rx="3" ry="2.4" fill="#8fbf5a"/><path d="M${fx} ${fy + 2} q-3 -6 0 -10 q3 4 0 10z" fill="#c9d977" stroke="#7a9a3a" stroke-width=".6"/>`;
    if (plot.budTaped) s += `<rect x="${fx - 4}" y="${fy - 4}" width="8" height="3" rx=".8" fill="${C.tape}" stroke="#9a9a9a" stroke-width=".6"/>`;
  } else if (stage === 'open') {
    s += `<ellipse cx="${fx}" cy="${fy + 6}" rx="3.4" ry="2.6" fill="#8fbf5a"/>${star(fx, fy - 2, 10, 'url(#sk-flower)')}`;
    if (plot.budTaped) s += `<rect x="${fx - 6}" y="${fy + 2}" width="12" height="3" rx=".8" fill="${C.tape}" stroke="#9a9a9a" stroke-width=".6"/>`;
  } else if (stage === 'withered') {
    s += `<ellipse cx="${fx}" cy="${fy + 6}" rx="2.6" ry="2" fill="#a08a50"/><path d="M${fx} ${fy + 4} q-6 -2 -5 -8 q4 0 6 6 q2 -6 6 -5 q0 6 -7 7z" fill="#b8955a"/>`;
  } else if (stage === 'pollinated') {
    s += `<ellipse cx="${fx}" cy="${fy + 5}" rx="5" ry="3.6" fill="#8fbf5a" stroke="#5f8f3a" stroke-width=".6"/><path d="M${fx + 3} ${fy + 2} q4 -3 3 -7" stroke="#b8955a" stroke-width="1.4" fill="none"/>`;
  } else {
    const dark = plant.look === 'dark';
    const big = stage === 'mature-fruit';
    const rx = big ? 17 : 10, ry = big ? 10 : 6.5, cy = fy + (big ? 10 : 7);
    s += `<g><ellipse cx="${fx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${dark ? 'sk-dark-fruit' : 'sk-light-fruit'})" stroke="${dark ? '#173d1a' : '#9aaa5a'}" stroke-width=".8"/>`;
    s += [-0.5, 0, 0.5].map(t => `<path d="M${fx + t * rx} ${cy - ry + 1} Q${fx + t * rx * 1.25} ${cy} ${fx + t * rx} ${cy + ry - 1}" stroke="${dark ? '#5f9f5a' : '#b9c776'}" stroke-width=".7" fill="none"/>`).join('');
    if (dark && opts.colorblind) s += `<ellipse cx="${fx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#sk-stripes)"/>`;
    s += `<path d="M${fx - rx} ${cy} q-2 -3 -1 -6" stroke="#6b5a2a" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    s += `<ellipse cx="${fx - rx * 0.35}" cy="${cy - ry * 0.45}" rx="${rx * 0.3}" ry="${ry * 0.18}" fill="#fff" opacity=".35"/>`;
    s += `<text x="${fx}" y="${cy + 2.4}" font-size="7" text-anchor="middle" fill="${dark ? '#fff' : '#2a3a20'}" font-family="sans-serif">${dark ? '■' : '□'}</text></g>`;
  }
  return s;
}

export function plotArt(plot, plant, s, opts = {}) {
  if (!plot) {
    return svg(`${backdrop(null)}<g stroke="#3f2a1a" stroke-opacity=".35" stroke-width="1.4" stroke-linecap="round"><path d="M18 84 h64"/><path d="M26 91 h48"/></g><text x="50" y="62" font-size="9" text-anchor="middle" fill="#9a8f73" font-family="sans-serif">empty</text>`);
  }
  const stage = stageOf(plot, plant);
  const view = { ...plot, watered: plot.wateredAt === s.morning };
  const body = plant.crop === 1 ? cornArt(plot, stage) : plant.crop === 2 ? beanArt(plot, plant, stage) : squashArt(plot, plant, stage, opts);
  // Just watered: a few drops fall once (CSS; hidden under reduced motion).
  const splash = opts.splash ? `<g class="splash" fill="${C.water}">${[[30, 0], [44, .12], [58, .05], [70, .18], [38, .26], [64, .3]].map(([x, d]) => `<path d="M${x} 20 q2.4 4 0 6 q-2.4 -2 0 -6z" style="animation-delay:${d}s"/>`).join('')}</g>` : '';
  return svg(`${backdrop(view)}<ellipse cx="50" cy="79" rx="20" ry="2.6" fill="#2a1a0e" opacity=".18"/><g class="plant">${body}</g>${splash}`);
}

export function kernelGrid(groups, total) {
  // Smooth and wrinkled kernels differ in shape as well as shade.
  let i = 0, out = '';
  const cols = 12;
  for (const g of groups) {
    for (let k = 0; k < g.count; k++, i++) {
      const x = 4.5 + (i % cols) * 8, y = 5 + Math.floor(i / cols) * 9;
      out += g.look === 'wrinkled'
        ? `<g class="kernel" style="--i:${i}"><path d="M${x - 3.3} ${y + 0.4} q0.6 -3.6 3.3 -3.8 q2.7 0.2 3.3 3.8 q-0.6 3 -3.3 3.2 q-2.7 -0.2 -3.3 -3.2z" fill="url(#sk-wrinkled)" stroke="#8a6a2a" stroke-width=".5"/><path d="M${x - 2} ${y - 1.4} l1 1 l1 -1.2 l1 1.2 l1 -1 M${x - 2.2} ${y + 1} l1.1 -.8 l1.1 .8 l1.1 -.8 l1.1 .8" stroke="#8a6a2a" stroke-width=".5" fill="none"/></g>`
        : `<g class="kernel" style="--i:${i}"><path d="M${x - 3.2} ${y + 0.3} q0 -3.8 3.2 -3.9 q3.2 0.1 3.2 3.9 q-0.4 3.1 -3.2 3.3 q-2.8 -0.2 -3.2 -3.3z" fill="url(#sk-kernel)" stroke="#a37f22" stroke-width=".5"/><ellipse cx="${x - 1}" cy="${y - 1.3}" rx="1" ry=".6" fill="#fff" opacity=".7"/></g>`;
    }
  }
  const rows = Math.ceil(total / cols);
  return svg(out, '', `0 0 97 ${rows * 9 + 2}`);
}

// Faces by mood. Features are drawn separately so each character keeps the same design across moods.
const FACE = {
  lupe: { eyeL: [42.5, 46.5], eyeR: [57.5, 46.5], brow: 39.5, mouthY: 56, ink: '#3b2a20', lip: '#6a3a28' },
  ellie: { eyeL: [43, 46.5], eyeR: [57, 46.5], brow: 41, mouthY: 55, ink: '#22201f', lip: '#5a3424' },
};
function face(who, mood) {
  const f = FACE[who];
  const [lx, ly] = f.eyeL, [rx, ry] = f.eyeR;
  const y = f.mouthY;
  let eyes, brows, mouth;
  const dot = (x, yy) => `<ellipse cx="${x}" cy="${yy}" rx="1.9" ry="2.2" fill="${f.ink}"/><circle cx="${x + 0.6}" cy="${yy - 0.7}" r=".55" fill="#fff"/>`;
  const wrap = e => `<g class="eyes">${e}</g>`;
  const browPair = (dl, dr, tl = 0, tr = 0) => `<path d="M${lx - 4} ${f.brow + dl + tl} Q${lx} ${f.brow + dl - 2} ${lx + 4} ${f.brow + dl}" stroke="${f.ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M${rx - 4} ${f.brow + dr} Q${rx} ${f.brow + dr - 2} ${rx + 4} ${f.brow + dr + tr}" stroke="${f.ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
  switch (mood) {
    case 'laugh':
      eyes = `<path d="M${lx - 2.5} ${ly} q2.5 -2.6 5 0 M${rx - 2.5} ${ry} q2.5 -2.6 5 0" stroke="${f.ink}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
      brows = browPair(-1, -1);
      mouth = `<path d="M${50 - 7} ${y - 1} q7 9 14 0z" fill="${f.lip}"/><path d="M${50 - 5} ${y + 2} q5 3 10 0" fill="#e98f8f"/>`;
      break;
    case 'excited':
      eyes = dot(lx, ly) + dot(rx, ry);
      brows = browPair(-2.2, -2.2);
      mouth = `<path d="M${50 - 7} ${y - 1.5} q7 10 14 0z" fill="${f.lip}"/><path d="M${50 - 6} ${y - 1.2} h12" stroke="#fff" stroke-width="1.2"/>`;
      break;
    case 'thinking':
      eyes = `<ellipse cx="${lx + 0.8}" cy="${ly - 0.6}" rx="1.7" ry="2" fill="${f.ink}"/><ellipse cx="${rx + 0.8}" cy="${ry - 0.6}" rx="1.7" ry="2" fill="${f.ink}"/>`;
      brows = browPair(0.6, -2.4, 0, -0.6);
      mouth = `<path d="M${50 - 4} ${y + 0.5} q4 -1.6 8 0.6" stroke="${f.lip}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`;
      break;
    case 'surprised':
      eyes = `<circle cx="${lx}" cy="${ly}" r="2.3" fill="${f.ink}"/><circle cx="${rx}" cy="${ry}" r="2.3" fill="${f.ink}"/><circle cx="${lx + 0.7}" cy="${ly - 0.8}" r=".6" fill="#fff"/><circle cx="${rx + 0.7}" cy="${ry - 0.8}" r=".6" fill="#fff"/>`;
      brows = browPair(-3, -3);
      mouth = `<ellipse cx="50" cy="${y + 1}" rx="2.6" ry="3.2" fill="${f.lip}"/>`;
      break;
    case 'skeptical':
      eyes = `<path d="M${lx - 2.2} ${ly} h4.4" stroke="${f.ink}" stroke-width="1.8" stroke-linecap="round"/>` + dot(rx, ry);
      brows = browPair(1, -3);
      mouth = `<path d="M${50 - 5} ${y + 0.8} q6 0.4 9 -2.2" stroke="${f.lip}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`;
      break;
    default: // smile
      eyes = dot(lx, ly) + dot(rx, ry);
      brows = browPair(0, 0);
      mouth = `<path d="M${50 - 6} ${y} q6 5 12 0" stroke="${f.lip}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }
  return brows + wrap(eyes) + mouth;
}

export const MOODS = ['smile', 'laugh', 'excited', 'thinking', 'surprised', 'skeptical'];

export function portrait(who, label, mood = 'smile') {
  // Garden edition: a field notebook with a seedling instead of a character (no face, no person).
  if (who === 'guide') {
    return svg(`<circle cx="50" cy="50" r="48" fill="#eef6e4"/><circle cx="50" cy="50" r="48" fill="none" stroke="#b9d3a0" stroke-width="2"/><g class="who-body">
      <g transform="rotate(-6 50 62)"><rect x="27" y="40" width="46" height="44" rx="3" fill="#fbf3dc" stroke="#8b6a45" stroke-width="1.6"/><path d="M50 40 v44" stroke="#8b6a45" stroke-width="1.2"/>
      <path d="M31 50 h15 M31 56 h15 M31 62 h12 M54 50 h15 M54 56 h15 M54 62 h10" stroke="#b9a37a" stroke-width="1.3"/><path d="M33 72 l3 3 l6 -7" stroke="#2d6b2a" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
      <path d="M62 40 v-14" stroke="#4f9a3e" stroke-width="2.4" stroke-linecap="round"/><path d="M62 30 q-11 -2 -13 -11 q10 0 13 9z" fill="#5ea845"/><path d="M62 27 q9 -5 15 -1 q-6 7 -15 3z" fill="#4f9a3e"/></g>`, label);
  }
  if (who === 'lupe') {
    return svg(`<circle cx="50" cy="50" r="48" fill="url(#pt-lupe-bg)"/><circle cx="50" cy="50" r="48" fill="none" stroke="#e2c99d" stroke-width="2"/><g class="who-body">
      <path d="M16 100 q34 -42 68 0z" fill="#7a5a8c"/><path d="M30 86 q20 -16 40 0" stroke="#9677a8" stroke-width="2" fill="none" opacity=".6"/><path d="M40 70 l10 12 l10 -12" fill="#f4ecdf"/><path d="M36 74 l14 26 M64 74 l-14 26" stroke="#5f456d" stroke-width="2"/>
      <circle cx="50" cy="45" r="20" fill="url(#pt-lupe-skin)"/><ellipse cx="31" cy="47" rx="3" ry="4" fill="#a36f4c"/><ellipse cx="69" cy="47" rx="3" ry="4" fill="#a36f4c"/>
      <path d="M29 42 q0 -23 21 -23 q21 0 21 23 q-4 -13 -21 -13 q-17 0 -21 13z" fill="#dcd6cf"/><circle cx="50" cy="19" r="9" fill="#dcd6cf"/><path d="M44 18 q6 -4 12 0" stroke="#bdb4a9" fill="none"/>
      ${face('lupe', mood)}
      <g fill="none" stroke="#3b2a20" stroke-width="1.5"><circle cx="42.5" cy="46.5" r="5.4"/><circle cx="57.5" cy="46.5" r="5.4"/><path d="M47.9 46.5 h4.2 M37.1 45.5 l-5 -1 M62.9 45.5 l5 -1"/></g>
      <ellipse cx="37.5" cy="54" rx="3" ry="1.6" fill="#d98a7a" opacity=".45"/><ellipse cx="62.5" cy="54" rx="3" ry="1.6" fill="#d98a7a" opacity=".45"/>
      <g transform="rotate(-8 70 84)"><rect x="61" y="72" width="17" height="21" rx="1.5" fill="#fbf3dc" stroke="#a08a5a"/><circle cx="69.5" cy="81" r="4" fill="#e8b64a"/><path d="M64 88 h11" stroke="#a08a5a"/></g></g>`, label);
  }
  return svg(`<circle cx="50" cy="50" r="48" fill="url(#pt-ellie-bg)"/><circle cx="50" cy="50" r="48" fill="none" stroke="#b5d6e2" stroke-width="2"/><g class="who-body">
    <path d="M15 100 q35 -44 70 0z" fill="#c8553d"/><path d="M29 86 q21 -16 42 0" stroke="#de7a63" stroke-width="2" fill="none" opacity=".6"/><path d="M37 66 q13 10 26 0 v8 q-13 8 -26 0z" fill="#a8432f"/><path d="M44 72 v14 M56 72 v14" stroke="#f3d3c6" stroke-width="1.4"/>
    <circle cx="50" cy="45" r="19" fill="url(#pt-ellie-skin)"/><ellipse cx="31.5" cy="47" rx="2.6" ry="3.6" fill="#8e5f40"/><ellipse cx="68.5" cy="47" rx="2.6" ry="3.6" fill="#8e5f40"/>
    <path d="M30 45 q0 -25 20 -25 q20 0 20 25 q-3 -12 -11 -15 q-6 6 -18 6 q-8 1 -11 9z" fill="#22201f"/>
    <path d="M67 32 q15 7 10 33 q-5 -12 -10 -20z" fill="#22201f"/><rect x="66" y="31" width="5" height="3" rx="1.2" fill="#e8b64a"/>
    ${face('ellie', mood)}
    <g transform="rotate(6 30 84)"><rect x="20" y="72" width="19" height="23" rx="1.5" fill="#fff" stroke="#6a8ca3"/><path d="M23 78 h13 M23 82 h13 M23 86 h9" stroke="#6a8ca3"/><circle cx="34" cy="89" r="2.4" fill="none" stroke="#c8553d"/></g></g>`, label);
}

// The seed library garden. Finished requests change the scene.
export function sceneArt({ done = [false, false, false, false, false], jars = 0, label = '' } = {}) {
  const shelfJars = done[0] ? 6 : Math.min(6, jars);
  const cloud = (x, y, k) => `<g class="cloud c${k}" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="17" ry="6.5" fill="#fff"/><ellipse cx="${x - 8}" cy="${y - 3}" rx="9" ry="7" fill="#fff"/><ellipse cx="${x + 6}" cy="${y - 5}" rx="10" ry="8" fill="#fff"/><ellipse cx="${x}" cy="${y + 3}" rx="16" ry="2.4" fill="#d9e9f2" opacity=".7"/></g>`;
  let s = `<rect width="400" height="150" fill="url(#sc-sky)"/>
  <circle cx="352" cy="30" r="44" fill="url(#sk-sunglow)"/><circle cx="352" cy="30" r="15" fill="url(#sk-sun)"/>
  ${cloud(110, 22, 1)}${cloud(250, 34, 2)}
  <path d="M0 96 Q70 72 150 90 T300 86 T400 88 V150 H0z" fill="url(#sc-hill-back)"/><path d="M0 96.8 Q70 72.8 150 90.8 T300 86.8 T400 88.8" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" fill="none"/>
  <path d="M0 108 Q90 92 200 104 T400 100 V150 H0z" fill="url(#sc-hill-front)"/>
  <ellipse cx="76" cy="119" rx="62" ry="5" fill="#2f4a1f" opacity=".18"/><ellipse cx="152" cy="120" rx="26" ry="3" fill="#2f4a1f" opacity=".16"/>`;
  // shed
  s += `<g><rect x="22" y="56" width="104" height="62" rx="2" fill="url(#sc-wall)" stroke="#7a5233" stroke-width="1.5"/>
    ${[0, 1, 2, 3, 4, 5, 6].map(k => `<path d="M${22 + k * 15} 56 v62" stroke="#a87445" stroke-width=".8"/>`).join('')}
    <path d="M22 59 h104 v5 h-104z" fill="#000" opacity=".1"/>
    <path d="M14 58 L74 26 L134 58z" fill="url(#sc-roof)" stroke="#5e3324" stroke-width="1.5" stroke-linejoin="round"/><path d="M22 55 L74 29" stroke="#fff" stroke-opacity=".22" stroke-width="1.4"/>
    <rect x="39" y="38" width="70" height="13" rx="2" fill="#fbf3dc" stroke="#7a5233"/><text x="74" y="47.6" font-size="7.6" text-anchor="middle" fill="#5e3324" font-family="sans-serif" font-weight="700">SEED LIBRARY</text>
    <rect x="34" y="78" width="26" height="40" fill="#7a5233"/><circle cx="55" cy="99" r="1.6" fill="#e8c26a"/>
    <rect x="84" y="70" width="30" height="22" fill="#dff0f7" stroke="#7a5233" stroke-width="1.5"/><path d="M87 89 L96 72 h6 L93 89z" fill="#fff" opacity=".55"/><path d="M99 70 v22 M84 81 h30" stroke="#7a5233"/>`;
  if (done[3]) s += `<rect x="102" y="76" width="9" height="13" rx="2" fill="#dbeef2" stroke="#6a8a9a"/><rect x="101.5" y="74" width="10" height="3" fill="#a77b4a"/><path d="M103 82 h7" stroke="#8a7a50" stroke-width="1.4"/>`;
  // porch shelf with cornmeal jars
  s += `<rect x="130" y="96" width="44" height="3" fill="#7a5233"/><rect x="130" y="116" width="44" height="3" fill="#7a5233"/><path d="M132 99 v20 M172 99 v20" stroke="#7a5233" stroke-width="1.5"/>`;
  for (let k = 0; k < 6; k++) {
    const x = 133 + (k % 3) * 13, y = k < 3 ? 85 : 104;
    s += k < shelfJars ? `<rect x="${x}" y="${y}" width="9" height="11" rx="1.5" fill="#f2cf5b" stroke="#a37f22" stroke-width=".7"/><rect x="${x}" y="${y - 1.5}" width="9" height="2.4" fill="#a77b4a"/>`
      : `<rect x="${x}" y="${y}" width="9" height="11" rx="1.5" fill="none" stroke="#c9b48e" stroke-dasharray="1.5 1.5" stroke-width=".7"/>`;
  }
  s += `</g>`;
  // fence and festival bunting
  s += `<g stroke="#b08a5a" stroke-width="2">${[190, 220, 250, 280, 310, 340, 370].map(x => `<path d="M${x} 88 v24"/>`).join('')}<path d="M186 94 H396 M186 106 H396"/></g>`;
  if (done[2]) {
    const colors = ['#d9534f', '#f0ad4e', '#5cb85c', '#5bc0de', '#9b59b6', '#f2cf5b', '#d9534f', '#f0ad4e', '#5cb85c', '#5bc0de', '#9b59b6', '#f2cf5b', '#d9534f'];
    s += `<g class="bunting"><path d="M190 78 Q280 96 370 78" stroke="#6b4b2a" fill="none" stroke-width="1"/>` + colors.map((c, k) => { const x = 194 + k * 13.4; const t = (x - 190) / 180; const y = 78 + Math.sin(t * Math.PI) * 9; return `<path d="M${x} ${y} l6 0 l-3 9z" fill="${c}"/>`; }).join('') + '</g>';
  }
  // garden beds: corn, beans, squash
  s += `<g><path d="M150 132 h236" stroke="#6e4a2e" stroke-width="10" stroke-linecap="round"/>
    ${[200, 214, 228].map(x => `<path d="M${x} 130 v-24" stroke="#5ea845" stroke-width="2"/><path d="M${x} 116 q-8 2 -10 8 M${x} 112 q8 2 10 8" stroke="#4f9a3e" stroke-width="1.6" fill="none"/><path d="M${x} 106 l-3 -4 M${x} 106 l3 -4" stroke="#e3c14a" stroke-width="1.2"/>`).join('')}
    <path d="M268 130 C262 122 272 116 266 108 C262 104 266 100 268 98" stroke="#5ea845" stroke-width="1.6" fill="none"/>${[[262, 120], [270, 112], [262, 106]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.2" fill="#5aa14f"/>`).join('')}
    <ellipse cx="320" cy="124" rx="16" ry="7" fill="#5aa14f"/><ellipse cx="334" cy="126" rx="7" ry="4.2" fill="#2f6b2f"/><path d="M308 122 l3 -6 l3 6" fill="#f6b928"/></g>`;
  // squash crate for the food bank
  if (done[4]) s += `<g><rect x="44" y="124" width="34" height="14" fill="#c98f5a" stroke="#7a5233"/><path d="M44 131 h34" stroke="#7a5233"/>${[[52, 122], [62, 121], [71, 122]].map(([x, y], k) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" fill="${k === 1 ? '#d9e6a3' : '#2f6b2f'}" stroke="#1f4d22" stroke-width=".5"/>`).join('')}</g>`;
  // Ellie's notebook on the bench after Ellie's bet
  if (done[1]) s += `<g><rect x="96" y="124" width="28" height="4" fill="#7a5233"/><path d="M100 128 v8 M120 128 v8" stroke="#7a5233" stroke-width="2"/><rect x="104" y="118" width="12" height="7" fill="#fff" stroke="#6a8ca3" transform="rotate(-6 110 121)"/></g>`;
  return svg(s, label, '0 0 400 150');
}

export function rewardArt(i, done, extra = 0) {
  if (i === 0) {
    const jars = done ? 6 : Math.min(6, Math.floor(extra / 2));
    let s = `<rect width="100" height="100" fill="#fbf3e2"/><rect x="6" y="54" width="88" height="5" rx="1" fill="#8b6a45"/><rect x="6" y="86" width="88" height="5" rx="1" fill="#8b6a45"/>`;
    for (let k = 0; k < 6; k++) {
      const x = 10 + k * 14;
      s += k < jars
        ? `<rect x="${x}" y="63" width="10" height="22" rx="2" fill="#f2cf5b" stroke="#a37f22"/><rect x="${x}" y="61" width="10" height="3.4" rx="1" fill="#a77b4a"/><rect x="${x + 1.5}" y="70" width="7" height="6" fill="#fff" opacity=".7"/>`
        : `<rect x="${x}" y="63" width="10" height="22" rx="2" fill="none" stroke="#c9b48e" stroke-dasharray="2 2"/>`;
    }
    return svg(s);
  }
  if (i === 2) {
    const colors = ['#d9534f', '#f0ad4e', '#5cb85c', '#5bc0de', '#9b59b6', '#f2cf5b', '#d9534f'];
    return svg(`<rect width="100" height="100" fill="#eef6fb"/><path d="M4 22 Q50 46 96 22" stroke="#6b4b2a" fill="none" stroke-width="1.5"/>${done ? colors.map((c, k) => { const x = 8 + k * 13; const y = 22 + Math.sin((x / 100) * Math.PI) * 12; return `<path d="M${x} ${y} l7 0 l-3.5 14z" fill="${c}"/>`; }).join('') + '<text x="50" y="80" font-size="11" text-anchor="middle" fill="#6b4b2a" font-family="sans-serif">Harvest Festival</text>' : ''}`);
  }
  if (i === 3) return svg(`<rect width="100" height="100" fill="#f7f2e7"/><rect x="34" y="34" width="32" height="44" rx="6" fill="#dbeef2" stroke="#7aa" stroke-width="1.6"/><rect x="37" y="28" width="26" height="8" rx="2" fill="#a77b4a"/><path d="M38 52 h24 l5 6 l-5 6 h-24z" fill="${done ? '#fff7dd' : '#eee'}" stroke="#8a7a50"/>${done ? '<path d="M42 58 h14" stroke="#8a7a50"/>' : ''}`);
  if (i === 4) return svg(`<rect width="100" height="100" fill="#f4f6fa"/><rect x="24" y="12" width="52" height="76" rx="3" fill="${done ? '#fffdf5' : '#eee'}" stroke="#8a9bb0"/>${done ? '<ellipse cx="50" cy="56" rx="16" ry="9" fill="url(#sk-dark-fruit)"/><path d="M32 26 h36 M32 32 h28 M32 38 h32" stroke="#8a9bb0"/>' : ''}`);
  return svg(`<circle cx="50" cy="50" r="30" fill="${done ? '#e8f4e0' : '#eee'}" stroke="#7a9a6a"/>`);
}

const ICONS = [
  '<path d="M50 80 V45" stroke="#2d6b2a" stroke-width="5" stroke-linecap="round"/><path d="M50 56 q-20 -2 -22 -22 q18 0 22 22z" fill="#5aa14f"/><path d="M50 50 q20 -6 24 -24 q-20 2 -24 24z" fill="#7cc25e"/>',
  '<circle cx="50" cy="50" r="17" fill="#f2c230"/><g stroke="#f2c230" stroke-width="5" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M${50 + Math.cos(a * Math.PI / 180) * 25} ${50 + Math.sin(a * Math.PI / 180) * 25} l${Math.cos(a * Math.PI / 180) * 7} ${Math.sin(a * Math.PI / 180) * 7}"/>`).join('') + '</g>',
  '<path d="M60 20 a30 30 0 1 0 20 50 a24 24 0 1 1 -20 -50z" fill="#8a7fc9"/><circle cx="34" cy="30" r="2" fill="#c9c2ef"/><circle cx="26" cy="46" r="1.5" fill="#c9c2ef"/>',
  '<path d="M50 14 l10 24 l26 2 l-20 17 l7 25 l-23 -14 l-23 14 l7 -25 l-20 -17 l26 -2z" fill="#e8a33a"/>',
  '<path d="M20 80 q0 -50 60 -60 q-6 56 -60 60z" fill="#5aa14f"/><path d="M22 78 q22 -24 52 -52" stroke="#2d6b2a" stroke-width="3"/>',
  '<path d="M50 14 q26 34 26 48 a26 26 0 0 1 -52 0 q0 -14 26 -48z" fill="#4a90d9"/><ellipse cx="41" cy="58" rx="4" ry="7" fill="#fff" opacity=".4"/>',
  '<path d="M20 60 q20 -30 46 -20 l16 -8 l-6 14 q-4 22 -30 24 q-14 0 -26 -10z" fill="#c8553d"/><circle cx="64" cy="44" r="3" fill="#222"/>',
  '<path d="M50 50 q-30 -30 -34 0 q4 26 34 0z M50 50 q30 -30 34 0 q-4 26 -34 0z" fill="#d97bb0"/><path d="M50 30 v40" stroke="#5a3a4a" stroke-width="4" stroke-linecap="round"/>',
];
export function profileIcon(i) { return svg(`<circle cx="50" cy="50" r="48" fill="#fbf6ea" stroke="#d9cfb5" stroke-width="2"/>${ICONS[(i - 1) % 8]}`); }

export function packetArt(crop, kind, line) {
  if (kind === 'jar') {
    return svg(`<rect x="26" y="26" width="48" height="60" rx="9" fill="#dbeef2" stroke="#7aa" stroke-width="2"/><rect x="30" y="16" width="40" height="12" rx="2.5" fill="#a77b4a"/><path d="M34 38 v34" stroke="#fff" stroke-width="3" opacity=".6"/>
      ${[[44, 70], [56, 72], [50, 64], [62, 66], [40, 62]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="3" fill="${crop === 1 ? '#f2cf5b' : crop === 2 ? '#e9e2d0' : '#efe7c8'}" stroke="#a99a6a" stroke-width=".6"/>`).join('')}
      <text x="50" y="52" font-size="20" text-anchor="middle" fill="#557" font-family="sans-serif">?</text>`);
  }
  const color = { 1: line === 'recessive' ? '#e7c46a' : '#f0b429', 2: '#7fb24a', 3: line === 'recessive' ? '#cfdc8f' : '#2f6b2f' }[crop];
  return svg(`<path d="M22 14 h56 v72 h-56z" fill="#fbf3dc" stroke="#b49b62" stroke-width="2"/><path d="M22 22 h56" stroke="#b49b62"/><path d="M22 14 l6 -5 h44 l6 5" fill="#efe2bd" stroke="#b49b62"/>
    <circle cx="50" cy="50" r="17" fill="${color}" stroke="#7a6a3a" stroke-width=".8"/><path d="M28 76 h44" stroke="#b49b62" stroke-width="2"/>`);
}

// ---------------------------------------------------------------- v0.1.3 illustrations

// Seed icon for a shelf lot: what the player can see (corn kernel type), or a plain seed.
export function lotIcon(lot, label = '') {
  const crop = lot.crop;
  let body = '<rect width="40" height="40" rx="9" fill="#f6efdc"/>';
  if (lot.origin === 'jar') body += `<rect x="11" y="10" width="18" height="23" rx="4" fill="#dbeef2" stroke="#7aa"/><rect x="13" y="7" width="14" height="4" rx="1" fill="#a77b4a"/><text x="20" y="27" font-size="11" text-anchor="middle" fill="#557" font-family="sans-serif">?</text>`;
  else if (crop === 1 && lot.look === 'wrinkled') body += `<path d="M10 21 q1 -10 10 -10.5 q9 0.5 10 10.5 q-1 8.5 -10 9 q-9 -0.5 -10 -9z" fill="url(#sk-wrinkled)" stroke="#8a6a2a"/><path d="M14 17 l2.4 2.4 l2.4 -2.6 l2.4 2.6 l2.4 -2.4 M13.5 23 l2.6 -2 l2.6 2 l2.6 -2 l2.6 2" stroke="#8a6a2a" fill="none" stroke-width=".9"/>`;
  else if (crop === 1) body += `<path d="M10 21 q0 -10.5 10 -10.8 q10 0.3 10 10.8 q-1 8.5 -10 9 q-9 -0.5 -10 -9z" fill="url(#sk-kernel)" stroke="#a37f22"/><ellipse cx="16" cy="16" rx="3" ry="1.8" fill="#fff" opacity=".7"/>`;
  else if (crop === 2) body += `<path d="M11 20 q2 -9 11 -8 q8 1 7 9 q-1 8 -9 8 q-4 0 -5 -3 q-5 -1 -4 -6z" fill="#efe6d2" stroke="#9a8a6a"/><path d="M18 14 q-2 5 1 8" stroke="#c8b590" fill="none"/>`;
  else body += `<ellipse cx="20" cy="20" rx="7.5" ry="11" transform="rotate(25 20 20)" fill="#f3ecd2" stroke="#a99a6a"/><ellipse cx="20" cy="20" rx="5" ry="8" transform="rotate(25 20 20)" fill="none" stroke="#d8cca4"/>`;
  if (lot.origin === 'gift') body += `<path d="M29 6 l3 3 l4 -1 l-1 4 l3 3 l-4 1 l-1 4 l-3 -3 l-4 1 l1 -4 l-3 -3 l4 -1z" fill="#e8a33a"/>`;
  return svg(body, label, '0 0 40 40');
}

// A crop close-up for the top of a harvest reveal.
// For squash, `fruitLook` is the mother's observed fruit shade (the fruit is hers); unknown falls back to dark as before.
export function harvestArt(crop, fruitLook = null) {
  if (crop === 1) return svg(`<rect width="120" height="60" rx="10" fill="#fbf3e2"/><path d="M14 30 q30 -20 70 -14 q14 2 22 14 q-8 12 -22 14 q-40 6 -70 -14z" fill="#e7c46a" stroke="#a37f22"/>
    ${Array.from({ length: 30 }, (_, k) => `<circle cx="${26 + (k % 10) * 7}" cy="${24 + Math.floor(k / 10) * 6}" r="2.6" fill="url(#sk-kernel)" stroke="#a37f22" stroke-width=".3"/>`).join('')}
    <path d="M14 30 h-8" stroke="#8a6a3a" stroke-width="5" stroke-linecap="round"/><path d="M18 27 q10 -12 26 -12 q-14 6 -18 14z M18 33 q10 12 26 12 q-14 -6 -18 -14z" fill="#d9c08a" stroke="#8a6a3a" stroke-width=".7"/>`, '', '0 0 120 60');
  if (crop === 2) return svg(`<rect width="120" height="60" rx="10" fill="#f4f7ea"/>${[0, 1, 2].map(k => `<g transform="translate(${18 + k * 32} 14) rotate(${k * 8 - 8})"><path d="M0 0 q14 4 26 18 q-2 6 -8 4 q-10 -12 -18 -16z" fill="#c8ab70" stroke="#8a6a3a"/>${[6, 12, 18].map(x => `<ellipse cx="${x}" cy="${x * 0.6}" rx="2.6" ry="2" fill="#efe6d2"/>`).join('')}</g>`).join('')}`, '', '0 0 120 60');
  return svg(`<rect width="120" height="60" rx="10" fill="#f7f6e6"/><ellipse cx="44" cy="32" rx="26" ry="16" fill="url(#${fruitLook === 'light' ? 'sk-light-fruit' : 'sk-dark-fruit'})" stroke="${fruitLook === 'light' ? '#8a9a4a' : '#173d1a'}"/><path d="M60 22 a22 14 0 0 1 0 20" fill="#fff6d8" stroke="#a99a6a"/>
    ${[[64, 26], [68, 32], [64, 38]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="1.8" fill="#f3ecd2" stroke="#a99a6a" stroke-width=".4"/>`).join('')}
    ${[[86, 22], [96, 30], [88, 40], [104, 40], [100, 18]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.2" transform="rotate(30 ${x} ${y})" fill="#f3ecd2" stroke="#a99a6a" stroke-width=".5"/>`).join('')}`, '', '0 0 120 60');
}

// Library page illustrations: the idea of each discovery, drawn as a small diagram.
export function libraryArt(crop, kind) {
  const dom = { 1: 'url(#sk-kernel)', 2: '#5aa14f', 3: 'url(#sk-dark-fruit)' }[crop];
  const rec = { 1: 'url(#sk-wrinkled)', 2: '#b8d39a', 3: 'url(#sk-light-fruit)' }[crop];
  const tok = (x, y, fill, r = 7, ring = false) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#6a5a3a" stroke-width="${ring ? 2 : 0.8}"/>`;
  const sym = (x, y, t) => `<text x="${x}" y="${y + 3.5}" font-size="9" text-anchor="middle" fill="#3a2f1f" font-family="sans-serif" font-weight="700">${t}</text>`;
  const [D, R] = { 1: ['●', '✱'], 2: ['↑', '✿'], 3: ['■', '□'] }[crop];
  let body = '<rect width="160" height="70" rx="10" fill="#fbf6ea"/>';
  if (kind === 'recessive') {
    body += tok(40, 35, rec, 16, true) + sym(40, 35, R) + `<text x="66" y="30" font-size="10" fill="#3a2f1f" font-family="sans-serif">two recessive</text><text x="66" y="44" font-size="10" fill="#3a2f1f" font-family="sans-serif">copies: it shows</text>`;
  } else if (kind === 'carrier') {
    body += tok(80, 16, dom, 9, true) + sym(80, 16, D) + '<path d="M80 25 V34 M40 34 H120 M40 34 V42 M66 34 V42 M94 34 V42 M120 34 V42" stroke="#8a7a50" fill="none"/>';
    [[40, dom, D], [66, dom, D], [94, rec, R], [120, dom, D]].forEach(([x, f, t]) => { body += tok(x, 52, f, 8) + sym(x, 52, t); });
    body += '<text x="96" y="14" font-size="8" fill="#3a2f1f" font-family="sans-serif">looks dominant…</text><text x="102" y="68" font-size="8" fill="#3a2f1f" font-family="sans-serif" text-anchor="middle">…one recessive child</text>';
  } else {
    body += tok(18, 35, dom, 9, true) + sym(18, 35, D) + '<path d="M28 35 H40" stroke="#8a7a50"/>';
    for (let k = 0; k < 11; k++) body += tok(48 + (k % 6) * 18, 16 + Math.floor(k / 6) * 20, dom, 7) + sym(48 + (k % 6) * 18, 16 + Math.floor(k / 6) * 20, D);
    body += '<text x="93" y="64" font-size="8" fill="#3a2f1f" font-family="sans-serif" text-anchor="middle">11 offspring, 0 recessive</text>';
  }
  return svg(body, '', '0 0 160 70');
}

// Story card illustrations. Places and objects only; no likenesses of real people.
export function storyArt(k) {
  if (k === 0) {
    return svg(`<rect width="200" height="90" rx="10" fill="#f6efdc"/>
      <g transform="translate(36 14)"><path d="M10 0 V66" stroke="#6aa84f" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M10 ${10 + i * 9} l-6 3 l6 4z" fill="#a8864a" stroke="#6b5a2a" stroke-width=".6"/>`).join('')}</g>
      <text x="46" y="86" font-size="8" text-anchor="middle" fill="#5a4a2a" font-family="sans-serif">teosinte</text>
      <path d="M78 46 h30 l-6 -5 m6 5 l-6 5" stroke="#8a7a50" stroke-width="1.6" fill="none"/><text x="93" y="38" font-size="7" text-anchor="middle" fill="#5a4a2a" font-family="sans-serif">many generations</text>
      <g transform="translate(130 12)"><path d="M10 6 q16 -4 22 18 q4 22 -6 40 q-14 6 -22 -6 q-8 -24 6 -52z" fill="#e7c46a" stroke="#a37f22"/>
      ${Array.from({ length: 24 }, (_, i) => `<circle cx="${12 + (i % 4) * 5}" cy="${14 + Math.floor(i / 4) * 8}" r="2.2" fill="url(#sk-kernel)"/>`).join('')}</g>
      <text x="152" y="86" font-size="8" text-anchor="middle" fill="#5a4a2a" font-family="sans-serif">corn</text>`, 'A teosinte spike with a few hard-cased seeds beside a corn ear with many kernels', '0 0 200 90');
  }
  if (k === 1) {
    const kern = (x, y, i) => `<g><ellipse cx="${x}" cy="${y}" rx="7" ry="8" fill="#f2e3a8" stroke="#a37f22" stroke-width=".6"/>${[0, 1, 2].map(j => `<circle cx="${x - 3 + ((i * 7 + j * 5) % 7)}" cy="${y - 3 + ((i * 3 + j * 4) % 7)}" r="${0.8 + ((i + j) % 3) * 0.5}" fill="${['#6b2f6b', '#8a3a2a', '#3a2a6b'][(i + j) % 3]}"/>`).join('')}${i % 3 === 0 ? `<path d="M${x - 4} ${y + 4} q4 -6 8 -8" stroke="#6b2f6b" stroke-width="1.2" fill="none"/>` : ''}</g>`;
    return svg(`<rect width="200" height="90" rx="10" fill="#f6efdc"/>${Array.from({ length: 18 }, (_, i) => kern(22 + (i % 9) * 19, 28 + Math.floor(i / 9) * 26, i)).join('')}
      <text x="100" y="84" font-size="8" text-anchor="middle" fill="#5a4a2a" font-family="sans-serif">spotted and streaked kernels</text>`, 'Corn kernels with colored spots and streaks', '0 0 200 90');
  }
  return svg(`<rect width="200" height="90" rx="10" fill="#eef4e4"/><path d="M0 70 H200 V90 H0z" fill="#b99a6a"/>
    <g><rect x="52" y="30" width="78" height="30" rx="3" fill="#c98f5a" stroke="#7a5233"/><path d="M50 30 q41 -22 82 0" fill="#f3ead2" stroke="#b9a77f"/>
    <circle cx="66" cy="66" r="9" fill="none" stroke="#5e3324" stroke-width="2.4"/><circle cx="116" cy="66" r="9" fill="none" stroke="#5e3324" stroke-width="2.4"/>
    <path d="M60 40 h20 M60 46 h14" stroke="#7a5233"/><rect x="92" y="38" width="30" height="16" fill="#fbf3dc" stroke="#7a5233"/><text x="107" y="49" font-size="6.5" text-anchor="middle" fill="#5e3324" font-family="sans-serif">SOIL</text></g>
    <path d="M130 50 h18 l8 -6" stroke="#7a5233" stroke-width="2" fill="none"/>
    <g transform="translate(160 54)">${[0, 1, 2].map(i => `<ellipse cx="${i * 9}" cy="0" rx="5" ry="3" fill="#d9b77c" stroke="#8a6a3a" stroke-width=".6"/>`).join('')}</g>
    <g transform="translate(18 50)"><path d="M0 16 q4 -14 10 -16 q4 10 -2 16z" fill="#5aa14f"/><path d="M8 16 q6 -12 12 -12 q0 10 -6 12z" fill="#7cc25e"/></g>
    <text x="100" y="85" font-size="7" text-anchor="middle" fill="#3a2f1f" font-family="sans-serif">wagon classroom: peanuts, cowpeas, soil</text>`, 'A horse-drawn style wagon classroom carrying soil samples and peanuts', '0 0 200 90');
}

// A one-time burst of confetti inside a scene banner when a request is finished (decorative; hidden under reduced motion).
// Returns a group to place inside the 400 x 150 scene drawing.
export function confettiArt() {
  const colors = ['#d9534f', '#f0ad4e', '#5cb85c', '#5bc0de', '#9b59b6', '#f2cf5b'];
  let g = '';
  for (let k = 0; k < 34; k++) {
    const x = (k * 53 + 17) % 396 + 2, d = ((k * 37) % 9) / 10, c = colors[k % colors.length], r = (k * 47) % 180;
    g += k % 3 ? `<rect class="cf" x="${x}" y="-8" width="5" height="3" rx="1" fill="${c}" transform="rotate(${r} ${x + 2.5} -6.5)" style="animation-delay:${d}s"/>`
      : `<circle class="cf" cx="${x}" cy="-6" r="2.2" fill="${c}" style="animation-delay:${d}s"/>`;
  }
  return `<g class="confetti">${g}</g>`;
}

// Small illustrated steps for the Help page (decorative: each step has a written caption beside it).
const mini = body => svg(`<rect width="100" height="80" rx="8" fill="url(#sk-sky)"/><circle cx="92" cy="4" r="22" fill="url(#sk-sunglow)"/><path d="M0 66 Q50 62 100 66 V80 H0z" fill="url(#sk-soil)"/>${body}`, '', '0 0 100 80');
const stalk = (x, top) => `<path d="M${x} 66 V${top}" stroke="#4f9a3e" stroke-width="3" stroke-linecap="round"/>` +
  `<path d="M${x} 56 q-14 -8 -20 2 q10 -2 20 -2z M${x} 48 q14 -8 20 2 q-10 -2 -20 -2z" fill="url(#sk-leaf)"/>`;
const tassel = (x, y) => `<g stroke="#e3c14a" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M${x} ${y + 6} V${y - 4}"/><path d="M${x} ${y} q-6 -3 -9 1 M${x} ${y} q6 -3 9 1 M${x} ${y + 3} q-5 -2 -8 3 M${x} ${y + 3} q5 -2 8 3"/></g>`;
const paperBag = (x, y, w, h) => `<g><path d="M${x} ${y} h${w} l-1.5 ${h} h${-w + 3}z" fill="#f3ead2" stroke="#b9a77f"/><path d="M${x + 2} ${y + 3} h${w - 4}" stroke="#b9a77f" stroke-width=".7"/></g>`;
const pollen = (pts, r = 1.3) => `<g fill="#f2c94c" stroke="#c9971f" stroke-width=".3">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
const arrow = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.min(y1, y2) - 10} ${x2} ${y2}" stroke="#c8553d" stroke-width="1.6" fill="none" stroke-dasharray="3 2"/><path d="M${x2} ${y2} l-4 -3 M${x2} ${y2} l-1 -5" stroke="#c8553d" stroke-width="1.6" stroke-linecap="round"/>`;
const kernel = (x, y, wr) => wr ? `<g><circle cx="${x}" cy="${y}" r="3.4" fill="url(#sk-wrinkled)" stroke="#9a7a3a" stroke-width=".4"/><path d="M${x - 2} ${y - 1} q2 1.5 4 0 M${x - 1.6} ${y + 1.2} q1.6 1 3.2 0" stroke="#9a7a3a" stroke-width=".5" fill="none"/></g>` : `<circle cx="${x}" cy="${y}" r="3.4" fill="url(#sk-kernel)" stroke="#b08a2a" stroke-width=".4"/>`;
const flowerStar = (x, y, r = 7) => { let d = ''; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .45 : r; d += `${k ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`; } return `<path d="${d}z" fill="url(#sk-flower)" stroke="#c9971f" stroke-width=".5"/>`; };
const vine = `<path d="M8 64 Q40 58 70 63 T96 60" stroke="#5aa14f" stroke-width="2.4" fill="none"/><ellipse cx="30" cy="54" rx="11" ry="8" fill="url(#sk-leaf)"/><ellipse cx="76" cy="52" rx="10" ry="7.5" fill="url(#sk-leaf)"/>`;

export function helpStepArt(kind) {
  switch (kind) {
    case 'corn-bag': return mini(`${stalk(44, 14)}${tassel(44, 12)}${bag(48, 30, 13, 20)}`);
    case 'corn-pollen': return mini(`${stalk(40, 20)}${tassel(40, 18)}${pollen([[37, 28], [43, 31], [39, 35], [45, 36], [41, 40]])}${paperBag(33, 42, 16, 14)}`);
    case 'corn-apply': return mini(`${stalk(58, 16)}${bag(62, 32, 13, 20)}${paperBag(14, 26, 16, 14)}${pollen([[22, 24], [26, 21]])}${arrow(30, 26, 62, 36)}`);
    case 'corn-harvest': {
      const ks = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) ks.push(kernel(28 + c * 7.4, 30 + r * 7.6, (r * 7 + c) % 4 === 1));
      return mini(`<path d="M18 38 q-8 -2 -12 4 q8 4 12 0z" fill="#c8ab70"/><ellipse cx="50" cy="38" rx="30" ry="13" fill="#f6e7b0" stroke="#b08a2a" stroke-width=".8"/>${ks.join('')}`);
    }
    case 'squash-tape': return mini(`${vine}<ellipse cx="52" cy="52" rx="5" ry="3.6" fill="#8fbf5a"/><path d="M57 52 q6 -10 2 -16 q-6 4 -4 10 q-4 -6 -9 -4 q2 7 9 10z" fill="#f6c94a" stroke="#c9971f" stroke-width=".6"/><path d="M53 42 l9 4" stroke="#fff" stroke-width="3.2"/><path d="M53 42 l9 4" stroke="#b9a77f" stroke-width="3.2" stroke-opacity=".35"/>`);
    case 'squash-pollinate': return mini(`${vine}${flowerStar(24, 40)}<text x="24" y="75" font-size="6.5" text-anchor="middle" fill="#fbf3dc" font-family="sans-serif">male</text>${pollen([[24, 40], [27, 38]], 1.2)}${arrow(30, 38, 66, 42)}<ellipse cx="74" cy="50" rx="5" ry="3.6" fill="#8fbf5a"/>${flowerStar(72, 42, 6.5)}<text x="74" y="75" font-size="6.5" text-anchor="middle" fill="#fbf3dc" font-family="sans-serif">female</text>`);
    case 'squash-fruit': return mini(`${vine}<ellipse cx="50" cy="55" rx="15" ry="9" fill="url(#sk-dark-fruit)"/><ellipse cx="45" cy="51" rx="5" ry="2" fill="#fff" opacity=".25"/><path d="M36 55 q-4 -6 0 -10" stroke="#5aa14f" stroke-width="1.6" fill="none"/>`);
    case 'bean-habit': return mini(`<path d="M30 66 V18" stroke="#4f9a3e" stroke-width="2.4" stroke-linecap="round"/>${[24, 34, 44, 54].map((y, k) => `<ellipse cx="${30 + (k % 2 ? 6 : -6)}" cy="${y}" rx="6" ry="3.6" fill="url(#sk-leaf)"/>`).join('')}<path d="M30 18 q3 -4 6 -2" stroke="#4f9a3e" stroke-width="1.6" fill="none"/><text x="40" y="20" font-size="12" font-weight="700" fill="#2d6b2a" font-family="sans-serif">↑</text>` +
      `<path d="M72 66 V42" stroke="#4f9a3e" stroke-width="2.4" stroke-linecap="round"/>${[48, 56].map((y, k) => `<ellipse cx="${72 + (k % 2 ? 6 : -6)}" cy="${y}" rx="6" ry="3.6" fill="url(#sk-leaf)"/>`).join('')}${[[68, 38], [72, 35], [76, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#f6f1ff" stroke="#9a7fc9" stroke-width=".6"/>`).join('')}<text x="80" y="32" font-size="12" fill="#6b4300" font-family="sans-serif">✿</text>`);
    case 'bean-cross': return mini(`<path d="M28 66 V30" stroke="#4f9a3e" stroke-width="2.4"/><ellipse cx="22" cy="44" rx="6" ry="3.6" fill="url(#sk-leaf)"/><circle cx="28" cy="28" r="2.8" fill="#f6f1ff" stroke="#9a7fc9" stroke-width=".6"/>${pollen([[30, 25]], 1.2)}${arrow(32, 26, 68, 30)}<path d="M72 66 V34" stroke="#4f9a3e" stroke-width="2.4"/><ellipse cx="78" cy="46" rx="6" ry="3.6" fill="url(#sk-leaf)"/><circle cx="72" cy="31" r="2.8" fill="#e8dcff" stroke="#9a7fc9" stroke-width=".6"/>`);
  }
  return '';
}

// Bean or squash seeds from one harvest: all drawn alike, because their coats don't show the trait.
export function seedGrid(crop, n) {
  const cols = 12; let out = '';
  for (let i = 0; i < n; i++) {
    const x = 4.5 + (i % cols) * 8, y = 5 + Math.floor(i / cols) * 9;
    out += crop === 2
      ? `<g class="kernel" style="--i:${i}"><path d="M${x - 3.4} ${y} q0 -3 3 -3.1 q3.6 0 3.8 2.6 q-1.2 .6 -1.4 1.6 q0 1.8 -2.4 1.9 q-3 0 -3 -3z" fill="${C.bean}" stroke="${C.beanEdge}" stroke-width=".55"/><ellipse cx="${x - 1.2}" cy="${y - 1.4}" rx="1" ry=".5" fill="#fff" opacity=".8"/></g>`
      : `<g class="kernel" style="--i:${i}"><ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.3" fill="#f6efd6" stroke="#c9b48e" stroke-width=".55"/><ellipse cx="${x}" cy="${y}" rx="2.4" ry="1.4" fill="none" stroke="#e6d9b4" stroke-width=".4"/><ellipse cx="${x - 1.2}" cy="${y - .8}" rx=".9" ry=".4" fill="#fff" opacity=".8"/></g>`;
  }
  return svg(out, '', `0 0 97 ${Math.ceil(n / cols) * 9 + 2}`);
}
