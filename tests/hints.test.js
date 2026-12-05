// Ellie's and Doña Lupe's next-step hints must point at something the player can actually do.
// Across every state of several full playthroughs, each hint is checked against the engine:
// the action it suggests is tried on a copy of that state and must be accepted.
// Hints that can't be acted on would leave a player stuck with advice that fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hintFor } from '../site/js/ui/story.js';
import { goalText } from '../site/js/ui/text.js';
import { applyAction, getPlant, isRipe, tutorialActive, findLot } from '../site/js/core/engine.js';
import { playFullGame } from './bot.js';

const SEEDS = [20261025, 1, 2, 3, 11, 12];

const ok = (s, type, args = {}) => applyAction(s, { type, ...args });
const living = s => s.plots.map((pl, i) => [pl, i]).filter(([pl]) => pl);

// What the hint asks for, and the engine action(s) that carry it out. Returns
// { kind, result } where result is the final applyAction outcome, or null for advice
// that needs no action (an optional bean cross).
function tryHint(s, text) {
  let m;
  if (/ripe\. Harvest all ready/.test(text)) return { kind: 'harvest', result: ok(s, 'harvestAll') };
  if (/ripe, but the seed shelf is full\. Compost/.test(text)) {
    // Composting two lots must then let at least one ripe plant be harvested.
    let st = s;
    for (let k = 0; k < 2; k++) st = ok(st, 'compostLot', { batchId: st.lots[0].batchId, look: st.lots[0].look }).state;
    return { kind: 'harvestFullShelf', result: ok(st, 'harvestAll') };
  }
  if ((m = text.match(/^Plot (\d)'s bagged ear is waiting/))) {
    const i = Number(m[1]) - 1;
    const mother = getPlant(s, s.plots[i].plantId);
    // Any corn shedding pollen today can be the father, the mother included (a self).
    const donors = living(s).filter(([pl]) => { const p = getPlant(s, pl.plantId); return p.crop === 1 && pl.age === 3; });
    for (const [pl, j] of donors) {
      const donorId = pl.plantId;
      let st = s;
      if (!st.pollen.some(x => x.plantId === donorId && x.morning === st.morning)) {
        const c = ok(st, 'collectPollen', { plot: j });
        if (!c.ok) continue;
        st = c.state;
      }
      const r = ok(st, 'handPollinate', { plot: i, donorId });
      if (r.ok) return { kind: 'pollinateCorn', result: r };
    }
    return { kind: 'pollinateCorn', result: { ok: false, code: 'no-donor', error: `no pollen source for ${mother.id}` } };
  }
  if ((m = text.match(/^Plot (\d)'s taped flower is open/))) {
    const i = Number(m[1]) - 1;
    const donors = living(s).filter(([pl]) => { const p = getPlant(s, pl.plantId); return p.crop === 3 && pl.age >= 3; });
    for (const [pl] of donors) {
      const r = ok(s, 'handPollinate', { plot: i, donorId: pl.plantId });
      if (r.ok) return { kind: 'pollinateSquash', result: r };
    }
    return { kind: 'pollinateSquash', result: { ok: false, code: 'no-donor' } };
  }
  if (/bean is at buds\. Cross it now if you like/.test(text)) return { kind: 'beanBuds', result: null };
  if ((m = text.match(/^Plot (\d)'s ear is forming\. Bag it/))) return { kind: 'bagEar', result: ok(s, 'bagEar', { plot: Number(m[1]) - 1 }) };
  if ((m = text.match(/^Plot (\d) has a female bud\. Tape it/))) return { kind: 'tapeBud', result: ok(s, 'tapeBud', { plot: Number(m[1]) - 1 }) };
  if (/still needs? water this morning/.test(text)) return { kind: 'water', result: ok(s, 'waterAll') };
  if (/seed shelf is nearly full\. Compost/.test(text)) {
    const lot = s.lots[0];
    return { kind: 'compost', result: ok(s, 'compostLot', { batchId: lot.batchId, look: lot.look }) };
  }
  if ((m = text.match(/^Here's an open question: plot (\d)'s/))) {
    // The suggested test cross needs a plant of the recessive starter line, which is always on offer.
    const i = Number(m[1]) - 1;
    const crop = getPlant(s, s.plots[i].plantId).crop;
    return { kind: 'openQuestion', result: ok(s, 'takeStarter', { crop, line: 'recessive' }) };
  }
  if (/There is room in the garden\. Plant something/.test(text)) {
    const free = s.plots.findIndex(pl => !pl);
    const lot = s.lots.find(l => s.unlocked[l.crop - 1]);
    return { kind: 'plant', result: ok(s, 'plant', { plot: free, batchId: lot.batchId, look: lot.look }) };
  }
  return { kind: 'unknown', result: { ok: false, code: 'unrecognised-hint', error: text } };
}

test('every next-step hint across full playthroughs suggests an action the game accepts', () => {
  const seen = {};
  const failures = [];
  for (const seed of SEEDS) {
    playFullGame(seed, s => {
      if (tutorialActive(s)) return;
      const line = hintFor(s);
      if (!line) return;
      const { kind, result } = tryHint(s, line.text);
      seen[kind] = (seen[kind] || 0) + 1;
      if (result && !result.ok) {
        // A full shelf can block a harvest; the hint must then be the compost hint, not the harvest one.
        failures.push(`seed ${seed}, morning ${s.morning}, lots ${s.lots.length}: "${line.text}" -> ${result.code} ${result.error || ''}`);
      }
    });
  }
  console.log(`# hints checked by kind: ${JSON.stringify(seen)}`);
  assert.deepEqual(failures.slice(0, 10), [], `${failures.length} hints suggested an action the game refused`);
  // The sweep must actually reach the common hints, or it proves little.
  for (const kind of ['harvest', 'water', 'bagEar', 'plant']) assert.ok(seen[kind] > 0, `sweep never reached a ${kind} hint`);
});

test('a player is never left without a goal or a hint while the garden still has something to do', () => {
  for (const seed of SEEDS) {
    playFullGame(seed, s => {
      if (tutorialActive(s)) return;
      const goal = goalText(s);
      assert.ok(goal && goal.length > 10, `seed ${seed}, morning ${s.morning}: empty goal text`);
      const anyRipe = living(s).some(([pl]) => isRipe(pl, getPlant(s, pl.plantId)));
      if (anyRipe) assert.ok(hintFor(s), `seed ${seed}, morning ${s.morning}: something is ripe but no hint`);
    });
  }
});

test('a ripe harvest hint never appears when the shelf has no room for any ripe harvest', () => {
  // Build a state with a ripe corn ear and a shelf filled to the cap with starter packets.
  for (const seed of SEEDS.slice(0, 2)) {
    let checked = 0;
    playFullGame(seed, s => {
      if (checked > 40 || tutorialActive(s)) return;
      const ripe = living(s).filter(([pl]) => isRipe(pl, getPlant(s, pl.plantId)));
      if (!ripe.length) return;
      let st = s;
      while (st.lots.length < 120) {
        const r = ok(st, 'takeStarter', { crop: 1, line: st.lots.length % 2 ? 'dominant' : 'recessive' });
        if (!r.ok) break;
        st = r.state;
      }
      if (st.lots.length < 120) return;
      checked++;
      const blocked = !ok(st, 'harvestAll').ok;
      const line = hintFor(st);
      if (blocked) {
        assert.ok(line, 'a hint is shown');
        assert.doesNotMatch(line.text, /Harvest all ready gathers them/, `full shelf, harvest refused, yet hint says: ${line.text}`);
        assert.match(line.text, /shelf is full\. Compost/);
        assert.equal(tryHint(st, line.text).result.ok, true, 'composting as the hint says makes room');
        assert.ok(findLot(st, st.lots[0].batchId, st.lots[0].look));
      }
    });
    assert.ok(checked > 0, 'reached a ripe state to fill');
  }
});
