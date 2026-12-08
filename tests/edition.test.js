// The garden edition: a separate built copy of the game with no characters, scenes or story cards
// (held for review under the CLAUDE.md release holds). These tests build it, play full games through
// its own modules, render every view in a fake DOM, and check that nothing held back reaches a player,
// while rules and saves stay byte-for-byte the same as the full edition.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildEdition } from '../scripts/build.mjs';
import { playFullGame } from './bot.js';
import { installFakeDom, allWords } from './fake-dom.js';

const SITE = join(import.meta.dirname, '..', 'site');
// Names, and the words that introduce the characters or the story cards. None may reach a garden player.
const HELD = /Lupe|Ellie|Doña|Dona |Begay|Navarro|Story card|story card|Conversations|teosinte|Teosinte|McClintock|Carver|Diné|Navajo/;

let out, G, F;
async function walk(dir) {
  const r = [];
  for (const n of await readdir(dir)) { const p = join(dir, n); if ((await stat(p)).isDirectory()) r.push(...await walk(p)); else r.push(p); }
  return r;
}
const load = (root, rel) => import(pathToFileURL(join(root, rel)).href);

before(async () => {
  installFakeDom();
  out = await mkdtemp(join(tmpdir(), 'sk-garden-'));
  await buildEdition('garden', out);
  G = { text: await load(out, 'js/ui/text.js'), story: await load(out, 'js/ui/story.js'), views: await load(out, 'js/ui/views.js'), art: await load(out, 'js/ui/art.js') };
  F = { text: await load(SITE, 'js/ui/text.js'), story: await load(SITE, 'js/ui/story.js'), views: await load(SITE, 'js/ui/views.js') };
});

test('the garden build differs from site/ only in its edition switch and offline list; site/ stays full', async () => {
  const files = (await walk(SITE)).map(p => relative(SITE, p));
  assert.deepEqual((await walk(out)).map(p => relative(out, p)).sort(), files.sort());
  const differ = [];
  for (const f of files) if (!(await readFile(join(SITE, f))).equals(await readFile(join(out, f)))) differ.push(f.split('\\').join('/'));
  assert.deepEqual(differ.sort(), ['js/edition.js', 'sw.js']);
  assert.match(await readFile(join(SITE, 'js/edition.js'), 'utf8'), /export const EDITION = 'full';/);
  assert.match(await readFile(join(out, 'js/edition.js'), 'utf8'), /export const EDITION = 'garden';/);
  const sw = await readFile(join(out, 'sw.js'), 'utf8');
  const listed = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1]).filter(f => f !== './').sort();
  assert.deepEqual(listed, files.map(f => f.split('\\').join('/')).filter(f => f !== 'sw.js' && f !== '_headers').sort());
  assert.match(sw, /const VERSION = '[0-9.]+-garden-[0-9a-f]{12}'/);
});

function fakeCtx(state, views, mode = 'normal') {
  const session = { mode, state };
  const ui = { offline: 'yes', update: false, plot: null, grew: new Set(), splash: new Set(), nextClosed: false, shelfSort: 'newest', shelfCrop: 'all', shelfLimit: 24, favOnly: false, lotMore: false };
  const noop = () => null;
  return new Proxy({ session, ui, sceneBanner: () => '<svg></svg>', reader: { say: noop } }, { get: (t, k) => (k in t ? t[k] : noop) });
}

function renderAll(mods, state) {
  const words = [];
  const ctx = fakeCtx(state);
  for (const v of ['gardenView', 'seedsView', 'requestsView', 'libraryView', 'settingsView', 'helpView']) words.push(allWords(mods.views[v](ctx)));
  for (let i = 0; i < 9; i++) ctx.ui.plot = i, words.push(allWords(mods.views.gardenView(ctx)));
  return words.join('\n');
}

test('every view, in every state of full playthroughs, shows no held character or story content (garden)', () => {
  let screens = 0, k = 0;
  for (const seed of [11, 2026]) {
    playFullGame(seed, s => {
      if (k++ % 40) return; // a spread of states from new game to all nine Library pages
      const words = renderAll(G, s);
      const hit = words.match(HELD);
      assert.equal(hit, null, `held content "${hit && hit[0]}" on a garden screen at morning ${s.morning}`);
      screens++;
    });
  }
  assert.ok(screens > 20, `rendered ${screens} states`);
});

test('the full edition still shows the characters and story cards (the check above can see them)', () => {
  let seen = false;
  playFullGame(11, s => { if (!seen && s.tutorial === 'complete') seen = /Ellie/.test(renderAll(F, s)) && /Story card/.test(renderAll(F, s)); });
  assert.ok(seen);
});

test('garden text functions: neutral voice, no scenes, no story notices, same rules text otherwise', () => {
  const { text, story } = G;
  let checked = 0;
  playFullGame(7, s => {
    const step = s.goal === 'tutorial' ? text.tutorialStep(s) : null;
    if (step) { assert.equal(step.who, 'guide'); assert.doesNotMatch(step.text, HELD); }
    const hint = story.hintFor(s);
    if (hint) {
      assert.equal(hint.who, 'guide');
      assert.doesNotMatch(hint.text, HELD);
      assert.equal(hint.text, F.story.hintFor(s).text, 'same hint as the full edition');
    }
    const next = text.nextExperiment(s);
    if (next) assert.doesNotMatch(JSON.stringify(next), HELD);
    assert.doesNotMatch(text.goalText(s), HELD);
    assert.deepEqual(story.replayableScenes(s), []);
    checked++;
  });
  assert.ok(checked > 100);
  for (const r of text.REQUESTS) { assert.equal(r.who, 'guide'); assert.doesNotMatch(JSON.stringify(r), HELD); }
  assert.deepEqual(text.REQUESTS.map(r => r.target), F.text.REQUESTS.map(r => r.target));
  for (const a of ['carrier', 'strong', 'inconclusive']) assert.doesNotMatch(text.ellieResponse(a), HELD);
  for (const e of [{ type: 'story', story: 0 }, { type: 'story', story: 2 }]) assert.equal(text.eventText(e), null);
  assert.deepEqual(story.scenesFor([{ type: 'tutorial', state: 'complete' }, { type: 'unlock', crop: 2 }, { type: 'request-complete', request: 1 }, { type: 'all-requests-complete' }], null), []);
  assert.equal(story.predictionLine('match', 3), null);
  assert.doesNotMatch(G.art.portrait('guide', 'Garden notes'), /pt-(lupe|ellie)/);
  // The story cards are kept, not deleted: the data is still in the build for when review clears.
  assert.equal(text.STORIES.length, 3);
});

test('app.js: every line that names a character or opens a story card is switched off in the garden edition', async () => {
  const src = await readFile(join(SITE, 'js/ui/app.js'), 'utf8');
  const lines = src.split('\n');
  // Functions the garden edition never calls: scenes only open from scenesFor (empty in garden), the intro
  // (guarded), or a Library button (not rendered in garden); story cards only open from queueStory (guarded).
  const neverCalled = ['function showScene(', 'function showStory('];
  let inside = false;
  const unguarded = [];
  lines.forEach((line, i) => {
    if (neverCalled.some(f => line.startsWith(f))) inside = true;
    else if (inside && line.startsWith('}')) { inside = false; return; }
    if (inside || line.trim().startsWith('//') || line.startsWith('import ')) return;
    if (/Lupe|Ellie|Begay|Navarro|showStory\(|SCENES\.|predictionLine\(/.test(line) && !/GARDEN|GUIDE|ctx\.(story|scene) =/.test(line)) unguarded.push(`${i + 1}: ${line.trim()}`);
  });
  // The title scene's two portraits sit inside a GARDEN ? null : ... branch that opens on the line before.
  const cast = unguarded.filter(l => /portrait\('(lupe|ellie)'/.test(l));
  assert.equal(cast.length, 2);
  const castLine = lines.findIndex(l => l.includes("portrait('lupe', 'Doña Lupe Navarro"));
  assert.match(lines[castLine - 1], /GARDEN \? null :/);
  // predictionLine() itself returns null in the garden edition (checked in the test above), so its caller needs no guard.
  // The title paragraph's full-edition sentence is the second half of a GARDEN ? ... : ... on the line before.
  const rest = unguarded.filter(l => !cast.includes(l) && !/= fb && r\.prediction \? predictionLine\(/.test(l));
  for (const l of rest) assert.match(lines[Number(l.split(':')[0]) - 2], /GARDEN/, `unguarded: ${l}`);
});
