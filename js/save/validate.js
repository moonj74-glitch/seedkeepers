// Complete-domain validation of a semantic State (SKv40 section 8 invariants).
// Shape is checked first (exact fields, ranges); then cross-record consistency.
import { FormatError, b64urlDecode } from './canonical.js';
import { checkRecord } from './schema.js';
import {
  OFFSPRING, CORN, BEANS, SQUASH, aa, Aa, DOM, pairBit, oddsBits, phenotypeBits, lookOfPair, dominantLook, recessiveLook,
  isStrongEvidence, LOOKS,
} from '../core/model.js';
import { computeGoal, prune, accurateAnswer } from '../core/engine.js';

function fail(msg) { throw new FormatError('invalid-state', msg); }
function need(cond, msg) { if (!cond) fail(msg); }

const BRED_MODES = ['self', 'controlled', 'open'];
const sortedUnique = a => a.every((x, k) => k === 0 || a[k - 1] < x);

function checkParentage(x, what) {
  // shared rules for plants and lots
  if (x.origin === 'bred') {
    need(BRED_MODES.includes(x.mode), `${what}: bred mode`);
    need(x.motherId !== null, `${what}: bred needs a mother`);
  } else {
    need(x.mode === x.origin, `${what}: mode matches origin`);
    need(x.motherId === null && x.testParentId === null && x.testKind === 'none', `${what}: no parentage for ${x.origin}`);
  }
}

function checkTest(x, fatherIds, what) {
  if (x.testKind === 'none') need(x.testParentId === null, `${what}: no test parent`);
  else if (x.testKind === 'self') need(x.mode === 'self' && x.testParentId === x.motherId, `${what}: self test`);
  else need(x.mode === 'controlled' && (x.testParentId === x.motherId || fatherIds.includes(x.testParentId)), `${what}: test cross parent`);
  if (x.mode === 'open') need(x.testKind === 'none', `${what}: open pollination is not a test`);
}

function checkDonors(mode, donors, motherId, what) {
  need(donors.length >= 1 && sortedUnique(donors), `${what}: donors sorted and unique`);
  if (mode === 'self') need(donors.length === 1 && donors[0] === motherId, `${what}: self donor`);
  if (mode === 'controlled') need(donors.length === 1 && donors[0] !== motherId, `${what}: controlled donor`);
}

function derivable(child, mother, father) {
  const [a, b] = child;
  const m = mother ? mother.genotype : [1, 2];
  const f = father ? father.genotype : [1, 2];
  return (m.includes(a) && f.includes(b)) || (m.includes(b) && f.includes(a));
}

function checkGroups(groups, ordinalLimit, what) {
  const seen = new Set();
  const keys = new Set();
  for (const g of groups) {
    need(g.alleleA <= g.alleleB, `${what}: sorted alleles`);
    need(g.count === g.ordinals.length && sortedUnique(g.ordinals), `${what}: group count/ordinals`);
    for (const o of g.ordinals) { need(o < ordinalLimit, `${what}: ordinal range`); need(!seen.has(o), `${what}: duplicate seed`); seen.add(o); }
    const k = `${g.alleleA},${g.alleleB},${g.actualFatherId}`;
    need(!keys.has(k), `${what}: duplicate group`);
    keys.add(k);
  }
  return seen;
}

export function validateState(s) {
  checkRecord('State', s);
  const byId = new Map();
  for (const p of s.plants) { need(!byId.has(p.id), `duplicate plant ${p.id}`); byId.set(p.id, p); }
  const pid = id => need(id === null || id < s.nextPlantId, `plant reference ${id} beyond counter`);
  const bid = id => need(id < s.nextBatchId, `batch ${id} beyond counter`);
  const tutDone = s.tutorial === 'complete' || s.tutorial === 'skipped';
  // Every observation came from a unique seed in an allocated batch (at most 48).
  // BigInt here adds/multiplies only bounded 53-bit integers, never exponentiates.
  const evidenceLimit = 48n * BigInt(s.nextBatchId - 1);
  const checkEvidence = (e, what) => need(BigInt(e.n) + BigInt(e.m) <= evidenceLimit, `${what}: evidence exceeds allocated seeds`);

  // ---- plots and living plants
  const living = new Map();
  const pendingBatches = new Set();
  s.plots.forEach((plot, i) => {
    if (!plot) return;
    const p = byId.get(plot.plantId);
    need(p && !p.retired, `plot ${i}: living plant`);
    need(!living.has(p.id), `plot ${i}: plant in two plots`);
    living.set(p.id, plot);
    need(s.unlocked[p.crop - 1], `plot ${i}: crop locked`);
    need(plot.wateredAt === null || plot.wateredAt <= s.morning, `plot ${i}: watered in the future`);
    const pol = plot.pollination;
    if (p.crop !== SQUASH) need(plot.femalePhase === 'none' && plot.budSerial === 0 && !plot.budTaped, `plot ${i}: flower fields`);
    if (p.crop !== CORN) need(!plot.earBagged && !plot.tasselBagged, `plot ${i}: bags only on corn`);
    if (p.crop === CORN) {
      need(plot.age <= 3, `plot ${i}: corn age`);
      need((!plot.earBagged && !plot.tasselBagged) || plot.age >= 2, `plot ${i}: bagged too early`);
      if (pol) need(plot.age === 3 && pol.ticks <= 2, `plot ${i}: corn pollination stage`);
      need(p.observed, `plot ${i}: corn kernels are observed`);
    } else if (p.crop === BEANS) {
      need(plot.age <= 5, `plot ${i}: bean age`);
      if (plot.age <= 1) need(!pol, `plot ${i}: bean pollinated too early`);
      if (plot.age >= 3) need(!!pol, `plot ${i}: bean must be pollinated by age 3`);
      if (pol) need(pol.mode === 'self' ? pol.ticks === plot.age - 3 : pol.mode === 'controlled' && pol.ticks === plot.age - 2, `plot ${i}: bean timing`);
      need(p.observed === plot.age >= 2, `plot ${i}: bean habit observed at buds`);
    } else {
      need(plot.age <= 3, `plot ${i}: squash age`);
      if (plot.age < 2) need(plot.femalePhase === 'none' && plot.budSerial === 0 && !pol, `plot ${i}: squash before buds`);
      if (plot.age === 2) need(plot.femalePhase === 'bud' && plot.budSerial === 1 && !pol, `plot ${i}: first squash bud`);
      if (plot.age === 3) need(['open', 'withered', 'bud', 'fruit'].includes(plot.femalePhase) && plot.budSerial >= 1, `plot ${i}: squash flower`);
      need((plot.femalePhase === 'fruit') === !!pol, `plot ${i}: fruit iff pollinated`);
      if (plot.budTaped) need(['bud', 'open', 'fruit'].includes(plot.femalePhase), `plot ${i}: tape on a flower`);
      need(p.observed === (!!pol && pol.ticks >= 1), `plot ${i}: squash observed at young fruit`);
    }
    if (pol) {
      bid(pol.batchId);
      need(!pendingBatches.has(pol.batchId), `plot ${i}: duplicate pending batch`);
      pendingBatches.add(pol.batchId);
      checkDonors(pol.mode, pol.donors, p.id, `plot ${i}`);
      pol.donors.forEach(pid);
      const pseudo = { origin: 'bred', mode: pol.mode, motherId: p.id, testKind: pol.testKind, testParentId: pol.testParentId };
      checkTest(pseudo, pol.donors, `plot ${i}`);
      const seen = checkGroups(pol.groups, OFFSPRING[p.crop], `plot ${i}`);
      need(seen.size === OFFSPRING[p.crop], `plot ${i}: offspring total`);
      for (const g of pol.groups) {
        need(g.actualFatherId !== null && pol.donors.includes(g.actualFatherId), `plot ${i}: actual father in donor pool`);
        const f = byId.get(g.actualFatherId);
        need(f, `plot ${i}: pending donor retained`);
        need(f.crop === p.crop, `plot ${i}: donor crop`);
        need(derivable([g.alleleA, g.alleleB], p, f), `plot ${i}: offspring genotype from parents`);
      }
      if (pol.tutorial) need(!tutDone || p.tutorial, `plot ${i}: guided pollination`);
    }
  });
  for (const p of s.plants) need(p.retired === !living.has(p.id), `plant ${p.id}: retired iff not in a plot`);

  // ---- plants
  const seedKeys = new Set();
  for (const p of s.plants) {
    const w = `plant ${p.id}`;
    checkEvidence(p.evidence, w);
    pid(p.id); bid(p.batchId);
    [p.motherId, p.fatherId, p.testParentId, ...p.possibleFathers].forEach(pid);
    const sk = `${p.batchId}:${p.ordinal}`;
    need(!seedKeys.has(sk), `${w}: seed planted twice`);
    seedKeys.add(sk);
    need(!pendingBatches.has(p.batchId), `${w}: seed from an unharvested ear`);
    checkParentage(p, w);
    if (p.origin === 'bred') {
      checkDonors(p.mode, p.possibleFathers, p.motherId, w);
      need(p.possibleFathers.includes(p.fatherId), `${w}: actual father in declared parentage`);
      need(p.ordinal < OFFSPRING[p.crop], `${w}: ordinal range`);
      const m = byId.get(p.motherId), f = byId.get(p.fatherId);
      if (m) need(m.crop === p.crop, `${w}: mother crop`);
      if (f) need(f.crop === p.crop, `${w}: father crop`);
      need(derivable(p.genotype, m, f), `${w}: genotype from parents`);
    } else {
      need(p.fatherId === null && p.possibleFathers.length === 0 && p.odds === null, `${w}: ${p.origin} has no ancestry`);
      need(p.origin === 'gift' ? p.ordinal === 0 : p.ordinal < 6, `${w}: ordinal range`);
      if (p.origin === 'starter') need(p.genotype[0] === p.genotype[1], `${w}: starters are pure`);
      if (p.origin === 'jar') need(p.genotype[0] === 1, `${w}: jars hold dominant seeds`);
      if (p.origin !== 'starter') need(!p.tutorial, `${w}: not guided`);
    }
    checkTest(p, p.possibleFathers, w);
    need(p.possibilities & pairBit(p.genotype), `${w}: knowledge contradicts the plant`);
    if (p.odds) need(oddsBits(p.odds) === p.possibilities, `${w}: odds match possibilities`);
    need(p.observed === (p.look !== 'unobserved'), `${w}: observation flag`);
    if (p.observed) {
      need(p.look === lookOfPair(p.crop, p.genotype), `${w}: look matches plant`);
      need((p.possibilities & ~phenotypeBits(p.look) & 7) === 0, `${w}: knowledge ignores observation`);
    }
  }

  // ---- lots
  const lotKeys = new Set();
  const batchSeeds = new Map();
  for (const lot of s.lots) {
    const w = `lot ${lot.batchId}/${lot.look}`;
    bid(lot.batchId);
    [lot.motherId, lot.testParentId, ...lot.donors].forEach(pid);
    need(!lotKeys.has(`${lot.batchId}:${lot.look}`), `${w}: duplicate lot`);
    lotKeys.add(`${lot.batchId}:${lot.look}`);
    need(!pendingBatches.has(lot.batchId), `${w}: harvested and unharvested outputs coexist`);
    need(lot.groups.length >= 1, `${w}: empty lot`);
    checkParentage(lot, w);
    const limit = lot.origin === 'bred' ? OFFSPRING[lot.crop] : lot.origin === 'gift' ? 1 : 6;
    const seen = checkGroups(lot.groups, limit, w);
    const prev = batchSeeds.get(lot.batchId) || new Set();
    for (const o of seen) { need(!prev.has(o), `${w}: seed in two lots`); prev.add(o); }
    batchSeeds.set(lot.batchId, prev);
    for (const p of s.plants) if (p.batchId === lot.batchId) need(!seen.has(p.ordinal), `${w}: planted seed still on the shelf`);
    if (lot.origin === 'bred') {
      checkDonors(lot.mode, lot.donors, lot.motherId, w);
      const m = byId.get(lot.motherId);
      need(m, `${w}: mother retained`);
      need(m.crop === lot.crop, `${w}: mother crop`);
      for (const g of lot.groups) {
        need(g.actualFatherId !== null && lot.donors.includes(g.actualFatherId), `${w}: actual father in donor pool`);
        need(derivable([g.alleleA, g.alleleB], m, byId.get(g.actualFatherId)), `${w}: seed genotype from parents`);
      }
      if (lot.tutorial) need(m.tutorial, `${w}: guided lot from a guided plant`);
    } else {
      need(lot.donors.length === 0 && lot.groups.every(g => g.actualFatherId === null), `${w}: no donors`);
      need(!lot.tutorial && lot.revealed && lot.knowledge.odds === null, `${w}: ${lot.origin} lot fields`);
      if (lot.origin === 'starter') need(lot.groups.length === 1 && lot.groups[0].alleleA === lot.groups[0].alleleB, `${w}: pure starter`);
      if (lot.origin === 'jar') need(lot.groups.every(g => g.alleleA === 1), `${w}: jar seeds are dominant`);
    }
    checkTest(lot, lot.donors, w);
    if (lot.crop === CORN) {
      need(lot.look !== 'uninformative', `${w}: corn kernels are visible`);
      for (const g of lot.groups) need(lookOfPair(CORN, [g.alleleA, g.alleleB]) === lot.look, `${w}: kernel look`);
      need((lot.knowledge.possibilities & ~phenotypeBits(lot.look) & 7) === 0, `${w}: knowledge ignores kernel look`);
    } else need(lot.look === 'uninformative', `${w}: seed appearance reveals nothing`);
    for (const g of lot.groups) need(lot.knowledge.possibilities & pairBit([g.alleleA, g.alleleB]), `${w}: knowledge contradicts seeds`);
    if (lot.knowledge.odds) need(oddsBits(lot.knowledge.odds) === lot.knowledge.possibilities, `${w}: odds match possibilities`);
    need(lot.crop === CORN || s.unlocked[lot.crop - 1] || lot.origin === 'gift', `${w}: crop locked`);
  }
  for (const [b, seeds] of batchSeeds) {
    const lot = s.lots.find(l => l.batchId === b);
    if (lot.origin !== 'bred') continue;
    const planted = s.plants.filter(p => p.batchId === b).length;
    need(seeds.size + planted <= OFFSPRING[lot.crop], `batch ${b}: offspring total`);
  }

  // ---- pollen
  const pollenIds = s.pollen.map(x => x.plantId);
  need(new Set(pollenIds).size === pollenIds.length, 'pollen: one record per plant');
  for (const x of s.pollen) {
    const plot = living.get(x.plantId);
    need(x.morning === s.morning, 'pollen: collected this morning');
    need(plot && byId.get(x.plantId).crop === CORN && plot.age === 3, 'pollen: from a flowering tassel');
  }

  // ---- progress
  need(s.unlocked[0], 'corn is always unlocked');
  need(!s.unlocked[2] || s.unlocked[1], 'squash after beans');
  need(s.unlocked[2] === s.harvests[1] >= 1, 'squash unlocks with the first bean harvest');
  if (s.harvests[0] >= 2) need(s.unlocked[1], 'beans unlock after two corn harvests');
  if (!s.unlocked[1]) need(s.harvests[1] === 0, 'no bean harvests while beans are locked');
  if (s.harvests[2] > 0) need(s.unlocked[2], 'no squash harvests while squash is locked');
  const open = [true, tutDone, tutDone, s.unlocked[1], s.unlocked[2]];
  s.requests.forEach((r, i) => {
    const w = `request ${i + 1}`;
    need((r.status === 'locked') === !open[i], `${w}: availability`);
    if (i !== 0 && i !== 2) need(r.donated === 0, `${w}: donations`);
    if (i !== 1 && i !== 3) need(r.attempt === null, `${w}: attempts`);
    if (i !== 4) need(r.proof === null, `${w}: proof`);
  });
  const [r1, r2, r3, r4, r5] = s.requests;
  need((r1.status === 'complete') === (r1.donated === 12), 'request 1: complete at 12');
  need(r3.donated <= 10 && (r3.status === 'complete') === (r3.donated === 10), 'request 3: complete at 10');
  for (const [r, n] of [[r2, 2], [r4, 4]]) {
    const a = r.attempt;
    if (a) {
      bid(a.batchId); pid(a.parentId);
      need(a.recessives <= a.observed, `request ${n}: recessives within observed`);
      if (a.answer !== null) need(a.eligible && a.observed > 0 && a.answer === accurateAnswer(a), `request ${n}: accurate answer`);
    }
    need((r.status === 'complete') === (!!a && a.answer !== null), `request ${n}: complete iff answered`);
  }
  need((r5.status === 'complete') === (r5.proof !== null), 'request 5: complete iff proven');
  if (r5.proof) { pid(r5.proof.plantId); pid(r5.proof.motherId); need(r5.proof.childLook !== r5.proof.motherLook, 'request 5: colors differ'); }

  need(s.stories[0] === tutDone, 'teosinte story opens when the guide ends');
  need(s.stories[1] === (r2.status === 'complete' || r4.status === 'complete'), 'McClintock story after an interpreted experiment');
  need(s.stories[2] === s.harvests[1] >= 1, 'Carver story after the first bean harvest');
  need(s.mulchAvailable === tutDone, 'mulch is taught when the guide ends');
  if (s.tutorial === 'not-started') need(s.plants.length === 0 && s.lots.length === 0 && s.morning === 0, 'nothing before the guide');

  s.library.forEach((d, i) => {
    if (!d) return;
    const crop = Math.floor(i / 3) + 1;
    const kind = ['recessive', 'carrier', 'strong'][i % 3];
    const w = `library ${i}`;
    checkEvidence(d.evidence, w);
    pid(d.plantId);
    need(d.kind === kind && d.ownEvidence === true, `${w}: kind and own evidence`);
    need(s.unlocked[crop - 1], `${w}: crop unlocked`);
    if (kind === 'recessive') {
      need(d.look === recessiveLook(crop) && d.possibilities === aa, `${w}: recessive snapshot`);
      need(d.evidence.n === 0 && d.evidence.m === 0 && d.evidence.recessiveSeen, `${w}: recessive evidence`);
    } else {
      need(d.look === dominantLook(crop), `${w}: dominant look`);
      need(d.possibilities === (kind === 'carrier' ? Aa : DOM), `${w}: possibilities`);
      if (kind === 'strong') need(!d.evidence.recessiveSeen && isStrongEvidence(d.evidence.n, d.evidence.m), `${w}: strong evidence valid`);
    }
    need(LOOKS[crop].includes(d.look), `${w}: look for crop`);
  });

  const favKeys = new Set();
  for (const [b, look] of s.favorites) {
    const k = `${b}:${look}`;
    need(!favKeys.has(k) && lotKeys.has(k), 'favorites reference shelf lots once');
    favKeys.add(k);
  }

  if (s.security.kind === 'pin') {
    need(b64urlDecode(s.security.salt).length === 16, 'security: 16-byte salt');
    need(b64urlDecode(s.security.verifier).length === 32, 'security: 32-byte verifier');
  }

  need(s.goal === computeGoal(s), 'goal matches progress');
  const probe = { plots: s.plots, lots: s.lots, plants: s.plants };
  prune(probe);
  need(probe.plants.length === s.plants.length, 'history outside the retention policy');
  return s;
}

export function isValidState(s) {
  try { validateState(s); return true; } catch { return false; }
}
