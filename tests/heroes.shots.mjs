// Pictures of the playable characters as other players see them, in the game, beside the plain operator:
//   node tests/heroes.shots.mjs URL OUTDIR [id...]
// Environment: CS6_PRESETS=low,medium,ultra  CS6_POSES=aim,run,back,crouch  CS6_TEAM=2 (1 red, 2 blue)  CS6_RANGE=6.5
// One tab per preset, side by side. Fails on a page error or a character that did not load.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { HEROES } from '../src/engine/heroes.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:3000/', out = process.argv[3] ?? '/tmp/cs6-heroes', only = process.argv.slice(4);
const presets = (process.env.CS6_PRESETS ?? 'low,medium,ultra').split(','), poses = (process.env.CS6_POSES ?? 'aim,run').split(',');
const team = Number(process.env.CS6_TEAM ?? 2), range = Number(process.env.CS6_RANGE ?? 6.5);
const who = [null, ...HEROES.map(h => h.id)].filter(id => !only.length || only.includes(id ?? 'operator'));
const rows = who.length > 6 ? [who.slice(0, 6), who.slice(6)] : [who];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const problems = [];
await Promise.all(presets.map(async preset => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 700 }, deviceScaleFactor: 1.5 });
  page.on('pageerror', e => problems.push(`${preset}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' || /^(character|operators) /.test(m.text())) problems.push(`${preset}: ${m.text().slice(0, 300)}`); });
  await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  await page.evaluate(({ preset }) => {
    const g = window.__game;
    g.hud.onUiAction('gfxPreset', preset, new Event('click'));
    g.beginTraining();
    g.gs.state = 'pause'; g.dynamic.min = 1; g.dynamic.scale = 1; g.ctx.renderer.setDynamicScale(1);
    g.enemies.clear(); g.hud.hideScreen(); g.hud.setGameplayVisible(false); g.ctx.renderer.rig.visible = false;
  }, { preset });
  const settled = () => page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !r.operatorsPending && !(r.propsPending ?? false); }, null, { timeout: 45_000 });
  await settled();
  for (const [n, row] of rows.entries()) for (const pose of poses) {
    await page.evaluate(({ row, team, range }) => {
      const g = window.__game, V = g.player.body.pos.constructor;
      for (const [id, r] of [...g.remotes]) { r.dispose(); g.remotes.delete(id); }
      row.forEach((hero, i) => { g.addPeer(hero ?? 'operator', hero, team).spot = new V((i - (row.length - 1) / 2) * 1.45, g.level.playerStart.y, 33 - range); });
      g.hud.message('', '', 0); g.hud.tip('', 0); g.hud.update(10);
      const camera = g.ctx.camera;
      camera.position.set(0, g.level.playerStart.y + 1.25, 33); camera.rotation.set(-0.03, 0, 0, 'YXZ'); camera.fov = 38; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    }, { row, team, range });
    // Everyone's own model in: the detailed one, or on Low the flat one.
    await page.waitForFunction(low => [...window.__game.remotes.values()].every(r => !r.hero || (low ? !!r.root.getObjectByName('torso-skin') : window.__game.ctx.renderer.operators.hero(r.hero))), preset === 'low', { timeout: 30_000 });
    await page.evaluate(async pose => {
      const g = window.__game, flags = 64 | 16 | (pose === 'crouch' ? 1 : 0) | (pose === 'aim' ? 8 : 0);
      let t = 100;
      for (let i = 0; i < 90; i++) {
        t += 1 / 60;
        for (const r of g.remotes.values()) {
          const v = pose === 'run' ? 5 : 0, turn = pose === 'back' ? 0.5 : Math.PI - (pose === 'aim' ? -0.5 : 0.35);
          r.push([r.spot.x, r.spot.y, r.spot.z, turn, 0, 0, flags, 100, Math.sin(turn) * -v, 0, Math.cos(turn) * -v], t);
          r.body.pos.copy(r.spot);
          r.update(1 / 60, t);
          r.body.pos.copy(r.spot); r.root.position.copy(r.spot);
          if (r._tag) r._tag.visible = false;
        }
        if (i % 6 === 0) await new Promise(requestAnimationFrame);
      }
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    }, pose);
    const bare = await page.evaluate(low => [...window.__game.remotes.values()].filter(r => r.hero && !low && r._figure.rig.armature === null).map(r => r.hero), preset === 'low');
    if (bare.length) problems.push(`${preset} ${pose}: not wearing ${bare.join(', ')}`);
    await page.screenshot({ path: `${out}/${preset}-${pose}-${n}.png` });
  }
}));
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
console.log('no problems');
