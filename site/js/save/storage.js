// Local profile storage (SKv40 section 9): checksum envelopes, read-back verification,
// previous-copy rotation, opening snapshots and recovery. No multi-key transactions are claimed.
import { FormatError, canonicalize, parseCanonical, digestOf, exactKeys } from './canonical.js';
import { makeEnvelope, readEnvelope } from './savecode.js';
import { readSecurityPolicy, writeSecurityPolicy, sameSecurity, POLICY_ERROR } from './security-policy.js';

export const INDEX_KEY = 'seedkeepers:profiles';
export const PROFILE_FORMAT = 'SKPROFILES1';
export const ROTATE_ACTIVE_MS = 10 * 60 * 1000;
export const slotKey = (id, kind) => `seedkeepers:${id}:${kind}`;
const HEX32 = /^[0-9a-f]{32}$/;

function get(storage, key) { try { return storage.getItem(key); } catch { return undefined; } }
function put(storage, key, text) {
  try { storage.setItem(key, text); } catch (e) {
    const observed = get(storage, key);
    if (observed === text) return { ok: true };
    return { ok: false, uncertain: observed === undefined, error: e && e.name === 'QuotaExceededError' ? 'Storage is full.' : 'The browser refused to save.' };
  }
  const back = get(storage, key);
  if (back === text) return { ok: true };
  return { ok: false, uncertain: true, error: 'The saved copy did not read back correctly.' };
}

// ---- slots

export function buildSlot({ localRevision, previousRotatedAtActiveMs, savedAtMs, save, policyRequired = false }) {
  const body = { storageFormat: 1, localRevision, previousRotatedAtActiveMs, savedAtMs, save, ...(policyRequired ? { policyRequired: true } : {}) };
  const slot = { ...body, sha256: digestOf(body) };
  return { slot, text: canonicalize(slot) };
}

// -> {status:'ok', slot, state, text} | {status:'missing'|'unavailable'} | {status:'unknown', text} | {status:'corrupt', text, error}
export function readSlot(text) {
  if (text === null) return { status: 'missing' };
  if (text === undefined) return { status: 'unavailable' };
  let obj;
  try { obj = parseCanonical(text); } catch (e) { return { status: 'corrupt', text, error: e.message }; }
  if (obj && typeof obj === 'object' && !Array.isArray(obj) && Number.isSafeInteger(obj.storageFormat) && obj.storageFormat !== 1) {
    return { status: 'unknown', text };
  }
  try {
    exactKeys(obj, ['storageFormat', 'localRevision', 'previousRotatedAtActiveMs', 'savedAtMs', 'save', 'sha256', ...(Object.hasOwn(obj, 'policyRequired') ? ['policyRequired'] : [])], 'Slot');
    if (Object.hasOwn(obj, 'policyRequired') && obj.policyRequired !== true) throw new FormatError('bad-shape', 'Invalid PIN policy marker.');
    for (const k of ['localRevision', 'previousRotatedAtActiveMs', 'savedAtMs']) {
      if (!Number.isSafeInteger(obj[k]) || obj[k] < 0) throw new FormatError('bad-shape', 'Slot counters are invalid.');
    }
    const { sha256, ...body } = obj;
    if (digestOf(body) !== sha256) throw new FormatError('bad-checksum', 'The saved copy does not match its checksum.');
    const state = readEnvelope(obj.save);
    return { status: 'ok', slot: obj, state, text };
  } catch (e) {
    if (e instanceof FormatError && (e.code === 'unknown-format' || e.code === 'unknown-version')) return { status: 'unknown', text };
    if (e instanceof FormatError) return { status: 'corrupt', text, error: e.message };
    throw e;
  }
}

export function readSlotAt(storage, id, kind) { return readSlot(get(storage, slotKey(id, kind))); }

// ---- profile index

export function readIndex(storage) {
  const text = get(storage, INDEX_KEY);
  if (text === undefined) return { status: 'unavailable' };
  if (text === null) return { status: 'ok', ids: [], missing: true };
  try {
    const obj = parseCanonical(text);
    const isObj = obj && typeof obj === 'object' && !Array.isArray(obj);
    if (isObj && typeof obj.format === 'string' && obj.format !== PROFILE_FORMAT) return { status: 'unknown' };
    if (isObj && obj.format === PROFILE_FORMAT && Number.isSafeInteger(obj.schemaVersion) && obj.schemaVersion !== 1) return { status: 'unknown' };
    exactKeys(obj, ['format', 'schemaVersion', 'payload', 'sha256'], 'Profile list');
    const { sha256, ...body } = obj;
    if (digestOf(body) !== sha256) throw new FormatError('bad-checksum', 'Profile list checksum.');
    exactKeys(obj.payload, ['profileIds'], 'Profile list payload');
    const ids = obj.payload.profileIds;
    if (!Array.isArray(ids) || !ids.every(x => typeof x === 'string' && HEX32.test(x)) || !ids.every((x, k) => k === 0 || ids[k - 1] < x)) {
      throw new FormatError('bad-shape', 'Profile IDs must be unique and sorted.');
    }
    return { status: 'ok', ids: [...ids] };
  } catch (e) {
    if (e instanceof FormatError) return { status: 'corrupt', error: e.message };
    throw e;
  }
}

export function indexText(ids) {
  const body = { format: PROFILE_FORMAT, schemaVersion: 1, payload: { profileIds: [...new Set(ids)].sort() } };
  return canonicalize({ ...body, sha256: digestOf(body) });
}

export function registerProfile(storage, id) {
  const idx = readIndex(storage);
  if (idx.status !== 'ok') return { ok: false, error: 'The profile list cannot be updated safely.' };
  if (idx.ids.includes(id)) return { ok: true };
  return put(storage, INDEX_KEY, indexText([...idx.ids, id]));
}

export function listProfiles(storage) {
  const idx = readIndex(storage);
  const known = idx.status === 'ok' ? idx.ids : [];
  const orphans = [];
  try {
    for (let k = 0; k < storage.length; k++) {
      const m = /^seedkeepers:([0-9a-f]{32}):current$/.exec(storage.key(k) || '');
      if (m && !known.includes(m[1])) orphans.push(m[1]);
    }
  } catch { /* listing is best effort */ }
  const describe = (id, listed) => {
    const cur = readSlotAt(storage, id, 'current');
    const base = { id, listed, status: cur.status };
    if (cur.status !== 'ok') return base;
    const s = cur.state;
    return {
      ...base, savedAtMs: cur.slot.savedAtMs, morning: s.morning, labelPreset: s.profile.labelPreset,
      iconPreset: s.profile.iconPreset, protected: s.security.kind === 'pin',
      requestsDone: s.requests.filter(r => r.status === 'complete').length,
    };
  };
  return { indexStatus: idx.status, profiles: [...known.map(id => describe(id, true)), ...orphans.sort().map(id => describe(id, false))] };
}

// ---- writing

// Writes a verified current slot. Validates the prospective data before touching anything.
// -> verified | failed | uncertain | conflict | blocked | invalid
export function writeCurrent(storage, id, state, { now, expectedLocalRevision = null } = {}) {
  let save;
  try { save = makeEnvelope(state); } catch (e) { return { status: 'invalid', error: e.message }; }
  const cur = readSlotAt(storage, id, 'current');
  if (cur.status === 'unknown') return { status: 'blocked', error: 'A newer version of Seedkeepers saved this profile. It was left untouched.' };
  if (cur.status === 'unavailable') return { status: 'failed', error: 'Storage is not available.' };
  let policy = readSecurityPolicy(storage, id);
  if (policy.status === 'missing' && cur.status === 'missing') {
    const p = writeSecurityPolicy(storage, id, state.security, { initialize: true });
    if (!p.ok) return { status: 'failed', error: p.error };
    policy = p;
  }
  if (policy.unavailable) return { status: 'failed', error: POLICY_ERROR };
  if (policy.status !== 'ok' || !sameSecurity(state.security, policy.security)) return { status: 'blocked', error: POLICY_ERROR };
  if (cur.status === 'ok' && expectedLocalRevision !== null && cur.slot.localRevision !== expectedLocalRevision) {
    return { status: 'conflict', error: 'Another copy of the game saved this profile.', found: cur.slot.localRevision };
  }
  const base = cur.status === 'ok' ? cur.slot.localRevision : (expectedLocalRevision ?? 0);
  if (base >= Number.MAX_SAFE_INTEGER) return { status: 'failed', error: 'The save counter is full.' };
  let previousRotatedAtActiveMs = cur.status === 'ok' ? cur.slot.previousRotatedAtActiveMs : state.activeMs;
  let rotated = false, rotateError = null;
  if (cur.status === 'ok') {
    const prev = readSlotAt(storage, id, 'previous');
    const due = state.activeMs - cur.slot.previousRotatedAtActiveMs >= ROTATE_ACTIVE_MS || prev.status === 'missing'
      || state.activeMs < cur.slot.previousRotatedAtActiveMs; // a backup with less play time took this game's place
    if (due && (prev.status === 'unknown' || prev.status === 'unavailable')) {
      rotateError = prev.status === 'unknown' ? 'A newer version of Seedkeepers saved this profile. It was left untouched.' : 'Storage is not available.';
    } else if (due) {
      const r = put(storage, slotKey(id, 'previous'), cur.text);
      if (r.ok) { rotated = true; previousRotatedAtActiveMs = state.activeMs; } else rotateError = r.error;
    }
  }
  const { slot, text } = buildSlot({ localRevision: base + 1, previousRotatedAtActiveMs, savedAtMs: now, save, policyRequired: true });
  const w = put(storage, slotKey(id, 'current'), text);
  if (w.ok) return { status: 'verified', localRevision: slot.localRevision, digest: slot.sha256, text, rotated, rotateError };
  if (w.uncertain) return { status: 'uncertain', error: w.error, attemptedText: text, priorText: cur.text ?? null, localRevision: slot.localRevision, digest: slot.sha256, rotated, rotateError };
  return { status: 'failed', error: w.error, rotated };
}

// Resolves an uncertain write by reading the slot back.
export function reconcileWrite(storage, id, pending) {
  const text = get(storage, slotKey(id, 'current'));
  if (text === undefined) return { status: 'pending' };
  if (text === pending.attemptedText) return { status: 'verified', localRevision: pending.localRevision, digest: pending.digest, text };
  if (text === pending.priorText) return { status: 'not-written' };
  const r = readSlot(text);
  if (r.status === 'ok') return { status: 'diverged', localRevision: r.slot.localRevision };
  return { status: 'unreadable' };
}

// Opening snapshot: a verified copy of current taken when the profile opens.
export function writeSession(storage, id, currentText) {
  const old = readSlotAt(storage, id, 'session');
  if (old.status === 'unknown') return { ok: false, error: 'A newer version of Seedkeepers saved this profile. It was left untouched.' };
  if (old.status === 'unavailable') return { ok: false, error: 'Storage is not available.' };
  return put(storage, slotKey(id, 'session'), currentText);
}

// ---- opening and recovery

export function inspectProfile(storage, id) {
  const current = readSlotAt(storage, id, 'current');
  const previous = readSlotAt(storage, id, 'previous');
  const session = readSlotAt(storage, id, 'session');
  const options = [];
  for (const [source, r] of [['previous', previous], ['session', session]]) {
    if (r.status === 'ok') options.push({ source, savedAtMs: r.slot.savedAtMs, morning: r.state.morning, localRevision: r.slot.localRevision });
  }
  return { current, previous, session, options };
}

// Replaces an unreadable current copy with a verified backup. The unreadable copy is kept under :broken.
export function recoverFrom(storage, id, source, { now, authorizedPolicy = null }) {
  const info = inspectProfile(storage, id);
  if (info.current.status === 'ok') return { status: 'not-needed' };
  if (info.current.status === 'unknown') return { status: 'blocked', error: 'A newer version saved this profile; it was left untouched.' };
  if (!['missing', 'corrupt'].includes(info.current.status)) return { status: 'blocked', error: 'Storage is not available.' };
  const policy = readSecurityPolicy(storage, id);
  if (policy.status !== 'ok' || (policy.security.kind === 'pin' && authorizedPolicy !== policy.text)) return { status: 'blocked', error: POLICY_ERROR };
  const chosen = info[source];
  if (!chosen || chosen.status !== 'ok') return { status: 'failed', error: 'That backup is not readable.' };
  if (info.current.status === 'corrupt') {
    const b = put(storage, slotKey(id, 'broken'), info.current.text);
    if (!b.ok) return { status: 'failed', error: 'The damaged copy could not be set aside, so nothing was changed.' };
  }
  const revs = [info.previous, info.session].filter(r => r.status === 'ok').map(r => r.slot.localRevision);
  const state = { ...chosen.state, security: policy.security };
  if (Math.max(0, ...revs) >= Number.MAX_SAFE_INTEGER) return { status: 'blocked', error: 'The save counter is full.' };
  const { slot, text } = buildSlot({
    localRevision: Math.max(0, ...revs) + 1, previousRotatedAtActiveMs: chosen.state.activeMs, savedAtMs: now, save: makeEnvelope(state), policyRequired: true,
  });
  const w = put(storage, slotKey(id, 'current'), text);
  if (!w.ok) return { status: w.uncertain ? 'uncertain' : 'failed', error: w.error };
  return { status: 'verified', state, localRevision: slot.localRevision, text };
}

// Creates a profile: verified save first, then verified index registration. Success needs both.
export function createProfile(storage, state, { id, now }) {
  if (!HEX32.test(id)) return { status: 'failed', error: 'Bad profile ID.' };
  const idx = readIndex(storage);
  if (idx.status !== 'ok') return { status: 'failed', error: 'The profile list cannot be updated safely.' };
  if (idx.ids.includes(id) || get(storage, slotKey(id, 'current')) !== null) return { status: 'failed', error: 'Profile ID already in use.' };
  const w = writeCurrent(storage, id, state, { now });
  if (w.status !== 'verified') return { status: 'failed', error: w.error, write: w };
  const r = registerProfile(storage, id);
  if (!r.ok) return { status: 'partial', id, error: 'Your progress was saved, but the profile list could not be updated. It will appear under Found progress.', write: w };
  return { status: 'verified', id, localRevision: w.localRevision, digest: w.digest, text: w.text };
}
