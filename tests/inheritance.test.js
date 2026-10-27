import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants } from './helpers.js';
import { applyAction } from '../site/js/core/engine.js';

// Large-sample checks of the engine's inheritance using ordinary RNG. Bounds are ~5 sigma.

function cornSelfRatio(seed, ears) {
  const g = Game.skipped(seed);
  // Make a carrier: Sweet x Field by hand
  const sweetB = g.starter(1, 'recessive'), fieldB = g.starter(1, 'dominant');
  g.act('plant', { plot: 0, batchId: sweetB, look: 'wrinkled' });
  const field = g.act('plant', { plot: 1, batchId: fieldB, look: 'smooth' }).plantId;
  g.days(2);
  g.act('bagEar', { plot: 0 }); g.act('bagTassel', { plot: 1 }); g.act('bagEar', { plot: 1 });
  g.day();
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: field });
  g.days(2);
  const f1Batch = g.act('harvest', { plot: 0 }).batchId;
  g.act('compostPlant', { plot: 1 });
  let smooth = 0, wrinkled = 0, done = 0;
  while (done < ears) {
    const lot = g.lot(f1Batch, 'smooth') || null;
    if (!lot) break;
    const n = Math.min(ears - done, 6);
    for (let i = 0; i < n; i++) g.act('plant', { plot: i, batchId: f1Batch, look: 'smooth' });
    g.days(2);
    for (let i = 0; i < n; i++) { g.act('bagEar', { plot: i }); g.act('bagTassel', { plot: i }); }
    g.day();
    for (let i = 0; i < n; i++) { g.act('collectPollen', { plot: i }); g.act('handPollinate', { plot: i, donorId: g.plantAt(i).id }); }
    g.days(2);
    for (let i = 0; i < n; i++) {
      const h = g.act('harvest', { plot: i });
      smooth += h.smooth; wrinkled += h.wrinkled;
      // free shelf space
      for (const look of ['smooth', 'wrinkled']) if (g.lot(h.batchId, look)) g.act('compostLot', { batchId: h.batchId, look });
    }
    done += n;
  }
  return { smooth, wrinkled, g };
}

test('corn carrier selfed: wrinkled fraction near 1/4', () => {
  const { smooth, wrinkled, g } = cornSelfRatio(2024, 24);
  const n = smooth + wrinkled;
  assert.equal(n, 24 * 48);
  const p = wrinkled / n, sd = Math.sqrt(0.25 * 0.75 / n);
  assert.ok(Math.abs(p - 0.25) < 5 * sd, `wrinkled fraction ${p}`);
  checkInvariants(g.s);
});

test('offspring genotypes come from one allele of each parent and are sorted', () => {
  const g = Game.skipped(9);
  const b1 = g.starter(1, 'recessive'), b2 = g.starter(1, 'dominant');
  g.act('plant', { plot: 0, batchId: b1, look: 'wrinkled' });
  const d = g.act('plant', { plot: 1, batchId: b2, look: 'smooth' }).plantId;
  g.days(2); g.act('bagEar', { plot: 0 }); g.day();
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: d });
  const groups = g.plot(0).pollination.groups;
  assert.deepEqual(groups.map(x => [x.alleleA, x.alleleB]), [[1, 2]], 'aa x AA gives only Aa');
  assert.deepEqual(groups[0].ordinals, Array.from({ length: 48 }, (_, i) => i));
});

test('open-pollinated fathers are sampled uniformly from the donor pool', () => {
  // Three flowering corn plants with unbagged tassels; count actual fathers across ears.
  const counts = new Map();
  let total = 0;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const g = Game.skipped(seed);
    const b = g.starter(1, 'dominant');
    const b2 = g.starter(1, 'dominant');
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push(g.act('plant', { plot: i, batchId: i < 2 ? b : b2, look: 'smooth' }).plantId);
    g.days(3);
    for (let i = 0; i < 3; i++) {
      const pol = g.plot(i).pollination;
      assert.deepEqual(pol.donors, ids);
      for (const gr of pol.groups) {
        const k = ids.indexOf(gr.actualFatherId);
        counts.set(k, (counts.get(k) || 0) + gr.count);
        total += gr.count;
      }
    }
  }
  assert.equal(total, 6 * 3 * 48);
  for (let k = 0; k < 3; k++) {
    const p = counts.get(k) / total, sd = Math.sqrt((1 / 3) * (2 / 3) / total);
    assert.ok(Math.abs(p - 1 / 3) < 5 * sd, `father share ${k}: ${p}`);
  }
});

test('mystery jars: carrier fraction near 2/3 and contents hidden from knowledge', () => {
  const g = Game.skipped(5150);
  g.s.unlocked = [true, true, true];
  let carriers = 0, n = 0;
  for (let j = 0; j < 100; j++) {
    const crop = 1 + (j % 3);
    const { batchId, look } = g.act('takeJar', { crop });
    const lot = g.lot(batchId, look);
    assert.equal(lot.knowledge.odds, null, 'prior odds never disclosed');
    assert.equal(lot.knowledge.possibilities, crop === 1 ? 3 : 7);
    assert.equal(lot.look, crop === 1 ? 'smooth' : 'uninformative');
    for (const gr of lot.groups) { n += gr.count; if (gr.alleleB === 2) carriers += gr.count; assert.equal(gr.alleleA, 1); }
    g.act('compostLot', { batchId, look });
  }
  assert.equal(n, 600);
  const p = carriers / n, sd = Math.sqrt((2 / 3) * (1 / 3) / n);
  assert.ok(Math.abs(p - 2 / 3) < 5 * sd, `carrier fraction ${p}`);
});

test('beans Aa selfed: determinate near 1/4; squash Aa x Aa likewise', () => {
  for (const crop of [2, 3]) {
    let rec = 0, n = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = Game.skipped(seed * 97 + crop);
      g.s.unlocked = [true, true, true];
      // Build an Aa mother through a controlled cross: recessive mother x dominant donor
      const r = g.starter(crop, 'recessive'), d = g.starter(crop, 'dominant');
      const look = 'uninformative';
      g.act('plant', { plot: 0, batchId: r, look });
      const donor = g.act('plant', { plot: 1, batchId: d, look }).plantId;
      if (crop === 2) {
        g.days(2);
        g.act('handPollinate', { plot: 0, donorId: donor });
      } else {
        g.days(2); g.act('tapeBud', { plot: 0 }); g.day();
        g.act('handPollinate', { plot: 0, donorId: donor });
      }
      const groups = g.plot(0).pollination.groups;
      assert.ok(groups.every(x => x.alleleA === 1 && x.alleleB === 2));
      // Self an F1: beans self automatically; squash: tape + hand-self
      g.days(3);
      if (!g.ripe(0)) g.days(1);
      const batch = g.act('harvest', { plot: 0 }).batchId;
      g.act('compostPlant', { plot: 1 });
      g.act('plant', { plot: 0, batchId: batch, look });
      if (crop === 2) {
        g.days(3);
      } else {
        g.days(2); g.act('tapeBud', { plot: 0 }); g.day();
        g.act('handPollinate', { plot: 0, donorId: g.plantAt(0).id });
      }
      for (const gr of g.plot(0).pollination.groups) { n += gr.count; if (gr.alleleA === 2) rec += gr.count; }
      const r2 = applyAction(g.s, { type: 'nextMorning' });
      assert.ok(r2.ok);
    }
    const p = rec / n, sd = Math.sqrt(0.25 * 0.75 / n);
    assert.ok(Math.abs(p - 0.25) < 5 * sd, `crop ${crop} recessive fraction ${p}`);
  }
});
