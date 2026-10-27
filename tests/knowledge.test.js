import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants } from './helpers.js';
import { previewCross, lotSize } from '../site/js/core/engine.js';
import {
  AA, Aa, aa, DOM, ALL, childBits, constrainParent, enumerateOdds, reduceOdds, conditionOdds, isStrongEvidence,
  LEARN_OFFSPRING, LEARN_CONTROLLED,
} from '../site/js/core/model.js';

// ---- pure model checks

test('bounded evidence arithmetic matches exact math and handles maximum counters', () => {
  for (let n = 0; n < 30; n++) for (let m = 0; m < 40; m++) {
    assert.equal(isStrongEvidence(n, m), 2000n * 3n ** BigInt(m) < 2n ** BigInt(n + 2 * m));
  }
  assert.equal(isStrongEvidence(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER), true);
  assert.equal(isStrongEvidence(-1, 27), false);
  assert.equal(isStrongEvidence(11, Infinity), false);
});

test('model: odds enumeration and reduction match the specified examples', () => {
  assert.deepEqual(conditionOdds(reduceOdds(enumerateOdds(Aa, [Aa])), DOM), [1, 2, 0, 3]);
  const nine = [Aa, aa, aa, aa, aa, aa, aa, aa, aa];
  assert.deepEqual(reduceOdds(enumerateOdds(Aa, nine)), [1, 18, 17, 36]);
  assert.deepEqual(conditionOdds(reduceOdds(enumerateOdds(Aa, nine)), DOM), [1, 18, 0, 19]);
  assert.deepEqual(reduceOdds(enumerateOdds(aa, [AA])), [0, 1, 0, 1]);
});

test('model: strong evidence is strictly below 1/2000', () => {
  assert.equal(isStrongEvidence(11, 0), true);
  assert.equal(isStrongEvidence(10, 0), false);
  assert.equal(isStrongEvidence(0, 27), true);
  assert.equal(isStrongEvidence(0, 26), false);
  assert.equal(isStrongEvidence(0, 0), false);
  assert.equal(isStrongEvidence(5, 13), false); // 2000*3^13 > 2^31
  assert.equal(isStrongEvidence(6, 13), true); // 2000*3^13 < 2^32
});

test('model: parent constraints need an established dominant allele before carrier status', () => {
  assert.equal(constrainParent(DOM, 'self', aa), Aa, 'dominant-looking parent with a recessive selfed child is a carrier');
  assert.equal(constrainParent(ALL, 'self', aa), Aa | aa, 'unobserved parent: only a recessive contribution is established');
  assert.equal(constrainParent(ALL, aa, DOM), AA | Aa, 'dominant child from a known-recessive partner');
  assert.equal(constrainParent(DOM, ALL, aa), Aa);
  assert.equal(childBits(Aa, aa), Aa | aa);
});

// ---- engine scenarios

// Builds a Known carrier corn plant (Sweet x Field by hand) and returns its F1 lot batch id.
function makeF1(g) {
  const s = g.starter(1, 'recessive'), f = g.starter(1, 'dominant');
  g.act('plant', { plot: 0, batchId: s, look: 'wrinkled' });
  const field = g.act('plant', { plot: 1, batchId: f, look: 'smooth' }).plantId;
  g.days(2);
  g.act('bagEar', { plot: 0 }); g.act('bagTassel', { plot: 1 }); g.act('bagEar', { plot: 1 });
  g.day();
  g.act('collectPollen', { plot: 1 });
  g.act('handPollinate', { plot: 0, donorId: field });
  g.days(2);
  const batch = g.act('harvest', { plot: 0 }).batchId;
  g.act('compostPlant', { plot: 1 });
  return batch;
}

function selfCorn(g, plot) {
  g.days(2);
  g.act('bagEar', { plot }); g.act('bagTassel', { plot });
  g.day();
  g.act('collectPollen', { plot });
  g.act('handPollinate', { plot, donorId: g.plantAt(plot).id });
  g.days(2);
  return g.act('harvest', { plot });
}

test('F1 from labeled parents is Known by parentage; its self gives [1,2,0,3] smooth odds', () => {
  const g = Game.skipped(606);
  const f1 = makeF1(g);
  const lot = g.lot(f1, 'smooth');
  assert.equal(lot.knowledge.possibilities, Aa);
  assert.deepEqual(lot.knowledge.odds, [0, 1, 0, 1]);
  assert.equal(g.s.library.filter(Boolean).length, 0, 'starter labels alone earn no pages');
  g.act('plant', { plot: 0, batchId: f1, look: 'smooth' });
  const h = selfCorn(g, 0);
  assert.deepEqual(g.lot(h.batchId, 'smooth').knowledge.odds, [1, 2, 0, 3]);
  assert.equal(g.lot(h.batchId, 'smooth').knowledge.possibilities, DOM);
  assert.deepEqual(g.lot(h.batchId, 'wrinkled').knowledge.odds, [0, 0, 1, 1]);
  assert.equal(g.s.library[0].kind, 'recessive', 'recessive observation page');
  assert.equal(g.s.library[1], null, 'already-Known carrier earns no carrier discovery');
  checkInvariants(g.s);
});

test('open pollination with nine Known donors: preview [1,18,17,36], smooth lot [1,18,0,19]', () => {
  const g = Game.skipped(707);
  const f1 = makeF1(g);
  const s1 = g.starter(1, 'recessive'), s2 = g.starter(1, 'recessive');
  const sweets = [];
  for (let i = 1; i <= 8; i++) sweets.push(g.act('plant', { plot: i, batchId: i <= 6 ? s1 : s2, look: 'wrinkled' }).plantId);
  // bring the eight Sweet donors to flowering with bagged ears and open tassels
  for (let guard = 0; guard < 10 && sweets.some((_, k) => g.plot(k + 1).age < 2); guard++) {
    for (let i = 1; i <= 8; i++) if (g.plot(i).age < 2 && g.s.waterUsed < 6) g.act('water', { plot: i });
    g.act('nextMorning');
  }
  for (let i = 1; i <= 8; i++) g.act('bagEar', { plot: i });
  for (let guard = 0; guard < 10 && sweets.some((_, k) => g.plot(k + 1).age < 3); guard++) {
    for (let i = 1; i <= 8; i++) if (g.plot(i).age < 3 && g.s.waterUsed < 6) g.act('water', { plot: i });
    g.act('nextMorning');
  }
  const mom = g.act('plant', { plot: 0, batchId: f1, look: 'smooth' }).plantId;
  const preview = previewCross(g.s, mom, [mom, ...sweets]);
  assert.equal(preview.exact, true);
  assert.deepEqual(preview.odds, [1, 18, 17, 36]);
  for (let k = 0; k < 3; k++) { g.act('water', { plot: 0 }); g.act('nextMorning'); }
  const pol = g.plot(0).pollination;
  assert.equal(pol.mode, 'open');
  assert.deepEqual(pol.donors, [mom, ...sweets].sort((a, b) => a - b));
  g.act('water', { plot: 0 }); g.act('nextMorning');
  g.act('water', { plot: 0 }); g.act('nextMorning');
  const h = g.act('harvest', { plot: 0 });
  assert.deepEqual(g.lot(h.batchId, 'smooth').knowledge.odds, [1, 18, 0, 19]);
  checkInvariants(g.s);
});

test('open pollination establishes the mother as carrier without leaking the actual father', () => {
  // seed chosen so that the corn jar holds at least two carriers
  for (let seed = 1; seed < 200; seed++) {
    const g = Game.skipped(seed);
    const { batchId } = g.act('takeJar', { crop: 1 });
    const lot = g.lot(batchId, 'smooth');
    const carriers = lot.groups.filter(x => x.alleleB === 2).flatMap(x => x.ordinals);
    if (carriers.length < 2) continue;
    const a = g.act('plant', { plot: 0, batchId, look: 'smooth', ordinal: carriers[0] }).plantId;
    const b = g.act('plant', { plot: 1, batchId, look: 'smooth', ordinal: carriers[1] }).plantId;
    g.days(3);
    const pol = g.plot(0).pollination;
    assert.deepEqual(pol.donors, [a, b]);
    g.days(2);
    const h = g.act('harvest', { plot: 0 });
    if (h.wrinkled === 0) continue;
    assert.equal(g.plant(a).possibilities, Aa, 'mother proven carrier');
    assert.ok(g.plant(a).learnedBy & LEARN_OFFSPRING);
    assert.ok(!(g.plant(a).learnedBy & LEARN_CONTROLLED), 'open pollination is not a controlled test');
    assert.equal(g.plant(b).possibilities, DOM, "possible father's knowledge unchanged");
    assert.deepEqual(g.plant(a).evidence, { n: 0, m: 0, recessiveSeen: false }, 'open results never count as test evidence');
    assert.equal(g.s.library[1].kind, 'carrier');
    assert.equal(g.lot(h.batchId, 'smooth').knowledge.odds, null, 'unresolved donor: no exact odds');
    checkInvariants(g.s);
    return;
  }
  assert.fail('no suitable seed found');
});

test('controlled self of an unresolved plant: carrier or strong evidence, never pooled', () => {
  let sawCarrier = false, sawStrong = false;
  for (let seed = 1; seed < 60 && !(sawCarrier && sawStrong); seed++) {
    const g = Game.skipped(seed);
    const { batchId } = g.act('takeJar', { crop: 1 });
    const id = g.act('plant', { plot: 0, batchId, look: 'smooth' }).plantId;
    const other = g.act('plant', { plot: 1, batchId, look: 'smooth' }).plantId;
    selfCorn(g, 0);
    const p = g.plant(id);
    if (p.genotype[1] === 2) {
      assert.equal(p.possibilities, Aa);
      assert.equal(p.evidence.recessiveSeen, true);
      assert.equal(g.s.library[1].plantId, id);
      sawCarrier = true;
    } else {
      assert.equal(p.possibilities, DOM, 'strong evidence retains uncertainty');
      assert.deepEqual(p.evidence, { n: 0, m: 48, recessiveSeen: false });
      assert.equal(g.s.library[2].kind, 'strong');
      assert.equal(g.s.library[2].plantId, id);
      sawStrong = true;
    }
    assert.deepEqual(g.plant(other).evidence, { n: 0, m: 0, recessiveSeen: false }, 'no pooling across parents');
    checkInvariants(g.s);
  }
  assert.ok(sawCarrier && sawStrong);
});

test('bean test cross: strong evidence at exactly 11 observed offspring, each counted once', () => {
  const g = Game.skipped(1234);
  g.s.unlocked = [true, true, true];
  let jar, aaOrdinal;
  for (;;) {
    jar = g.act('takeJar', { crop: 2 }).batchId;
    const grp = g.lot(jar, 'uninformative').groups.find(x => x.alleleB === 1);
    if (grp) { aaOrdinal = grp.ordinals[0]; break; }
    g.act('compostLot', { batchId: jar, look: 'uninformative' });
  }
  const mom = g.act('plant', { plot: 0, batchId: jar, look: 'uninformative', ordinal: aaOrdinal }).plantId;
  assert.equal(g.plant(mom).possibilities, ALL, 'unobserved jar bean keeps all three possibilities');
  const det = g.starter(2, 'recessive');
  const dad = g.act('plant', { plot: 1, batchId: det, look: 'uninformative' }).plantId;
  g.days(2);
  assert.equal(g.plant(mom).possibilities, DOM);
  g.act('handPollinate', { plot: 0, donorId: dad });
  assert.equal(g.plot(0).pollination.testKind, 'testcross');
  assert.equal(g.plot(0).pollination.testParentId, mom);
  g.days(3);
  const batch = g.act('harvest', { plot: 0 }).batchId;
  g.act('compostPlant', { plot: 1 });
  // Grow 10 offspring to buds: 10 observations, no strong page yet.
  const kids = [];
  const grow = n => {
    for (let i = 0; i < n; i++) kids.push(g.act('plant', { plot: i, batchId: batch, look: 'uninformative' }).plantId);
    g.days(2);
    for (let i = 0; i < n; i++) g.act('compostPlant', { plot: i });
  };
  grow(5); grow(5);
  assert.equal(g.plant(mom).evidence.n, 10);
  assert.equal(g.s.library[5], null);
  g.days(3); // extra mornings never recount
  assert.equal(g.plant(mom).evidence.n, 10);
  grow(1);
  assert.equal(g.plant(mom).evidence.n, 11);
  assert.equal(g.s.library[5].kind, 'strong');
  assert.equal(g.s.library[5].possibilities, DOM);
  assert.deepEqual(g.s.library[5].evidence, { n: 11, m: 0, recessiveSeen: false });
  assert.equal(lotSize(g.lot(batch, 'uninformative')), 1);
  checkInvariants(g.s);
});

test('gift knowledge: visible corn look only; bean and squash gifts keep all three possibilities', () => {
  const g = Game.skipped();
  const cases = [[1, [2, 2], aa, 'wrinkled'], [1, [1, 2], DOM, 'smooth'], [2, [2, 2], ALL, 'uninformative'], [3, [1, 1], ALL, 'uninformative']];
  for (const [crop, pair, poss, look] of cases) {
    const r = g.act('acceptGift', { crop, pair });
    const lot = g.lot(r.batchId, look);
    assert.equal(lot.knowledge.possibilities, poss);
    assert.equal(lot.origin, 'gift');
    assert.equal(lot.motherId, null);
    assert.deepEqual(lot.donors, []);
    assert.equal(lot.testKind, 'none');
    assert.equal(lotSize(lot), 1);
  }
  assert.equal(g.try('acceptGift', { crop: 1, pair: [2, 1] }).code, 'bad-pair');
  assert.equal(g.s.library.filter(Boolean).length, 0);
  checkInvariants(g.s);
});

test('Punnett preview shows possibilities only when a parent is unresolved', () => {
  const g = Game.skipped(88);
  const { batchId } = g.act('takeJar', { crop: 1 });
  const a = g.act('plant', { plot: 0, batchId, look: 'smooth' }).plantId;
  const sw = g.starter(1, 'recessive');
  const b = g.act('plant', { plot: 1, batchId: sw, look: 'wrinkled' }).plantId;
  const p = previewCross(g.s, b, [a]);
  assert.equal(p.exact, false);
  assert.equal(p.odds, null);
  assert.equal(p.possibilities, Aa | aa);
  const q = previewCross(g.s, b, [b]);
  assert.deepEqual(q.odds, [0, 0, 1, 1]);
});
