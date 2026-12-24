// Backups made by the oldest playable version still restore (CLAUDE.md rule 2; DECISIONS 94).
// The two fixtures in tests/fixtures/saves were written by v0.1.0 (commit a218333) from its own bot playing
// seed 5: one mid-game (morning 15: a pending pollination, jar and bred lots, an open attempt, three Library
// pages) and one at the end (morning 55). v0.1.5 and v0.1.9 write byte-identical codes for the same play.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { webcrypto } from 'node:crypto';
import { decodeSave, encodeSave } from '../site/js/save/savecode.js';
import { validateState } from '../site/js/save/validate.js';
import { applyAction } from '../site/js/core/engine.js';
import { GameSession } from '../site/js/runtime/session.js';
import { FakeStorage, FakeLocks, fakeChannels, seededBytes, manualTimers } from './fakes.js';
import { playFullGame } from './bot.js';
import { checkInvariants } from './helpers.js';

const DIR = join(import.meta.dirname, 'fixtures', 'saves');
const FIXTURES = { mid: 'v0.1.0-seed5-morning15.txt', end: 'v0.1.0-seed5-morning55-end.txt' };
const read = async name => (await readFile(join(DIR, name), 'utf8')).trim();

test('v0.1.0 backups decode, validate, and re-encode to the very same code', async () => {
  for (const [kind, name] of Object.entries(FIXTURES)) {
    const code = await read(name);
    const r = decodeSave(code);
    assert.equal(r.ok, true, `${name}: ${r.error}`);
    validateState(r.state);
    checkInvariants(r.state);
    assert.equal(r.state.morning, kind === 'mid' ? 15 : 55);
    assert.equal(encodeSave(r.state), code, `${name}: the current code writes the same backup`);
  }
});

test('today\'s rules replay the same game: the same play writes the same backups as v0.1.0', async () => {
  // If this fails, a rule or the save layout changed. CLAUDE.md rule 2 says that needs Jason's decision first.
  let mid = null, last = null;
  playFullGame(5, s => {
    last = s;
    if (!mid && s.plots.some(p => p && p.pollination) && s.lots.some(l => l.origin === 'jar') && s.lots.some(l => l.origin === 'bred')
      && s.requests[3].attempt && s.library.filter(Boolean).length >= 3 && s.plants.some(p => p.odds)) mid = structuredClone(s);
  });
  assert.equal(encodeSave(mid), await read(FIXTURES.mid));
  assert.equal(encodeSave(last), await read(FIXTURES.end));
});

test('play goes on from a restored v0.1.0 mid-game backup', async () => {
  let s = decodeSave(await read(FIXTURES.mid)).state;
  for (let i = 0; i < 12; i++) {
    for (let p = 0; p < 9 && s.waterUsed < 6; p++) { const r = applyAction(s, { type: 'water', plot: p }); if (r.ok) s = r.state; }
    const r = applyAction(s, { type: 'nextMorning' });
    assert.equal(r.ok, true, r.error);
    s = r.state;
    checkInvariants(s);
  }
  assert.equal(s.morning, 27);
  assert.equal(decodeSave(encodeSave(s)).ok, true);
});

test('a v0.1.0 backup restores into a new profile through the game\'s own import steps, and survives a reopen', async () => {
  const timers = manualTimers();
  const deps = { storage: new FakeStorage(), locks: new FakeLocks(), channels: fakeChannels(), now: () => 1700000000000, cryptoImpl: webcrypto, setTimer: timers.setTimer, clearTimer: timers.clearTimer, reloadGraceMs: 0 };
  const s = new GameSession({ ...deps, randomBytes: seededBytes(941) });
  await s.newProfile();
  const code = await read(FIXTURES.end);
  const p = s.prepareImport(code);
  assert.equal(p.ok, true);
  assert.equal(s.preview(p.candidate).summary.morning, 55);
  const r = await s.commitImport(s.confirmToken(p.candidate, 'new'), p.candidate);
  assert.equal(r.ok, true, r.error);
  const id = s.profileId;
  assert.equal(s.exportSaveCode().code, code, 'the restored game exports the same backup');
  s.flush(); s.close();
  const again = new GameSession({ ...deps, randomBytes: seededBytes(942) });
  await again.openProfile(id);
  assert.equal(again.state.morning, 55);
  assert.equal(again.exportSaveCode().code, code);
  again.close();
});
