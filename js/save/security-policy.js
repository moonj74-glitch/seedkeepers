// PIN policy is independent of rotating progress. Both durable copies must agree;
// a partial write or damaged policy fails closed, never falls back to an older PIN.
import { canonicalize, parseCanonical, digestOf, exactKeys, b64urlDecode } from './canonical.js';
import { checkRecord } from './schema.js';

const key = (id, copy) => `seedkeepers:${id}:security-${copy}`;
export const POLICY_ERROR = 'This profile\'s PIN settings cannot be verified. Its saved copies were left untouched. Restore a downloaded backup as a new profile.';
export const sameSecurity = (a, b) => canonicalize(a) === canonicalize(b);

function checkSecurity(s) {
  if (!s || !['none', 'pin'].includes(s.kind)) throw new Error('Invalid PIN policy.');
  checkRecord(s.kind === 'pin' ? 'SecurityPin' : 'SecurityNone', s);
  if (s.kind === 'pin' && (b64urlDecode(s.salt).length !== 16 || b64urlDecode(s.verifier).length !== 32)) throw new Error('Invalid PIN policy.');
}

export function readSecurityPolicy(storage, id) {
  let a, b;
  try {
    a = storage.getItem(key(id, 'a')); b = storage.getItem(key(id, 'b'));
  } catch { return { status: 'blocked', unavailable: true, error: POLICY_ERROR }; }
  try {
    if (a === null && b === null) return { status: 'missing', error: POLICY_ERROR };
    if (typeof a !== 'string' || a !== b || a.length > 1024) throw new Error('Policy copies differ.');
    const p = parseCanonical(a);
    exactKeys(p, ['format', 'generation', 'security', 'sha256'], 'PIN policy');
    if (p.format !== 'SKSEC1' || !Number.isSafeInteger(p.generation) || p.generation < 1) throw new Error('Invalid policy version.');
    checkSecurity(p.security);
    const { sha256, ...body } = p;
    if (digestOf(body) !== sha256) throw new Error('Invalid policy checksum.');
    return { status: 'ok', security: p.security, generation: p.generation, text: a };
  } catch { return { status: 'blocked', error: POLICY_ERROR }; }
}

// Caller must hold this profile's Web Lock. initialize is only for a new profile
// or a readable pre-policy save; recovery must never initialize from old copies.
export function writeSecurityPolicy(storage, id, security, { initialize = false } = {}) {
  const old = readSecurityPolicy(storage, id);
  if (old.status !== 'ok' && !(initialize && old.status === 'missing')) return { ok: false, error: POLICY_ERROR };
  try {
    checkSecurity(security);
    const generation = (old.generation || 0) + 1;
    if (!Number.isSafeInteger(generation)) throw new Error('Policy counter is full.');
    const body = { format: 'SKSEC1', generation, security };
    const text = canonicalize({ ...body, sha256: digestOf(body) });
    storage.setItem(key(id, 'a'), text);
    storage.setItem(key(id, 'b'), text);
    const back = readSecurityPolicy(storage, id);
    if (back.status !== 'ok' || back.text !== text) throw new Error('Policy did not read back.');
    return { ok: true, ...back };
  } catch {
    // A first policy that did not fully land must not leave a half-written pair behind:
    // that would block this profile forever. Put back the exact prior state (no policy).
    if (initialize && old.status === 'missing') {
      try { storage.removeItem(key(id, 'a')); storage.removeItem(key(id, 'b')); } catch { /* stays blocked: fails closed */ }
    } else if (old.status === 'ok') {
      // The change was refused, so the policy before it still holds: put both copies back, or the
      // half-written pair would lock the player out for good.
      for (const copy of ['a', 'b']) { try { storage.setItem(key(id, copy), old.text); } catch { /* stays blocked: fails closed */ } }
      const back = readSecurityPolicy(storage, id);
      if (back.status === 'ok' && back.text === old.text) return { ok: false, kept: true, error: 'The PIN setting could not be saved here, so it stays as it was.' };
    }
    return { ok: false, error: POLICY_ERROR };
  }
}
