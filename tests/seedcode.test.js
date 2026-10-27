import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeSeed, decodeSeed, crc16, seedCodeForLot } from '../site/js/save/seedcode.js';
import { Game, checkInvariants } from './helpers.js';
import { lotSize } from '../site/js/core/engine.js';

const VECTORS = {
  1: ['SK1-040G2081040YPY8', 'SK1-040G2081041EPWR', 'SK1-040G2081081E2WR'],
  2: ['SK1-040G4082040YQK8', 'SK1-040G4082041EQHR', 'SK1-040G4082081E3HR'],
  3: ['SK1-040G6083040YQ88', 'SK1-040G6083041EQAR', 'SK1-040G6083081E3AR'],
};
const PAIRS = [[1, 1], [1, 2], [2, 2]];

test('the nine specified Seed Code vectors encode and decode', () => {
  for (const crop of [1, 2, 3]) {
    PAIRS.forEach((pair, k) => {
      assert.equal(encodeSeed({ registry: 1, crop, pair }), VECTORS[crop][k]);
      assert.deepEqual(decodeSeed(VECTORS[crop][k]), { ok: true, seed: { registry: 1, crop, pair } });
      assert.equal(VECTORS[crop][k].length, 19);
    });
  }
});

test('CRC-16 is polynomial 0x8005, init 0, unreflected', () => {
  assert.equal(crc16([...'123456789'].map(c => c.charCodeAt(0))), 0xfee8); // CRC-16/UMTS check value
});

test('body accepts lowercase, O/I/L aliases, spaces and hyphens', () => {
  for (const v of ['SK1-040g2081040ypy8', 'SK1-04og 2081-04oy py8', 'SK1-040G2081040YPY8 ']) {
    assert.deepEqual(decodeSeed(v).seed, { registry: 1, crop: 1, pair: [1, 1] }, v);
  }
  assert.deepEqual(decodeSeed('SK1-040G2081O4IEPWR').seed.pair, [1, 2]);
  assert.deepEqual(decodeSeed('SK1-040G2081O4LEPWR').seed.pair, [1, 2]);
});

function bodyFor(bytes) {
  const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  while (bits.length % 5) bits += '0';
  let s = '';
  for (let i = 0; i < bits.length; i += 5) s += A[parseInt(bits.slice(i, i + 5), 2)];
  return s;
}
function forged(payload, padBits = null) {
  const c = crc16(payload);
  let body = bodyFor([...payload, c >> 8, c & 255]);
  if (padBits !== null) {
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    body = body.slice(0, -1) + A[A.indexOf(body.at(-1)) | padBits];
  }
  return 'SK1-' + body;
}

test('strict rejections', () => {
  const cases = {
    'sk1-040G2081040YPY8': 'bad-prefix',
    'SK2-040G2081040YPY8': 'bad-prefix',
    'SK1-040G2081040YPY': 'bad-length',
    'SK1-040G2081040YPY80': 'bad-length',
    'SK1-040G2081040YPYU': 'bad-char',
    'SK1-040G2081040YPY8!': 'bad-char',
    'SK1-040G2081040YPY8\t': 'bad-char',
    'SK1-040Ｇ2081040YPY8': 'bad-char',
    'SK1-040G2081040YPY9': 'bad-padding',
    'SK1-040G2081050YPY8': 'bad-checksum',
    'SK1-140G2081040YPY8': 'bad-checksum',
  };
  for (const [code, want] of Object.entries(cases)) assert.equal(decodeSeed(code).code, want, code);
  assert.equal(decodeSeed('SK1-' + '0'.repeat(300)).code, 'too-long');
  assert.equal(decodeSeed(null).code, 'bad-code');
  assert.equal(decodeSeed(forged([1, 1, 1, 1, 1, 1, 1], 1)).code, 'bad-padding');
  assert.equal(decodeSeed(forged([1, 1, 1, 1, 2, 1, 1])).code, 'wrong-locus');
  assert.equal(decodeSeed(forged([1, 7, 1, 1, 1, 1, 1])).code, 'unsupported', 'production rejects synthetic registry 7');
  assert.equal(decodeSeed(forged([1, 7, 1, 1, 1, 1, 1]), { registries: [1, 7] }).ok, true, 'registry 7 only where explicitly allowed');
  assert.equal(decodeSeed(forged([2, 1, 1, 1, 1, 1, 1])).code, 'unsupported');
  assert.equal(decodeSeed(forged([1, 1, 1, 2, 1, 1, 1])).code, 'unsupported');
  assert.equal(decodeSeed(forged([1, 1, 1, 1, 1, 3, 1])).code, 'unsupported');
  assert.equal(decodeSeed(forged([1, 1, 1, 1, 1, 2, 1])).code, 'unsupported', 'unsorted alleles');
  assert.equal(decodeSeed(forged([1, 1, 4, 1, 4, 1, 1])).code, 'unsupported');
});

test('export refuses unknown models, extra traits and mutations instead of stripping them', () => {
  assert.throws(() => encodeSeed({ registry: 2, crop: 1, pair: [1, 1] }), /Unknown seed model/);
  assert.throws(() => encodeSeed({ registry: 1, crop: 1, pair: [1, 1], mutation: true }), /cannot share/);
  assert.throws(() => encodeSeed({ registry: 1, crop: 1, pair: [1, 1], traits: [] }), /cannot share/);
  assert.throws(() => encodeSeed({ registry: 1, crop: 1, pair: [2, 1] }), /Invalid alleles/);
  assert.throws(() => encodeSeed({ registry: 1, crop: 4, pair: [1, 1] }), /Unknown crop/);
  assert.throws(() => encodeSeed({ registry: 1, crop: 1.5, pair: [1, 1] }), /Unknown crop/);
});

test('sharing copies a seed without consuming it; importing makes a gift with no ancestry or credit', () => {
  const g = Game.tutorialDone();
  const lot = g.s.lots.find(l => l.look === 'wrinkled');
  const before = structuredClone(g.s);
  const code = seedCodeForLot(g.s, lot.batchId, 'wrinkled');
  assert.equal(code, VECTORS[1][2]);
  assert.deepEqual(g.s, before, 'nothing consumed');
  const r = decodeSeed(code);
  const res = g.act('acceptGift', { crop: r.seed.crop, pair: r.seed.pair });
  const gift = g.lot(res.batchId, 'wrinkled');
  assert.equal(gift.origin, 'gift');
  assert.equal(gift.motherId, null);
  assert.equal(lotSize(gift), 1);
  assert.equal(gift.knowledge.possibilities, 4);
  assert.deepEqual(g.s.library, before.library, 'no automatic discovery');
  checkInvariants(g.s);
});
