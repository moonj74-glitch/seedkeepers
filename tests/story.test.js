import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, scenesFor, replayableScenes, allScenes, predictionLine, NAMES, REQUEST_LINES, hintFor, MULCH_LINE } from '../site/js/ui/story.js';
import { MOODS, portrait } from '../site/js/ui/art.js';
import { Game } from './helpers.js';
import { playFullGame } from './bot.js';

test('every line has a known speaker, a drawn mood, and finished, concise text', () => {
  for (const sc of allScenes()) {
    for (const line of sc.lines) {
      assert.ok(NAMES[line.who], `speaker ${line.who}`);
      assert.ok(MOODS.includes(line.mood), `mood ${line.mood}`);
      assert.match(line.text, /[.!?"]$/, line.text);
      assert.ok(line.text.length <= 170, `too long: ${line.text}`);
      assert.ok(portrait(line.who, NAMES[line.who], line.mood).startsWith('<svg'));
    }
  }
});

test('characters stay on seeds, genetics and the garden: no cultural or ceremonial material', () => {
  const banned = /ceremon|sacred|ritual|blessing|prayer|tribe|tribal|reservation|navajo|diné|dine\b|native|spirit|ancestor|abuela|mija|chile|tortilla|tamale|hogan|frybread/i;
  for (const sc of allScenes()) for (const line of sc.lines) assert.doesNotMatch(line.text, banned, line.text);
});

test('scene order: discoveries first, request scenes next, finale last', () => {
  const events = [
    { type: 'all-requests-complete' }, { type: 'request-complete', request: 1 }, { type: 'discovery', crop: 1, kind: 'carrier' },
  ];
  const s = Game.skipped().s;
  const out = scenesFor(events, s);
  assert.equal(out[0].title, 'New Library page');
  assert.equal(out[1], SCENES.req1);
  assert.equal(out.at(-1), SCENES.finale);
});

test('the guide end replaces the duplicate first-wrinkled reaction', () => {
  const g = Game.tutorialDone();
  const ev = [{ type: 'discovery', crop: 1, kind: 'recessive' }, { type: 'tutorial', state: 'complete' }];
  const out = scenesFor(ev, g.s);
  assert.deepEqual(out.map(x => x.title), [SCENES.guideEnd.title]);
});

test('request 2 and 4 scenes follow the answer actually given', () => {
  let state = null;
  playFullGame(5, s => { if (!state && s.requests[1].status === 'complete' && s.requests[3].status === 'complete') state = structuredClone(s); });
  for (const n of [2, 4]) {
    const [sc] = scenesFor([{ type: 'request-complete', request: n }], state);
    assert.match(sc.title, /^Request finished/);
    const answer = state.requests[n - 1].attempt.answer;
    const key = { carrier: /carr/i, strong: /strong/i, inconclusive: /not (enough|yet)|don't know/i }[answer];
    assert.match(sc.lines.map(l => l.text).join(' '), key, `${n}: ${answer}`);
  }
});

test('replayable conversations follow saved progress only', () => {
  const fresh = Game.fresh().s;
  assert.deepEqual(replayableScenes(fresh).map(s => s.title), [SCENES.intro.title]);
  let end = null;
  playFullGame(5, s => { end = s; });
  const titles = replayableScenes(end).map(s => s.title);
  for (const t of [SCENES.guideEnd.title, SCENES.beans.title, SCENES.squash.title, SCENES.req1.title, SCENES.finale.title]) assert.ok(titles.includes(t), t);
  assert.equal(titles.filter(t => t.startsWith('Request finished')).length, 5);
});

test('prediction lines are deterministic per harvest', () => {
  assert.equal(predictionLine('match', 7), predictionLine('match', 7));
  assert.ok(predictionLine('miss', 3).text.length > 0);
});

test('request quotes and hints follow the same rules as scenes', () => {
  const banned = /ceremon|sacred|ritual|blessing|prayer|tribe|tribal|reservation|navajo|diné|dine\b|native|spirit|ancestor/i;
  const lines = [...REQUEST_LINES];
  playFullGame(3, s => { const h = hintFor(s); if (h) lines.push(h); });
  assert.ok(lines.length > 100);
  const kinds = new Set();
  for (const line of lines) {
    assert.ok(NAMES[line.who] && MOODS.includes(line.mood), JSON.stringify(line));
    assert.doesNotMatch(line.text, banned, line.text);
    assert.match(line.text, /[.!?)]$/, line.text);
    kinds.add(line.text.replace(/\d+/g, '#'));
  }
  assert.ok(kinds.size >= 6, `hint variety ${kinds.size}`);
  assert.equal(hintFor(Game.fresh().s, { tutorialOn: true }), null);
});

test('with nothing urgent, Ellie suggests an open question about a plant whose hidden copy is unknown', () => {
  const seen = new Set();
  playFullGame(3, s => {
    const h = hintFor(s);
    if (!h || !h.text.startsWith("Here's an open question")) return;
    const k = Number(h.text.match(/plot (\d+)'s/)[1]) - 1;
    const p = s.plants.find(x => x.id === s.plots[k].plantId);
    assert.ok(p.observed && p.possibilities === 3 && !s.plots[k].pollination, h.text);
    seen.add(p.crop);
  });
  // Beans and squash show their look only after they are crossed or flowering, where the bud and flower
  // hints already speak; in practice the open question is about corn grown from smooth kernels.
  assert.ok(seen.has(1), `open questions offered for crops ${[...seen]}`);
});

test('bean habit is never described as climbing or running (SKv40)', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const dir = new URL('../site/js/ui/', import.meta.url);
  for (const f of await readdir(dir)) {
    const text = await readFile(new URL(f, dir), 'utf8');
    assert.doesNotMatch(text, /\b(climb\w*|runner|pole bean|twin(e|ing))\b/i, f);
  }
});

test('both ways out of the guide teach the free mulch that unlocks with them (SKv40 "when taught")', () => {
  for (const sc of [SCENES.guideEnd, SCENES.guideSkipped]) assert.ok(sc.lines.some(l => l.text === MULCH_LINE), sc.title);
  for (const route of ['tutorialDone', 'skipped']) assert.equal(Game[route]().s.mulchAvailable, true, route);
});
