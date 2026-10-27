import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, checkInvariants, eventsOf } from './helpers.js';
import { lotSize, accurateAnswer } from '../site/js/core/engine.js';

const bred = (g, look) => g.s.lots.filter(l => l.crop === 1 && l.look === look && l.origin === 'bred');

test('request 1: explicit cumulative donation of 12 smooth kernels, validated atomically', () => {
  const g = Game.tutorialDone();
  const [s1, s2] = bred(g, 'smooth');
  const w = bred(g, 'wrinkled')[0];
  const before = structuredClone(g.s);
  const bad = [
    [{ batchId: w.batchId, look: 'wrinkled', count: 2 }],
    [{ batchId: s1.batchId, look: 'smooth', count: 0 }],
    [{ batchId: s1.batchId, look: 'smooth', count: 1.5 }],
    [{ batchId: s1.batchId, look: 'smooth', count: 13 }],
    [{ batchId: s1.batchId, look: 'smooth', count: 5 }, { batchId: 999, look: 'smooth', count: 1 }],
    [{ batchId: s1.batchId, look: 'smooth', count: 5 }, { batchId: w.batchId, look: 'wrinkled', count: 1 }],
    [{ batchId: s1.batchId, look: 'smooth', count: lotSize(s1) }, { batchId: s1.batchId, look: 'smooth', count: 1 }],
  ];
  for (const selections of bad) {
    const r = g.try('donate', { request: 0, selections });
    assert.equal(r.ok, false, JSON.stringify(selections));
  }
  assert.deepEqual(g.s, before, 'nothing consumed by rejected donations');
  const starter = g.starter(1, 'dominant');
  assert.equal(g.try('donate', { request: 0, selections: [{ batchId: starter, look: 'smooth', count: 2 }] }).code, 'wrong-material');
  const n1 = lotSize(g.lot(s1.batchId, 'smooth'));
  g.act('donate', { request: 0, selections: [{ batchId: s1.batchId, look: 'smooth', count: 7 }] });
  assert.equal(lotSize(g.lot(s1.batchId, 'smooth')), n1 - 7);
  assert.equal(g.s.requests[0].donated, 7);
  assert.equal(g.try('donate', { request: 0, selections: [{ batchId: s2.batchId, look: 'smooth', count: 6 }] }).code, 'excess', 'no truncation');
  const r = g.act('donate', { request: 0, selections: [{ batchId: s1.batchId, look: 'smooth', count: 2 }, { batchId: s2.batchId, look: 'smooth', count: 3 }] });
  assert.equal(r.donated, 12);
  assert.equal(g.s.requests[0].status, 'complete');
  assert.equal(g.try('donate', { request: 0, selections: [{ batchId: s2.batchId, look: 'smooth', count: 1 }] }).code, 'unavailable');
  checkInvariants(g.s);
});

test('request 3: ten wrinkled kernels; locked before the tutorial ends', () => {
  const g = Game.fresh();
  assert.equal(g.s.requests[2].status, 'locked');
  const t = Game.tutorialDone();
  const w = bred(t, 'wrinkled');
  assert.equal(t.try('donate', { request: 2, selections: [{ batchId: w[0].batchId, look: 'wrinkled', count: 11 }] }).code, 'excess');
  t.act('donate', { request: 2, selections: [{ batchId: w[0].batchId, look: 'wrinkled', count: 4 }, { batchId: w[1].batchId, look: 'wrinkled', count: 6 }] });
  assert.equal(t.s.requests[2].status, 'complete');
  assert.equal(t.s.requests[2].donated, 10);
  assert.equal(t.try('donate', { request: 1, selections: [{ batchId: w[0].batchId, look: 'wrinkled', count: 1 }] }).code, 'bad-request');
});

function selfCornAt(g, plot) {
  g.days(2);
  g.act('bagEar', { plot }); g.act('bagTassel', { plot });
  g.day();
  g.act('collectPollen', { plot });
  g.act('handPollinate', { plot, donorId: g.plantAt(plot).id });
}

test("request 2: Ellie's bet needs an initially unresolved parent and an accurate interpretation", () => {
  const g = Game.skipped(8080);
  // Known parent (Field starter by label): attempt recorded but ineligible
  const field = g.starter(1, 'dominant');
  g.act('plant', { plot: 0, batchId: field, look: 'smooth' });
  selfCornAt(g, 0);
  assert.equal(g.s.requests[1].attempt.eligible, false);
  g.days(2);
  g.act('harvest', { plot: 0 });
  assert.equal(g.try('answerRequest', { request: 1, answer: 'strong' }).code, 'ineligible');
  // Unresolved jar kernel: eligible attempt replaces the ineligible one
  const jar = g.act('takeJar', { crop: 1 }).batchId;
  const id = g.act('plant', { plot: 0, batchId: jar, look: 'smooth' }).plantId;
  selfCornAt(g, 0);
  const a = g.s.requests[1].attempt;
  assert.equal(a.eligible, true);
  assert.equal(a.parentId, id);
  assert.equal(a.kind, 'self');
  assert.equal(g.try('answerRequest', { request: 1, answer: 'inconclusive' }).error, "We don't know yet. Another cross can tell us more.");
  g.days(2);
  const h = g.act('harvest', { plot: 0 });
  const att = g.s.requests[1].attempt;
  assert.equal(att.observed, 48);
  assert.equal(att.recessives, h.wrinkled);
  const right = accurateAnswer(att);
  assert.equal(right, h.wrinkled > 0 ? 'carrier' : 'strong');
  const wrong = right === 'carrier' ? 'strong' : 'carrier';
  assert.equal(g.try('answerRequest', { request: 1, answer: wrong }).code, 'inaccurate');
  assert.equal(g.s.requests[1].status, 'available');
  // Later discovery (the parent may now be a Known carrier) doesn't invalidate the recorded eligibility
  if (h.wrinkled > 0) assert.equal(g.plant(id).possibilities, 2);
  assert.equal(att.eligible, true);
  const r = g.act('answerRequest', { request: 1, answer: right });
  assert.equal(g.s.requests[1].status, 'complete');
  assert.equal(g.s.requests[1].attempt.answer, right);
  assert.equal(g.s.stories[1], true, 'McClintock card opens after the first valid interpreted experiment');
  if (right === 'strong') assert.equal(r.message, 'Strong evidence, not proof.');
  checkInvariants(g.s);
});

test("request 4: Lupe's lost label accepts an accurate inconclusive answer from a jar-bean test", () => {
  const g = Game.tutorialDone(9191);
  assert.equal(g.s.unlocked[1], true, 'beans unlocked by the revealed recessive kernels');
  assert.equal(g.s.requests[3].status, 'available');
  let jar, ord;
  for (;;) {
    jar = g.act('takeJar', { crop: 2 }).batchId;
    const grp = g.lot(jar, 'uninformative').groups.find(x => x.alleleB === 1);
    if (grp) { ord = grp.ordinals[0]; break; }
    g.act('compostLot', { batchId: jar, look: 'uninformative' });
  }
  const mom = g.act('plant', { plot: 0, batchId: jar, look: 'uninformative', ordinal: ord }).plantId;
  const det = g.starter(2, 'recessive');
  const dad = g.act('plant', { plot: 1, batchId: det, look: 'uninformative' }).plantId;
  g.days(2);
  g.act('handPollinate', { plot: 0, donorId: dad });
  const a = g.s.requests[3].attempt;
  assert.equal(a.eligible, true);
  assert.equal(a.parentId, mom);
  assert.equal(a.kind, 'testcross');
  g.days(3);
  const batch = g.act('harvest', { plot: 0 }).batchId;
  assert.equal(g.s.unlocked[2], true, 'squash unlocks after the first bean seed harvest');
  assert.equal(g.s.stories[2], true, 'Carver card opens after the first bean seed harvest');
  assert.equal(g.s.requests[4].status, 'available');
  g.act('compostPlant', { plot: 1 });
  g.act('plant', { plot: 0, batchId: batch, look: 'uninformative' });
  g.days(2);
  assert.equal(g.s.requests[3].attempt.observed, 1, 'offspring observed at buds');
  assert.equal(g.try('answerRequest', { request: 3, answer: 'strong' }).code, 'inaccurate');
  const r = g.act('answerRequest', { request: 3, answer: 'inconclusive' });
  assert.equal(r.message, "That's an honest result. Your experiment counts.");
  assert.equal(g.s.requests[3].status, 'complete');
  checkInvariants(g.s);
});

test('request 5: same-color offspring does not count; color change does', () => {
  const g = Game.skipped(5);
  g.s.unlocked = [true, true, true];
  g.s.requests[4].status = 'available';
  const d = g.starter(3, 'dominant');
  g.act('plant', { plot: 0, batchId: d, look: 'uninformative' });
  g.days(3); // open-pollinated by itself
  g.days(3);
  const batch = g.act('harvest', { plot: 0 }).batchId;
  g.act('plant', { plot: 0, batchId: batch, look: 'uninformative' });
  g.days(4);
  assert.equal(g.plantAt(0).look, 'dark');
  assert.equal(g.s.requests[4].status, 'available', 'dark from dark is no surprise');
});

test('beans unlock after two corn seed harvests even without a recessive kernel', () => {
  const g = Game.skipped(1);
  for (let k = 0; k < 2; k++) {
    const b = g.starter(1, 'dominant');
    g.act('plant', { plot: 0, batchId: b, look: 'smooth' });
    g.days(5);
    const h = g.act('harvest', { plot: 0 });
    assert.equal(h.wrinkled, 0);
    assert.equal(g.s.unlocked[1], k === 1);
  }
  assert.equal(g.s.requests[3].status, 'available');
  assert.equal(g.s.requests[4].status, 'locked');
  assert.ok(eventsOf(g, 'unlock').some(e => e.crop === 2));
});

test('goal follows the first open request, then optional Library pages', () => {
  const g = Game.fresh();
  assert.equal(g.s.goal, 'tutorial');
  g.act('skipTutorial');
  assert.equal(g.s.goal, 'request1');
  g.s.requests.forEach(r => { r.status = 'complete'; });
  g.act('setProfile', { labelPreset: 3, iconPreset: 2 });
  assert.equal(g.s.goal, 'libraryCorn');
  assert.ok(eventsOf(g, 'all-requests-complete').length === 0, 'test-forced completion emits no gameplay event');
});
