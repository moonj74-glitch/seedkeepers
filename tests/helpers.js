import assert from 'node:assert/strict';
import { newState } from '../site/js/core/state.js';
import { applyAction, getPlant, isRipe, findLot, lotOrdinals, needsWater } from '../site/js/core/engine.js';
import { pairBit, oddsBits, LOT_CAP, PLANT_CAP } from '../site/js/core/model.js';

export const SIM = 'abcdef0123456789abcdef0123456789';

export class Game {
  constructor(state) { this.s = state; this.log = []; }
  static fresh(seed = 12345) { return new Game(newState({ seed, simulationId: SIM })); }
  static skipped(seed = 12345) { const g = Game.fresh(seed); g.act('skipTutorial'); return g; }
  static tutorialDone(seed = 12345) {
    const g = Game.fresh(seed);
    g.act('startTutorial');
    g.act('collectPollen', { plot: 1 });
    g.act('handPollinate', { plot: 0, donorId: g.s.plots[1].plantId });
    g.act('nextMorning'); g.act('nextMorning');
    g.act('harvest', { plot: 0 });
    g.act('tutorialPlantF1');
    for (let i = 0; i < 5; i++) g.act('nextMorning');
    g.act('harvestAll');
    return g;
  }
  try(type, args = {}) {
    const r = applyAction(this.s, { type, ...args });
    if (r.ok) { this.s = r.state; this.log.push(r.result); }
    return r;
  }
  act(type, args = {}) {
    const r = this.try(type, args);
    if (!r.ok) throw new Error(`${type} ${JSON.stringify(args)} failed: ${r.code} ${r.error}`);
    return r.result;
  }
  plot(i) { return this.s.plots[i]; }
  plantAt(i) { return this.s.plots[i] ? getPlant(this.s, this.s.plots[i].plantId) : null; }
  plant(id) { return getPlant(this.s, id); }
  lot(batchId, look) { return findLot(this.s, batchId, look); }
  ripe(i) { const p = this.plot(i); return !!p && isRipe(p, this.plantAt(i)); }
  // Water every plant that needs it (ignoring the daily limit failing) and advance one morning.
  day() {
    for (let i = 0; i < 9; i++) {
      const p = this.plot(i);
      if (p && needsWater(this.s, p, this.plantAt(i)) && this.s.waterUsed < 6) this.act('water', { plot: i });
    }
    return this.act('nextMorning');
  }
  days(n) { for (let i = 0; i < n; i++) this.day(); }
  starter(crop, line) { return this.act('takeStarter', { crop, line }).batchId; }
}

export function eventsOf(g, type) {
  return g.log.flatMap(r => (r && r.events) || []).filter(e => e.type === type);
}

// Structural/semantic invariants that must hold after every successful action.
export function checkInvariants(s) {
  assert.equal(s.plots.length, 9);
  const ids = new Set();
  for (const p of s.plants) {
    assert.ok(!ids.has(p.id), `duplicate plant ${p.id}`);
    ids.add(p.id);
    assert.ok(p.id >= 1 && p.id < s.nextPlantId, 'plant id below counter');
    assert.ok(p.batchId >= 1 && p.batchId < s.nextBatchId, 'batch id below counter');
    assert.ok(p.genotype[0] <= p.genotype[1], 'sorted genotype');
    assert.ok(p.possibilities & pairBit(p.genotype), `plant ${p.id} knowledge excludes the truth`);
    if (p.odds) {
      assert.equal(oddsBits(p.odds), p.possibilities, `plant ${p.id} odds support`);
      assert.equal(p.odds[0] + p.odds[1] + p.odds[2], p.odds[3]);
    }
    if (p.observed) assert.notEqual(p.look, 'unobserved'); else assert.equal(p.look, 'unobserved');
    if (p.fatherId != null && p.mode !== 'starter') assert.ok(p.possibleFathers.includes(p.fatherId), 'actual father in declared parentage');
  }
  const living = new Set();
  for (const plot of s.plots) {
    if (!plot) continue;
    const p = s.plants.find(x => x.id === plot.plantId);
    assert.ok(p, 'plot plant exists');
    assert.ok(!p.retired, 'living plant not retired');
    assert.ok(!living.has(p.id), 'plant in one plot');
    living.add(p.id);
    if (plot.pollination) {
      const pol = plot.pollination;
      assert.ok(pol.donors.every((d, i, a) => i === 0 || a[i - 1] < d), 'donors sorted unique');
      for (const g of pol.groups) assert.equal(g.count, g.ordinals.length);
    }
  }
  for (const p of s.plants) if (!living.has(p.id)) assert.ok(p.retired, `plant ${p.id} out of plots must be retired`);
  assert.ok(s.lots.length <= LOT_CAP);
  assert.ok(s.plants.length <= PLANT_CAP);
  const lotKeys = new Set();
  for (const lot of s.lots) {
    const k = `${lot.batchId}:${lot.look}`;
    assert.ok(!lotKeys.has(k), `duplicate lot ${k}`);
    lotKeys.add(k);
    assert.ok(lot.groups.length > 0, 'nonempty lot');
    const ords = lotOrdinals(lot);
    assert.equal(new Set(ords).size, ords.length, 'unique ordinals');
    for (const g of lot.groups) {
      assert.equal(g.count, g.ordinals.length);
      assert.ok(g.count >= 1);
      assert.ok(lot.knowledge.possibilities & pairBit([g.alleleA, g.alleleB]), `lot ${k} knowledge excludes truth`);
      if (g.actualFatherId != null) assert.ok(lot.donors.includes(g.actualFatherId));
    }
    if (lot.knowledge.odds) assert.equal(oddsBits(lot.knowledge.odds), lot.knowledge.possibilities, `lot ${k} odds support`);
    for (const p of s.plants) {
      if (p.batchId === lot.batchId) assert.ok(!ords.includes(p.ordinal), 'planted seed removed from inventory');
    }
  }
  // A harvested batch and its unharvested pollination cannot coexist.
  for (const plot of s.plots) {
    if (plot && plot.pollination) assert.ok(!s.lots.some(l => l.batchId === plot.pollination.batchId), 'harvested and unharvested outputs coexist');
  }
  assert.ok(s.waterUsed >= 0 && s.waterUsed <= 6);
  assert.ok(s.pollen.length <= 9);
  s.requests.forEach((r, i) => {
    if (i === 0) assert.ok(r.donated <= 12); else if (i === 2) assert.ok(r.donated <= 10); else assert.equal(r.donated, 0);
    if (r.attempt) { assert.ok(i === 1 || i === 3); assert.ok(r.attempt.recessives <= r.attempt.observed); }
    if (r.proof) assert.equal(i, 4);
  });
  s.library.forEach((d, i) => { if (d) { assert.equal(d.kind, ['recessive', 'carrier', 'strong'][i % 3]); assert.equal(d.ownEvidence, true); } });
  for (const [b, look] of s.favorites) assert.ok(findLot(s, b, look), 'favorite references a lot');
}
