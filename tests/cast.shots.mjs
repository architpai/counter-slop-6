// Every enemy close up in the game, on Training's floor: a sheet per preset, for looking at the models as the player meets them.
//   node tests/cast.shots.mjs URL OUTDIR [stand|walk|attack|back] [kind,kind]
// Environment: CS6_PRESETS=low,ultra  CS6_NIGHT=1
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4200/', out = '/tmp/cs6-cast', pose = 'stand', only = ''] = process.argv.slice(2);
const presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(',');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', `--use-angle=${process.platform === 'darwin' ? 'metal' : 'swiftshader'}`, '--ignore-gpu-blocklist'] });
let bad = 0;
await Promise.all(presets.map(async preset => {
  const page = await browser.newPage({ viewport: { width: 520, height: 640 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { bad++; console.log(preset, e.message); });
  page.on('console', m => { if (m.type() === 'warning' && /operators|tactical/.test(m.text()) || m.type() === 'error' && !/favicon|404/.test(m.text())) { bad++; console.log(preset, m.text().slice(0, 300)); } });
  await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  await page.evaluate(({ preset, night }) => {
    const g = window.__game;
    g.hud.onUiAction('gfxPreset', preset, new Event('click'));
    g.beginTraining();
    g.gs.state = 'pause';
    g.dynamic.min = 1; g.dynamic.scale = 1; g.ctx.renderer.setDynamicScale(1);
    if (night) g.ctx.renderer.setTimeOfDay?.(0);
  }, { preset, night: !!process.env.CS6_NIGHT });
  await page.waitForFunction(() => {
    const r = window.__game.ctx.renderer;
    return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !r.weaponsPending && !r.operatorsPending && !(r.propsPending ?? false);
  }, null, { timeout: 90_000 });
  const kinds = only ? only.split(',') : ['grunt', 'rusher', 'heavy', 'sniper', 'bomber', 'shield', 'flyer', 'medic', 'breacher', 'carrier', 'turret', 'packleader', 'smoker', 'rubberbander', 'sapper', 'parry', 'boss', 'hitbox', 'lagspike', 'aimbot', 'ragequit', 'moderator'];
  const files = [];
  for (const kind of kinds) {
    await page.evaluate(({ kind, pose }) => {
      const g = window.__game, V = g.player.body.pos.constructor, floor = g.level.playerStart.y;
      g.enemies.clear(); g.effects.clear();
      g.hud.hideScreen(); g.hud.setGameplayVisible(false); g.ctx.renderer.rig.visible = false;
      const e = g.enemies.spawn(kind, new V(0, floor, 10)), s = e.stats.scale;
      e.state = 'hunt'; e.age = 3; e.root.scale.setScalar(s);
      const turn = pose === 'back' ? Math.PI + 0.5 : 0.5;
      e.yaw = e.yawTo = turn; e.root.rotation.y = turn;
      // Posed by the game's own step: held still by `_mirrorStep`, which animates an enemy from what it is told.
      const dt = 1 / 60, vel = new V(pose === 'walk' ? Math.sin(turn) * 3 : 0, 0, pose === 'walk' ? Math.cos(turn) * 3 : 0), at = e.body.pos.clone();
      for (let i = 0; i < 55; i++) {
        const t = performance.now() / 1000;
        e.age += dt; e.snapOld = { p: at.clone().addScaledVector(vel, i * dt), yaw: turn, t: t - 0.1 }; e.snapNew = { p: e.snapOld.p.clone(), yaw: turn, t: t };
        if (pose === 'attack') {
          e.aimAmt = 1;
          if (e.stats.weapon === 'blade' && kind !== 'parry') e.attackT = 0.25;
          if (kind === 'bomber') e.fuseT = 0.4;
          if (kind === 'parry') e.guardT = 1;
          if (kind === 'aimbot') e.weakT = 1;
          if (kind === 'moderator') e.yankableT = 1;
          if (kind === 'boss') e.bossAttack = { kind: 'stomp', t: 0.55, fired: false };
        }
        if (i === 54) for (const s of [e.snapOld, e.snapNew]) s.p.copy(at);
        g.enemies._mirrorStep(e, dt);
      }
      e.root.updateMatrixWorld(true);
      const flying = e.stats.flying, tall = (e.stats.kind === 'blob' ? 1.75 : flying ? 1.7 : 2.15) * s, camera = g.ctx.camera;
      camera.fov = 30; const far = tall * 1.12 / (2 * Math.tan(camera.fov * Math.PI / 360));
      const mid = floor + tall * (flying ? 0.38 : 0.49);
      camera.position.set(0, mid + 0.12 * tall, 10 + far); camera.lookAt(0, mid, 10); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      g.hud.message('', '', 0); g.hud.tip('', 0); g.hud.update(10);
    }, { kind, pose });
    await page.evaluate(() => new Promise(r => { let n = 6; const f = () => (--n ? requestAnimationFrame(f) : r()); f(); }));
    const file = `${out}/${preset}-${pose}-${kind}.png`;
    await page.screenshot({ path: file }); files.push(file);
  }
  execFileSync('montage', [...files.flatMap((f, i) => ['-label', kinds[i], f]), '-tile', '8x', '-geometry', '240x296+2+2', '-quality', '88', `${out}/${preset}-${pose}.jpg`]);
  await page.close();
}));
await browser.close();
await writeFile(`${out}/done.txt`, String(bad));
console.log(bad ? `${bad} problems` : 'no errors');
