import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { deriveVerifier, createPinSecurity, checkPin, isPinShape } from '../site/js/save/pin.js';
import { b64urlEncode } from '../site/js/save/canonical.js';
import { Game } from './helpers.js';
import { encodeSave, decodeSave } from '../site/js/save/savecode.js';

const SALT = Uint8Array.from({ length: 16 }, (_, i) => i);

test('synthetic verifier fixture: PIN 0427 with salt 00..0f', async () => {
  const v = await deriveVerifier('0427', SALT, webcrypto);
  assert.equal(b64urlEncode(v), 'iED_xe0WEi2bFBEqM8G7uZ7HsFyNGpfD7r4HVDbR7tQ');
});

test('PINs are exactly four ASCII digits', () => {
  for (const ok of ['0000', '0427', '9999']) assert.ok(isPinShape(ok));
  for (const bad of ['427', '04270', 'abcd', '٠٤٢٧', '０４２７', ' 042', 4270, null]) assert.ok(!isPinShape(bad), String(bad));
});

test('new PIN security uses a fresh random salt and never stores the PIN', async () => {
  const a = await createPinSecurity('0427', webcrypto);
  const b = await createPinSecurity('0427', webcrypto);
  assert.equal(a.kind, 'pin');
  assert.equal(a.algorithm, 'pbkdf2-sha256-v1');
  assert.equal(a.iterations, 100000);
  assert.equal(a.salt.length, 22);
  assert.equal(a.verifier.length, 43);
  assert.notEqual(a.salt, b.salt, 'fresh salt');
  assert.notEqual(a.salt, b64urlEncode(SALT), 'never the fixture salt');
  assert.ok(await checkPin(a, '0427', webcrypto));
  assert.ok(!(await checkPin(a, '0428', webcrypto)));
  assert.ok(!(await checkPin(a, '427', webcrypto)));
  const g = Game.skipped();
  g.s.security = a;
  const code = encodeSave(g.s);
  const text = Buffer.from(code.slice(8), 'base64url').toString('utf8');
  assert.ok(!text.includes('0427'), 'plaintext PIN not in the save');
  assert.deepEqual(decodeSave(code).state.security, a, 'verifier preserved through export');
});

test('without cryptographic support the protected operation is refused, not downgraded', async () => {
  await assert.rejects(() => createPinSecurity('0427', {}), e => e.code === 'crypto-unavailable');
  const sec = { kind: 'pin', algorithm: 'pbkdf2-sha256-v1', iterations: 100000, salt: b64urlEncode(SALT), verifier: 'iED_xe0WEi2bFBEqM8G7uZ7HsFyNGpfD7r4HVDbR7tQ' };
  await assert.rejects(() => checkPin(sec, '0427', { getRandomValues: () => {} }), e => e.code === 'crypto-unavailable');
  assert.ok(await checkPin(sec, '0427', webcrypto));
});
