import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playFullGame } from './bot.js';
import { Game } from './helpers.js';
import { plotStatus, lotSummary, knowledgeText, tutorialStep, goalText, harvestSummary, evidenceText, attemptText, nextExperiment, answerHelp, cornNextStep, questionBoard, openPollinationLine } from '../site/js/ui/text.js';
import { DOM, Aa } from '../site/js/core/model.js';
import { hintFor } from '../site/js/ui/story.js';

// Displayed text must depend only on observable knowledge. Swap hidden truth and compare.
function hiddenSwap(s) {
  const t = structuredClone(s);
  for (const p of t.plants) {
    if (p.fatherId !== null) p.fatherId = -p.fatherId; // actual father is never shown
    if (!p.observed && p.crop !== 1) p.genotype = p.genotype[0] === 1 && p.genotype[1] === 1 ? [1, 2] : [1, 1];
  }
  for (const pl of t.plots) if (pl && pl.pollination) for (const g of pl.pollination.groups) g.actualFatherId = -1;
  for (const lot of t.lots) {
    if (lot.look !== 'uninformative') continue;
    for (const g of lot.groups) { g.alleleA = 1; g.alleleB = 1; g.actualFatherId = -1; }
  }
  return t;
}

function allText(s) {
  const out = [];
  for (let i = 0; i < 9; i++) out.push(JSON.stringify(plotStatus(s, i), (k, v) => (k === 'plant' ? undefined : v)));
  for (const lot of s.lots) out.push(JSON.stringify(lotSummary(s, lot)));
  for (const b of new Set(s.lots.map(l => l.batchId))) out.push(cornNextStep(s.lots.filter(l => l.batchId === b)));
  if (s.goal === 'tutorial') out.push(JSON.stringify(tutorialStep(s)));
  out.push(JSON.stringify(nextExperiment(s)), answerHelp(s.requests[1].attempt, s), answerHelp(s.requests[3].attempt, s));
  for (const c of [1, 2, 3]) if (s.unlocked[c - 1]) out.push(JSON.stringify(questionBoard(s, c)));
  out.push(goalText(s));
  out.push(attemptText(s, 1), attemptText(s, 3));
  const hint = hintFor(s);
  if (hint) out.push(hint.text);
  return out.join('\n');
}

test('interface text never depends on hidden genotypes or actual fathers', () => {
  let checked = 0, k = 0;
  playFullGame(4, s => {
    if (++k % 7 !== 0) return;
    assert.equal(allText(hiddenSwap(s)), allText(s));
    checked++;
  });
  assert.ok(checked > 50);
});

test('knowledge text: possibilities, exact odds and Known carriers', () => {
  assert.equal(knowledgeText(1, { possibilities: DOM, odds: null }), 'Could be Su/Su or Su/su');
  assert.equal(knowledgeText(1, { possibilities: DOM, odds: [1, 2, 0, 3] }), 'Odds: 1 in 3 Su/Su · 2 in 3 Su/su');
  assert.equal(knowledgeText(2, { possibilities: Aa, odds: null }), 'Known: Fin/fin (carrier)');
  assert.equal(knowledgeText(3, { possibilities: 7, odds: null }), 'Could be L-2/L-2 or L-2/l-2 or l-2/l-2');
});

test('guided labels, harvest summaries and evidence wording', () => {
  const g = Game.fresh();
  g.act('startTutorial');
  assert.match(tutorialStep(g.s).text, /collect pollen from the Field corn/);
  assert.equal(harvestSummary({ crop: 1, smooth: 37, wrinkled: 11 }), '48 kernels: 37 smooth ●, 11 wrinkled ✱.');
  assert.match(harvestSummary({ crop: 2 }), /12 seeds/);
  assert.equal(evidenceText({ evidence: { n: 0, m: 0, recessiveSeen: false } }), null);
  assert.match(evidenceText({ evidence: { n: 11, m: 0, recessiveSeen: false } }), /1 time in 2,048\. Strong evidence, not proof\./);
  assert.doesNotMatch(evidenceText({ evidence: { n: 10, m: 0, recessiveSeen: false } }), /Strong evidence/);
});

test('corn next step: a self-pollination test while smooth kernels might hide a copy, otherwise plant or cross', () => {
  const lot = (look, possibilities) => ({ crop: 1, look, knowledge: { possibilities, odds: null } });
  assert.match(cornNextStep([lot('smooth', DOM), lot('wrinkled', 4)]), /might be Su\/su.*self-pollinate it/);
  assert.match(cornNextStep([lot('smooth', Aa)]), /plant some of these kernels/);
  assert.match(cornNextStep([lot('wrinkled', 4)]), /plant some of these kernels/);
});

test('the wind pollinates corn and bees pollinate squash (v0.1.15)', () => {
  assert.equal(openPollinationLine(0, 1), 'Plot 1 was pollinated by the wind.');
  assert.equal(openPollinationLine(4, 3), 'Plot 5 was pollinated by bees.');
});
