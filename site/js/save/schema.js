// Exact semantic save schema, field dictionary and row packing (SKv40 sections 8-9).
import { FormatError } from './canonical.js';

const MAXU = Number.MAX_SAFE_INTEGER;
const bad = (path, msg) => { throw new FormatError('bad-shape', `${path}: ${msg}`); };

// ---- type descriptors
const int = (min, max) => ({ t: 'int', min, max });
const U = int(0, MAXU), ID = int(1, MAXU), U32 = int(1, 4294967295);
const bool = { t: 'bool' };
const en = (...values) => ({ t: 'enum', values });
const lit = v => ({ t: 'lit', v });
const str = re => ({ t: 'str', re });
const opt = of => ({ t: 'opt', of });
const arr = (of, max, exact = false) => ({ t: 'arr', of, max, exact });
const tup = (...items) => ({ t: 'tup', items });
const rec = name => ({ t: 'rec', name });
const union = (...names) => ({ t: 'union', names });
const pair = { t: 'pair' };
const odds = { t: 'odds' };

const ORIGIN = en('starter', 'jar', 'gift', 'bred');
const MODE = en('starter', 'jar', 'gift', 'self', 'controlled', 'open');
const TEST_KIND = en('none', 'self', 'testcross');
const LOOK = en('unobserved', 'smooth', 'wrinkled', 'indeterminate', 'determinate', 'dark', 'light');
const LOT_LOOK = en('smooth', 'wrinkled', 'uninformative');
const CROP = int(1, 3);
const POSS = int(1, 7);
const LEARNED = int(0, 31);
const B64URL22 = str(/^[A-Za-z0-9_-]{22}$/);
const B64URL43 = str(/^[A-Za-z0-9_-]{43}$/);

export const RECORDS = {
  State: [
    ['registry', lit(1)], ['simulationId', str(/^[0-9a-f]{32}$/)], ['nextPlantId', ID], ['nextBatchId', ID],
    ['morning', U], ['activeMs', U], ['rng', rec('Rng')],
    ['tutorial', en('not-started', 'first-cross', 'f1', 'plant-f1', 'f2', 'complete', 'skipped')],
    ['plots', arr(opt(rec('Plot')), 9, true)], ['plants', arr(rec('Plant'), 14199)], ['lots', arr(rec('Lot'), 120)],
    ['pollen', arr(rec('Pollen'), 9)], ['waterUsed', int(0, 6)], ['mulchAvailable', bool],
    ['harvests', tup(U, U, U)], ['unlocked', tup(bool, bool, bool)], ['requests', arr(rec('Request'), 5, true)],
    ['library', arr(opt(rec('Discovery')), 9, true)], ['stories', tup(bool, bool, bool)], ['profile', rec('Profile')],
    ['security', union('SecurityNone', 'SecurityPin')], ['favorites', arr(tup(ID, LOT_LOOK), 120)],
    ['goal', en('free', 'tutorial', 'request1', 'request2', 'request3', 'request4', 'request5', 'libraryCorn', 'libraryBeans', 'librarySquash')],
  ],
  Rng: [['main', U32], ['tutorial', U32]],
  Plant: [
    ['id', ID], ['crop', CROP], ['genotype', pair], ['batchId', ID], ['ordinal', int(0, 47)], ['origin', ORIGIN],
    ['motherId', opt(ID)], ['fatherId', opt(ID)], ['possibleFathers', arr(ID, 9)], ['mode', MODE],
    ['testParentId', opt(ID)], ['testKind', TEST_KIND], ['tutorial', bool], ['observed', bool], ['look', LOOK],
    ['possibilities', POSS], ['evidence', rec('Evidence')], ['retired', bool], ['odds', odds], ['learnedBy', LEARNED],
  ],
  Evidence: [['n', U], ['m', U], ['recessiveSeen', bool]],
  Plot: [
    ['plantId', ID], ['age', U], ['wateredAt', opt(U)], ['mulched', bool], ['earBagged', bool], ['tasselBagged', bool],
    ['budSerial', U], ['femalePhase', en('none', 'bud', 'open', 'withered', 'fruit')], ['budTaped', bool],
    ['pollination', opt(rec('Pollination'))], ['prediction', opt(en('allDominant', 'allRecessive', 'mixed', 'unsure'))],
  ],
  Pollination: [
    ['batchId', ID], ['mode', en('self', 'controlled', 'open')], ['donors', arr(ID, 9)], ['groups', arr(rec('Group'), 48)],
    ['ticks', int(0, 3)], ['testParentId', opt(ID)], ['testKind', TEST_KIND], ['tutorial', bool],
  ],
  Lot: [
    ['batchId', ID], ['crop', CROP], ['look', LOT_LOOK], ['origin', ORIGIN], ['motherId', opt(ID)], ['mode', MODE],
    ['donors', arr(ID, 9)], ['groups', arr(rec('Group'), 48)], ['testParentId', opt(ID)], ['testKind', TEST_KIND],
    ['tutorial', bool], ['revealed', bool], ['knowledge', rec('Knowledge')],
  ],
  Knowledge: [['possibilities', POSS], ['odds', odds], ['learnedBy', LEARNED]],
  Pollen: [['plantId', ID], ['morning', U]],
  Request: [['status', en('locked', 'available', 'complete')], ['donated', int(0, 12)], ['attempt', opt(rec('Attempt'))], ['proof', opt(rec('Proof'))]],
  Attempt: [
    ['parentId', ID], ['batchId', ID], ['kind', en('self', 'testcross')], ['eligible', bool], ['observed', int(0, 48)],
    ['recessives', int(0, 48)], ['answer', opt(en('carrier', 'strong', 'inconclusive'))],
  ],
  Proof: [['plantId', ID], ['motherId', ID], ['childLook', en('dark', 'light')], ['motherLook', en('dark', 'light')]],
  Discovery: [
    ['plantId', ID], ['kind', en('recessive', 'carrier', 'strong')], ['look', LOOK], ['possibilities', POSS],
    ['evidence', rec('Evidence')], ['ownEvidence', bool],
  ],
  Profile: [['labelPreset', int(1, 32)], ['iconPreset', int(1, 8)], ['settings', rec('Settings')]],
  Settings: [
    ['music', int(0, 100)], ['effects', int(0, 100)], ['text', en(100, 125, 150, 175, 200)], ['reducedMotion', bool],
    ['colorblind', bool], ['readAloud', bool], ['gardenView', en('grid', 'list')],
  ],
  SecurityNone: [['kind', lit('none')]],
  SecurityPin: [
    ['kind', lit('pin')], ['algorithm', lit('pbkdf2-sha256-v1')], ['iterations', lit(100000)],
    ['salt', B64URL22], ['verifier', B64URL43],
  ],
  Group: [['alleleA', int(1, 2)], ['alleleB', int(1, 2)], ['actualFatherId', opt(ID)], ['count', int(1, 48)], ['ordinals', arr(int(0, 47), 48)]],
};

export const LAYOUT = 'sk-state-rows-v1';

// The exact shared field dictionary: record name -> ordered field names.
export const FIELDS = Object.fromEntries(Object.entries(RECORDS).map(([k, v]) => [k, v.map(([f]) => f)]));

// ---- shape checking of semantic objects

function isInt(v) { return typeof v === 'number' && Number.isSafeInteger(v) && !Object.is(v, -0); }

function checkType(type, v, path) {
  switch (type.t) {
    case 'int': if (!isInt(v) || v < type.min || v > type.max) bad(path, 'integer out of range'); return;
    case 'bool': if (typeof v !== 'boolean') bad(path, 'expected true/false'); return;
    case 'enum': if (!type.values.includes(v)) bad(path, 'unexpected value'); return;
    case 'lit': if (v !== type.v) bad(path, 'unexpected value'); return;
    case 'str': if (typeof v !== 'string' || !type.re.test(v)) bad(path, 'bad text'); return;
    case 'opt': if (v !== null) checkType(type.of, v, path); return;
    case 'arr':
      if (!Array.isArray(v)) bad(path, 'expected a list');
      if (type.exact ? v.length !== type.max : v.length > type.max) bad(path, 'list length out of range');
      v.forEach((x, k) => checkType(type.of, x, `${path}[${k}]`));
      return;
    case 'tup':
      if (!Array.isArray(v) || v.length !== type.items.length) bad(path, 'tuple length');
      type.items.forEach((it, k) => checkType(it, v[k], `${path}[${k}]`));
      return;
    case 'pair':
      if (!Array.isArray(v) || v.length !== 2 || !v.every(a => a === 1 || a === 2) || v[0] > v[1]) bad(path, 'bad allele pair');
      return;
    case 'odds': {
      if (v === null) return;
      if (!Array.isArray(v) || v.length !== 4 || !v.every(isInt)) bad(path, 'bad odds');
      const [a, b, c, d] = v;
      if (a < 0 || b < 0 || c < 0 || a > 36 || b > 36 || c > 36 || d < 1 || d > 36 || a + b + c !== d) bad(path, 'bad odds');
      const g = gcd(gcd(a, b), gcd(c, d));
      if (g !== 1) bad(path, 'odds not reduced');
      return;
    }
    case 'rec': return checkRecord(type.name, v, path);
    case 'union': {
      if (!v || typeof v !== 'object') bad(path, 'expected an object');
      const name = v.kind === 'none' ? 'SecurityNone' : v.kind === 'pin' ? 'SecurityPin' : null;
      if (!name || !type.names.includes(name)) bad(path, 'unknown kind');
      return checkRecord(name, v, path);
    }
  }
  bad(path, 'unknown type');
}

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

export function checkRecord(name, v, path = name) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) bad(path, 'expected an object');
  const fields = RECORDS[name];
  const keys = Object.keys(v);
  if (keys.length !== fields.length || !fields.every(([f]) => Object.hasOwn(v, f))) bad(path, 'missing or unknown fields');
  for (const [f, t] of fields) checkType(t, v[f], `${path}.${f}`);
}

// ---- packing

function packType(type, v) {
  switch (type.t) {
    case 'opt': return v === null ? null : packType(type.of, v);
    case 'arr': return v.map(x => packType(type.of, x));
    case 'tup': case 'pair': case 'odds': return v === null ? null : [...v];
    case 'rec': return packRecord(type.name, v);
    case 'union': return packRecord(v.kind === 'none' ? 'SecurityNone' : 'SecurityPin', v);
    default: return v;
  }
}

export function packRecord(name, v) { return RECORDS[name].map(([f, t]) => packType(t, v[f])); }

// Validates exact semantic fields first, so unknown fields can never disappear during packing.
export function packState(state) {
  checkRecord('State', state);
  return packRecord('State', state);
}

function unpackType(type, v, path) {
  switch (type.t) {
    case 'opt': return v === null ? null : unpackType(type.of, v, path);
    case 'arr':
      if (!Array.isArray(v)) bad(path, 'expected a list');
      if (type.exact ? v.length !== type.max : v.length > type.max) bad(path, 'list length out of range');
      return v.map((x, k) => unpackType(type.of, x, `${path}[${k}]`));
    case 'tup': case 'pair':
      if (!Array.isArray(v)) bad(path, 'expected a tuple');
      return [...v];
    case 'odds':
      if (v === null) return null;
      if (!Array.isArray(v)) bad(path, 'expected odds');
      return [...v];
    case 'rec': return unpackRecord(type.name, v, path);
    case 'union': {
      if (!Array.isArray(v)) bad(path, 'expected a row');
      const name = v[0] === 'none' ? 'SecurityNone' : v[0] === 'pin' ? 'SecurityPin' : null;
      if (!name) bad(path, 'unknown kind');
      return unpackRecord(name, v, path);
    }
    default: return v;
  }
}

export function unpackRecord(name, row, path = name) {
  const fields = RECORDS[name];
  if (!Array.isArray(row) || row.length !== fields.length) bad(path, 'row width does not match the field dictionary');
  const out = {};
  fields.forEach(([f, t], k) => { out[f] = unpackType(t, row[k], `${path}.${f}`); });
  return out;
}

export function unpackState(row) {
  const s = unpackRecord('State', row);
  checkRecord('State', s);
  return s;
}
