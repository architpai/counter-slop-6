// Pictures of a map from set places, for looking at it while it is made, and the picker's preview:
//   node tests/worlds.shots.mjs URL OUTDIR arcade[,outpost]      CS6_PRESETS=low,ultra  CS6_VIEWS=start,over
//   ... CS6_PREVIEW=1 also writes OUTDIR/<map>-preview.png (1920 x 1080, for public/maps/<map>.webp)
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const [url = 'http://localhost:3000', out = '/tmp/cs6-worlds', maps = 'arcade'] = process.argv.slice(2);
/** Eye, and what it looks at. */
const VIEWS = {
  downtown: { start: [[0, 1.6, 44], [0, 6, 0]], over: [[34, 30, 46], [0, 4, -4]], card: [[15, 9, 34], [-6, 7, -4]], west: [[-8, 2, 26], [-34, 6, 10]], east: [[8, 2, 26], [34, 6, 10]], north: [[0, 9, -14], [-8, 8, -46]], roof: [[0, 18, 3], [10, 10, 44]] },
  arcade: { start: [[0, 1.6, 48], [0, 7, 0]], over: [[34, 32, 46], [0, 3, -2]], card: [[14, 6, 30], [-8, 5, 0]], west: [[-12, 2.4, 22], [-38, 5, -4]], east: [[15, 7.8, 22], [40, 3, 0]], north: [[0, 7.7, -10], [-22, 6, -44]], hall: [[0, 1.6, 6], [0, 1.6, -8]] },
  outpost: { start: [[0, 1.6, 48], [0, 5, 0]], over: [[36, 32, 48], [0, 2, -2]], card: [[14, 6, 34], [-8, 4, 2]], west: [[-10, 2.4, 20], [-40, 5, -2]], east: [[10, 7, 22], [38, 3, 0]], north: [[0, 8, -10], [0, 5, -44]], trench: [[0, 1.6, 30], [-20, 2, 30]] },
  gravehollow: { start: [[0, 1.6, 48], [0, 7, 0]], over: [[36, 32, 48], [0, 3, -4]], west: [[-10, 2.4, 22], [-38, 5, 2]], east: [[10, 2.4, 22], [38, 6, 0]], north: [[3, 2.4, -30], [-14, 4, -46]], card: [[-9, 3.2, 30], [6, 6.5, 0]], nave: [[0, 1.6, 10], [0, 4, -16]] },
};
const presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(','), wanted = process.env.CS6_VIEWS?.split(',');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] }), problems = [];
await Promise.all(presets.map(async preset => {
  const page = await browser.newPage({ viewport: process.env.CS6_PREVIEW ? { width: 1920, height: 1080 } : { width: 1280, height: 720 } });
  page.on('pageerror', e => problems.push(`${preset}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`${preset}: ${m.text().slice(0, 200)}`); });
  await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  await page.evaluate(preset => window.__game.hud.onUiAction('gfxPreset', preset, new Event('click')), preset);
  for (const map of maps.split(',')) {
    await page.evaluate(map => {
      const g = window.__game;
      g.hud.onUiAction('mainMenu', null, new Event('click')); g.hud.onUiAction('pickMap', map, new Event('click'));
      g.beginSolo(); g.gs.state = 'pause'; g.enemies.clear(); g.hud.hideScreen(); g.hud.setGameplayVisible(false); g.hud.message('', '', 0); g.hud.tip('', 0); g.ctx.renderer.rig.visible = false;
      g.dynamic.min = 1; g.dynamic.scale = 1; g.ctx.renderer.setDynamicScale(1);
    }, map);
    const built = await page.evaluate(() => window.__game.ctx.level.key);
    if (built !== map) problems.push(`asked for ${map}, got ${built}`);
    await page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !(r.propsPending ?? false); }, null, { timeout: 60_000 }).catch(() => problems.push(`${preset} ${map}: still loading`));
    for (const [name, [eye, to]] of Object.entries(VIEWS[map])) {
      if (wanted && !wanted.includes(name)) continue;
      await page.evaluate(async ({ eye, to }) => {
        const c = window.__game.ctx.camera; c.position.fromArray(eye); c.lookAt(...to); c.fov = 74; c.updateProjectionMatrix(); c.updateMatrixWorld();
        for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
      }, { eye, to });
      await page.screenshot({ path: `${out}/${map}-${preset}-${name}.png` });
      if (process.env.CS6_PREVIEW && name === 'card') await page.screenshot({ path: `${out}/${map}-preview.png` });
    }
  }
}));
await browser.close();
console.log([...new Set(problems)].join('\n') || 'no problems');
