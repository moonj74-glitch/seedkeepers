import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants, eventsOf } from './helpers.js';
import { lotSize } from '../site/js/core/engine.js';

test('guided tutorial reproduces the specified draws through the engine', () => {
  const g = Game.fresh(98765);
  const mainBefore = g.s.rng.main;
  g.act('startTutorial');
  assert.equal(g.s.tutorial, 'first-cross');
  const sweet = g.plantAt(0), field = g.plantAt(1);
  assert.deepEqual(sweet.genotype, [2, 2]);
  assert.deepEqual(field.genotype, [1, 1]);
  assert.equal(g.plot(0).age, 3, 'Sweet starts intact and flowering');
  assert.equal(g.plot(0).earBagged, true, "Sweet's ear protected");
  assert.equal(g.plot(1).tasselBagged, true, "Field's tassel protected");

  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: field.id });
  assert.equal(g.s.rng.tutorial, 1520215406, 'tutorial RNG after 48 F1 offspring');
  assert.equal(g.plot(1), null, 'Field removed by the script');
  assert.equal(g.plant(field.id).retired, true);
  assert.equal(g.s.tutorial, 'f1');

  g.act('nextMorning'); g.act('nextMorning');
  const f1 = g.act('harvest', { plot: 0 });
  assert.equal(f1.smooth, 48);
  assert.equal(g.s.tutorial, 'plant-f1');

  const rngBeforePlanting = g.s.rng.tutorial;
  const planted = g.act('tutorialPlantF1');
  assert.equal(g.s.rng.tutorial, rngBeforePlanting, 'guided planting consumes no RNG');
  for (const id of planted.plantIds) assert.deepEqual(g.plant(id).genotype, [1, 2], 'F1 plants are carriers');
  assert.deepEqual(planted.plantIds.map(id => g.plant(id).ordinal), [0, 1, 2]);
  assert.match(planted.message, /selected draw/);

  for (let i = 0; i < 5; i++) g.act('nextMorning');
  const r = g.act('harvestAll');
  assert.deepEqual(r.results.map(x => x.wrinkled), [11, 13, 9]);
  const total = r.results.reduce((n, x) => n + x.wrinkled, 0);
  assert.equal(total, 33);
  assert.equal((total / 144 * 100).toFixed(2), '22.92');
  assert.equal(g.s.rng.tutorial, 2552570170);
  assert.equal(g.s.morning, 7, 'seven Next mornings in total');
  assert.equal(g.s.tutorial, 'complete');
  assert.equal(g.s.rng.main, mainBefore, 'ordinary RNG untouched by the tutorial');
  assert.equal(g.s.stories[0], true, 'teosinte card opens at the reveal');
  assert.equal(g.s.mulchAvailable, true);
  assert.equal(g.s.requests[1].status, 'available');
  assert.equal(g.s.requests[2].status, 'available');
  checkInvariants(g.s);
});

test('guided results never count toward strong evidence or carrier pages', () => {
  const g = Game.tutorialDone();
  for (const p of g.s.plants) assert.deepEqual(p.evidence, { n: 0, m: 0, recessiveSeen: false });
  assert.equal(g.s.library[1], null, 'no corn carrier page from the guide');
  assert.equal(g.s.library[2], null, 'no corn strong page from the guide');
  assert.ok(g.s.lots.every(l => l.tutorial), 'every guided lot is labeled');
});

test('ordinary actions are blocked during guided steps', () => {
  const g = Game.fresh();
  g.act('startTutorial');
  assert.equal(g.try('takeStarter', { crop: 1, line: 'dominant' }).code, 'tutorial');
  assert.equal(g.try('nextMorning').code, 'tutorial');
  assert.equal(g.try('collectPollen', { plot: 0 }).code, 'tutorial');
  assert.equal(g.try('tutorialPlantF1').code, 'bad-step');
});

test('skipping before starting grants nothing and opens the ordinary game', () => {
  const g = Game.fresh();
  g.act('skipTutorial');
  assert.equal(g.s.tutorial, 'skipped');
  assert.deepEqual(g.s.plots, Array(9).fill(null));
  assert.equal(g.s.lots.length, 0);
  assert.deepEqual(g.s.harvests, [0, 0, 0]);
  assert.equal(g.s.library.filter(Boolean).length, 0);
  assert.equal(g.s.stories[0], true, 'teosinte card is accessible after skip');
  assert.deepEqual(g.s.requests.map(r => r.status), ['available', 'available', 'available', 'locked', 'locked']);
  assert.equal(g.s.unlocked[1], false, 'no invented harvests unlock beans');
  assert.equal(g.try('skipTutorial').code, 'bad-step');
  checkInvariants(g.s);
});

test('skipping mid-guide preserves actual earned state', () => {
  // during first-cross: plants stay as they are, unpollinated
  let g = Game.fresh();
  g.act('startTutorial');
  g.act('skipTutorial');
  assert.equal(g.plot(0).earBagged, true);
  assert.equal(g.plot(0).pollination, null);
  assert.ok(g.plot(1));
  const mainBefore = g.s.rng.main;
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: g.plantAt(1).id });
  assert.notEqual(g.s.rng.main, mainBefore, 'after skipping, crosses use ordinary RNG');
  assert.equal(g.plot(0).pollination.tutorial, false);
  assert.ok(g.plot(1), 'Field is not removed once the guide is skipped');
  checkInvariants(g.s);

  // during plant-f1: the F1 lot stays on the shelf untouched
  g = Game.fresh();
  g.act('startTutorial');
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: g.plantAt(1).id });
  g.act('nextMorning'); g.act('nextMorning');
  g.act('harvest', { plot: 0 });
  g.act('skipTutorial');
  assert.equal(g.s.lots.length, 1);
  assert.equal(lotSize(g.s.lots[0]), 48);
  assert.deepEqual(g.s.harvests, [1, 0, 0]);
  assert.equal(g.s.unlocked[1], false);
  checkInvariants(g.s);

  // during f2 before flowering: later pollination is ordinary and unlabeled
  g = Game.fresh();
  g.act('startTutorial');
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: g.plantAt(1).id });
  g.act('nextMorning'); g.act('nextMorning');
  g.act('harvest', { plot: 0 });
  g.act('tutorialPlantF1');
  g.act('skipTutorial');
  g.days(3);
  for (let i = 0; i < 3; i++) assert.equal(g.plot(i).pollination.tutorial, false);
  assert.equal(eventsOf(g, 'tutorial').at(-1).state, 'skipped');
  checkInvariants(g.s);
});

test('the guide asks for a prediction before each guided harvest, checks it, then points to the next experiment', async () => {
  const { tutorialStep, guidePredictPlots, GUIDE, predictionLabel } = await import('../site/js/ui/text.js');
  const { encodeSave, decodeSave } = await import('../site/js/save/savecode.js');
  const g = Game.fresh(98765);
  g.act('startTutorial');
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: g.s.plots[1].plantId });
  // F1: Doña Lupe asks for a guess before the ear ripens; Ellie's line follows once it is made
  let step = tutorialStep(g.s);
  assert.deepEqual([step.who, step.target, step.text], ['lupe', 'predict', GUIDE.predictF1]);
  assert.deepEqual(guidePredictPlots(g.s), [0]);
  g.act('predict', { plot: 0, value: 'allDominant' });
  step = tutorialStep(g.s);
  assert.equal(step.who, 'ellie');
  assert.match(step.text, /^The Field plant was cleared away/);
  const back = decodeSave(encodeSave(g.s));                     // a guided guess is a valid save
  assert.equal(back.ok, true, back.error);
  g.act('nextMorning'); g.act('nextMorning');
  const f1 = g.act('harvest', { plot: 0 });
  assert.deepEqual([f1.prediction, f1.outcome], ['allDominant', 'allDominant']);
  assert.equal(predictionLabel(1, f1.outcome), 'all smooth');
  // F2: one guess for the three ears, asked once they are pollinated and before they ripen
  g.act('tutorialPlantF1');
  let asked = 0;
  for (let k = 0; k < 5; k++) {
    step = tutorialStep(g.s);
    if (step.target === 'predict') {
      asked++;
      assert.deepEqual([step.who, step.text], ['lupe', GUIDE.predictF2]);
      for (const i of guidePredictPlots(g.s)) g.act('predict', { plot: i, value: 'mixed' });
      assert.notEqual(tutorialStep(g.s).target, 'predict');
    }
    g.act('nextMorning');
  }
  assert.equal(asked, 1);
  assert.equal(tutorialStep(g.s).target, 'harvestAll');
  const f2 = g.act('harvestAll');
  for (const r of f2.results) assert.deepEqual([r.prediction, r.outcome], ['mixed', 'mixed']);
  assert.equal(g.s.tutorial, 'complete');
  assert.equal(guidePredictPlots(g.s).length, 0);
  // the next-experiment card points to request 2, which is open and accepts a smooth kernel from this harvest
  assert.equal(g.s.requests[1].status, 'available');
  assert.match(GUIDE.next.body, /Request 2, "Ellie's new bet"/);
  assert.equal(g.s.requests[0].status, 'available');               // "You can fill request 1 right away"
  assert.ok(g.s.lots.filter(l => l.look === 'smooth' && l.origin === 'bred').reduce((n, l) => n + lotSize(l), 0) >= 12);
  for (const r of f2.results) {
    const smooth = g.lot(r.batchId, 'smooth');
    assert.deepEqual(smooth.knowledge.odds, [1, 2, 0, 3]);       // "a 2 in 3 chance of hiding su1"
  }
});

test('the guide never asks for a prediction when the guide is skipped', async () => {
  const { tutorialStep, guidePredictPlots } = await import('../site/js/ui/text.js');
  const g = Game.skipped();
  assert.equal(guidePredictPlots(g.s).length, 0);
  assert.notEqual(tutorialStep(g.s).target, 'predict');
});

test('the next experiment the guide suggests works: a selfed smooth kernel from the guided harvest is tracked for request 2', () => {
  const g = Game.tutorialDone(98765);
  const batch = g.s.lots.filter(l => l.tutorial && l.look === 'smooth').at(-1).batchId;
  g.act('plant', { plot: 0, batchId: batch, look: 'smooth' });
  g.days(2);
  g.act('bagEar', { plot: 0 });                                 // "bag its ear before it flowers"
  while (g.plot(0).age < 3) g.day();
  g.act('collectPollen', { plot: 0 });                          // "put its own pollen on that ear"
  g.act('handPollinate', { plot: 0, donorId: g.plot(0).plantId });
  const a = g.s.requests[1].attempt;
  assert.ok(a && a.eligible && a.kind === 'self', JSON.stringify(a));
});
