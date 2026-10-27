import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants, eventsOf } from './helpers.js';
import { stageOf, lotSize } from '../site/js/core/engine.js';

const CORN = 1, BEANS = 2, SQUASH = 3;

function withCrops(seed = 777) {
  const g = Game.skipped(seed);
  g.s.unlocked = [true, true, true]; // test setup only: open all crops directly
  g.s.requests[3].status = 'available';
  g.s.requests[4].status = 'available';
  return g;
}

function plantStarter(g, plot, crop, line) {
  const b = g.starter(crop, line);
  const look = g.s.lots.find(l => l.batchId === b).look;
  return g.act('plant', { plot, batchId: b, look }).plantId;
}

test('corn: growth stages, self-donor open pollination, fresh and dry ear, 48 kernels', () => {
  const g = Game.skipped();
  const id = plantStarter(g, 0, CORN, 'dominant');
  const stages = [stageOf(g.plot(0), g.plantAt(0))];
  for (let i = 0; i < 5; i++) { g.day(); stages.push(stageOf(g.plot(0), g.plantAt(0))); }
  // age 0,1,2, then flowering + immediate open pollination by its own unbagged tassel
  assert.deepEqual(stages, ['seedling', 'growing', 'bag-stage', 'pollinated', 'fresh-ear', 'dry-ear']);
  assert.equal(g.plot(0).pollination.mode, 'open');
  assert.deepEqual(g.plot(0).pollination.donors, [id]);
  assert.equal(g.try('water', { plot: 0 }).code, 'ripe', 'ripe waiting plants need no water');
  const before = g.s.morning;
  g.act('nextMorning'); g.act('nextMorning');
  assert.ok(g.ripe(0), 'a ripe ear waits indefinitely without water');
  assert.equal(g.s.morning, before + 2);
  const h = g.act('harvest', { plot: 0 });
  assert.equal(h.smooth + h.wrinkled, 48);
  assert.equal(g.plot(0), null, 'dry harvest clears the plot');
  assert.equal(g.plant(id).retired, true);
  checkInvariants(g.s);
});

test('corn: picking a fresh ear ends the plant without seed', () => {
  const g = Game.skipped();
  plantStarter(g, 0, CORN, 'dominant');
  g.days(4);
  assert.equal(stageOf(g.plot(0), g.plantAt(0)), 'fresh-ear');
  const lots = g.s.lots.length;
  const r = g.act('pickFresh', { plot: 0 });
  assert.equal(r.food, 'fresh corn');
  assert.equal(g.plot(0), null);
  assert.equal(g.s.lots.length, lots);
  assert.deepEqual(g.s.harvests, [0, 0, 0]);
});

test('corn: a bagged ear waits indefinitely and accepts same-morning pollen only', () => {
  const g = Game.skipped();
  const a = plantStarter(g, 0, CORN, 'recessive');
  const b = plantStarter(g, 1, CORN, 'dominant');
  g.days(2);
  g.act('bagEar', { plot: 0 });
  g.act('bagTassel', { plot: 1 });
  g.act('bagEar', { plot: 1 });
  g.days(12);
  assert.equal(g.plot(0).pollination, null, 'bagged ear still waiting');
  assert.equal(g.plot(0).age, 3);
  g.act('collectPollen', { plot: 1 });
  g.act('nextMorning');
  assert.equal(g.try('handPollinate', { plot: 0, donorId: b }).code, 'no-pollen', 'pollen lasts only that morning');
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: b });
  const pol = g.plot(0).pollination;
  assert.equal(pol.mode, 'controlled');
  assert.deepEqual(pol.donors, [b]);
  assert.ok(pol.groups.every(gr => gr.actualFatherId === b && gr.alleleA === 1 && gr.alleleB === 2));
  assert.equal(pol.testKind, 'testcross', 'Known-recessive mother: structurally a test cross of the donor');
  assert.equal(pol.testParentId, b);
  assert.equal(g.plantAt(0).id, a);
  checkInvariants(g.s);
});

test('corn: bagged tassels give no wind pollen; flowering tassels stay donors after their own ear is pollinated', () => {
  const g = Game.skipped();
  const a = plantStarter(g, 0, CORN, 'dominant');
  g.days(2);
  g.act('bagTassel', { plot: 0 });
  g.day();
  assert.equal(g.plot(0).pollination, null, 'no donor means no fertilization');
  assert.ok(eventsOf(g, 'ear-waiting').length >= 1);
  const b = plantStarter(g, 1, CORN, 'recessive');
  g.days(3); // b flowers; its own unbagged tassel is the only donor; a's bagged tassel excluded
  assert.deepEqual(g.plot(1).pollination.donors, [b]);
  assert.deepEqual(g.plot(0).pollination.donors, [b], "a's waiting ear takes b's pollen once b flowers");
  const c = plantStarter(g, 2, CORN, 'recessive');
  g.days(3);
  // b's ear was pollinated two mornings ago but its tassel still sheds
  assert.ok(g.ripe(1), "b's ear is already dry");
  assert.deepEqual(g.plot(2).pollination.donors, [b, c]);
  assert.ok(!g.plot(2).pollination.donors.includes(a));
  checkInvariants(g.s);
});

test('water: six shared uses per morning, Water all follows plot order and skips watered plants', () => {
  const g = Game.skipped();
  for (let i = 0; i < 4; i++) g.starter(CORN, 'dominant');
  const lots = g.s.lots.slice();
  for (let i = 0; i < 8; i++) {
    const lot = lots[Math.floor(i / 2)];
    g.act('plant', { plot: i, batchId: lot.batchId, look: lot.look });
  }
  g.act('water', { plot: 3 });
  const r = g.act('waterAll');
  assert.deepEqual(r.watered, [0, 1, 2, 4, 5]);
  assert.deepEqual(r.waiting, [6, 7]);
  assert.match(r.message, /today's water used/);
  assert.equal(g.try('water', { plot: 6 }).error, "That's today's water used. Unwatered plants will wait.");
  assert.equal(g.try('waterAll').code, 'no-water');
  g.act('nextMorning');
  assert.equal(g.plot(6).age, 0, 'unwatered plants pause');
  assert.equal(g.plot(0).age, 1);
  assert.equal(g.s.waterUsed, 0);
});

test('mulch: watered the preceding morning still advances; otherwise growth pauses', () => {
  const g = Game.skipped();
  plantStarter(g, 0, CORN, 'dominant');
  g.act('mulch', { plot: 0 });
  assert.equal(g.try('mulch', { plot: 0 }).code, 'mulched');
  g.act('water', { plot: 0 });
  g.act('nextMorning');
  assert.equal(g.plot(0).age, 1);
  g.act('nextMorning');
  assert.equal(g.plot(0).age, 2, 'mulched and watered the preceding morning');
  g.act('nextMorning');
  assert.equal(g.plot(0).age, 2, 'two mornings without water pauses even with mulch');
});

test('mulch must be taught first', () => {
  const g = Game.fresh();
  g.act('startTutorial');
  assert.equal(g.s.mulchAvailable, false);
  g.act('skipTutorial');
  assert.equal(g.s.mulchAvailable, true);
});

test('beans: habit at buds, hand cross fixes offspring at age 2, self at age 3, green pick, 12 dry seeds', () => {
  const g = withCrops();
  plantStarter(g, 0, BEANS, 'dominant');
  const dad = plantStarter(g, 1, BEANS, 'recessive');
  const selfer = plantStarter(g, 2, BEANS, 'recessive');
  assert.equal(g.plantAt(0).observed, false, 'seed appearance reveals nothing');
  g.days(2);
  assert.equal(g.plantAt(0).look, 'indeterminate');
  assert.equal(g.plantAt(1).look, 'determinate');
  assert.equal(stageOf(g.plot(0), g.plantAt(0)), 'buds');
  g.act('handPollinate', { plot: 0, donorId: dad });
  const pol = g.plot(0).pollination;
  assert.equal(pol.mode, 'controlled');
  assert.ok(pol.groups.every(gr => gr.actualFatherId === dad), 'all twelve seeds follow the selected father');
  assert.equal(pol.groups.reduce((n, x) => n + x.count, 0), 12);
  assert.equal(g.try('handPollinate', { plot: 2, donorId: selfer }).code, 'bad-donor');
  g.day();
  assert.equal(g.plot(0).pollination.batchId, pol.batchId, 'no re-pollination at age 3');
  assert.equal(g.plot(2).pollination.mode, 'self', 'uncrossed beans self at age 3');
  assert.deepEqual(g.plot(2).pollination.donors, [selfer]);
  g.day();
  assert.equal(stageOf(g.plot(2), g.plantAt(2)), 'green-pods');
  assert.equal(g.act('pickFresh', { plot: 2 }).food, 'green beans');
  g.day();
  assert.ok(g.ripe(0));
  g.act('harvest', { plot: 0 });
  const lot = g.s.lots.find(l => l.batchId === pol.batchId);
  assert.equal(lot.look, 'uninformative', 'seed coats are maternal and uniform');
  assert.equal(lotSize(lot), 12);
  checkInvariants(g.s);
});

test('beans: no natural outcrossing between neighbors', () => {
  const g = withCrops(31);
  const a = plantStarter(g, 0, BEANS, 'dominant');
  const b = plantStarter(g, 1, BEANS, 'recessive');
  g.days(3);
  assert.ok(g.plot(0).pollination.groups.every(x => x.actualFatherId === a));
  assert.ok(g.plot(1).pollination.groups.every(x => x.actualFatherId === b));
});

test('squash: untaped flowers open-pollinate from open male flowers, including self', () => {
  const g = withCrops();
  const a = plantStarter(g, 0, SQUASH, 'dominant');
  g.days(2);
  assert.equal(g.plot(0).femalePhase, 'bud');
  g.day();
  const pol = g.plot(0).pollination;
  assert.equal(pol.mode, 'open');
  assert.deepEqual(pol.donors, [a]);
  assert.equal(g.plot(0).femalePhase, 'fruit');
  g.day();
  assert.equal(stageOf(g.plot(0), g.plantAt(0)), 'young-fruit');
  assert.equal(g.plantAt(0).look, 'dark');
  g.days(2);
  assert.ok(g.ripe(0));
  g.act('harvest', { plot: 0 });
  assert.equal(lotSize(g.s.lots.at(-1)), 24);
});

test('squash: taped flower withers, replacement bud starts untaped, tape expires with the old flower', () => {
  const g = withCrops();
  plantStarter(g, 0, SQUASH, 'dominant');
  g.days(2);
  g.act('tapeBud', { plot: 0 });
  assert.equal(g.plot(0).budSerial, 1);
  g.day();
  assert.equal(g.plot(0).femalePhase, 'open');
  assert.equal(g.plot(0).pollination, null, 'a protected flower waits for a named parent');
  g.day();
  assert.equal(g.plot(0).femalePhase, 'withered');
  assert.equal(g.plot(0).budTaped, false);
  g.day();
  assert.equal(g.plot(0).femalePhase, 'bud');
  assert.equal(g.plot(0).budSerial, 2);
  assert.equal(g.plot(0).budTaped, false, 'every replacement bud starts untaped');
  assert.ok(eventsOf(g, 'new-bud').some(e => e.message === 'A new bud needs new tape.'));
  g.day();
  assert.equal(g.plot(0).pollination.mode, 'open', 'untaped replacement opens and open-pollinates');
});

test('squash: fruit color belongs to the mother; offspring reveal theirs at their own young fruit', () => {
  const g = withCrops(4242);
  const light = plantStarter(g, 0, SQUASH, 'recessive');
  const dark = plantStarter(g, 1, SQUASH, 'dominant');
  g.days(2);
  g.act('tapeBud', { plot: 0 });
  g.day();
  g.act('handPollinate', { plot: 0, donorId: dark });
  g.day();
  assert.equal(g.plantAt(0).look, 'light', 'pollen does not recolor the current fruit');
  g.days(2);
  g.act('harvest', { plot: 0 });
  const lot = g.s.lots.find(l => l.motherId === light);
  assert.ok(lot.groups.every(x => x.alleleA === 1 && x.alleleB === 2));
  g.act('compostPlant', { plot: 1 });
  const kid = g.act('plant', { plot: 0, batchId: lot.batchId, look: 'uninformative' }).plantId;
  g.days(3);
  assert.equal(g.plant(kid).observed, false, 'not observed before its own fruit');
  g.day();
  assert.equal(g.plant(kid).look, 'dark');
  assert.equal(g.s.requests[4].status, 'complete', 'squash surprise');
  assert.deepEqual(g.s.requests[4].proof, { plantId: kid, motherId: light, childLook: 'dark', motherLook: 'light' });
  checkInvariants(g.s);
});

test('squash: young fruit picking ends the plant without viable seed', () => {
  const g = withCrops();
  plantStarter(g, 0, SQUASH, 'dominant');
  g.days(4);
  const lots = g.s.lots.length;
  assert.equal(g.act('pickFresh', { plot: 0 }).food, 'young squash');
  assert.equal(g.plot(0), null);
  assert.equal(g.s.lots.length, lots);
});

test('morning order: an unbagged ear that flowers is pollinated before manual actions', () => {
  const g = Game.skipped();
  plantStarter(g, 0, CORN, 'dominant');
  g.days(3);
  assert.ok(g.plot(0).pollination, 'open pollination resolved at the flowering morning');
  assert.equal(g.try('bagEar', { plot: 0 }).code, 'stage');
});
