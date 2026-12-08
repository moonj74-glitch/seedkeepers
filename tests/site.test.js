import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { startServer } from './browser/server.mjs';

test('test server is loopback-only, restricted, and survives malformed request paths', async () => {
  const s = await startServer({ root: join(import.meta.dirname, '..'), allow: p => p === 'tests/browser/harness.html'
    || /^site\/js\/(core|runtime|save)\/[a-z0-9-]+\.js$/.test(p) });
  try {
    assert.equal(s.server.address().address, '127.0.0.1');
    for (const path of ['package.json', '.git/config', 'site/js/%2e%2e/../../package.json', 'site/js/%5c..%5cpackage.json']) {
      assert.notEqual((await fetch(s.url + path)).status, 200, path);
    }
    assert.equal((await fetch(s.url + '%')).status, 400);
    const good = await fetch(s.url + 'tests/browser/harness.html');
    assert.equal(good.status, 200);
    assert.equal(good.headers.get('x-frame-options'), 'DENY');
    assert.match(good.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal((await fetch(s.url + 'site/js/runtime/session.js')).status, 200);
  } finally { await s.close(); }
});

const SITE = join(import.meta.dirname, '..', 'site');
async function walk(dir) {
  const out = [];
  for (const n of await readdir(dir)) { const p = join(dir, n); if ((await stat(p)).isDirectory()) out.push(...await walk(p)); else out.push(p); }
  return out;
}

test('the offline file list matches the site exactly (run npm run build after edits)', async () => {
  const sw = await readFile(join(SITE, 'sw.js'), 'utf8');
  const listed = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1]);
  const actual = (await walk(SITE)).map(p => relative(SITE, p).split('\\').join('/')).filter(f => f !== 'sw.js' && f !== '_headers').sort();
  assert.deepEqual(listed.filter(f => f !== './').sort(), actual);
  const pkg = JSON.parse(await readFile(join(SITE, '..', 'package.json'), 'utf8'));
  assert.ok(sw.includes(`const VERSION = '${pkg.version}-`), 'service worker version follows package.json');
});

test('every site file uses relative paths and no external network resources', async () => {
  for (const file of await walk(SITE)) {
    if (!/\.(html|css|js|webmanifest|svg)$/.test(file)) continue;
    const text = await readFile(file, 'utf8');
    const urls = (text.match(/https?:\/\/[^\s"'`)<>]+/g) || []).filter(u => u !== 'http://www.w3.org/2000/svg');
    assert.deepEqual(urls, [], `${relative(SITE, file)} references external URLs`);
    assert.doesNotMatch(text, /(src|href)="\//, `${relative(SITE, file)} uses a root-absolute path`);
    assert.doesNotMatch(text, /import\s[^;]*from\s+['"]\//, `${relative(SITE, file)} imports from an absolute path`);
  }
});

test('no tracking, analytics or remote calls in game code', async () => {
  for (const file of await walk(join(SITE, 'js'))) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|getUserMedia|analytics/i, relative(SITE, file));
  }
});

test('on phones, every text field is at least 16px so iPhone Safari does not zoom in on focus', async () => {
  const css = await readFile(join(SITE, 'styles.css'), 'utf8');
  const rule = css.match(/@media \(max-width: 640px\) \{ (textarea[^{]*)\{ font-size: max\(16px, 1rem\); \} \}/);
  assert.ok(rule, 'phone font-size rule present');
  for (const sel of ['textarea', 'input[type=text]', 'input[type=password]', 'input[type=number]', 'select']) assert.ok(rule[1].includes(sel), sel);
});
