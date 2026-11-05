// Player-facing text. Everything here uses only observable knowledge, never hidden genotypes
// or actual fathers.
import {
  CROP_NAME, STARTER_LINES, bitsOf, bitPair, isSingle, genotypeLabel, Aa, DOM, likelihood, isStrongEvidence, OFFSPRING,
} from '../core/model.js';
import { getPlant, stageOf, isRipe, lotSize, LINES } from '../core/engine.js';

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
  3: "Squash show their trait on their own young fruit.",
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
  if (!ripe) {
    const watered = plot.wateredAt === s.morning;
    const covered = plot.mulched && plot.wateredAt === s.morning - 1;
    lines.push(watered ? 'Watered this morning.' : covered ? 'Mulch keeps it growing today even without water.' : 'Needs water to grow tonight.');
  } else lines.push('Ripe. It will wait without water.');
  if (p.crop === 1 && plot.age === 3 && !plot.pollination) lines.push(plot.earBagged ? 'The bagged ear is waiting for hand pollination.' : 'Waiting for pollen from a flowering tassel.');
  if (p.crop === 3 && plot.femalePhase === 'open' && plot.budTaped && !plot.pollination) lines.push('The taped flower is waiting for hand pollination. If it is not pollinated it will wither.');
  if (p.crop === 3 && plot.femalePhase === 'bud' && plot.budSerial > 1 && !plot.budTaped) lines.push(LINES.newBud);
  if (plot.pollination) {
    const pol = plot.pollination;
    const how = pol.mode === 'self' ? 'self-pollinated' : pol.mode === 'controlled' ? `hand-crossed with ${CROP_NAME[p.crop]} ${pol.donors[0]}` : `open-pollinated (${pol.donors.length} possible ${pol.donors.length === 1 ? 'father' : 'fathers'})`;
    lines.push(`Seeds set: ${how}.`);
    if (plot.prediction) lines.push(`Your prediction: ${predictionLabel(p.crop, plot.prediction)}.`);
  }
  lines.push(knowledgeText(p.crop, p) + '.');
  const short = `${name} · ${STAGE_TEXT[stage]}${ripe ? ' · ready' : ''}`;
  return { title: `Plot ${i + 1}: ${name}`, lines, short, stage, plant: p, ripe };
}

export const PREDICTION_TEXT = {
  allDominant: 'all show the dominant trait', allRecessive: 'all show the recessive trait', mixed: 'a mix of both', unsure: 'not sure',
};

// The prediction in the crop's own words ("all smooth"), for results and plot details.
export function predictionLabel(crop, value) {
  const found = predictionChoices(crop).find(([v]) => v === value);
  return found ? found[1].toLowerCase() : PREDICTION_TEXT[value];
}

export function predictionChoices(crop) {
  const [d, r] = { 1: ['smooth', 'wrinkled'], 2: ['keep growing', 'stop in flowers'], 3: ['dark', 'light'] }[crop];
  return [
    ['allDominant', `All ${d}`], ['allRecessive', `All ${r}`], ['mixed', 'Some of each'], ['unsure', 'Not sure'],
  ];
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

export const REQUESTS = [
  { title: 'Cornmeal for the food bank', who: 'lupe', ask: 'Donate 12 dry smooth kernels from your own harvests.', reward: 'The food-bank shelf fills.', target: 12, look: 'smooth' },
  { title: "Ellie's new bet", who: 'ellie', ask: 'Self-pollinate or test-cross a corn plant whose genotype is still unknown, harvest it, and tell Ellie what the kernels show.', reward: 'Ellie responds to what you actually found.' },
  { title: 'Harvest festival', who: 'lupe', ask: 'Donate 10 dry wrinkled kernels from your own harvests.', reward: 'A festival banner goes up.', target: 10, look: 'wrinkled' },
  { title: "Lupe's lost label", who: 'lupe', ask: 'Grow a bean from the mystery jar. When it shows it keeps growing, cross it with a stops-in-flowers starter (or let it self), grow the offspring to buds, and say what they show.', reward: 'The jar label records your finding.' },
  { title: 'Squash surprise', who: 'ellie', ask: "Grow a squash whose young fruit is a different shade from its mother's. One sure route: hand-pollinate a light starter with pollen from a dark starter, then grow the seeds.", reward: 'A notebook page, and squash for the food bank.' },
];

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
  { crop: 2, kind: 'carrier', title: 'A bean with a secret', body: 'A bean that kept growing had offspring that stopped in flowers. So it carries one fin copy under its Fin.' },
  { crop: 2, kind: 'strong', title: 'Keeps growing, keeps checking', body: 'Enough test-cross or selfed offspring kept growing, with no stops-in-flowers plants. Strong evidence for two Fin copies, not proof.' },
  { crop: 3, kind: 'recessive', title: 'Light fruit', body: 'A squash with light young fruit has two l-2 copies. The fruit belongs to the mother plant, so the trait shows on the plant\'s own fruit, not its parent\'s.' },
  { crop: 3, kind: 'carrier', title: 'Dark, but carrying light', body: "A dark-fruited squash had offspring with light young fruit. It carries one l-2 copy." },
  { crop: 3, kind: 'strong', title: 'Dark through and through?', body: 'Enough offspring from a controlled cross grew dark young fruit and none grew light. Strong evidence for two L-2 copies, not proof.' },
];

export const LIBRARY_HINTS = {
  recessive: 'Find this by seeing the recessive trait in seeds or plants you bred.',
  carrier: 'Find this by showing, with your own crosses, that a dominant-looking plant carries a recessive copy.',
  strong: 'Find this with enough controlled offspring from one unresolved dominant parent and no recessive trait.',
};

export const STORIES = [
  {
    title: 'Teosinte', unlock: 'Opens when the guide ends (or is skipped).',
    body: 'About 9,000 years ago, farmers in what is now southern Mexico began turning a wild grass called teosinte into corn. Teosinte makes a handful of seeds, each in a hard case. Over many generations of saving seed from the plants they liked best, those farmers grew larger ears with many exposed kernels.',
    sources: ['Matsuoka et al., PNAS 2002', 'Piperno et al., PNAS 2009'],
  },
  {
    title: 'Barbara McClintock', unlock: 'Opens after your first controlled experiment with an accurate interpretation.',
    body: 'Barbara McClintock studied the colored spots and streaks on corn kernels. She found that some pieces of DNA can move to new places and switch other genes on and off. In 1983 she won the Nobel Prize in Physiology or Medicine, alone, for discovering these mobile genetic elements.',
    sources: ['NobelPrize.org, 1983 Physiology or Medicine', 'National Academy of Sciences biographical memoir'],
  },
  {
    title: 'George Washington Carver', unlock: 'Opens after your first bean seed harvest.',
    body: "At Tuskegee Institute in Alabama, George Washington Carver worked with farmers whose soil had been worn out by growing cotton year after year. He urged them to rotate in crops like peanuts and cowpeas, which can help rebuild soil fertility. He also brought his lessons to farms in a wagon classroom. He didn't invent peanut butter, but he published many uses for peanuts so farmers could sell what they grew.",
    sources: ['National Park Service, George Washington Carver National Monument', 'Tuskegee University'],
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

// The guided cross's teaching lines, spoken by Doña Lupe. They use only the public starter labels
// (Sweet is su1/su1, Field is Su1/Su1), never a hidden genotype.
export const GUIDE = {
  predictF1: 'Before the ear ripens, make a guess. Sweet corn has two su1 copies, so every kernel gets su1 from its Sweet mother. Field corn has two Su1 copies, so every kernel gets Su1 from the Field pollen. What will the kernels look like?',
  predictF2: 'Each of these three plants carries one Su1 and one su1. Every new kernel gets one copy from its mother and one from the pollen. Make a guess: what will their ears show?',
  whyF1: {
    title: 'Why are they all smooth?',
    body: 'Each kernel got su1 from the Sweet ear and Su1 from the Field pollen. One Su1 copy is enough to make a kernel smooth, so smooth is the dominant trait and wrinkled is the recessive one. Every one of these smooth kernels carries a hidden su1. Next, see what happens when plants grown from them pollinate each other.',
  },
  next: {
    title: 'Your next experiment',
    donate: 'You can fill request 1 right away with smooth kernels from this harvest. Then try an experiment of your own.',
    body: 'Each smooth kernel from this harvest has a 2 in 3 chance of hiding su1, and looking at it cannot tell you which. Request 2, "Ellie\'s new bet", asks you to find out for one plant. Plant a smooth kernel and bag its ear before it flowers. When it flowers, put its own pollen on that ear, or pollen from a wrinkled plant. Any wrinkled kernels in its harvest mean it was hiding su1.',
  },
};

// The guided plots that still need a prediction (before their ears ripen).
export function guidePredictPlots(s) {
  if (s.tutorial !== 'f1' && s.tutorial !== 'f2') return [];
  const out = [];
  s.plots.forEach((plot, i) => {
    if (plot && plot.pollination && plot.pollination.tutorial && plot.pollination.ticks < 2 && !plot.prediction) out.push(i);
  });
  return out;
}

export function tutorialStep(s) {
  const t = s.tutorial;
  if (t === 'not-started') return { who: 'lupe', text: "Welcome to the seed library garden. I'm Doña Lupe. Want a quick guided cross? It takes seven mornings. You can skip it any time." };
  if (t === 'first-cross') {
    if (!s.pollen.length) return { who: 'lupe', text: 'Plot 1 has Sweet corn with its ear protected in a bag. Plot 2 has Field corn with its tassel bagged. First, collect pollen from the Field corn in plot 2.', target: 1 };
    return { who: 'lupe', text: 'Good. Now put that Field pollen on the Sweet corn\'s bagged ear in plot 1.', target: 0 };
  }
  if (t === 'f1') {
    const plot = s.plots[0];
    if (guidePredictPlots(s).includes(0)) return { who: 'lupe', text: GUIDE.predictF1, target: 'predict' };
    if (plot && plot.pollination && plot.pollination.ticks === 2) return { who: 'ellie', text: 'The ear is dry. Harvest it and look at the kernels.', target: 0 };
    return { who: 'ellie', text: `The Field plant was cleared away, so only this ear matters now. Press Next morning to let the ear ripen (${plot ? 2 - plot.pollination.ticks : 0} more).`, target: 'next' };
  }
  if (t === 'plant-f1') return { who: 'lupe', text: `Every kernel looks smooth, but each one got a su1 from its Sweet mother. Plant three of these F1 kernels. ${LINES.guided}`, target: 'plantF1' };
  if (t === 'f2') {
    const ripe = s.plots.filter(p => p && p.pollination && p.pollination.ticks === 2).length;
    if (ripe === 3) return { who: 'ellie', text: `All three ears are dry. Harvest all ready and look closely. ${LINES.guided}`, target: 'harvestAll' };
    if (guidePredictPlots(s).length && !s.plots.some(pl => pl && pl.prediction)) return { who: 'lupe', text: GUIDE.predictF2, target: 'predict' };
    return { who: 'ellie', text: 'These three plants will pollinate each other in the wind when they flower. Keep pressing Next morning.', target: 'next' };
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

// After a corn harvest (not the guided one): the next experiment, from what the new lots show and their own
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
    case 'discovery': return `New Library page: ${LIBRARY.find(l => l.crop === e.crop && l.kind === e.kind).title}.`;
    case 'unlock': return `${CROP_NAME[e.crop]} unlocked! New starter packets are on the Seeds page.`;
    case 'story': return `Story card opened: ${STORIES[e.story].title}.`;
    case 'request-complete': return `Request ${e.request} finished: ${REQUESTS[e.request - 1].title}.`;
    case 'all-requests-complete': return LINES.allDone;
    case 'strong': return LINES.strong;
    case 'new-bud': return LINES.newBud;
    default: return null;
  }
}

export { DOM };
