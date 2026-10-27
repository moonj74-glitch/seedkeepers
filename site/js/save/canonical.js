// Canonical JSON, strict parsing, UTF-8 and base64url (SKv40 section 9).
import { sha256Hex } from './sha256.js';

export class FormatError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const bad = (code, msg) => { throw new FormatError(code, msg); };

export const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 64;

function hasLoneSurrogate(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (!(d >= 0xdc00 && d <= 0xdfff)) return true;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}

// Recursively sorted keys (UTF-16 code unit order), array order kept, no whitespace.
export function canonicalize(v, depth = 0) {
  if (depth > MAX_DEPTH) bad('too-deep', 'Nesting is too deep.');
  if (v === null) return 'null';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (typeof v === 'number') {
    if (!Number.isSafeInteger(v) || Object.is(v, -0)) bad('bad-number', 'Only safe integers are allowed.');
    return String(v);
  }
  if (typeof v === 'string') {
    if (hasLoneSurrogate(v)) bad('lone-surrogate', 'Text contains an invalid character.');
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return `[${v.map(x => canonicalize(x, depth + 1)).join(',')}]`;
  if (typeof v === 'object') {
    const keys = Object.keys(v).sort();
    return `{${keys.map(k => {
      if (UNSAFE_KEYS.has(k)) bad('unsafe-key', 'Unsafe field name.');
      return `${canonicalize(k, depth + 1)}:${canonicalize(v[k], depth + 1)}`;
    }).join(',')}}`;
  }
  bad('bad-value', 'Unsupported value.');
}

// Strict parser: duplicate keys detected while parsing, unsafe keys, integers only.
export function parseStrict(text) {
  let i = 0;
  const n = text.length;
  const fail = (code, msg) => bad(code, msg || `Malformed JSON at ${i}.`);
  const value = depth => {
    if (depth > MAX_DEPTH) fail('too-deep', 'Nesting is too deep.');
    const c = text[i];
    if (c === '{') {
      i++;
      const obj = {};
      const seen = new Set();
      if (text[i] === '}') { i++; return obj; }
      for (;;) {
        if (text[i] !== '"') fail('malformed');
        const k = string();
        if (seen.has(k)) fail('duplicate-key', `Duplicate field "${k}".`);
        if (UNSAFE_KEYS.has(k)) fail('unsafe-key', 'Unsafe field name.');
        seen.add(k);
        if (text[i] !== ':') fail('malformed');
        i++;
        obj[k] = value(depth + 1);
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return obj; }
        fail('malformed');
      }
    }
    if (c === '[') {
      i++;
      const arr = [];
      if (text[i] === ']') { i++; return arr; }
      for (;;) {
        arr.push(value(depth + 1));
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return arr; }
        fail('malformed');
      }
    }
    if (c === '"') return string();
    if (text.startsWith('true', i)) { i += 4; return true; }
    if (text.startsWith('false', i)) { i += 5; return false; }
    if (text.startsWith('null', i)) { i += 4; return null; }
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    fail('malformed');
  };
  const number = () => {
    const m = /^-?(0|[1-9][0-9]*)([.eE][-+0-9.eE]*)?/.exec(text.slice(i, i + 40));
    if (!m) fail('bad-number', 'Invalid number.');
    if (m[2]) fail('bad-number', 'Fractions and exponents are not allowed.');
    if (m[0] === '-0') fail('bad-number', 'Negative zero is not allowed.');
    const v = Number(m[0]);
    if (!Number.isSafeInteger(v)) fail('bad-number', 'Number is outside the safe integer range.');
    i += m[0].length;
    return v;
  };
  const string = () => {
    i++;
    let out = '';
    for (;;) {
      if (i >= n) fail('malformed', 'Unterminated string.');
      const c = text.charCodeAt(i);
      if (c === 0x22) { i++; break; }
      if (c < 0x20) fail('malformed', 'Control character in string.');
      if (c === 0x5c) {
        const e = text[i + 1];
        const map = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e in map) { out += map[e]; i += 2; continue; }
        if (e === 'u') {
          const h = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(h)) fail('malformed', 'Bad escape.');
          out += String.fromCharCode(parseInt(h, 16));
          i += 6;
          continue;
        }
        fail('malformed', 'Bad escape.');
      }
      out += text[i];
      i++;
    }
    if (hasLoneSurrogate(out)) fail('lone-surrogate', 'Text contains an invalid character.');
    return out;
  };
  const v = value(0);
  if (i !== n) fail('malformed', 'Unexpected data after the end.');
  return v;
}

// Parse and require the text to already be canonical.
export function parseCanonical(text) {
  const v = parseStrict(text);
  if (canonicalize(v) !== text) bad('noncanonical', 'Data is not in canonical form.');
  return v;
}

const enc = new TextEncoder();
export function utf8(s) { return enc.encode(s); }
export function fromUtf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { bad('bad-utf8', 'Malformed UTF-8.'); }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_INDEX = new Map([...B64].map((c, k) => [c, k]));

export function b64urlEncode(bytes) {
  let out = '';
  let k = 0;
  for (; k + 2 < bytes.length; k += 3) {
    const x = (bytes[k] << 16) | (bytes[k + 1] << 8) | bytes[k + 2];
    out += B64[x >> 18] + B64[(x >> 12) & 63] + B64[(x >> 6) & 63] + B64[x & 63];
  }
  const rest = bytes.length - k;
  if (rest === 1) { const x = bytes[k] << 16; out += B64[x >> 18] + B64[(x >> 12) & 63]; }
  else if (rest === 2) { const x = (bytes[k] << 16) | (bytes[k + 1] << 8); out += B64[x >> 18] + B64[(x >> 12) & 63] + B64[(x >> 6) & 63]; }
  return out;
}

export function b64urlDecode(s) {
  if (typeof s !== 'string') bad('bad-base64', 'Expected text.');
  if (s.length % 4 === 1) bad('bad-base64', 'Invalid length.');
  const full = Math.floor(s.length / 4), rest = s.length % 4;
  const out = new Uint8Array(full * 3 + (rest ? rest - 1 : 0));
  const val = c => { const v = B64_INDEX.get(c); if (v === undefined) bad('bad-base64', 'Invalid character.'); return v; };
  let o = 0, k = 0;
  for (let b = 0; b < full; b++, k += 4) {
    const x = (val(s[k]) << 18) | (val(s[k + 1]) << 12) | (val(s[k + 2]) << 6) | val(s[k + 3]);
    out[o++] = x >> 16; out[o++] = (x >> 8) & 255; out[o++] = x & 255;
  }
  if (rest === 2) {
    const x = (val(s[k]) << 18) | (val(s[k + 1]) << 12);
    if (x & 0xffff) bad('bad-base64', 'Noncanonical padding bits.');
    out[o++] = x >> 16;
  } else if (rest === 3) {
    const x = (val(s[k]) << 18) | (val(s[k + 1]) << 12) | (val(s[k + 2]) << 6);
    if (x & 0xff) bad('bad-base64', 'Noncanonical padding bits.');
    out[o++] = x >> 16; out[o++] = (x >> 8) & 255;
  }
  return out;
}

export function digestOf(value) { return sha256Hex(utf8(canonicalize(value))); }

export function exactKeys(obj, keys, what) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) bad('bad-shape', `${what} must be an object.`);
  const got = Object.keys(obj);
  if (got.length !== keys.length || !keys.every(k => Object.hasOwn(obj, k))) bad('unknown-field', `${what} has missing or unknown fields.`);
}
