import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants } from './helpers.js';
import { applyAction, lotOrdinals } from '../site/js/core/engine.js';
import { newState } from '../site/js/core/state.js';
import { MAX_SAFE } from '../site/js/core/model.js';

function ripeCorn(g, plot) {
  const b = g.starter(1, 'dominant');
  g.act('plant', { plot, batchId: b, look: 'smooth' });
  g.act('compostLot', { batchId: b, look: 'smooth' });
}

function fillShelf(g, n) { while (g.s.lots.length < n) g.starter(1, 'recessive'); }

test('capacity refusal preserves the ripe plant, seeds, RNG, counters and progress', () => {
  const g = Game.skipped(55);
  ripeCorn(g, 0);
  g.days(5);
  assert.ok(g.ripe(0));
  fillShelf(g, 120);
  const before = structuredClone(g.s);
  const r = g.try('harvest', { plot: 0 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'capacity');
  assert.equal(r.error, "There isn't room for this whole harvest. Compost a lot, or leave it growing.");
  assert.deepEqual(g.s, before, 'nothing changed');
  assert.equal(g.try('harvestAll').code, 'capacity');
  assert.equal(g.try('takeJar', { crop: 1 }).code, 'capacity');
  assert.deepEqual(g.s, before, 'jar refusal consumed no RNG');
  // explicit compost makes room
  const need = 2; // an open-pollinated Field ear can yield only smooth here, but check generally
  for (let k = 0; k < need; k++) g.act('compostLot', { batchId: g.s.lots[0].batchId, look: g.s.lots[0].look });
  const h = g.act('harvest', { plot: 0 });
  assert.equal(h.smooth + h.wrinkled, 48);
  checkInvariants(g.s);
});

test('shelf warns at 110 lots', () => {
  const g = Game.skipped();
  fillShelf(g, 109);
  assert.equal(g.act('takeStarter', { crop: 1, line: 'dominant' }).warning, 'Your seed shelf holds 110 of 120 lots.');
});

test('Harvest all never partially consumes an individual harvest', () => {
  const g = Game.skipped(77);
  ripeCorn(g, 0);
  ripeCorn(g, 1);
  g.days(5);
  assert.ok(g.ripe(0) && g.ripe(1));
  fillShelf(g, 119);
  const r = g.act('harvestAll');
  assert.equal(r.results.length, 1);
  assert.deepEqual(r.skipped, [1]);
  assert.ok(g.ripe(1), 'the skipped harvest is still whole on the plant');
  assert.equal(g.plot(1).pollination.groups.reduce((n, x) => n + x.count, 0), 48);
  checkInvariants(g.s);
});

test('stable IDs: monotonic plant and batch IDs, planting consumes the chosen ordinal', () => {
  const g = Game.skipped();
  const b = g.starter(1, 'dominant');
  assert.equal(b, 1);
  const p1 = g.act('plant', { plot: 0, batchId: b, look: 'smooth', ordinal: 4 }).plantId;
  assert.equal(g.plant(p1).ordinal, 4);
  assert.deepEqual(lotOrdinals(g.lot(b, 'smooth')), [0, 1, 2, 3, 5]);
  assert.equal(g.try('plant', { plot: 1, batchId: b, look: 'smooth', ordinal: 4 }).code, 'no-seed');
  const p2 = g.act('plant', { plot: 1, batchId: b, look: 'smooth' }).plantId;
  assert.equal(g.plant(p2).ordinal, 0, 'default is the lowest remaining ordinal');
  assert.ok(p2 > p1);
  g.act('compostPlant', { plot: 1 });
  const p3 = g.act('plant', { plot: 1, batchId: b, look: 'smooth' }).plantId;
  assert.ok(p3 > p2, 'IDs are never reused');
  assert.equal(g.plant(p3).ordinal, 1);
  assert.equal(g.try('plant', { plot: 1, batchId: b, look: 'smooth' }).code, 'occupied');
  checkInvariants(g.s);
});

test('planting the last seed removes the lot and its favorite', () => {
  const g = Game.skipped();
  const b = g.starter(1, 'dominant');
  g.act('toggleFavorite', { batchId: b, look: 'smooth' });
  assert.deepEqual(g.s.favorites, [[b, 'smooth']]);
  for (let i = 0; i < 6; i++) g.act('plant', { plot: i, batchId: b, look: 'smooth' });
  assert.equal(g.lot(b, 'smooth'), null);
  assert.deepEqual(g.s.favorites, []);
});

test('replay safety: identical actions on identical state give identical results; outcomes cannot be rerolled', () => {
  const actions = [
    { type: 'skipTutorial' }, { type: 'takeJar', crop: 1 },
    { type: 'plant', plot: 0, batchId: 1, look: 'smooth' }, { type: 'plant', plot: 1, batchId: 1, look: 'smooth' },
    ...Array(5).fill(0).flatMap(() => [{ type: 'waterAll' }, { type: 'nextMorning' }]),
  ];
  const run = () => actions.reduce((s, a) => { const r = applyAction(s, a); assert.ok(r.ok, a.type); return r.state; }, newState({ seed: 4321, simulationId: 'f'.repeat(32) }));
  const a = run(), b = run();
  assert.deepEqual(a, b);
  // The pollination outcome is fixed in state: reloading (a structured copy) and harvesting yields the same lot.
  const reloaded = JSON.parse(JSON.stringify(a));
  const h1 = applyAction(a, { type: 'harvest', plot: 0 });
  const h2 = applyAction(reloaded, { type: 'harvest', plot: 0 });
  assert.deepEqual(h1.state, h2.state);
});

test('failed actions do not change state or consume randomness', () => {
  const g = Game.skipped();
  const before = structuredClone(g.s);
  const bad = [
    { type: 'plant', plot: 0, batchId: 99, look: 'smooth' }, { type: 'water', plot: 3 }, { type: 'harvest', plot: 2 },
    { type: 'takeJar', crop: 2 }, { type: 'takeStarter', crop: 1, line: 'purple' }, { type: 'nope' },
    { type: 'donate', request: 0, selections: [] }, { type: 'answerRequest', request: 1, answer: 'carrier' },
    { type: 'bagEar', plot: 9 }, { type: 'mulch', plot: -1 },
  ];
  for (const a of bad) {
    const r = applyAction(g.s, a);
    assert.equal(r.ok, false, a.type);
    assert.equal(r.state, g.s);
  }
  assert.deepEqual(g.s, before);
});

test('counter overflow rejects without mutation', () => {
  const g = Game.skipped();
  g.s.nextBatchId = MAX_SAFE;
  const before = structuredClone(g.s);
  assert.equal(g.try('takeStarter', { crop: 1, line: 'dominant' }).code, 'overflow');
  assert.deepEqual(g.s, before);
  g.s.nextBatchId = 2;
  g.starter(1, 'dominant');
  g.s.nextPlantId = MAX_SAFE;
  assert.equal(g.try('plant', { plot: 0, batchId: 2, look: 'smooth' }).code, 'overflow');
  g.s.activeMs = MAX_SAFE - 1;
  assert.equal(g.try('addActiveTime', { ms: 5 }).code, 'overflow');
});

test('history retention keeps living plants and two generations of required parents', () => {
  const g = Game.skipped(3030);
  // Start from an unresolved jar kernel that is truly AA, then self the line for six generations.
  let batch, ordinal;
  for (;;) {
    batch = g.act('takeJar', { crop: 1 }).batchId;
    const grp = g.lot(batch, 'smooth').groups.find(x => x.alleleB === 1);
    if (grp) { ordinal = grp.ordinals[0]; break; }
    g.act('compostLot', { batchId: batch, look: 'smooth' });
  }
  let look = 'smooth';
  const ids = [];
  for (let gen = 0; gen < 6; gen++) {
    const id = g.act('plant', { plot: 0, batchId: batch, look, ordinal: gen === 0 ? ordinal : undefined }).plantId;
    ids.push(id);
    for (const l of g.s.lots.slice()) g.act('compostLot', { batchId: l.batchId, look: l.look });
    g.days(2);
    g.act('bagEar', { plot: 0 }); g.act('bagTassel', { plot: 0 });
    g.day();
    g.act('collectPollen', { plot: 0 });
    g.act('handPollinate', { plot: 0, donorId: id });
    g.days(2);
    batch = g.act('harvest', { plot: 0 }).batchId;
    look = 'smooth';
  }
  // Remaining lot's mother is ids[5]; its parent ids[4] retained; ids[0..3] pruned.
  const kept = new Set(g.s.plants.map(p => p.id));
  assert.ok(kept.has(ids[5]) && kept.has(ids[4]));
  for (const id of ids.slice(0, 4)) assert.ok(!kept.has(id), `old ancestor ${id} pruned`);
  assert.equal(g.s.library[2].plantId, ids[0], 'strong-evidence page earned by the first generation');
  assert.ok(!kept.has(ids[0]));
  assert.deepEqual(g.s.library[2].evidence, { n: 0, m: 48, recessiveSeen: false }, 'discovery snapshot survives pruning');
  checkInvariants(g.s);
});
