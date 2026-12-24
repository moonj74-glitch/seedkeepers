// Accessibility and touch-size checks on every page the views draw, in a spread of game states from full
// playthroughs, in both editions. Uses the in-memory page in fake-dom.js: it sees names, labels and ids,
// not layout. Real-browser and screen-reader checks stay in tests/browser/ and docs/TEST-REPORT.md.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildEdition } from '../scripts/build.mjs';
import { playFullGame } from './bot.js';
import { installFakeDom } from './fake-dom.js';

const SITE = join(import.meta.dirname, '..', 'site');
const VIEWS = ['gardenView', 'seedsView', 'requestsView', 'libraryView', 'settingsView', 'helpView'];
let editions;

before(async () => {
  installFakeDom();
  const out = await mkdtemp(join(tmpdir(), 'sk-a11y-'));
  await buildEdition('garden', out);
  editions = {
    full: await import(pathToFileURL(join(SITE, 'js/ui/views.js')).href),
    garden: await import(pathToFileURL(join(out, 'js/ui/views.js')).href),
  };
});

function ctxFor(state, ui = {}) {
  const noop = () => null;
  const base = { offline: 'yes', update: false, plot: null, grew: new Set(), splash: new Set(), nextClosed: false, shelfSort: 'newest', shelfCrop: 'all', shelfLimit: 24, favOnly: false, lotMore: false, storageKept: 'no' };
  return new Proxy({ session: { mode: 'persistent', state }, ui: { ...base, ...ui }, sceneBanner: () => '<svg aria-hidden="true"></svg>', reader: { say: noop } }, { get: (t, k) => (k in t ? t[k] : noop) });
}

function* screens(views, state) {
  const ctx = ctxFor(state);
  for (const v of VIEWS) yield [v, views[v](ctx)];
  for (let i = 0; i < 9; i++) { ctx.ui.plot = i; yield [`garden, plot ${i + 1}`, views.gardenView(ctx)]; }
  ctx.ui.plot = null; ctx.ui.lotMore = true;
  yield ['seeds, More open', views.seedsView(ctx)];
}

function walk(n, f, anc = []) { if (!n.tagName) return; f(n, anc); for (const c of n.childNodes) walk(c, f, [...anc, n]); }
const cls = (n, c) => n.className.split(' ').includes(c);

// Everything wrong on one screen, as readable lines.
function problems(tree) {
  const out = [], ids = new Set(), labelFor = new Set();
  walk(tree, n => { if (n.tagName === 'LABEL' && n.getAttribute('for')) labelFor.add(n.getAttribute('for')); });
  walk(tree, (n, anc) => {
    const id = n.getAttribute('id');
    if (id) { if (ids.has(id)) out.push(`duplicate id "${id}"`); ids.add(id); }
    const named = n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.textContent.trim();
    if (n.tagName === 'BUTTON' && !named) out.push(`button with no name (class "${n.className}")`);
    if (n.tagName === 'A' && !named) out.push('link with no name');
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(n.tagName)
      && !(n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || anc.some(a => a.tagName === 'LABEL') || (id && labelFor.has(id)))) out.push(`${n.tagName.toLowerCase()} with no label (id "${id}")`);
    if (n.getAttribute('role') === 'img' && !n.getAttribute('aria-label') && !n.getAttribute('aria-labelledby')) out.push(`picture with no label (class "${n.className}")`);
    // Drawings: each must either be a labelled picture or be hidden from screen readers.
    const svg = /^\s*<svg\b[^>]*>/.exec(n.rawHTML || '');
    if (svg && !/aria-hidden="true"/.test(svg[0]) && !(/role="img"/.test(svg[0]) && /aria-label="[^"]+"/.test(svg[0]))
      && n.getAttribute('aria-hidden') !== 'true' && n.getAttribute('role') !== 'img' && !anc.some(a => a.getAttribute('aria-hidden') === 'true')) out.push(`drawing neither labelled nor hidden (in ${n.tagName.toLowerCase()}.${n.className})`);
    // Touch size: the only summaries and links drawn are ones styles.css sizes to at least 44px tall.
    if (n.tagName === 'SUMMARY' && !anc.some(a => cls(a, 'next-experiment') || cls(a, 'lot-more'))) out.push('summary outside a 44px-styled disclosure');
    if (n.tagName === 'A' && !anc.some(a => cls(a, 'help-toc'))) out.push(`link outside the Help contents (${n.textContent.slice(0, 30)})`);
  });
  return out;
}

for (const edition of ['full', 'garden']) {
  test(`${edition} edition: every button, field, link and drawing has a name; ids are unique; summaries and links are touch-sized`, () => {
    let checked = 0, k = 0;
    const seen = new Map();
    for (const seed of [11, 2026]) {
      playFullGame(seed, s => {
        if (k++ % 40) return;
        for (const [name, tree] of screens(editions[edition], s)) {
          for (const p of problems(tree)) if (!seen.has(p)) seen.set(p, `${name}, morning ${s.morning}`);
          checked++;
        }
      });
    }
    assert.deepEqual([...seen].map(([p, where]) => `${p} (${where})`), []);
    assert.ok(checked > 300, `checked ${checked} screens`);
  });
}

test('the checks above catch what they look for', () => {
  const { h } = { h: (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [a, v] of Object.entries(attrs)) if (a === 'svg') e.innerHTML = v; else e.setAttribute(a, v); e.append(...kids); return e; } };
  const bad = h('div', {}, h('button', {}), h('input', { id: 'x' }), h('span', { id: 'x' }), h('div', { svg: '<svg viewBox="0 0 1 1"></svg>' }), h('details', {}, h('summary', {}, 'More')), h('a', { href: '#a' }, 'Jump'), h('div', { role: 'img' }));
  assert.equal(problems(bad).length, 7);
  const good = h('div', {}, h('button', {}, 'Water'), h('label', { for: 'y' }, 'Name'), h('input', { id: 'y' }), h('div', { svg: '<svg role="img" aria-label="Corn"></svg>' }), h('div', { svg: '<svg aria-hidden="true"></svg>' }));
  assert.deepEqual(problems(good), []);
});

test('styles.css never shrinks a button, field, summary or link below 44px tall', async () => {
  const css = (await readFile(join(SITE, 'styles.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const tooSmall = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const [, sel, body] = m;
    if (!/(^|[\s,>(])(button|summary|select|input|textarea|a)\b/.test(sel)) continue;
    for (const d of body.matchAll(/(?:^|;)\s*(min-height|height|max-height)\s*:\s*([0-9.]+)px/g)) if (Number(d[2]) < 44) tooSmall.push(`${sel.trim()} { ${d[1]}: ${d[2]}px }`);
  }
  assert.deepEqual(tooSmall, []);
  assert.match(css, /button \{\s*min-height: 44px; min-width: 44px;/);
});

test('app.js dialogs: every field it builds has a label, every dialog a title, every icon-only button a name', async () => {
  const lines = (await readFile(join(SITE, 'js/ui/app.js'), 'utf8')).split('\n');
  const unlabelled = [];
  let fields = 0;
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/h\('(input|select|textarea)', \{([^}]*)\}/g)) {
      fields++;
      if (/'aria-label': '[^']+'/.test(m[2])) continue;
      const id = /\bid: '([^']+)'/.exec(m[2])?.[1] ?? (/\bid\b(?!:)/.test(m[2]) ? 'id' : null);
      const near = lines.slice(Math.max(0, i - 1), i + 10).join('\n');
      const ok = id && (id === 'id' ? /h\('label', \{ for: id \}/.test(near) : near.includes(`h('label', { for: '${id}' }`));
      if (!ok) unlabelled.push(`${i + 1}: ${m[1]}`);
    }
  });
  assert.deepEqual(unlabelled, []);
  assert.ok(fields >= 6, `checked ${fields} fields`);
  const src = lines.join('\n');
  const calls = [...src.matchAll(/openDialog\(\{([\s\S]{0,400})/g)];
  assert.ok(calls.length >= 10);
  for (const c of calls) assert.match(c[1], /\btitle:/, `dialog without a title: ${c[1].slice(0, 60)}`);
  // Buttons whose only content is a drawing must carry a name.
  for (const m of src.matchAll(/h\('button', \{([^}]*)\}, (?:h\('span', \{[^}]*svg|svg)/g)) assert.match(m[1], /'aria-label'/);
});
