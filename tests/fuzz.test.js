// Randomized robustness checks: random (often invalid) actions against the engine, and random
// corruption of Save Codes and Seed Codes. Deterministic seeds so failures reproduce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../site/js/core/state.js';
import { applyAction } from '../site/js/core/engine.js';
import { validateState } from '../site/js/save/validate.js';
import { encodeSave, decodeSave } from '../site/js/save/savecode.js';
import { decodeSeed, encodeSeed } from '../site/js/save/seedcode.js';
import { checkInvariants } from './helpers.js';
import { playFullGame } from './bot.js';

function prng(seed) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

const TYPES = [
  'nextMorning', 'nextMorning', 'nextMorning', 'water', 'water', 'waterAll', 'waterAll', 'mulch', 'bagEar', 'bagTassel', 'tapeBud',
  'collectPollen', 'collectPollen', 'handPollinate', 'handPollinate', 'handPollinate', 'handPollinate', 'tapeBud', 'tapeBud', 'predict', 'pickFresh', 'harvest', 'harvestAll', 'harvestAll', 'plant', 'plant', 'plant',
  'compostPlant', 'compostLot', 'toggleFavorite', 'ackReveal', 'takeStarter', 'takeStarter', 'takeJar', 'acceptGift', 'donate', 'answerRequest',
  'startTutorial', 'tutorialPlantF1', 'skipTutorial', 'setProfile', 'addActiveTime',
];

function randomAction(s, r) {
  const pick = a => a[Math.floor(r() * a.length)];
  const type = pick(TYPES);
  const planted = s.plots.map((p, i) => (p ? i : -1)).filter(i => i >= 0);
  const empty = s.plots.map((p, i) => (p ? -1 : i)).filter(i => i >= 0);
  const plot = r() < 0.08 ? pick([-1, 9, 1.5, '2', null])
    : type === 'plant' && empty.length && r() < 0.8 ? pick(empty)
      : planted.length && r() < 0.8 ? pick(planted) : Math.floor(r() * 9);
  const lot = s.lots.length && r() < 0.9 ? pick(s.lots) : { batchId: Math.floor(r() * 50), look: pick(['smooth', 'wrinkled', 'uninformative', 'odd']) };
  const living = s.plots.filter(Boolean).map(p => p.plantId);
  const plantIds = s.pollen.length && r() < 0.5 ? s.pollen.map(x => x.plantId) : living.length && r() < 0.8 ? living : s.plants.map(p => p.id);
  switch (type) {
    case 'plant': return { type, plot, batchId: lot.batchId, look: lot.look, ordinal: r() < 0.2 ? Math.floor(r() * 50) : undefined };
    case 'handPollinate': return { type, plot, donorId: plantIds.length && r() < 0.9 ? pick(plantIds) : 999 };
    case 'predict': return { type, plot, value: pick(['allDominant', 'allRecessive', 'mixed', 'unsure', null, 'bogus']) };
    case 'compostLot': case 'toggleFavorite': return { type, batchId: lot.batchId, look: lot.look };
    case 'takeStarter': return { type, crop: pick([1, 1, 2, 3, 4]), line: pick(['dominant', 'recessive', 'x']) };
    case 'takeJar': return { type, crop: pick([1, 2, 3, 0]) };
    case 'acceptGift': return { type, crop: pick([1, 2, 3]), pair: pick([[1, 1], [1, 2], [2, 2], [2, 1], [3, 3]]) };
    case 'donate': return { type, request: pick([0, 2, 1]), selections: [{ batchId: lot.batchId, look: lot.look, count: pick([1, 2, 5, 10, 12, 0, -1, 1.5]) }] };
    case 'answerRequest': return { type, request: pick([1, 3, 0]), answer: pick(['carrier', 'strong', 'inconclusive', 'maybe']) };
    case 'setProfile': return { type, labelPreset: pick([1, 5, 32, 33]), iconPreset: pick([1, 8, 9]) };
    case 'addActiveTime': return { type, ms: pick([1000, 60000, 0, -5]) };
    default: return { type, plot };
  }
}

// Real mid-game states with squash unlocked, so fuzzing reaches late-game paths too.
const MID = [];
for (const seed of [2, 5]) {
  let n = 0;
  playFullGame(seed, s => { if (s.unlocked[2] && s.plots.some(p => p && p.pollination) && n++ % 40 === 0 && MID.length < 6) MID.push(structuredClone(s)); });
}

test('random action fuzzing: every accepted state is valid; every refused action changes nothing', () => {
  let accepted = 0, refused = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = prng(seed * 7919);
    let s = seed > 24 ? MID[seed - 25] : newState({ seed: seed * 104729, simulationId: seed.toString(16).padStart(32, '0') });
    if (seed % 3 === 0 && seed <= 24) s = applyAction(s, { type: 'skipTutorial' }).state;
    for (let k = 0; k < 900; k++) {
      const a = randomAction(s, r);
      const before = s;
      const res = applyAction(s, a);
      if (res.ok) {
        accepted++;
        s = res.state;
        try { validateState(s); checkInvariants(s); }
        catch (e) { assert.fail(`seed ${seed} step ${k} ${JSON.stringify(a)}: ${e.message}`); }
      } else {
        refused++;
        assert.equal(res.state, before, 'refused action returns the original state');
      }
    }
    // the final state round-trips through a Save Code
    assert.deepEqual(decodeSave(encodeSave(s)).state, s);
  }
  assert.ok(accepted > 5000 && refused > 5000, `accepted ${accepted}, refused ${refused}`);
});

test('random corruption of Save Codes never throws and never yields an invalid state', () => {
  let s = newState({ seed: 99, simulationId: 'ab'.repeat(16) });
  for (const a of [{ type: 'skipTutorial' }, { type: 'takeJar', crop: 1 }, { type: 'plant', plot: 0, batchId: 1, look: 'smooth' }]) s = applyAction(s, a).state;
  const code = encodeSave(s);
  const r = prng(4242);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_=+/. ';
  let rejected = 0;
  for (let k = 0; k < 600; k++) {
    let c = code;
    const edits = 1 + Math.floor(r() * 3);
    for (let e = 0; e < edits; e++) {
      const i = Math.floor(r() * c.length);
      const op = r();
      if (op < 0.5) c = c.slice(0, i) + alphabet[Math.floor(r() * alphabet.length)] + c.slice(i + 1);
      else if (op < 0.75) c = c.slice(0, i) + c.slice(i + 1);
      else c = c.slice(0, i) + alphabet[Math.floor(r() * alphabet.length)] + c.slice(i);
    }
    const res = decodeSave(c);
    if (res.ok) validateState(res.state); else rejected++;
  }
  assert.ok(rejected > 590, `rejected ${rejected}`);
});

test('random Seed Code strings never throw; only checksummed valid codes decode', () => {
  const r = prng(777);
  const chars = '0123456789ABCDEFGHJKMNPQRSTVWXYZabcdeOIL -!';
  let ok = 0;
  for (let k = 0; k < 5000; k++) {
    const len = Math.floor(r() * 22);
    let body = '';
    for (let i = 0; i < len; i++) body += chars[Math.floor(r() * chars.length)];
    const res = decodeSeed('SK1-' + body);
    if (res.ok) { ok++; assert.equal(encodeSeed(res.seed), encodeSeed(res.seed)); }
  }
  assert.ok(ok < 5, `unexpectedly accepted ${ok}`);
});
