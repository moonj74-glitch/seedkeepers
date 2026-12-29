// Main game views. Each returns a DOM node built from current session state.
import { h } from './dom.js';
import { getPlant, isRipe, needsWater, tutorialActive, previewCross, plotOfPlant, lotSize } from '../core/engine.js';
import { CROP_NAME, STARTER_LINES, bitPair, genotypeLabel, CROPS, sortPair, lookOfPair, isRecessiveLook } from '../core/model.js';
import {
  plotStatus, plantName, plantOrigin, knowledgeText, LOOK_TEXT, predictionChoices, evidenceText,
  REQUESTS, attemptText, ellieResponse, lupeLabelText, LIBRARY, LIBRARY_HINTS, STORIES, STORY_STATUS,
  tutorialStep, shelfText, lotSummary, OBSERVE_WHEN, PROFILE_NAMES, PREDICTION_HELP, CROP_INTRO, nextExperiment, questionBoard,
} from './text.js';
import { plotArt, portrait, packetArt, lotIcon, libraryArt, helpStepArt } from './art.js';
import { replayableScenes, hintFor, REQUEST_LINES, NAMES } from './story.js';
import { goalText } from './text.js';
import { GARDEN } from '../edition.js';
import { KEEP_TEXT } from '../save/keep.js';

const PORTRAIT_LABEL = { lupe: 'Doña Lupe Navarro, seed librarian', ellie: 'Ellie Begay', guide: 'Garden notes' };

export function makeButton(ctx, label, onclick, opts = {}) {
  const ro = ctx.session.mode === 'readonly' && !opts.always;
  return h('button', {
    type: 'button', class: opts.cls, disabled: ro || opts.disabled, onclick, 'data-key': opts.key,
    'aria-label': opts.aria, 'aria-pressed': opts.pressed === undefined ? null : String(!!opts.pressed),
  }, label);
}

// ------------------------------------------------------------------ garden

function guideCard(ctx) {
  const s = ctx.session.state;
  const step = tutorialStep(s);
  const b = (l, f, key, cls = 'primary') => makeButton(ctx, l, f, { cls, key });
  const actions = [];
  if (s.tutorial === 'not-started') {
    actions.push(b('Start the guide', () => ctx.act('startTutorial'), 'guide-start'));
  } else if (s.tutorial === 'first-cross') {
    if (!s.pollen.length) actions.push(b('Collect pollen from the Field corn (plot 2)', () => ctx.act('collectPollen', { plot: 1 }, { sound: 'tap' }), 'guide-pollen'));
    else actions.push(b('Put Field pollen on the Sweet ear (plot 1)', () => { if (ctx.act('handPollinate', { plot: 0, donorId: s.plots[1].plantId }, { sound: 'plant' }).ok) { ctx.ui.plot = 0; ctx.render(); } }, 'guide-cross'));
  } else if (s.tutorial === 'f1') {
    if (s.plots[0] && isRipe(s.plots[0], getPlant(s, s.plots[0].plantId))) actions.push(b('Harvest the Sweet ear (plot 1)', () => ctx.harvest(0), 'guide-harvest'));
    else actions.push(b('Next morning', () => ctx.nextMorning(), 'guide-next'));
  } else if (s.tutorial === 'plant-f1') {
    actions.push(b('Plant three F1 kernels', () => ctx.act('tutorialPlantF1', {}, { sound: 'plant' }), 'guide-plant'));
  } else if (s.tutorial === 'f2') {
    if (step.target === 'harvestAll') actions.push(b('Harvest all ready', () => ctx.harvestAll(), 'guide-harvest-all'));
    else actions.push(b('Next morning', () => ctx.nextMorning(), 'guide-next'));
  }
  actions.push(makeButton(ctx, 'Skip the guide', () => ctx.act('skipTutorial'), { key: 'guide-skip' }));
  const pr = step.predict;
  const predict = pr ? h('div', { class: 'row guide-predict', role: 'group', 'aria-label': pr.label },
    h('span', { class: 'small', 'aria-hidden': 'true' }, 'Your prediction:'),
    predictionChoices(1).map(([v, label]) => makeButton(ctx, label, () => ctx.predict(pr.plots, v), { pressed: pr.value === v, key: `guide-pred-${v}` }))) : null;
  return h('section', { class: 'card guide', id: 'guide', tabindex: '-1', 'data-key': 'guide', 'aria-label': 'Guide' },
    h('div', { class: 'who', svg: portrait(step.who, PORTRAIT_LABEL[step.who]) }),
    h('div', {}, h('p', { id: 'guide-text' }, step.text), predict, h('div', { class: 'row' }, actions)));
}

function nextStepCard(ctx) {
  const s = ctx.session.state;
  const g = s.goal;
  const req = g.startsWith('request') ? Number(g.slice(7)) - 1 : -1;
  const who = req >= 0 ? REQUESTS[req].who : GARDEN ? 'guide' : 'lupe';
  const empty = s.plots.every(p => !p);
  const buttons = [];
  const hasSeeds = s.lots.some(l => s.unlocked[l.crop - 1]);
  if (empty) buttons.push(makeButton(ctx, hasSeeds ? 'Plant from your shelf' : 'Get seeds', () => ctx.go('seeds'), { key: 'next-seeds', always: true, cls: 'primary' }));
  if (req >= 0) buttons.push(makeButton(ctx, 'Open Requests', () => ctx.go('requests'), { key: 'next-requests', always: true }));
  if (g.startsWith('library')) buttons.push(makeButton(ctx, 'Open Library', () => ctx.go('library'), { key: 'next-library', always: true }));
  buttons.push(makeButton(ctx, 'How to cross', () => ctx.go('help'), { key: 'next-help', always: true }));
  const hint = hintFor(s);
  const speaker = hint ? hint.who : who;
  return h('section', { class: 'card guide next-step', 'aria-label': 'Next step' },
    h('div', { class: 'who', svg: portrait(speaker, PORTRAIT_LABEL[speaker], hint ? hint.mood : 'smile') }),
    h('div', {}, hint ? h('p', { class: 'hint' }, h('strong', {}, `${NAMES[hint.who]}: `), hint.text) : null,
      h('p', { class: hint ? 'small muted' : '' }, goalSummary(s)), h('div', { class: 'row' }, buttons)));
}

// While the Next experiment card is showing Ellie's bet step by step, the top card points to it instead of
// repeating the same paragraph. "What was I doing?" still gives the full goal.
function goalSummary(s) {
  if (s.goal === 'request2' && nextExperiment(s)) return `You're working on request 2, "${REQUESTS[1].title}". The steps are in the Next experiment card, below the garden.`;
  return goalText(s);
}

function worldStrip(ctx) {
  const s = ctx.session.state;
  const done = s.requests.map(r => r.status === 'complete');
  const changes = [
    done[0] ? 'cornmeal on the porch shelf' : `porch shelf: ${s.requests[0].donated} of 12 kernels`,
    done[1] ? (GARDEN ? 'a notebook on the bench' : "Ellie's notebook on the bench") : null, done[2] ? 'festival banner' : null,
    done[3] ? 'bean jar relabeled' : null, done[4] ? 'squash crate for the food bank' : null,
  ].filter(Boolean);
  return h('figure', { class: 'garden-scene' }, h('div', { svg: ctx.sceneBanner() }),
    h('figcaption', { class: 'small muted' }, `Seed library garden: ${changes.join(' · ')}`));
}

function nextCard(ctx, next) {
  const box = h('details', { class: 'card next-experiment', open: !ctx.ui.nextClosed },
    h('summary', { 'data-key': 'next-summary' }, h('strong', {}, next.title)),
    next.lines.map(l => h('p', { class: 'small' }, l)),
    next.status ? h('p', { class: 'small' }, h('strong', {}, next.status)) : null,
    next.ready ? makeButton(ctx, GARDEN ? 'Give your answer on the Requests page' : 'Give Ellie your answer on the Requests page', () => ctx.go('requests'), { cls: 'primary', key: 'next-answer', always: true }) : null);
  box.addEventListener('toggle', () => { ctx.ui.nextClosed = !box.open; });
  return box;
}

// Optional, after all five requests: the player picks a trait question and tests it with the usual tools.
function questionCard(ctx) {
  const s = ctx.session.state;
  const crops = [1, 2, 3].filter(c => s.unlocked[c - 1]);
  if (!crops.includes(ctx.ui.question)) ctx.ui.question = crops[0];
  const b = questionBoard(s, ctx.ui.question);
  const box = h('details', { class: 'card next-experiment question-board', open: !ctx.ui.questionClosed },
    h('summary', { 'data-key': 'question-summary' }, h('strong', {}, 'Try another question')),
    h('p', { class: 'small' }, 'All five requests are done, so this is optional. Pick a question, test a plant with the usual tools, and come back after the harvest to see what it showed.'),
    h('div', { class: 'row', role: 'group', 'aria-label': 'Choose a question' }, crops.map(c => makeButton(ctx, CROP_NAME[c], () => { ctx.ui.question = c; ctx.render(); }, { pressed: c === ctx.ui.question, key: `question-${c}`, always: true }))),
    h('p', {}, h('strong', {}, b.ask)),
    h('h3', {}, 'Clues in your garden'),
    b.candidates.length ? h('ul', { class: 'small' }, b.candidates.map(c => h('li', {}, c.text, ' ', makeButton(ctx, `Open plot ${c.plot + 1}`, () => { ctx.ui.plot = c.plot; ctx.render(); }, { key: `question-plot-${c.plot}`, always: true }))))
      : h('p', { class: 'small' }, `No ${CROP_NAME[b.crop].toLowerCase()} in the garden is an open question right now.`),
    b.lots.length ? h('div', { class: 'small' }, h('p', {}, 'Seeds that could grow one:'), h('ul', {}, b.lots.map(t => h('li', {}, t))),
      makeButton(ctx, 'Open Seeds', () => ctx.go('seeds'), { key: 'question-seeds', always: true })) : null,
    h('p', { class: 'small' }, h('strong', {}, 'How to test it: '), b.route),
    b.tests.length ? h('div', {}, h('h3', {}, 'What your tests showed'), h('ul', { class: 'small' }, b.tests.map(t => h('li', {}, h('strong', {}, `${t.name}: ${t.answer}. `), t.text)))) : null,
    h('p', { class: 'small' }, h('strong', {}, b.next)));
  box.addEventListener('toggle', () => { ctx.ui.questionClosed = !box.open; });
  return box;
}

export function gardenView(ctx) {
  const s = ctx.session.state;
  const view = ctx.session.mode === 'readonly' && ctx.ui.localGardenView || s.profile.settings.gardenView;
  const tut = s.tutorial === 'not-started' || tutorialActive(s);
  const step = tut ? tutorialStep(s) : null;
  const wrap = h('div', { class: 'stack' });
  if (tut) wrap.append(guideCard(ctx));
  else wrap.append(nextStepCard(ctx));
  const ripeCount = s.plots.filter(p => p && isRipe(p, getPlant(s, p.plantId))).length;
  const needing = s.plots.filter(p => p && needsWater(s, p, getPlant(s, p.plantId))).length;
  // Ripe plants make harvesting the main action, unless the guide is pointing at Next morning.
  const harvestFirst = ripeCount > 0 && !(step && step.target === 'next');
  wrap.append(h('div', { class: 'toolbar' },
    makeButton(ctx, 'Next morning', () => ctx.nextMorning(), { cls: (harvestFirst ? '' : 'primary') + (step && step.target === 'next' ? ' guide-target' : ''), key: 'next', disabled: s.tutorial === 'not-started' || s.tutorial === 'first-cross' || s.tutorial === 'plant-f1' }),
    makeButton(ctx, 'Water all', () => ctx.act('waterAll', {}, { sound: 'water' }), { key: 'water-all', disabled: tut || !needing || s.waterUsed >= 6 }),
    makeButton(ctx, `Harvest all ready${ripeCount ? ` (${ripeCount})` : ''}`, () => ctx.harvestAll(), { key: 'harvest-all', disabled: !ripeCount, cls: (harvestFirst ? 'primary' : '') + (step && step.target === 'harvestAll' ? ' guide-target' : '') }),
    h('span', { class: 'water', 'aria-live': 'off' }, tut ? 'The guide gives full water.' : `Water: ${6 - s.waterUsed} of 6 left`),
    makeButton(ctx, view === 'list' ? 'Picture view' : 'List view', () => ctx.setSetting('gardenView', view === 'grid' ? 'list' : 'grid'), { key: 'view-toggle', always: true })));
  // The plots come first, so on a phone the garden is on the first screen; longer guidance follows.
  const layout = h('div', { class: 'garden-layout' });
  layout.append(view === 'list' ? gardenList(ctx) : gardenGrid(ctx, step));
  layout.append(plotPanel(ctx));
  wrap.append(layout);
  if (!tut) {
    const next = nextExperiment(s);
    if (next) wrap.append(nextCard(ctx, next));
    if (s.requests.every(r => r.status === 'complete')) wrap.append(questionCard(ctx));
    wrap.append(worldStrip(ctx));
  }
  return wrap;
}

function plotFlags(s, plot) {
  if (!plot) return [];
  const p = getPlant(s, plot.plantId);
  // The trait in words once it has shown, so the picture is never the only clue.
  const out = p.observed ? [h('span', { class: 'flag-look' }, `${LOOK_TEXT[p.look].symbol} ${LOOK_TEXT[p.look].label}`)] : [];
  if (isRipe(plot, p)) out.push(h('span', { class: 'flag-ready' }, 'Ready'));
  else if (plot.wateredAt === s.morning) out.push(h('span', { class: 'flag-water' }, '💧 Watered'));
  else if (!(plot.mulched && plot.wateredAt === s.morning - 1) && !tutorialActive(s)) out.push(h('span', {}, 'Needs water'));
  return out;
}

function gardenGrid(ctx, step) {
  const s = ctx.session.state;
  const grid = h('div', { class: 'plots', role: 'group', 'aria-label': 'Garden plots' });
  s.plots.forEach((plot, i) => {
    const st = plotStatus(s, i);
    const p = plot ? getPlant(s, plot.plantId) : null;
    const target = step && step.target === i;
    const b = h('button', {
      type: 'button', class: `plot${ctx.ui.plot === i ? ' selected' : ''}${target ? ' guide-target' : ''}`, 'data-key': `plot-${i}`,
      'aria-label': `${st.title}. ${st.lines.join(' ')}`, 'aria-pressed': String(ctx.ui.plot === i),
      onclick: () => { ctx.ui.plot = i; ctx.render(); ctx.focusPanel(); },
      onkeydown: e => {
        const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
        if (moves[e.key] === undefined) return;
        const j = i + moves[e.key];
        if (j < 0 || j > 8) return;
        e.preventDefault();
        grid.querySelector(`[data-key="plot-${j}"]`)?.focus();
      },
    },
    h('div', { class: ctx.ui.grew.has(i) ? 'grow' : '', svg: plotArt(plot, p, s, { colorblind: s.profile.settings.colorblind, splash: ctx.ui.splash.has(i) }) }),
    h('span', { class: 'cap' }, `Plot ${i + 1}${p ? ` · ${plantName(p)}` : ''}`),
    h('span', { class: 'flags' }, plotFlags(s, plot)));
    grid.append(b);
  });
  return grid;
}

function gardenList(ctx) {
  const s = ctx.session.state;
  const table = h('table', { class: 'garden-list' },
    h('caption', { class: 'sr-only' }, 'Garden plots as a list'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Plot'), h('th', { scope: 'col' }, 'Status'), h('th', { scope: 'col' }, 'Open'))));
  const body = h('tbody');
  s.plots.forEach((plot, i) => {
    const st = plotStatus(s, i);
    body.append(h('tr', {},
      h('th', { scope: 'row' }, `Plot ${i + 1}`),
      h('td', {}, h('strong', {}, st.short), h('div', { class: 'small' }, st.lines.join(' '))),
      h('td', {}, h('button', { type: 'button', 'data-key': `plot-${i}`, 'aria-pressed': String(ctx.ui.plot === i), onclick: () => { ctx.ui.plot = i; ctx.render(); ctx.focusPanel(); } }, `Plot ${i + 1}`))));
  });
  table.append(body);
  return table;
}

function punnett(crop, motherBit, fatherBit) {
  const m = bitPair(motherBit), f = bitPair(fatherBit);
  const names = genotypeLabel(crop, [1, 2], true).split('/');
  const al = a => names[a - 1];
  return h('table', { class: 'punnett', 'aria-label': 'Punnett square' },
    h('tr', {}, h('th', { scope: 'col' }, ''), f.map(a => h('th', { scope: 'col' }, `${al(a)} (father)`))),
    // Each box shows the genotype and the look it gives (symbol and word, never color alone).
    m.map(x => h('tr', {}, h('th', { scope: 'row' }, `${al(x)} (mother)`), f.map(y => {
      const pair = sortPair(x, y), look = lookOfPair(crop, pair);
      return h('td', { class: isRecessiveLook(look) ? 'rec' : 'dom' }, h('span', { class: 'geno' }, genotypeLabel(crop, pair, true)),
        h('span', { class: 'look' }, `${LOOK_TEXT[look].symbol} ${LOOK_TEXT[look].label}`));
    }))));
}

function previewNode(s, mother, donorId) {
  const pv = previewCross(s, mother.id, [donorId]);
  if (!pv) return null;
  if (pv.exact) {
    const donor = getPlant(s, donorId);
    const single = pv.odds.filter((n, k) => k < 3 && n).length === 1;
    const expect = single ? `Every offspring will be ${knowledgeText(mother.crop, { possibilities: pv.possibilities, odds: null }).replace('Known: ', '').replace(' (carrier)', '')}: ${LOOK_TEXT[lookOfPair(mother.crop, bitPair(pv.possibilities))].long}.`
      : `Expected offspring: ${knowledgeText(mother.crop, { possibilities: pv.possibilities, odds: pv.odds }).replace('Odds: ', '')}. These are chances for each seed, not promises: "1 in 4" doesn't mean exactly 1 of every 4 seeds.`;
    return h('div', {}, punnett(mother.crop, mother.possibilities, donor.possibilities), h('p', { class: 'small' }, expect));
  }
  return h('p', { class: 'small' }, `A Punnett preview needs both parents known. Offspring could be ${knowledgeText(mother.crop, { possibilities: pv.possibilities, odds: null }).replace('Could be ', '')}.`);
}

function donorList(ctx, i, plot, mother) {
  const s = ctx.session.state;
  let donors = [];
  let hint = '';
  if (mother.crop === 1) {
    donors = s.pollen.map(x => x.plantId);
    hint = donors.length ? '' : 'Collect pollen from a flowering tassel first (this plant or another). Collected pollen lasts only this morning.';
  } else if (mother.crop === 2) {
    donors = s.plots.filter(p => p && p.plantId !== mother.id).map(p => [p, getPlant(s, p.plantId)]).filter(([p, d]) => d.crop === 2 && p.age >= 2 && p.age <= 3).map(([, d]) => d.id);
    hint = donors.length ? '' : 'No other bean is at bud or flower stage. If you do nothing, this bean will self-pollinate when it flowers.';
  } else {
    donors = s.plots.filter(Boolean).map(p => [p, getPlant(s, p.plantId)]).filter(([p, d]) => d.crop === 3 && p.age >= 3).map(([, d]) => d.id);
    hint = donors.length ? '' : 'No squash has open male flowers yet.';
  }
  const box = h('div', { class: 'card stack', 'aria-label': 'Choose a pollen donor' }, h('h3', {}, 'Choose the father'),
    h('p', { class: 'small' }, `${plantName(mother)} is the mother: ${mother.crop === 1 ? 'its ear' : mother.crop === 2 ? 'it' : 'its taped flower'} will grow the seeds. The plant whose pollen you use is the father. ${mother.crop === 2 ? 'To cross it, choose another bean; if you do nothing, it pollinates itself when it flowers.' : "Its own pollen makes a self-pollination; another plant's pollen makes a cross."}`));
  if (hint) box.append(h('p', { class: 'small' }, hint));
  for (const id of donors) {
    const d = getPlant(s, id);
    const k = plotOfPlant(s, id);
    box.append(h('div', { class: 'donor' },
      h('strong', {}, `${plantName(d)}${id === mother.id ? ' (this plant: mother and father, a self-pollination)' : ''}${k >= 0 ? ` · plot ${k + 1}` : ''}`),
      h('div', { class: 'small' }, `${d.observed ? LOOK_TEXT[d.look].long : 'Trait not seen yet'} · ${knowledgeText(d.crop, d)}`),
      previewNode(s, mother, id),
      makeButton(ctx, `Pollinate with ${plantName(d)}`, () => ctx.act('handPollinate', { plot: i, donorId: id }, { sound: 'plant' }), { cls: 'primary', key: `donor-${i}-${id}` })));
  }
  return box;
}

function plotPanel(ctx) {
  const s = ctx.session.state;
  const i = ctx.ui.plot;
  const panel = h('section', { class: 'card plot-panel', id: 'plot-panel', tabindex: '-1', 'aria-label': 'Selected plot' });
  if (i === null || i === undefined) {
    panel.append(h('p', {}, 'Choose a plot to see what it needs.'));
    return panel;
  }
  const plot = s.plots[i];
  const st = plotStatus(s, i);
  panel.append(h('h2', {}, st.title));
  if (!plot) {
    panel.append(h('p', {}, 'This plot is empty.'));
    if (s.tutorial === 'not-started' || tutorialActive(s)) { panel.append(h('p', { class: 'small' }, 'Follow the guide first, or skip it.')); return panel; }
    const lots = s.lots.filter(l => s.unlocked[l.crop - 1]).sort((a, b) => favRank(s, b) - favRank(s, a) || b.batchId - a.batchId);
    if (!lots.length) panel.append(h('p', {}, 'Your seed shelf is empty. Get starter packets on the Seeds page.'), makeButton(ctx, 'Go to Seeds', () => ctx.go('seeds'), { always: true }));
    const list = h('ul', {});
    for (const lot of lots.slice(0, 8)) {
      const sum = lotSummary(s, lot);
      list.append(h('li', {}, h('span', {}, `${sum.look.symbol} ${sum.title} (${sum.count}) · ${sum.knowledge} `),
        makeButton(ctx, 'Plant one here', () => ctx.act('plant', { plot: i, batchId: lot.batchId, look: lot.look }, { sound: 'plant', grew: i }), { key: `plant-${i}-${lot.batchId}-${lot.look}`, aria: `Plant one ${sum.title} in plot ${i + 1}` })));
    }
    panel.append(list);
    if (lots.length > 8) panel.append(makeButton(ctx, 'More seeds on the Seeds page', () => ctx.go('seeds'), { always: true }));
    return panel;
  }
  const p = getPlant(s, plot.plantId);
  panel.append(h('div', { class: 'panel-art', svg: plotArt(plot, p, s, { colorblind: s.profile.settings.colorblind }) }));
  panel.append(h('p', { class: 'small muted' }, `${plantOrigin(s, p)}.`));
  panel.append(h('ul', {}, st.lines.map(l => h('li', {}, l))));
  const ev = evidenceText(p);
  if (ev) panel.append(h('p', { class: 'small' }, ev));
  const tut = s.tutorial === 'not-started' || tutorialActive(s);
  const pol = plot.pollination;
  const ripe = isRipe(plot, p);
  const acts = [];
  const add = (label, f, key, cls) => acts.push(makeButton(ctx, label, f, { key: `${key}-${i}`, cls }));
  if (!tut && !ripe && needsWater(s, plot, p)) add(s.waterUsed < 6 ? 'Water' : 'No water left today', () => ctx.act('water', { plot: i }, { sound: 'water' }), 'water', s.waterUsed < 6 ? 'primary' : '');
  if (!tut && s.mulchAvailable && !plot.mulched) add('Mulch (free)', () => ctx.act('mulch', { plot: i }, { sound: 'tap' }), 'mulch');
  if (p.crop === 1) {
    if (!tut && !plot.earBagged && (plot.age === 2 || (plot.age === 3 && !pol))) add('Bag the ear', () => ctx.act('bagEar', { plot: i }, { sound: 'tap' }), 'bag-ear');
    if (!tut && !plot.tasselBagged && plot.age >= 2) add('Bag the tassel', () => ctx.act('bagTassel', { plot: i }, { sound: 'tap' }), 'bag-tassel');
    const guidePollen = s.tutorial === 'first-cross' && i === 1;
    if ((!tut || guidePollen) && plot.age === 3 && !s.pollen.some(x => x.plantId === p.id)) add('Collect pollen', () => ctx.act('collectPollen', { plot: i }, { sound: 'tap' }), 'pollen', guidePollen ? 'primary guide-target' : '');
    if (!tut && plot.age === 3 && plot.earBagged && !pol) add('Self-pollinate this ear', () => ctx.selfCorn(i), 'self', 'primary');
    if (!tut && pol && pol.ticks === 1) add('Pick the fresh ear', () => ctx.confirmPick(i, 'fresh corn'), 'pick');
  } else if (p.crop === 2) {
    if (plot.age === 4) add('Pick green beans', () => ctx.confirmPick(i, 'green beans'), 'pick');
  } else {
    if (plot.femalePhase === 'bud' && !plot.budTaped) add('Tape the female bud', () => ctx.act('tapeBud', { plot: i }, { sound: 'tap' }), 'tape');
    if (pol && (pol.ticks === 1 || pol.ticks === 2)) add('Pick the young squash', () => ctx.confirmPick(i, 'young squash'), 'pick');
  }
  if (ripe) add('Harvest', () => ctx.harvest(i), 'harvest', 'primary');
  panel.append(h('div', { class: 'actions' }, acts));
  const crossable = !pol && ((p.crop === 1 && plot.age === 3 && plot.earBagged) || (p.crop === 2 && plot.age === 2) || (p.crop === 3 && plot.femalePhase === 'open' && plot.budTaped));
  if (crossable && s.tutorial !== 'first-cross') panel.append(donorList(ctx, i, plot, p));
  if (pol && !ripe && !tut) {
    const pred = h('fieldset', { class: 'card' }, h('legend', {}, 'Predict the offspring'));
    pred.append(h('p', { class: 'small' }, `${parentsText(s, p, pol)} ${PREDICTION_HELP}`));
    pred.append(h('div', { class: 'row' }, predictionChoices(p.crop).map(([v, label]) => makeButton(ctx, label, () => ctx.predict([i], v), { pressed: plot.prediction === v, key: `pred-${i}-${v}` }))));
    if (p.crop !== 1) pred.append(h('p', { class: 'small' }, OBSERVE_WHEN[p.crop]));
    panel.append(pred);
  }
  panel.append(h('div', { class: 'actions' },
    makeButton(ctx, 'Family tree', () => ctx.family({ plantId: p.id }), { key: `tree-${i}`, always: true }),
    !tut ? makeButton(ctx, 'Compost plant', () => ctx.confirmCompostPlant(i), { cls: 'danger', key: `compost-${i}` }) : null));
  return panel;
}

// Mother and father(s) of a pending pollination, from what the player knows about each.
function parentsText(s, mother, pol) {
  const about = q => `${plantName(q)} (${q.observed ? LOOK_TEXT[q.look].label : 'trait not seen yet'}; ${knowledgeText(q.crop, q)})`;
  let father;
  if (pol.mode === 'self') father = 'the same plant (self-pollinated)';
  else if (pol.donors.length === 1) { const f = getPlant(s, pol.donors[0]); father = f ? about(f) : `${CROP_NAME[mother.crop]} ${pol.donors[0]}`; }
  else father = `one of ${pol.donors.length} plants that were shedding pollen`;
  return `Mother: ${about(mother)}. Father: ${father}.`;
}

function favRank(s, lot) { return s.favorites.some(([b, l]) => b === lot.batchId && l === lot.look) ? 1 : 0; }

// ------------------------------------------------------------------ seeds

export function seedsView(ctx) {
  const s = ctx.session.state;
  const ui = ctx.ui;
  const wrap = h('div', { class: 'stack' });
  wrap.append(h('h1', {}, 'Seeds'), h('p', {}, shelfText(s)));
  if (s.lots.length >= 110) wrap.append(h('p', { class: 'notice' }, 'The shelf is nearly full. Compost lots you no longer need so harvests have room.'));
  const tut = s.tutorial === 'not-started' || tutorialActive(s);
  const packets = h('div', { class: 'packets' });
  for (const crop of CROPS) {
    if (!s.unlocked[crop - 1]) {
      packets.append(h('div', { class: 'card muted' }, h('h3', {}, CROP_NAME[crop]), crop === 2 ? 'Unlocks after a corn harvest shows a wrinkled kernel, or after any two corn harvests.' : 'Unlocks after your first bean seed harvest.'));
      continue;
    }
    const lines = STARTER_LINES[crop];
    const geno = line => genotypeLabel(crop, line === 'dominant' ? [1, 1] : [2, 2], true);
    packets.append(h('div', { class: 'card stack' }, h('h3', {}, CROP_NAME[crop]), h('p', { class: 'small' }, CROP_INTRO[crop]),
      ['recessive', 'dominant'].map(line => h('div', { class: 'row' }, h('span', { svg: packetArt(crop, 'packet', line) }),
        makeButton(ctx, `${lines[line]} starter packet (${geno(line)}, 6 seeds)`, () => ctx.act('takeStarter', { crop, line }, { sound: 'tap' }), { key: `starter-${crop}-${line}`, disabled: tut }))),
      h('div', { class: 'row' }, h('span', { svg: packetArt(crop, 'jar') }),
        makeButton(ctx, 'Mystery jar (6 seeds)', () => ctx.act('takeJar', { crop }, { sound: 'tap' }), { key: `jar-${crop}`, disabled: tut }))));
  }
  wrap.append(h('section', { 'aria-label': 'Get seeds' }, h('h2', {}, 'Get seeds'), packets));
  const codeInput = h('input', { type: 'text', id: 'seed-code', maxlength: 256, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'SK1-…' });
  codeInput.value = ui.seedDraft || '';
  codeInput.setAttribute('data-key', 'seed-code');
  codeInput.addEventListener('input', () => { ui.seedDraft = codeInput.value; });
  wrap.append(h('section', { class: 'card', 'aria-label': 'Add a Seed Code' },
    h('label', { for: 'seed-code' }, 'Got a Seed Code from a friend? Enter it to add one gift seed.'),
    h('div', { class: 'row' }, codeInput, makeButton(ctx, 'Add seed', () => { const r = ctx.importSeed(codeInput.value); if (r && r.ok) codeInput.value = ''; }, { key: 'seed-add', disabled: tut }))));
  const filters = h('div', { class: 'row', role: 'group', 'aria-label': 'Filter seed lots' },
    [[0, 'All'], [1, 'Corn'], [2, 'Beans'], [3, 'Squash']].map(([c, l]) => makeButton(ctx, l, () => { ui.shelfCrop = c; ctx.render(); }, { pressed: ui.shelfCrop === c, key: `filter-${c}`, always: true })),
    makeButton(ctx, '★ Favorites only', () => { ui.favOnly = !ui.favOnly; ctx.render(); }, { pressed: ui.favOnly, key: 'filter-fav', always: true }));
  const sortSel = h('select', { id: 'shelf-sort' }, [['new', 'Newest first'], ['old', 'Oldest first'], ['count', 'Most seeds'], ['crop', 'By crop']].map(([v, l]) => h('option', { value: v, selected: (ui.shelfSort || 'new') === v }, l)));
  sortSel.setAttribute('data-key', 'shelf-sort');
  sortSel.addEventListener('change', () => { ui.shelfSort = sortSel.value; ctx.render(); });
  const unseen = s.lots.filter(l => !l.revealed).length;
  wrap.append(h('h2', {}, 'Your seed lots'), filters, h('div', { class: 'row' }, h('label', { for: 'shelf-sort', class: 'inline' }, 'Sort '), sortSel,
    unseen ? makeButton(ctx, `Mark ${unseen} new ${unseen === 1 ? 'lot' : 'lots'} as seen`, () => ctx.act('ackReveal', {}, { quiet: true }), { key: 'mark-seen' }) : null));
  const order = { new: (a, b) => b.batchId - a.batchId, old: (a, b) => a.batchId - b.batchId, count: (a, b) => lotSize(b) - lotSize(a), crop: (a, b) => a.crop - b.crop || b.batchId - a.batchId }[ui.shelfSort || 'new'];
  const lots = s.lots.filter(l => (!ui.shelfCrop || l.crop === ui.shelfCrop) && (!ui.favOnly || favRank(s, l)))
    .sort((a, b) => favRank(s, b) - favRank(s, a) || order(a, b));
  const list = h('div', { class: 'lots' });
  if (!lots.length) list.append(h('p', { class: 'muted' }, 'No seed lots here yet.'));
  const empties = s.plots.map((p, i) => (p ? null : i)).filter(i => i !== null);
  const limit = ui.shelfLimit || 40;
  for (const lot of lots.slice(0, limit)) {
    const sum = lotSummary(s, lot);
    const fav = favRank(s, lot);
    const choice = `${lot.batchId}-${lot.look}`;
    const selectedPlot = ui.plotChoices?.get(choice);
    const sel = h('select', { 'data-key': 'lot-select-' + choice, 'aria-label': `Plot for ${sum.title}`, disabled: !empties.length || tut || !s.unlocked[lot.crop - 1] },
      empties.length ? empties.map(i => h('option', { value: String(i), selected: i === selectedPlot }, `Plot ${i + 1}`)) : h('option', {}, 'Plots full'));
    sel.addEventListener('change', () => { ui.plotChoices.set(choice, Number(sel.value)); });
    list.append(h('article', { class: 'card lot', 'aria-label': sum.title },
      h('div', { class: 'ico', svg: lotIcon(lot) }),
      h('div', {},
        // The favorite star sits beside the name (a toggle with a steady name), so the action row fits one line on a phone.
        h('div', { class: 'lot-head' }, h('h3', {}, sum.title, ' ', !lot.revealed ? h('span', { class: 'badge new' }, 'New') : null),
          makeButton(ctx, fav ? '★' : '☆', () => ctx.act('toggleFavorite', { batchId: lot.batchId, look: lot.look }), { key: `fav-${lot.batchId}-${lot.look}`, cls: 'fav-toggle', aria: `Favorite: ${sum.title}`, pressed: fav })),
        h('p', { class: 'small' }, `${sum.count} ${sum.count === 1 ? 'seed' : 'seeds'} · ${sum.look.long}`),
        h('p', { class: 'small' }, `${sum.origin} · ${sum.knowledge}`),
        lot.tutorial ? h('p', { class: 'small muted' }, 'From the guided example.') : null,
        !s.unlocked[lot.crop - 1] ? h('p', { class: 'small' }, `${CROP_NAME[lot.crop]} is not unlocked yet, so this can't be planted yet.`) : null,
        h('div', { class: 'row' }, sel,
          makeButton(ctx, 'Plant', () => ctx.act('plant', { plot: Number(sel.value), batchId: lot.batchId, look: lot.look }, { sound: 'plant', grew: Number(sel.value) }), { key: `lot-plant-${lot.batchId}-${lot.look}`, disabled: !empties.length || tut || !s.unlocked[lot.crop - 1] }),
          // Less frequent actions sit behind "More", so each lot is short on a phone. The open one stays open across
          // re-renders, so focus can return to the button that was used.
          (() => {
            const key = `${lot.batchId}-${lot.look}`;
            return h('details', { class: 'lot-more', open: ui.lotMore === key, ontoggle: e => { if (e.target.open) ui.lotMore = key; else if (ui.lotMore === key) ui.lotMore = null; } },
              h('summary', { 'data-key': `more-${key}` }, 'More'),
              h('div', { class: 'row' },
                makeButton(ctx, 'Share Seed Code', () => ctx.shareSeed(lot), { key: `share-${key}`, always: true }),
                makeButton(ctx, 'Family tree', () => ctx.family({ lot }), { key: `ltree-${key}`, always: true }),
                makeButton(ctx, 'Compost', () => ctx.confirmCompostLot(lot), { cls: 'danger', key: `lcompost-${key}`, disabled: tut })));
          })()))));
  }
  wrap.append(list);
  if (lots.length > limit) wrap.append(makeButton(ctx, `Show ${Math.min(40, lots.length - limit)} more (${lots.length - limit} not shown)`, () => { ui.shelfLimit = limit + 40; ctx.render(); }, { key: 'shelf-more', always: true }));
  return wrap;
}

// ------------------------------------------------------------------ requests

export function requestsView(ctx) {
  const s = ctx.session.state;
  const wrap = h('div', { class: 'stack' }, h('h1', {}, 'Requests'));
  const open = s.requests.map((r, i) => [r, i]).filter(([r]) => r.status === 'available');
  const done = s.requests.map((r, i) => [r, i]).filter(([r]) => r.status === 'complete');
  const lockedIdx = s.requests.map((r, i) => (r.status === 'locked' ? i : -1)).filter(i => i >= 0);
  const locked = lockedIdx.length;
  const when = [...new Set(lockedIdx.map(i => (i < 3 ? 'after the guide' : i === 3 ? 'when beans unlock' : 'when squash unlocks')))];
  if (!open.length && !done.length) wrap.append(h('p', {}, 'Finish or skip the guide to open more requests.'));
  for (const [r, i] of open) wrap.append(requestCard(ctx, r, i));
  if (locked) wrap.append(h('p', { class: 'muted' }, `${locked} more ${locked === 1 ? 'request unlocks' : 'requests unlock'} as you play: ${when.length > 1 ? `${when.slice(0, -1).join(', ')}${when.length > 2 ? ',' : ''} and ${when.at(-1)}` : when[0]}.`));
  if (done.length) {
    wrap.append(h('h2', {}, 'Finished'));
    for (const [r, i] of done) wrap.append(requestCard(ctx, r, i));
  }
  if (s.requests.every(r => r.status === 'complete')) wrap.append(h('p', { class: 'card' }, 'All five requests are finished. Your garden is still yours to explore.'));
  return wrap;
}

function requestCard(ctx, r, i) {
  const s = ctx.session.state;
  const R = REQUESTS[i];
  const complete = r.status === 'complete';
  const quote = REQUEST_LINES[i];
  const body = h('div', {}, h('h3', {}, `${i + 1}. ${R.title}`, complete ? ' ✓' : ''),
    !complete && !GARDEN ? h('p', { class: 'quote' }, `${NAMES[quote.who]}: "${quote.text}"`) : null,
    h('p', {}, R.ask), h('p', { class: 'small' }, `Reward: ${R.reward}`));
  if (R.target) body.append(h('p', {}, `Donated: ${r.donated} of ${R.target} `, h('progress', { max: String(R.target), value: String(r.donated), 'aria-label': `${r.donated} of ${R.target} donated` })));
  if (i === 1 || i === 3) body.append(h('p', { class: 'small' }, attemptText(s, i)));
  if (!complete) {
    if (R.target) body.append(makeButton(ctx, 'Donate kernels', () => ctx.donate(i), { cls: 'primary', key: `donate-${i}` }));
    if (i === 1 || i === 3) body.append(makeButton(ctx, 'Give your answer', () => ctx.answer(i), { cls: 'primary', key: `answer-${i}`, disabled: !(r.attempt && r.attempt.eligible && r.attempt.observed > 0) }));
  } else {
    if (i === 1) body.append(h('p', {}, GARDEN ? ellieResponse(r.attempt.answer) : `Ellie: "${ellieResponse(r.attempt.answer)}"`));
    if (i === 3) body.append(h('p', {}, lupeLabelText(r.attempt.answer)));
    if (i === 4 && r.proof) {
      body.append(h('p', {}, `Squash ${r.proof.plantId} grew ${r.proof.childLook} young fruit; its mother, Squash ${r.proof.motherId}, grew ${r.proof.motherLook} fruit. The food bank gets squash.`));
      // The spec's "notebook page" reward, written from the saved proof only.
      body.append(h('figure', { class: 'notebook' }, h('figcaption', {}, GARDEN ? 'The notebook: Squash surprise ★' : "Ellie's notebook: Squash surprise ★"),
        h('p', {}, `Mother: Squash ${r.proof.motherId}, ${r.proof.motherLook} fruit.`),
        h('p', {}, `Her seedling: Squash ${r.proof.plantId}, ${r.proof.childLook} fruit.`),
        h('p', {}, 'A squash fruit belongs to its mother, so the seeds inside could not show their own shade. This one had to grow up to show it.')));
    }
  }
  return h('article', { class: `card req${complete ? ' done' : ''}` }, h('div', { class: 'portrait', svg: portrait(R.who, PORTRAIT_LABEL[R.who], complete ? 'laugh' : quote.mood) }), body);
}

// ------------------------------------------------------------------ library

export function libraryView(ctx) {
  const s = ctx.session.state;
  const found = s.library.filter(Boolean).length;
  const wrap = h('div', { class: 'stack' }, h('h1', {}, 'Library'), h('p', {}, 'Nine optional discovery pages, three for each crop. They open from your own observations and experiments.'),
    h('p', { class: 'library-progress' }, h('strong', {}, `${found} of 9 pages found`), found === 9 ? ': every page is open.' : '.'),
    h('progress', { max: 9, value: found, 'aria-hidden': 'true' }));
  for (const crop of CROPS) {
    const pages = h('div', { class: 'pages' });
    LIBRARY.filter(l => l.crop === crop).forEach((page, k) => {
      const d = s.library[(crop - 1) * 3 + k];
      if (!d) { pages.append(h('article', { class: 'card page locked' }, h('h3', {}, 'Not discovered yet'), h('p', { class: 'small' }, LIBRARY_HINTS[page.kind]))); return; }
      const subject = getPlant(s, d.plantId);
      const evidence = page.kind === 'strong' ? evidenceText({ evidence: d.evidence }) : null;
      pages.append(h('article', { class: 'card page' }, h('div', { class: 'page-art', svg: libraryArt(crop, page.kind) }), h('h3', {}, page.title), h('p', {}, page.body),
        h('p', { class: 'small muted' }, crop === 1 && page.kind === 'recessive'
          ? `Found on the ear of ${CROP_NAME[crop]} ${d.plantId}${subject ? '' : ' (older history not kept)'}: wrinkled kernels.`
          : `Found with ${CROP_NAME[crop]} ${d.plantId}${subject ? '' : ' (older history not kept)'} · ${LOOK_TEXT[d.look].long}.`),
        evidence ? h('p', { class: 'small' }, evidence) : null));
    });
    wrap.append(h('section', { 'aria-label': `${CROP_NAME[crop]} pages` }, h('h2', {}, `${CROP_NAME[crop]}${s.unlocked[crop - 1] ? ` · ${s.library.slice((crop - 1) * 3, crop * 3).filter(Boolean).length} of 3` : ' (locked)'}`), pages));
  }
  // Garden edition: conversations and story cards are held for review, so neither section is shown.
  if (GARDEN) return wrap;
  const convo = replayableScenes(s);
  wrap.append(h('h2', {}, 'Conversations'), h('p', { class: 'small muted' }, 'Replay any conversation with Doña Lupe and Ellie that you have reached.'),
    h('div', { class: 'row' }, convo.map((sc, k) => makeButton(ctx, sc.title.replace(/^Request finished: /, ''), () => ctx.scene(sc), { key: `convo-${k}`, always: true }))));
  wrap.append(h('h2', {}, 'Story cards'), h('p', { class: 'draft' }, STORY_STATUS));
  const cards = h('div', { class: 'pages' });
  STORIES.forEach((st, k) => {
    cards.append(s.stories[k]
      ? h('article', { class: 'card page' }, h('h3', {}, st.title), makeButton(ctx, `Read: ${st.title}`, () => ctx.story(k), { key: `story-${k}`, always: true }))
      : h('article', { class: 'card page locked' }, h('h3', {}, 'Story card locked'), h('p', { class: 'small' }, st.unlock)));
  });
  wrap.append(cards);
  return wrap;
}

// ------------------------------------------------------------------ settings

// Whether the browser has agreed to keep saved games (DECISIONS 92). Shown only once the browser has
// answered, and never for a game that isn't saving to this browser at all.
function keepStorage(ctx) {
  const k = ctx.ui.storageKept;
  if (ctx.session.mode === 'unsaved' || !KEEP_TEXT[k] || k.startsWith('asked')) return null;
  return h('div', { class: 'stack keep-storage', 'data-keep': k },
    h('p', { class: 'small' }, KEEP_TEXT[k]),
    k === 'no' ? h('div', { class: 'row' }, makeButton(ctx, 'Ask the browser to keep saves', () => ctx.keepStorage(), { key: 'keep-storage', always: true })) : null);
}

export function settingsView(ctx) {
  const s = ctx.session.state;
  const set = s.profile.settings;
  const ro = ctx.session.mode === 'readonly';
  const wrap = h('div', { class: 'stack' }, h('h1', {}, 'Settings'));
  const range = (key, label) => {
    const id = `set-${key}`;
    const input = h('input', { type: 'range', id, 'data-key': id, min: '0', max: '100', step: '10', value: String(set[key]), disabled: ro });
    input.addEventListener('change', () => ctx.setSetting(key, Number(input.value)));
    return h('label', { for: id }, `${label}: ${set[key]}%`, input);
  };
  const toggle = (key, label) => makeButton(ctx, `${label}: ${set[key] ? 'on' : 'off'}`, () => ctx.setSetting(key, !set[key]), { pressed: set[key], key: `set-${key}` });
  const textSel = h('select', { id: 'set-text', disabled: ro }, [100, 125, 150, 175, 200].map(v => h('option', { value: String(v), selected: v === set.text }, `${v}%`)));
  textSel.setAttribute('data-key', 'set-text');
  textSel.addEventListener('change', () => ctx.setSetting('text', Number(textSel.value)));
  wrap.append(h('section', { class: 'card stack', 'aria-label': 'Sound and display' }, h('h2', {}, 'Sound and display'),
    range('music', 'Music'), range('effects', 'Sound effects'),
    h('label', { for: 'set-text' }, 'Text size', textSel),
    h('div', { class: 'row' }, toggle('reducedMotion', 'Reduced motion'), toggle('colorblind', 'Extra patterns for colors'), toggle('readAloud', 'Read aloud'),
      makeButton(ctx, `Garden view: ${set.gardenView === 'grid' ? 'pictures' : 'list'}`, () => ctx.setSetting('gardenView', set.gardenView === 'grid' ? 'list' : 'grid'), { key: 'set-view' })),
    ctx.reader.available ? null : h('p', { class: 'small muted' }, 'Read aloud is not available in this browser.')));
  // profile
  const nameSel = h('select', { id: 'set-name', disabled: ro }, PROFILE_NAMES.map((n, k) => h('option', { value: String(k + 1), selected: k + 1 === s.profile.labelPreset }, n)));
  nameSel.setAttribute('data-key', 'set-name');
  nameSel.addEventListener('change', () => ctx.act('setProfile', { labelPreset: Number(nameSel.value), iconPreset: s.profile.iconPreset }));
  wrap.append(h('section', { class: 'card stack', 'aria-label': 'Profile' }, h('h2', {}, 'Profile'),
    h('label', { for: 'set-name' }, 'Profile name', nameSel),
    h('div', { class: 'row' },
      makeButton(ctx, s.security.kind === 'pin' ? 'Change PIN' : 'Set a PIN', () => ctx.pinSetup(), { key: 'pin-set' }),
      s.security.kind === 'pin' ? makeButton(ctx, 'Remove PIN', () => ctx.pinRemove(), { key: 'pin-remove' }) : null,
      makeButton(ctx, 'Switch profile', () => ctx.switchProfile(), { key: 'switch', always: true })),
    h('p', { class: 'small muted' }, 'A PIN is a casual lock for this game on a shared device. It is not encryption or strong security.')));
  wrap.append(h('section', { class: 'card stack', 'aria-label': 'Backups' }, h('h2', {}, 'Backups'),
    h('p', {}, 'Your progress lives only in this browser. Download a backup file to keep it safe, move it to another device, or restore it after browser data is cleared.'),
    h('p', { class: 'small' }, 'Backups are not encrypted. Anyone with a backup file or Save Code can read or edit it and remove its PIN prompt. Keep backups private.'),
    h('div', { class: 'row' },
      makeButton(ctx, 'Download save backup', () => ctx.downloadBackup(), { cls: 'primary', key: 'backup-download', always: true }),
      makeButton(ctx, 'Share backup', () => ctx.shareBackup(), { key: 'backup-share', always: true }),
      makeButton(ctx, 'Copy Save Code', () => ctx.copyBackup(), { key: 'backup-copy', always: true })),
    h('div', { class: 'row' },
      makeButton(ctx, 'Restore backup from file', () => ctx.restoreFromFile(), { key: 'restore-file', always: true }),
      makeButton(ctx, 'Paste a Save Code', () => ctx.pasteCode(), { key: 'restore-paste', always: true })),
    keepStorage(ctx)));
  wrap.append(h('section', { class: 'card stack', 'aria-label': 'Offline and updates' }, h('h2', {}, 'Offline and updates'),
    h('p', {}, ctx.ui.offline === 'yes' ? 'Available offline: every game file is stored on this device.' : ctx.ui.offline === 'none' ? 'Offline play is not available when the game is opened this way.' : 'Not yet available offline. Keep the game open while it finishes storing its files.'),
    ctx.ui.update ? makeButton(ctx, 'Install the waiting update', () => ctx.applyUpdate(), { key: 'update', always: true }) : h('p', { class: 'small muted' }, 'No update waiting. Updates never install in the middle of play; you choose when.')));
  wrap.append(h('section', { class: 'card stack', 'aria-label': 'Privacy and about' }, h('h2', {}, 'Privacy and about'),
    h('p', {}, 'Seedkeepers keeps your progress only in this browser on this device. It has no accounts, ads, tracking, chat, camera or microphone, and it makes no network requests except loading its own files. Backups and Seed Codes leave the device only when you save or share them yourself.'),
    GARDEN
      ? h('p', {}, h('span', { class: 'badge test' }, 'Garden beta'), ' This is a beta test build of the garden simulation. Help us find anything confusing or broken; your progress stays on this device.')
      : h('p', {}, h('span', { class: 'badge test' }, 'Test candidate'), ' This is an unreleased test build. Story cards are drafts awaiting review, and character scenes have not yet had community review.'),
    h('p', { class: 'small muted' }, 'Genetics model: corn Su1/su1-Ref (kernel type), beans Fin/fin (growth habit), squash L-2/l-2 (young fruit shade) in fixed teaching backgrounds. In real squash, young fruit are dark only when both L-1 and L-2 have a dark copy, and other genes can shift the shade; every squash here already carries the dark L-1 copy, so L-2 alone decides. Keeping the young shade through maturity is a display simplification. No mutation.')));
  return wrap;
}

// ------------------------------------------------------------------ help

// Illustrated steps shown above the matching Help sections. The written step is the content; the drawing is decoration.
const HELP_STEPS = {
  'Crossing corn': [
    ['corn-bag', 'Bag the ear while the plant shows "ear and tassel forming".'],
    ['corn-pollen', 'Next morning it flowers: collect pollen from a tassel.'],
    ['corn-apply', 'Put that pollen on the bagged ear the same morning.'],
    ['corn-harvest', 'Harvest the dry ear: the kernels show smooth ● or wrinkled ✱.'],
  ],
  'Crossing beans': [
    ['bean-habit', 'At buds, each bean shows its habit: keeps growing ↑ or stops in flowers ✿.'],
    ['bean-cross', 'Cross it at buds with another bean at buds or flowers. Otherwise it pollinates itself.'],
  ],
  'Crossing squash': [
    ['squash-tape', 'Tape the female bud before it opens.'],
    ['squash-pollinate', 'Bring pollen from a male flower (any squash, including itself).'],
    ['squash-fruit', 'The fruit belongs to the mother. Grow its seeds to see their shade.'],
  ],
};

const HELP = [
  ['How a morning works', [
    'Time moves only when you press Next morning. Closing the game pauses it, and plants never die from neglect.',
    'You have six waterings each morning. A plant grows overnight if it was watered that morning. With mulch, watering the morning before is enough. Unwatered plants simply wait.',
    'Ripe plants wait without water until you harvest them. Harvest all ready gathers every ripe plant at once, and skips any harvest the shelf has no room for.',
  ]],
  ['Crossing corn', [
    'When a plant shows "ear and tassel forming", bag its ear (so wind pollen cannot reach it) and, if you like, its tassel.',
    'The next morning it flowers. Collect pollen from any flowering tassel, bagged or not, and put it on a bagged ear the same morning. Pollen does not keep overnight.',
    'Using a plant\'s own pollen on its own ear is a self-cross; "Self-pollinate this ear" does both steps at once.',
    'An unbagged ear is pollinated by the wind from every flowering, unbagged tassel, including its own.',
    'Kernel type shows when you harvest the dry ear: smooth ● or wrinkled ✱.',
  ]],
  ['Crossing beans', [
    'At the bud stage a bean shows its habit: keeps growing ↑ (indeterminate) or stops in flowers ✿ (determinate).',
    'While it is at buds, you can cross it with another bean at buds or flowers. If you do nothing, it self-pollinates when it flowers. In this game, beans never cross on their own. Real beans sometimes do, when bees carry pollen.',
    'Seed coats look alike. Grow the offspring to buds to see what they carry.',
  ]],
  ['Crossing squash', [
    'Tape the female bud before it opens. A taped flower waits for you to hand-pollinate it with pollen from any squash showing male flowers (including itself).',
    'If a taped flower is not pollinated it withers, and a new untaped bud follows. Each new bud needs new tape.',
    'Untaped flowers are pollinated by every squash with open male flowers.',
    'Fruit belongs to the mother plant. The seeds inside show their own shade only when they grow their own young fruit: dark ■ or light □.',
  ]],
  ['Words that help', [
    'Allele: one version of a gene. Each plant carries two, one from each parent. Su and su are the two corn alleles here.',
    'Genotype: the pair a plant carries, like Su/su. Phenotype (look): what you can see, like a smooth kernel.',
    'Dominant: one copy is enough to show (Su, Fin, L-2). Recessive: shows only with two copies (su, fin, l-2).',
    'Carrier: looks dominant but carries one recessive copy, like Su/su.',
    'Self-cross: a plant pollinated by itself. Test cross: an unknown plant crossed with a known recessive one.',
    'Punnett square: a grid of every way the parents\' alleles can combine. The game shows one when both parents are known.',
    'Strong evidence: so many offspring with no recessive trait that a carrier parent would be very unlikely (less than 1 in 2,000). Still not proof.',
  ]],
  ['Seeds, sharing and backups', [
    'The seed shelf holds 120 lots. Star favorites so they stay at the top, and compost lots you no longer need.',
    'Share Seed Code copies one seed for a friend. Nothing leaves your shelf. A gift seed arrives without family history.',
    'Your progress lives in this browser only. Download a backup from Settings now and then. Restore it from the profiles screen on any device.',
  ]],
  ['Controls and comfort', [
    'Use Tab and Shift+Tab to move, Enter or Space to press, and arrow keys to move between garden plots. Escape closes a dialog.',
    'List view describes every plot in words, for screen readers or when pictures are hard to see.',
    'Settings: text size up to 200%, reduced motion, extra patterns for colors, read aloud, and separate music and sound volumes.',
  ]],
];

export function helpView(ctx) {
  const wrap = h('div', { class: 'stack' }, h('h1', {}, 'How to play'));
  wrap.append(h('nav', { class: 'card', 'aria-label': 'Help topics' }, h('ul', { class: 'help-toc' }, HELP.map(([t], k) => h('li', {}, h('a', { href: `#help-${k}` }, t))))));
  HELP.forEach(([title, paras], k) => {
    const sec = h('section', { class: 'card', id: `help-${k}`, 'aria-labelledby': `help-h-${k}` }, h('h2', { id: `help-h-${k}` }, title));
    const steps = HELP_STEPS[title];
    if (steps) sec.append(h('ol', { class: 'help-steps', 'aria-label': `${title}, step by step` }, steps.map(([art, text]) => h('li', {}, h('div', { class: 'help-step-art', svg: helpStepArt(art) }), h('p', {}, text)))));
    sec.append(h('ul', {}, paras.map(p => h('li', {}, p))));
    wrap.append(sec);
  });
  wrap.append(makeButton(ctx, 'Read this page aloud', () => ctx.reader.say(HELP.map(([t, p]) => `${t}. ${p.join(' ')}`).join(' '), true), { key: 'help-read', always: true, disabled: !ctx.reader.available }));
  return wrap;
}
