import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playFullGame } from './bot.js';
import { Game } from './helpers.js';
import { encodeSave, decodeSave, makeEnvelope, MAX_CODE_CHARS, MAX_RAW_CODE_CHARS, SAVE_PREFIX } from '../site/js/save/savecode.js';
import { FIELDS, RECORDS, packState } from '../site/js/save/schema.js';
import { canonicalize, utf8, b64urlEncode, b64urlDecode, fromUtf8, digestOf, parseCanonical } from '../site/js/save/canonical.js';
import { validateState } from '../site/js/save/validate.js';

test('wrong-root wide backup and impossible evidence counters are refused', () => {
  const wide = '[' + '0,'.repeat(20000) + '0]';
  assert.equal(decodeSave(SAVE_PREFIX + b64urlEncode(utf8(wide))).code, 'bad-shape');
  const e = makeEnvelope(rich());
  const plants = e.payload.data[FIELDS.State.indexOf('plants')];
  plants[0][FIELDS.Plant.indexOf('evidence')] = [Number.MAX_SAFE_INTEGER, 0, false];
  const result = decodeSave(codeOf(e));
  assert.equal(result.ok, false);
  assert.match(result.error, /evidence exceeds allocated seeds/);
});

// A mid-game state rich in record kinds: pending pollinations, bred/jar/starter lots, attempts, Library pages.
let RICH = null;
const SAMPLES = [];
function rich() {
  if (RICH) return RICH;
  let k = 0;
  playFullGame(5, (s) => {
    k++;
    if (k % 37 === 0) SAMPLES.push(structuredClone(s));
    if (!RICH && s.plots.some(p => p && p.pollination) && s.lots.some(l => l.origin === 'jar') && s.lots.some(l => l.origin === 'bred')
      && s.requests[3].attempt && s.library.filter(Boolean).length >= 3 && s.plants.some(p => p.odds)) RICH = structuredClone(s);
  });
  assert.ok(RICH, 'found a rich state');
  return RICH;
}

function envOf(code) { return parseCanonical(fromUtf8(b64urlDecode(code.slice(SAVE_PREFIX.length)))); }
function codeOf(env, recompute = true) {
  const e = structuredClone(env);
  if (recompute) { const { sha256, ...body } = e; void sha256; e.sha256 = digestOf(body); }
  return SAVE_PREFIX + b64urlEncode(utf8(canonicalize(e)));
}
// Mutate the packed State row and re-sign so only validation can catch it.
function tamper(state, f) {
  const env = envOf(encodeSave(state));
  f(env.payload.data, env);
  return decodeSave(codeOf(env));
}
const col = (rec, field) => RECORDS[rec].findIndex(([f]) => f === field);
const S = field => col('State', field);
const P = field => col('Plant', field);

test('round trip preserves every field across a whole playthrough', () => {
  rich();
  assert.ok(SAMPLES.length > 5);
  for (const s of SAMPLES) {
    const r = decodeSave(encodeSave(s));
    assert.ok(r.ok, r.error);
    assert.deepEqual(r.state, s);
  }
  const r = decodeSave(encodeSave(RICH));
  assert.deepEqual(r.state, RICH);
});

test('envelope shape: SKSAVE1, schema 1, sk-state-rows-v1 layout, exact field dictionary, checksum', () => {
  const env = makeEnvelope(rich());
  assert.deepEqual(Object.keys(env).sort(), ['format', 'payload', 'schemaVersion', 'sha256']);
  assert.equal(env.format, 'SKSAVE1');
  assert.equal(env.schemaVersion, 1);
  assert.equal(env.payload.layout, 'sk-state-rows-v1');
  assert.deepEqual(env.payload.fields, FIELDS);
  assert.deepEqual(FIELDS.State.slice(0, 4), ['registry', 'simulationId', 'nextPlantId', 'nextBatchId']);
  assert.deepEqual(FIELDS.Group, ['alleleA', 'alleleB', 'actualFatherId', 'count', 'ordinals']);
  assert.ok(Object.values(FIELDS).every(v => v.every(x => typeof x === 'string')));
  const { sha256, ...body } = env;
  assert.equal(sha256, digestOf(body));
  assert.ok(Array.isArray(env.payload.data) && env.payload.data.length === FIELDS.State.length);
  const code = encodeSave(RICH);
  assert.ok(code.startsWith('SKSAVE1.'));
  assert.ok(!code.includes('='));
});

test('packing refuses semantic objects with unknown or missing fields', () => {
  const s = structuredClone(rich());
  s.plants[0].secret = 1;
  assert.throws(() => packState(s), /missing or unknown/);
  const t = structuredClone(RICH);
  delete t.profile.settings.music;
  assert.throws(() => packState(t), /missing or unknown/);
});

test('unknown formats and versions are reported as such, never as corruption', () => {
  const env = envOf(encodeSave(rich()));
  assert.equal(decodeSave(codeOf({ ...env, format: 'SKSAVE2' })).code, 'unknown-format');
  assert.equal(decodeSave(codeOf({ ...env, schemaVersion: 2 })).code, 'unknown-version');
  assert.equal(decodeSave('SKSAVE2.' + 'AAAA').code, 'unknown-format');
  assert.equal(decodeSave(codeOf({ ...env, payload: { ...env.payload, layout: 'sk-state-rows-v2' } })).code, 'unknown-version');
});

test('integrity failures are rejected', () => {
  const code = encodeSave(rich());
  const env = envOf(code);
  assert.equal(decodeSave(codeOf({ ...env, sha256: '0'.repeat(64) }, false)).code, 'bad-checksum');
  assert.equal(decodeSave(codeOf({ ...env, extra: 1 })).code, 'unknown-field');
  assert.equal(decodeSave(codeOf({ ...env, payload: { ...env.payload, note: 'x' } })).code, 'unknown-field');
  const renamed = structuredClone(env.payload.fields);
  renamed.Plant[0] = 'plantId';
  assert.equal(decodeSave(codeOf({ ...env, payload: { ...env.payload, fields: renamed } })).code, 'bad-fields');
  const spaced = SAVE_PREFIX + b64urlEncode(utf8(canonicalize(env).replace('{"format"', '{ "format"')));
  assert.ok(['noncanonical', 'malformed'].includes(decodeSave(spaced).code), 'insignificant whitespace rejected');
  assert.equal(decodeSave(code.slice(0, -3) + '!!!').code, 'bad-base64');
  assert.equal(decodeSave(code.slice(0, 40)).ok, false);
  assert.equal(decodeSave('hello').code, 'bad-code');
  assert.equal(decodeSave(42).code, 'bad-code');
  assert.equal(decodeSave(SAVE_PREFIX + 'A'.repeat(MAX_CODE_CHARS)).code, 'too-large');
});

test('out-of-contract data is rejected, never pruned or repaired', () => {
  const s = rich();
  const bredPlant = s.plants.findIndex(p => p.origin === 'bred' && s.lots.some(l => l.batchId === p.batchId));
  const cases = {
    'extra row element': d => { d[S('plants')][0].push(0); },
    'missing row element': d => { d[S('plants')][0].pop(); },
    'duplicate plant id': d => { d[S('plants')].push(structuredClone(d[S('plants')][0])); },
    'id beyond counter': d => { d[S('nextPlantId')] = 1; },
    'planted seed still on shelf': d => {
      const p = d[S('plants')][bredPlant];
      const lot = d[S('lots')].find(l => l[0] === p[P('batchId')]);
      const g = lot[col('Lot', 'groups')][0];
      g[col('Group', 'ordinals')].push(p[P('ordinal')]);
      g[col('Group', 'ordinals')].sort((a, b) => a - b);
      g[col('Group', 'count')] += 1;
    },
    'group count mismatch': d => { d[S('lots')][0][col('Lot', 'groups')][0][col('Group', 'count')] += 1; },
    'knowledge contradicts truth': d => {
      const p = d[S('plants')].find(x => x[P('genotype')][0] === 1 && x[P('genotype')][1] === 1);
      p[P('possibilities')] = 4; p[P('odds')] = null;
    },
    'unreduced odds': d => { const p = d[S('plants')].find(x => x[P('odds')]); p[P('odds')] = p[P('odds')].map(v => v * 2); },
    'too much water': d => { d[S('waterUsed')] = 7; },
    'request 1 over target': d => { d[S('requests')][0][1] = 13; },
    'request 3 over cap': d => { d[S('requests')][2][1] = 11; },
    'discovery not own evidence': d => { const k = d[S('library')].findIndex(Boolean); d[S('library')][k][col('Discovery', 'ownEvidence')] = false; },
    'goal mismatch': d => { d[S('goal')] = 'free'; },
    'history outside retention': d => {
      // an unrelated retired gift plant that the retention policy would drop
      const p = structuredClone(d[S('plants')][0]);
      Object.assign(p, {
        [P('id')]: d[S('nextPlantId')], [P('crop')]: 2, [P('genotype')]: [1, 1], [P('batchId')]: d[S('nextBatchId')], [P('ordinal')]: 0,
        [P('origin')]: 'gift', [P('mode')]: 'gift', [P('motherId')]: null, [P('fatherId')]: null, [P('possibleFathers')]: [],
        [P('testParentId')]: null, [P('testKind')]: 'none', [P('tutorial')]: false, [P('observed')]: false, [P('look')]: 'unobserved',
        [P('possibilities')]: 7, [P('retired')]: true, [P('odds')]: null, [P('learnedBy')]: 0,
      });
      d[S('nextPlantId')] += 1; d[S('nextBatchId')] += 1;
      d[S('plants')].push(p);
    },
    'unknown security kind': d => { d[S('security')] = ['open']; },
    'pollen from another morning': d => { d[S('pollen')].push([d[S('plots')].find(Boolean)[0], 0]); },
    'unsorted pair': d => { d[S('plants')][0][P('genotype')] = [2, 1]; },
  };
  for (const [name, f] of Object.entries(cases)) {
    if (!f) continue;
    const r = tamper(s, f);
    assert.equal(r.ok, false, name);
    assert.notEqual(r.code, 'bad-checksum', name);
    if (process.env.SHOW_REASONS) console.log(`# ${name}: ${r.code} ${r.error}`);
  }
  // Non-integers cannot be expressed canonically at all
  const env = envOf(encodeSave(s));
  const withFraction = canonicalize(env).replace(/"schemaVersion":1/, '"schemaVersion":1.0');
  assert.equal(decodeSave(SAVE_PREFIX + b64urlEncode(utf8(withFraction))).ok, false);
  assert.ok(validateState(structuredClone(s)));
});

test('a full 120-lot shelf encodes well within the transport ceilings', () => {
  const g = Game.skipped(31337);
  // Fill the shelf with open-pollinated corn harvests (many donors, mixed fathers).
  const b = () => g.act('takeJar', { crop: 1 }).batchId;
  while (g.s.lots.length < 118) {
    const jar = b();
    for (let i = 0; i < 6; i++) g.act('plant', { plot: i, batchId: jar, look: 'smooth' });
    for (let d = 0; d < 6; d++) { g.try('waterAll'); g.act('nextMorning'); }
    g.act('harvestAll');
  }
  const code = encodeSave(g.s);
  const bytes = code.length - SAVE_PREFIX.length;
  assert.ok(g.s.lots.length >= 118);
  assert.ok(code.length < MAX_CODE_CHARS);
  console.log(`# ${g.s.lots.length} lots, ${g.s.plants.length} plant records: Save Code ${code.length} characters (~${Math.round(bytes * 3 / 4)} envelope bytes)`);
  assert.deepEqual(decodeSave(code).state, g.s);
});

test('every engine state in two full playthroughs passes complete validation', () => {
  let n = 0;
  for (const seed of [3, 7]) playFullGame(seed, s => { validateState(s); n++; });
  assert.ok(n > 1500);
  console.log(`# validated ${n} consecutive engine states`);
});

// Reject malicious padding before allocating or scanning a normalized copy.
test('oversized raw backup is refused before normalization; bounded whitespace works', () => {
  const code = encodeSave(Game.fresh().s);
  assert.ok(decodeSave(' \n' + code + '\n ').ok);
  const raw = ' '.repeat(MAX_RAW_CODE_CHARS + 1);
  const original = String.prototype.trim;
  let calls = 0;
  let result;
  try {
    String.prototype.trim = function() { calls++; return original.call(this); };
    result = decodeSave(raw);
  } finally { String.prototype.trim = original; }
  assert.equal(result.code, 'too-large');
  assert.equal(calls, 0);
});
