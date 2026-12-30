// Seed Codes: SK1- + Crockford base32 of 7 payload bytes + CRC-16 (SKv40 section 12).
import { FormatError } from './canonical.js';

export const SEED_PREFIX = 'SK1-';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX_RAW = 256;
const PRODUCTION_REGISTRIES = [1];

export function crc16(bytes) {
  let c = 0;
  for (const b of bytes) {
    c ^= b << 8;
    for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x8005) & 0xffff : (c << 1) & 0xffff;
  }
  return c;
}

function base32(bytes) {
  let acc = 0, bits = 0, out = '';
  for (const b of bytes) {
    acc = (acc << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(acc >> (bits - 5)) & 31]; bits -= 5; }
    acc &= (1 << bits) - 1;
  }
  if (bits) out += ALPHABET[(acc << (5 - bits)) & 31];
  return out;
}

const bad = (code, msg) => { throw new FormatError(code, msg); };

// seed: {registry, crop, pair}. Anything else (unknown model, extra traits, mutations) is refused.
export function encodeSeed(seed) {
  if (!seed || typeof seed !== 'object') bad('bad-seed', 'Not a seed.');
  const keys = Object.keys(seed).sort().join(',');
  if (keys !== 'crop,pair,registry') bad('unsupported', 'This seed carries traits a Seed Code cannot share.');
  const { registry, crop, pair } = seed;
  if (registry !== 1) bad('unsupported', 'Unknown seed model.');
  if (![1, 2, 3].includes(crop)) bad('bad-seed', 'Unknown crop.');
  if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(a => a === 1 || a === 2) || pair[0] > pair[1]) bad('bad-seed', 'Invalid alleles.');
  const payload = [1, registry, crop, 1, crop, pair[0], pair[1]];
  for (const b of payload) if (!Number.isInteger(b) || b < 0 || b > 255) bad('bad-seed', 'Invalid byte.');
  const c = crc16(payload);
  return SEED_PREFIX + base32([...payload, c >> 8, c & 0xff]);
}

export function decodeSeed(raw, { registries = PRODUCTION_REGISTRIES } = {}) {
  try {
    if (typeof raw !== 'string') bad('bad-code', 'Paste a Seed Code.');
    if (raw.length > MAX_RAW) bad('too-long', 'That is too long to be a Seed Code.');
    if (!raw.startsWith(SEED_PREFIX)) bad('bad-prefix', 'Seed Codes start with SK1-.');
    let body = '';
    for (const ch of raw.slice(SEED_PREFIX.length)) {
      if (ch === ' ' || ch === '-') continue;
      let c = ch.charCodeAt(0) < 128 ? ch.toUpperCase() : ch;
      if (c === 'O') c = '0';
      else if (c === 'I' || c === 'L') c = '1';
      if (!ALPHABET.includes(c) || c.length !== 1) bad('bad-char', 'That code has a character Seed Codes never use.');
      body += c;
    }
    if (body.length !== 15) bad('bad-length', 'That code is the wrong length.');
    let acc = 0n;
    for (const c of body) acc = (acc << 5n) | BigInt(ALPHABET.indexOf(c));
    if (acc & 7n) bad('bad-padding', 'That code is not valid.');
    acc >>= 3n;
    const bytes = [];
    for (let k = 8; k >= 0; k--) bytes.push(Number((acc >> BigInt(k * 8)) & 255n));
    const payload = bytes.slice(0, 7);
    if (((bytes[7] << 8) | bytes[8]) !== crc16(payload)) bad('bad-checksum', 'That code has a typo somewhere.');
    const [format, registry, crop, n, locus, a, b] = payload;
    if (format !== 1) bad('unsupported', 'This code was made by a newer version.');
    if (!registries.includes(registry)) bad('unsupported', 'This code uses an unknown seed registry.');
    if (n !== 1) bad('unsupported', 'This code carries more than one trait.');
    if (![1, 2, 3].includes(crop)) bad('unsupported', 'Unknown crop.');
    if (locus !== crop) bad('wrong-locus', 'That code does not match its crop.');
    if (![1, 2].includes(a) || ![1, 2].includes(b) || a > b) bad('unsupported', 'Unsupported alleles.');
    return { ok: true, seed: { registry, crop, pair: [a, b] } };
  } catch (e) {
    if (e instanceof FormatError) return { ok: false, code: e.code, error: e.message };
    throw e;
  }
}

// Seed Code for one seed on the shelf. Sharing copies the seed; nothing is consumed.
export function seedCodeForLot(state, batchId, look, ordinal) {
  const lot = state.lots.find(l => l.batchId === batchId && l.look === look);
  if (!lot) bad('no-lot', 'That seed lot is not on your shelf.');
  const ords = lot.groups.flatMap(g => g.ordinals);
  const o = ordinal === undefined ? Math.min(...ords) : ordinal;
  const g = lot.groups.find(x => x.ordinals.includes(o));
  if (!g) bad('no-seed', 'That seed is not in the lot.');
  return encodeSeed({ registry: state.registry, crop: lot.crop, pair: [g.alleleA, g.alleleB] });
}
