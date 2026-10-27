// Casual four-digit PIN lock (SKv40 section 11). This is an application lock, not encryption.
import { b64urlEncode, b64urlDecode, FormatError } from './canonical.js';

export const PIN_ALGORITHM = 'pbkdf2-sha256-v1';
export const PIN_ITERATIONS = 100000;

export function isPinShape(pin) { return typeof pin === 'string' && /^[0-9]{4}$/.test(pin); }

function subtleOf(cryptoImpl) {
  const c = cryptoImpl || globalThis.crypto;
  if (!c || !c.subtle || typeof c.subtle.deriveBits !== 'function' || typeof c.getRandomValues !== 'function') {
    throw new FormatError('crypto-unavailable', 'This browser cannot check PINs, so protected progress stays closed here.');
  }
  return c;
}

export async function deriveVerifier(pin, saltBytes, cryptoImpl) {
  if (!isPinShape(pin)) throw new FormatError('bad-pin', 'A PIN is exactly four digits.');
  const c = subtleOf(cryptoImpl);
  const key = await c.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: PIN_ITERATIONS }, key, 256);
  return new Uint8Array(bits);
}

// Fresh random salt every time. The plaintext PIN is never stored.
export async function createPinSecurity(pin, cryptoImpl) {
  const c = subtleOf(cryptoImpl);
  if (!isPinShape(pin)) throw new FormatError('bad-pin', 'A PIN is exactly four digits.');
  const salt = c.getRandomValues(new Uint8Array(16));
  const verifier = await deriveVerifier(pin, salt, c);
  return { kind: 'pin', algorithm: PIN_ALGORITHM, iterations: PIN_ITERATIONS, salt: b64urlEncode(salt), verifier: b64urlEncode(verifier) };
}

export async function checkPin(security, pin, cryptoImpl) {
  if (!security || security.kind !== 'pin') throw new FormatError('not-protected', 'This progress has no PIN.');
  if (!isPinShape(pin)) return false;
  const got = await deriveVerifier(pin, b64urlDecode(security.salt), cryptoImpl);
  const want = b64urlDecode(security.verifier);
  let diff = got.length ^ want.length;
  for (let k = 0; k < Math.min(got.length, want.length); k++) diff |= got[k] ^ want[k];
  return diff === 0;
}
