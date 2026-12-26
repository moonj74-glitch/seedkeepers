// The code check of December 26, 2026, made to happen. Made-up gardens only; nothing listened to.
// Claude, Opus 5.6 (claude-opus-5-6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { FakeStorage, FakeLocks, fakeChannels, seededBytes, manualTimers } from './fakes.js';
import { installFakeDom } from './fake-dom.js';
import { Game, checkInvariants } from './helpers.js';
import { GameSession } from '../site/js/runtime/session.js';
import { readSlotAt, slotKey, createProfile, writeCurrent } from '../site/js/save/storage.js';
import { validateState } from '../site/js/save/validate.js';
import { encodeSave } from '../site/js/save/savecode.js';
import { Reader } from '../site/js/ui/audio.js';
import { testOutcome, questionBoard } from '../site/js/ui/text.js';
import { Aa } from '../site/js/core/model.js';

function selfJarCorn(g, plot = 0) {
  const jar = g.act('takeJar', { crop: 1 }).batchId; g.act('plant', { plot, batchId: jar, look: 'smooth' }); g.day(); g.day();
  g.act('bagEar', { plot }); g.act('bagTassel', { plot }); g.day(); g.act('collectPollen', { plot }); g.act('handPollinate', { plot, donorId: g.plantAt(plot).id });
}
test('request 2: a test plant composted before anything was seen does not stop the next experiment', () => {
  const g = Game.skipped(8080); selfJarCorn(g); const lost = g.s.requests[1].attempt.batchId; g.act('compostPlant', { plot: 0 });
  selfJarCorn(g); const a = g.s.requests[1].attempt; assert.notEqual(a.batchId, lost); g.days(2); g.act('harvest', { plot: 0 }); assert.equal(g.s.requests[1].attempt.observed, 48); validateState(g.s); checkInvariants(g.s);
});
test('request 2: an experiment still growing, or already seen, is not replaced', () => {
  const g = Game.skipped(8080); selfJarCorn(g); const first = g.s.requests[1].attempt.batchId; selfJarCorn(g, 1); assert.equal(g.s.requests[1].attempt.batchId, first);
  while (g.plot(0) && !g.ripe(0)) g.day(); g.act('harvest', { plot: 0 }); for (const look of ['smooth', 'wrinkled']) if (g.lot(first, look)) g.act('compostLot', { batchId: first, look }); selfJarCorn(g, 2); assert.equal(g.s.requests[1].attempt.batchId, first);
});

let n = 500;
function env() {
  const timers = manualTimers(), deps = { storage: new FakeStorage(), locks: new FakeLocks(), channels: fakeChannels(), now: () => 1700000000000, cryptoImpl: webcrypto, setTimer: timers.setTimer, clearTimer: timers.clearTimer, reloadGraceMs: 0 };
  return { deps, make: () => new GameSession({ ...deps, randomBytes: seededBytes(n++) }) };
}
const act = (s, type, args = {}) => s.dispatch(s.gesture(), { type, ...args });
async function failing() {
  const { deps, make } = env(), s = make(); await s.newProfile(); const id = s.profileId; act(s, 'skipTutorial'); s.flush(); const cand = s.prepareImport(encodeSave(Game.skipped(4).s)).candidate; cand.unlocked = true;
  deps.storage.failSet = (k) => k === slotKey(id, 'current'); assert.equal(act(s, 'takeStarter', { crop: 1, line: 'dominant' }).ok, true); s.flush(); assert.equal(s.dirty, true); return { deps, s, cand, id };
}
test('playing a backup without saving never throws away progress that could not be saved', async () => {
  const { s, cand } = await failing(); const lots = s.state.lots.length; const r = s.playUnsaved(cand); assert.equal(r.ok, false); assert.equal(r.canExport, true); assert.equal(s.state.lots.length, lots); assert.equal(s.exportSaveCode().ok, true);
  assert.equal(s.playUnsaved(cand, { discard: true }).ok, true); assert.equal(s.mode, 'unsaved'); s.close();
});
test('a new profile, or a backup restored as one, never throws away progress that could not be saved', async () => {
  const { s, cand, id, deps } = await failing(); const lots = s.state.lots.length;
  for (const go of [() => s.newProfile(), () => s.commitImport(s.confirmToken(cand, 'new'), cand)]) { const r = await go(); assert.equal(r.ok, false); assert.equal(s.profileId, id); assert.equal(s.state.lots.length, lots); }
  deps.storage.failSet = null; assert.equal((await s.newProfile()).ok, true); assert.equal(readSlotAt(deps.storage, id, 'current').state.lots.length, lots, 'saved before leaving'); s.close();
});
test('after a backup with less play time takes a game’s place, the earlier copy keeps up', () => {
  const st = new FakeStorage(), g = Game.skipped(9), at = (ms, morning) => ({ ...structuredClone(g.s), activeMs: ms, morning }), id = 'ab'.repeat(16); createProfile(st, at(0, 0), { id, now: 1 }); let r = 0;
  const write = (ms, morning) => { const w = writeCurrent(st, id, at(ms, morning), { now: 1 }); assert.equal(w.status, 'verified', w.error); r = w; };
  write(72_000_000, 100); write(73_000_000, 101); write(3_600_000, 5); write(4_300_000, 6); write(5_000_000, 7); assert.ok(r); assert.ok(readSlotAt(st, id, 'previous').state.morning < 10, 'the earlier copy is of this game');
});

function speech() { // as the browsers do it: cancel() empties the queue and leaves a pause in place
  const heard = []; const S = { paused: false, speaking: false, cancel() { this.speaking = false; }, pause() { this.paused = true; }, resume() { this.paused = false; }, speak(u) { if (!this.paused) { this.speaking = true; heard.push(u.text); } } };
  globalThis.speechSynthesis = S; globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; return heard;
}
test('Read aloud speaks again after Pause, and Pause with nothing being read does not silence it', () => {
  const heard = speech(), r = new Reader(); r.enabled = true; r.pause(); r.say('one'); r.pause(); r.say('two'); r.pause(); r.stop(); r.replay(); assert.deepEqual(heard, ['one', 'two', 'two']);
});
test('"Read this page aloud" reads the page when the Read aloud setting is off', async () => {
  installFakeDom(); const heard = speech(), { helpView } = await import('../site/js/ui/views.js'), reader = new Reader(), ctx = { reader, session: { mode: 'persistent', state: Game.skipped(1).s }, ui: {} };
  const all = (n) => [n, ...n.childNodes.flatMap(all)], b = all(helpView(ctx)).find((x) => x.tagName === 'BUTTON' && /Read this page aloud/.test(x.textContent)); const click = b.listeners.click; (Array.isArray(click) ? click[0] : click)({}); assert.equal(heard.length, 1); reader.say('other'); assert.equal(heard.length, 1, 'only this once');
});
test('the question card asks only for tests that can still be made', () => {
  const g = Game.skipped(8081); const jar = g.act('takeJar', { crop: 1 }).batchId; g.act('plant', { plot: 0, batchId: jar, look: 'smooth' }); g.days(4); assert.ok(g.plot(0).pollination, 'the wind pollinated it'); assert.equal(g.plot(0).pollination.testKind, 'none');
  const b = questionBoard(g.s, 1); assert.deepEqual(b.candidates, []); assert.doesNotMatch(b.next, /test plot 1/);
});
test('the question card does not claim an offspring nobody has seen', () => {
  const o = testOutcome({ id: 7, crop: 1, possibilities: Aa, odds: null, evidence: { n: 0, m: 0, recessiveSeen: false } }); assert.equal(o.answer, 'Yes'); assert.doesNotMatch(o.text, /appeared/); assert.match(o.text, /family already showed/);
});
