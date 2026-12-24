// Story scenes: short conversations between Doña Lupe and Ellie at real moments in play.
// Scenes are chosen only from game events and visible state, so they never change rules or saves.
// Status: test-candidate copy, review required (same as the story cards). Ellie's lines stay on
// seeds, genetics, bets and the garden; no cultural or ceremonial material is used for either character.

import { LOT_CAP } from '../core/model.js';
import { GARDEN } from '../edition.js';

export const NAMES = { lupe: 'Doña Lupe', ellie: 'Ellie', guide: 'Garden notes' };
export const SCENE_STATUS = 'Test-candidate dialogue: review required.';

const L = (mood, text) => ({ who: 'lupe', mood, text });
// SKv40: free mulch becomes available "when taught". Both ways out of the guide teach it here.
export const MULCH_LINE = "One more thing: mulch is free now. On a mulched plot, yesterday's water is enough to keep the plant growing. The mulch stays until the plot is cleared.";
const E = (mood, text) => ({ who: 'ellie', mood, text });
const OPEN_QUESTION = {
  1: ['corn grew from a smooth kernel', 'wrinkled kernels', 'Sweet'],
  2: ['bean has a stem that keeps growing', 'a stem that stops in flowers', 'Determinate'],
  3: ['squash has dark young fruit', 'light young fruit', 'Light'],
};

export const SCENES = {
  intro: {
    title: 'Welcome to the seed library garden',
    lines: [
      L('smile', "Welcome to the seed library garden. People borrow seeds here, grow them out, and bring seeds back to share. I'm Doña Lupe. I keep the labels honest."),
      E('excited', "And I'm Ellie. I keep the bets honest. I'm going to be a plant geneticist, so this garden is basically my lab."),
      L('laugh', 'Her lab has borrowed my good trowel three times.'),
      L('thinking', "Every seed carries a little history you can't see. We find it by growing, crossing, and writing down what happens."),
      E('smile', 'Lupe has a guided cross ready. Seven mornings, and something hides in plain sight. Want to see it?'),
    ],
  },
  guideSkipped: {
    title: 'Off you go',
    lines: [
      L('smile', 'You know your way around a garden. The food bank could use cornmeal, and the festival needs sweet corn.'),
      E('skeptical', "And I have a bet waiting. It's a good bet. Probably."),
      L('thinking', 'Starter packets are on the Seeds page. If a step is unclear, the Help page has it.'),
      L('smile', MULCH_LINE),
    ],
  },
  guideEnd: {
    title: 'What the guide showed',
    lines: [
      E('excited', 'It was hiding! Every F1 kernel looked smooth, and now some of their kernels are wrinkled.'),
      L('smile', 'Each F1 plant got one su1 from its Sweet mother. It stayed quiet until two copies met.'),
      E('thinking', 'About one in four for the whole harvest. A single ear can wander. I wrote both down.'),
      L('smile', 'The garden is yours now. Requests are posted on the board. Bring the food bank some smooth kernels when you can.'),
      L('thinking', MULCH_LINE),
      E('skeptical', 'And then come see me. I have a bet.'),
    ],
  },
  beans: {
    title: 'The bean shelf is open',
    lines: [
      L('smile', "The bean shelf is open. Beans keep their secrets longer. You can't tell a thing from the seed coat."),
      L('thinking', 'Some keep growing all season. Others stop and finish in a cluster of flowers. You see which when the buds come.'),
      L('surprised', 'And I have a jar whose label fell off. If you have a few mornings, I would love to know what is in it.'),
      E('skeptical', 'A mystery jar. My favorite kind of data.'),
    ],
  },
  squash: {
    title: 'Squash at last',
    lines: [
      E('excited', 'Squash! Here is the strange part: the fruit belongs to the mother plant.'),
      E('thinking', "So the seeds inside don't show their own shade. You find out only when they grow young fruit of their own."),
      E('smile', 'New bet. Can you grow a squash whose fruit does not match its mother\'s?'),
      L('laugh', 'She has been waiting all season to say that.'),
    ],
  },
  req1: {
    celebrate: true,
    title: 'Request finished: Cornmeal for the food bank',
    lines: [
      L('smile', 'Twelve smooth kernels for the food-bank shelf. Small, and it adds up. Thank you.'),
      E('smile', 'I counted them twice. For science.'),
    ],
  },
  req3: {
    celebrate: true,
    title: 'Request finished: Harvest festival',
    lines: [
      L('smile', 'Wrinkled kernels are the sweet ones. The festival table will be glad of them.'),
      E('laugh', "I'm hanging the banner. Nobody check if it's straight."),
    ],
  },
  req5: {
    celebrate: true,
    title: 'Request finished: Squash surprise',
    lines: [
      E('excited', 'Different from its mother! That goes in the notebook, with a star.'),
      L('smile', 'And the squash goes to the food bank. Everybody wins the bet this time.'),
    ],
  },
  finale: {
    celebrate: true,
    title: 'All five requests finished',
    lines: [
      L('smile', 'All five requests are finished. The shelf is full, the banner is up, and my jar has a label again.'),
      E('excited', 'And my notebook is full of real data. Yours, mine, the garden\'s.'),
      L('thinking', 'You can keep going. There is always another question in a seed.'),
      E('skeptical', 'I bet you can find all nine Library pages.'),
      L('laugh', 'Of course she does.'),
    ],
  },
};

const BET = {
  carrier: [
    E('excited', 'Wrinkled kernels from a smooth plant. It was carrying a recessive copy the whole time.'),
    L('smile', 'Write that on the label before you forget.'),
  ],
  strong: [
    E('thinking', "That many kernels and not one wrinkled. Strong evidence for two dominant copies. Not proof."),
    L('smile', 'You would be surprised how many people skip that last part.'),
  ],
  inconclusive: [
    E('smile', "Not enough yet. That's an honest result. Your experiment counts."),
    L('smile', "An honest 'not yet' is still a result."),
  ],
};

const LABEL = {
  carrier: [
    L('smile', 'So my keeps-growing beans carry a stops-in-flowers copy. I will write that on the new label.'),
    E('smile', 'The next person who borrows that jar will know what they are planting.'),
  ],
  strong: [
    L('thinking', 'No stops-in-flowers plants among all those offspring. Strong evidence, not proof. That goes on the label too.'),
    E('smile', 'The next person who borrows that jar will know what they are planting.'),
  ],
  inconclusive: [
    L('smile', "We don't know yet. Another cross can tell us more. I will write that on the label, honestly."),
    E('thinking', 'An honest label beats a confident wrong one.'),
  ],
};

const REACTIONS = {
  recessive: E('excited', 'There it is: two recessive copies, right out in the open.'),
  carrier: L('smile', 'So that plant was carrying a quiet copy all along. Good detective work.'),
  strong: E('thinking', 'That many offspring and not one recessive. Strong evidence, not proof. Still: nice.'),
};

export const PREDICTION_LINES = {
  match: [E('smile', 'Called it. Your prediction matched.'), E('excited', 'Right again. I am going to stop betting against you.'), E('smile', 'Prediction matched. Write that down.')],
  miss: [E('thinking', "Not what you predicted. Those are the results that teach the most."), E('surprised', 'Surprise! That is useful too.'), E('thinking', 'Hm. The seeds had other plans. Good to know.')],
  unsure: [E('smile', 'No guess? Fair. Now you have data.')],
};

// Deterministic variety: the same harvest always shows the same line.
export function predictionLine(kind, seed) {
  if (GARDEN) return null; // garden edition: no character reactions
  const list = PREDICTION_LINES[kind];
  return list[Math.abs(seed) % list.length];
}

// Scenes for one batch of engine events, in the order they should play.
export function scenesFor(events, state) {
  if (GARDEN) return []; // garden edition: scenes are held for review
  const out = [];
  const reactions = [];
  const guideBatch = events.some(x => x.type === 'tutorial');
  for (const e of events) {
    if (e.type === 'tutorial' && e.state === 'complete') out.push(SCENES.guideEnd);
    if (e.type === 'tutorial' && e.state === 'skipped') out.push(SCENES.guideSkipped);
    if (e.type === 'unlock' && e.crop === 2) out.push(SCENES.beans);
    if (e.type === 'unlock' && e.crop === 3) out.push(SCENES.squash);
    if (e.type === 'request-complete') {
      const n = e.request;
      if (n === 1) out.push(SCENES.req1);
      if (n === 3) out.push(SCENES.req3);
      if (n === 5) out.push(SCENES.req5);
      if ((n === 2 || n === 4) && state) {
        const a = state.requests[n - 1].attempt;
        if (a && a.answer) out.push({ title: n === 2 ? "Request finished: Ellie's new bet" : "Request finished: Lupe's lost label", lines: (n === 2 ? BET : LABEL)[a.answer], celebrate: true });
      }
    }
    // the guide's own scene already covers its first wrinkled kernels
    if (e.type === 'discovery' && !(guideBatch && e.kind === 'recessive')) reactions.push(REACTIONS[e.kind]);
    if (e.type === 'all-requests-complete') out.push(SCENES.finale);
  }
  if (reactions.length) out.push({ title: 'New Library page', lines: reactions });
  // Play order: discoveries, the guide's wrap-up, unlocks, request scenes, and the finale last.
  const rank = sc => (sc.title === 'New Library page' ? 0 : sc === SCENES.guideEnd || sc === SCENES.guideSkipped ? 1
    : sc === SCENES.beans || sc === SCENES.squash ? 3 : sc === SCENES.finale ? 5 : 4);
  out.sort((a, b) => rank(a) - rank(b));
  for (const sc of out) sc.stage = rank(sc);
  return out;
}

export function allScenes() {
  return [...Object.values(SCENES), ...Object.values(BET).map(lines => ({ lines })), ...Object.values(LABEL).map(lines => ({ lines })),
    { lines: Object.values(REACTIONS) }, { lines: [...PREDICTION_LINES.match, ...PREDICTION_LINES.miss, ...PREDICTION_LINES.unsure] }];
}

// Conversations the player has reached, worked out from saved progress only (for replay in the Library).
export function replayableScenes(state) {
  if (GARDEN) return [];
  const out = [SCENES.intro];
  if (state.tutorial === 'complete') out.push(SCENES.guideEnd);
  if (state.tutorial === 'skipped') out.push(SCENES.guideSkipped);
  if (state.unlocked[1]) out.push(SCENES.beans);
  if (state.unlocked[2]) out.push(SCENES.squash);
  state.requests.forEach((r, i) => {
    if (r.status === 'complete') out.push(...scenesFor([{ type: 'request-complete', request: i + 1 }], state));
  });
  if (state.requests.every(r => r.status === 'complete')) out.push(SCENES.finale);
  return out;
}

// What each requester says on the open request card.
export const REQUEST_LINES = [
  L('smile', 'The food bank runs short on cornmeal every fall. A dozen smooth kernels from your own harvest would help.'),
  E('skeptical', 'I bet I can guess what a smooth plant is hiding before you can prove it. Self it or test-cross it, then tell me what you found.'),
  L('laugh', 'The festival wants sweet corn, and sweet corn is the wrinkled kind. Ten kernels, please.'),
  L('thinking', 'This jar of beans lost its label. They keep growing, I think. Can you find out what else they carry?'),
  E('excited', 'Squash time. Grow one whose young fruit is a different shade from its mother\'s fruit. Bet you can\'t. (I hope you can.)'),
];

// The single most useful nudge right now, in a character's voice. Uses only what the player can see.
export function hintFor(s, opts = {}) {
  const hint = hintVoiced(s, opts);
  // Garden edition: the same hint text in a neutral voice (every hint is about plots, water or the shelf).
  return hint && GARDEN ? { ...hint, who: 'guide' } : hint;
}

function hintVoiced(s, { tutorialOn = false } = {}) {
  if (tutorialOn) return null;
  const plots = s.plots.map((pl, i) => [pl, i]).filter(([pl]) => pl);
  const plantOf = pl => s.plants.find(p => p.id === pl.plantId);
  const ripe = pl => { const p = plantOf(pl); const pol = pl.pollination; return p.crop === 1 ? !!pol && pol.ticks === 2 : p.crop === 2 ? pl.age === 5 : !!pol && pol.ticks === 3; };
  const ripeN = plots.filter(([pl]) => ripe(pl)).length;
  // A ripe corn ear can fill two shelf spaces (smooth and wrinkled). From the visible shelf count only,
  // say when there may be no room, rather than pointing at a Harvest all ready the game would refuse.
  if (ripeN && s.lots.length >= LOT_CAP - 1) return L('thinking', `${ripeN === 1 ? 'Something is' : `${ripeN} plants are`} ripe, but the seed shelf is full. Compost a lot or two, then Harvest all ready. Ripe plants wait without water.`);
  if (ripeN) return L('smile', `${ripeN === 1 ? 'Something is' : `${ripeN} plants are`} ripe. Harvest all ready gathers them, and they wait without water.`);
  for (const [pl, i] of plots) {
    const p = plantOf(pl);
    if (p.crop === 1 && pl.age === 3 && pl.earBagged && !pl.pollination) return E('thinking', `Plot ${i + 1}'s bagged ear is waiting. Collect pollen and pollinate it this morning; pollen won't keep overnight.`);
    if (p.crop === 3 && pl.femalePhase === 'open' && pl.budTaped && !pl.pollination) return L('surprised', `Plot ${i + 1}'s taped flower is open. Pollinate it today or it will wither.`);
    if (p.crop === 2 && pl.age === 2 && !pl.pollination) return E('smile', `Plot ${i + 1}'s bean is at buds. Cross it now if you like; otherwise it pollinates itself when it flowers.`);
    if (p.crop === 1 && pl.age === 2 && !pl.earBagged) return E('thinking', `Plot ${i + 1}'s ear is forming. Bag it now if you want to choose its father; tomorrow the wind decides.`);
    if (p.crop === 3 && pl.femalePhase === 'bud' && !pl.budTaped) return L('thinking', `Plot ${i + 1} has a female bud. Tape it if you want to choose the pollen yourself.`);
  }
  const thirsty = plots.filter(([pl]) => !ripe(pl) && pl.wateredAt !== s.morning && !(pl.mulched && pl.wateredAt === s.morning - 1)).length;
  if (thirsty && s.waterUsed < 6) return L('smile', `${thirsty} ${thirsty === 1 ? 'plant still needs' : 'plants still need'} water this morning. Unwatered plants just wait.`);
  if (s.lots.length >= 110) return L('thinking', 'The seed shelf is nearly full. Compost lots you no longer need so harvests have room.');
  // Nothing urgent: suggest an open question from what the player knows (a dominant look, carrier or not unknown).
  for (const [pl, i] of plots) {
    const p = plantOf(pl);
    if (!p.observed || p.possibilities !== 3 || pl.pollination) continue; // 3 = could be AA or Aa; not yet crossed
    const [what, rec, line] = OPEN_QUESTION[p.crop];
    return E('thinking', `Here's an open question: plot ${i + 1}'s ${what}, but it might hide a recessive copy. Cross it with a ${line} plant. If any of its offspring show ${rec}, it was a carrier.`);
  }
  if (plots.length < 9 && s.lots.some(l => s.unlocked[l.crop - 1])) return L('smile', 'There is room in the garden. Plant something from your shelf.');
  return null;
}
