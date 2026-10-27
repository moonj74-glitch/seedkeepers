// Static file server for browser tests. Serves site/ at a chosen prefix (e.g. '/' or '/games/seedkeepers/').
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { join, extname, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

export async function startServer({ root, prefix = '/', overrides = {}, allow = () => true } = {}) {
  const base = await realpath(root);
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    res.setHeader('X-Frame-Options', 'DENY');
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (!path.startsWith(prefix)) { res.writeHead(404).end('not found'); return; }
      let rel = path.slice(prefix.length);
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
      if (rel.includes('\\') || rel.split('/').some(s => s === '..' || s.startsWith('.')) || !allow(rel)) { res.writeHead(404).end('not found'); return; }
      const candidate = resolve(join(base, rel));
      if (!candidate.startsWith(base + sep)) { res.writeHead(403).end(); return; }
      if (Object.hasOwn(overrides, path)) { res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain', 'cache-control': 'no-store' }).end(overrides[path]); return; }
      const file = await realpath(candidate);
      if (!file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch (error) { res.writeHead(error instanceof URIError || error instanceof TypeError ? 400 : 404).end('not found'); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}${prefix}`;
    resolve({ url, server, overrides, close: () => new Promise(r => server.close(r)) });
  }));
}
