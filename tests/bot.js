// Full-game playthrough: a scripted player that uses only game actions and visible information
// (looks, knowledge, attempts, Library pages) — never hidden genotypes — to go from a new game
// through the guided tutorial to all five requests and all nine Library pages. Invariants are
// checked after every successful action.
import assert from 'node:assert/strict';
import { Game, checkInvariants, eventsOf } from './helpers.js';
import { plotOfPlant, needsWater, accurateAnswer, findLot } from '../site/js/core/engine.js';
import { DOM } from '../site/js/core/model.js';

export class Bot {
  constructor(seed) {
    this.g = Game.fresh(seed);
    this.plans = Array(9).fill(null);
    this.queue = [];
    this.keep = new Set();
    this.actions = 0;
  }
  get s() { return this.g.s; }
  act(type, args = {}) { const r = this.g.act(type, args); this.actions++; checkInvariants(this.s); if (this.onAction) this.onAction(this.s, type); return r; }
  free() { return [...Array(9).keys()].filter(i => !this.s.plots[i]); }
  sow(i, batchId, look, plan, mulch = false) {
    const id = this.act('plant', { plot: i, batchId, look }).plantId;
    if (mulch && this.s.mulchAvailable) this.act('mulch', { plot: i });
    this.plans[i] = plan;
    return id;
  }
  makeRoom(n) {
    while (this.s.lots.length + n > 120) {
      const victim = this.s.lots.find(l => !this.keep.has(l.batchId));
      this.act('compostLot', { batchId: victim.batchId, look: victim.look });
    }
  }
  harvest(i, plan) {
    this.makeRoom(2);
    const r = this.act('harvest', { plot: i });
    this.plans[i] = null;
    if (plan.onHarvest) plan.onHarvest(r);
    return r;
  }
  living(id) { return plotOfPlant(this.s, id) >= 0; }
  pollinatedOrGone(id) { const k = plotOfPlant(this.s, id); return k < 0 || !!this.s.plots[k].pollination; }

  step(i) {
    const plan = this.plans[i];
    const plot = this.s.plots[i];
    if (!plan) return;
    if (!plot) { this.plans[i] = null; return; }
    const p = this.g.plantAt(i);
    switch (plan.kind) {
      case 'cornSelf':
        if (this.g.ripe(i)) return void this.harvest(i, plan);
        if (plot.pollination) return;
        if (plot.age === 2) {
          if (!plot.earBagged) this.act('bagEar', { plot: i });
          if (!plot.tasselBagged) this.act('bagTassel', { plot: i });
        }
        if (plot.age === 3) {
          if (!this.s.pollen.some(x => x.plantId === p.id)) this.act('collectPollen', { plot: i });
          this.act('handPollinate', { plot: i, donorId: p.id });
        }
        return;
      case 'beanMother': {
        if (this.g.ripe(i)) return void this.harvest(i, plan);
        if (plot.pollination || plot.age !== 2) return;
        const dp = this.s.plots[plotOfPlant(this.s, plan.donorId)];
        if (dp && dp.age >= 2 && dp.age <= 3) this.act('handPollinate', { plot: i, donorId: plan.donorId });
        return;
      }
      case 'squashMother': {
        if (this.g.ripe(i)) {
          if ((plan.dependents || []).every(id => this.pollinatedOrGone(id))) this.harvest(i, plan);
          return;
        }
        if (plot.pollination) return;
        if (plot.femalePhase === 'bud' && !plot.budTaped) this.act('tapeBud', { plot: i });
        if (plot.femalePhase === 'open' && plot.budTaped) {
          const dp = this.s.plots[plotOfPlant(this.s, plan.donorId)];
          if (dp && dp.age >= 3) this.act('handPollinate', { plot: i, donorId: plan.donorId });
        }
        return;
      }
      case 'donor':
        if (plan.mothers.every(id => this.pollinatedOrGone(id))) { this.act('compostPlant', { plot: i }); this.plans[i] = null; }
        return;
      case 'observe':
        if (p.observed) { this.act('compostPlant', { plot: i }); this.plans[i] = null; }
        return;
    }
  }
  wantsWater(i) {
    const plan = this.plans[i], plot = this.s.plots[i];
    if (!plan) return true;
    if (plan.kind === 'donor') return plot.age < (this.g.plantAt(i).crop === 3 ? 3 : 2);
    if (plan.kind === 'beanMother' && !plot.pollination && plot.age === 2) {
      const dp = this.s.plots[plotOfPlant(this.s, plan.donorId)];
      return !!dp && dp.age >= 2;
    }
    return true;
  }
  water() {
    const order = [...Array(9).keys()].filter(i => this.s.plots[i])
      .sort((a, b) => ((this.plans[b]?.priority || 0) - (this.plans[a]?.priority || 0)) || a - b);
    for (const pass of [0, 1]) {
      for (const i of order) {
        const plot = this.s.plots[i];
        if (this.s.waterUsed >= 6) return;
        if (!plot || !needsWater(this.s, plot, this.g.plantAt(i)) || !this.wantsWater(i)) continue;
        const covered = plot.mulched && plot.wateredAt === this.s.morning - 1;
        if (pass === 0 && covered) continue;
        this.act('water', { plot: i });
      }
    }
  }
  fill() {
    for (let k = 0; k < this.queue.length;) {
      const job = this.queue[k];
      if (job.skip && job.skip()) { this.queue.splice(k, 1); continue; }
      const free = this.free();
      if (free.length < job.needs) { k++; continue; }
      this.queue.splice(k, 1);
      job.start(free.slice(0, job.needs));
    }
  }
  answer() {
    for (const ri of [1, 3]) {
      const req = this.s.requests[ri];
      const a = req.attempt;
      if (req.status === 'available' && a && a.eligible && a.observed > 0) this.act('answerRequest', { request: ri, answer: accurateAnswer(a) });
    }
  }
  day() {
    this.fill();
    for (let i = 0; i < 9; i++) this.step(i);
    this.answer();
    this.water();
    this.act('nextMorning');
    this.answer();
  }
  run(done, refill, maxDays = 400) {
    for (let d = 0; d < maxDays; d++) {
      if (done()) return d;
      if (refill && this.queue.length === 0 && this.plans.every(p => !p)) refill();
      this.day();
    }
    throw new Error('playthrough stalled');
  }
  observeJob(batchId, look, worthIt) {
    return {
      needs: 1,
      skip: () => !findLot(this.s, batchId, look) || (worthIt && !worthIt()),
      start: ([i]) => this.sow(i, batchId, look, { kind: 'observe', priority: 1 }, true),
    };
  }
}

export function playFullGame(seed, onAction) {
  const bot = new Bot(seed);
  bot.onAction = onAction;

  // --- Guided tutorial (seven mornings)
  bot.act('startTutorial');
  bot.act('collectPollen', { plot: 1 });
  bot.act('handPollinate', { plot: 0, donorId: bot.s.plots[1].plantId });
  bot.act('nextMorning'); bot.act('nextMorning');
  bot.act('harvest', { plot: 0 });
  bot.act('tutorialPlantF1');
  for (let i = 0; i < 5; i++) bot.act('nextMorning');
  bot.act('harvestAll');
  assert.equal(bot.s.tutorial, 'complete');
  assert.equal(bot.s.morning, 7);

  // --- Requests 1 and 3 from the guided harvest
  const f2 = bot.s.lots.filter(l => l.mode === 'open');
  const smooth = f2.filter(l => l.look === 'smooth'), wrinkled = f2.filter(l => l.look === 'wrinkled');
  bot.act('donate', { request: 0, selections: [{ batchId: smooth[0].batchId, look: 'smooth', count: 12 }] });
  const w0 = wrinkled[0], need = Math.min(10, w0.groups.reduce((n, x) => n + x.count, 0));
  const sel = [{ batchId: w0.batchId, look: 'wrinkled', count: need }];
  if (need < 10) sel.push({ batchId: wrinkled[1].batchId, look: 'wrinkled', count: 10 - need });
  bot.act('donate', { request: 2, selections: sel });
  assert.equal(bot.s.requests[0].status, 'complete');
  assert.equal(bot.s.requests[2].status, 'complete');

  // --- Corn experiments: Ellie's bet, corn carrier and strong-evidence pages
  const cornSelfJob = (batchId) => ({ needs: 1, start: ([i]) => bot.sow(i, batchId, 'smooth', { kind: 'cornSelf', priority: 2 }, true) });
  const smoothLots = () => bot.s.lots.filter(l => l.crop === 1 && l.look === 'smooth' && l.origin === 'bred' && l.knowledge.possibilities === DOM);
  const queueCorn = () => { const ls = smoothLots(); for (let k = 0; k < 6; k++) bot.queue.push(cornSelfJob(ls[k % ls.length].batchId)); };
  queueCorn();
  const cornDays = bot.run(() => bot.s.requests[1].status === 'complete' && bot.s.library[1] && bot.s.library[2], queueCorn);
  assert.ok(cornDays > 0);

  // --- Beans: jar-bean test crosses against determinate starters
  assert.equal(bot.s.unlocked[1], true);
  const testBatches = [];
  const queueBeans = () => {
    const jar = bot.act('takeJar', { crop: 2 }).batchId;
    const det = bot.act('takeStarter', { crop: 2, line: 'recessive' }).batchId;
    bot.keep.add(jar); bot.keep.add(det);
    for (let k = 0; k < 3; k++) {
      bot.queue.push({
        needs: 2,
        start: ([a, b]) => {
          const donor = { kind: 'donor', priority: 3, mothers: [] };
          const donorId = bot.sow(b, det, 'uninformative', donor);
          const momId = bot.sow(a, jar, 'uninformative', {
            kind: 'beanMother', priority: 3, donorId,
            onHarvest: r => {
              testBatches.push(r.batchId);
              bot.keep.add(r.batchId);
              for (let n = 0; n < 12; n++) {
                bot.queue.push(bot.observeJob(r.batchId, 'uninformative', () => {
                  const mom = bot.g.plant(momId);
                  return bot.s.library[3] === null || (mom && mom.possibilities === DOM && !mom.evidence.recessiveSeen);
                }));
              }
            },
          });
          donor.mothers.push(momId);
        },
      });
    }
  };
  queueBeans();
  bot.run(() => bot.s.requests[3].status === 'complete' && bot.s.library[3] && bot.s.library[4] && bot.s.library[5], queueBeans);
  assert.ok(testBatches.length >= 1);
  assert.equal(bot.s.unlocked[2], true, 'squash unlocked by the first bean seed harvest');

  // --- Squash: request 5 by light mother x pure-dark father, plus jar-squash test crosses
  const queueSquash = (withSurprise) => {
    const light = bot.act('takeStarter', { crop: 3, line: 'recessive' }).batchId;
    const dark = withSurprise ? bot.act('takeStarter', { crop: 3, line: 'dominant' }).batchId : null;
    const jar = bot.act('takeJar', { crop: 3 }).batchId;
    for (const b of [light, dark, jar]) if (b) bot.keep.add(b);
    bot.queue.push({
      needs: withSurprise ? 5 : 4,
      start: (plots) => {
        const [a, ...rest] = plots;
        let lightPlan, lightDonorId;
        if (withSurprise) {
          const donor = { kind: 'donor', priority: 3, mothers: [] };
          const darkId = bot.sow(rest.shift(), dark, 'uninformative', donor);
          lightPlan = {
            kind: 'squashMother', priority: 3, donorId: darkId, dependents: [],
            onHarvest: r => { bot.keep.add(r.batchId); for (let n = 0; n < 2; n++) bot.queue.push(bot.observeJob(r.batchId, 'uninformative', () => bot.s.requests[4].status !== 'complete')); },
          };
          const lightId = bot.sow(a, light, 'uninformative', lightPlan);
          donor.mothers.push(lightId);
          lightDonorId = lightId;
        } else {
          lightPlan = { kind: 'donor', priority: 3, mothers: [] };
          lightDonorId = bot.sow(a, light, 'uninformative', lightPlan);
        }
        for (const i of rest) {
          const momId = bot.sow(i, jar, 'uninformative', {
            kind: 'squashMother', priority: 3, donorId: lightDonorId,
            onHarvest: r => {
              bot.keep.add(r.batchId);
              for (let n = 0; n < 24; n++) {
                bot.queue.push(bot.observeJob(r.batchId, 'uninformative', () => {
                  const mom = bot.g.plant(momId);
                  return bot.s.library[6] === null || (mom && mom.possibilities === DOM && !mom.evidence.recessiveSeen);
                }));
              }
            },
          });
          (lightPlan.dependents || lightPlan.mothers).push(momId);
        }
      },
    });
  };
  queueSquash(true);
  bot.run(() => bot.s.requests[4].status === 'complete' && bot.s.library[6] && bot.s.library[7] && bot.s.library[8], () => queueSquash(false), 600);

  // --- Final state
  assert.deepEqual(bot.s.requests.map(r => r.status), ['complete', 'complete', 'complete', 'complete', 'complete']);
  assert.ok(bot.s.library.every(Boolean), 'all nine Library pages');
  assert.deepEqual(bot.s.library.map(d => d.kind), ['recessive', 'carrier', 'strong', 'recessive', 'carrier', 'strong', 'recessive', 'carrier', 'strong']);
  assert.deepEqual(bot.s.stories, [true, true, true]);
  assert.equal(bot.s.goal, 'free');
  assert.ok(eventsOf(bot.g, 'all-requests-complete').length === 1, 'core-finished message fired once');
  assert.ok(bot.s.plants.length <= 14199);
  // Gardening continues after the core
  bot.act('takeStarter', { crop: 1, line: 'dominant' });
  bot.act('nextMorning');
  return bot;
}

