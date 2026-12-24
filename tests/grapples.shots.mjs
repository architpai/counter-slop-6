// Pictures of every character's grapple in the game: one's own, in flight and holding, and another player's.
//   node tests/grapples.shots.mjs URL OUTDIR [id...]
// Environment: CS6_PRESETS=low,ultra
// One tab per preset, side by side; a sheet for each view. Fails on a page error.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { HEROES } from '../src/engine/heroes.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:3000/', out = process.argv[3] ?? '/tmp/cs6-grapples', only = process.argv.slice(4);
const presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(','), who = [...HEROES.map(h => h.id), 'operator'].filter(id => !only.length || only.includes(id));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const problems = [];
await Promise.all(presets.map(async preset => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => problems.push(`${preset}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`${preset}: ${m.text().slice(0, 300)}`); });
  await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  await page.evaluate(preset => {
    const g = window.__game;
    g.hud.onUiAction('gfxPreset', preset, new Event('click'));
    g.beginTraining();
    g.gs.state = 'pause'; g.dynamic.min = 1; g.dynamic.scale = 1; g.ctx.renderer.setDynamicScale(1);
    g.enemies.clear(); g.hud.hideScreen(); g.hud.message('', '', 0); g.hud.tip('', 0); g.hud.update(10);
  }, preset);
  await page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !r.operatorsPending && !r.weaponsPending && !(r.propsPending ?? false); }, null, { timeout: 45_000 });
  const views = { flight: [], own: [], other: [], bite: [] };
  for (const id of who) for (const view of Object.keys(views)) {
    const made = await page.evaluate(async ({ id, view, low }) => {
      const g = window.__game, p = g.player, V = p.body.pos.constructor, hero = id === 'operator' ? null : id, camera = g.ctx.camera, frame = () => new Promise(requestAnimationFrame);
      for (const [key, r] of [...g.remotes]) { r.dispose(); g.remotes.delete(key); }
      const line = p.grapple.line, mine = view === 'own' || view === 'flight';
      line.hide(); g.effects.clear(); g.ctx.renderer.rig.visible = mine; g.hud.setGameplayVisible(mine);
      const start = g.level.playerStart;
      if (mine) {
        // The real thing: aimed, thrown, and a second and a half of the swing.
        p.reset(new V(start.x, start.y, -14)); p.hero = hero; line.wear(hero); p.yaw = 0; p.pitch = 0;
        const pressed = g.input.pressed, step = () => p.update(1 / 60);
        for (let i = 0; i < 40; i++) step();
        p.pitch = 0.16; step();
        g.input.pressed = action => action === 'grapple'; step(); g.input.pressed = pressed;
        if (view === 'flight') { for (let i = 0; i < 4; i++) step(); } else for (let i = 0; i < 40; i++) step();
        const mode = p.grapple.mode;
        g.hud.update(1 / 60);
        for (let i = 0; i < 3; i++) await frame();
        return mode === (view === 'flight' ? 'fly' : 'on') ? 1 : NaN;
      }
      const peer = g.addPeer('peer', hero, 2);
      // Their own model in: the detailed one, or on Low the flat one.
      for (let i = 0; hero && i < 600 && !(low ? peer.root.getObjectByName('torso-skin') : g.ctx.renderer.operators.hero(hero)); i++) await frame();
      const at = new V(start.x - 3, start.y, -26);
      let t = 100;
      const end = new V(start.x + 3, start.y + 3.4, -30.5), side = g.world.raycast(new V(at.x, at.y + 1.3, at.z), end.clone().sub(new V(at.x, at.y + 1.3, at.z)).normalize(), 40);
      const to = side ? side.point.clone().addScaledVector(side.normal, 0.12) : end;
      for (let i = 0; i < 80; i++) {
        t += 1 / 60; const turn = -Math.PI / 2;
        if (i % 3 === 0) peer.push([at.x, at.y, at.z, turn, 0.3, 0, 64 | 16 | 128, 100, 0, 0, 0, to.x, to.y, to.z], t);
        peer.update(1 / 60, t); if (peer._tag) peer._tag.visible = false;
      }
      if (view === 'bite') { camera.position.copy(to).add(new V(-1.1, 0.3, 2.2)); camera.fov = 40; camera.lookAt(to); }
      else { camera.position.set((at.x + to.x) / 2 + 1, at.y + 1.8, -19); camera.fov = 45; camera.lookAt((at.x + to.x) / 2, at.y + 1.9, -28); }
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      for (let i = 0; i < 3; i++) { t += 1 / 60; peer.update(1 / 60, t); await frame(); }
      return at.distanceTo(to);
    }, { id, view, low: preset === 'low' });
    if (!Number.isFinite(made)) problems.push(`${preset} ${id} ${view}: no wall`);
    views[view].push([id, (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
  }
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 100 } });
  for (const [view, shots] of Object.entries(views)) {
    await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(3,1fr);font:16px sans-serif">${shots.map(([id, data]) => `<div style="position:relative"><img src="data:image/jpeg;base64,${data}" style="width:100%;display:block"><b style="position:absolute;left:6px;bottom:6px;background:#000;color:#fff;padding:2px 6px">${id}</b></div>`).join('')}`);
    await sheet.screenshot({ path: `${out}/${preset}-${view}.png`, fullPage: true });
  }
}));
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
console.log('no problems');
