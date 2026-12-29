// Seedkeepers app shell: screens, actions, dialogs, backups, offline and updates.
import { GameSession, MESSAGES } from '../runtime/session.js';
import { startImportJob } from '../runtime/import-job.js';
import { getPlant, lotSize, tutorialActive, LINES, isRipe, needsWater, plotOfPlant } from '../core/engine.js';
import { CROP_NAME, isRecessiveLook } from '../core/model.js';
import { MAX_RAW_CODE_CHARS } from '../save/savecode.js';
import { storageKept, askToKeep, KEEP_TEXT } from '../save/keep.js';
import { h, clear, announce, openDialog, dialogOpen } from './dom.js';
import { Sound, Reader } from './audio.js';
import { kernelGrid, portrait, profileIcon, DEFS, plotArt, sceneArt, harvestArt, storyArt, confettiArt, seedGrid } from './art.js';
import { scenesFor, SCENES, NAMES, SCENE_STATUS, predictionLine } from './story.js';
import {
  PROFILE_NAMES, plantName, plantOrigin, knowledgeText, LOOK_TEXT, harvestSummary, eventText, goalText,
  ANSWERS, REQUESTS, STORIES, STORY_STATUS, lotTitle, lotOrigin, attemptText,
  predictionWords, predictionFeedback, harvestLesson, firstCrossLesson, hiddenTraitText, nextExperiment, answerHelp, OBSERVE_WHEN, lotSummary, cornNextStep,
  openPollinationLine,
} from './text.js';
import { gardenView, seedsView, requestsView, libraryView, settingsView, helpView } from './views.js';
import { GARDEN } from '../edition.js';

const VERSION = '0.1.15';
const BADGE = GARDEN ? 'Garden beta' : 'Test candidate';
const GUIDE = GARDEN ? ['guide', 'Garden notes'] : ['ellie', 'Ellie Begay'];
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

function safeStorage() {
  try { const ls = globalThis.localStorage; return ls || null; } catch { return null; }
}

const session = new GameSession({
  storage: safeStorage(),
  locks: (globalThis.navigator && navigator.locks) || null,
  channels: typeof BroadcastChannel !== 'undefined' ? name => new BroadcastChannel(name) : null,
  randomBytes: n => crypto.getRandomValues(new Uint8Array(n)),
});

const ui = {
  view: 'garden', plot: null, shelfCrop: 0, favOnly: false, grew: new Set(), splash: new Set(), offline: 'unknown', update: null, storageKept: 'unknown',
  lastActive: Date.now(), autoOpened: false, lastGuide: '', updating: false, screen: '',
};
const sound = new Sound();
const reader = new Reader();
const ctx = { session, ui, sound, reader };
globalThis.__seedkeepers = { session, version: VERSION }; // for automated tests and support

// ------------------------------------------------------------------ helpers

function toast(text, kind = '') {
  if (!text) return;
  const box = document.getElementById('toasts');
  // Older plain notices step aside quickly so a run of mornings doesn't stack up over the garden on a phone.
  // Error notices keep their full time. Tapping a notice dismisses it (the live region already announced it).
  for (const old of box.children) if (!old.classList.contains('error') && !old.dataset.leaving) { old.dataset.leaving = '1'; old.classList.add('leaving'); setTimeout(() => old.remove(), 1500); }
  const t = h('div', { class: `toast ${kind}`, onclick: () => t.remove() }, text);
  box.append(t);
  setTimeout(() => t.remove(), 6000);
  while (box.children.length > 2) box.firstChild.remove();
  announce(text);
  reader.say(text);
}
ctx.notify = toast;

function trackActive() {
  const now = Date.now();
  const ms = Math.min(now - ui.lastActive, 60000);
  ui.lastActive = now;
  if (ms >= 1 && session.state && session.mode !== 'readonly') session.dispatch(session.gesture(), { type: 'addActiveTime', ms });
}

// Dialogs that should follow each other (reveal, scene, story card) wait in a queue.
ui.queue = [];
function enqueue(open) { ui.queue.push(open); }
function drain() {
  if (dialogOpen() || !ui.queue.length || !session.state || session.locked) return;
  ui.queue.shift()();
}
document.addEventListener('sk-dialog-closed', () => setTimeout(drain, 0));

// Story cards follow the guide's wrap-up and come before unlock and request scenes.
function queueStory(events) {
  const scenes = scenesFor(events, session.state);
  for (const scene of scenes.filter(sc => sc.stage <= 1)) enqueue(() => showScene(scene));
  if (!GARDEN) for (const e of events) if (e.type === 'story') enqueue(() => showStory(e.story)); // garden edition: story cards held for review
  for (const scene of scenes.filter(sc => sc.stage > 1)) enqueue(() => showScene(scene));
  setTimeout(drain, 0);
}

function handleEvents(events = []) {
  let discovered = false;
  const msgs = [];
  for (const e of events) {
    const t = eventText(e);
    if (t) msgs.push(t);
    if (e.type === 'discovery' || e.type === 'request-complete') discovered = true;
  }
  if (discovered) sound.play('discover');
  if (msgs.length) toast([...new Set(msgs)].join(' '));
  queueStory(events);
}

function sceneBanner() {
  const s = session.state;
  const done = s.requests.map(r => r.status === 'complete');
  return sceneArt({ done, jars: Math.floor(s.requests[0].donated / 2), label: gardenSceneLabel(s) });
}
function gardenSceneLabel(s) {
  const done = s.requests.map(r => r.status === 'complete');
  const parts = ['The seed library garden'];
  if (done[0]) parts.push('cornmeal jars fill the porch shelf');
  if (done[1]) parts.push(GARDEN ? 'a notebook sits on the bench' : "Ellie's notebook sits on the bench");
  if (done[2]) parts.push('a festival banner hangs on the fence');
  if (done[3]) parts.push('the bean jar in the window has a new label');
  if (done[4]) parts.push('a crate of squash waits for the food bank');
  return parts.join(', ') + '.';
}
ctx.sceneBanner = sceneBanner;

// One conversation, one line at a time. Skip closes it.
function showScene(scene) {
  let k = 0;
  const pic = h('div', { class: 'scene-who' });
  const name = h('p', { class: 'scene-name' });
  const text = h('p', { class: 'scene-text', 'aria-live': 'polite' });
  const count = h('p', { class: 'small muted scene-count' });
  const next = h('button', { type: 'button', class: 'primary', 'data-key': 'scene-next' });
  const show = () => {
    const line = scene.lines[k];
    pic.innerHTML = portrait(line.who, NAMES[line.who], line.mood);
    // A small hop as each line starts (CSS; off under reduced motion).
    pic.classList.remove('speak'); void pic.offsetWidth; pic.classList.add('speak');
    name.textContent = NAMES[line.who];
    text.textContent = line.text;
    count.textContent = `${k + 1} of ${scene.lines.length}`;
    next.textContent = k + 1 < scene.lines.length ? 'Next' : 'Done';
    reader.say(`${NAMES[line.who]}: ${line.text}`);
  };
  const d = openDialog({
    title: scene.title, wide: true, closeLabel: 'Skip',
    body: h('div', { class: 'scene' }, h('div', { class: 'scene-banner' + (scene.celebrate ? ' celebrate' : ''), svg: scene.celebrate ? sceneBanner().replace(/<\/svg>$/, `${confettiArt()}</svg>`) : sceneBanner() }),
      h('div', { class: 'scene-line' }, pic, h('div', { class: 'bubble' }, name, text)), h('div', { class: 'row scene-foot' }, next, count),
      h('p', { class: 'small muted' }, SCENE_STATUS)),
  });
  next.addEventListener('click', () => { if (k + 1 < scene.lines.length) { k++; show(); } else d.close(); });
  show();
  next.focus();
}
ctx.scene = showScene;

// Every player action goes through one fresh gesture token (or a token captured when a dialog opened).
function act(type, args = {}, opts = {}) {
  const token = opts.token || session.gesture();
  const wetBefore = type === 'water' || type === 'waterAll' ? session.state.plots.map(p => p && p.wateredAt) : null;
  const r = session.dispatch(token, { type, ...args });
  if (!r.ok) {
    sound.play('error');
    if (r.code === 'capacity') shelfFull(r.error, type);
    else toast(r.code === 'stale' ? `${r.error} Nothing was changed.` : r.error, 'error');
    render();
    return r;
  }
  trackActive();
  if (opts.sound) sound.play(opts.sound);
  if (opts.grew !== undefined) ui.grew.add(opts.grew);
  // Plots that were just watered get a short sprinkle of drops (decorative).
  if (wetBefore) session.state.plots.forEach((p, i) => { if (p && p.wateredAt !== wetBefore[i]) ui.splash.add(i); });
  if (!opts.quiet) handleEvents(r.result.events);
  if (r.result && r.result.warning) toast(r.result.warning);
  if (r.result && r.result.message && type !== 'harvestAll') toast(r.result.message);
  render();
  drain();
  return r;
}
ctx.act = act;

// SKv40: when a harvest or gift doesn't fit, offer compost or cancel explicitly; nothing is consumed.
function shelfFull(message, type) {
  const what = type === 'partial' ? 'The plants that didn\'t fit were not harvested and lost nothing: they keep waiting without water.'
    : type === 'harvest' || type === 'harvestAll' ? 'Nothing was harvested and nothing was lost: ripe plants keep waiting without water.'
      : 'Nothing was added and nothing was lost.';
  openDialog({
    title: 'The seed shelf is full',
    body: h('div', { class: 'stack' }, h('p', {}, message),
      h('p', { class: 'small' }, `Your shelf holds ${session.state.lots.length} of 120 lots. ${what} Compost lots you no longer need on the Seeds page, then try again.`)),
    actions: [{ label: 'Open Seeds to compost', primary: true, onClick: () => ctx.go('seeds') }],
  });
}

ctx.setSetting = (key, value) => {
  if (key === 'gardenView' && session.mode === 'readonly') {
    ui.localGardenView = value;
    render();
    return;
  }
  const settings = { ...session.state.profile.settings, [key]: value };
  act('setSettings', { settings }, { quiet: true });
};

// Ask the browser to keep saved games (DECISIONS 92). Only on the player's own press; the browser decides.
ctx.keepStorage = async () => {
  const before = ui.storageKept;
  ui.storageKept = await askToKeep(globalThis.navigator);
  if (ui.storageKept === 'yes') toast(before === 'yes' ? KEEP_TEXT.yes : KEEP_TEXT.askedYes);
  else toast(ui.storageKept === 'no' ? KEEP_TEXT.askedNo : KEEP_TEXT.unsupported);
  if (ui.view === 'settings') render();
};

ctx.go = view => {
  ui.view = view;
  render();
  document.getElementById('main')?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
};
ctx.focusPanel = () => { const p = document.getElementById('plot-panel'); if (p && window.matchMedia('(max-width: 899px)').matches) p.scrollIntoView({ block: 'start' }); };

ctx.nextMorning = () => {
  const r = act('nextMorning', {}, { sound: 'morning', quiet: true });
  if (!r.ok) return;
  const s = session.state;
  const ev = r.result.events;
  const parts = [`Morning ${s.morning}.`];
  const paused = ev.filter(e => e.type === 'paused').length;
  if (paused) parts.push(`${paused} ${paused === 1 ? 'plant' : 'plants'} waited for water.`);
  const shown = ev.filter(e => e.type === 'observed' && getPlant(s, e.plantId) && getPlant(s, e.plantId).crop !== 1);
  if (shown.length) parts.push(`${shown.length === 1 ? 'A plant shows its' : `${shown.length} plants show their`} trait.`);
  for (const e of ev) {
    if (e.type === 'observed' && !shown.includes(e)) { const p = getPlant(s, e.plantId); if (p) parts.push(`${plantName(p)} shows: ${LOOK_TEXT[e.look].long}.`); }
    if (e.type === 'pollinated' && e.mode === 'open') parts.push(openPollinationLine(e.plot, getPlant(s, s.plots[e.plot].plantId).crop));
    if (e.type === 'pollinated' && e.mode === 'self') parts.push(`Plot ${e.plot + 1} self-pollinated.`);
    if (e.type === 'withered') parts.push(`The taped flower in plot ${e.plot + 1} withered.`);
  }
  for (let i = 0; i < 9; i++) ui.grew.add(i);
  sunrise();
  if (shown.length) showTraitReveal(shown);
  handleEvents(ev.filter(e => e.type !== 'new-bud'));
  if (ev.some(e => e.type === 'new-bud')) parts.push(LINES.newBud);
  toast(parts.join(' '));
};

// Beans show their habit at buds and squash their shade on young fruit, mornings after the harvest
// that made them. That moment gets its own reveal, built only from what the plants now show.
function showTraitReveal(events) {
  const s = session.state;
  const cb = s.profile.settings.colorblind;
  const cards = events.map(e => {
    const p = getPlant(s, e.plantId);
    const k = plotOfPlant(s, p.id);
    const look = LOOK_TEXT[e.look];
    const card = h('div', { class: 'card trait-card' });
    if (k >= 0) card.append(h('div', { class: 'trait-art', svg: plotArt(s.plots[k], p, s, { colorblind: cb }) }));
    card.append(h('div', {},
      h('h3', {}, `${k >= 0 ? `Plot ${k + 1}: ` : ''}${plantName(p)}`),
      h('p', { class: 'small' }, `${cap(plantOrigin(s, p))}.`),
      h('p', { class: 'trait-look' }, h('span', { 'aria-hidden': 'true' }, `${look.symbol} `), cap(look.long), '.'),
      p.origin === 'bred' && isRecessiveLook(e.look) ? h('p', { class: 'small' }, 'This look needs two recessive copies, one from each parent.') : null,
      traitMotherLine(s, p),
      h('p', { class: 'small' }, `${knowledgeText(p.crop, p)}.`)));
    return card;
  });
  reader.say(events.map(e => `${plantName(getPlant(s, e.plantId))}: ${LOOK_TEXT[e.look].long}.`).join(' '));
  openDialog({ title: events.length === 1 ? 'A trait is showing' : 'Traits are showing', body: h('div', { class: 'stack' }, cards), wide: true });
}
// Squash fruit belongs to its mother, so a child's own fruit is the first time its shade can differ from hers.
function traitMotherLine(s, p) {
  if (p.crop !== 3 || p.origin !== 'bred') return null;
  const m = getPlant(s, p.motherId);
  if (!m || !m.observed) return null;
  return h('p', { class: 'small' }, m.look === p.look
    ? `Same shade as its mother, ${plantName(m)} (${LOOK_TEXT[m.look].label}).`
    : h('strong', {}, `Different from its mother, ${plantName(m)} (${LOOK_TEXT[m.look].label})!`));
}

// A brief sunrise wash over the page (skipped under reduced motion; never blocks input).
function sunrise() {
  const set = session.state && session.state.profile.settings;
  if ((set && set.reducedMotion) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = h('div', { class: 'sunrise', 'aria-hidden': 'true' });
  document.body.append(el);
  setTimeout(() => el.remove(), 900);
}

ctx.selfCorn = i => {
  const s = session.state;
  const id = s.plots[i].plantId;
  if (!s.pollen.some(x => x.plantId === id)) {
    const r = act('collectPollen', { plot: i }, { quiet: true });
    if (!r.ok) return;
  }
  act('handPollinate', { plot: i, donorId: id }, { sound: 'plant' });
};

// Sets the same prediction on one or more plots (the guide predicts all three F1 ears at once).
// Predictions never gate progress; "Not sure" is a valid choice.
ctx.predict = (plots, value) => {
  for (const plot of plots) if (!act('predict', { plot, value }, { quiet: true }).ok) return;
  const s = session.state, first = s.plots[plots[0]];
  if (first) announce(`Your prediction: ${predictionWords(getPlant(s, first.plantId).crop, value)}.`);
};

ctx.harvest = i => { const r = act('harvest', { plot: i }, { sound: 'harvest', quiet: true }); if (r.ok) showReveal([r.result], r.result.events); };
ctx.harvestAll = () => {
  const r = act('harvestAll', {}, { sound: 'harvest', quiet: true });
  if (!r.ok) return;
  showReveal(r.result.results, r.result.events);
  // Some plants were skipped for lack of room: the reveal shows what fit, then the same choice.
  if (r.result.message) { enqueue(() => shelfFull(r.result.message, 'partial')); setTimeout(drain, 0); }
};

function lessonList(pairs) {
  return h('div', { class: 'lesson' }, pairs.map(([lead, text]) => h('p', {}, h('strong', {}, `${lead}: `), text)));
}

function showReveal(results, events) {
  const s = session.state;
  const body = h('div', { class: 'stack' });
  const guided = results.some(r => r.tutorial);
  if (guided) body.append(h('p', { class: 'draft' }, LINES.guided));
  const finished = events.some(e => e.type === 'tutorial' && e.state === 'complete');
  const firstCross = !finished && results.length === 1 && results[0].tutorial && results[0].crop === 1 && s.tutorial === 'plant-f1';
  const motherLook = r => { const lot = s.lots.find(l => l.batchId === r.batchId); const m = lot && getPlant(s, lot.motherId); return m && m.observed ? m.look : null; };
  // The guided second harvest shares one prediction across its three ears; say it once.
  const shared = finished && results.every(r => r.prediction === results[0].prediction) ? results[0].prediction : undefined;
  const newCornLots = []; // later (unguided) corn harvests: one next idea for the whole reveal
  for (const r of results) {
    const card = h('div', { class: 'card' }, h('div', { class: 'harvest-art', svg: harvestArt(r.crop, r.crop === 3 ? motherLook(r) : null) }), h('h3', {}, `Plot ${r.plot + 1}: ${CROP_NAME[r.crop]} harvest`), h('p', {}, harvestSummary(r)));
    if (r.crop === 1) {
      card.append(h('div', { class: 'kernels', role: 'img', 'aria-label': `${r.smooth} smooth and ${r.wrinkled} wrinkled kernels`, svg: kernelGrid([{ look: 'smooth', count: r.smooth }, { look: 'wrinkled', count: r.wrinkled }], r.smooth + r.wrinkled) }));
      const fb = shared === undefined ? predictionFeedback(r, motherLook(r)) : null;
      if (fb) card.append(h('p', { class: 'prediction-result' }, fb));
      const line = fb && r.prediction ? predictionLine(r.prediction === 'unsure' ? 'unsure' : r.prediction === r.outcome ? 'match' : 'miss', r.batchId) : null;
      if (line) {
        card.append(h('div', { class: 'mini-line' }, h('div', { class: 'mini-who', svg: portrait(line.who, NAMES[line.who], line.mood) }), h('p', {}, `${NAMES[line.who]}: "${line.text}"`)));
      }
      if (firstCross) card.append(lessonList(firstCrossLesson(r)));
      else if (!r.tutorial) {
        const lesson = harvestLesson(s, r, events);
        if (lesson.length) card.append(h('p', { class: 'small' }, h('strong', {}, 'What this shows: '), lesson.join(' ')));
        // What the harvest gave you to work with next: the new lots and what is known about them (the same text
        // as the Seeds page), then one next experiment.
        const lots = s.lots.filter(l => l.batchId === r.batchId && l.crop === r.crop);
        if (lots.length) {
          card.append(h('h4', {}, 'Your new seeds'),
            h('ul', { class: 'new-lots' }, lots.map(l => { const sum = lotSummary(s, l); return h('li', {}, `${sum.look.symbol} ${sum.title} (${sum.count}): ${sum.knowledge}.`); })));
          newCornLots.push(...lots);
        }
      }
    } else {
      // Beans and squash: show the seeds themselves, all alike, so "the coats don't show the trait" is visible.
      const n = s.lots.filter(l => l.batchId === r.batchId).reduce((t, l) => t + lotSize(l), 0);
      if (n) card.append(h('div', { class: 'kernels', role: 'img', 'aria-label': `${n} ${r.crop === 2 ? 'bean' : 'squash'} seeds, all alike`, svg: seedGrid(r.crop, n) }));
      if (r.prediction) card.append(h('p', { class: 'small' }, `${r.prediction === 'unsure' ? "You weren't sure what these would show." : `You predicted ${predictionWords(r.crop, r.prediction)}.`} These seeds can't show it yet. ${OBSERVE_WHEN[r.crop]} Plant some to find out.`));
    }
    body.append(card);
  }
  if (newCornLots.length) body.append(h('p', { class: 'next-idea' }, cornNextStep(newCornLots)));
  if (finished) {
    const w = results.reduce((n, r) => n + r.wrinkled, 0), t = results.reduce((n, r) => n + r.smooth + r.wrinkled, 0);
    const fb = shared ? predictionFeedback({ crop: 1, prediction: shared, outcome: w === 0 ? 'allDominant' : w === t ? 'allRecessive' : 'mixed' }, 'smooth', 'the ears show') : null;
    body.append(h('div', { class: 'card guide' }, h('div', { class: 'who', svg: portrait(...GUIDE) }),
      h('div', {}, h('h3', {}, 'It was hiding!'),
        hiddenTraitText(w, t).map(text => h('p', {}, text)),
        fb ? h('p', { class: 'prediction-result' }, fb) : null,
        h('p', { class: 'small' }, LINES.guided))));
    const next = nextExperiment(s);
    if (next) body.append(h('div', { class: 'card' }, h('h3', {}, next.title.replace('Next experiment', 'Try next')), next.lines.map(l => h('p', { class: 'small' }, l)),
      h('p', { class: 'small muted' }, GARDEN ? 'These steps stay in the Garden until you finish request 2.' : 'These steps stay in the Garden until you finish Ellie\'s bet.')));
  }
  // One line per distinct message, skipping any the cards above already say (e.g. "Strong evidence, not proof.").
  const evText = [...new Set(events.map(eventText).filter(Boolean))].filter(t => !body.textContent.includes(t));
  if (evText.length) body.append(h('p', {}, evText.join(' ')));
  if (events.some(e => e.type === 'discovery' || e.type === 'request-complete')) sound.play('discover');
  queueStory(events);
  reader.say(`Harvest. ${results.map(harvestSummary).join(' ')}`);
  openDialog({
    title: finished ? 'Guided harvest reveal' : firstCross ? 'Harvest reveal: your first cross' : 'Harvest reveal', body, wide: true,
    onClose: () => {
      if (session.state && session.state.lots.some(l => !l.revealed)) session.dispatch(session.gesture(), { type: 'ackReveal' });
      render();
    },
  });
}

function showStory(k) {
  const st = STORIES[k];
  reader.say(`${st.title}. ${st.body}`);
  openDialog({
    title: `Story card: ${st.title}`,
    body: h('div', { class: 'stack' }, h('div', { class: 'story-art', svg: storyArt(k) }), h('p', { class: 'draft' }, STORY_STATUS), h('p', {}, st.body),
      h('p', { class: 'small muted' }, `Source leads to verify: ${st.sources.join('; ')}.`)),
  });
}
ctx.story = showStory;

ctx.confirmPick = (i, food) => {
  const token = session.gesture();
  openDialog({ title: `Pick the ${food}?`, body: h('p', {}, `Picking ends this plant now. You get ${food}, but no seeds to plant.`), actions: [{ label: `Pick ${food}`, primary: true, onClick: () => { const r = act('pickFresh', { plot: i }, { token, sound: 'harvest' }); if (r.ok) toast(`You picked ${r.result.food}.`); } }] });
};
ctx.confirmCompostPlant = i => {
  const token = session.gesture();
  const p = getPlant(session.state, session.state.plots[i].plantId);
  openDialog({ title: `Compost ${plantName(p)}?`, body: h('p', {}, 'The plant is removed and the plot cleared. Any seeds it was making are lost.'), actions: [{ label: 'Compost plant', danger: true, onClick: () => act('compostPlant', { plot: i }, { token }) }] });
};
ctx.confirmCompostLot = lot => {
  const token = session.gesture();
  const n = lotSize(lot);
  openDialog({ title: 'Compost this seed lot?', body: h('p', {}, `${lotTitle(session.state, lot)}: all ${n} ${n === 1 ? 'seed is' : 'seeds are'} removed from your shelf.`), actions: [{ label: 'Compost lot', danger: true, onClick: () => act('compostLot', { batchId: lot.batchId, look: lot.look }, { token }) }] });
};

ctx.donate = ri => {
  const s = session.state;
  const R = REQUESTS[ri];
  const remaining = R.target - s.requests[ri].donated;
  const lots = s.lots.filter(l => l.crop === 1 && l.look === R.look && l.origin === 'bred');
  const token = session.gesture();
  const inputs = [];
  const body = h('div', { class: 'stack' }, h('p', {}, `${remaining} more ${R.look} kernels needed. Only kernels from your own harvests count.`));
  if (!lots.length) body.append(h('p', {}, `You have no harvested ${R.look} kernels yet.`));
  for (const lot of lots) {
    const id = `don-${lot.batchId}`;
    const input = h('input', { type: 'number', id, min: '0', max: String(Math.min(lotSize(lot), remaining)), value: '0', inputmode: 'numeric', onfocus: e => e.target.select() });
    // Selecting on focus means typing "12" replaces the 0 instead of making "120" (found by the keyboard-only check).
    inputs.push([lot, input]);
    body.append(h('label', { for: id }, `${lotTitle(s, lot)} (${lotSize(lot)} on hand)`, input));
  }
  openDialog({
    title: `Donate: ${R.title}`, body,
    actions: [{
      label: 'Donate', primary: true, disabled: !lots.length,
      onClick: () => {
        const selections = inputs.map(([lot, input]) => ({ batchId: lot.batchId, look: lot.look, count: Number(input.value) })).filter(x => x.count !== 0);
        if (!selections.length) { toast('Choose how many kernels to donate.', 'error'); return true; }
        const r = act('donate', { request: ri, selections }, { token, sound: 'harvest' });
        if (r.ok) toast(`Donated. ${r.result.donated} of ${r.result.target}.`);
        return r.ok || r.code === 'stale' ? undefined : true;
      },
    }],
  });
};

ctx.answer = ri => {
  const token = session.gesture();
  const s = session.state;
  openDialog({
    title: GARDEN ? `Request ${ri + 1}: what did you find?` : ri === 1 ? "Ellie's bet: what did you find?" : "Lupe's label: what did you find?",
    body: h('div', { class: 'stack' }, h('p', {}, attemptText(s, ri)), answerHelp(s.requests[ri].attempt, s) ? h('p', { class: 'small' }, answerHelp(s.requests[ri].attempt, s)) : null, h('p', { class: 'small' }, 'Pick the interpretation the results support so far.')),
    actions: ANSWERS.map(([value, label]) => ({
      label,
      onClick: () => {
        const r = act('answerRequest', { request: ri, answer: value }, { token, quiet: true });
        if (!r.ok) return r.code === 'stale' ? undefined : true;
        handleEvents(r.result.events); // the request scene plays when this dialog closes
        return undefined;
      },
    })),
  });
};

ctx.family = ({ plantId, lot }) => {
  const s = session.state;
  const desc = p => `${plantName(p)}: ${plantOrigin(s, p)}. ${p.observed ? cap(LOOK_TEXT[p.look].long) : 'Trait not seen yet'}. ${knowledgeText(p.crop, p)}.`;
  // A small round badge with the trait symbol ("?" until the trait is seen); the text beside it says the same in words.
  const badge = look => h('span', { class: `tree-badge${look ? ` look-${look}` : ''}`, 'aria-hidden': 'true' }, look ? LOOK_TEXT[look].symbol : '?');
  const card = (look, ...content) => h('div', { class: 'tree-card' }, badge(look), h('div', {}, ...content));
  const node = (id, depth) => {
    const p = getPlant(s, id);
    if (!p) return h('li', {}, `${id}: older history isn't kept.`);
    const li = h('li', {}, card(p.observed ? p.look : null, desc(p)));
    if (depth < 2 && p.origin === 'bred') li.append(parents(p.motherId, p.mode, p.possibleFathers, depth + 1));
    return li;
  };
  const parents = (motherId, mode, fathers, depth) => {
    const ul = h('ul', {});
    const mp = getPlant(s, motherId);
    const m = h('li', {}, card(mp && mp.observed ? mp.look : null, h('strong', {}, 'Mother: '), mp ? desc(mp) : "Older history isn't kept."));
    if (mp && depth < 2 && mp.origin === 'bred') m.append(parents(mp.motherId, mp.mode, mp.possibleFathers, depth + 1));
    ul.append(m);
    if (mode === 'self') ul.append(h('li', {}, card(mp && mp.observed ? mp.look : null, h('strong', {}, 'Father: '), 'the same plant (self-pollinated).')));
    else if (mode === 'controlled' || fathers.length === 1) { const f = getPlant(s, fathers[0]); ul.append(h('li', {}, card(f && f.observed ? f.look : null, h('strong', {}, 'Father: '), f ? desc(f) : "older history isn't kept."))); }
    else ul.append(h('li', {}, h('div', { class: 'tree-card' }, h('span', { class: 'tree-badge', 'aria-hidden': 'true' }, String(fathers.length)), h('div', {}, h('strong', {}, `Father: one of ${fathers.length} plants that were shedding pollen. `))), h('ul', {}, fathers.map(id => node(id, 2)))));
    return ul;
  };
  let root;
  if (plantId) {
    const p = getPlant(s, plantId);
    root = h('ul', { class: 'tree' }, h('li', {}, card(p.observed ? p.look : null, h('strong', {}, desc(p))), p.origin === 'bred' ? parents(p.motherId, p.mode, p.possibleFathers, 1) : h('p', { class: 'small' }, p.origin === 'gift' ? 'A gift seed: no family history came with it.' : 'No recorded parents.')));
  } else {
    root = h('ul', { class: 'tree' }, h('li', {}, card(lot.look, h('strong', {}, `${lotTitle(s, lot)}: ${lotOrigin(s, lot)}. ${knowledgeText(lot.crop, lot.knowledge)}.`)),
      lot.origin === 'bred' ? parents(lot.motherId, lot.mode, lot.donors, 1) : h('p', { class: 'small' }, lot.origin === 'gift' ? 'A gift seed: no family history came with it.' : 'No recorded parents.')));
  }
  openDialog({ title: 'Family tree', body: h('div', {}, root, h('p', { class: 'small muted' }, 'The game keeps two generations of history for seeds and living plants. Older history is let go.')), wide: true });
};

ctx.shareSeed = lot => {
  const r = session.exportSeedCode(lot.batchId, lot.look);
  if (!r.ok) { toast(r.error, 'error'); return; }
  const code = r.code;
  openDialog({
    title: 'Share one seed',
    body: h('div', { class: 'stack' }, h('p', {}, 'This Seed Code copies one seed from this lot. Nothing is taken from your shelf. Whoever enters it gets a gift seed with no family history.'),
      h('p', { class: 'code', tabindex: '0' }, code),
      h('p', { class: 'small muted' }, 'Seed Codes are plain data, not secrets.')),
    actions: [
      { label: 'Copy code', onClick: async () => { await copyText(code); return true; } },
      navigator.share ? { label: 'Share…', onClick: async () => { try { await navigator.share({ title: 'Seedkeepers Seed Code', text: code }); } catch { /* cancelled */ } return true; } } : null,
    ].filter(Boolean),
  });
};

ctx.importSeed = code => {
  const r = session.importSeedCode(session.gesture(), code.length <= 256 ? code.trim() : code);
  if (!r.ok) {
    if (r.code === 'capacity') shelfFull(r.error, 'acceptGift');
    else toast(r.error || 'That Seed Code could not be used.', 'error');
    sound.play('error');
    return r;
  }
  ui.seedDraft = '';
  trackActive();
  sound.play('plant');
  toast('Gift seed added to your shelf.');
  render();
  return r;
};

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied.'); return true; } catch {
    const ta = h('textarea', { readonly: true, 'aria-label': 'Text to copy' }, text);
    openDialog({ title: 'Copy this text', body: h('div', {}, h('p', {}, 'Select all of this text and copy it.'), ta) });
    ta.select();
    return false;
  }
}

// ------------------------------------------------------------------ backups and import

function backupName() {
  const s = session.state;
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `Seedkeepers backup ${PROFILE_NAMES[s.profile.labelPreset - 1]} ${stamp}.txt`;
}

ctx.downloadBackup = () => {
  const r = session.exportSaveCode();
  if (!r.ok) { toast(r.error, 'error'); return; }
  const blob = new Blob([r.code], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: backupName(), class: 'sr-only' }, 'download');
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  toast('Backup file prepared. If your device did not save it, use Share backup or Copy Save Code instead.');
};

ctx.shareBackup = async () => {
  const r = session.exportSaveCode();
  if (!r.ok) { toast(r.error, 'error'); return; }
  // Carried forward from the tested Playtest Library build (port 47322, seedkeepers-offline-version-be891c9):
  // if sharing is blocked or missing, offer to keep the backup locally; a cancelled share stays quiet.
  const activation = session.activation;
  try {
    if (navigator.share) {
      const file = typeof File !== 'undefined' ? new File([r.code], backupName(), { type: 'text/plain' }) : null;
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Seedkeepers backup' });
      else await navigator.share({ title: 'Seedkeepers backup', text: r.code });
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }
  if (activation !== session.activation || session.locked) return;
  openDialog({
    title: 'Sharing unavailable',
    body: h('p', {}, 'The backup was not shared. You can download a file or copy the Save Code yourself. Keep backups private.'),
    actions: [
      { label: 'Download save backup', primary: true, onClick: () => ctx.downloadBackup() },
      { label: 'Copy Save Code', onClick: async close => { close(); await ctx.copyBackup(); return true; } },
    ],
  });
};

ctx.copyBackup = async () => {
  const r = session.exportSaveCode();
  if (!r.ok) { toast(r.error, 'error'); return; }
  await copyText(r.code);
};

ctx.restoreFromFile = () => {
  const input = h('input', { type: 'file', accept: '.txt,text/plain', class: 'sr-only', tabindex: '-1', 'aria-label': 'Choose a backup file' });
  input.addEventListener('cancel', () => input.remove(), { once: true });
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    input.remove();
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) { toast('That file is too large to be a Seedkeepers backup. Nothing was changed.', 'error'); return; }
    try { startImport(f); }
    catch { toast('This backup file could not be read. Nothing was changed.', 'error'); }
  });
  document.body.append(input);
  input.click();
};

ctx.pasteCode = () => {
  const ta = h('textarea', { id: 'paste-code', maxlength: MAX_RAW_CODE_CHARS, 'aria-label': 'Save Code', spellcheck: 'false', autocomplete: 'off' });
  openDialog({ title: 'Paste a Save Code', body: h('div', {}, h('label', { for: 'paste-code' }, 'Paste the whole code, starting with SKSAVE1.'), ta), actions: [{ label: 'Continue', primary: true, onClick: () => { setTimeout(() => startImport(ta.value), 0); } }] });
};

function pinInput(id, label) {
  return [h('label', { for: id }, label), h('input', { type: 'password', id, inputmode: 'numeric', maxlength: '4', autocomplete: 'off', pattern: '[0-9]*' })];
}

let activeImport = null;
async function startImport(text) {
  activeImport?.cancel();
  const activation = session.activation;
  const job = startImportJob(text);
  activeImport = job;
  const dlg = openDialog({ title: 'Checking backup', body: h('p', { role: 'status' }, 'Checking your backup in the background. You can cancel without changing your garden.'), actions: [{ label: 'Cancel checking', onClick: () => job.cancel() }], onClose: () => job.cancel() });
  const result = await job.promise;
  if (activeImport !== job) return;
  activeImport = null;
  dlg.close();
  if (result.cancelled || activation !== session.activation) return;
  // Let the closed dialog finish its lifecycle before opening the next one.
  setTimeout(() => showCheckedImport(result), 0);
}

function showCheckedImport(p) {
  if (!p.ok) {
    openDialog({ title: "This backup can't be used", body: h('div', {}, h('p', {}, p.error), h('p', {}, 'Nothing was changed.')) });
    return;
  }
  const cand = { state: p.state, digest: p.digest, protected: p.state.security.kind === 'pin', unlocked: p.state.security.kind !== 'pin' };
  if (!cand.protected) { previewImport(cand); return; }
  const [lab, input] = pinInput('import-pin', MESSAGES.originalPin);
  const err = h('p', { class: 'small', role: 'alert' });
  openDialog({
    title: 'Backup with a PIN prompt', body: h('div', {}, lab, input, err, h('p', { class: 'small muted' }, MESSAGES.backupPrivacy), h('p', { class: 'small muted' }, MESSAGES.forgotPin)),
    actions: [{ label: 'Open backup', primary: true, onClick: async () => {
      const r = await session.unlockCandidate(cand, input.value);
      if (!r.ok) { err.textContent = r.error; input.value = ''; input.focus(); return true; }
      setTimeout(() => previewImport(cand), 0);
      return undefined;
    } }],
  });
}

function previewImport(cand) {
  const pv = session.preview(cand);
  if (!pv.ok) { toast(pv.error, 'error'); return; }
  const sum = pv.summary;
  const s = session.state;
  const canReplace = !!s && !session.locked;
  const confirmNew = session.confirmToken(cand, 'new');
  const confirmCur = canReplace ? session.confirmToken(cand, 'current') : null;
  const err = h('p', { class: 'small', role: 'alert' });
  const body = h('div', { class: 'stack' },
    h('p', {}, `This backup is at morning ${sum.morning}, with ${sum.requestsDone} of 5 requests finished, ${sum.libraryPages} of 9 Library pages, ${sum.plants} growing plants and ${sum.lots} seed lots.${sum.protected ? ' It includes a casual PIN prompt.' : ''}`),
    h('p', { class: 'small' }, MESSAGES.backupPrivacy),
    h('p', { class: 'small' }, 'Restoring replaces a whole game; it never merges two gardens.'), err);
  let curPin = null;
  if (canReplace && s.security.kind === 'pin') {
    const [lab, input] = pinInput('import-current-pin', 'To replace this profile, enter its current PIN');
    curPin = input;
    body.append(lab, input);
  }
  const commit = async (confirm, extra = {}) => {
    const dlg = document.getElementById('dlg');
    const buttons = [...dlg.querySelectorAll('.dlg-actions button:enabled')];
    const hold = event => event.preventDefault();
    dlg.addEventListener('cancel', hold);
    for (const button of buttons) button.disabled = true;
    let r;
    try { r = await session.commitImport(confirm, cand, extra); }
    finally {
      dlg.removeEventListener('cancel', hold);
      for (const button of buttons) button.disabled = false;
    }
    if (r.ok) { ui.view = 'garden'; ui.plot = null; toast(r.target === 'new' ? 'Backup restored as a new profile.' : 'Backup restored into this profile.'); render(); return undefined; }
    err.textContent = r.error;
    if (r.canPlayUnsaved) offerUnsaved(cand, r.error);
    if (r.code === 'stale') {
      for (const button of document.querySelectorAll('#dlg .dlg-actions button:not(.ghost)')) button.disabled = true;
      document.querySelector('#dlg .ghost')?.focus();
    }
    return true;
  };
  const actions = [{ label: 'Restore as a new profile', primary: true, onClick: () => commit(confirmNew) }];
  if (canReplace) actions.push({ label: `Replace "${PROFILE_NAMES[s.profile.labelPreset - 1]}"`, danger: true, onClick: () => commit(confirmCur, { currentPin: curPin ? curPin.value : undefined }) });
  openDialog({ title: 'Restore this backup?', body, actions });
}

function offerUnsaved(cand, why) {
  setTimeout(() => openDialog({
    title: 'Play without saving?', body: h('div', {}, h('p', {}, why), h('p', {}, 'You can still open this backup in this tab without saving it. Download a backup before closing the tab.')),
    actions: [{ label: 'Play it without saving', onClick: () => { const r = session.playUnsaved(cand); if (r.canExport) losesWork(cand); else if (!r.ok) toast(r.error, 'error'); render(); } }],
  }), 0);
}

// The open game has progress that could not be saved: it exists only here.
function losesWork(cand) {
  setTimeout(() => openDialog({
    title: 'Your open game is not saved', body: h('p', {}, `${MESSAGES.saveFailed} If you play the backup now, that progress is lost.`),
    actions: [{ label: 'Download backup first', primary: true, onClick: () => { ctx.downloadBackup(); return true; } },
      { label: 'Play the backup and lose it', danger: true, onClick: () => { const r = session.playUnsaved(cand, { discard: true }); if (!r.ok) toast(r.error, 'error'); render(); } }],
  }), 0);
}

// ------------------------------------------------------------------ PIN

ctx.pinSetup = () => {
  const s = session.state;
  const token = session.gesture();
  const has = s.security.kind === 'pin';
  const cur = has ? pinInput('pin-cur', 'Current PIN') : [];
  const [l1, p1] = pinInput('pin-new', 'New 4-digit PIN');
  const [l2, p2] = pinInput('pin-new2', 'Type the new PIN again');
  const err = h('p', { class: 'small', role: 'alert' });
  openDialog({
    title: has ? 'Change PIN' : 'Set a PIN',
    body: h('div', {}, h('p', { class: 'small' }, 'A PIN is a casual lock for the usual game controls on this device, not encryption or strong security.'), h('p', { class: 'small' }, MESSAGES.backupPrivacy), cur, l1, p1, l2, p2, err),
    actions: [{ label: 'Save PIN', primary: true, onClick: async () => {
      if (p1.value !== p2.value) { err.textContent = "The two PINs don't match."; return true; }
      const r = await session.setPin(token, p1.value, has ? cur[1].value : undefined);
      if (!r.ok) { err.textContent = r.error; return r.code === 'stale' ? undefined : true; }
      toast('PIN saved.');
      render();
      return undefined;
    } }],
  });
};

ctx.pinRemove = () => {
  const token = session.gesture();
  const [l, p] = pinInput('pin-rm', 'Current PIN');
  const err = h('p', { class: 'small', role: 'alert' });
  openDialog({
    title: 'Remove PIN', body: h('div', {}, l, p, err),
    actions: [{ label: 'Remove PIN', danger: true, onClick: async () => {
      const r = await session.removePin(token, p.value);
      if (!r.ok) { err.textContent = r.error; return r.code === 'stale' ? undefined : true; }
      toast('PIN removed.');
      render();
      return undefined;
    } }],
  });
};

ctx.switchProfile = () => {
  const go = (discard = false) => { const r = session.deactivate({ discard }); if (!r.ok) { toast(r.error, 'error'); return; } ui.view = 'garden'; ui.plot = null; render(); };
  if ((session.mode === 'unsaved' || (session.mode === 'readonly' && session.dirty)) && session.state) {
    openDialog({ title: 'Leave this unsaved game?', body: h('p', {}, `${MESSAGES.notSaving} If you leave now, progress since your last backup is lost.`), actions: [{ label: 'Download backup first', primary: true, onClick: () => { ctx.downloadBackup(); return true; } }, { label: 'Leave without saving', danger: true, onClick: () => go(true) }] });
    return;
  }
  go();
};

// ------------------------------------------------------------------ chrome

function header() {
  const s = session.state;
  const status = !s ? '' : session.mode === 'readonly' ? 'Read-only tab' : session.mode === 'unsaved' ? 'Not saving' :
    session.writeStatus === 'idle' ? (session.dirty ? 'Saving soon…' : 'Saved') : 'Not saved';
  const bar = h('header', { class: 'topbar' },
    h('p', { class: 'brand' }, 'Seedkeepers ', h('span', { class: 'badge test' }, BADGE)),
    s ? h('span', { class: 'status day' }, h('span', { class: 'sun', 'aria-hidden': 'true' }, '☀'), `${PROFILE_NAMES[s.profile.labelPreset - 1]} · Morning ${s.morning}`) : null,
    s ? h('span', { class: 'status', 'aria-label': `Save status: ${status}` }, status) : null,
    h('span', { class: 'spacer' }),
    s ? h('button', { type: 'button', 'data-key': 'what', onclick: () => {
      const text = goalText(session.state);
      reader.say(text);
      openDialog({ title: 'What was I doing?', body: h('p', {}, text) });
    } }, 'What was I doing?') : null);
  if (s && s.profile.settings.readAloud) {
    bar.append(h('span', { class: 'reader', role: 'group', 'aria-label': 'Read aloud' },
      h('button', { type: 'button', onclick: () => reader.pause() }, 'Pause/Resume'),
      h('button', { type: 'button', onclick: () => reader.stop() }, 'Stop'),
      h('button', { type: 'button', onclick: () => reader.replay() }, 'Replay')));
  }
  return bar;
}

function notices() {
  const box = h('div', { class: 'notices' });
  if (session.notice) {
    const bad = session.notice === MESSAGES.saveFailed || session.notice === MESSAGES.blocked;
    const n = h('div', { class: `notice${bad ? ' bad' : ''}`, role: 'status' }, h('span', {}, session.notice));
    const row = h('div', { class: 'row' });
    if (session.mode === 'readonly' && !session.dirty) row.append(h('button', { type: 'button', 'data-key': 'takeover', onclick: takeover }, 'Use this tab instead'));
    if (session.state && !session.locked && (session.mode !== 'readonly' || session.dirty)) row.append(h('button', { type: 'button', onclick: () => ctx.downloadBackup() }, 'Download backup'));
    n.append(row);
    box.append(n);
  }
  if (ui.update && session.state) box.append(h('div', { class: 'notice info', role: 'status' }, h('span', {}, 'An update is ready. It installs only when you choose.'), h('button', { type: 'button', 'data-key': 'update-now', onclick: () => ctx.applyUpdate() }, 'Update now')));
  return box;
}

async function takeover() {
  toast('Asking the other tab to save and hand over…');
  const r = await session.requestTakeover();
  toast(r.ok ? 'This tab is now in control.' : r.error, r.ok ? '' : 'error');
  render();
}

// Small line icons for the section bar (decorative; each button's text is its name).
const TAB_ICONS = {
  garden: '<path d="M12 21v-9"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/><path d="M5 21h14"/>',
  seeds: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 8h14"/><ellipse cx="12" cy="14.5" rx="2.6" ry="3.4"/>',
  requests: '<path d="M8 4h8v3H8z"/><path d="M8 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-2"/><path d="M8.5 12l2 2 4-4"/><path d="M8.5 17h7"/>',
  library: '<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5z"/><path d="M12 6v13.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
};
const tabIcon = k => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TAB_ICONS[k]}</svg>`;

function tabs() {
  const items = [['garden', 'Garden'], ['seeds', 'Seeds'], ['requests', 'Requests'], ['library', 'Library'], ['help', 'Help'], ['settings', 'Settings']];
  const open = session.state.requests.filter(r => r.status === 'available').length;
  return h('nav', { class: 'tabs', 'aria-label': 'Sections' }, items.map(([k, l]) => h('button', {
    type: 'button', 'data-key': `tab-${k}`, 'aria-current': ui.view === k ? 'page' : null, onclick: () => ctx.go(k),
    // The count shows as a small badge; the name reads "Requests (4)".
    'aria-label': k === 'requests' && open ? `${l} (${open})` : null,
  }, h('span', { class: 'tab-icon', svg: tabIcon(k) }), h('span', { class: 'tab-label' }, l),
  k === 'requests' && open ? h('span', { class: 'tab-count', 'aria-hidden': 'true' }, String(open)) : null)));
}

function applySettings() {
  const set = session.state ? session.state.profile.settings : { text: 100, reducedMotion: false, colorblind: false, music: 0, effects: 0, readAloud: false };
  document.documentElement.style.fontSize = `${set.text}%`;
  document.documentElement.classList.toggle('reduced-motion', set.reducedMotion);
  document.documentElement.classList.toggle('colorblind', set.colorblind);
  // Large text keeps the wrapped section buttons; the phone tab bar is for standard sizes.
  document.documentElement.classList.toggle('large-text', set.text >= 150);
  sound.setVolumes(set.music, set.effects);
  reader.enabled = set.readAloud;
}

function render() {
  session.refreshSecurity({ notify: false });
  if (ui.activation !== session.activation) {
    Object.assign(ui, { activation: session.activation, plot: null, shelfCrop: 0, favOnly: false,
      shelfSort: 'new', shelfLimit: 40, lotMore: null, seedDraft: '', plotChoices: new Map(),
      localGardenView: null, question: null, questionClosed: false, nextClosed: false });
  }
  const app = document.getElementById('app');
  const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
  // A control used inside the plot panel often disappears after it acts (e.g. "Plant one here").
  const fromPanel = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#plot-panel'));
  clear(app);
  applySettings();
  // Moving between the profiles screen, the PIN gate and the game starts at the top, not at the old scroll position.
  const screen = !session.state ? 'profiles' : session.locked ? 'pin' : 'game';
  if (screen !== ui.screen) { ui.screen = screen; window.scrollTo(0, 0); }
  if (screen === 'profiles') app.append(profilesScreen());
  else if (screen === 'pin') app.append(pinGate());
  else {
    app.append(header(), notices(), tabs());
    const main = h('main', { id: 'main', tabindex: '-1' });
    const view = { garden: gardenView, seeds: seedsView, requests: requestsView, library: libraryView, help: helpView, settings: settingsView }[ui.view] || gardenView;
    main.append(view(ctx));
    app.append(main);
    const s = session.state;
    if (ui.view === 'garden' && (s.tutorial === 'not-started' || tutorialActive(s))) {
      const t = document.getElementById('guide-text')?.textContent || '';
      if (t && t !== ui.lastGuide) { ui.lastGuide = t; reader.say(t); }
    }
  }
  ui.grew.clear();
  ui.splash.clear();
  if (focusKey) {
    const el = app.querySelector(`[data-key="${CSS.escape(focusKey)}"]`);
    if (el && !el.disabled) el.focus({ preventScroll: true });
    else if (focusKey.startsWith('guide-') && !dialogOpen()) document.getElementById('guide')?.focus({ preventScroll: true }); // the next guide step
    else if (fromPanel && !dialogOpen()) document.getElementById('plot-panel')?.focus({ preventScroll: true }); // stay in the panel, not lost to the page
  }
}
ctx.render = render;

// ------------------------------------------------------------------ profiles and PIN gate

function profilesScreen() {
  const wrap = h('main', { id: 'main', class: 'stack', tabindex: '-1' });
  wrap.append(h('h1', {}, 'Seedkeepers ', h('span', { class: 'badge test' }, BADGE)), titleScene(),
    h('p', {}, GARDEN ? 'Grow corn, beans and squash. Make crosses, predict, and find out what was hiding in the seeds.'
      : 'Grow corn, beans and squash with Doña Lupe and Ellie. Make crosses, predict, and find out what was hiding in the seeds.'), heroRow());
  const persist = session.canPersist();
  if (!persist) wrap.append(h('div', { class: 'notice', role: 'status' }, MESSAGES.notSaving));
  const list = session.list();
  const profiles = h('div', { class: 'profiles' });
  for (const p of list.profiles) {
    const name = p.labelPreset ? PROFILE_NAMES[p.labelPreset - 1] : 'Profile';
    const card = h('article', { class: 'card profile' }, h('div', { svg: profileIcon(p.iconPreset || 1) }));
    const info = h('div', {}, h('h2', {}, name, p.protected ? ' 🔒' : ''));
    if (p.status === 'ok') {
      info.append(h('p', { class: 'small' }, `Morning ${p.morning} · ${p.requestsDone} of 5 requests · saved ${new Date(p.savedAtMs).toLocaleString()}`));
      if (!p.listed) info.append(h('p', { class: 'small' }, 'Found progress that was not in your list.'), h('button', { type: 'button', onclick: async () => { await session.registerFound(p.id); render(); } }, 'Add to list'));
      info.append(h('button', { type: 'button', class: 'primary', 'data-key': `open-${p.id}`, onclick: () => openProfile(p.id) }, `Open ${name}`));
    } else if (p.status === 'unknown') {
      info.append(h('p', { class: 'small' }, 'Saved by a newer version of Seedkeepers. It was left untouched.'));
    } else {
      info.append(h('p', { class: 'small' }, "This profile's latest save can't be read."), h('button', { type: 'button', onclick: () => openProfile(p.id) }, 'See recovery options'));
    }
    card.append(info);
    profiles.append(card);
  }
  if (list.profiles.length) wrap.append(h('h2', {}, 'Profiles'), profiles);
  wrap.append(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'primary', 'data-key': 'new-profile', onclick: newProfileDialog }, persist ? 'New profile' : 'Play without saving'),
    h('button', { type: 'button', 'data-key': 'restore-file', onclick: () => ctx.restoreFromFile() }, 'Restore backup from file'),
    h('button', { type: 'button', 'data-key': 'restore-paste', onclick: () => ctx.pasteCode() }, 'Paste a Save Code')));
  wrap.append(h('p', { class: 'small muted' }, 'Progress is kept only in this browser. Download backups from Settings to keep them safe. No accounts, ads or tracking.'));
  return wrap;
}

// The seed library garden with both characters waiting at the gate: a first look at who you'll play with.
function titleScene() {
  return h('figure', { class: 'title-scene' },
    h('div', { svg: sceneArt({ label: 'The seed library garden: a little library shed, a fence and new rows of plants' }) }),
    GARDEN ? null : h('div', { class: 'title-cast' },
      h('div', { class: 'who', svg: portrait('lupe', 'Doña Lupe Navarro, seed librarian') }),
      h('div', { class: 'who', svg: portrait('ellie', 'Ellie Begay') })));
}

function heroRow() {
  const base = { wateredAt: null, mulched: false, earBagged: false, tasselBagged: false, budSerial: 1, budTaped: false, prediction: null };
  const demo = [
    [{ ...base, age: 3, femalePhase: 'none', pollination: { ticks: 1 } }, { crop: 1, look: 'smooth' }],
    [{ ...base, age: 4, femalePhase: 'none', pollination: { ticks: 2 } }, { crop: 2, look: 'indeterminate' }],
    [{ ...base, age: 3, femalePhase: 'fruit', pollination: { ticks: 1 } }, { crop: 3, look: 'dark' }],
  ];
  return h('div', { class: 'hero', 'aria-hidden': 'true' }, demo.map(([plot, plant]) => h('div', { svg: plotArt(plot, plant, { morning: -1 }) })));
}

function newProfileDialog() {
  const sel = h('select', { id: 'np-name' }, PROFILE_NAMES.map((n, k) => h('option', { value: String(k + 1) }, n)));
  let icon = 1;
  const icons = h('div', { class: 'icon-choices', role: 'group', 'aria-label': 'Choose an icon' });
  const drawIcons = () => {
    clear(icons);
    for (let k = 1; k <= 8; k++) icons.append(h('button', { type: 'button', class: 'icon-choice', 'aria-pressed': String(icon === k), 'aria-label': `Icon ${k}`, onclick: () => { icon = k; drawIcons(); }, svg: profileIcon(k) }));
  };
  drawIcons();
  openDialog({
    title: 'New profile', body: h('div', {}, h('label', { for: 'np-name' }, 'Name', sel), h('p', {}, 'Icon'), icons),
    actions: [{ label: 'Start playing', primary: true, onClick: async () => {
      sound.wake();
      const r = await session.newProfile({ labelPreset: Number(sel.value), iconPreset: icon });
      if (!r.ok) { toast(r.error, 'error'); return true; }
      ui.view = 'garden'; ui.plot = null;
      if (r.mode === 'unsaved') toast(MESSAGES.notSaving);
      if (session.state.tutorial === 'not-started' && !GARDEN) enqueue(() => showScene(SCENES.intro));
      render();
      setTimeout(drain, 0);
      return undefined;
    } }],
  });
}

// A returning player sees what is waiting in the garden. Built only from what the garden shows.
function welcomeBack(s) {
  if (!s || s.morning === 0 || s.security.kind === 'pin') return null;
  const ripe = s.plots.filter(p => p && isRipe(p, getPlant(s, p.plantId))).length;
  const dry = s.plots.filter(p => p && needsWater(s, p, getPlant(s, p.plantId))).length;
  const bits = [ripe ? `${ripe} ready to harvest` : null, dry ? `${dry} could use water` : null].filter(Boolean);
  return `Welcome back to the garden. Morning ${s.morning}${bits.length ? `: ${bits.join(', ')}` : ''}.`;
}

async function openProfile(id) {
  const r = await session.openProfile(id);
  if (r.ok) { ui.view = 'garden'; ui.plot = null; render(); toast(r.mode === 'readonly' ? MESSAGES.readOnly : welcomeBack(session.state)); return; }
  if (r.code === 'needs-recovery') {
    const body = h('div', { class: 'stack' }, h('p', {}, r.error), h('p', {}, 'The damaged copy will be set aside, not deleted.'));
    const pin = r.protected ? pinInput('recovery-pin', 'Enter this profile\'s current PIN to recover it') : [];
    body.append(...pin);
    const actions = (r.options || []).map(o => ({ label: `Restore the ${o.source === 'previous' ? 'earlier' : 'opening'} copy (morning ${o.morning}, saved ${new Date(o.savedAtMs).toLocaleString()})`, onClick: async () => { const x = await session.recover(id, o.source, pin[1]?.value); if (!x.ok) { toast(x.error, 'error'); return true; } render(); } }));
    if (!actions.length) body.append(h('p', {}, 'No readable backup copy was found in this browser. If you downloaded a backup file, restore it from the profiles screen.'));
    openDialog({ title: 'Recover this profile', body, actions });
    return;
  }
  toast(r.error, 'error');
  render();
}

function pinGate() {
  const s = session.state;
  const name = PROFILE_NAMES[s.profile.labelPreset - 1];
  const [lab, input] = pinInput('gate-pin', `Enter the PIN for ${name}`);
  const err = h('p', { role: 'alert', class: 'small' });
  const submit = async () => {
    const r = await session.unlock(input.value);
    if (!r.ok) { err.textContent = r.error; input.value = ''; input.focus(); return; }
    render();
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  const wrap = h('main', { id: 'main', class: 'stack card', tabindex: '-1' }, h('h1', {}, `${name} is protected`), lab, input, err,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: submit }, 'Unlock'),
      h('button', { type: 'button', onclick: () => openDialog({ title: 'Forgot the PIN?', body: h('p', {}, MESSAGES.forgotPin), actions: [{ label: 'Start a new profile', onClick: () => { session.deactivate(); render(); setTimeout(newProfileDialog, 0); } }] }) }, 'Forgot PIN?'),
      h('button', { type: 'button', onclick: () => { session.deactivate(); render(); } }, 'Back to profiles')));
  setTimeout(() => input.focus(), 0);
  return wrap;
}

// ------------------------------------------------------------------ offline and updates

async function setupServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') { ui.offline = 'none'; return; }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    const watch = w => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) { ui.update = reg; render(); }
        if (w.state === 'activated') checkOffline();
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) ui.update = reg;
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (ui.updating) location.reload(); });
    navigator.serviceWorker.ready.then(checkOffline);
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  } catch { ui.offline = 'none'; }
}

async function checkOffline() {
  const reg = await navigator.serviceWorker.ready;
  if (!reg.active) return;
  const ch = new MessageChannel();
  ch.port1.onmessage = e => { ui.offline = e.data && e.data.complete ? 'yes' : 'partial'; if (ui.view === 'settings') render(); };
  reg.active.postMessage({ type: 'status' }, [ch.port2]);
}
ctx.checkOffline = checkOffline;

ctx.applyUpdate = () => {
  const reg = ui.update;
  if (!reg || !reg.waiting) { toast('No update is waiting.'); return; }
  const s = session.state;
  if (s && s.pollen.length) { toast('Finish or let go of your hand cross first: collected pollen would be lost.', 'error'); return; }
  const doIt = () => { ui.updating = true; reg.waiting.postMessage({ type: 'skipWaiting' }); };
  if (session.mode === 'persistent') {
    const r = session.flush();
    if (!['verified', 'clean'].includes(r.status) || session.writeStatus !== 'idle') { toast('Your progress is not saved yet, so the update will wait. Download a backup first.', 'error'); return; }
    doIt();
    return;
  }
  if ((session.mode === 'unsaved' || (session.mode === 'readonly' && session.dirty)) && s) {
    openDialog({ title: 'Update and reload?', body: h('p', {}, `${MESSAGES.notSaving} Updating reloads the page, so download a backup first.`), actions: [{ label: 'Download backup', primary: true, onClick: () => { ctx.downloadBackup(); return true; } }, { label: 'Update anyway', danger: true, onClick: doIt }] });
    return;
  }
  doIt();
};

// ------------------------------------------------------------------ lifecycle

if (window.self === window.top) {
session.onChange(kind => {
  if (kind === 'save') {
    if (!session.state || session.locked) return;
    // A save acknowledgement must never replace an activity or erase an input.
    const status = document.querySelector('header .status:not(.day)');
    if (status) status.replaceWith(header().querySelector('.status:not(.day)'));
    document.querySelector('#app > .notices')?.replaceWith(notices());
  } else if (kind === 'authority' || kind === 'restored') {
    if (session.locked || kind === 'restored') {
      activeImport?.cancel();
      document.getElementById('dlg')?.close();
    }
    if (kind === 'restored') ui.view = 'garden';
    render();
  }
});
window.addEventListener('storage', ev => { if (ev.key === null || ev.key?.startsWith(`seedkeepers:${session.profileId}:security-`)) session.refreshSecurity(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { session.pageHide(); sound.suspend(); }
  else { ui.lastActive = Date.now(); sound.wake(); render(); }
});
window.addEventListener('pagehide', () => { activeImport?.cancel(); session.pageHide(); });
window.addEventListener('pointerdown', () => sound.wake(), { once: false, passive: true });
window.addEventListener('keydown', () => sound.wake(), { passive: true });

// Safety net: if the display code ever fails, say so plainly, keep saved progress, and offer a backup.
function crashed(message) {
  if (ui.crash) return;
  ui.crash = String(message || 'Unknown error');
  try { session.flush(); } catch { /* keep going */ }
  const box = h('div', { class: 'notice bad crash', role: 'alert' },
    h('span', {}, 'Something went wrong in the game display. Progress already saved is safe.'),
    h('div', { class: 'row' },
      session.state && !session.locked ? h('button', { type: 'button', onclick: () => ctx.downloadBackup() }, 'Download backup') : null,
      h('button', { type: 'button', onclick: () => location.reload() }, 'Reload the game')));
  document.body.prepend(box);
}
window.addEventListener('error', e => crashed(e.message));
window.addEventListener('unhandledrejection', e => crashed(e.reason && e.reason.message));

async function boot() {
  document.body.insertAdjacentHTML('afterbegin', DEFS);
  render();
  const list = session.list();
  const ok = list.profiles.filter(p => p.status === 'ok' && p.listed);
  if (ok.length === 1 && list.profiles.length === 1 && !ui.autoOpened) { ui.autoOpened = true; await openProfile(ok[0].id); }
  setupServiceWorker();
  storageKept(globalThis.navigator).then(r => { ui.storageKept = r; if (ui.view === 'settings') render(); });
}
boot();
} else {
  // Defense in depth for local previews; production still requires response headers.
  document.body.replaceChildren(h('p', {}, 'Open Seedkeepers directly in its own tab to play.'));
}
