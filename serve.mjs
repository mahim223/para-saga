import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8' };
const port = Number(process.env.PORT || 5300), host = process.env.HOST || '0.0.0.0';

const server = createServer(async (req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
  catch { return res.writeHead(400).end('bad request'); }
  const path = normalize(pathname);
  const target = join(root, path.endsWith(sep) ? join(path, 'index.html') : path);
  if (!target.startsWith(root)) return res.writeHead(403).end();
  try {
    if (!pathname.endsWith('/') && (await stat(target)).isDirectory()) {
      return res.writeHead(308, { location: pathname + '/' + new URL(req.url, 'http://x').search }).end();
    }
    const body = await readFile(target);
    res.writeHead(200, { 'content-type': types[extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    // The standalone archive has no catalogue; the full checkout keeps its home page.
    if (pathname === '/') return res.writeHead(302, { location: './para-saga/' }).end();
    res.writeHead(404).end('not found');
  }
}).listen(port, host, () => console.log(`Para Saga: http://localhost:${server.address().port}/para-saga/ (listening on ${host})`));
