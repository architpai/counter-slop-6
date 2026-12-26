// The built game and the concept viewers on this machine only, and a file for what gets picked in them:
//   node tools/characters/concepts/serve.mjs [port=4200]
// The viewers send their picks here (`POST /concept-picks`), one JSON line each, so they can be read without a paste:
//   tools/characters/.build/concepts/picks.jsonl
import { appendFileSync, createReadStream, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../perf/serve.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const built = join(root, 'tools/characters/.build/concepts'), port = Number(process.argv[2] ?? 4200);
mkdirSync(built, { recursive: true });
const server = await serve(port, join(root, 'out'));
const [files] = server.listeners('request');
server.removeAllListeners('request');
server.on('request', (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (req.method === 'POST') {
    // Only this server's own pages may write.
    const own = [`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(req.headers.origin ?? '');
    if (path !== '/concept-picks' || !own) { res.writeHead(403).end(); return; }
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 8192) req.destroy(); });
    req.on('end', () => {
      try {
        appendFileSync(join(built, 'picks.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), agent: String(req.headers['user-agent']).slice(0, 200), ...JSON.parse(body) })}\n`);
        res.writeHead(204).end();
      } catch { res.writeHead(400).end(); }
    });
    return;
  }
  // The viewers come from where they are built: a build of the game empties `out/`.
  const page = /^\/((?:enemy|player|ability|grapple)-concepts)(?:\.html)?$/.exec(path);
  if (page) {
    try {
      // The abilities' page is written by hand, not built.
      const file = join(page[1] === 'ability-concepts' ? join(root, 'tools/characters/concepts') : built, `${page[1]}.html`), size = statSync(file).size;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': size, 'cache-control': 'no-store' });
      createReadStream(file).pipe(res);
      return;
    } catch { /* Not built yet: the plain answer. */ }
  }
  files(req, res);
});
console.log(`http://localhost:${port}/ (picks go to ${join(built, 'picks.jsonl')})`);
