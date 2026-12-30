// xorshift32-v1 and unbiased bounded sampling (SKv40 section 4).

export const RNG_ALGORITHM = 'xorshift32-v1';
export const R = 4294967295;

export function isValidSeed(x) {
  return Number.isInteger(x) && x >= 1 && x <= R;
}

export function nextState(x) {
  if (!isValidSeed(x)) throw new RangeError('RNG state must be a nonzero uint32');
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5; x >>>= 0;
  return x;
}

// Draws from rng[key] (rng is the State.rng object), advancing it in place.
// Bound 1 still consumes a draw.
export function draw(rng, key, n) {
  if (!Number.isInteger(n) || n < 1 || n > R) throw new RangeError('bound must be a positive integer');
  const limit = R - (R % n);
  for (;;) {
    rng[key] = nextState(rng[key]);
    const r = rng[key] - 1;
    if (r < limit) return r % n;
  }
}

// Nonzero uint32 seed from a byte source (crypto.getRandomValues in browsers).
export function freshSeed(randomBytes) {
  for (;;) {
    const b = randomBytes(4);
    const x = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
    if (x !== 0) return x;
  }
}
