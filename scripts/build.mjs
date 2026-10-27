// Regenerates site/sw.js (file list + content-hash version) and the PNG icons.
// Usage: node scripts/build.mjs [--icons]
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const root = join(import.meta.dirname, '..');
const site = join(root, 'site');
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

if (process.argv.includes('--icons')) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const svg = await readFile(join(site, 'icons', 'icon.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0">${svg.replace('<svg', `<svg width="${size}" height="${size}"`)}</body></html>`);
    await page.screenshot({ path: join(site, 'icons', `icon-${size}.png`), omitBackground: false });
  }
  await browser.close();
}

const files = (await walk(site)).map(p => relative(site, p).split('\\').join('/'))
  .filter(f => f !== 'sw.js' && f !== '_headers' && !f.endsWith('.DS_Store')).sort();
const hash = createHash('sha256');
for (const f of files) { hash.update(f); hash.update(await readFile(join(site, f))); }
const version = `${pkg.version}-${hash.digest('hex').slice(0, 12)}`;
const list = ['./', ...files];
const template = await readFile(join(root, 'scripts', 'sw-template.js'), 'utf8');
await writeFile(join(site, 'sw.js'), template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list, null, 2)));
console.log(`sw.js: version ${version}, ${list.length} cached entries`);
