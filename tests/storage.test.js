import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeStorage } from './fakes.js';
import { Game } from './helpers.js';
import {
  writeCurrent, readSlotAt, readIndex, indexText, createProfile, listProfiles, inspectProfile, recoverFrom, reconcileWrite,
  writeSession, slotKey, INDEX_KEY, ROTATE_ACTIVE_MS, buildSlot,
} from '../site/js/save/storage.js';
import { makeEnvelope } from '../site/js/save/savecode.js';
import { canonicalize, digestOf } from '../site/js/save/canonical.js';
import { applyAction } from '../site/js/core/engine.js';

const ID = '0123456789abcdef0123456789abcdef';
const step = (s, a) => { const r = applyAction(s, a); assert.ok(r.ok, r.error); return r.state; };

test('profile creation: verified save, then verified index registration', () => {
  const st = new FakeStorage();
  const g = Game.skipped();
  const r = createProfile(st, g.s, { id: ID, now: 1000 });
  assert.equal(r.status, 'verified');
  assert.deepEqual(readIndex(st).ids, [ID]);
  const cur = readSlotAt(st, ID, 'current');
  assert.equal(cur.status, 'ok');
  assert.equal(cur.slot.localRevision, 1);
  assert.equal(cur.slot.storageFormat, 1);
  const { sha256, ...body } = cur.slot;
  assert.equal(sha256, digestOf(body), 'checksum excludes its own hash');
  assert.deepEqual(cur.state, g.s);
  assert.equal(createProfile(st, g.s, { id: ID, now: 1 }).status, 'failed', 'IDs are never reused');
});

test('profile list: checksum envelope with unique sorted IDs; unknown versions untouched', () => {
  const st = new FakeStorage();
  st.setItem(INDEX_KEY, indexText(['ff'.repeat(16), '00'.repeat(16)]));
  assert.deepEqual(readIndex(st).ids, ['00'.repeat(16), 'ff'.repeat(16)]);
  const parsed = JSON.parse(st.getItem(INDEX_KEY));
  assert.equal(parsed.format, 'SKPROFILES1');
  st.setItem(INDEX_KEY, st.getItem(INDEX_KEY).replace('"schemaVersion":1', '"schemaVersion":2'));
  assert.equal(readIndex(st).status, 'unknown');
  const g = Game.skipped();
  assert.equal(createProfile(st, g.s, { id: ID, now: 1 }).status, 'failed', 'never overwrite an unknown profile list');
  st.setItem(INDEX_KEY, '{"bad":');
  assert.equal(readIndex(st).status, 'corrupt');
  const body = { format: 'SKPROFILES1', schemaVersion: 1, payload: { profileIds: ['ff'.repeat(16), '00'.repeat(16)] } };
  st.setItem(INDEX_KEY, canonicalize({ ...body, sha256: digestOf(body) }));
  assert.equal(readIndex(st).status, 'corrupt', 'unsorted IDs rejected');
});

test('a failed index registration is not reported as a created profile, and the save is findable', () => {
  const st = new FakeStorage();
  st.failSet = k => k === INDEX_KEY;
  const r = createProfile(st, Game.skipped().s, { id: ID, now: 1 });
  assert.equal(r.status, 'partial');
  const list = listProfiles(st);
  assert.equal(list.profiles.length, 1);
  assert.equal(list.profiles[0].listed, false, 'shows up as found progress');
});

test('previous copy rotates at most once per ten active minutes', () => {
  const st = new FakeStorage();
  let s = Game.skipped().s;
  createProfile(st, s, { id: ID, now: 1 });
  let rev = 1;
  const save = () => { const r = writeCurrent(st, ID, s, { now: 2, expectedLocalRevision: rev }); assert.equal(r.status, 'verified'); rev = r.localRevision; return r; };
  s = step(s, { type: 'addActiveTime', ms: 1000 });
  assert.equal(save().rotated, true, 'first previous copy is created when missing');
  const prev1 = st.getItem(slotKey(ID, 'previous'));
  s = step(s, { type: 'addActiveTime', ms: 60000 });
  assert.equal(save().rotated, false);
  assert.equal(st.getItem(slotKey(ID, 'previous')), prev1, 'previous preserved inside the window');
  s = step(s, { type: 'addActiveTime', ms: ROTATE_ACTIVE_MS });
  assert.equal(save().rotated, true);
  assert.notEqual(st.getItem(slotKey(ID, 'previous')), prev1);
  assert.equal(readSlotAt(st, ID, 'previous').status, 'ok');
});

test('write failures preserve everything already saved', () => {
  const st = new FakeStorage();
  const s0 = Game.skipped().s;
  createProfile(st, s0, { id: ID, now: 1 });
  const before = new Map(st.map);
  st.failSet = () => true;
  const s1 = step(s0, { type: 'takeStarter', crop: 1, line: 'dominant' });
  const r = writeCurrent(st, ID, s1, { now: 2, expectedLocalRevision: 1 });
  assert.equal(r.status, 'failed');
  assert.match(r.error, /full/);
  st.failSet = null;
  assert.deepEqual(st.map.get(slotKey(ID, 'current')), before.get(slotKey(ID, 'current')));
});

test('a returned write is not success: a garbled read-back is uncertain until reconciled', () => {
  const st = new FakeStorage();
  const s0 = Game.skipped().s;
  createProfile(st, s0, { id: ID, now: 1 });
  const s1 = step(s0, { type: 'takeStarter', crop: 1, line: 'dominant' });
  st.garbleSet = (k, v) => (k.endsWith(':current') ? v.slice(0, -5) : v);
  const r = writeCurrent(st, ID, s1, { now: 2, expectedLocalRevision: 1 });
  assert.equal(r.status, 'uncertain');
  assert.equal(reconcileWrite(st, ID, r).status, 'unreadable');
  st.garbleSet = null;
  st.setItem(slotKey(ID, 'current'), r.attemptedText);
  assert.equal(reconcileWrite(st, ID, r).status, 'verified');
  st.setItem(slotKey(ID, 'current'), r.priorText);
  assert.equal(reconcileWrite(st, ID, r).status, 'not-written');
});

test('another writer is detected instead of overwritten', () => {
  const st = new FakeStorage();
  const s0 = Game.skipped().s;
  createProfile(st, s0, { id: ID, now: 1 });
  const s1 = step(s0, { type: 'takeStarter', crop: 1, line: 'dominant' });
  assert.equal(writeCurrent(st, ID, s1, { now: 2, expectedLocalRevision: 1 }).status, 'verified');
  assert.equal(writeCurrent(st, ID, s1, { now: 3, expectedLocalRevision: 1 }).status, 'conflict');
});

test('unknown storage or save versions are never overwritten', () => {
  const st = new FakeStorage();
  const s0 = Game.skipped().s;
  createProfile(st, s0, { id: ID, now: 1 });
  const newer = st.getItem(slotKey(ID, 'current')).replace('"storageFormat":1', '"storageFormat":2');
  st.setItem(slotKey(ID, 'current'), newer);
  assert.equal(readSlotAt(st, ID, 'current').status, 'unknown');
  assert.equal(writeCurrent(st, ID, s0, { now: 2 }).status, 'blocked');
  assert.equal(recoverFrom(st, ID, 'previous', { now: 3 }).status, 'blocked');
  assert.equal(st.getItem(slotKey(ID, 'current')), newer);
  // a newer save format inside a valid slot is also unknown, not corrupt
  const env = { ...makeEnvelope(s0), format: 'SKSAVE9' };
  const { text } = buildSlot({ localRevision: 5, previousRotatedAtActiveMs: 0, savedAtMs: 1, save: env });
  st.setItem(slotKey(ID, 'current'), text);
  assert.equal(readSlotAt(st, ID, 'current').status, 'unknown');
});

test('a damaged current copy is set aside and recovered from a verified backup', () => {
  const st = new FakeStorage();
  let s = Game.skipped().s;
  createProfile(st, s, { id: ID, now: 1000 });
  writeSession(st, ID, st.getItem(slotKey(ID, 'current')));
  s = step(s, { type: 'takeStarter', crop: 1, line: 'dominant' });
  s = step(s, { type: 'addActiveTime', ms: 5000 });
  writeCurrent(st, ID, s, { now: 2000, expectedLocalRevision: 1 });
  const damaged = st.getItem(slotKey(ID, 'current')).replace('"localRevision":2', '"localRevision":7');
  st.setItem(slotKey(ID, 'current'), damaged);
  const info = inspectProfile(st, ID);
  assert.equal(info.current.status, 'corrupt');
  assert.deepEqual(info.options.map(o => o.source), ['previous', 'session']);
  assert.equal(info.options[0].savedAtMs, 1000, 'wall-clock time shown for recovery only');
  const r = recoverFrom(st, ID, 'previous', { now: 3000 });
  assert.equal(r.status, 'verified');
  assert.equal(st.getItem(slotKey(ID, 'broken')), damaged, 'the damaged copy is preserved');
  assert.ok(r.localRevision > 1);
  assert.equal(readSlotAt(st, ID, 'current').status, 'ok');
  assert.equal(recoverFrom(st, ID, 'previous', { now: 4000 }).status, 'not-needed');
});

test('storage that throws on every access is reported, not crashed', () => {
  const st = new FakeStorage();
  st.broken = true;
  assert.equal(readIndex(st).status, 'unavailable');
  assert.equal(writeCurrent(st, ID, Game.skipped().s, { now: 1 }).status, 'failed');
  assert.deepEqual(listProfiles(st).profiles, []);
});
