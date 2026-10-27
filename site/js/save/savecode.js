// Full Save Codes: "SKSAVE1." + base64url(canonical JSON envelope) (SKv40 section 9).
import {
  FormatError, canonicalize, parseCanonical, utf8, fromUtf8, b64urlEncode, b64urlDecode, digestOf, exactKeys,
} from './canonical.js';
import { FIELDS, LAYOUT, packState, unpackState } from './schema.js';
import { validateState } from './validate.js';

export const SAVE_PREFIX = 'SKSAVE1.';
export const SAVE_FORMAT = 'SKSAVE1';
export const SCHEMA_VERSION = 1;
export const MAX_ENVELOPE_BYTES = 6550148;
export const MAX_CODE_CHARS = 8733539;
// Allow bounded outer whitespace while refusing oversized input before trim/decoding.
export const MAX_RAW_CODE_CHARS = MAX_CODE_CHARS + 1024;

function matchingFields(fields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return false;
  const keys = Object.keys(fields), expected = Object.keys(FIELDS);
  return keys.length === expected.length && expected.every(k => Array.isArray(fields[k])
    && fields[k].length === FIELDS[k].length && FIELDS[k].every((v, i) => fields[k][i] === v));
}

// Builds the envelope object for a valid state.
export function makeEnvelope(state) {
  validateState(state);
  const payload = { layout: LAYOUT, fields: FIELDS, data: packState(state) };
  const body = { format: SAVE_FORMAT, schemaVersion: SCHEMA_VERSION, payload };
  return { ...body, sha256: digestOf(body) };
}

export function encodeSave(state) {
  const text = canonicalize(makeEnvelope(state));
  const bytes = utf8(text);
  if (bytes.length > MAX_ENVELOPE_BYTES) throw new FormatError('too-large', 'This save is larger than the format allows.');
  return SAVE_PREFIX + b64urlEncode(bytes);
}

// Classifies an envelope object. Unknown formats/versions are reported, never treated as corruption.
export function readEnvelope(env) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) throw new FormatError('bad-shape', 'Not a save.');
  if (env.format !== SAVE_FORMAT) throw new FormatError('unknown-format', 'This save was made by a different version of Seedkeepers.');
  if (env.schemaVersion !== SCHEMA_VERSION) throw new FormatError('unknown-version', 'This save was made by a newer version of Seedkeepers.');
  exactKeys(env, ['format', 'schemaVersion', 'payload', 'sha256'], 'Save');
  if (typeof env.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(env.sha256)) throw new FormatError('bad-checksum', 'The save checksum is malformed.');
  const { format, schemaVersion, payload } = env;
  exactKeys(payload, ['layout', 'fields', 'data'], 'Save payload');
  if (payload.layout !== LAYOUT) throw new FormatError('unknown-version', 'This save uses an unknown layout.');
  if (!matchingFields(payload.fields)) throw new FormatError('bad-fields', 'The save field dictionary does not match.');
  const state = unpackState(payload.data);
  validateState(state);
  // Only an exact, bounded and valid payload is worth serializing for its digest.
  if (digestOf({ format, schemaVersion, payload }) !== env.sha256) throw new FormatError('bad-checksum', 'The save does not match its checksum.');
  return state;
}

// Returns {ok, state, digest} or {ok:false, code, error}. Never throws for bad input.
export function decodeSave(code) {
  try {
    if (typeof code !== 'string') throw new FormatError('bad-code', 'Paste a Save Code.');
    if (code.length > MAX_RAW_CODE_CHARS) throw new FormatError('too-large', 'This code is longer than any Save Code can be.');
    const text0 = code.trim();
    if (text0.length > MAX_CODE_CHARS) throw new FormatError('too-large', 'This code is longer than any Save Code can be.');
    if (!text0.startsWith(SAVE_PREFIX)) {
      if (/^SKSAVE\d+\./.test(text0)) throw new FormatError('unknown-format', 'This save was made by a newer version of Seedkeepers.');
      throw new FormatError('bad-code', 'This is not a Seedkeepers Save Code.');
    }
    const bytes = b64urlDecode(text0.slice(SAVE_PREFIX.length));
    if (bytes.length > MAX_ENVELOPE_BYTES) throw new FormatError('too-large', 'This save is larger than the format allows.');
    const json = fromUtf8(bytes);
    if (json[0] !== '{') throw new FormatError('bad-shape', 'Not a save object.');
    const env = parseCanonical(json);
    const state = readEnvelope(env);
    return { ok: true, state, digest: env.sha256 };
  } catch (e) {
    if (e instanceof FormatError) return { ok: false, code: e.code, error: e.message };
    throw e;
  }
}
