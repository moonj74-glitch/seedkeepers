// Older saves: profiles and Save Codes written by the first playable build (a218333, Oct 26),
// before the separate PIN policy existed. The fixture was produced by that commit's own
// storage/savecode code from synthetic scripted games (tests/fixtures/make-old-saves.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { FakeStorage, FakeLocks, fakeChannels, seededBytes, manualTimers } from './fakes.js';
import { GameSession, MESSAGES } from '../site/js/runtime/session.js';
import { readSlotAt, slotKey, listProfiles, readIndex } from '../site/js/save/storage.js';
import { decodeSave, encodeSave } from '../site/js/save/savecode.js';
import { readSecurityPolicy, writeSecurityPolicy, POLICY_ERROR } from '../site/js/save/security-policy.js';

const FIX = JSON.parse(readFileSync(new URL('./fixtures/pre-policy-saves-a218333.json', import.meta.url), 'utf8'));
const { ids: IDS, codes: CODES } = FIX;

function oldStorage() {
  const st = new FakeStorage();
  for (const [k, v] of Object.entries(FIX.storage)) st.setItem(k, v);
  return st;
}
let seed = 900;
function env(storage = oldStorage(), extra = {}) {
  const timers = manualTimers();
  const locks = new FakeLocks();
  const make = (more = {}) => new GameSession({
    storage, locks, channels: fakeChannels(), now: () => 1767000000000, randomBytes: seededBytes(seed++),
    cryptoImpl: webcrypto, setTimer: timers.setTimer, clearTimer: timers.clearTimer, reloadGraceMs: 0, ...extra, ...more,
  });
  return { storage, timers, locks, make };
}
const summary = s => ({
  morning: s.morning, harvests: s.harvests, unlocked: s.unlocked, tutorial: s.tutorial, goal: s.goal,
  requests: s.requests.map(r => r.status), library: s.library.map(Boolean), stories: s.stories,
  plants: s.plants.length, lots: s.lots.length, favorites: s.favorites.length, profile: s.profile, security: s.security.kind,
});

test('old fixture really is pre-policy: no PIN policy keys and no policy marker on any slot', () => {
  const st = oldStorage();
  for (const id of Object.values(IDS)) {
    assert.equal(readSecurityPolicy(st, id).status, 'missing');
    for (const kind of ['current', 'previous', 'session']) {
      const r = readSlotAt(st, id, kind);
      assert.equal(r.status, 'ok', `${id} ${kind}`);
      assert.equal(Object.hasOwn(r.slot, 'policyRequired'), false);
    }
  }
});

test('old Save Codes decode in the current build and re-encode byte for byte (nothing dropped)', () => {
  for (const [name, code] of Object.entries(CODES)) {
    const r = decodeSave(code);
    assert.equal(r.ok, true, `${name}: ${r.error}`);
    assert.equal(encodeSave(r.state), code, `${name} round trip`);
  }
  const full = decodeSave(CODES.full).state;
  assert.deepEqual(full.requests.map(r => r.status), Array(5).fill('complete'));
  assert.equal(full.library.filter(Boolean).length, 9);
  const tut = decodeSave(CODES.tutorial).state;
  assert.deepEqual(tut.profile.settings, { music: 30, effects: 55, text: 150, reducedMotion: true, colorblind: true, readAloud: false, gardenView: 'list' });
  assert.equal(decodeSave(CODES.pin).state.security.kind, 'pin');
});

test('old profiles are listed with their progress before anything is opened', () => {
  const st = oldStorage();
  assert.deepEqual(readIndex(st).ids, Object.values(IDS).sort());
  const list = listProfiles(st);
  assert.equal(list.indexStatus, 'ok');
  const byId = Object.fromEntries(list.profiles.map(p => [p.id, p]));
  assert.equal(byId[IDS.full].requestsDone, 5);
  assert.equal(byId[IDS.tutorial].labelPreset, 7);
  assert.equal(byId[IDS.pin].protected, true);
  for (const p of list.profiles) assert.equal(p.listed, true);
});

test('opening an old profile upgrades it in place without losing progress, settings or older copies', async () => {
  for (const name of ['tutorial', 'full']) {
    const { storage, make } = env();
    const id = IDS[name];
    const before = readSlotAt(storage, id, 'current').state;
    const prevBefore = storage.getItem(slotKey(id, 'previous'));
    const s = make();
    const r = await s.openProfile(id);
    assert.equal(r.ok, true, r.error);
    assert.equal(r.mode, 'persistent');
    assert.equal(s.locked, false);
    assert.deepEqual(s.state, before);
    // policy initialized from the save, current rewritten with the marker
    const pol = readSecurityPolicy(storage, id);
    assert.equal(pol.status, 'ok');
    assert.deepEqual(pol.security, { kind: 'none' });
    const cur = readSlotAt(storage, id, 'current');
    assert.equal(cur.slot.policyRequired, true);
    assert.deepEqual(cur.state, before);
    assert.equal(cur.slot.localRevision, 3);
    // the older rotated copy stays readable (not rotated again inside ten active minutes)
    assert.equal(storage.getItem(slotKey(id, 'previous')), prevBefore);
    s.close();
    // a later visit opens the upgraded profile the same way
    const again = make();
    assert.equal((await again.openProfile(id)).ok, true);
    assert.deepEqual(summary(again.state), summary(before));
    assert.equal(again.dirty, false);
    again.close();
  }
});

test('old PIN profile keeps its PIN after the upgrade', async () => {
  const { storage, make } = env();
  const s = make();
  const r = await s.openProfile(IDS.pin);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.needsPin, true);
  assert.equal(s.exportSaveCode().ok, false);
  const pol = readSecurityPolicy(storage, IDS.pin);
  assert.deepEqual(pol.security, decodeSave(CODES.pin).state.security);
  assert.equal((await s.unlock('1111')).ok, false);
  assert.equal((await s.unlock('2468')).ok, true);
  assert.equal(s.exportSaveCode().code, CODES.pin);
  s.close();
});

test('old profile can still play and save after the upgrade', async () => {
  const { storage, make } = env();
  const s = make();
  await s.openProfile(IDS.tutorial);
  const m = s.state.morning;
  assert.equal(s.dispatch(s.gesture(), { type: 'nextMorning' }).ok, true);
  assert.equal(s.flush().status, 'verified');
  assert.equal(readSlotAt(storage, IDS.tutorial, 'current').state.morning, m + 1);
  s.close();
});

test('old Save Codes restore into a fresh browser as new profiles, PIN and all', async () => {
  for (const name of ['tutorial', 'mid', 'full', 'pin']) {
    const { storage, make } = env(new FakeStorage());
    const s = make();
    const prep = s.prepareImport(CODES[name]);
    assert.equal(prep.ok, true, prep.error);
    const c = prep.candidate;
    if (c.protected) {
      assert.equal(s.preview(c).ok, false);
      assert.equal((await s.unlockCandidate(c, '0000')).ok, false);
      assert.equal((await s.unlockCandidate(c, '2468')).ok, true);
    }
    assert.equal(s.preview(c).ok, true);
    const r = await s.commitImport(s.confirmToken(c, 'new'), c);
    assert.equal(r.ok, true, r.error);
    assert.equal(s.exportSaveCode().code, CODES[name], `${name}: backup -> restore -> backup`);
    const id = s.profileId;
    s.close();
    // restart: reopen from storage alone
    const back = make();
    assert.equal((await back.openProfile(id)).ok, true);
    if (name === 'pin') assert.equal((await back.unlock('2468')).ok, true);
    assert.equal(back.exportSaveCode().code, CODES[name]);
    assert.equal(readSlotAt(storage, id, 'current').slot.policyRequired, true);
    back.close();
  }
});

test('old Save Code restored over an upgraded old profile keeps the destination PIN rules', async () => {
  const { make } = env();
  const s = make();
  await s.openProfile(IDS.pin);
  await s.unlock('2468');
  const c = s.prepareImport(CODES.full).candidate;
  const confirm = s.confirmToken(c, 'current');
  assert.equal((await s.commitImport(confirm, c, { currentPin: '9999' })).ok, false);
  const r = await s.commitImport(confirm, c, { currentPin: '2468' });
  assert.equal(r.ok, true, r.error);
  assert.equal(s.state.security.kind, 'pin');
  assert.equal(s.state.requests.filter(x => x.status === 'complete').length, 5);
  s.close();
});

test('a failed policy write during the upgrade leaves the old save untouched and a later visit can still open it', async () => {
  const { storage, make } = env();
  const id = IDS.full;
  const before = storage.getItem(slotKey(id, 'current'));
  storage.failSet = k => k === slotKey(id, 'security-b');
  const s = make();
  const r = await s.openProfile(id);
  assert.equal(r.ok, false);
  assert.equal(r.error, POLICY_ERROR);
  assert.equal(storage.getItem(slotKey(id, 'current')), before, 'old save untouched');
  s.close();
  storage.failSet = null;
  const later = make();
  const r2 = await later.openProfile(id);
  assert.equal(r2.ok, true, r2.error);
  assert.deepEqual(later.state, readSlotAt(storage, id, 'current').state);
  assert.equal(readSlotAt(storage, id, 'current').slot.policyRequired, true);
  later.close();
});

test('first-policy write that does not land is rolled back to no policy; a refused change leaves the policy before it in force, or fails closed', () => {
  const id = IDS.tutorial;
  for (const inject of [st => { st.failSet = k => k === slotKey(id, 'security-b'); }, st => { st.garbleSet = k => (k === slotKey(id, 'security-b') ? 'x' : undefined); }]) {
    const st = oldStorage();
    inject(st);
    assert.equal(writeSecurityPolicy(st, id, { kind: 'none' }, { initialize: true }).ok, false);
    assert.equal(readSecurityPolicy(st, id).status, 'missing');
    st.failSet = null; st.garbleSet = null;
    assert.equal(writeSecurityPolicy(st, id, { kind: 'none' }, { initialize: true }).ok, true);
    // a change that does not fully land is refused, and the policy before it stays in force
    const before = readSecurityPolicy(st, id).text;
    st.failSet = k => k === slotKey(id, 'security-b');
    const refused = writeSecurityPolicy(st, id, { kind: 'none' });
    assert.equal(refused.ok, false); assert.equal(refused.kept, true);
    assert.equal(readSecurityPolicy(st, id).text, before);
    // if even that cannot be put back, nothing opens
    st.failSet = (k, v) => k === slotKey(id, 'security-b') || v === before;
    assert.equal(writeSecurityPolicy(st, id, { kind: 'none' }).ok, false);
    assert.equal(readSecurityPolicy(st, id).status, 'blocked');
    assert.notEqual(st.getItem(slotKey(id, 'security-a')), null);
  }
});

test('old profile in a second tab: read-only until the owner tab has upgraded it', async () => {
  const { make } = env();
  const owner = make();
  assert.equal((await owner.openProfile(IDS.tutorial)).ok, true);
  const peer = make();
  const r = await peer.openProfile(IDS.tutorial);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.mode, 'readonly');
  assert.equal(peer.notice, MESSAGES.readOnly);
  owner.close(); peer.close();
});

test('old profile with an unreadable latest copy: recovery is refused and every copy is left untouched (current behavior)', async () => {
  // Pre-policy profiles have no PIN policy, and recovery never infers one from old copies.
  // The readable previous/session copies stay in storage but cannot be recovered in-game.
  const { storage, make } = env();
  const id = IDS.full;
  storage.setItem(slotKey(id, 'current'), '{"broken":');
  const snapshot = new Map(storage.map);
  const s = make();
  const r = await s.openProfile(id);
  assert.equal(r.ok, false);
  assert.equal(r.error, POLICY_ERROR);
  assert.equal((await s.recover(id, 'previous')).ok, false);
  assert.deepEqual(new Map(storage.map), snapshot);
  assert.equal(readSlotAt(storage, id, 'previous').status, 'ok');
  assert.equal(readSlotAt(storage, id, 'session').status, 'ok');
  s.close();
});
