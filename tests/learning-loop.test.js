// The first-cross learning loop: what the guide explains, the prediction it offers, the comparison
// afterwards, the hand-off to a second experiment, and that none of it changes the save format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants } from './helpers.js';
import { playFullGame } from './bot.js';
import { isStrongEvidence, OFFSPRING } from '../site/js/core/model.js';
import { lotOrdinals, accurateAnswer } from '../site/js/core/engine.js';
import {
  tutorialStep, predictionFeedback, predictionWords, firstCrossLesson, hiddenTraitText, nextExperiment,
  harvestLesson, answerHelp, plotStatus, REQUESTS, LIBRARY, LIBRARY_HINTS, CROP_INTRO, eventText,
} from '../site/js/ui/text.js';
import { FIELDS } from '../site/js/save/schema.js';
import { digestOf } from '../site/js/save/canonical.js';
import { encodeSave, decodeSave } from '../site/js/save/savecode.js';
import { validateState } from '../site/js/save/validate.js';

function toFirstCross(g) {
  g.act('startTutorial');
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: g.s.plots[1].plantId });
}

test('before the first cross the guide names the mother, the father and what each looks like', () => {
  const g = Game.fresh();
  g.act('startTutorial');
  const before = tutorialStep(g.s).text;
  for (const want of [/two different plants/, /Sweet corn with wrinkled kernels \(su\/su\)/, /mother/, /Field corn with smooth kernels \(Su\/Su\)/, /father/]) assert.match(before, want);
  g.act('collectPollen', { plot: 1 });
  const step = tutorialStep(g.s).text;
  assert.match(step, /Sweet is the mother/);
  assert.match(step, /Field, the father/);
});

test('the guide offers a prediction right after the first cross, and never requires one', () => {
  const g = Game.fresh();
  toFirstCross(g);
  let step = tutorialStep(g.s);
  assert.deepEqual(step.predict.plots, [0]);
  assert.equal(step.predict.value, null);
  assert.match(step.text, /Sweet mother \(su\/su\) × Field father \(Su\/Su\)/);
  assert.match(step.text, /one copy from each parent/);
  assert.match(step.text, /predict/);
  assert.match(step.text, /"Not sure" is fine/);
  assert.match(step.text, /\(2 more\)/);

  // Skipping the prediction never blocks progress.
  const skip = Game.fresh();
  toFirstCross(skip);
  skip.act('nextMorning'); skip.act('nextMorning');
  const r = skip.act('harvest', { plot: 0 });
  assert.equal(r.prediction, null);
  assert.equal(skip.s.tutorial, 'plant-f1');
  assert.equal(predictionFeedback(r, 'wrinkled'), null, 'no comparison without a prediction');

  // With a prediction, the guide says so and the plot shows it; it can be changed until harvest.
  g.act('predict', { plot: 0, value: 'allDominant' });
  step = tutorialStep(g.s);
  assert.match(step.text, /Your prediction: all smooth\. You can change it until harvest/);
  assert.ok(plotStatus(g.s, 0).lines.includes('Your prediction: all smooth.'));
  g.act('predict', { plot: 0, value: 'unsure' });
  assert.equal(tutorialStep(g.s).predict.value, 'unsure');
  g.act('nextMorning'); g.act('nextMorning');
  assert.match(tutorialStep(g.s).text, /compare the kernels with your prediction/);
  assert.equal(tutorialStep(g.s).predict, undefined, 'no prediction once the ear is dry');
  assert.equal(g.act('harvest', { plot: 0 }).prediction, 'unsure');
  checkInvariants(g.s);
});

test('the first-cross reveal explains choice, inheritance, dominance and what it says about the father', () => {
  const g = Game.fresh();
  toFirstCross(g);
  g.act('predict', { plot: 0, value: 'allRecessive' });
  g.act('nextMorning'); g.act('nextMorning');
  const r = g.act('harvest', { plot: 0 });
  const text = firstCrossLesson(r).map(([lead, body]) => `${lead}: ${body}`).join('\n');
  for (const want of [
    /crossed two different plants/, /Sweet corn \(wrinkled, su\/su\) was the mother/, /Field corn \(smooth, Su\/Su\) was the father/,
    /su1 from the Sweet mother and Su1 from the Field father/, /every kernel is Su\/su/, /smooth is dominant and wrinkled is recessive/,
    /still there, hidden/, /about half of these kernels to be wrinkled/, /All 48 smooth fits its Su\/Su label/,
  ]) assert.match(text, want);
  assert.equal(r.outcome, 'allDominant');
  const fb = predictionFeedback(r, 'wrinkled');
  assert.match(fb, /You predicted all wrinkled; the ear shows all smooth/);
  assert.match(fb, /don't simply copy their mother/);
  assert.match(fb, /one Su1 copy is enough/);
  assert.match(predictionFeedback({ ...r, prediction: 'allDominant' }, 'wrinkled'), /Your prediction matched\./);
  assert.match(predictionFeedback({ ...r, prediction: 'mixed' }, 'wrinkled'), /Every kernel got Su1 from the pollen/);
  assert.match(predictionFeedback({ ...r, prediction: 'unsure' }, 'wrinkled'), /honest answer\. The ear shows all smooth/);
});

test('the guide offers one prediction for the three F1 ears, and the comparison explains the comeback', () => {
  const g = Game.fresh();
  toFirstCross(g);
  g.act('nextMorning'); g.act('nextMorning');
  g.act('harvest', { plot: 0 });
  g.act('tutorialPlantF1');
  let step = tutorialStep(g.s);
  assert.deepEqual(step.predict.plots, [0, 1, 2]);
  assert.match(step.text, /each Su\/su/);
  assert.match(step.text, /\(5 more\)/);
  for (const plot of step.predict.plots) g.act('predict', { plot, value: 'allDominant' });
  step = tutorialStep(g.s);
  assert.match(step.text, /Your prediction for these ears: all smooth/);
  for (let k = 0; k < 4; k++) g.act('nextMorning');
  assert.match(tutorialStep(g.s).text, /\(1 more\)/);
  g.act('nextMorning');
  const all = g.act('harvestAll');
  assert.deepEqual(all.results.map(x => x.prediction), ['allDominant', 'allDominant', 'allDominant']);
  assert.ok(all.results.every(x => x.outcome === 'mixed'));
  const fb = predictionFeedback({ crop: 1, prediction: 'allDominant', outcome: 'mixed' }, 'smooth', 'the ears show');
  assert.match(fb, /You predicted all smooth; the ears show some of each/);
  assert.match(fb, /A smooth plant can carry a hidden su1/);
  assert.match(fb, /su1 from both its mother and its father is wrinkled/);
  const why = hiddenTraitText(33, 144).join(' ');
  assert.match(why, /33 of these 144 kernels are wrinkled \(22\.92%\)/);
  assert.match(why, /both its mother and its father pass on su1/);
  assert.match(why, /about half the time/);
  assert.match(why, /about 1 in 4 kernels \(1\/2 × 1\/2\) is expected/);
  assert.match(why, /each single ear can wander more/);
  assert.equal(g.s.tutorial, 'complete');
  checkInvariants(g.s);
});

test('guide predictions set before pollination keep the save format and round-trip through a Save Code', () => {
  // SKv40 field dictionary (unchanged since main e48f000); any save-field change would alter this digest.
  assert.equal(digestOf(FIELDS), 'bc5669b9461383d2f08c5740a3da1a4a1299ad92359879903aa5323fc8747087');
  const g = Game.fresh();
  toFirstCross(g);
  g.act('predict', { plot: 0, value: 'mixed' });
  g.act('nextMorning'); g.act('nextMorning');
  g.act('harvest', { plot: 0 });
  g.act('tutorialPlantF1');
  for (const plot of [0, 1, 2]) g.act('predict', { plot, value: 'unsure' });
  assert.ok(g.s.plots.slice(0, 3).every(p => p.pollination === null && p.prediction === 'unsure'));
  validateState(g.s);
  const back = decodeSave(encodeSave(g.s));
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.state, g.s);
});

// Plants one F2 smooth kernel of a chosen hidden genotype (test-only peek) and returns its plot.
function plantF2(g, plot, pair) {
  const lot = g.s.lots.find(l => l.tutorial && l.look === 'smooth' && l.knowledge.possibilities === 3 && l.groups.some(x => x.alleleA === pair[0] && x.alleleB === pair[1]));
  const group = lot.groups.find(x => x.alleleA === pair[0] && x.alleleB === pair[1]);
  g.act('plant', { plot, batchId: lot.batchId, look: 'smooth', ordinal: group.ordinals[0] });
  assert.ok(lotOrdinals(lot).length > 0);
  return plot;
}
function growToFlower(g, plots) {
  g.days(2);
  for (const i of plots) if (!g.plot(i).earBagged) g.act('bagEar', { plot: i });
  g.day();
}

test('after the guide, a next-experiment card invites Ellie\'s bet and tracks it to the answer', () => {
  const during = Game.fresh();
  toFirstCross(during);
  assert.equal(nextExperiment(during.s), null, 'not during the guide');

  const g = Game.tutorialDone();
  let next = nextExperiment(g.s);
  assert.ok(next);
  const text = next.lines.join(' ');
  for (const want of [/Su\/Su or Su\/su/, /Looking can't tell them apart, but its offspring can/, /guide's second harvest/, /1 in 3 Su\/Su, 2 in 3 Su\/su/,
    /bag the ear/, /self-pollination/, /test cross/, /Any wrinkled kernels mean the plant carries su1/, /strong evidence, not proof/, /Ellie's bet, request 2/]) assert.match(text, want);
  assert.equal(next.status, null);
  assert.equal(next.ready, false);

  // Self-pollinate a carrier F2 plant: wrinkled kernels appear.
  plantF2(g, 4, [1, 2]);
  growToFlower(g, [4]);
  g.act('collectPollen', { plot: 4 });
  g.act('handPollinate', { plot: 4, donorId: g.s.plots[4].plantId });
  next = nextExperiment(g.s);
  assert.match(next.status, /Tracking a self-cross of Corn \d+: 0 kernels observed/);
  g.days(2);
  const r = g.act('harvest', { plot: 4 });
  assert.ok(r.wrinkled > 0);
  next = nextExperiment(g.s);
  assert.equal(next.ready, true);
  const lesson = harvestLesson(g.s, r, r.events).join(' ');
  assert.match(lesson, /Each wrinkled kernel got one su1 from its mother and one from its father/);
  assert.match(lesson, /looks smooth, yet it passed on su1\. Known: Su\/su \(carrier\)/);
  assert.match(lesson, new RegExp(`about 1 in 4 kernels is expected to be wrinkled\\. This ear had ${r.wrinkled} of 48\\. Single ears vary\\.`));
  assert.match(answerHelp(g.s.requests[1].attempt), /must carry one/);
  g.act('answerRequest', { request: 1, answer: accurateAnswer(g.s.requests[1].attempt) });
  assert.equal(nextExperiment(g.s), null, 'gone once Ellie\'s bet is finished');
  checkInvariants(g.s);
});

test('a test cross with no wrinkled kernels is described as evidence, not proof', () => {
  const g = Game.tutorialDone();
  plantF2(g, 4, [1, 1]);
  const sweetLot = g.act('takeStarter', { crop: 1, line: 'recessive' }).batchId;
  g.act('plant', { plot: 5, batchId: sweetLot, look: 'wrinkled' });
  growToFlower(g, [4]);
  g.act('collectPollen', { plot: 5 });
  g.act('handPollinate', { plot: 4, donorId: g.s.plots[5].plantId });
  g.days(2);
  const r = g.act('harvest', { plot: 4 });
  assert.equal(r.wrinkled, 0);
  const lesson = harvestLesson(g.s, r, r.events).join(' ');
  assert.match(lesson, /No kernel got su1 from both of its parents/);
  assert.match(lesson, /If Corn \d+ carried a hidden su1, an ear with no wrinkled kernels among 48 would happen less than 1 time in a million\. Strong evidence, not proof\./);
  assert.match(answerHelp(g.s.requests[1].attempt), /less than 1 time in 2,000/);
  assert.equal(predictionFeedback({ ...r, prediction: 'mixed' }, 'smooth'), 'You predicted some of each; the ear shows all smooth. No kernel got su1 from both of its parents this time, so none is wrinkled. A surprise like this is useful: it tells you something about the parents.');
});

test('answer help follows the game\'s strong-evidence rule at its threshold', () => {
  assert.equal(answerHelp(null), null);
  assert.equal(answerHelp({ eligible: true, observed: 0, recessives: 0, kind: 'self' }), null);
  assert.match(answerHelp({ eligible: true, observed: 10, recessives: 0, kind: 'testcross' }), /about 1 time in 1,024/);
  assert.match(answerHelp({ eligible: true, observed: 11, recessives: 0, kind: 'testcross' }), /about 1 time in 2,048/);
  assert.match(answerHelp({ eligible: true, observed: 26, recessives: 0, kind: 'self' }), /about 1 time in 1,772/);
  assert.match(answerHelp({ eligible: true, observed: 27, recessives: 0, kind: 'self' }), /about 1 time in 2,362/);
  for (const [n, kind, strong] of [[10, 'testcross', false], [11, 'testcross', true], [26, 'self', false], [27, 'self', true]]) {
    assert.equal(accurateAnswer({ observed: n, recessives: 0, kind }), strong ? 'strong' : 'inconclusive');
  }
});

test('answer help says how many more clean offspring would make strong evidence, and when the batch is too small', () => {
  const a = (observed, kind) => ({ eligible: true, observed, recessives: 0, kind, batchId: 7 });
  const shelf = left => ({ lots: [{ batchId: 7, groups: [{ count: left, ordinals: [] }] }, { batchId: 8, groups: [{ count: 40, ordinals: [] }] }], plants: [{ batchId: 7, retired: false, observed: false }, { batchId: 7, retired: false, observed: true }] });
  assert.match(answerHelp(a(10, 'testcross')), / 1 more test-cross offspring with no recessive trait would make it strong evidence\.$/);
  assert.match(answerHelp(a(4, 'testcross'), shelf(7)), / 7 more test-cross offspring/, 'shelf 7 + 1 growing unobserved is enough');
  assert.match(answerHelp(a(4, 'testcross'), shelf(5)), /needs 7 more test-cross offspring .* only 6 seeds from this batch are left to grow, so this experiment can't get there\.$/);
  assert.match(answerHelp(a(10, 'self'), shelf(1)), /needs 17 more selfed offspring .* only 2 seeds .* Next time, a test cross gets there sooner: from a fresh start it needs 11 clean offspring, against 27 for a self-cross\.$/);
  assert.doesNotMatch(answerHelp(a(11, 'testcross'), shelf(0)), /more|can't get there/);
  assert.doesNotMatch(answerHelp(a(27, 'self'), shelf(0)), /more|can't get there/);
  // A played game (bot seed 6) reaches Lupe's label with 6 clean test-cross offspring and enough beans left.
  let seen = null;
  playFullGame(6, s => {
    const at = s.requests[3].attempt;
    if (!seen && at && at.eligible && at.observed === 6 && at.recessives === 0) seen = answerHelp(at, s);
  });
  assert.match(seen, /about 1 time in 64\. .* 5 more test-cross offspring with no recessive trait would make it strong evidence\.$/);
});

test('skipping the guide still gets a hand-off, pointing to a mystery jar', () => {
  const g = Game.skipped();
  const next = nextExperiment(g.s);
  assert.match(next.lines.join(' '), /corn mystery jar on the Seeds page/);
});

test('crop, request and Library texts explain the trait, the route and when it shows', () => {
  assert.equal(predictionWords(2, 'allRecessive'), 'all stop in flowers');
  assert.equal(predictionWords(3, 'mixed'), 'some of each');
  assert.match(CROP_INTRO[1], /Su1 is dominant/);
  assert.match(CROP_INTRO[2], /Fin is dominant.*\(Indeterminate\).*two fin copies.*\(Determinate\).*bud stage/is);
  assert.match(CROP_INTRO[3], /L-2 is dominant.*\(Dark\).*l-2 copies.*\(Light\).*own young fruit/is);
  assert.match(REQUESTS[1].ask, /test-cross it \(cross it with wrinkled su\/su corn\)/);
  assert.match(REQUESTS[3].ask, /Determinate \(stops-in-flowers\) starter/);
  assert.match(REQUESTS[4].ask, /until they make young fruit/);
  assert.match(LIBRARY.find(p => p.crop === 2 && p.kind === 'carrier').body, /hidden fin copy alongside its Fin copy/);
  assert.match(LIBRARY.find(p => p.crop === 3 && p.kind === 'recessive').body, /part of the plant that grows it/);
  assert.match(LIBRARY_HINTS.strong, /test cross or self-pollination/);
  // The hint's numbers follow the game's rule and the seed counts.
  assert.ok(isStrongEvidence(11, 0) && !isStrongEvidence(10, 0) && isStrongEvidence(0, 27) && !isStrongEvidence(0, 26));
  assert.ok(OFFSPRING[2] < 27 && OFFSPRING[3] < 27 && OFFSPRING[1] >= 27);
  assert.match(LIBRARY_HINTS.strong, /at least 11\. A self-pollination needs 27, more seeds than one bean pod or squash holds/);
  assert.equal(eventText({ type: 'unlock', crop: 2 }), 'Beans unlocked! The Seeds page has bean starter packets and explains what beans show.');
});

test('the plot hints at bagging a corn ear before it flowers, outside the guide only', () => {
  const g = Game.skipped();
  const lot = g.starter(1, 'dominant');
  g.act('plant', { plot: 0, batchId: lot, look: 'smooth' });
  g.days(2);
  assert.ok(plotStatus(g.s, 0).lines.some(l => /bag the ear now, before it flowers/.test(l)));
  g.act('bagEar', { plot: 0 });
  assert.ok(!plotStatus(g.s, 0).lines.some(l => /bag the ear now/.test(l)));
  const t = Game.fresh();
  toFirstCross(t);
  assert.ok(plotStatus(t.s, 0).lines.includes('The guide waters it for you.'));
});
