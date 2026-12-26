import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { FakeStorage, FakeLocks, fakeChannels, seededBytes, manualTimers } from './fakes.js';
import { GameSession, MESSAGES } from '../site/js/runtime/session.js';
import { readSlotAt, slotKey, readIndex } from '../site/js/save/storage.js';
import { encodeSave } from '../site/js/save/savecode.js';
import { Game } from './helpers.js';
import { readSecurityPolicy } from '../site/js/save/security-policy.js';

let seedCounter = 1;
function env(overrides = {}) {
  const timers = manualTimers();
  const deps = {
    storage: new FakeStorage(), locks: new FakeLocks(), channels: fakeChannels(), now: () => 1700000000000,
    randomBytes: seededBytes(seedCounter++), cryptoImpl: webcrypto, setTimer: timers.setTimer, clearTimer: timers.clearTimer, reloadGraceMs: 0,
    ...overrides,
  };
  return { deps, timers, make: (extra = {}) => new GameSession({ ...deps, randomBytes: seededBytes(seedCounter++), ...extra }) };
}
const act = (s, type, args = {}) => s.dispatch(s.gesture(), { type, ...args });
const tick = () => new Promise(r => setTimeout(r, 0));

test('new PIN revokes an open read-only tab with and without channel delivery', async () => {
  for (const channels of [fakeChannels(), null]) {
    const { make } = env({ channels });
    const owner = make(); await owner.newProfile();
    const peer = make(); await peer.openProfile(owner.profileId);
    assert.equal(peer.exportSaveCode().ok, true);
    assert.equal((await owner.setPin(owner.gesture(), '2468')).ok, true);
    await tick();
    assert.equal(peer.exportSaveCode().ok, false);
    assert.equal(peer.locked, true);
    assert.equal((await peer.unlock('0000')).ok, false);
    assert.equal((await peer.unlock('2468')).ok, true);
    assert.equal(peer.exportSaveCode().ok, true);
    assert.equal(peer.prepareImport(peer.exportSaveCode().code).candidate.protected, true);
    assert.equal((await owner.setPin(owner.gesture(), '1357', '2468')).ok, true);
    assert.equal(peer.exportSaveCode().ok, false);
    assert.equal((await peer.unlock('2468')).ok, false);
    assert.equal((await peer.unlock('1357')).ok, true);
    owner.close(); peer.close();
  }
});

test('PIN policy remains committed when the progress write fails', async () => {
  const { deps, make } = env();
  const s = make(); await s.newProfile(); const id = s.profileId;
  deps.storage.failSet = k => k === slotKey(id, 'current');
  assert.equal((await s.setPin(s.gesture(), '2468')).ok, true);
  assert.equal(readSlotAt(deps.storage, id, 'current').state.security.kind, 'none');
  assert.equal(readSecurityPolicy(deps.storage, id).security.kind, 'pin');
  const peer = make(); assert.equal((await peer.openProfile(id)).ok, true);
  assert.equal(peer.locked, true); assert.equal(peer.exportSaveCode().ok, false);
  deps.storage.failSet = null; s.close(); peer.close();
});

test('a PIN change that only half saves is refused and never locks the player out', async () => {
  const { deps, make } = env();
  const s = make(); await s.newProfile(); const id = s.profileId;
  deps.storage.failSet = k => k === slotKey(id, 'security-b');
  const r = await s.setPin(s.gesture(), '2468');
  assert.equal(r.ok, false); assert.match(r.error, /stays as it was/);
  assert.equal(readSecurityPolicy(deps.storage, id).security.kind, 'none');
  assert.equal(s.exportSaveCode().ok, true); assert.equal(act(s, 'skipTutorial').ok, true);
  deps.storage.failSet = null; s.close();
  const again = make(); assert.equal((await again.openProfile(id)).ok, true); assert.equal(again.locked, false); again.close();
});

test('partial policy writes that cannot be put back block all access and never report a successful PIN change', async () => {
  const { deps, make } = env();
  const s = make(); await s.newProfile(); const id = s.profileId;
  const peer = make(); await peer.openProfile(id);
  const before = readSecurityPolicy(deps.storage, id).text;
  deps.storage.failSet = (k, v) => k === slotKey(id, 'security-b') || v === before;
  assert.equal((await s.setPin(s.gesture(), '2468')).ok, false);
  assert.equal(readSecurityPolicy(deps.storage, id).status, 'blocked');
  assert.equal(s.exportSaveCode().ok, false); assert.equal(peer.exportSaveCode().ok, false);
  assert.equal((await peer.unlock('2468')).ok, false);
  deps.storage.failSet = null; s.close(); peer.close();
});

test('recovery of pre-PIN history requires and preserves the latest PIN', async () => {
  const { deps, make } = env();
  const s = make(); await s.newProfile(); const id = s.profileId;
  act(s, 'skipTutorial'); s.flush();
  assert.equal(readSlotAt(deps.storage, id, 'previous').state.security.kind, 'none');
  await s.setPin(s.gesture(), '2468');
  s.close();
  deps.storage.setItem(slotKey(id, 'current'), 'damaged synthetic save');
  const t = make();
  assert.equal((await t.openProfile(id)).protected, true);
  assert.equal((await t.recover(id, 'previous')).ok, false);
  assert.equal((await t.recover(id, 'previous', '0000')).ok, false);
  assert.equal(deps.storage.getItem(slotKey(id, 'current')), 'damaged synthetic save');
  assert.equal((await t.recover(id, 'previous', '2468')).ok, true);
  assert.equal(t.state.security.kind, 'pin'); assert.equal(t.locked, true);
  assert.equal(t.exportSaveCode().ok, false);
  assert.equal((await t.unlock('2468')).ok, true);
  assert.equal(readSlotAt(deps.storage, id, 'current').state.security.kind, 'pin');
  t.close();
});

test('missing or corrupt durable policy cannot be replaced by old recovery snapshots', async () => {
  for (const damage of ['missing', 'corrupt', 'mismatch']) {
    const { deps, make } = env(); const s = make(); await s.newProfile(); const id = s.profileId;
    act(s, 'skipTutorial'); s.flush(); await s.setPin(s.gesture(), '2468'); s.close();
    deps.storage.setItem(slotKey(id, 'current'), 'broken');
    if (damage === 'missing') { deps.storage.removeItem(slotKey(id, 'security-a')); deps.storage.removeItem(slotKey(id, 'security-b')); }
    else deps.storage.setItem(slotKey(id, 'security-a'), damage === 'corrupt' ? 'broken' : '{}');
    const t = make();
    assert.equal((await t.recover(id, 'previous', '2468')).ok, false);
    assert.equal(deps.storage.getItem(slotKey(id, 'current')), 'broken');
    assert.equal((await t.openProfile(id)).ok, false); t.close();
  }
});

test('a valid current save marked policy-required does not recreate deleted policy', async () => {
  const { deps, make } = env(); const s = make(); await s.newProfile(); const id = s.profileId;
  await s.setPin(s.gesture(), '2468'); s.close();
  deps.storage.removeItem(slotKey(id, 'security-a')); deps.storage.removeItem(slotKey(id, 'security-b'));
  const t = make(); assert.equal((await t.openProfile(id)).ok, false);
  assert.equal(readSecurityPolicy(deps.storage, id).status, 'missing'); t.close();
});

test('editable plaintext backup metadata never authorizes replacing a protected destination', async () => {
  const { make } = env();
  const s = make(); await s.newProfile(); await s.setPin(s.gesture(), '2468');
  const prior = structuredClone(s.state), policy = structuredClone(s.state.security);
  // SKSAVE1 deliberately permits user-edited plaintext. Its PIN field is not authentication.
  const edited = s.prepareImport(encodeSave({ ...structuredClone(s.state), security: { kind: 'none' } })).candidate;
  assert.equal(edited.unlocked, true);
  const confirmation = s.confirmToken(edited, 'current');
  assert.equal((await s.commitImport(confirmation, edited, { currentPin: '0000' })).ok, false);
  assert.deepEqual(s.state, prior);
  assert.equal((await s.commitImport(confirmation, edited, { currentPin: '2468' })).ok, true);
  assert.deepEqual(s.state.security, policy);
  s.close();
});

test('a delayed correct PIN cannot unlock a different profile or a replaced view', async () => {
  for (const change of ['profile', 'view', 'closed']) {
    const { make } = env();
    const s = make();
    await s.newProfile();
    await s.setPin(s.gesture(), '1234'); s.flush();
    const a = s.profileId;
    await s.newProfile();
    await s.setPin(s.gesture(), '5678'); s.flush();
    const b = s.profileId;
    await s.openProfile(a);
    let release;
    const gate = new Promise(r => { release = r; });
    s.cryptoImpl = { getRandomValues: a => webcrypto.getRandomValues(a), subtle: {
      importKey: (...args) => webcrypto.subtle.importKey(...args),
      deriveBits: async (...args) => { await gate; return webcrypto.subtle.deriveBits(...args); },
    } };
    const pending = s.unlock('1234');
    if (change === 'profile') await s.openProfile(b);
    else if (change === 'view') s.newView();
    else s.close();
    release();
    assert.equal((await pending).code, 'stale');
    assert.equal(s.locked, true);
    assert.equal(s.exportSaveCode().ok, false);
    s.close();
  }
});

test('delayed takeover releases the acquired old lock and preserves the newer dirty profile', async () => {
  const { deps, make } = env({ channels: null });
  const owner = make(); await owner.newProfile();
  const a = owner.profileId;
  const s = make(); await s.openProfile(a);
  const pending = s.requestTakeover();
  await s.newProfile();
  const b = s.profileId, bLock = s._lock;
  act(s, 'skipTutorial');
  assert.equal(s.dirty, true);
  owner.close();
  assert.equal((await pending).code, 'stale');
  await tick();
  assert.equal(s.profileId, b);
  assert.equal(s._lock, bLock);
  assert.equal(s.dirty, true);
  assert.equal(deps.locks.held.has(`seedkeepers:${a}`), false);
  assert.equal(deps.locks.held.has(`seedkeepers:${b}`), true);
  s.close();
});

test('takeover channel reply after switching profiles never requests old authority', async () => {
  const { make } = env({ channels: null });
  const owner = make(); await owner.newProfile();
  const s = make(); await s.openProfile(owner.profileId);
  let nonce;
  const ch = { onmessage: null, postMessage: m => { nonce = m.nonce; }, close() {} };
  s.channels = () => ch;
  const pending = s.requestTakeover();
  s.channels = null;
  await s.newProfile();
  const b = s.profileId, lock = s._lock;
  ch.onmessage({ data: { nonce, type: 'takeover-released' } });
  assert.equal((await pending).code, 'stale');
  assert.equal(s.profileId, b); assert.equal(s._lock, lock);
  owner.close(); s.close();
});

test('new profile: persistent mode, verified save, index entry, opening snapshot', async () => {
  const { deps, timers, make } = env();
  const s = make();
  const r = await s.newProfile({ labelPreset: 4, iconPreset: 2 });
  assert.equal(r.ok, true);
  assert.equal(s.mode, 'persistent');
  assert.deepEqual(readIndex(deps.storage).ids, [s.profileId]);
  assert.equal(readSlotAt(deps.storage, s.profileId, 'session').status, 'ok');
  assert.equal(s.localRevision, 1);
  assert.equal(act(s, 'skipTutorial').ok, true);
  assert.equal(s.dirty, true);
  assert.equal(timers.count(), 1, 'debounced save scheduled');
  timers.runAll();
  assert.equal(s.dirty, false);
  assert.equal(s.localRevision, 2);
  assert.equal(s.lastAck.stateRevision, s.stateRevision);
  assert.equal(readSlotAt(deps.storage, s.profileId, 'current').state.tutorial, 'skipped');
  assert.notEqual(s.profileId, s.state.simulationId, 'local profile IDs are independent of simulation IDs');
});

test('gesture tokens: one application per delivery; stale tokens refused; fresh identical actions allowed', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  const t = s.gesture();
  const rev = s.stateRevision;
  assert.equal(s.dispatch(t, { type: 'takeStarter', crop: 1, line: 'dominant' }).ok, true);
  assert.equal(s.stateRevision, rev + 1, 'revision advances once');
  assert.equal(s.dispatch(t, { type: 'takeStarter', crop: 1, line: 'dominant' }).code, 'stale', 'repeated delivery refused');
  assert.equal(s.state.lots.length, 1);
  assert.equal(act(s, 'takeStarter', { crop: 1, line: 'dominant' }).ok, true, 'a fresh deliberate identical action');
  assert.equal(s.state.lots.length, 2);
  const before = s.stateRevision;
  assert.equal(act(s, 'harvest', { plot: 3 }).ok, false);
  assert.equal(s.stateRevision, before, 'failed validation does not advance the revision');
  const old = s.gesture();
  act(s, 'takeStarter', { crop: 1, line: 'recessive' });
  assert.equal(s.dispatch(old, { type: 'nextMorning' }).code, 'stale', 'token captured before a change');
  const v = s.gesture();
  s.newView();
  assert.equal(s.dispatch(v, { type: 'nextMorning' }).code, 'stale', 'token from a replaced view');
});

test('acknowledgements: older verified saves cannot clear newer dirty RAM; old activations are ignored', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  const snap = { state: s.state, stateRevision: s.stateRevision, activation: s.activation, profileId: s.profileId };
  act(s, 'takeStarter', { crop: 1, line: 'dominant' });
  const { writeCurrent } = await import('../site/js/save/storage.js');
  const res = writeCurrent(deps.storage, s.profileId, snap.state, { now: 1, expectedLocalRevision: s.localRevision });
  assert.equal(res.status, 'verified');
  s.applyWriteResult(snap, res);
  assert.equal(s.localRevision, res.localRevision);
  assert.equal(s.dirty, true, 'newer change still unsaved');
  const stale = { ...snap, activation: s.activation - 1 };
  assert.equal(s.applyWriteResult(stale, { status: 'verified', localRevision: 99, digest: 'x' }), false);
  assert.equal(s.localRevision, res.localRevision, 'old-activation callback changed nothing');
  assert.equal(s.flush().status, 'verified');
  assert.equal(s.dirty, false);
});

test('failed saves keep complete RAM progress and offer export; later saves recover', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  s.flush();
  deps.storage.failSet = () => true;
  act(s, 'takeStarter', { crop: 1, line: 'dominant' });
  const r = s.flush();
  assert.equal(r.status, 'failed');
  assert.equal(s.dirty, true);
  assert.equal(s.notice, MESSAGES.saveFailed);
  assert.equal(s.state.lots.length, 1, 'RAM progress intact');
  assert.equal(s.exportSaveCode().ok, true, 'export fallback available');
  deps.storage.failSet = null;
  assert.equal(s.flush().status, 'verified');
  assert.equal(s.notice, null);
});

test('uncertain writes stay pending and block activation until reconciled', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  const firstId = s.profileId;
  act(s, 'skipTutorial');
  const orig = deps.storage.setItem.bind(deps.storage);
  const originalGet = deps.storage.getItem.bind(deps.storage);
  let currentUnreadable = false;
  deps.storage.getItem = k => { if (currentUnreadable && k.endsWith(':current')) throw new Error('Current read unavailable'); return originalGet(k); };
  deps.storage.setItem = (k, v) => { orig(k, v); if (k.endsWith(':current')) currentUnreadable = true; };
  assert.equal(s.flush().status, 'uncertain', 'write returned but could not be read back');
  deps.storage.setItem = orig;
  assert.equal(s.writeStatus, 'uncertain');
  act(s, 'takeStarter', { crop: 1, line: 'dominant' });
  assert.equal(s.flush().status, 'uncertain', 'no second write while one is unresolved');
  assert.equal((await s.newProfile()).ok, false, 'no activation that would obscure the outcome');
  currentUnreadable = false;
  assert.equal(s.reconcile().status, 'verified', 'the write had landed');
  assert.equal(s.dirty, true, 'the later change is still unsaved');
  assert.equal(s.flush().status, 'verified');
  assert.equal(readSlotAt(deps.storage, firstId, 'current').state.lots.length, 1);
});

test('a garbled save stops further writes and keeps export available', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  deps.storage.garbleSet = (k, v) => (k.endsWith(':current') ? v + ' ' : v);
  assert.equal(s.flush().status, 'uncertain');
  deps.storage.garbleSet = null;
  assert.equal(s.reconcile().status, 'unreadable');
  assert.equal(s.writeStatus, 'blocked');
  assert.equal(s.notice, MESSAGES.blocked);
  assert.equal(s.flush().status, 'blocked');
  assert.equal(s.exportSaveCode().ok, true);
});

test('a reloaded page waits briefly for the old page to let go, then opens with saving on', async () => {
  const { make, timers } = env();
  const a = make();
  await a.newProfile();
  act(a, 'skipTutorial');
  a.flush();
  const b = make({ reloadGraceMs: 1500 });
  const opening = b.openProfile(a.profileId);
  await tick();
  a._releaseLock(); // the old page goes away a moment later
  assert.equal((await opening).mode, 'persistent');
  // A tab that really stays open still leaves the newcomer read-only once the wait ends.
  const c = make({ reloadGraceMs: 1500 });
  const waiting = c.openProfile(b.profileId);
  await tick();
  timers.runAll();
  assert.equal((await waiting).mode, 'readonly');
  assert.equal(b.mode, 'persistent');
});

test('second tab is read-only; takeover saves, releases, reacquires and reloads', async () => {
  const { make } = env();
  const a = make();
  await a.newProfile();
  act(a, 'skipTutorial');
  const b = make();
  const ob = await b.openProfile(a.profileId);
  assert.equal(ob.mode, 'readonly');
  assert.equal(b.notice, MESSAGES.readOnly);
  assert.equal(act(b, 'takeStarter', { crop: 1, line: 'dominant' }).ok, false);
  assert.equal(b.save().status, 'not-saving');
  act(a, 'takeStarter', { crop: 1, line: 'dominant' }); // unsaved change in the owner tab
  const t = await b.requestTakeover();
  assert.equal(t.ok, true);
  assert.equal(b.mode, 'persistent');
  assert.equal(a.mode, 'readonly', 'losing authority stops writes');
  assert.equal(b.state.lots.length, 1, "the owner's latest change was saved and reloaded");
  assert.equal(act(a, 'nextMorning').ok, false);
  assert.equal(act(b, 'nextMorning').ok, true);
  assert.equal(b.flush().status, 'verified');
  a.close(); b.close();
});

test('takeover is refused when the owner tab cannot save', async () => {
  const { deps, make } = env();
  const a = make();
  await a.newProfile();
  act(a, 'skipTutorial');
  a.flush();
  const b = make();
  await b.openProfile(a.profileId);
  deps.storage.failSet = () => true;
  act(a, 'takeStarter', { crop: 1, line: 'dominant' });
  const t = await b.requestTakeover();
  assert.equal(t.ok, false);
  assert.equal(a.mode, 'persistent');
  assert.equal(b.mode, 'readonly');
  deps.storage.failSet = null;
});

test('without Web Locks or storage: full unsaved play and export, no persistent writes', async () => {
  for (const overrides of [{ locks: null }, { storage: null }]) {
    const { deps, make } = env(overrides);
    const s = make();
    const r = await s.newProfile();
    assert.equal(r.mode, 'unsaved');
    assert.equal(s.notice, "Progress isn't being saved in this browser. You can keep playing and export a backup.");
    assert.equal(act(s, 'skipTutorial').ok, true);
    assert.equal(act(s, 'takeStarter', { crop: 1, line: 'dominant' }).ok, true);
    assert.equal(s.flush().status, 'not-saving');
    assert.equal(s.exportSaveCode().ok, true);
    if (deps.storage) assert.equal(deps.storage.map.size, 0, 'nothing written');
  }
  const { deps, make } = env();
  deps.storage.broken = true;
  const s = make();
  assert.equal((await s.newProfile()).mode, 'unsaved');
});

test('PIN lock: protected profiles open locked; wrong PIN refused; export blocked while locked', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  assert.equal((await s.setPin(s.gesture(), '12a4')).ok, false);
  assert.equal((await s.setPin(s.gesture(), '1234')).ok, true);
  s.flush();
  const text = deps.storage.getItem(slotKey(s.profileId, 'current'));
  assert.ok(!text.includes('1234'), 'no plaintext PIN stored');
  const id = s.profileId;
  s.close();
  await tick();
  const t = make();
  const o = await t.openProfile(id);
  assert.equal(o.mode, 'persistent');
  assert.equal(o.needsPin, true);
  assert.equal(act(t, 'nextMorning').ok, false);
  assert.equal(t.exportSaveCode().ok, false);
  assert.equal((await t.unlock('4321')).error, MESSAGES.wrongPin);
  assert.equal((await t.unlock('1234')).ok, true);
  assert.equal(act(t, 'nextMorning').ok, true);
  assert.equal((await t.setPin(t.gesture(), '5555', '0000')).ok, false, 'changing a PIN needs the current one');
  assert.equal((await t.removePin(t.gesture(), '1234')).ok, true);
  assert.equal(t.state.security.kind, 'none');
});

async function protectedCode(pin) {
  const { make } = env();
  const src = make();
  await src.newProfile();
  act(src, 'skipTutorial');
  act(src, 'takeStarter', { crop: 1, line: 'recessive' });
  await src.setPin(src.gesture(), pin);
  return { code: src.exportSaveCode().code, src };
}

test('import: unchanged backup honors its recorded casual PIN prompt', async () => {
  const { code } = await protectedCode('2468');
  const { make } = env();
  const s = make();
  await s.newProfile();
  const p = s.prepareImport(code);
  assert.equal(p.ok, true);
  assert.equal(s.preview(p.candidate).error, 'Enter the PIN recorded in this backup.');
  assert.equal((await s.unlockCandidate(p.candidate, '1111')).error, 'Enter the PIN recorded in this backup.');
  assert.equal((await s.commitImport(s.confirmToken(p.candidate, 'current'), p.candidate)).ok, false);
  assert.equal((await s.unlockCandidate(p.candidate, '2468')).ok, true);
  assert.equal(s.preview(p.candidate).summary.lots, 1);
});

test('import: same verifier on both sides still requires the original PIN', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  await s.setPin(s.gesture(), '1357');
  const code = s.exportSaveCode().code;
  const p = s.prepareImport(code);
  assert.equal(p.candidate.state.security.verifier, s.state.security.verifier);
  assert.equal(s.preview(p.candidate).ok, false);
  void deps;
});

test('import into a protected existing profile needs its current PIN; the target keeps its own protection', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  await s.setPin(s.gesture(), '9999');
  s.flush();
  const sessionBefore = s.storage.getItem(slotKey(s.profileId, 'session'));
  const targetSecurity = s.state.security;
  const g = Game.skipped(4);
  g.act('takeStarter', { crop: 1, line: 'dominant' });
  const p = s.prepareImport(encodeSave(g.s)); // unprotected source
  const c = s.confirmToken(p.candidate, 'current');
  assert.equal((await s.commitImport(c, p.candidate, {})).ok, false, 'an unprotected source cannot bypass a protected target');
  assert.equal((await s.commitImport(c, p.candidate, { currentPin: '0000' })).ok, false);
  const localBefore = s.localRevision;
  const r = await s.commitImport(c, p.candidate, { currentPin: '9999' });
  assert.equal(r.ok, true);
  assert.deepEqual(s.state.security, targetSecurity, 'existing target retains its own protection');
  assert.equal(s.state.simulationId, g.s.simulationId, 'whole simulation replaced, not merged');
  assert.equal(s.localRevision, localBefore + 1, 'destination-controlled local revision');
  assert.equal(s.storage.getItem(slotKey(s.profileId, 'session')), sessionBefore, 'import does not erase the session copy');
  assert.equal(s.locked, false);
});

test('import into a new profile inherits the source protection', async () => {
  const { code } = await protectedCode('2468');
  const { make } = env();
  const s = make();
  await s.newProfile();
  const firstId = s.profileId;
  const p = s.prepareImport(code);
  await s.unlockCandidate(p.candidate, '2468');
  const r = await s.commitImport(s.confirmToken(p.candidate, 'new'), p.candidate);
  assert.equal(r.ok, true);
  assert.notEqual(s.profileId, firstId);
  assert.equal(s.state.security.kind, 'pin');
  const id = s.profileId;
  s.close();
  await tick();
  const t = make();
  assert.equal((await t.openProfile(id)).needsPin, true);
  assert.equal((await t.unlock('2468')).ok, true);
});

test('stale confirmation or missing writer authority changes nothing; unsaved play needs explicit choice', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  const g = Game.skipped(9);
  const p = s.prepareImport(encodeSave(g.s));
  const c = s.confirmToken(p.candidate, 'current');
  act(s, 'takeStarter', { crop: 1, line: 'dominant' });
  const before = s.state;
  const r = await s.commitImport(c, p.candidate);
  assert.equal(r.code, 'stale');
  assert.equal(s.state, before);
  // read-only tab: no authority
  const b = make();
  await b.openProfile(s.profileId);
  const pb = b.prepareImport(encodeSave(g.s));
  const rb = await b.commitImport(b.confirmToken(pb.candidate, 'current'), pb.candidate);
  assert.equal(rb.code, 'no-authority');
  assert.equal(rb.canPlayUnsaved, true);
  assert.notEqual(b.state.simulationId, g.s.simulationId, 'not silently imported into RAM');
  const u = b.playUnsaved(pb.candidate);
  assert.equal(u.mode, 'unsaved');
  assert.equal(b.state.simulationId, g.s.simulationId);
  s.close();
});

test('recovery from a damaged save through the session', async () => {
  const { deps, make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  act(s, 'addActiveTime', { ms: 1000 });
  s.flush();
  act(s, 'takeStarter', { crop: 1, line: 'dominant' });
  s.flush();
  const id = s.profileId;
  const previousState = readSlotAt(deps.storage, id, 'previous').state;
  s.close();
  await tick();
  deps.storage.setItem(slotKey(id, 'current'), '{"garbage":true}');
  const t = make();
  const o = await t.openProfile(id);
  assert.equal(o.code, 'needs-recovery');
  assert.ok(o.options.some(x => x.source === 'previous'));
  const r = await t.recover(id, 'previous');
  assert.equal(r.ok, true);
  assert.equal(r.mode, 'persistent');
  assert.deepEqual(t.state, previousState, 'restored exactly the chosen backup');
  assert.equal(deps.storage.getItem(slotKey(id, 'broken')), '{"garbage":true}');
});

test('Seed Codes through the session: export copies, import makes a gift', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  act(s, 'takeStarter', { crop: 1, line: 'recessive' });
  const rev = s.stateRevision;
  const e = s.exportSeedCode(s.state.lots[0].batchId, 'wrinkled');
  assert.equal(e.code, 'SK1-040G2081081E2WR');
  assert.equal(s.stateRevision, rev, 'sharing changes nothing');
  const r = s.importSeedCode(s.gesture(), 'sk1-040g2081040ypy8'.replace('sk1', 'SK1'));
  assert.equal(r.ok, true);
  assert.equal(s.state.lots.at(-1).origin, 'gift');
  assert.equal(s.importSeedCode(s.gesture(), 'SK1-040G2081040YPY9').ok, false);
});

test('runtime counters refuse overflow without mutation', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  s.stateRevision = Number.MAX_SAFE_INTEGER;
  const before = s.state;
  const r = s.dispatch(s.gesture(), { type: 'skipTutorial' });
  assert.equal(r.code, 'overflow');
  assert.equal(s.state, before);
  await tick();
});

test('a refused action leaves its token usable; a successful one retires it', async () => {
  const { make } = env();
  const s = make();
  await s.newProfile();
  act(s, 'skipTutorial');
  const t = s.gesture();
  assert.equal(s.dispatch(t, { type: 'harvest', plot: 0 }).ok, false);
  assert.equal(s.dispatch(t, { type: 'takeStarter', crop: 1, line: 'dominant' }).ok, true, 'same dialog token, corrected choice');
  assert.equal(s.dispatch(t, { type: 'takeStarter', crop: 1, line: 'dominant' }).code, 'stale');
});
