// Every Downtown, House and Shibuya staircase must be climbable by walking straight at it, and the eye
// must ease over each step rather than pop. Run against `npm run dev`.
//   node tests/stairs.mjs [url]
import { chromium } from 'playwright';
const cases = [
  // downtown
  ['tower f0', [-6.5, 0, -8.3], -Math.PI / 2, 4],
  ['tower f1', [2.8, 4, -10.3], Math.PI / 2, 8],
  ['A f0', [-27, 0, 21.2], Math.PI / 2, 4],
  ['A f1', [-36.3, 4, 23.2], -Math.PI / 2, 8],
  ['B f0', [26, 0, 21.2], -Math.PI / 2, 4],
  ['B f1', [35.3, 4, 23.2], Math.PI / 2, 8],
  ['B interior', [27.2, 0, 6.5], Math.PI, 6],
  ['highway W', [-48, 0, -24.5], -Math.PI / 2, 7],
  ['house 1->2', [-24.5, 7, -45], -Math.PI / 2, 11],
  ['house 3->2', [10.5, 7, -45], Math.PI / 2, 11],
];
// House is drawn at 1.3x (see house.ts).
const S = 1.3;
const houseCases = [
  ['front stairs', [2, 0, 7.2], 0, 3.6],
  ['back hall', [-5.1, -3.6, 2.5], 0, 0],
  ['front well', [-11.8, -3.6, 6], Math.PI, 0],
  ['driveway', [13.5, -3.6, 7], Math.PI, 0],
].map(([name, pos, yaw, top]) => [name, pos.map(v => v * S), yaw, top * S]);
// Shibuya: the station's three flights, QFRONT's, the JR and Mark City stairs, each fire stair's first flight, the
// river walk's terrace and its east stair.
const shibuyaCases = [
  ['station W', [-12.4, 0.15, 42.3], Math.PI / 2, 7],
  ['station E', [16.4, 0.15, 42.3], -Math.PI / 2, 7],
  ['station 3F', [-20.6, 7, 30.5], -Math.PI / 2, 13.5],
  ['qfront cafe', [-24.6, 0.08, -34.4], -Math.PI / 2, 5],
  ['jr north', [31, 0, -39.4], 0, 7],
  ['mark city', [-29.4, 0.15, 15], Math.PI / 2, 7],
  ['center gai', [-32.8, 0, -46.4], Math.PI / 2, 5.5],
  ['ne block', [26.6, 0, -42.4], Math.PI / 2, 7],
  ['terrace', [2, -3.5, 55.4], 0, 0],
  ['river east', [33.4, -3, 48.5], -Math.PI / 2, 0],
];
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const url = process.argv[2] ?? 'http://localhost:3000/';
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game !== undefined);
await page.waitForTimeout(1000);
await page.click('.screen-button[data-act="start"]');
await page.waitForTimeout(1500);
let failed = false;
async function run(cases) {
for (const [name, pos, yaw, top] of cases) {
  await page.evaluate(([pos, yaw]) => { const g = window.__game; g.enemies.clear(); const p = g.player; p.body.pos.set(...pos); p.body.vel.set(0,0,0); p.yaw = yaw; p.pitch = 0; p.hp = 9999; p.stepOffset = 0; window.__ys = []; }, [pos, yaw]);
  await page.keyboard.down('KeyW');
  await page.evaluate(top => new Promise(r => { const g = window.__game, ys = window.__ys; let n = 0; const tick = () => { ys.push([g.player.body.pos.y, g.player.eye.y]); if (++n < 150 && g.player.body.pos.y < top - 0.01) requestAnimationFrame(tick); else r(); }; requestAnimationFrame(tick); }), top);
  await page.keyboard.up('KeyW');
  const ys = await page.evaluate(() => window.__ys);
  let maxEye = 0; for (let i = 1; i < ys.length; i++) maxEye = Math.max(maxEye, Math.abs(ys[i][1] - ys[i-1][1]));
  const y = Math.max(...ys.map(a => a[0]));
  const ok = y >= top - 0.01 && maxEye < 0.2;
  failed ||= !ok;
  console.log(name.padEnd(12), 'reached y', y.toFixed(2), 'target', top, ok ? 'OK' : 'FAIL', 'max eye dy', maxEye.toFixed(3));
}
}
await run(cases);
await page.evaluate(() => localStorage.setItem('cs6_map', 'house'));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game !== undefined);
await page.waitForTimeout(1000);
await page.click('.screen-button[data-act="start"]');
await page.waitForTimeout(1500);
console.log('-- house');
await run(houseCases);
await page.evaluate(() => localStorage.setItem('cs6_map', 'shibuya'));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game !== undefined);
await page.waitForTimeout(1000);
await page.click('.screen-button[data-act="start"]');
await page.waitForTimeout(1500);
console.log('-- shibuya');
await run(shibuyaCases);
await page.evaluate(() => localStorage.setItem('cs6_map', 'downtown'));
await browser.close();
process.exit(failed ? 1 : 0);
