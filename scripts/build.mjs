// Regenerates site/sw.js (file list + content-hash version) and the PNG icons.
// Usage: node scripts/build.mjs [--icons]
//        node scripts/build.mjs --edition garden [--out dir]
//   Writes a separate copy of the game (default dist/garden-beta) with the garden edition switched on: no
//   characters, scenes or story cards (held for review). site/ itself is never changed by --edition.
import { readFile, writeFile, readdir, stat, rm, cp } from 'node:fs/promises';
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

if (process.argv[1] && import.meta.filename === process.argv[1] && process.argv.includes('--icons')) {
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

// Writes dir/sw.js: the offline file list and a version that changes whenever any file changes.
export async function writeServiceWorker(dir, label = '') {
  const files = (await walk(dir)).map(p => relative(dir, p).split('\\').join('/'))
    .filter(f => f !== 'sw.js' && f !== '_headers' && !f.endsWith('.DS_Store')).sort();
  const hash = createHash('sha256');
  for (const f of files) { hash.update(f); hash.update(await readFile(join(dir, f))); }
  const version = `${pkg.version}${label}-${hash.digest('hex').slice(0, 12)}`;
  const list = ['./', ...files];
  const template = await readFile(join(root, 'scripts', 'sw-template.js'), 'utf8');
  await writeFile(join(dir, 'sw.js'), template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list, null, 2)));
  return { version, entries: list.length };
}

// A built copy of site/ with another edition switched on. Fails rather than ship a copy whose switch didn't change.
export async function buildEdition(edition, out) {
  if (edition !== 'garden') throw new Error(`Unknown edition "${edition}". Known: garden.`);
  await rm(out, { recursive: true, force: true });
  await cp(site, out, { recursive: true, filter: src => !src.endsWith('.DS_Store') });
  const file = join(out, 'js', 'edition.js');
  const src = await readFile(file, 'utf8');
  const line = "export const EDITION = 'full';";
  if (!src.includes(line)) throw new Error('edition.js no longer has the expected EDITION line');
  await writeFile(file, src.replace(line, `export const EDITION = '${edition}';`));
  return writeServiceWorker(out, `-${edition}`);
}

const arg = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const edition = arg('--edition');
  if (edition) {
    const out = arg('--out') || join(root, 'dist', `${edition}-beta`);
    const r = await buildEdition(edition, out);
    console.log(`${edition} edition in ${relative(root, out) || out}: sw.js version ${r.version}, ${r.entries} cached entries`);
  } else {
    const r = await writeServiceWorker(site);
    console.log(`sw.js: version ${r.version}, ${r.entries} cached entries`);
  }
}
