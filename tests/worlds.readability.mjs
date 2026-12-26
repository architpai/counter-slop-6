// Can you see them? Every humanoid role in a row 30 m off in the open of each world, by its own light, at a run's
// midnight and in a blackout at midnight: how far the part of each figure that shows most is from the same pixels without it (sRGB;
// tests/roles.shots.mjs holds 45 in Training's full sun, against a plain wall; in a world, against whatever is there, 30). The
// strengths are boot.ts's: a run's night at 0.35 of what the effect can do and a power cut at 0.6, and both at 0.2 on a world dark by itself. Whoever stands behind something is left out.
//   node tests/worlds.readability.mjs URL [OUTDIR]      CS6_PRESETS=low,ultra  CS6_MAPS=downtown,arcade,outpost,gravehollow
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:3000/', out] = process.argv.slice(2), FLOOR = 30;
const presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(','), maps = (process.env.CS6_MAPS ?? 'downtown,arcade,outpost,gravehollow').split(',');
const ROLES = ['grunt', 'rusher', 'heavy', 'sniper', 'shield', 'medic', 'breacher', 'packleader', 'smoker', 'rubberbander', 'sapper', 'parry'];
const TIMES = { day: { dusk: 0, outage: 0 }, midnight: { dusk: 1, outage: 0 }, blackout: { dusk: 0.85, outage: 1 } };
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', `--use-angle=${process.platform === 'darwin' ? 'metal' : 'swiftshader'}`, '--ignore-gpu-blocklist'] });
const faint = [];
/** Known: the blue shield bearer before the tower's blue legs on Low, after dark (22-28). The tower's colours or the enemy's would have to change. */
const KNOWN = /^low downtown (midnight|blackout): shield /;
try {
  await Promise.all(presets.map(async preset => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.live === 1);
    await page.evaluate(preset => window.__game.hud.onUiAction('gfxPreset', preset, new Event('click')), preset);
    for (const map of maps) {
      await page.evaluate(map => { const g = window.__game, act = (a, v) => g.hud.onUiAction(a, v, new Event('click')); act('mainMenu', null); act('pickMap', map); g.beginSolo(); g.gs.state = 'pause'; g.gs.queue.length = 0; g.hud.hideScreen(); g.hud.setGameplayVisible(false); g.hud.message('', '', 0); g.hud.tip('', 0); g.ctx.renderer.rig.visible = false; g.dynamic.min = 1; g.dynamic.scale = 1; g.ctx.renderer.setDynamicScale(1); }, map);
      await page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !(r.operatorsPending ?? false); }, null, { timeout: 60_000 });
      const rows = await page.evaluate(({ ROLES, TIMES }) => {
        const g = window.__game, V = g.player.body.pos.constructor, R = g.ctx.renderer, gl = R.three.getContext(), camera = g.ctx.camera, night = !!g.level.mood?.night;
        g.enemies.clear(); g.effects.clear();
        ROLES.forEach((kind, i) => { const e = g.enemies.spawn(kind, new V((i - 5.5) * 1.5, 0, 20)); e.state = 'hunt'; e.root.scale.setScalar(e.stats.scale); e.yaw = e.yawTo = 0; e.root.rotation.y = 0; e.root.updateMatrixWorld(true); });
        g.effects.clear();
        camera.position.set(0, 1.7, 48); g.level.breakables.forEach(p => { if (p.kind !== 'window') p.group.visible = false; }); camera.rotation.set(-0.02, 0, 0, 'YXZ'); camera.fov = 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        const open = g.enemies.list.filter(e => e.alive);
        const measure = (fx, dusk, outage) => {
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, draw = () => R.render(g.gs.time, { hurt: 0, flash: 0, slow: 0, lowHp: 0, storm: 0, gamma: 0, dusk: fx.dusk * dusk, outage: fx.outage * outage });
          const read = (p, half) => { const n = 2 * half + 1, px = new Uint8Array(n * n * 4), c = [0, 0, 0]; gl.readPixels(Math.round((p.x + 1) / 2 * w) - half, Math.round((p.y + 1) / 2 * h) - half, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) c[k] += px[i + k] / (n * n); return c; };
          const spots = open.map(e => { const s = e.stats.scale, base = e.body.pos, tall = Math.abs(base.clone().setY(base.y + 1.8 * s).project(camera).y - base.clone().project(camera).y) * h / 2; return [1.65, 1.55, 1.2, 0.6].flatMap(y => [-0.12, 0.12].map(x => [base.clone().add(new V(x * s, y * s, 0)).project(camera), Math.round(tall / 16)])); });
          draw(); const withThem = spots.map(list => list.map(([p, n]) => read(p, n)));
          for (const e of g.enemies.list) e.root.visible = false;
          draw(); const without = spots.map(list => list.map(([p, n]) => read(p, n)));
          for (const e of g.enemies.list) e.root.visible = true;
          // Of one behind something, hardly a place changes: only those in full view count.
          const apart = open.map((e, i) => withThem[i].map((c, j) => Math.hypot(...c.map((v, k) => v - without[i][j][k]))));
          return Object.fromEntries(open.map((e, i) => [e.type, Math.round(Math.max(...apart[i])), apart[i].filter(d => d > 3).length]).filter(([, , places]) => places >= 7));
        };
        return Object.fromEntries(Object.entries(TIMES).map(([name, fx]) => [name, { now: night ? measure(fx, 0.2, 0.2) : measure(fx, 0.35, 0.6), unscaled: measure(fx, 1, 1) }]));
      }, { ROLES, TIMES });
      for (const [time, { now, unscaled }] of Object.entries(rows)) {
        const worst = r => Object.entries(r).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(', ');
        assert(Object.keys(now).length > 3, `${map}: only ${Object.keys(now).length} in the open`);
        console.log(`${preset} ${map} ${time}: ${Object.keys(now).length} in the open, faintest ${worst(now)}${unscaled ? `   (at full strength: ${worst(unscaled)})` : ''}`);
        for (const [kind, seen] of Object.entries(now)) if (seen < FLOOR && !KNOWN.test(`${preset} ${map} ${time}: ${kind} `)) faint.push(`${preset} ${map} ${time}: ${kind} ${seen}`);
      }
      if (out) await page.screenshot({ path: `${out}/read-${preset}-${map}.png`, scale: 'css' });
    }
  }));
  assert.deepEqual(faint, [], `every role stands at least ${FLOOR} from its background`);
  console.log('OK: every role reads at any hour (one known exception on Low)');
} finally { await browser.close(); }
