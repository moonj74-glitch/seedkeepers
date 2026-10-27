import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextState, draw, R, freshSeed } from '../site/js/core/rng.js';

test('xorshift32-v1 seed-1 golden outputs', () => {
  let x = 1;
  const out = [];
  for (let i = 0; i < 10; i++) { x = nextState(x); out.push(x); }
  assert.deepEqual(out, [270369, 67634689, 2647435461, 307599695, 2398689233, 745495504, 632435482, 435756210, 2005365029, 2916098932]);
});

test('bound 1 still consumes a draw', () => {
  const rng = { main: 1 };
  assert.equal(draw(rng, 'main', 1), 0);
  assert.equal(rng.main, 270369);
});

test('bounded draw follows r = state - 1 mod n when accepted', () => {
  const rng = { main: 1 };
  assert.equal(draw(rng, 'main', 2), (270369 - 1) % 2);
  assert.equal(draw(rng, 'main', 3), (67634689 - 1) % 3);
});

test('rejection sampling discards r >= limit and keeps drawing', () => {
  const n = 2147483649; // limit = 2147483649, so roughly half of draws are rejected
  const limit = R - (R % n);
  // find a seed whose first output is rejected
  let seed = 1;
  while (nextState(seed) - 1 < limit) seed++;
  const rng = { main: seed };
  let y = seed, steps = 0, want;
  for (;;) { y = nextState(y); steps++; if (y - 1 < limit) { want = (y - 1) % n; break; } }
  assert.ok(steps > 1);
  assert.equal(draw(rng, 'main', n), want);
  assert.equal(rng.main, y);
});

test('invalid bounds and states are rejected without advancing', () => {
  const rng = { main: 5 };
  for (const n of [0, -1, 1.5, NaN, R + 1, '2']) assert.throws(() => draw(rng, 'main', n));
  assert.equal(rng.main, 5);
  assert.throws(() => nextState(0));
  assert.throws(() => nextState(2 ** 32));
});

test('fresh seeds are nonzero', () => {
  let calls = 0;
  const bytes = () => (calls++ === 0 ? new Uint8Array(4) : new Uint8Array([0, 0, 0, 7]));
  assert.equal(freshSeed(bytes), 7);
});
