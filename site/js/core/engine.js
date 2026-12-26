// Seedkeepers simulation engine (SKv40 sections 1-7).
// Every action runs on a deep copy; a failed action returns the original state untouched,
// so failures never consume randomness, IDs, seeds or progress.
import { draw } from './rng.js';
import {
  MAX_SAFE, CORN, BEANS, SQUASH, CROPS, OFFSPRING, AA, Aa, aa, DOM, ALL,
  LEARN_OBSERVATION, LEARN_LABEL, LEARN_PARENTS, LEARN_OFFSPRING, LEARN_CONTROLLED,
  WATER_PER_MORNING, LOT_CAP, LOT_WARN, PLANT_CAP,
  sortPair, pairBit, isSingle, childBits, enumerateOdds, reduceOdds, conditionOdds, oddsBits,
  constrainParent, isStrongEvidence, phenotypeBits, isRecessiveLook, dominantLook, recessiveLook, lookOfPair,
} from './model.js';
import { TUTORIAL_ACTIVE } from './state.js';

export const LINES = {
  unknownYet: "We don't know yet. Another cross can tell us more.",
  honest: "That's an honest result. Your experiment counts.",
  strong: 'Strong evidence, not proof.',
  capacity: "There isn't room for this whole harvest. Compost a lot, or leave it growing.",
  shelfFull: "There isn't room for another seed lot. Compost a lot first.",
  water: "That's today's water used. Unwatered plants will wait.",
  newBud: 'A new bud needs new tape.',
  guided: 'This guided example uses a selected draw. Your later harvests can differ.',
  allDone: 'All five requests are finished. Your garden is still yours to explore.',
};

export class GameError extends Error {
  constructor(code, message, data) { super(message); this.code = code; this.data = data; }
}
function fail(code, message, data) { throw new GameError(code, message, data); }

const LIBRARY_KIND = { recessive: 0, carrier: 1, strong: 2 };
const PREDICTIONS = ['allDominant', 'allRecessive', 'mixed', 'unsure'];

// ---------------------------------------------------------------- lookups

export function getPlant(s, id) {
  if (id == null) return null;
  return s.plants.find(p => p.id === id) || null;
}

export function plotOfPlant(s, id) {
  return s.plots.findIndex(pl => pl && pl.plantId === id);
}

function isLiving(s, id) { return plotOfPlant(s, id) >= 0; }

export function findLot(s, batchId, look) {
  return s.lots.find(l => l.batchId === batchId && l.look === look) || null;
}

export function lotSize(lot) { return lot.groups.reduce((n, g) => n + g.count, 0); }

export function lotOrdinals(lot) {
  return lot.groups.flatMap(g => g.ordinals).sort((a, b) => a - b);
}

export function tutorialActive(s) { return TUTORIAL_ACTIVE.includes(s.tutorial); }

function plotAt(s, i) {
  if (!Number.isInteger(i) || i < 0 || i > 8) fail('bad-plot', 'Choose one of the nine plots.');
  const plot = s.plots[i];
  return plot;
}

function plantedPlot(s, i) {
  const plot = plotAt(s, i);
  if (!plot) fail('empty-plot', 'That plot is empty.');
  return [plot, getPlant(s, plot.plantId)];
}

export function isRipe(plot, plant) {
  const pol = plot.pollination;
  if (plant.crop === CORN) return !!pol && pol.ticks === 2;
  if (plant.crop === BEANS) return plot.age === 5;
  return !!pol && pol.ticks === 3;
}

export function needsWater(s, plot, plant) {
  return !isRipe(plot, plant) && plot.wateredAt !== s.morning;
}

export function stageOf(plot, plant) {
  const pol = plot.pollination;
  if (plant.crop === CORN) {
    if (pol) return ['pollinated', 'fresh-ear', 'dry-ear'][pol.ticks];
    return ['seedling', 'growing', 'bag-stage', 'flowering'][plot.age];
  }
  if (plant.crop === BEANS) {
    return ['seedling', 'growing', 'buds', 'flowering', 'green-pods', 'dry-pods'][plot.age];
  }
  if (pol) return pol.ticks === 0 ? 'pollinated' : pol.ticks === 3 ? 'mature-fruit' : 'young-fruit';
  if (plot.age < 2) return ['seedling', 'growing'][plot.age];
  return { bud: 'bud', open: 'open', withered: 'withered' }[plot.femalePhase];
}

// ---------------------------------------------------------------- counters

function bump(n) {
  if (!Number.isSafeInteger(n) || n >= MAX_SAFE) fail('overflow', 'A counter would overflow; nothing was changed.');
  return n + 1;
}
function addSafe(a, b) {
  const r = a + b;
  if (!Number.isSafeInteger(r)) fail('overflow', 'A counter would overflow; nothing was changed.');
  return r;
}
function allocPlantId(s) { const id = s.nextPlantId; s.nextPlantId = bump(id); return id; }
function allocBatchId(s) { const id = s.nextBatchId; s.nextBatchId = bump(id); return id; }

// ---------------------------------------------------------------- inventory helpers

function newPlot(plantId) {
  return {
    plantId, age: 0, wateredAt: null, mulched: false, earBagged: false, tasselBagged: false,
    budSerial: 0, femalePhase: 'none', budTaped: false, pollination: null, prediction: null,
  };
}

function removeLot(s, lot) {
  s.lots = s.lots.filter(l => l !== lot);
  s.favorites = s.favorites.filter(([b, look]) => !(b === lot.batchId && look === lot.look));
}

function removeOrdinals(s, lot, ordinals) {
  const gone = new Set(ordinals);
  for (const g of lot.groups) {
    g.ordinals = g.ordinals.filter(o => !gone.has(o));
    g.count = g.ordinals.length;
  }
  lot.groups = lot.groups.filter(g => g.count > 0);
  if (lot.groups.length === 0) removeLot(s, lot);
}

function requireShelfRoom(s, count, message = LINES.shelfFull) {
  if (s.lots.length + count > LOT_CAP) fail('capacity', message, { lots: s.lots.length, needed: count });
}

function shelfWarning(s) {
  return s.lots.length >= LOT_WARN ? `Your seed shelf holds ${s.lots.length} of ${LOT_CAP} lots.` : null;
}

function retire(s, i) {
  const plot = s.plots[i];
  const plant = getPlant(s, plot.plantId);
  plant.retired = true;
  s.plots[i] = null;
  s.pollen = s.pollen.filter(p => p.plantId !== plant.id);
}

function makeGroups(entries) {
  // entries: [{pair, fatherId, ordinal}]
  const map = new Map();
  for (const e of entries) {
    const key = `${e.pair[0]},${e.pair[1]},${e.fatherId ?? 0}`;
    if (!map.has(key)) map.set(key, { alleleA: e.pair[0], alleleB: e.pair[1], actualFatherId: e.fatherId, count: 0, ordinals: [] });
    const g = map.get(key);
    g.ordinals.push(e.ordinal);
    g.count += 1;
  }
  const groups = [...map.values()];
  for (const g of groups) g.ordinals.sort((a, b) => a - b);
  groups.sort((x, y) => x.alleleA - y.alleleA || x.alleleB - y.alleleB || (x.actualFatherId ?? 0) - (y.actualFatherId ?? 0));
  return groups;
}

function plainLot(s, crop, look, origin, entries, knowledge) {
  return {
    batchId: allocBatchId(s), crop, look, origin, motherId: null, mode: origin, donors: [],
    groups: makeGroups(entries), testParentId: null, testKind: 'none', tutorial: false, revealed: true, knowledge,
  };
}

// ---------------------------------------------------------------- knowledge

function infoFromPlant(p) {
  return {
    origin: p.origin, crop: p.crop, motherId: p.motherId, mode: p.mode, possibleFathers: p.possibleFathers,
    testParentId: p.testParentId, testKind: p.testKind, tutorial: p.tutorial, batchId: p.batchId, subjectId: p.id,
  };
}

// Partner set for constraining the mother from offspring, using only justified (player-known) parentage.
function fatherSet(s, info) {
  if (info.mode === 'self') return 'self';
  if (info.possibleFathers.length === 1 && info.possibleFathers[0] === info.motherId) return 'self';
  let q = 0;
  for (const id of info.possibleFathers) {
    const f = getPlant(s, id);
    q |= f ? f.possibilities : ALL;
  }
  return q || ALL;
}

function justifiedFather(s, info) {
  if (info.mode === 'controlled' || (info.mode === 'open' && info.possibleFathers.length === 1)) {
    if (info.possibleFathers[0] === info.motherId) return null;
    return getPlant(s, info.possibleFathers[0]);
  }
  return null;
}

function discover(s, crop, kind, snapshot, events) {
  const idx = (crop - 1) * 3 + LIBRARY_KIND[kind];
  if (s.library[idx]) return;
  s.library[idx] = { ...snapshot, kind, ownEvidence: true };
  events.push({ type: 'discovery', crop, kind });
}

function plantSnapshot(p) {
  return {
    plantId: p.id,
    look: p.look === 'unobserved' ? dominantLook(p.crop) : p.look,
    possibilities: p.possibilities,
    evidence: { ...p.evidence },
  };
}

// Narrow a plant's possibilities from offspring evidence. Odds stay only when still exact.
function narrow(s, plant, next, bits, tutorial, events) {
  if (next === 0) throw new Error(`knowledge contradiction on plant ${plant.id}`);
  if (next === plant.possibilities) return;
  plant.possibilities = next;
  plant.learnedBy |= bits;
  if (isSingle(next)) {
    if (plant.odds) plant.odds = reduceOdds([next === AA ? 1 : 0, next === Aa ? 1 : 0, next === aa ? 1 : 0]);
  } else if (plant.odds && oddsBits(plant.odds) !== next) {
    plant.odds = null;
  }
  events.push({ type: 'learned', plantId: plant.id, possibilities: next });
  if (next === Aa && !tutorial) discover(s, plant.crop, 'carrier', plantSnapshot(plant), events);
}

// Applies the observation of `dom` dominant-looking and `rec` recessive-looking offspring.
function offspringObserved(s, info, dom, rec, events) {
  if (info.origin !== 'bred') return;
  const mother = getPlant(s, info.motherId);
  const controlled = info.mode === 'self' || info.mode === 'controlled';
  const bits = LEARN_OFFSPRING | (controlled ? LEARN_CONTROLLED : 0);
  const Q = fatherSet(s, info);
  const father = Q === 'self' ? null : justifiedFather(s, info);
  const classes = [];
  if (dom) classes.push(DOM);
  if (rec) classes.push(aa);
  for (const C of classes) {
    if (mother) narrow(s, mother, constrainParent(mother.possibilities, Q, C), bits, info.tutorial, events);
    if (father) narrow(s, father, constrainParent(father.possibilities, mother ? mother.possibilities : ALL, C), bits, info.tutorial, events);
  }

  if (rec) {
    const subject = info.crop === CORN ? mother : getPlant(s, info.subjectId);
    discover(s, info.crop, 'recessive', {
      plantId: subject ? subject.id : info.motherId,
      look: recessiveLook(info.crop), possibilities: aa, evidence: { n: 0, m: 0, recessiveSeen: true },
    }, events);
  }

  if (controlled && info.testKind !== 'none' && !info.tutorial) {
    const tp = getPlant(s, info.testParentId);
    if (tp) {
      if (rec) tp.evidence.recessiveSeen = true;
      if (dom && tp.possibilities === DOM && !tp.evidence.recessiveSeen) {
        if (info.testKind === 'testcross') tp.evidence.n = addSafe(tp.evidence.n, dom);
        else tp.evidence.m = addSafe(tp.evidence.m, dom);
        if (isStrongEvidence(tp.evidence.n, tp.evidence.m)) {
          tp.learnedBy |= LEARN_CONTROLLED;
          discover(s, tp.crop, 'strong', plantSnapshot(tp), events);
          events.push({ type: 'strong', plantId: tp.id });
        }
      }
    }
  }

  for (const ri of [1, 3]) {
    const a = s.requests[ri].attempt;
    if (a && a.answer === null && a.batchId === info.batchId) {
      a.observed = Math.min(48, a.observed + dom + rec);
      a.recessives = Math.min(a.observed, a.recessives + rec);
    }
  }
}

function observePlant(s, plant, look, events) {
  if (plant.observed) return;
  const ph = phenotypeBits(look);
  const next = plant.possibilities & ph;
  if (next === 0) throw new Error(`observation contradiction on plant ${plant.id}`);
  plant.observed = true;
  plant.look = look;
  plant.possibilities = next;
  plant.learnedBy |= LEARN_OBSERVATION;
  if (plant.odds) plant.odds = conditionOdds(plant.odds, ph);
  events.push({ type: 'observed', plantId: plant.id, look });
  const rec = isRecessiveLook(look);
  offspringObserved(s, infoFromPlant(plant), rec ? 0 : 1, rec ? 1 : 0, events);
  if (plant.crop === SQUASH) checkSurprise(s, plant, events);
}

function checkSurprise(s, plant, events) {
  const req = s.requests[4];
  if (req.status !== 'available' || plant.origin !== 'bred') return;
  const mother = getPlant(s, plant.motherId);
  if (!mother || !mother.observed) return;
  if (mother.look === plant.look) return;
  req.proof = { plantId: plant.id, motherId: mother.id, childLook: plant.look, motherLook: mother.look };
  req.status = 'complete';
  events.push({ type: 'request-complete', request: 5 });
}

// Offspring knowledge from parents' current knowledge, optionally conditioned on a visible look.
function originKnowledge(s, mother, pol, look) {
  const fathers = pol.mode === 'self' ? [mother] : pol.donors.map(id => getPlant(s, id));
  const mPoss = mother.possibilities;
  const fPoss = fathers.map(f => (f ? f.possibilities : ALL));
  let poss = 0;
  for (const fp of fPoss) poss |= childBits(mPoss, fp);
  let odds = null;
  if (isSingle(mPoss) && fPoss.every(isSingle)) odds = reduceOdds(enumerateOdds(mPoss, fPoss));
  let learnedBy = LEARN_PARENTS;
  if (look !== 'uninformative') {
    const ph = phenotypeBits(look);
    poss &= ph;
    learnedBy |= LEARN_OBSERVATION;
    odds = conditionOdds(odds, ph);
  }
  if (poss === 0) throw new Error('origin knowledge contradiction');
  return { possibilities: poss, odds, learnedBy };
}

// Punnett preview: exact odds only when every parent is Known.
export function previewCross(s, motherId, donorIds) {
  const mother = getPlant(s, motherId);
  const donors = donorIds.map(id => getPlant(s, id));
  if (!mother || donors.some(d => !d)) return null;
  const fPoss = donors.map(d => d.possibilities);
  let possibilities = 0;
  for (const fp of fPoss) possibilities |= childBits(mother.possibilities, fp);
  const exact = isSingle(mother.possibilities) && fPoss.every(isSingle);
  return { exact, odds: exact ? reduceOdds(enumerateOdds(mother.possibilities, fPoss)) : null, possibilities };
}

// ---------------------------------------------------------------- pollination

function pollinate(s, i, mode, donorIds, events) {
  const plot = s.plots[i];
  const mother = getPlant(s, plot.plantId);
  const tut = tutorialActive(s);
  const key = tut ? 'tutorial' : 'main';
  const donors = [...donorIds].sort((a, b) => a - b);
  const donorPlants = donors.map(id => getPlant(s, id));
  const batchId = allocBatchId(s);
  const entries = [];
  for (let o = 0; o < OFFSPRING[mother.crop]; o++) {
    const di = draw(s.rng, key, donors.length);
    const mi = draw(s.rng, key, 2);
    const pi = draw(s.rng, key, 2);
    const father = donorPlants[di];
    entries.push({ pair: sortPair(mother.genotype[mi], father.genotype[pi]), fatherId: father.id, ordinal: o });
  }
  let testKind = 'none', testParentId = null;
  if (mode === 'self') {
    testKind = 'self'; testParentId = mother.id;
  } else if (mode === 'controlled') {
    const f = donorPlants[0];
    const mRec = mother.possibilities === aa, fRec = f.possibilities === aa;
    if (fRec && !mRec) { testKind = 'testcross'; testParentId = mother.id; }
    else if (mRec && !fRec) { testKind = 'testcross'; testParentId = f.id; }
  }
  plot.pollination = { batchId, mode, donors, groups: makeGroups(entries), ticks: 0, testParentId, testKind, tutorial: tut };
  if (mother.crop === SQUASH) plot.femalePhase = 'fruit';
  events.push({ type: 'pollinated', plot: i, mode, batchId });
  startAttempt(s, plot.pollination, mother, events);
}

// Can this batch still show something? Its seeds are on an ear, on the shelf, or growing.
function batchAlive(s, batchId) {
  return s.plots.some(pl => pl && ((pl.pollination && pl.pollination.batchId === batchId) || getPlant(s, pl.plantId).batchId === batchId))
    || s.lots.some(l => l.batchId === batchId);
}

function startAttempt(s, pol, mother, events) {
  if (pol.tutorial || pol.testKind === 'none') return;
  const tp = getPlant(s, pol.testParentId);
  let ri, eligible;
  if (mother.crop === CORN) {
    ri = 1;
    eligible = tp.possibilities === DOM;
  } else if (mother.crop === BEANS && tp.origin === 'jar') {
    ri = 3;
    eligible = tp.possibilities === DOM && tp.look === 'indeterminate';
  } else return;
  const req = s.requests[ri];
  if (req.status !== 'available') return;
  // An experiment under way is kept. One whose seeds are all gone before anything was seen can never be
  // answered, so a new one takes its place (this also frees a save that was already stuck).
  const old = req.attempt;
  if (old && old.eligible && old.answer === null && (old.observed > 0 || batchAlive(s, old.batchId))) return;
  req.attempt = { parentId: tp.id, batchId: pol.batchId, kind: pol.testKind, eligible, observed: 0, recessives: 0, answer: null };
  events.push({ type: 'attempt', request: ri + 1, eligible });
}

// ---------------------------------------------------------------- morning

function advance(s, i, plot, plant, events) {
  const pol = plot.pollination;
  if (plant.crop === CORN) {
    if (pol) { if (pol.ticks < 2) pol.ticks += 1; }
    else if (plot.age < 3) plot.age += 1;
  } else if (plant.crop === BEANS) {
    if (plot.age < 5 && (plot.age < 3 || pol)) {
      plot.age += 1;
      if (pol) pol.ticks = Math.min(3, pol.ticks + 1);
      if (plot.age === 2) observePlant(s, plant, lookOfPair(BEANS, plant.genotype), events);
    }
  } else if (pol) {
    if (pol.ticks < 3) {
      pol.ticks += 1;
      if (pol.ticks === 1) observePlant(s, plant, lookOfPair(SQUASH, plant.genotype), events);
    }
  } else if (plot.age < 2) {
    plot.age += 1;
    if (plot.age === 2) { plot.femalePhase = 'bud'; plot.budSerial = bump(plot.budSerial); plot.budTaped = false; }
  } else if (plot.femalePhase === 'bud') {
    plot.age = 3;
    plot.femalePhase = 'open';
  } else if (plot.femalePhase === 'open') {
    plot.femalePhase = 'withered';
    plot.budTaped = false;
    events.push({ type: 'withered', plot: i });
  } else if (plot.femalePhase === 'withered') {
    plot.femalePhase = 'bud';
    plot.budSerial = bump(plot.budSerial);
    plot.budTaped = false;
    events.push({ type: 'new-bud', plot: i, message: LINES.newBud });
  }
}

function nextMorning(s) {
  const events = [];
  const t = s.morning;
  const nextT = bump(t);
  const tut = tutorialActive(s);
  // 1. advance eligible plants
  for (let i = 0; i < 9; i++) {
    const plot = s.plots[i];
    if (!plot) continue;
    const plant = getPlant(s, plot.plantId);
    if (isRipe(plot, plant)) continue;
    const eligible = tut || plot.wateredAt === t || (plot.mulched && plot.wateredAt !== null && plot.wateredAt === t - 1);
    if (eligible) advance(s, i, plot, plant, events);
    else events.push({ type: 'paused', plot: i });
  }
  // 2. snapshot donors
  const living = s.plots.map(pl => (pl ? [pl, getPlant(s, pl.plantId)] : null)).filter(Boolean);
  const cornDonors = living.filter(([pl, p]) => p.crop === CORN && pl.age === 3 && !pl.tasselBagged).map(([, p]) => p.id).sort((a, b) => a - b);
  const squashDonors = living.filter(([pl, p]) => p.crop === SQUASH && pl.age >= 3).map(([, p]) => p.id).sort((a, b) => a - b);
  // 3. resolve open pollination and bean selfing in plot order
  for (let i = 0; i < 9; i++) {
    const plot = s.plots[i];
    if (!plot || plot.pollination) continue;
    const plant = getPlant(s, plot.plantId);
    if (plant.crop === CORN && plot.age === 3 && !plot.earBagged) {
      if (cornDonors.length) pollinate(s, i, 'open', cornDonors, events);
      else events.push({ type: 'ear-waiting', plot: i });
    } else if (plant.crop === BEANS && plot.age === 3) {
      pollinate(s, i, 'self', [plant.id], events);
    } else if (plant.crop === SQUASH && plot.femalePhase === 'open' && !plot.budTaped) {
      if (squashDonors.length) pollinate(s, i, 'open', squashDonors, events);
    }
  }
  s.morning = nextT;
  s.waterUsed = 0;
  s.pollen = [];
  return { events };
}

// ---------------------------------------------------------------- harvest

function harvestParts(plant, pol) {
  if (plant.crop === CORN) {
    return [
      { look: 'smooth', groups: pol.groups.filter(g => g.alleleA === 1) },
      { look: 'wrinkled', groups: pol.groups.filter(g => g.alleleA === 2) },
    ].filter(p => p.groups.length);
  }
  return [{ look: 'uninformative', groups: pol.groups }];
}

function doHarvest(s, i, events) {
  const [plot, plant] = plantedPlot(s, i);
  if (!isRipe(plot, plant)) fail('not-ready', 'That harvest is not ready yet.');
  const pol = plot.pollination;
  const parts = harvestParts(plant, pol);
  requireShelfRoom(s, parts.length, LINES.capacity);
  const crop = plant.crop;
  s.harvests[crop - 1] = bump(s.harvests[crop - 1]);
  let smooth = 0, wrinkled = 0;
  if (crop === CORN) {
    for (const g of pol.groups) { if (g.alleleA === 1) smooth += g.count; else wrinkled += g.count; }
    offspringObserved(s, {
      origin: 'bred', crop, motherId: plant.id, mode: pol.mode, possibleFathers: pol.donors,
      testParentId: pol.testParentId, testKind: pol.testKind, tutorial: pol.tutorial, batchId: pol.batchId, subjectId: plant.id,
    }, smooth, wrinkled, events);
  }
  const lots = parts.map(part => ({
    batchId: pol.batchId, crop, look: part.look, origin: 'bred', motherId: plant.id, mode: pol.mode,
    donors: [...pol.donors], groups: structuredClone(part.groups), testParentId: pol.testParentId,
    testKind: pol.testKind, tutorial: pol.tutorial, revealed: false, knowledge: originKnowledge(s, plant, pol, part.look),
  }));
  s.lots.push(...lots);
  const prediction = plot.prediction;
  retire(s, i);
  let outcome = null;
  if (crop === CORN) {
    outcome = wrinkled === 0 ? 'allDominant' : smooth === 0 ? 'allRecessive' : 'mixed';
    if (wrinkled > 0) unlock(s, BEANS, events);
  }
  if (crop === CORN && s.harvests[0] >= 2) unlock(s, BEANS, events);
  if (crop === BEANS) {
    unlock(s, SQUASH, events);
    if (!s.stories[2]) { s.stories[2] = true; events.push({ type: 'story', story: 2 }); }
  }
  events.push({ type: 'harvest', plot: i, crop, batchId: pol.batchId, smooth, wrinkled, seeds: OFFSPRING[crop] });
  return { plot: i, crop, batchId: pol.batchId, smooth, wrinkled, prediction, outcome, tutorial: pol.tutorial };
}

function unlock(s, crop, events) {
  if (s.unlocked[crop - 1]) return;
  s.unlocked[crop - 1] = true;
  events.push({ type: 'unlock', crop });
}

function afterTutorialHarvest(s, events) {
  if (s.tutorial === 'f1') s.tutorial = 'plant-f1';
  else if (s.tutorial === 'f2' && s.plots.every(p => p === null)) completeTutorial(s, 'complete', events);
}

function completeTutorial(s, how, events) {
  s.tutorial = how;
  s.mulchAvailable = true;
  if (!s.stories[0]) { s.stories[0] = true; events.push({ type: 'story', story: 0 }); }
  events.push({ type: 'tutorial', state: how });
}

// ---------------------------------------------------------------- handlers

const H = {};

H.nextMorning = s => nextMorning(s);

H.water = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  if (isRipe(plot, plant)) fail('ripe', 'Ripe plants need no water.');
  if (plot.wateredAt === s.morning) fail('watered', 'That plant already has water this morning.');
  if (s.waterUsed >= WATER_PER_MORNING) fail('no-water', LINES.water);
  plot.wateredAt = s.morning;
  s.waterUsed += 1;
  return { waterLeft: WATER_PER_MORNING - s.waterUsed };
};

H.waterAll = s => {
  const need = [];
  for (let i = 0; i < 9; i++) {
    const plot = s.plots[i];
    if (plot && needsWater(s, plot, getPlant(s, plot.plantId))) need.push(i);
  }
  if (!need.length) fail('nothing', 'Every plant that needs water already has it.');
  if (s.waterUsed >= WATER_PER_MORNING) fail('no-water', LINES.water);
  const watered = [], waiting = [];
  for (const i of need) {
    if (s.waterUsed < WATER_PER_MORNING) { s.plots[i].wateredAt = s.morning; s.waterUsed += 1; watered.push(i); }
    else waiting.push(i);
  }
  return { watered, waiting, message: waiting.length ? LINES.water : null };
};

H.mulch = (s, { plot: i }) => {
  const [plot] = plantedPlot(s, i);
  if (!s.mulchAvailable) fail('locked', 'Mulch is not available yet.');
  if (plot.mulched) fail('mulched', 'That plot is already mulched.');
  plot.mulched = true;
};

H.bagEar = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  if (plant.crop !== CORN) fail('wrong-crop', 'Only corn ears are bagged.');
  if (plot.earBagged) fail('done', 'That ear is already bagged.');
  if (!(plot.age === 2 || (plot.age === 3 && !plot.pollination))) fail('stage', 'Bag the ear before it flowers.');
  plot.earBagged = true;
};

H.bagTassel = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  if (plant.crop !== CORN) fail('wrong-crop', 'Only corn tassels are bagged.');
  if (plot.tasselBagged) fail('done', 'That tassel is already bagged.');
  if (plot.age < 2) fail('stage', 'The tassel has not formed yet.');
  plot.tasselBagged = true;
};

H.tapeBud = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  if (plant.crop !== SQUASH) fail('wrong-crop', 'Only squash flowers are taped.');
  if (plot.femalePhase !== 'bud') fail('stage', 'Tape a female bud before it opens.');
  if (plot.budTaped) fail('done', 'That bud is already taped.');
  plot.budTaped = true;
};

H.collectPollen = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  if (plant.crop !== CORN) fail('wrong-crop', 'Pollen is collected from corn tassels.');
  if (plot.age !== 3) fail('stage', 'The tassel is not shedding pollen yet.');
  if (s.pollen.some(p => p.plantId === plant.id)) fail('done', 'You already have this pollen for today.');
  if (s.pollen.length >= 9) fail('full', 'You are carrying as much pollen as you can.');
  s.pollen.push({ plantId: plant.id, morning: s.morning });
  return { plantId: plant.id };
};

H.handPollinate = (s, { plot: i, donorId }) => {
  const [plot, mother] = plantedPlot(s, i);
  const donor = getPlant(s, donorId);
  if (!donor || donor.crop !== mother.crop) fail('bad-donor', 'Choose a donor of the same crop.');
  if (plot.pollination) fail('done', 'That flower is already pollinated.');
  if (mother.crop === CORN) {
    if (plot.age !== 3 || !plot.earBagged) fail('stage', 'Hand-pollinate a bagged ear while it flowers.');
    if (!s.pollen.some(p => p.plantId === donorId && p.morning === s.morning)) fail('no-pollen', "Collect that plant's pollen this morning first.");
  } else if (mother.crop === BEANS) {
    if (plot.age !== 2) fail('stage', 'Cross beans at the bud stage.');
    if (donorId === mother.id) fail('bad-donor', 'Beans self-pollinate on their own. Choose another bean as the donor.');
    const dp = s.plots[plotOfPlant(s, donorId)];
    if (!dp || dp.age < 2 || dp.age > 3) fail('bad-donor', 'The donor bean must be at bud or flower stage.');
  } else {
    if (plot.femalePhase !== 'open' || !plot.budTaped) fail('stage', 'Hand-pollinate a taped female flower once it opens.');
    const dp = s.plots[plotOfPlant(s, donorId)];
    if (!dp || dp.age < 3) fail('bad-donor', 'The donor needs open male flowers.');
  }
  const events = [];
  pollinate(s, i, donorId === mother.id ? 'self' : 'controlled', [donorId], events);
  if (s.tutorial === 'first-cross') {
    const fieldPlot = plotOfPlant(s, donorId);
    retire(s, fieldPlot);
    s.tutorial = 'f1';
    events.push({ type: 'tutorial', state: 'f1' });
  }
  return { events, batchId: plot.pollination.batchId };
};

H.predict = (s, { plot: i, value }) => {
  const [plot] = plantedPlot(s, i);
  if (value !== null && !PREDICTIONS.includes(value)) fail('bad-value', 'Choose a prediction.');
  plot.prediction = value;
};

H.pickFresh = (s, { plot: i }) => {
  const [plot, plant] = plantedPlot(s, i);
  const pol = plot.pollination;
  const ok = plant.crop === CORN ? pol && pol.ticks === 1
    : plant.crop === BEANS ? plot.age === 4
      : pol && (pol.ticks === 1 || pol.ticks === 2);
  if (!ok) fail('stage', 'There is nothing fresh to pick right now.');
  retire(s, i);
  return { food: { 1: 'fresh corn', 2: 'green beans', 3: 'young squash' }[plant.crop] };
};

H.harvest = (s, { plot: i }) => {
  const events = [];
  const result = doHarvest(s, i, events);
  afterTutorialHarvest(s, events);
  return { ...result, events, warning: shelfWarning(s) };
};

H.harvestAll = s => {
  const events = [], results = [], skipped = [];
  let any = false;
  for (let i = 0; i < 9; i++) {
    const plot = s.plots[i];
    if (!plot) continue;
    const plant = getPlant(s, plot.plantId);
    if (!isRipe(plot, plant)) continue;
    any = true;
    if (s.lots.length + harvestParts(plant, plot.pollination).length > LOT_CAP) { skipped.push(i); continue; }
    results.push(doHarvest(s, i, events));
  }
  if (!any) fail('nothing', 'Nothing is ready to harvest.');
  if (!results.length) fail('capacity', LINES.capacity, { skipped });
  afterTutorialHarvest(s, events);
  return { results, skipped, events, message: skipped.length ? LINES.capacity : null, warning: shelfWarning(s) };
};

H.plant = (s, { plot: i, batchId, look, ordinal }) => {
  if (plotAt(s, i)) fail('occupied', 'That plot already has a plant.');
  const lot = findLot(s, batchId, look);
  if (!lot) fail('no-lot', 'That seed lot is not on your shelf.');
  if (!s.unlocked[lot.crop - 1]) fail('locked', 'That crop is not unlocked yet.');
  const ords = lotOrdinals(lot);
  const o = ordinal === undefined ? ords[0] : ordinal;
  if (!ords.includes(o)) fail('no-seed', 'That seed has already been used.');
  const group = lot.groups.find(g => g.ordinals.includes(o));
  const id = allocPlantId(s);
  const k = lot.knowledge;
  const plant = {
    id, crop: lot.crop, genotype: [group.alleleA, group.alleleB], batchId: lot.batchId, ordinal: o,
    origin: lot.origin, motherId: lot.motherId, fatherId: group.actualFatherId, possibleFathers: [...lot.donors],
    mode: lot.mode, testParentId: lot.testParentId, testKind: lot.testKind, tutorial: lot.tutorial,
    observed: false, look: 'unobserved', possibilities: k.possibilities, evidence: { n: 0, m: 0, recessiveSeen: false },
    retired: false, odds: k.odds ? [...k.odds] : null, learnedBy: k.learnedBy,
  };
  if (lot.crop === CORN && lot.look !== 'uninformative') { plant.observed = true; plant.look = lot.look; }
  removeOrdinals(s, lot, [o]);
  s.plants.push(plant);
  s.plots[i] = newPlot(id);
  return { plantId: id };
};

H.compostPlant = (s, { plot: i }) => {
  plantedPlot(s, i);
  retire(s, i);
};

H.compostLot = (s, { batchId, look }) => {
  const lot = findLot(s, batchId, look);
  if (!lot) fail('no-lot', 'That seed lot is not on your shelf.');
  removeLot(s, lot);
};

H.toggleFavorite = (s, { batchId, look }) => {
  if (!findLot(s, batchId, look)) fail('no-lot', 'That seed lot is not on your shelf.');
  const idx = s.favorites.findIndex(([b, l]) => b === batchId && l === look);
  if (idx >= 0) s.favorites.splice(idx, 1);
  else s.favorites.push([batchId, look]);
  return { favorite: idx < 0 };
};

H.ackReveal = s => {
  const fresh = s.lots.filter(l => !l.revealed);
  if (!fresh.length) fail('nothing', 'Nothing new to reveal.');
  for (const l of fresh) l.revealed = true;
};

function requireCrop(s, crop) {
  if (!CROPS.includes(crop)) fail('bad-crop', 'Unknown crop.');
  if (!s.unlocked[crop - 1]) fail('locked', 'That crop is not unlocked yet.');
}

H.takeStarter = (s, { crop, line }) => {
  requireCrop(s, crop);
  if (line !== 'dominant' && line !== 'recessive') fail('bad-line', 'Choose a starter line.');
  requireShelfRoom(s, 1);
  const pair = line === 'dominant' ? [1, 1] : [2, 2];
  const look = crop === CORN ? lookOfPair(crop, pair) : 'uninformative';
  const entries = Array.from({ length: 6 }, (_, o) => ({ pair, fatherId: null, ordinal: o }));
  const lot = plainLot(s, crop, look, 'starter', entries, {
    possibilities: pairBit(pair), odds: null, learnedBy: LEARN_LABEL | (crop === CORN ? LEARN_OBSERVATION : 0),
  });
  s.lots.push(lot);
  return { batchId: lot.batchId, look, warning: shelfWarning(s) };
};

H.takeJar = (s, { crop }) => {
  requireCrop(s, crop);
  requireShelfRoom(s, 1);
  const entries = [];
  for (let o = 0; o < 6; o++) {
    const r = draw(s.rng, 'main', 3);
    entries.push({ pair: r === 0 ? [1, 1] : [1, 2], fatherId: null, ordinal: o });
  }
  const look = crop === CORN ? 'smooth' : 'uninformative';
  const lot = plainLot(s, crop, look, 'jar', entries, crop === CORN
    ? { possibilities: DOM, odds: null, learnedBy: LEARN_OBSERVATION }
    : { possibilities: ALL, odds: null, learnedBy: 0 });
  s.lots.push(lot);
  return { batchId: lot.batchId, look, warning: shelfWarning(s) };
};

// A validated gift seed (from a Seed Code). No ancestry, donors or credit.
H.acceptGift = (s, { crop, pair }) => {
  if (!CROPS.includes(crop)) fail('bad-crop', 'Unknown crop.');
  if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(a => a === 1 || a === 2) || pair[0] > pair[1]) fail('bad-pair', 'That seed is not valid.');
  requireShelfRoom(s, 1);
  const look = crop === CORN ? lookOfPair(crop, pair) : 'uninformative';
  const knowledge = crop === CORN
    ? { possibilities: phenotypeBits(look), odds: null, learnedBy: LEARN_OBSERVATION }
    : { possibilities: ALL, odds: null, learnedBy: 0 };
  const lot = plainLot(s, crop, look, 'gift', [{ pair: [...pair], fatherId: null, ordinal: 0 }], knowledge);
  s.lots.push(lot);
  return { batchId: lot.batchId, look, warning: shelfWarning(s) };
};

H.donate = (s, { request, selections }) => {
  if (request !== 0 && request !== 2) fail('bad-request', 'That request does not take donations.');
  const req = s.requests[request];
  if (req.status !== 'available') fail('unavailable', req.status === 'complete' ? 'That request is already finished.' : 'That request is not open yet.');
  const target = request === 0 ? 12 : 10;
  const want = request === 0 ? 'smooth' : 'wrinkled';
  if (!Array.isArray(selections) || selections.length === 0) fail('bad-selection', 'Choose kernels to donate.');
  const perLot = new Map();
  let total = 0;
  for (const sel of selections) {
    if (!sel || !Number.isSafeInteger(sel.count) || sel.count < 1) fail('bad-quantity', 'Choose a whole number of kernels.');
    const lot = findLot(s, sel.batchId, sel.look);
    if (!lot) fail('no-lot', 'That seed lot is not on your shelf.');
    if (lot.crop !== CORN || lot.look !== want || lot.origin !== 'bred') {
      fail('wrong-material', `This request needs dry ${want} kernels from your own harvests.`);
    }
    perLot.set(lot, (perLot.get(lot) || 0) + sel.count);
    total += sel.count;
  }
  for (const [lot, n] of perLot) if (n > lotSize(lot)) fail('insufficient', 'You do not have that many kernels in that lot.');
  if (total > target - req.donated) fail('excess', `Only ${target - req.donated} more kernels are needed.`);
  for (const [lot, n] of perLot) removeOrdinals(s, lot, lotOrdinals(lot).slice(0, n));
  req.donated += total;
  const events = [];
  if (req.donated === target) { req.status = 'complete'; events.push({ type: 'request-complete', request: request + 1 }); }
  return { donated: req.donated, target, events };
};

export function accurateAnswer(attempt) {
  if (attempt.recessives > 0) return 'carrier';
  const n = attempt.kind === 'testcross' ? attempt.observed : 0;
  const m = attempt.kind === 'self' ? attempt.observed : 0;
  return isStrongEvidence(n, m) ? 'strong' : 'inconclusive';
}

H.answerRequest = (s, { request, answer }) => {
  if (request !== 1 && request !== 3) fail('bad-request', 'That request does not take an answer.');
  const req = s.requests[request];
  if (req.status !== 'available') fail('unavailable', 'That request is not open.');
  const a = req.attempt;
  if (!a) fail('no-attempt', 'Start a self-cross or test cross first.');
  if (!a.eligible) fail('ineligible', 'That experiment started with a parent you already knew. Try one whose genotype is still unknown.');
  if (a.observed === 0) fail('no-observations', LINES.unknownYet);
  if (!['carrier', 'strong', 'inconclusive'].includes(answer)) fail('bad-answer', 'Choose an interpretation.');
  const right = accurateAnswer(a);
  if (answer !== right) fail('inaccurate', 'Look at the results again. What do they show so far?', { observed: a.observed, recessives: a.recessives });
  a.answer = answer;
  req.status = 'complete';
  const events = [{ type: 'request-complete', request: request + 1 }];
  if (!s.stories[1]) { s.stories[1] = true; events.push({ type: 'story', story: 1 }); }
  return { answer, events, message: answer === 'strong' ? LINES.strong : answer === 'inconclusive' ? LINES.honest : null };
};

H.startTutorial = s => {
  if (s.tutorial !== 'not-started') fail('bad-step', 'The tutorial has already started.');
  const make = (pair, plotIndex, look) => {
    const batchId = allocBatchId(s);
    const id = allocPlantId(s);
    s.plants.push({
      id, crop: CORN, genotype: pair, batchId, ordinal: 0, origin: 'starter', motherId: null, fatherId: null,
      possibleFathers: [], mode: 'starter', testParentId: null, testKind: 'none', tutorial: true, observed: true, look,
      possibilities: pairBit(pair), evidence: { n: 0, m: 0, recessiveSeen: false }, retired: false, odds: null,
      learnedBy: LEARN_LABEL | LEARN_OBSERVATION,
    });
    const plot = newPlot(id);
    plot.age = 3;
    s.plots[plotIndex] = plot;
    return plot;
  };
  make([2, 2], 0, 'wrinkled').earBagged = true;   // Sweet: ear protected
  make([1, 1], 1, 'smooth').tasselBagged = true;  // Field: tassel protected
  s.tutorial = 'first-cross';
};

H.tutorialPlantF1 = s => {
  const lot = s.lots.find(l => l.tutorial && l.crop === CORN && l.look === 'smooth');
  if (!lot) fail('bad-step', 'The F1 kernels are not on the shelf.');
  for (let o = 0; o < 3; o++) {
    if (s.plots[o]) fail('occupied', 'The tutorial plots are not empty.');
    if (!lotOrdinals(lot).includes(o)) fail('no-seed', 'The guided F1 kernels are missing.');
  }
  const ids = [];
  for (let o = 0; o < 3; o++) ids.push(H.plant(s, { plot: o, batchId: lot.batchId, look: 'smooth', ordinal: o }).plantId);
  s.tutorial = 'f2';
  return { plantIds: ids, message: LINES.guided };
};

H.skipTutorial = s => {
  if (!(s.tutorial === 'not-started' || tutorialActive(s))) fail('bad-step', 'The tutorial is already finished.');
  const events = [];
  completeTutorial(s, 'skipped', events);
  return { events };
};

const SETTINGS_TEXT = [100, 125, 150, 175, 200];
H.setSettings = (s, { settings }) => {
  const x = settings;
  const keys = ['music', 'effects', 'text', 'reducedMotion', 'colorblind', 'readAloud', 'gardenView'];
  if (!x || typeof x !== 'object' || Object.keys(x).length !== keys.length || !keys.every(k => k in x)) fail('bad-settings', 'Settings are incomplete.');
  const vol = v => Number.isInteger(v) && v >= 0 && v <= 100;
  if (!vol(x.music) || !vol(x.effects) || !SETTINGS_TEXT.includes(x.text)
    || typeof x.reducedMotion !== 'boolean' || typeof x.colorblind !== 'boolean' || typeof x.readAloud !== 'boolean'
    || !['grid', 'list'].includes(x.gardenView)) fail('bad-settings', 'A setting is out of range.');
  s.profile.settings = { music: x.music, effects: x.effects, text: x.text, reducedMotion: x.reducedMotion, colorblind: x.colorblind, readAloud: x.readAloud, gardenView: x.gardenView };
};

H.setProfile = (s, { labelPreset, iconPreset }) => {
  if (!Number.isInteger(labelPreset) || labelPreset < 1 || labelPreset > 32) fail('bad-profile', 'Choose a name.');
  if (!Number.isInteger(iconPreset) || iconPreset < 1 || iconPreset > 8) fail('bad-profile', 'Choose an icon.');
  s.profile.labelPreset = labelPreset;
  s.profile.iconPreset = iconPreset;
};

H.addActiveTime = (s, { ms }) => {
  if (!Number.isSafeInteger(ms) || ms < 1) fail('bad-time', 'Invalid time.');
  s.activeMs = addSafe(s.activeMs, ms);
};

// ---------------------------------------------------------------- tutorial guard

const ALWAYS = new Set(['setSettings', 'setProfile', 'toggleFavorite', 'ackReveal', 'addActiveTime', 'skipTutorial', 'predict']);
const TUTORIAL_ALLOWED = {
  'not-started': ['startTutorial'],
  'first-cross': ['collectPollen', 'handPollinate'],
  f1: ['nextMorning', 'harvest', 'harvestAll'],
  'plant-f1': ['tutorialPlantF1'],
  f2: ['nextMorning', 'harvest', 'harvestAll'],
};

function guard(s, action) {
  const allowed = TUTORIAL_ALLOWED[s.tutorial];
  if (action.type === 'startTutorial' || action.type === 'tutorialPlantF1') {
    if (!allowed || !allowed.includes(action.type)) fail('bad-step', 'That tutorial step is not available now.');
    return;
  }
  if (!allowed || ALWAYS.has(action.type)) return;
  if (!allowed.includes(action.type)) fail('tutorial', 'Finish this guided step first, or skip the guide.');
  if (s.tutorial === 'first-cross') {
    const sweet = s.plots[0], field = s.plots[1];
    if (action.type === 'collectPollen' && action.plot !== 1) fail('tutorial', "Collect pollen from the Field corn's protected tassel.");
    if (action.type === 'handPollinate' && (action.plot !== 0 || !field || action.donorId !== field.plantId || !sweet)) {
      fail('tutorial', "Put the Field pollen on the Sweet corn's protected ear.");
    }
  }
}

// ---------------------------------------------------------------- post-action upkeep

function refresh(s, events) {
  if (s.harvests[0] >= 2) unlock(s, BEANS, events);
  if (s.harvests[1] >= 1) unlock(s, SQUASH, events);
  const tutDone = s.tutorial === 'complete' || s.tutorial === 'skipped';
  const open = [true, tutDone, tutDone, s.unlocked[1], s.unlocked[2]];
  open.forEach((ok, i) => { if (ok && s.requests[i].status === 'locked') s.requests[i].status = 'available'; });
  s.goal = computeGoal(s);
}

export function computeGoal(s) {
  if (s.tutorial === 'not-started' || tutorialActive(s)) return 'tutorial';
  const r = s.requests.findIndex(q => q.status === 'available');
  if (r >= 0) return `request${r + 1}`;
  if (s.requests.every(q => q.status === 'complete')) {
    const names = ['libraryCorn', 'libraryBeans', 'librarySquash'];
    for (const c of CROPS) {
      if (s.unlocked[c - 1] && s.library.slice((c - 1) * 3, c * 3).some(d => d === null)) return names[c - 1];
    }
  }
  return 'free';
}

// Runtime retention: living plants, parents and possible fathers of living plants, pending
// pollinations and nonempty lots, and those records' own parents. Older history is dropped.
export function prune(s) {
  const byId = new Map(s.plants.map(p => [p.id, p]));
  const keep = new Set();
  const level1 = new Set();
  const parentsOf = (p, into) => {
    if (p.motherId != null) into.add(p.motherId);
    if (p.fatherId != null) into.add(p.fatherId);
    for (const id of p.possibleFathers) into.add(id);
  };
  for (const plot of s.plots) {
    if (!plot) continue;
    keep.add(plot.plantId);
    const p = byId.get(plot.plantId);
    if (p) parentsOf(p, level1);
    if (plot.pollination) for (const id of plot.pollination.donors) level1.add(id);
  }
  for (const lot of s.lots) {
    if (lot.motherId != null) level1.add(lot.motherId);
    for (const id of lot.donors) level1.add(id);
  }
  for (const id of level1) {
    keep.add(id);
    const p = byId.get(id);
    if (p) parentsOf(p, keep);
  }
  if (keep.size < s.plants.length) s.plants = s.plants.filter(p => keep.has(p.id));
}

// ---------------------------------------------------------------- entry point

export function applyAction(state, action) {
  if (!action || typeof action.type !== 'string' || !Object.hasOwn(H, action.type)) {
    return { ok: false, state, code: 'unknown-action', error: 'Unknown action.' };
  }
  const draft = structuredClone(state);
  try {
    guard(draft, action);
    const before = draft.requests.map(r => r.status);
    const result = H[action.type](draft, action) || {};
    const events = result.events || (result.events = []);
    refresh(draft, events);
    prune(draft);
    if (draft.plants.length > PLANT_CAP) fail('history-full', 'Too much history to keep; nothing was changed.');
    if (before.some(st => st !== 'complete') && draft.requests.every(r => r.status === 'complete')) {
      events.push({ type: 'all-requests-complete', message: LINES.allDone });
    }
    return { ok: true, state: draft, result };
  } catch (e) {
    if (e instanceof GameError) return { ok: false, state, code: e.code, error: e.message, data: e.data };
    throw e;
  }
}
