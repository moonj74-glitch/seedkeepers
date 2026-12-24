// "Try another question": the optional post-request layer reads only player knowledge and adds no save fields.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playFullGame } from './bot.js';
import { DOM, Aa, AA } from '../site/js/core/model.js';
import { testOutcome, questionBoard, QUESTIONS } from '../site/js/ui/text.js';

const bean = (evidence, possibilities = DOM) => ({ id: 7, crop: 2, possibilities, odds: null, evidence: { n: 0, m: 0, recessiveSeen: false, ...evidence } });

test('test outcomes: carrier, strong evidence, still open, waiting', () => {
  assert.equal(testOutcome(bean({ recessiveSeen: true }, Aa)).kind, 'carrier');
  assert.match(testOutcome(bean({ recessiveSeen: true }, Aa)).text, /Fin\/fin \(carrier\)/);
  assert.equal(testOutcome(bean({ n: 11 })).kind, 'strong');
  const open = testOutcome(bean({ n: 3 }));
  assert.equal(open.kind, 'open');
  assert.match(open.text, /^3 offspring so far, none stops in flowers\. 8 more test-cross offspring/);
  assert.equal(testOutcome(bean({})).kind, 'waiting');
  assert.equal(testOutcome(bean({}, AA)).kind, 'known');
});

test('after all five requests every unlocked crop has a question, clues and a next suggestion', () => {
  let end;
  playFullGame(4, s => { end = s; });
  assert.ok(end.requests.every(r => r.status === 'complete'));
  const kinds = new Set();
  for (const c of [1, 2, 3]) {
    if (!end.unlocked[c - 1]) continue;
    const b = questionBoard(end, c);
    assert.equal(b.ask, QUESTIONS[c].ask);
    assert.match(b.next, /^Next (question|step): /);
    for (const t of b.tests) { kinds.add(t.kind); assert.ok(t.answer && t.text); }
    for (const cand of b.candidates) assert.ok(end.plots[cand.plot]);
  }
  // the bot's bean test crosses and corn self-crosses show up as answered questions
  assert.ok(kinds.has('carrier') || kinds.has('strong'), [...kinds].join());
});
