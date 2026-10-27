import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startImportJob } from '../site/js/runtime/import-job.js';
import { MAX_RAW_CODE_CHARS } from '../site/js/save/savecode.js';

function setup() {
  let fired, terminated = 0, sent;
  const worker = { postMessage: x => { sent = x; }, terminate: () => terminated++ };
  const job = startImportJob('SKSAVE1.test', { workerFactory: () => worker, setTimer: f => { fired = f; return 1; }, clearTimer() {} });
  return { worker, job, expire: () => fired(), terminated: () => terminated, sent: () => sent };
}
test('backup checks run in worker and release it after a result', async () => {
  const x = setup(); assert.equal(x.sent(), 'SKSAVE1.test');
  x.worker.onmessage({ data: { ok: false, error: 'Bad checksum' } });
  assert.equal((await x.job.promise).error, 'Bad checksum'); assert.equal(x.terminated(), 1);
});
test('cancelled and timed-out backup checks terminate worker and ignore late results', async () => {
  for (const reason of ['cancel', 'timeout']) {
    const x = setup(); if (reason === 'cancel') x.job.cancel(); else x.expire();
    x.worker.onmessage({ data: { ok: true, state: {} } });
    assert.equal((await x.job.promise).ok, false); assert.equal(x.terminated(), 1);
  }
});
test('worker startup failure never falls back to main-thread parsing', async () => {
  const x = startImportJob('SKSAVE1.test', { workerFactory() { throw new Error('unavailable'); } });
  assert.match((await x.promise).error, /background/);
});
test('oversized backup rejected before worker construction or copying', async () => {
  let called = false;
  const x = startImportJob(' '.repeat(MAX_RAW_CODE_CHARS + 1), { workerFactory() { called = true; } });
  assert.equal((await x.promise).ok, false); assert.equal(called, false);
});
