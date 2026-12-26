// Player-facing text. Everything here uses only observable knowledge, never hidden genotypes
// or actual fathers.
import {
  CROP_NAME, STARTER_LINES, bitsOf, bitPair, isSingle, genotypeLabel, Aa, DOM, likelihood, isStrongEvidence, OFFSPRING,
  AA, isDominantLook,
} from '../core/model.js';
import { getPlant, stageOf, isRipe, lotSize, tutorialActive, LINES } from '../core/engine.js';
import { GARDEN } from '../edition.js';

export const PROFILE_NAMES = [
  'Sunflower', 'Bluebird', 'Juniper', 'Marigold', 'Cedar', 'Willow', 'Clover', 'Sage',
  'Maple', 'Aspen', 'Poppy', 'Fern', 'Robin', 'Wren', 'Lark', 'Heron',
  'Otter', 'Badger', 'Fox', 'Pinyon', 'Yucca', 'Agave', 'Primrose', 'Thistle',
  'Ivy', 'Basil', 'Mint', 'Thyme', 'Dahlia', 'Zinnia', 'Cosmos', 'Sorrel',
];

export const LOOK_TEXT = {
  smooth: { label: 'smooth', symbol: '●', long: 'smooth kernel' },
  wrinkled: { label: 'wrinkled', symbol: '✱', long: 'wrinkled kernel' },
  indeterminate: { label: 'keeps growing', symbol: '↑', long: 'indeterminate: the stem keeps growing' },
  determinate: { label: 'stops in flowers', symbol: '✿', long: 'determinate: the stem ends in a flower cluster' },
  dark: { label: 'dark fruit', symbol: '■', long: 'dark young fruit' },
  light: { label: 'light fruit', symbol: '□', long: 'light young fruit' },
  unobserved: { label: 'not seen yet', symbol: '?', long: 'trait not seen yet' },
  uninformative: { label: 'seeds look alike', symbol: '·', long: 'seed coats look alike and do not show the trait' },
};

export const OBSERVE_WHEN = {
  1: 'Corn shows its kernel type when the dry ear is harvested.',
  2: 'Beans show their growth habit at the bud stage.',
  3: 'Squash show their shade on their own young fruit, which forms after a female flower is pollinated.',
};

// One short explanation per crop for the Seeds page: the trait, which copy is dominant, and when it shows.
export const CROP_INTRO = {
  1: 'Kernel type. Su1 is dominant: one copy gives smooth kernels (Field). Two su1 copies give wrinkled, sugary kernels (Sweet). Each kernel shows its own type, so you can see it before planting. Bag an ear before it flowers to choose its father.',
  2: 'Growth habit. Fin is dominant: one copy and the stem keeps growing (Indeterminate). Two fin copies and the stem stops in a flower cluster (Determinate). Bean seeds all look alike; a plant shows its habit at the bud stage. Beans pollinate themselves when they flower unless you cross them at the bud stage.',
  3: 'Young fruit shade. L-2 is dominant: one copy gives dark young fruit (Dark). Two l-2 copies give light young fruit (Light). Squash seeds all look alike; a plant shows its shade on its own young fruit. Tape a female bud before it opens to choose its father.',
};

export function plantName(p) { return `${CROP_NAME[p.crop]} ${p.id}`; }

export function genotypeText(crop, bit) { return genotypeLabel(crop, bitPair(bit), true); }

export function knowledgeText(crop, k) {
  const bits = bitsOf(k.possibilities);
  if (isSingle(k.possibilities)) {
    return `Known: ${genotypeText(crop, k.possibilities)}${k.possibilities === Aa ? ' (carrier)' : ''}`;
  }
  if (k.odds) {
    const parts = [];
    k.odds.slice(0, 3).forEach((n, i) => { if (n) parts.push(`${n} in ${k.odds[3]} ${genotypeText(crop, [1, 2, 4][i])}`); });
    return `Odds: ${parts.join(' · ')}`;
  }
  return `Could be ${bits.map(b => genotypeText(crop, b)).join(' or ')}`;
}

function originText(s, x) {
  const crop = x.crop;
  if (x.origin === 'starter') {
    // starter labels are public knowledge; never read the hidden genotype
    const poss = x.knowledge ? x.knowledge.possibilities : x.possibilities;
    return `${STARTER_LINES[crop][poss === 4 ? 'recessive' : 'dominant']} starter`;
  }
  if (x.origin === 'jar') return 'Mystery jar';
  if (x.origin === 'gift') return 'Gift seed';
  const m = getPlant(s, x.motherId);
  const mName = m ? plantName(m) : `${CROP_NAME[crop]} ${x.motherId}`;
  const donors = x.possibleFathers || x.donors || [];
  if (x.mode === 'self') return `Self-pollinated ${mName}`;
  if (x.mode === 'controlled') return `${mName} × ${CROP_NAME[crop]} ${donors[0]}`;
  return donors.length === 1 ? `${mName}, open-pollinated by ${CROP_NAME[crop]} ${donors[0]}` : `${mName}, open-pollinated (${donors.length} possible fathers)`;
}

export function plantOrigin(s, p) {
  if (p.origin === 'starter') return `${STARTER_LINES[p.crop][p.possibilities === 4 ? 'recessive' : 'dominant']} starter`;
  return originText(s, p);
}

export function lotTitle(s, lot) {
  const look = lot.look === 'uninformative' ? `${CROP_NAME[lot.crop]} seeds` : `${LOOK_TEXT[lot.look].label[0].toUpperCase()}${LOOK_TEXT[lot.look].label.slice(1)} kernels`;
  if (lot.origin === 'starter') return `${STARTER_LINES[lot.crop][lot.knowledge.possibilities === 4 ? 'recessive' : 'dominant']} ${CROP_NAME[lot.crop].toLowerCase()} starter packet`;
  if (lot.origin === 'jar') return `Mystery jar of ${CROP_NAME[lot.crop].toLowerCase()}`;
  if (lot.origin === 'gift') return `Gift ${CROP_NAME[lot.crop].toLowerCase()} seed`;
  return `${look} · batch ${lot.batchId}`;
}

export function lotOrigin(s, lot) { return originText(s, lot); }

export const STAGE_TEXT = {
  seedling: 'Seedling', growing: 'Growing', 'bag-stage': 'Ear and tassel forming', flowering: 'Flowering',
  pollinated: 'Pollinated', 'fresh-ear': 'Fresh ear', 'dry-ear': 'Dry ear, ready to harvest',
  buds: 'Buds', 'green-pods': 'Green pods', 'dry-pods': 'Dry pods, ready to harvest',
  bud: 'Female bud', open: 'Female flower open', withered: 'Flower withered', 'young-fruit': 'Young fruit', 'mature-fruit': 'Mature fruit, ready to harvest',
};

// Short status line plus hints for one planted plot.
export function plotStatus(s, i) {
  const plot = s.plots[i];
  if (!plot) return { title: `Plot ${i + 1}: empty`, lines: ['Empty plot. Plant a seed here.'], short: 'Empty' };
  const p = getPlant(s, plot.plantId);
  const stage = stageOf(plot, p);
  const lines = [];
  const name = plantName(p);
  lines.push(`${STAGE_TEXT[stage]}.`);
  if (p.observed) lines.push(`Trait: ${LOOK_TEXT[p.look].long}.`);
  else lines.push(`Trait: not seen yet. ${OBSERVE_WHEN[p.crop]}`);
  const flags = [];
  if (plot.earBagged) flags.push('ear bagged');
  if (plot.tasselBagged) flags.push('tassel bagged');
  if (plot.budTaped && plot.femalePhase !== 'fruit') flags.push('bud taped');
  if (plot.mulched) flags.push('mulched');
  if (flags.length) lines.push(`Protection: ${flags.join(', ')}.`);
  const ripe = isRipe(plot, p);
  const guided = tutorialActive(s);
  if (!ripe) {
    const watered = plot.wateredAt === s.morning;
    const covered = plot.mulched && plot.wateredAt === s.morning - 1;
    lines.push(guided ? 'The guide waters it for you.' : watered ? 'Watered this morning.' : covered ? 'Mulch keeps it growing today even without water.' : 'Needs water to grow tonight.');
  } else lines.push('Ripe. It will wait without water.');
  if (p.crop === 1 && plot.age === 2 && !plot.earBagged && !plot.pollination && !guided) lines.push("To choose this ear's father, bag the ear now, before it flowers. An unbagged ear takes wind pollen from any flowering tassel, its own included.");
  if (p.crop === 1 && plot.age === 3 && !plot.pollination) lines.push(plot.earBagged ? 'The bagged ear is waiting for hand pollination.' : 'Waiting for pollen from a flowering tassel.');
  if (p.crop === 3 && plot.femalePhase === 'open' && plot.budTaped && !plot.pollination) lines.push('The taped flower is waiting for hand pollination. If it is not pollinated it will wither.');
  if (p.crop === 3 && plot.femalePhase === 'bud' && plot.budSerial > 1 && !plot.budTaped) lines.push(LINES.newBud);
  if (plot.pollination) {
    const pol = plot.pollination;
    const how = pol.mode === 'self' ? 'self-pollinated' : pol.mode === 'controlled' ? `hand-crossed with ${CROP_NAME[p.crop]} ${pol.donors[0]}` : `open-pollinated (${pol.donors.length} possible ${pol.donors.length === 1 ? 'father' : 'fathers'})`;
    lines.push(`Seeds set: ${how}.`);
  }
  if (plot.prediction) lines.push(`Your prediction: ${predictionWords(p.crop, plot.prediction)}.`);
  lines.push(knowledgeText(p.crop, p) + '.');
  const short = `${name} · ${STAGE_TEXT[stage]}${ripe ? ' · ready' : ''}`;
  return { title: `Plot ${i + 1}: ${name}`, lines, short, stage, plant: p, ripe };
}

export function predictionChoices(crop) {
  const [d, r] = { 1: ['smooth', 'wrinkled'], 2: ['keep growing', 'stop in flowers'], 3: ['dark', 'light'] }[crop];
  return [
    ['allDominant', `All ${d}`], ['allRecessive', `All ${r}`], ['mixed', 'Some of each'], ['unsure', 'Not sure'],
  ];
}

// "all smooth", "some of each", "not sure"...: a prediction or an outcome in the crop's own words.
export function predictionWords(crop, value) {
  const hit = predictionChoices(crop).find(([v]) => v === value);
  return hit ? hit[1].toLowerCase() : '';
}

export const PREDICTION_HELP = 'Each offspring gets one copy from each parent. What do you expect? "Not sure" is a fine answer, and you can change it until harvest.';

// Corn harvest: compares the prediction with the outcome and says why, using only what the player
// can see (the outcome and the mother's kernel look).
export function predictionFeedback(r, motherLook = null, shows = 'the ear shows') {
  if (r.crop !== 1 || !r.prediction) return null;
  const got = predictionWords(1, r.outcome);
  if (r.prediction === 'unsure') return `You weren't sure, which is an honest answer. ${shows.charAt(0).toUpperCase()}${shows.slice(1)} ${got}.`;
  const said = `You predicted ${predictionWords(1, r.prediction)}; ${shows} ${got}.`;
  if (r.prediction === r.outcome) return `${said} Your prediction matched.`;
  let why;
  if (r.outcome === 'allDominant') {
    why = motherLook !== 'wrinkled' ? 'No kernel got su1 from both of its parents this time, so none is wrinkled.'
      : r.prediction === 'allRecessive' ? "Kernels don't simply copy their mother: each one also gets a copy from the pollen, and one Su1 copy is enough to make a kernel smooth."
        : 'Every kernel got Su1 from the pollen, so no kernel got two su1 copies.';
  } else if (r.outcome === 'allRecessive') {
    why = 'Every kernel got su1 from both of its parents, so none could be smooth.';
  } else if (r.prediction === 'allRecessive') {
    why = 'Some kernels got a Su1 copy from a parent, and one Su1 copy is enough to make a kernel smooth.';
  } else if (motherLook === 'wrinkled') {
    why = 'Some of the pollen carried su1. Those kernels got su1 from both parents, so they are wrinkled.';
  } else {
    why = 'A smooth plant can carry a hidden su1. A kernel that gets su1 from both its mother and its father is wrinkled, so the hidden trait comes back.';
  }
  return `${said} ${why} A surprise like this is useful: it tells you something about the parents.`;
}

function chance(l) {
  const n = 1 / l;
  return n > 1e6 ? 'less than 1 time in a million' : `about 1 time in ${Math.round(n).toLocaleString('en-US')}`;
}

// What a corn harvest shows about inheritance and about its parents. Reads only player knowledge:
// the harvested lot's recorded parentage, plant looks and knowledge, and the harvest's own events.
export function harvestLesson(s, r, events = []) {
  if (r.crop !== 1) return [];
  const lot = s.lots.find(l => l.batchId === r.batchId);
  if (!lot) return [];
  const mother = getPlant(s, lot.motherId);
  const mLook = mother && mother.observed ? mother.look : null;
  const out = [];
  if (r.wrinkled && r.smooth) out.push('Each wrinkled kernel got one su1 from its mother and one from its father. Each smooth kernel got at least one Su1, which is enough to make it smooth.');
  else if (r.wrinkled) out.push('Every kernel got su1 from both its mother and its father.');
  else if (mLook === 'wrinkled') out.push('Every kernel got su1 from its wrinkled mother and Su1 from the pollen. One Su1 copy is enough to make a kernel smooth, so each of these smooth kernels carries a hidden su1.');
  else out.push('No kernel got su1 from both of its parents, so none is wrinkled.');

  const fathers = lot.mode === 'self' ? [] : lot.donors;
  const learned = events.filter(e => e.type === 'learned' && (e.plantId === lot.motherId || fathers.includes(e.plantId)));
  for (const e of learned) {
    const p = getPlant(s, e.plantId);
    if (!p) continue;
    const known = knowledgeText(p.crop, { possibilities: e.possibilities, odds: null });
    out.push(e.possibilities === Aa && p.look === 'smooth'
      ? `${plantName(p)} looks smooth, yet it passed on su1. ${known}.`
      : `${plantName(p)}: ${known}.`);
  }
  if (r.wrinkled && lot.mode === 'open' && lot.donors.length > 1) out.push(`At least one of the ${lot.donors.length} possible fathers passed on su1 too.`);

  const tp = lot.testKind !== 'none' && !lot.tutorial ? getPlant(s, lot.testParentId) : null;
  if (tp && r.wrinkled && tp.possibilities === Aa) {
    const share = lot.testKind === 'self' ? 'about 1 in 4' : 'about 1 in 2';
    const how = lot.testKind === 'self' ? 'a self-pollinated carrier' : 'a carrier crossed with su/su corn';
    out.push(`For ${how}, ${share} kernels is expected to be wrinkled. This ear had ${r.wrinkled} of ${r.smooth + r.wrinkled}. Single ears vary.`);
  } else if (tp && !r.wrinkled && tp.possibilities === DOM) {
    const l = lot.testKind === 'self' ? likelihood(0, r.smooth) : likelihood(r.smooth, 0);
    const strong = lot.testKind === 'self' ? isStrongEvidence(0, r.smooth) : isStrongEvidence(r.smooth, 0);
    out.push(`If ${plantName(tp)} carried a hidden su1, an ear with no wrinkled kernels among ${r.smooth} would happen ${chance(l)}. ${strong ? LINES.strong : 'More offspring would tell you more.'}`);
  }
  return out;
}

// The guided first cross (Sweet mother x Field father): what was chosen, inherited and learned.
export function firstCrossLesson(r) {
  return [
    ['What you did', 'You crossed two different plants. The Sweet corn (wrinkled, su/su) was the mother: its bagged ear grew these kernels. The Field corn (smooth, Su/Su) was the father: it gave the pollen.'],
    ['What each kernel inherited', 'One copy from each parent: su1 from the Sweet mother and Su1 from the Field father. So every kernel is Su/su.'],
    ['Why they all look smooth', 'One Su1 copy is enough to make a kernel smooth: smooth is dominant and wrinkled is recessive. The su1 copy is still there, hidden. Every one of these kernels carries it.'],
    ['What it tells you', `If the Field father had carried a hidden su1, you would expect about half of these kernels to be wrinkled. All ${r.smooth} smooth fits its Su/Su label.`],
    ['Next', 'Plant three of these kernels and let them pollinate each other. Will the hidden su1 show up again?'],
  ];
}

// The guided second generation: why the hidden trait came back, and how often to expect it.
export function hiddenTraitText(wrinkled, total) {
  return [
    `Every F1 plant looked smooth, but ${wrinkled} of these ${total} kernels are wrinkled (${(wrinkled / total * 100).toFixed(2)}%). The wrinkled trait was hiding in each F1 plant as one su1 copy.`,
    'A kernel is wrinkled only when both its mother and its father pass on su1. Each F1 plant (Su/su) passes on su1 about half the time, so about 1 in 4 kernels (1/2 × 1/2) is expected to be wrinkled. That is for a combined harvest like this one; each single ear can wander more.',
  ];
}

// The hand-off from the guide to a first experiment of the player's own (Ellie's bet, request 2).
// Derived from state only; shown while that request is open.
export function nextExperiment(s) {
  if (!(s.tutorial === 'complete' || s.tutorial === 'skipped')) return null;
  const req = s.requests[1];
  if (req.status !== 'available') return null;
  const fromGuide = s.lots.some(l => l.tutorial && l.crop === 1 && l.look === 'smooth' && l.knowledge.possibilities === DOM);
  const source = fromGuide
    ? 'a smooth kernel from the guide\'s second harvest (each has odds of 1 in 3 Su/Su, 2 in 3 Su/su)'
    : 'a smooth kernel from a corn mystery jar on the Seeds page';
  const a = req.attempt;
  return {
    title: 'Next experiment: does a smooth plant hide su1?',
    lines: [
      'A smooth kernel can be Su/Su or Su/su. Looking can\'t tell them apart, but its offspring can.',
      `Plant ${source}. Water it each morning. While its ear and tassel are forming, bag the ear. When it flowers, collect its own pollen and put it on that ear (a self-pollination), or cross it with a Sweet plant (su/su) that flowers on the same morning (a test cross).`,
      `Harvest the pollinated ear. Any wrinkled kernels mean the plant carries su1. No wrinkled kernels among many is strong evidence, not proof, that it is Su/Su. ${GARDEN ? 'This is request 2.' : 'This is Ellie\'s bet, request 2.'}`,
    ],
    status: a ? attemptText(s, 1) : null,
    ready: !!(a && a.eligible && a.answer === null && a.observed > 0),
  };
}

// Seeds from this batch whose look hasn't been seen yet: still on the shelf, or growing unobserved.
function batchSeedsLeft(s, batchId) {
  const shelf = s.lots.filter(l => l.batchId === batchId).reduce((n, l) => n + lotSize(l), 0);
  return shelf + s.plants.filter(p => p.batchId === batchId && !p.retired && !p.observed).length;
}

// Help for interpreting a tracked request experiment (requests 2 and 4).
export function answerHelp(a, s) {
  if (!a || !a.eligible || !a.observed) return null;
  if (a.recessives > 0) return `${a.recessives} of ${a.observed} showed the recessive trait. A recessive offspring needs a recessive copy from both of its parents, so the tested plant must carry one.`;
  const self = a.kind === 'self';
  const n = self ? 0 : a.observed, m = self ? a.observed : 0;
  const base = `None of these ${a.observed} showed the recessive trait. If the tested plant were a carrier, that would happen ${chance(likelihood(n, m))}. This game calls that strong evidence only when it would happen less than 1 time in 2,000; otherwise the honest answer is that we can't tell yet.`;
  if (isStrongEvidence(n, m)) return base;
  let more = 1;
  while (!isStrongEvidence(n + (self ? 0 : more), m + (self ? more : 0))) more++;
  const what = self ? 'selfed' : 'test-cross';
  let next = ` ${more} more ${what} offspring with no recessive trait would make it strong evidence.`;
  const left = s ? batchSeedsLeft(s, a.batchId) : null;
  if (left !== null && left < more) {
    next = ` That needs ${more} more ${what} offspring with no recessive trait, and only ${left} seed${left === 1 ? '' : 's'} from this batch ${left === 1 ? 'is' : 'are'} left to grow, so this experiment can't get there.${self ? ' Next time, a test cross gets there sooner: from a fresh start it needs 11 clean offspring, against 27 for a self-cross.' : ''}`;
  }
  return base + next;
}

// ------------------------------------------------------------ Try another question (after all five requests)
// The same single-gene question for each crop, in the game's existing words. The player's choice of
// question lives only in the interface; everything shown is rebuilt from saved, player-known state.
export const QUESTIONS = {
  1: { ask: 'Does a smooth corn plant hide a wrinkled (su1) copy?', dom: 'smooth', rec: 'wrinkled' },
  2: { ask: 'Does a bean that keeps growing hide a stops-in-flowers (fin) copy?', dom: 'keeps growing', rec: 'stops in flowers' },
  3: { ask: 'Does a squash with dark fruit hide a light (l-2) copy?', dom: 'dark fruit', rec: 'light fruit' },
};
const ROUTE = {
  1: 'Bag its ear before it flowers, then cross it with a Sweet starter plant (a test cross) or self-pollinate it. Harvest the ear to see the kernels.',
  2: 'At the bud stage, cross it with a Determinate starter bean (a test cross). Plant the seeds and grow them to buds.',
  3: 'Tape a female bud, then hand-pollinate it with pollen from a Light starter squash (a test cross). Plant the seeds and grow them to young fruit.',
};

// Smallest number of further clean test-cross offspring that would make this evidence strong.
function moreForStrong(n, m) {
  let k = 1;
  while (!isStrongEvidence(n + k, m)) k++;
  return k;
}

// What a tested plant's offspring have shown so far, judged only by its saved knowledge and evidence.
export function testOutcome(p) {
  const Q = QUESTIONS[p.crop];
  const { n, m, recessiveSeen } = p.evidence;
  if (recessiveSeen) return { kind: 'carrier', answer: 'Yes', text: `A ${Q.rec} offspring appeared. A recessive offspring needs a copy from both parents, so ${plantName(p)} carries one. Known: ${genotypeText(p.crop, Aa)} (carrier).` };
  if (isStrongEvidence(n, m)) return { kind: 'strong', answer: 'Strong evidence: no', text: `${n + m} offspring, and not one ${Q.rec}. ${LINES.strong}` };
  if (p.possibilities === Aa) return { kind: 'known', answer: 'Yes', text: `${knowledgeText(p.crop, p)}, from what its family already showed.` };
  if (p.possibilities === AA) return { kind: 'known', answer: 'No', text: `${knowledgeText(p.crop, p)}, from what its family already showed.` };
  if (n || m) {
    const left = moreForStrong(n, m);
    return { kind: 'open', answer: 'Not yet', text: `${n + m} offspring so far, none ${Q.rec}. ${left} more test-cross offspring like that would make it strong evidence.` };
  }
  return { kind: 'waiting', answer: 'Waiting', text: p.crop === 1 ? 'The cross is made. Harvest the ear when it is ripe to see the kernels.' : `No offspring has shown its trait yet. ${OBSERVE_WHEN[p.crop]}` };
}

export function questionBoard(s, crop) {
  const Q = QUESTIONS[crop];
  const tested = new Set();
  for (const pl of s.plots) if (pl && pl.pollination && pl.pollination.testKind !== 'none' && !pl.pollination.tutorial) tested.add(pl.pollination.testParentId);
  for (const x of [...s.lots, ...s.plants]) if (x.testKind !== 'none' && !x.tutorial && x.testParentId != null) tested.add(x.testParentId);
  const tests = [...tested].map(id => getPlant(s, id)).filter(p => p && p.crop === crop)
    .map(p => ({ plantId: p.id, name: plantName(p), ...testOutcome(p) })).sort((a, b) => b.plantId - a.plantId);
  const unknown = k => (k & AA) && (k & Aa);
  const candidates = [];
  s.plots.forEach((pl, i) => {
    if (!pl) return;
    const p = getPlant(s, pl.plantId);
    // Once its flower is pollinated, a plant can no longer be crossed.
    if (p.crop !== crop || pl.pollination || tested.has(p.id) || !unknown(p.possibilities)) return;
    if (p.observed && isDominantLook(p.look) && p.possibilities === DOM) candidates.push({ plot: i, plantId: p.id, text: `Plot ${i + 1}: ${plantName(p)}, ${LOOK_TEXT[p.look].label}. ${knowledgeText(crop, p)}.` });
    else if (!p.observed) candidates.push({ plot: i, plantId: p.id, waiting: true, text: `Plot ${i + 1}: ${plantName(p)}, trait not seen yet. ${OBSERVE_WHEN[crop]}` });
  });
  const lots = s.lots.filter(l => l.crop === crop && unknown(l.knowledge.possibilities))
    .slice(0, 3).map(l => `${lotTitle(s, l)} (${lotSize(l)}): ${knowledgeText(crop, l.knowledge)}.`);
  const ready = candidates.find(c => !c.waiting);
  const open = tests.find(t => t.kind === 'open' || t.kind === 'waiting');
  const others = [1, 2, 3].filter(c => c !== crop && s.unlocked[c - 1]);
  const next = ready ? `Next question: test plot ${ready.plot + 1}'s ${CROP_NAME[crop].toLowerCase()}. ${ROUTE[crop]}`
    : open ? `Next step: keep going with ${open.name}. ${open.text}`
      : lots.length ? `Next question: plant a seed from ${lots[0].split(' (')[0].toLowerCase()} to grow a new plant whose copies are unknown.`
        : `Next question: ${QUESTIONS[others[0] || crop].ask}`;
  return { crop, ask: Q.ask, route: ROUTE[crop], candidates, lots, tests, next };
}

export function evidenceText(p) {
  const { n, m, recessiveSeen } = p.evidence;
  if (recessiveSeen) return 'A recessive offspring from a controlled cross showed this plant carries the recessive allele.';
  if (!n && !m) return null;
  const parts = [];
  if (n) parts.push(`${n} test-cross offspring`);
  if (m) parts.push(`${m} selfed offspring`);
  const l = likelihood(n, m);
  const strong = isStrongEvidence(n, m);
  return `${parts.join(' and ')} showed no recessive trait. If this plant were a carrier, that would happen about 1 time in ${Math.round(1 / l).toLocaleString('en-US')}.${strong ? ` ${LINES.strong}` : ''}`;
}

const REQUESTS_FULL = [
  { title: 'Cornmeal for the food bank', who: 'lupe', ask: 'Donate 12 dry smooth kernels from your own harvests.', reward: 'The food-bank shelf fills.', target: 12, look: 'smooth' },
  { title: "Ellie's new bet", who: 'ellie', ask: 'Find out whether a smooth corn plant whose genotype is still unknown hides a su1 copy. Bag its ear before it flowers, then self-pollinate it, or test-cross it (cross it with wrinkled su/su corn). Harvest that ear and tell Ellie what the kernels show.', reward: 'Ellie responds to what you actually found.' },
  { title: 'Harvest festival', who: 'lupe', ask: 'Donate 10 dry wrinkled kernels from your own harvests.', reward: 'A festival banner goes up.', target: 10, look: 'wrinkled' },
  { title: "Lupe's lost label", who: 'lupe', ask: 'Grow a bean from the mystery jar. When it shows it keeps growing, cross it at the bud stage with a Determinate (stops-in-flowers) starter, or let it self-pollinate. Plant the seeds, grow them to buds, and say what they show.', reward: 'The jar label records your finding.' },
  { title: 'Squash surprise', who: 'ellie', ask: "Grow a squash whose young fruit is a different shade from its mother's. One sure route: tape a female bud on a Light starter, hand-pollinate it with pollen from a Dark starter, then grow those seeds until they make young fruit.", reward: 'A notebook page, and squash for the food bank.' },
];

// Garden edition: the same five requests and rules, with no character voices or names.
const GARDEN_REQUEST = {
  1: { title: 'A hidden copy?', ask: 'Find out whether a smooth corn plant whose genotype is still unknown hides a su1 copy. Bag its ear before it flowers, then self-pollinate it, or test-cross it (cross it with wrinkled su/su corn). Harvest that ear and record what the kernels show.', reward: 'Your notebook records what you actually found.' },
  3: { title: 'The lost label' },
};
export const REQUESTS = GARDEN ? REQUESTS_FULL.map((r, i) => ({ ...r, ...GARDEN_REQUEST[i], who: 'guide' })) : REQUESTS_FULL;

export const ANSWERS = [
  ['carrier', 'It carries the recessive allele'],
  ['strong', 'Strong evidence for two dominant copies'],
  ['inconclusive', "We can't tell yet"],
];

export function attemptText(s, ri) {
  const a = s.requests[ri].attempt;
  if (!a) return 'No experiment tracked yet. Start one and it will be tracked here.';
  const p = getPlant(s, a.parentId);
  const name = p ? plantName(p) : `plant ${a.parentId}`;
  if (!a.eligible) return `Tracking ${a.kind === 'self' ? 'a self-cross' : 'a test cross'} of ${name}, but its genotype was already known when you started. Try one whose genotype is still unknown.`;
  const what = s.requests[ri] && ri === 1 ? 'kernels' : 'offspring';
  return `Tracking ${a.kind === 'self' ? 'a self-cross' : 'a test cross'} of ${name}: ${a.observed} ${what} observed, ${a.recessives} recessive.`;
}

export function ellieResponse(answer) {
  if (GARDEN) {
    return {
      carrier: 'Recessive kernels mean that plant was hiding a copy all along.',
      strong: 'No recessive kernels in all of those: strong evidence, not proof.',
      inconclusive: "Not enough yet. That's an honest result, and your experiment counts.",
    }[answer];
  }
  return {
    carrier: "Called it — well, you called it. Recessive kernels mean that plant was hiding a copy all along.",
    strong: "No recessive kernels in all of those. That's strong evidence, not proof. I'm writing it down anyway.",
    inconclusive: "Not enough yet. That's an honest result. Your experiment counts.",
  }[answer];
}

export function lupeLabelText(answer) {
  return {
    carrier: 'Label: Bean, keeps growing. Carries the stops-in-flowers allele.',
    strong: 'Label: Bean, keeps growing. Strong evidence for two dominant copies (not proof).',
    inconclusive: "Label: Bean, keeps growing. We don't know yet. Another cross can tell us more.",
  }[answer];
}

export const LIBRARY = [
  { crop: 1, kind: 'recessive', title: 'Wrinkled kernels', body: 'A wrinkled kernel carries two su1 copies, one from each parent. Its sugary endosperm dries down wrinkled. Smooth kernels might have one Su1 copy or two, so a smooth kernel alone does not tell you which.' },
  { crop: 1, kind: 'carrier', title: 'A hidden copy', body: 'A smooth plant whose ear showed wrinkled kernels must carry one su1 copy: it looks dominant, but it passed on a recessive allele. You found this with your own cross.' },
  { crop: 1, kind: 'strong', title: 'Two dominant copies?', body: "Many offspring from a controlled cross and not one wrinkled kernel. If the parent were a carrier, that would be very unlikely, but not impossible. Strong evidence, not proof." },
  { crop: 2, kind: 'recessive', title: 'Stems that stop', body: 'A bean whose stem ends in a flower cluster has two fin copies. Its seed coat looked like any other; only the growing plant showed the trait.' },
  { crop: 2, kind: 'carrier', title: 'A bean with a secret', body: 'A bean that kept growing had offspring that stopped in flowers. So it carries one hidden fin copy alongside its Fin copy.' },
  { crop: 2, kind: 'strong', title: 'Keeps growing, keeps checking', body: 'Enough test-cross or selfed offspring kept growing, with no stops-in-flowers plants. Strong evidence for two Fin copies, not proof.' },
  { crop: 3, kind: 'recessive', title: 'Light fruit', body: 'A squash with light young fruit has two l-2 copies. The fruit is part of the plant that grows it, so its shade shows that plant\'s own copies. The seeds inside show their own shade only when they grow and make young fruit themselves.' },
  { crop: 3, kind: 'carrier', title: 'Dark, but carrying light', body: "A dark-fruited squash had offspring with light young fruit. So it carries one hidden l-2 copy alongside its L-2 copy." },
  { crop: 3, kind: 'strong', title: 'Dark through and through?', body: 'Enough offspring from a controlled cross grew dark young fruit and none grew light. Strong evidence for two L-2 copies, not proof.' },
];

export const LIBRARY_HINTS = {
  recessive: 'Find this by seeing the recessive trait in seeds or plants you bred.',
  carrier: 'Find this by showing, with your own crosses, that a dominant-looking plant carries a recessive copy.',
  strong: 'Find this with many offspring from a test cross or self-pollination of one dominant-looking parent whose genotype is still unknown, and no recessive trait among them. A test cross needs at least 11. A self-pollination needs 27, more seeds than one bean pod or squash holds, so for those use a test cross.',
};

export const STORIES = [
  {
    title: 'Teosinte', unlock: 'Opens when the guide ends (or is skipped).',
    body: 'About 9,000 years ago, Indigenous farmers in what is now southern Mexico began growing and selecting a wild grass called teosinte, gradually developing corn. Each tiny teosinte ear has only a few kernels, each protected by a hard case. Over many generations, farmers chose plants with larger ears and more kernels, without those hard cases. Scientists have found tiny traces of corn about 8,700 years old in Mexico\'s Central Balsas valley.',
    sources: ['Matsuoka et al., PNAS 2002 (pubmed.ncbi.nlm.nih.gov/11983901)', 'Piperno et al., PNAS 2009 (Smithsonian repository)', 'Annals of Botany 100(5):967 (teosinte ear structure)'],
  },
  {
    title: 'Barbara McClintock', unlock: 'Opens after your first controlled experiment with an accurate interpretation.',
    body: 'Barbara McClintock studied colorful patches and streaks on corn kernels. She discovered that some pieces of genetic material can move to new places and affect whether nearby genes are active. In 1983 she was the sole recipient of the Nobel Prize in Physiology or Medicine, for her discovery of mobile genetic elements.',
    sources: ['NobelPrize.org, 1983 Physiology or Medicine, Barbara McClintock facts', 'National Academy of Sciences biographical memoir'],
  },
  {
    title: 'George Washington Carver',
    unlock: 'Opens after your first bean seed harvest.',
    body: "At Tuskegee Institute in Alabama, George Washington Carver encouraged farmers to alternate cotton with crops such as peanuts and cowpeas, to help restore soil worn out by growing cotton year after year. Helpful bacteria around the roots of those plants make nitrogen available. He helped create a traveling classroom called the Jesup wagon, which brought practical farming lessons to rural communities. He didn't invent peanut butter, but he shared many ways to grow, cook, and use peanuts, helping farm families feed themselves and find new ways to earn money.",
    sources: ['Tuskegee University, George Washington Carver legacy page', 'National Park Service, Tuskegee museum exhibit: the Jesup wagon', 'Carver, How to Grow the Peanut, and 105 Ways of Preparing It for Human Consumption (1916)'],
  },
];
export const STORY_STATUS = 'Draft story card: review required. Not verified release text.';

export function goalText(s) {
  const g = s.goal;
  if (g === 'tutorial') return tutorialStep(s).text;
  if (g.startsWith('request')) {
    const i = Number(g.slice(7)) - 1;
    const r = REQUESTS[i];
    let progress = '';
    if (r.target) progress = ` So far: ${s.requests[i].donated} of ${r.target}.`;
    if (i === 1 || i === 3) progress = ` ${attemptText(s, i)}`;
    return `You're working on request ${i + 1}, "${r.title}". ${r.ask}${progress}`;
  }
  if (g.startsWith('library')) return `All five requests are finished. Optional: discover the remaining ${CROP_NAME[{ libraryCorn: 1, libraryBeans: 2, librarySquash: 3 }[g]].toLowerCase()} Library pages.`;
  return LINES.allDone;
}

// Garden edition: the same steps in a neutral voice, with no character introductions.
export function tutorialStep(s) {
  const step = tutorialStepVoiced(s);
  if (!GARDEN) return step;
  const text = s.tutorial === 'not-started' ? 'Welcome to the seed library garden. Want a quick guided cross? It takes seven mornings. You can skip it any time.' : step.text;
  return { ...step, who: 'guide', text };
}

function tutorialStepVoiced(s) {
  const t = s.tutorial;
  if (t === 'not-started') return { who: 'lupe', text: "Welcome to the seed library garden. I'm Doña Lupe. Want a quick guided cross? It takes seven mornings. You can skip it any time." };
  if (t === 'first-cross') {
    if (!s.pollen.length) return { who: 'lupe', text: "Let's cross two different plants. Plot 1 has Sweet corn with wrinkled kernels (su/su). Its ear is bagged, so only the pollen you choose can reach it: it will be the mother. Plot 2 has Field corn with smooth kernels (Su/Su): it will be the father. First, collect pollen from the Field corn's bagged tassel in plot 2.", target: 1 };
    return { who: 'lupe', text: "Good. Now put that Field pollen on the Sweet corn's bagged ear in plot 1. The ear grows the kernels, so Sweet is the mother; the pollen comes from Field, the father.", target: 0 };
  }
  if (t === 'f1') {
    const plot = s.plots[0];
    const pred = plot ? plot.prediction : null;
    if (plot && plot.pollination && plot.pollination.ticks === 2) {
      return { who: 'ellie', text: pred ? 'The ear is dry. Harvest it and compare the kernels with your prediction.' : 'The ear is dry. Harvest it and look at the kernels.', target: 0 };
    }
    const left = plot ? 2 - plot.pollination.ticks : 0;
    const text = pred
      ? `Your prediction: ${predictionWords(1, pred)}. You can change it until harvest. Press Next morning to let the ear ripen (${left} more).`
      : `Cross made: Sweet mother (su/su) × Field father (Su/Su). Its job done, the Field plant was cleared away. Each kernel on this ear gets one copy from each parent. Before the ear ripens, predict what its kernels will look like ("Not sure" is fine), then press Next morning (${left} more).`;
    return { who: 'ellie', text, target: 'next', predict: plot ? { plots: [0], value: pred, label: 'Predict the kernels on the Sweet ear' } : null };
  }
  if (t === 'plant-f1') return { who: 'lupe', text: `Every kernel looks smooth, yet each one carries a su1 from its Sweet mother: they are Su/su. These kernels are the F1, the first generation of your cross. Plant three of them and see what their own ears make. ${LINES.guided}`, target: 'plantF1' };
  if (t === 'f2') {
    const ripe = s.plots.filter(p => p && p.pollination && p.pollination.ticks === 2).length;
    if (ripe === 3) return { who: 'ellie', text: `All three ears are dry. Harvest all ready and look closely. ${LINES.guided}`, target: 'harvestAll' };
    const plots = [0, 1, 2].filter(i => s.plots[i] && !(s.plots[i].pollination && s.plots[i].pollination.ticks === 2));
    const first = s.plots[plots[0]];
    const pred = first ? first.prediction : null;
    const left = !first ? 0 : first.pollination ? 2 - first.pollination.ticks : 5 - first.age;
    const text = pred
      ? `Your prediction for these ears: ${predictionWords(1, pred)}. Keep pressing Next morning (${left} more). The three plants will pollinate each other in the wind when they flower.`
      : `These three F1 plants are each Su/su. When they flower, they will pollinate each other in the wind. What will their ears show? Make a prediction, then keep pressing Next morning (${left} more).`;
    return { who: 'ellie', text, target: 'next', predict: plots.length ? { plots, value: pred, label: 'Predict the kernels on the F1 ears' } : null };
  }
  return { who: 'lupe', text: '' };
}

export function harvestSummary(r) {
  if (r.crop === 1) {
    const total = r.smooth + r.wrinkled;
    return `${total} kernels: ${r.smooth} smooth ●, ${r.wrinkled} wrinkled ✱.`;
  }
  return `${OFFSPRING[r.crop]} seeds. Their seed coats all look alike. Grow them to see their trait.`;
}

// After a corn harvest (not the guided one): one next experiment, from what the new lots look like and their own
// knowledge only (never hidden genotypes or actual fathers).
export function cornNextStep(lots) {
  const unsure = lots.some(l => l.crop === 1 && l.look === 'smooth' && !isSingle(l.knowledge.possibilities));
  return unsure
    ? 'Next idea: some of these smooth kernels might be Su/su, hiding a wrinkled copy. To find out, grow one and self-pollinate it: bag its ear, collect its own pollen, then choose the same plant as the father.'
    : 'Next idea: plant some of these kernels to grow the next generation, or cross one with another plant and predict what its ear will show.';
}

export function shelfText(s) {
  const n = s.lots.length;
  return `Seed shelf: ${n} of 120 lots${n >= 110 ? ' (nearly full)' : ''}`;
}

export function lotSummary(s, lot) {
  return {
    title: lotTitle(s, lot),
    origin: lotOrigin(s, lot),
    count: lotSize(lot),
    look: LOOK_TEXT[lot.look],
    knowledge: knowledgeText(lot.crop, lot.knowledge),
  };
}

export function eventText(e) {
  switch (e.type) {
    case 'discovery': { const t = LIBRARY.find(l => l.crop === e.crop && l.kind === e.kind).title; return `New Library page: ${t}${/[.?!]$/.test(t) ? '' : '.'}`; }
    case 'unlock': return `${CROP_NAME[e.crop]} unlocked! The Seeds page has ${{ 1: 'corn', 2: 'bean', 3: 'squash' }[e.crop]} starter packets and explains what ${CROP_NAME[e.crop].toLowerCase()} show.`;
    case 'story': return GARDEN ? null : `Story card opened: ${STORIES[e.story].title}.`;
    case 'request-complete': return `Request ${e.request} finished: ${REQUESTS[e.request - 1].title}.`;
    case 'all-requests-complete': return LINES.allDone;
    case 'strong': return LINES.strong;
    case 'new-bud': return LINES.newBud;
    default: return null;
  }
}

export { DOM };

/** Corn is pollinated by the wind, squash by bees. */
export function openPollinationLine(plot, crop) {
  return `Plot ${plot + 1} was pollinated by ${crop === 1 ? 'the wind' : 'bees'}.`;
}
