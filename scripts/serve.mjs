// Tiny static server for previews and tests. Serves dist/ under site.basePath from data/site.json, as GitHub Pages does.
// usage: node scripts/serve.mjs [port]      (default 4173)  ->  http://localhost:4173<basePath>
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
export const PREFIX = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'site.json'), 'utf8')).site.basePath;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

export function startServer(port = 4173) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let p = decodeURIComponent(url.pathname);
      if (p === '/' && PREFIX !== '/') { res.writeHead(302, { Location: PREFIX }); return res.end(); }
      if (!p.startsWith(PREFIX)) return send404(res);
      p = p.slice(PREFIX.length) || 'index.html';
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, p);
      if (!file.startsWith(root)) return send404(res);
      let target = file;
      try { if ((await stat(file)).isDirectory()) target = path.join(file, 'index.html'); } catch { /* falls through */ }
      const body = await readFile(target);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch {
      send404(res);
    }
  });
  async function send404(res) {
    let body = 'Not found';
    try { body = await readFile(path.join(root, '404.html')); } catch { /* ignore */ }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  }
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 4173);
  await startServer(port);
  console.log(`Serving dist/ at http://localhost:${port}${PREFIX}`);
}
