// Real-browser checks of the phase 2 save runtime (Chromium via Playwright).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import assert from 'node:assert/strict';

// Playwright is preinstalled globally in this environment; resolve it the CommonJS way.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = normalize(join(import.meta.dirname, '..', '..'));
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(await readFile(path)); }
  catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/tests/browser/harness.html`;

const results = [];
const check = async (name, f) => { try { await f(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); } };

const browser = await chromium.launch();
const ctx = await browser.newContext();
const open = async () => { const p = await ctx.newPage(); await p.goto(url); await p.waitForFunction(() => window.ready); return p; };
try {
  const a = await open();
  await check('WebCrypto PBKDF2 reproduces the 0427 verifier fixture', async () => {
    assert.equal(await a.evaluate(() => SK.fixture()), 'iED_xe0WEi2bFBEqM8G7uZ7HsFyNGpfD7r4HVDbR7tQ');
  });
  let id;
  await check('new profile saves to real localStorage under Web Locks', async () => {
    const r = await a.evaluate(async () => {
      window.s = SK.make();
      const o = await s.newProfile({ labelPreset: 2, iconPreset: 3 });
      SK.act(s, 'skipTutorial');
      SK.act(s, 'takeStarter', { crop: 1, line: 'recessive' });
      const f = s.flush();
      return { o, f: f.status, id: s.profileId, keys: Object.keys(localStorage).sort() };
    });
    assert.equal(r.o.mode, 'persistent');
    assert.equal(r.f, 'verified');
    id = r.id;
    assert.deepEqual(r.keys, [`seedkeepers:${id}:current`, `seedkeepers:${id}:previous`, `seedkeepers:${id}:session`, 'seedkeepers:profiles']);
  });
  await check('a second tab opens read-only and takes over after the owner saves', async () => {
    const b = await open();
    const ro = await b.evaluate(async id => { window.s = SK.make(); return (await s.openProfile(id)).mode; }, id);
    assert.equal(ro, 'readonly');
    await a.evaluate(() => SK.act(s, 'takeStarter', { crop: 1, line: 'dominant' }));
    const t = await b.evaluate(async () => { const r = await s.requestTakeover(); return { r, mode: s.mode, lots: s.state.lots.length }; });
    assert.equal(t.r.ok, true, JSON.stringify(t.r));
    assert.equal(t.mode, 'persistent');
    assert.equal(t.lots, 2, "owner's unsaved change was saved before hand-over");
    assert.equal(await a.evaluate(() => s.mode), 'readonly');
    await b.close();
  });
  await check('progress survives a page reload', async () => {
    await new Promise(r => setTimeout(r, 100));
    await a.reload();
    await a.waitForFunction(() => window.ready);
    const r = await a.evaluate(async id => {
      window.s = SK.make();
      const list = s.list();
      const o = await s.openProfile(id);
      return { o, lots: s.state.lots.length, listed: list.profiles.map(p => [p.id, p.listed, p.labelPreset]) };
    }, id);
    assert.equal(r.o.mode, 'persistent');
    assert.equal(r.lots, 2);
    assert.deepEqual(r.listed, [[id, true, 2]]);
  });
  await check('PIN protection, export and protected import gate in the browser', async () => {
    const r = await a.evaluate(async () => {
      await s.setPin(s.gesture(), '2468');
      const code = s.exportSaveCode().code;
      const p = s.prepareImport(code);
      const before = s.preview(p.candidate).ok;
      const wrong = (await s.unlockCandidate(p.candidate, '1111')).ok;
      const right = (await s.unlockCandidate(p.candidate, '2468')).ok;
      return { before, wrong, right, after: s.preview(p.candidate).ok, len: code.length };
    });
    assert.deepEqual([r.before, r.wrong, r.right, r.after], [false, false, true, true]);
  });
} finally {
  await browser.close();
  server.close();
}
for (const r of results) console.log(r.join('  '));
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(`browser checks: ${results.length - failed} passed, ${failed} failed (headless desktop Chromium)`);
process.exit(failed ? 1 : 0);
