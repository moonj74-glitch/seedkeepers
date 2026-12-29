// End-to-end checks of the playable game in real headless Chromium (Playwright).
// Usage: node tests/browser/e2e.browser.mjs [filter]
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from './server.mjs';
import { playFullGame } from '../bot.js';
import { encodeSave } from '../../site/js/save/savecode.js';
import { isRipe, getPlant } from '../../site/js/core/engine.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = join(import.meta.dirname, '..', '..', 'site');
const filter = process.argv[2] || '';
const tmp = await mkdtemp(join(tmpdir(), 'sk-e2e-'));

// ---------------------------------------------------------------- fixtures from real engine play
const fixtures = {};
{
  let r4 = null, r5 = null, end = null, ripe = null, ripeBean = null;
  playFullGame(20261025, s => {
    if (!ripeBean) {
      const k = s.plots.findIndex(pl => pl && (() => { const p = getPlant(s, pl.plantId); return p.crop === 2 && isRipe(pl, p); })());
      if (k >= 0 && s.lots.length < 110) ripeBean = { s: structuredClone(s), k };
    }
    if (!ripe && (s.tutorial === 'complete' || s.tutorial === 'skipped') && s.plots.filter(pl => {
      if (!pl || !pl.pollination || pl.pollination.tutorial) return false;
      const p = getPlant(s, pl.plantId);
      return p.crop === 1 && isRipe(pl, p);
    }).length >= 2) ripe = structuredClone(s);
    if (!r4 && s.requests[3].status === 'available' && s.requests[3].attempt && s.requests[3].attempt.eligible && s.requests[3].attempt.observed > 0) r4 = structuredClone(s);
    if (!r5 && s.requests[4].status === 'available' && s.waterUsed === 0) {
      const k = s.plots.findIndex(pl => {
        if (!pl || !pl.pollination || pl.pollination.ticks !== 0) return false;
        const p = s.plants.find(x => x.id === pl.plantId);
        const m = s.plants.find(x => x.id === p.motherId);
        return p.crop === 3 && p.origin === 'bred' && m && m.observed && (m.look === 'light') === (p.genotype[0] === 1) && !isRipe(pl, p);
      });
      if (k >= 0) r5 = structuredClone(s);
    }
    end = s;
  });
  fixtures.r4 = join(tmp, 'r4.txt'); await writeFile(fixtures.r4, encodeSave(r4));
  fixtures.r5 = join(tmp, 'r5.txt'); await writeFile(fixtures.r5, encodeSave(r5));
  fixtures.end = join(tmp, 'end.txt'); await writeFile(fixtures.end, encodeSave(end));
  fixtures.ripe = join(tmp, 'ripe.txt'); await writeFile(fixtures.ripe, encodeSave(ripe));
  fixtures.ripeBean = join(tmp, 'ripe-bean.txt'); fixtures.ripeBeanPlot = ripeBean.k; await writeFile(fixtures.ripeBean, encodeSave(ripeBean.s));
  fixtures.garbage = join(tmp, 'garbage.txt'); await writeFile(fixtures.garbage, 'hello, this is not a save');
  const code = encodeSave(r4);
  const k = 40;
  fixtures.tampered = join(tmp, 'tampered.txt'); await writeFile(fixtures.tampered, code.slice(0, k) + (code[k] === 'A' ? 'B' : 'A') + code.slice(k + 1));
}

// ---------------------------------------------------------------- runner
const results = [];
const browser = await chromium.launch();
async function check(name, f) {
  if (filter && !name.includes(filter)) return;
  const t0 = Date.now();
  try { await f(); results.push(['PASS', name, `${Date.now() - t0}ms`]); }
  catch (e) { results.push(['FAIL', name, e.message.split('\n').slice(0, 6).join(' | ')]); }
}

async function context(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, acceptDownloads: true, ...opts });
  ctx.setDefaultTimeout(10000);
  ctx.errors = [];
  ctx.on('page', p => { p.on('pageerror', e => ctx.errors.push(e.message)); });
  return ctx;
}
async function openPage(ctx, url) {
  const page = await ctx.newPage();
  page.on('pageerror', e => ctx.errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector('main#main');
  return page;
}
const btn = (page, name, exact = false) => page.getByRole('button', { name, exact });
async function newProfile(page) {
  await btn(page, 'New profile').click();
  await btn(page, 'Start playing').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor();
  await dialogClose(page); // Skip the welcome conversation
}
// Closes queued dialogs one after another; returns their titles in order.
async function closeDialogs(page) {
  const titles = [];
  for (let k = 0; k < 12; k++) {
    await page.waitForTimeout(80);
    if (!await page.locator('dialog[open]').count()) break;
    titles.push(await page.locator('dialog[open] h2').first().textContent());
    await dialogClose(page);
  }
  return titles;
}
async function dialogClose(page) { await page.locator('dialog[open] .dlg-actions button.ghost').click(); }
async function skipGuide(page) {
  await btn(page, 'Skip the guide').click();
  await page.getByRole('dialog', { name: 'Off you go' }).waitFor();
  await dialogClose(page);
  await page.getByRole('dialog').getByText('Story card: Teosinte').waitFor(); // opens after skip too
  await dialogClose(page);
}
async function state(page) { return page.evaluate(() => globalThis.__seedkeepers.session.state); }
async function restoreFile(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await btn(page, 'Restore backup from file').click();
  await (await chooser).setFiles(file);
}
async function noErrors(ctx) { assert.deepEqual(ctx.errors, [], 'no page errors'); }

const srv = await startServer({ root: SITE });

await check('tutorial through the interface reproduces the guided result and opens the story', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await btn(page, 'Start the guide').click();
  // use the plot panel for the first step, the guide button for the second
  await page.locator('[data-key="plot-1"]').click();
  await btn(page, 'Collect pollen', true).click();
  await btn(page, /Put Field pollen on the Sweet ear/).click();
  assert.equal((await state(page)).tutorial, 'f1');
  await btn(page, 'Next morning').first().click();
  await btn(page, 'Next morning').first().click();
  await btn(page, /Harvest the Sweet ear/).click();
  await page.getByRole('dialog').getByText('48 kernels: 48 smooth').waitFor();
  await dialogClose(page);
  const guide = await page.locator('#guide-text').textContent();
  assert.match(guide, /selected draw/, 'guided example labeled before the reveal');
  await btn(page, 'Plant three F1 kernels').click();
  for (let k = 0; k < 5; k++) await btn(page, 'Next morning').first().click();
  await btn(page, 'Harvest all ready').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByText('It was hiding!').waitFor();
  const text = await dlg.textContent();
  for (const n of ['11 wrinkled', '13 wrinkled', '9 wrinkled', '33 of these 144', '22.92%']) assert.ok(text.includes(n), n);
  await dialogClose(page);
  await page.getByRole('dialog', { name: 'What the guide showed' }).waitFor();
  await dialogClose(page);
  await page.getByRole('dialog').getByText('Story card: Teosinte').waitFor();
  assert.match(await page.getByRole('dialog').textContent(), /review required/);
  await dialogClose(page);
  await page.getByRole('dialog', { name: 'The bean shelf is open' }).waitFor(); // beans unlock with the wrinkled kernels
  await dialogClose(page);
  const s = await state(page);
  assert.equal(s.tutorial, 'complete');
  assert.equal(s.morning, 7);
  assert.ok(s.lots.every(l => l.revealed), 'reveal acknowledged');
  await btn(page, /^Requests/).click();
  await page.getByText('Cornmeal for the food bank').waitFor();
  // Request 1 and 3 through the donation dialog
  await btn(page, 'Donate kernels').first().click();
  const inputs = page.locator('dialog[open] input[type=number]');
  await inputs.first().fill('12');
  await page.locator('dialog[open]').getByRole('button', { name: 'Donate', exact: true }).click();
  await page.getByRole('dialog', { name: 'Request finished: Cornmeal for the food bank' }).waitFor();
  await closeDialogs(page);
  await btn(page, 'Donate kernels').first().click();
  const w = page.locator('dialog[open] input[type=number]');
  let left = 10;
  for (let k = 0; k < await w.count() && left > 0; k++) {
    const max = Number(await w.nth(k).getAttribute('max'));
    const n = Math.min(max, left);
    await w.nth(k).fill(String(n));
    left -= n;
  }
  await page.locator('dialog[open]').getByRole('button', { name: 'Donate', exact: true }).click();
  await page.getByRole('dialog', { name: 'Request finished: Harvest festival' }).waitFor();
  await closeDialogs(page);
  const s2 = await state(page);
  assert.equal(s2.requests[0].status, 'complete');
  assert.equal(s2.requests[2].status, 'complete');
  await noErrors(ctx);
  await ctx.close();
});

await check('first cross: parents named, prediction offered and compared, second experiment invited (desktop and phone)', async () => {
  for (const opts of [{}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]) {
    const phone = !!opts.isMobile;
    const ctx = await context(opts);
    const page = await openPage(ctx, srv.url);
    const press = l => (phone ? l.tap() : l.click());
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await press(btn(page, 'New profile'));
    await press(btn(page, 'Start playing'));
    await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor(); // don't race its opening
    await closeDialogs(page); // the welcome conversation (v0.1.2)
    await press(btn(page, 'Start the guide'));
    const guide = page.locator('#guide-text');
    assert.match(await guide.textContent(), /Sweet corn with wrinkled kernels \(su\/su\).*mother.*Field corn with smooth kernels \(Su\/Su\).*father/);
    await press(btn(page, /Collect pollen from the Field corn/));
    await press(btn(page, /Put Field pollen on the Sweet ear/));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'guide', 'focus moves to the guide, not lost');
    assert.match(await guide.textContent(), /Before the ear ripens, predict/);
    const group = page.getByRole('group', { name: 'Predict the kernels on the Sweet ear' });
    assert.equal(await group.getByRole('button').count(), 4);
    assert.equal(await page.locator('fieldset legend', { hasText: 'Predict the offspring' }).count(), 0, 'one set of prediction buttons during the guide');
    await press(group.getByRole('button', { name: 'All wrinkled' }));
    assert.equal(await group.getByRole('button', { name: 'All wrinkled' }).getAttribute('aria-pressed'), 'true');
    assert.match(await guide.textContent(), /Your prediction: all wrinkled/);
    await page.waitForFunction(() => document.getElementById('live').textContent === 'Your prediction: all wrinkled.');
    assert.ok(await overflow() <= 1, 'no horizontal scroll with prediction buttons');
    await press(btn(page, 'Next morning').first());
    await press(btn(page, 'Next morning').first());
    await press(btn(page, /Harvest the Sweet ear/));
    const dlg = page.getByRole('dialog', { name: 'Harvest reveal: your first cross' });
    await dlg.waitFor();
    const reveal = await dlg.textContent();
    for (const want of ['You predicted all wrinkled; the ear shows all smooth.', "Kernels don't simply copy their mother", 'What each kernel inherited', 'So every kernel is Su/su.',
      'smooth is dominant and wrinkled is recessive', 'about half of these kernels to be wrinkled']) assert.ok(reveal.includes(want), want);
    if (phone) await page.screenshot({ path: join(tmp, 'phone-reveal.png') });
    await press(page.locator('dialog[open] .dlg-actions button.ghost'));
    await press(btn(page, 'Plant three F1 kernels'));
    const f2 = page.getByRole('group', { name: 'Predict the kernels on the F1 ears' });
    await press(f2.getByRole('button', { name: 'All smooth' }));
    const s = await state(page);
    assert.deepEqual(s.plots.slice(0, 3).map(p => p.prediction), ['allDominant', 'allDominant', 'allDominant']);
    for (let k = 0; k < 5; k++) await press(btn(page, 'Next morning').first());
    await press(btn(page, 'Harvest all ready').first());
    const fin = page.getByRole('dialog', { name: 'Guided harvest reveal' });
    await fin.getByText('It was hiding!').waitFor();
    const text = await fin.textContent();
    for (const want of ['You predicted all smooth; the ears show some of each.', 'A smooth plant can carry a hidden su1', '(1/2 × 1/2)',
      'Try next: does a smooth plant hide su1?', "This is Ellie's bet, request 2."]) assert.ok(text.includes(want), want);
    assert.equal(await fin.getByText(/^You predicted/).count(), 1, 'the shared prediction is compared once');
    assert.ok(await overflow() <= 1, 'no horizontal scroll in the reveal');
    await press(page.locator('dialog[open] .dlg-actions button.ghost'));
    for (const title of ['What the guide showed', 'Story card: Teosinte', 'The bean shelf is open']) {
      const dlg = page.locator('dialog[open]');
      await dlg.waitFor();
      assert.equal(await dlg.locator('h2').textContent(), title);
      await dialogClose(page);
    }
    const card = page.locator('details.next-experiment');
    assert.equal(await card.getAttribute('open'), '');
    assert.match(await card.textContent(), /bag the ear.*self-pollination.*test cross/);
    assert.ok(await overflow() <= 1, 'no horizontal scroll with the next-experiment card');
    // A later cross: the panel names both parents and offers the prediction.
    await press(page.locator('[data-key="plot-4"]'));
    await press(page.locator('[data-key^="plant-4-"]').first());
    for (let d = 0; d < 3; d++) {
      if (d === 2) await press(btn(page, 'Bag the ear', true));
      await press(btn(page, 'Water all'));
      await press(btn(page, 'Next morning', true).first());
    }
    await press(btn(page, 'Collect pollen', true));
    const donors = page.getByRole('heading', { name: 'Choose the father' }).locator('..');
    assert.match(await donors.textContent(), /is the mother: its ear will grow the seeds.*own pollen makes a self-pollination/);
    await press(btn(page, /Pollinate with Corn/));
    const fs = page.locator('fieldset', { has: page.locator('legend', { hasText: 'Predict the offspring' }) });
    assert.match(await fs.textContent(), /Mother: Corn \d+ \(smooth; .*\)\. Father: the same plant \(self-pollinated\)\..*"Not sure" is a fine answer/);
    assert.ok(await overflow() <= 1, 'no horizontal scroll in the prediction panel');
    await noErrors(ctx);
    await ctx.close();
  }
});

await check('skip path: starters, planting, water, mornings, harvest all, through the interface', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await btn(page, 'Plant', true).first().click();
  await btn(page, 'Garden', true).click();
  await page.locator('[data-key="plot-0"]').click();
  for (let d = 0; d < 5; d++) {
    await btn(page, 'Water all').click();
    await btn(page, 'Next morning').click();
  }
  await btn(page, /Harvest all ready \(1\)/).click();
  await page.getByRole('dialog').getByText(/48 kernels/).waitFor();
  await dialogClose(page);
  const s = await state(page);
  assert.equal(s.harvests[0], 1);
  assert.equal(s.plots[0], null);
  await noErrors(ctx);
  await ctx.close();
});

await check('download backup, clear browser data, restore from file, reload', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Sweet starter packet/).click();
  await btn(page, 'Settings', true).click();
  const dl = page.waitForEvent('download');
  await btn(page, 'Download save backup').click();
  const download = await dl;
  assert.match(download.suggestedFilename(), /^Seedkeepers backup .+\.txt$/);
  const file = join(tmp, 'download.txt');
  await download.saveAs(file);
  const before = await state(page);
  assert.ok((await readFile(file, 'utf8')).startsWith('SKSAVE1.'));
  await ctx.close();
  // fresh context = cleared browser data
  const ctx2 = await context();
  const p2 = await openPage(ctx2, srv.url);
  assert.equal(await p2.evaluate(() => localStorage.length), 0);
  await restoreFile(p2, file);
  await p2.getByRole('dialog').getByText(/morning 0/).waitFor();
  await btn(p2, 'Restore as a new profile').click();
  await p2.getByRole('navigation', { name: 'Sections' }).waitFor();
  const after = await state(p2);
  assert.deepEqual(after, before, 'restored state is identical');
  await p2.reload();
  await p2.getByRole('navigation', { name: 'Sections' }).waitFor();
  assert.deepEqual(await state(p2), before, 'survives reload');
  await noErrors(ctx2);
  await ctx2.close();
});

await check('malformed and tampered backups are refused and change nothing', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  for (const f of [fixtures.garbage, fixtures.tampered]) {
    await restoreFile(page, f);
    const d = page.getByRole('dialog');
    await d.getByText("This backup can't be used").waitFor();
    assert.match(await d.textContent(), /Nothing was changed/);
    await dialogClose(page);
  }
  await btn(page, 'Paste a Save Code').click();
  await page.locator('#paste-code').fill('SKSAVE1.abc');
  await btn(page, 'Continue').click();
  await page.getByRole('dialog').getByText("This backup can't be used").waitFor();
  await dialogClose(page);
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'no profile created');
  await noErrors(ctx);
  await ctx.close();
});

await check('returning player: reopening a garden says what is ready to harvest', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.ripe);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('dialog', { name: 'Restore this backup?' }).waitFor({ state: 'hidden' });
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await page.waitForFunction(() => globalThis.__seedkeepers.session.mode === 'persistent');
  const s = await state(page);
  await page.reload();
  await page.waitForSelector('main#main');
  const toast = page.locator('#toasts .toast', { hasText: 'Welcome back' });
  await toast.waitFor();
  const text = await toast.textContent();
  assert.match(text, new RegExp(`Morning ${s.morning}: \\d+ ready to harvest`));
  assert.equal((await state(page)).morning, s.morning, 'reopening changes nothing');
  await noErrors(ctx);
  await ctx.close();
});

await check('later progression: answer Lupe (request 4) from a restored mid-game save', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.r4);
  await btn(page, 'Restore as a new profile').click();
  await btn(page, /^Requests/).click();
  await btn(page, 'Give your answer').click();
  const s = await state(page);
  const a = s.requests[3].attempt;
  const right = a.recessives > 0 ? 'It carries the recessive allele' : "We can't tell yet";
  const wrong = a.recessives > 0 ? "We can't tell yet" : 'It carries the recessive allele';
  const help = await page.locator('dialog[open]').textContent();
  if (a.recessives > 0) assert.match(help, /must carry one/);
  else assert.match(help, /more (test-cross|selfed) offspring/, 'says how far it is to strong evidence');
  await page.locator('dialog[open]').getByRole('button', { name: wrong }).click();
  assert.equal((await state(page)).requests[3].status, 'available', 'inaccurate answer refused');
  await page.locator('dialog[open]').getByRole('button', { name: right }).click();
  await page.getByRole('dialog').getByText('Request finished').waitFor();
  assert.equal((await state(page)).requests[3].status, 'complete');
  await noErrors(ctx);
  await ctx.close();
});

await check('later progression: squash surprise completes through Next morning', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.r5);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  const titles = [];
  let reveal = '';
  for (let k = 0; k < 2 && (await state(page)).requests[4].status !== 'complete'; k++) {
    titles.push(...await closeDialogs(page));
    if (await btn(page, 'Water all').isEnabled()) await btn(page, 'Water all').click();
    await btn(page, 'Next morning').click();
    const d = page.getByRole('dialog', { name: /traits? (is|are) showing/i });
    if (await d.count()) reveal += await d.textContent();
  }
  const s = await state(page);
  assert.equal(s.requests[4].status, 'complete');
  titles.push(...await closeDialogs(page));
  assert.ok(titles.includes('Request finished: Squash surprise'), titles.join(' | '));
  // The child's own fruit is revealed with its mother beside it in words.
  assert.match(reveal, /Different from its mother, Squash \d+ \((dark|light) fruit\)!/);
  assert.match(reveal, /(Dark|Light) young fruit\./);
  await btn(page, /^Requests/).click();
  await page.getByText(/grew dark young fruit|grew light young fruit|The food bank gets squash/).first().waitFor();
  const page5 = await page.locator('figure.notebook').textContent();
  const p = s.requests[4].proof;
  assert.match(page5, new RegExp(`Ellie's notebook: Squash surprise ★Mother: Squash ${p.motherId}, ${p.motherLook} fruit\\.Her seedling: Squash ${p.plantId}, ${p.childLook} fruit\\.`));
  await noErrors(ctx);
  await ctx.close();
});

await check('finished game: Library shows nine pages and three draft story cards', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.end);
  await btn(page, 'Restore as a new profile').click();
  await btn(page, 'Library', true).click();
  assert.equal(await page.locator('article.page.locked').count(), 0);
  assert.equal(await page.locator('article.page').count(), 12);
  assert.equal(await page.locator('.library-progress').textContent(), '9 of 9 pages found: every page is open.');
  await page.getByRole('heading', { name: 'Squash · 3 of 3' }).waitFor();
  await btn(page, 'Read: George Washington Carver').click();
  assert.match(await page.getByRole('dialog').textContent(), /Draft story card: review required/);
  await dialogClose(page);
  await btn(page, /^Requests/).click();
  await page.getByText('All five requests are finished. Your garden is still yours to explore.').waitFor();
  await noErrors(ctx);
  await ctx.close();
});

await check('finished game: Try another question picks a crop, lists clues and test results, and suggests a next question', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.end);
  await btn(page, 'Restore as a new profile').click();
  const card = page.locator('.question-board');
  await card.getByText('Try another question').waitFor();
  assert.ok((await card.textContent()).includes("Does a smooth corn plant hide a wrinkled (su1) copy?"));
  await card.locator('[data-key="question-2"]').click();
  const text = await page.locator('.question-board').textContent();
  assert.ok(text.includes("Does a bean that keeps growing hide a stops-in-flowers (fin) copy?"));
  assert.match(text, /What your tests showed/);
  assert.match(text, /Next (question|step): /);
  assert.equal(await page.locator('[data-key="question-2"]').getAttribute('aria-pressed'), 'true');
  await noErrors(ctx);
  await ctx.close();
});

await check('damaged save: set aside and recovered from an earlier copy through the interface', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await page.waitForTimeout(1200);
  await btn(page, /Sweet starter packet/).click();
  await page.waitForTimeout(1200);
  const id = await page.evaluate(() => globalThis.__seedkeepers.session.profileId);
  await page.evaluate(() => globalThis.__seedkeepers.session.close());
  const earlierMorningKey = await page.evaluate(id => JSON.parse(localStorage.getItem(`seedkeepers:${id}:previous`)).localRevision, id);
  await page.evaluate(id => localStorage.setItem(`seedkeepers:${id}:current`, '{"damaged":true}'), id);
  await page.reload();
  await page.getByText("This profile's latest save can't be read.").waitFor();
  await btn(page, 'See recovery options').click();
  await btn(page, /Restore the earlier copy/).click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  assert.equal(await page.evaluate(id => localStorage.getItem(`seedkeepers:${id}:broken`), id), '{"damaged":true}', 'damaged copy kept');
  const restoredRev = await page.evaluate(() => globalThis.__seedkeepers.session.localRevision);
  assert.ok(restoredRev > earlierMorningKey, 'restored copy saved as a newer revision');
  assert.equal(await page.evaluate(id => localStorage.getItem(`seedkeepers:${id}:current`).includes('damaged'), id), false);
  await noErrors(ctx);
  await ctx.close();
});

await check('story: the welcome conversation steps line by line with expressions, and replays from the Library', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await btn(page, 'New profile').click();
  await btn(page, 'Start playing').click();
  const dlg = page.getByRole('dialog', { name: 'Welcome to the seed library garden' });
  await dlg.waitFor();
  const seen = [];
  for (let k = 0; k < 10; k++) {
    seen.push(await dlg.locator('.scene-name').textContent());
    assert.ok(await dlg.locator('.scene-who svg[role="img"]').count(), 'portrait shown');
    const next = dlg.getByRole('button', { name: /^(Next|Done)$/ });
    const label = await next.textContent();
    await next.click();
    if (label === 'Done') break;
  }
  assert.deepEqual([...new Set(seen)].sort(), ['Doña Lupe', 'Ellie']);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await btn(page, 'Library', true).click();
  await btn(page, 'Welcome to the seed library garden').click();
  await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor();
  await dialogClose(page);
  await noErrors(ctx);
  await ctx.close();
});

await check('PIN: set, reload to the PIN gate, wrong then right; unchanged backup asks its recorded PIN', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Settings', true).click();
  await btn(page, 'Set a PIN').click();
  await page.locator('#pin-new').fill('2468');
  await page.locator('#pin-new2').fill('2468');
  await btn(page, 'Save PIN').click();
  await page.waitForTimeout(1200);
  const dl = page.waitForEvent('download');
  await btn(page, 'Download save backup').click();
  const file = join(tmp, 'protected.txt');
  await (await dl).saveAs(file);
  await page.reload();
  await page.locator('#gate-pin').waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Sections' }).count(), 0, 'no gameplay before PIN');
  await page.locator('#gate-pin').fill('1111');
  await btn(page, 'Unlock').click();
  await page.getByRole('alert').getByText("That PIN doesn't match.").waitFor();
  await page.locator('#gate-pin').fill('2468');
  await btn(page, 'Unlock').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await ctx.close();
  const ctx2 = await context();
  const p2 = await openPage(ctx2, srv.url);
  await restoreFile(p2, file);
  await p2.locator('#import-pin').fill('0000');
  await btn(p2, 'Open backup').click();
  await p2.getByRole('alert').getByText('Enter the PIN recorded in this backup.').waitFor();
  await p2.locator('#import-pin').fill('2468');
  await btn(p2, 'Open backup').click();
  await p2.getByRole('dialog').getByText(/casual PIN prompt/).waitFor();
  await btn(p2, 'Restore as a new profile').click();
  await p2.getByRole('navigation', { name: 'Sections' }).waitFor();
  assert.equal((await state(p2)).security.kind, 'pin', 'new profile inherits protection');
  await noErrors(ctx2);
  await ctx2.close();
});

await check('storage failure: progress kept in memory, failure shown, backup offered', async () => {
  const ctx = await context();
  await ctx.addInitScript(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (globalThis.__failSaves && k.endsWith(':current')) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
      return orig.call(this, k, v);
    };
  });
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await page.evaluate(() => { globalThis.__failSaves = true; });
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await page.getByText("Your latest progress couldn't be saved here").waitFor({ timeout: 4000 });
  assert.equal((await state(page)).lots.length, 1, 'RAM progress intact');
  await btn(page, 'Download backup').first().waitFor();
  await page.evaluate(() => { globalThis.__failSaves = false; });
  await btn(page, /Sweet starter packet/).click();
  await page.waitForTimeout(1200);
  assert.equal(await page.getByText("Your latest progress couldn't be saved here").count(), 0, 'recovers once saving works');
  await noErrors(ctx);
  await ctx.close();
});

await check('no usable storage: unsaved play with the notice and backup still available', async () => {
  const ctx = await context();
  await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  const page = await openPage(ctx, srv.url);
  await page.getByText("Progress isn't being saved in this browser. You can keep playing and export a backup.").first().waitFor();
  await btn(page, 'Play without saving').click();
  await btn(page, 'Start playing').click();
  await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor();
  await dialogClose(page);
  await skipGuide(page);
  await btn(page, 'Settings', true).click();
  const dl = page.waitForEvent('download');
  await btn(page, 'Download save backup').click();
  assert.match((await dl).suggestedFilename(), /\.txt$/);
  await noErrors(ctx);
  await ctx.close();
});

await check('second tab is read-only until it takes over', async () => {
  const ctx = await context();
  const a = await openPage(ctx, srv.url);
  await newProfile(a);
  await skipGuide(a);
  const b = await openPage(ctx, srv.url);
  await b.locator('.notice').getByText('This profile is open in another tab. This tab is read-only.').waitFor();
  assert.equal(await btn(b, 'Next morning').isDisabled(), true, 'actions disabled');
  await btn(b, 'Use this tab instead').click();
  await b.getByText('This tab is now in control.').first().waitFor();
  assert.equal(await btn(b, 'Next morning').isDisabled(), false);
  await a.locator('.notice').getByText('This profile is open in another tab. This tab is read-only.').waitFor();
  await btn(b, 'Next morning').click();
  assert.equal((await state(b)).morning, 1);
  await noErrors(ctx);
  await ctx.close();
});

await check('stale dialog action is refused and changes nothing', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await page.locator('details.lot-more > summary').first().click(); // rarer lot actions sit behind "More"
  await btn(page, 'Compost', true).click();
  // something else changes the game while the dialog is open (e.g. another input path)
  await page.evaluate(() => { const s = globalThis.__seedkeepers.session; s.dispatch(s.gesture(), { type: 'takeStarter', crop: 1, line: 'recessive' }); });
  await page.locator('dialog[open]').getByRole('button', { name: 'Compost lot' }).click();
  await page.getByText(/out of date\. Nothing was changed\./).first().waitFor();
  assert.equal((await state(page)).lots.length, 2);
  await noErrors(ctx);
  await ctx.close();
});

await check('keyboard: arrow keys move between plots, dialogs close with Escape and focus returns', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await page.locator('[data-key="plot-0"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'plot-1');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'plot-4');
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Plot 5: empty' }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'plot-4', 'focus kept after re-render');
  await page.locator('[data-key="what"]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'What was I doing?' }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'what', 'focus restored to opener');
  await noErrors(ctx);
  await ctx.close();
});

await check('keyboard only: new profile, the whole guide and a finished request with Tab, Enter and Escape', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  const focused = () => page.evaluate(() => { const e = document.activeElement; return e ? `${e.tagName} ${(e.getAttribute('aria-label') || e.textContent || '').trim()}` : ''; });
  // Presses Tab until the focused control's name matches, then Enter. Fails if it can't be reached.
  async function press(re) {
    for (let k = 0; k < 150; k++) {
      await page.keyboard.press('Tab');
      if (re.test((await focused()).replace(/^\w+ /, ''))) { await page.keyboard.press('Enter'); return; }
    }
    throw new Error(`not reachable with Tab: ${re}`);
  }
  async function escapeAll() {
    for (let k = 0; k < 12; k++) {
      await page.waitForTimeout(250);
      if (!await page.locator('dialog[open]').count()) return;
      await page.keyboard.press('Escape');
    }
  }
  await press(/^New profile$/);
  await press(/^Start playing$/);
  await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor();
  await escapeAll();
  await press(/^Start the guide$/);
  await press(/^Collect pollen from the Field corn/);
  await press(/^Put Field pollen on the Sweet ear/);
  for (let k = 0; k < 2; k++) await press(/^Next morning$/);
  await press(/^Harvest the Sweet ear/);
  await page.locator('dialog[open]').waitFor();
  await escapeAll();
  await press(/^Plant three F1 kernels$/);
  for (let k = 0; k < 5; k++) await press(/^Next morning$/);
  await press(/^Harvest all ready/);
  await page.locator('dialog[open]').waitFor();
  await escapeAll();
  const s = await state(page);
  assert.equal(s.tutorial, 'complete');
  assert.equal(s.morning, 7);
  await press(/^Requests/);
  await press(/^Donate kernels$/);
  await page.locator('dialog[open]').waitFor();
  for (let k = 0; k < 30 && !/^INPUT/.test(await focused()); k++) await page.keyboard.press('Tab');
  await page.keyboard.type('12');
  for (let k = 0; k < 30 && !/^BUTTON Donate$/.test(await focused()); k++) await page.keyboard.press('Tab');
  assert.equal(await page.locator('dialog[open] input').first().inputValue(), '12', 'typing replaces the 0 instead of making 120');
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Request finished: Cornmeal for the food bank' }).waitFor();
  await escapeAll();
  assert.equal((await state(page)).requests[0].status, 'complete');
  await noErrors(ctx);
  await ctx.close();
});

await check('accessibility basics: names for every button, labeled images, list view, live announcements', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  for (const tab of ['Garden', 'Seeds', 'Requests', 'Library', 'Help', 'Settings']) {
    await page.locator(`[data-key="tab-${tab.toLowerCase()}"]`).click();
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => !(b.getAttribute('aria-label') || b.textContent).trim()).length);
    assert.equal(unnamed, 0, `${tab}: unnamed buttons`);
    const badSvg = await page.evaluate(() => [...document.querySelectorAll('svg')].filter(s => s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label') && !s.closest('[aria-label]')).length);
    assert.equal(badSvg, 0, `${tab}: unlabeled images`);
    const unlabeled = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea')].filter(el => !el.getAttribute('aria-label') && !(el.id && document.querySelector(`label[for="${el.id}"]`))).length);
    assert.equal(unlabeled, 0, `${tab}: unlabeled inputs`);
    const small = await page.evaluate(() => [...document.querySelectorAll('main button, nav button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44); }).length);
    assert.equal(small, 0, `${tab}: buttons smaller than 44px`);
  }
  await btn(page, 'Garden', true).click();
  await btn(page, 'List view').click();
  await page.getByRole('table').waitFor();
  assert.equal(await page.locator('table.garden-list tbody tr').count(), 9);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await page.waitForTimeout(100);
  assert.ok((await page.locator('#live').textContent()) !== null);
  await noErrors(ctx);
  await ctx.close();
});

await check('phone width at 200% text: no horizontal scrolling; reduced motion and patterns toggle', async () => {
  const ctx = await context({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await btn(page, 'Skip the guide').tap();
  await closeDialogs(page);
  await btn(page, 'Settings', true).tap();
  await page.locator('#set-text').selectOption('200');
  await btn(page, /Reduced motion: off/).tap();
  await btn(page, /Extra patterns for colors: off/).tap();
  assert.equal(await page.evaluate(() => document.documentElement.style.fontSize), '200%');
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('reduced-motion')));
  for (const tab of ['Garden', 'Seeds', 'Requests', 'Library', 'Help', 'Settings']) {
    await page.locator(`[data-key="tab-${tab.toLowerCase()}"]`).tap();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 1, `${tab}: horizontal overflow ${over}px`);
  }
  await btn(page, 'Garden', true).tap();
  await page.locator('[data-key="plot-2"]').tap();
  await page.getByRole('heading', { name: 'Plot 3: empty' }).waitFor();
  await noErrors(ctx);
  await ctx.close();
});

await check('new features: one-tap corn self-pollination, Help page, shelf sorting, next-step card', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await page.getByRole('region', { name: 'Next step' }).waitFor();
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await page.locator('#shelf-sort').selectOption('count');
  await btn(page, 'Plant', true).first().click();
  await btn(page, 'Garden', true).click();
  await page.locator('[data-key="plot-0"]').click();
  await btn(page, 'Water all').click(); await btn(page, 'Next morning').click();
  await btn(page, 'Water all').click(); await btn(page, 'Next morning').click();
  await btn(page, 'Bag the ear', true).click();
  await btn(page, 'Water all').click(); await btn(page, 'Next morning').click();
  await btn(page, 'Self-pollinate this ear').click();
  const pol = (await state(page)).plots[0].pollination;
  assert.equal(pol.mode, 'self');
  assert.equal(pol.testKind, 'self');
  await btn(page, 'Help', true).click();
  await page.getByRole('heading', { name: 'Crossing squash' }).waitFor();
  await page.getByRole('link', { name: 'Words that help' }).click();
  await noErrors(ctx);
  await ctx.close();
});

await check('full shelf: a harvest that does not fit offers compost or cancel and changes nothing', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.ripe);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  // Fill the shelf in memory only (no save is written while the harvest is refused).
  await page.evaluate(() => { const s = globalThis.__seedkeepers.session.state; while (s.lots.length < 120) s.lots.push({ ...structuredClone(s.lots[0]), batchId: 900000 + s.lots.length }); });
  const before = await state(page);
  await btn(page, /^Harvest all ready/).first().click();
  const dlg = page.getByRole('dialog', { name: 'The seed shelf is full' });
  await dlg.waitFor();
  assert.match(await dlg.textContent(), /120 of 120 lots\. Nothing was harvested and nothing was lost/);
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  const after = await state(page);
  assert.deepEqual(after.plots, before.plots, 'ripe plants untouched');
  assert.equal(after.lots.length, 120);
  assert.deepEqual(after.rng, before.rng, 'no random draws used');
  await btn(page, /^Harvest all ready/).first().click();
  await page.getByRole('dialog', { name: 'The seed shelf is full' }).getByRole('button', { name: 'Open Seeds to compost' }).click();
  await page.getByRole('heading', { name: 'Seeds', exact: true }).first().waitFor();
  await noErrors(ctx);
  await ctx.close();
});

await check('later corn harvests list the new seeds, give one next idea, and repeat no lines', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.ripe);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  const s0 = await state(page);
  const seen = s0.plots.filter(pl => pl && s0.plants.find(p => p.id === pl.plantId).observed).length;
  assert.ok(seen > 0);
  assert.equal(await page.locator('.plot .flag-look').count(), seen, 'every plant whose trait has shown names it in words');
  assert.match(await page.locator('.plot .flag-look').first().textContent(), /^(● smooth|✱ wrinkled)$/);
  assert.match(await btn(page, /^Harvest all ready/).first().getAttribute('class'), /primary/, 'ripe plants make harvesting the main action');
  assert.doesNotMatch(await btn(page, 'Next morning').first().getAttribute('class') || '', /primary/);
  await btn(page, /^Harvest all ready/).first().click();
  const dlg = page.getByRole('dialog', { name: 'Harvest reveal' });
  await dlg.waitFor();
  const text = await dlg.textContent();
  assert.ok((text.match(/Your new seeds/g) || []).length >= 2, 'each corn ear lists its new seeds');
  assert.match(text, /kernels · batch \d+ \(\d+\): (Known|Odds|Could be)/);
  assert.equal((text.match(/Next idea: /g) || []).length, 1, 'one next idea for the whole reveal');
  assert.doesNotMatch(text, /\?\./, 'no doubled punctuation');
  const last = await dlg.locator('.stack > p').last().textContent();
  const parts = last.split(/(?<=[.?!]) /);
  assert.equal(parts.length, new Set(parts).size, 'no repeated event lines');
  await noErrors(ctx);
  await ctx.close();
});

await check('phone tab bar: fixed at the bottom, six labelled sections, wrapped buttons again at 200% text', async () => {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  const nav = page.getByRole('navigation', { name: 'Sections' });
  assert.equal(await nav.evaluate(n => getComputedStyle(n).position), 'fixed');
  const box = await nav.boundingBox();
  assert.ok(Math.abs(box.y + box.height - 844) <= 1, 'sits on the bottom edge');
  const buttons = nav.getByRole('button');
  assert.equal(await buttons.count(), 6);
  for (const b of await buttons.all()) assert.ok((await b.boundingBox()).height >= 44, 'at least 44px tall');
  assert.equal(await nav.getByRole('button', { name: /^Requests \(\d+\)$/ }).count(), 1, 'the open-request count is in the name');
  await nav.getByRole('button', { name: 'Seeds' }).tap();
  assert.equal(await nav.getByRole('button', { name: 'Seeds' }).getAttribute('aria-current'), 'page');
  await page.evaluate(() => { const s = globalThis.__seedkeepers.session.state; s.profile.settings.text = 200; });
  await nav.getByRole('button', { name: 'Settings' }).tap();
  assert.equal(await page.getByRole('navigation', { name: 'Sections' }).evaluate(n => getComputedStyle(n).position), 'static');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, 'no horizontal scroll');
  await noErrors(ctx);
  await ctx.close();
});

await check('phone tab bar text meets WCAG AA in light and dark themes', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme });
    const page = await openPage(ctx, srv.url);
    await newProfile(page);
    for (const tab of ['Garden', 'Seeds']) {
      await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: tab }).tap();
      const worst = await page.locator('nav.tabs').evaluate(n => {
        const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
        const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/^rgba\(.*,\s*0\)$|transparent/.test(c)) return c; } return 'rgb(255, 255, 255)'; };
        let min = 99, at = '';
        for (const el of n.querySelectorAll('.tab-label, .tab-count')) {
          const a = lum(rgb(getComputedStyle(el).color)), b = lum(rgb(bgOf(el)));
          const r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (r < min) { min = r; at = el.textContent; }
        }
        return [min, at];
      });
      assert.ok(worst[0] >= 4.5, `${colorScheme} ${tab}: "${worst[1]}" contrast ${worst[0].toFixed(2)}`);
    }
    await noErrors(ctx);
    await ctx.close();
  }
});

await check('living art: plants sway and characters blink and breathe; all of it stops under reduced motion', async () => {
  const running = page => page.evaluate(() => [...new Set(document.getAnimations().map(a => a.animationName))].sort());
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.r4);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  assert.ok((await running(page)).includes('sway'), 'plants sway in the garden');
  await btn(page, 'Library', true).click();
  await btn(page, 'Welcome to the seed library garden').click();
  await page.getByRole('dialog', { name: 'Welcome to the seed library garden' }).waitFor();
  const names = await running(page);
  for (const want of ['blink', 'breathe', 'drift']) assert.ok(names.includes(want), `${want} runs in a conversation (${names})`);
  await dialogClose(page);
  await btn(page, 'Settings', true).click();
  await btn(page, /Reduced motion: off/).click();
  await btn(page, 'Garden', true).click();
  assert.deepEqual(await running(page), [], 'the in-game setting stops every animation');
  await noErrors(ctx);
  await ctx.close();
  const ctx2 = await context({ reducedMotion: 'reduce' });
  const page2 = await openPage(ctx2, srv.url);
  await newProfile(page2);
  assert.deepEqual(await running(page2), [], 'the device setting stops every animation');
  await ctx2.close();
});

await check('keyboard: after planting from the plot panel, focus stays in the panel', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Field starter packet/).click();
  await btn(page, 'Garden', true).click();
  await page.locator('[data-key="plot-6"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('#plot-panel [data-key^="plant-6-"]').first().focus();
  await page.keyboard.press('Enter');
  assert.ok((await state(page)).plots[6], 'planted');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'plot-panel');
  await noErrors(ctx);
  await ctx.close();
});

await check('Punnett boxes show each look; watering drops play once; a run of mornings leaves at most two notices', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await skipGuide(page);
  await btn(page, 'Seeds', true).click();
  await btn(page, /Sweet starter packet/).click();
  await btn(page, /Field starter packet/).click();
  await btn(page, 'Garden', true).click();
  for (const [plot, look] of [[0, 'wrinkled'], [1, 'smooth']]) {
    await page.locator(`[data-key="plot-${plot}"]`).click();
    await page.locator(`[data-key^="plant-${plot}-"][data-key$="-${look}"]`).first().click();
  }
  await btn(page, 'Water all').click();
  assert.equal(await page.locator('.plots .splash').count(), 2, 'both newly watered plots get falling drops');
  await page.locator('[data-key="plot-4"]').click();
  assert.equal(await page.locator('.plots .splash').count(), 0, 'the drops play once');
  for (let d = 0; d < 3; d++) {
    if (d === 2) { await page.locator('[data-key="plot-0"]').click(); await btn(page, 'Bag the ear', true).click(); }
    if (d > 0) await btn(page, 'Water all').click();
    await btn(page, 'Next morning', true).first().click();
    await closeDialogs(page);
  }
  assert.ok(await page.locator('#toasts .toast').count() <= 2, 'at most two notices at once');
  await page.locator('#toasts .toast').last().click();
  await page.locator('[data-key="plot-1"]').click();
  await btn(page, 'Collect pollen', true).click();
  await page.locator('[data-key="plot-0"]').click();
  const table = page.getByRole('table', { name: 'Punnett square' });
  assert.deepEqual(await table.locator('td').allInnerTexts(), Array(4).fill('Su/su\n● smooth'));
  assert.match(await table.locator('xpath=..').innerText(), /Every offspring will be Su\/su: smooth kernel\./);
  await noErrors(ctx);
  await ctx.close();
});

await check('finished-request conversations celebrate with confetti, hidden under reduced motion', async () => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const ctx = await context({ reducedMotion });
    const page = await openPage(ctx, srv.url);
    await restoreFile(page, fixtures.end);
    await btn(page, 'Restore as a new profile').click();
    await page.getByRole('navigation', { name: 'Sections' }).waitFor();
    await closeDialogs(page);
    await btn(page, 'Library', true).click();
    await btn(page, 'Cornmeal for the food bank').click();
    const banner = page.locator('dialog[open] .scene-banner');
    await banner.waitFor();
    assert.equal(await banner.locator('g.confetti').count(), 1);
    assert.equal(await banner.locator('g.confetti').isVisible(), reducedMotion === 'no-preference');
    await dialogClose(page);
    await btn(page, 'Welcome to the seed library garden').click();
    assert.equal(await page.locator('dialog[open] g.confetti').count(), 0, 'ordinary conversations have none');
    await noErrors(ctx);
    await ctx.close();
  }
});

await check('family tree: cards with trait badges, readable sentences, no page errors', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.end);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  await btn(page, 'Seeds', true).click();
  const bred = page.locator('.card.lot').filter({ hasText: /open-pollinated|×/ });
  await bred.first().locator('details.lot-more > summary').click();
  await bred.first().getByRole('button', { name: 'Family tree' }).click();
  const dlg = page.getByRole('dialog', { name: 'Family tree' });
  await dlg.waitFor();
  assert.ok(await dlg.locator('.tree-card').count() >= 3, 'the lot and both parents are cards');
  assert.equal(await dlg.locator('.tree-badge').count(), await dlg.locator('.tree-card').count(), 'every card has a badge');
  const text = await dlg.innerText();
  assert.match(text, /Mother: /);
  assert.doesNotMatch(text, /\. (smooth|wrinkled|indeterminate|determinate|dark|light) /, 'each sentence starts with a capital');
  await noErrors(ctx);
  await ctx.close();
});

await check('Help page: illustrated step lists for each crop, with written steps and decorative art', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await newProfile(page);
  await btn(page, 'Help', true).click();
  for (const [title, n] of [['Crossing corn', 4], ['Crossing beans', 2], ['Crossing squash', 3]]) {
    const list = page.getByRole('list', { name: `${title}, step by step` });
    assert.equal(await list.getByRole('listitem').count(), n, title);
    assert.equal(await list.locator('svg[aria-hidden="true"]').count(), n, `${title}: drawings are decorative`);
    for (const t of await list.locator('p').allInnerTexts()) assert.ok(t.length > 20, 'each step is written out');
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1);
  await noErrors(ctx);
  await ctx.close();
});

await check('seed shelf on a phone: rarer lot actions behind More; focus returns after the family tree', async () => {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.r4);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Seeds' }).tap();
  const lot = page.locator('.card.lot').first();
  const row = lot.locator('.row').first();
  const tops = await row.evaluate(r => [...r.children].filter(c => !(c.tagName === 'DETAILS' && c.open)).map(c => Math.round(c.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1, `plot picker, Plant and More share one line (${tops})`);
  const star = lot.getByRole('button', { name: /^Favorite: / });
  assert.equal(await star.getAttribute('aria-pressed'), 'false');
  await star.tap();
  assert.equal(await page.locator('.card.lot').first().getByRole('button', { name: /^Favorite: / }).getAttribute('aria-pressed'), 'true', 'the star is a toggle');
  assert.equal(await lot.getByRole('button', { name: 'Compost' }).count(), 0, 'Compost is not shown until More is opened');
  const more = page.locator('.card.lot').first().locator('details.lot-more > summary');
  assert.ok((await more.boundingBox()).height >= 44, 'More is a 44px target');
  await more.tap();
  const card = page.locator('.card.lot').first();
  for (const n of ['Share Seed Code', 'Family tree', 'Compost']) assert.equal(await card.getByRole('button', { name: n, exact: true }).count(), 1, n);
  await card.getByRole('button', { name: 'Family tree' }).tap();
  await page.getByRole('dialog', { name: 'Family tree' }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Family tree', 'focus returns to the button that opened it');
  assert.equal(await card.locator('details.lot-more').getAttribute('open'), '', 'More stays open');
  await noErrors(ctx);
  await ctx.close();
});

await check('bean harvest reveal shows the seeds themselves, all alike', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.ripeBean);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await closeDialogs(page);
  await page.locator(`[data-key="plot-${fixtures.ripeBeanPlot}"]`).click();
  await btn(page, /^Harvest/).first().click();
  const seeds = page.locator('dialog[open] .kernels').first();
  assert.match(await seeds.getAttribute('aria-label'), /^\d+ bean seeds, all alike$/);
  const n = Number((await seeds.getAttribute('aria-label')).split(' ')[0]);
  assert.equal(await seeds.locator('g.kernel').count(), n, 'one drawing per seed');
  await noErrors(ctx);
  await ctx.close();
});

await check('monkey test: 400 random clicks across every screen cause no page errors', async () => {
  const ctx = await context();
  const page = await openPage(ctx, srv.url);
  await restoreFile(page, fixtures.r4);
  await btn(page, 'Restore as a new profile').click();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  let x = 12345;
  const rnd = n => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
  const skip = /Download|Share|Copy|Restore|Paste|Switch profile|Set a PIN|Change PIN|Remove PIN|Update|Reload|Read/;
  for (let k = 0; k < 400; k++) {
    if (await page.locator('dialog[open]').count()) {
      const opts = page.locator('dialog[open] button:not([disabled])');
      const n = await opts.count();
      const b = opts.nth(rnd(n));
      const label = (await b.textContent()) || '';
      if (skip.test(label)) await page.locator('dialog[open] .dlg-actions button.ghost').click();
      else await b.click({ timeout: 2000 }).catch(() => {});
      continue;
    }
    const all = page.locator('#app button:not([disabled])');
    const n = await all.count();
    const b = all.nth(rnd(n));
    const label = (await b.textContent()) || '';
    if (skip.test(label)) continue;
    await b.click({ timeout: 2000 }).catch(() => {});
  }
  const s = await state(page);
  const { validateState } = await import('../../site/js/save/validate.js');
  validateState(s);
  await noErrors(ctx);
  await ctx.close();
});

const CONTRAST = () => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = '1'] = m[1].split(',').map(x => x.trim()); return [Number(r), Number(g), Number(b), Number(a)]; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0.5) return c; if (getComputedStyle(e).backgroundImage !== 'none' && e !== document.body) return null; } return parse(getComputedStyle(document.body).backgroundColor); };
  const bad = [];
  for (const el of document.querySelectorAll('#app *')) {
    if (el.closest('svg') || !el.offsetParent) continue;
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!text) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color), bg = bgOf(el);
    if (!fg || !bg) continue;
    const opacity = Number(cs.opacity) * (el.closest('[disabled]') ? 0 : 1);
    if (opacity === 0) continue; // disabled controls are exempt under WCAG 1.4.3
    const [L1, L2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (L1 + 0.05) / (L2 + 0.05);
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) bad.push(`${text.slice(0, 30)} (${ratio.toFixed(2)})`);
  }
  return bad;
};

await check('text contrast meets WCAG AA on every screen, light and dark themes', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const ctx = await context({ colorScheme });
    const page = await openPage(ctx, srv.url);
    await restoreFile(page, fixtures.r4);
    await btn(page, 'Restore as a new profile').click();
    await page.getByRole('navigation', { name: 'Sections' }).waitFor();
    await page.locator('[data-key="plot-0"]').click();
    for (const tab of ['garden', 'seeds', 'requests', 'library', 'help', 'settings']) {
      await page.locator(`[data-key="tab-${tab}"]`).click();
      const bad = await page.evaluate(CONTRAST);
      assert.deepEqual(bad, [], `${colorScheme} ${tab}: low contrast`);
    }
    await ctx.close();
  }
});

await srv.close();

// ---------------------------------------------------------------- offline, subfolder hosting, deferred update
const sub = await startServer({ root: SITE, prefix: '/games/seedkeepers/' });
await check('subfolder hosting, complete offline caching, offline reopen', async () => {
  const ctx = await context();
  const page = await openPage(ctx, sub.url);
  await newProfile(page);
  await skipGuide(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  assert.ok(scope.endsWith('/games/seedkeepers/'), `scope ${scope}`);
  await page.reload();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await btn(page, 'Settings', true).click();
  await page.getByText('Available offline: every game file is stored on this device.').waitFor({ timeout: 10000 });
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  assert.equal((await state(page)).tutorial, 'skipped', 'game reopens offline with saved progress');
  await ctx.setOffline(false);
  await noErrors(ctx);
  await ctx.close();
});

await check('deferred update: waits for the player, then installs and reloads', async () => {
  const ctx = await context();
  const page = await openPage(ctx, sub.url);
  await newProfile(page);
  await skipGuide(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const original = await readFile(join(SITE, 'sw.js'), 'utf8');
  sub.overrides['/games/seedkeepers/sw.js'] = original.replace(/const VERSION = '([^']+)'/, "const VERSION = '$1-next'");
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.getByText('An update is ready. It installs only when you choose.').waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation').length), 1);
  const morning = (await state(page)).morning;
  await btn(page, 'Next morning').click();
  const nav = page.waitForEvent('load');
  await btn(page, 'Update now').click();
  await nav;
  await page.getByRole('navigation', { name: 'Sections' }).waitFor();
  assert.equal((await state(page)).morning, morning + 1, 'progress saved before the update');
  const v = await page.evaluate(() => new Promise(res => { const ch = new MessageChannel(); ch.port1.onmessage = e => res(e.data.version); navigator.serviceWorker.controller.postMessage({ type: 'status' }, [ch.port2]); }));
  assert.match(v, /-next$/);
  delete sub.overrides['/games/seedkeepers/sw.js'];
  await noErrors(ctx);
  await ctx.close();
});
await sub.close();
await browser.close();

for (const r of results) console.log(r.join('  '));
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(`e2e browser checks: ${results.length - failed} passed, ${failed} failed (headless desktop Chromium; touch/phone runs are emulation)`);
process.exit(failed ? 1 : 0);
