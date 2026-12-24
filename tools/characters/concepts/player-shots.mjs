// Pictures of the playable characters, for checking them:
//   node tools/characters/concepts/player-shots.mjs <out dir> <hero-respawnedA,player-vanguard|all> [state...]   e.g. range=face,yaw=0 pose=run,yaw=0.6
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [dir, who = 'all', ...states] = process.argv.slice(2);
const page = fileURLToPath(new URL('../.build/concepts/player-concepts.html', import.meta.url));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
let bad = 0;
await Promise.all((states.length ? states : ['yaw=0', 'yaw=0.6', 'yaw=3.5']).map(async (want, i) => {
  const tab = await browser.newPage({ viewport: { width: 1760, height: 4300 }, deviceScaleFactor: 1.5 });
  tab.on('pageerror', e => { bad++; console.log(want, 'error', e.message); });
  tab.on('console', m => { if (m.type() === 'error' || /THREE/.test(m.text())) { bad++; console.log(want, m.text().slice(0, 600)); } });
  await tab.goto(`file://${page}#still=${/still=(\d+)/.exec(want)?.[1] ?? 60}&${want.replaceAll(',', '&')}`);
  await tab.waitForSelector('body[data-ready]', { timeout: 60000 });
  const shots = await tab.evaluate(names => (names === 'all' ? [...window.viewer.figures.keys()] : names.split(',')).filter(n => window.viewer.figures.has(n)).map(n => window.viewer.views.get(n).toDataURL('image/jpeg', 0.93).split(',')[1]), who);
  const files = shots.map((b, k) => { const f = `${dir}/_${i}-${String(k).padStart(2, '0')}.jpg`; writeFileSync(f, Buffer.from(b, 'base64')); return f; });
  execFileSync('magick', [...files, '+append', '-quality', '90', `${dir}/row-${i}.jpg`]);
  execFileSync('rm', files);
}));
await browser.close();
console.log(bad ? `${bad} problems` : 'no errors');
