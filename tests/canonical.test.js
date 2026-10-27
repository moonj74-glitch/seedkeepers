import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256Hex } from '../site/js/save/sha256.js';
import { canonicalize, parseStrict, parseCanonical, b64urlEncode, b64urlDecode, fromUtf8, utf8 } from '../site/js/save/canonical.js';

test('sha256 matches a reference implementation across sizes', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100003]) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 31 + n) & 255);
    assert.equal(sha256Hex(bytes), createHash('sha256').update(bytes).digest('hex'), `n=${n}`);
  }
  assert.equal(sha256Hex(utf8('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('canonical form: sorted keys, kept array order, no whitespace, minimal escapes', () => {
  assert.equal(canonicalize({ b: [3, 1], a: { d: null, c: true } }), '{"a":{"c":true,"d":null},"b":[3,1]}');
  assert.equal(canonicalize('é\n"\u0001'), '"é\\n\\"\\u0001"');
  assert.throws(() => canonicalize(1.5));
  assert.throws(() => canonicalize(-0));
  assert.throws(() => canonicalize(2 ** 53));
  assert.throws(() => canonicalize('\ud800'));
  assert.throws(() => canonicalize({ ['__proto__']: 1, ...JSON.parse('{"__proto__":1}') }));
});

test('strict parser rejects duplicates during parsing, unsafe keys, bad numbers and lone surrogates', () => {
  const cases = {
    '{"a":1,"a":2}': 'duplicate-key',
    '{"x":{"a":1,"a":1}}': 'duplicate-key',
    '{"__proto__":1}': 'unsafe-key',
    '{"constructor":1}': 'unsafe-key',
    '[1.5]': 'bad-number',
    '[1e3]': 'bad-number',
    '[-0]': 'bad-number',
    '[9007199254740992]': 'bad-number',
    '["\\ud800"]': 'lone-surrogate',
    '["\\udc00x"]': 'lone-surrogate',
    '[01]': 'malformed',
    '[1] ': 'malformed',
    '[1,]': 'malformed',
    '{"a":1}{': 'malformed',
    '"\u0001"': 'malformed',
    '[NaN]': 'malformed',
    '[Infinity]': 'malformed',
  };
  for (const [text, code] of Object.entries(cases)) {
    assert.throws(() => parseStrict(text), e => e.code === code, text);
  }
  assert.deepEqual(parseStrict('{"a":[1,-2,{"b":"\\u00e9"}]}'), { a: [1, -2, { b: 'é' }] });
});

test('canonical parsing rejects anything not already canonical', () => {
  for (const text of ['{"b":1,"a":2}', '{ "a":1}', '["\\u0041"]', '["\\/"]', '[1,\n2]']) {
    assert.throws(() => parseCanonical(text), e => e.code === 'noncanonical' || e.code === 'malformed', text);
  }
  assert.deepEqual(parseCanonical('{"a":2,"b":1}'), { a: 2, b: 1 });
});

test('base64url is unpadded and canonical', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 97 + 13) & 255);
    const s = b64urlEncode(bytes);
    assert.equal(s, Buffer.from(bytes).toString('base64url'));
    assert.deepEqual(b64urlDecode(s), bytes);
  }
  assert.throws(() => b64urlDecode('AAA='), /character/);
  assert.throws(() => b64urlDecode('A'), /length/);
  assert.throws(() => b64urlDecode('AB'), /padding bits/); // 'AB' has nonzero trailing bits
  assert.throws(() => b64urlDecode('AAB'), /padding bits/);
  assert.throws(() => b64urlDecode('AA+/'), /character/);
  assert.deepEqual(b64urlDecode('AA'), new Uint8Array([0]));
});

test('malformed UTF-8 is rejected', () => {
  assert.throws(() => fromUtf8(new Uint8Array([0xc3])), e => e.code === 'bad-utf8');
  assert.throws(() => fromUtf8(new Uint8Array([0xed, 0xa0, 0x80])), e => e.code === 'bad-utf8'); // encoded surrogate
  assert.equal(fromUtf8(utf8('Doña')), 'Doña');
});
