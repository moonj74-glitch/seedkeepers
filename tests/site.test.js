import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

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
  assert.match(sw, /const VERSION = '0\.1\.0-[0-9a-f]{12}'/);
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
