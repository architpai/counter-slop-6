// Flicker as it is drawn: each view twice, the second with the depth of everything nudged a hair (another near plane). A
// pixel that changes has two surfaces fighting over it. Sees what the finder in tools/levels cannot: props, decals, signs.
//   node tests/zfight.check.mjs URL OUTDIR downtown[,arcade]      CS6_PRESETS=low,ultra   exits 1 over CS6_LIMIT (400) pixels a view
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const [url = 'http://localhost:3000', out = '/tmp/cs6-zfight', maps = 'downtown,arcade,outpost,gravehollow'] = process.argv.slice(2);
const presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(','), limit = +(process.env.CS6_LIMIT ?? 400);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let bad = 0;
const lines = await Promise.all(presets.flatMap(preset => maps.split(',').map(async map => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  await page.evaluate(({ preset, map }) => {
    const g = window.__game, click = () => new Event('click');
    g.hud.onUiAction('gfxPreset', preset, click()); g.hud.onUiAction('mainMenu', null, click()); g.hud.onUiAction('pickMap', map, click());
    g.beginSolo(); g.gs.state = 'pause'; g.enemies.clear(); g.ctx.renderer.rig.visible = false; g.dynamic.min = 1;
  }, { preset, map });
  await page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !(r.propsPending ?? false); }, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  const found = await page.evaluate(async () => {
    const g = window.__game, r = g.ctx.renderer, three = r.three, scene = g.ctx.scene, camera = g.ctx.camera.clone(), nav = g.ctx.nav ?? g.ctx.enemies.nav ?? g.enemies.nav;
    const W = 960, H = 540;
    // A target of its own: the canvas has no depth buffer (the game draws into one like this too).
    const Target = r.post.target.constructor, target = new Target(W, H);
    if (!target.depthBuffer) throw new Error('no depth to fight over');
    const nodes = nav.nodes, eyes = [], taken = [];
    // Eyes spread over every floor, a few up high, looking four ways and a little down.
    const { minX, maxX, minZ, maxZ } = g.ctx.level.bounds;
    // Not the tops of the walls round the map: nobody stands there, and a tree there would hold the camera.
    for (const n of nodes) if (n.x > minX + 5 && n.x < maxX - 5 && n.z > minZ + 5 && n.z < maxZ - 5 && taken.every(t => Math.hypot(t.x - n.x, (t.y - n.y) * 3, t.z - n.z) > 13)) { taken.push(n); eyes.push([n.x, n.y + 1.6, n.z]); }
    let skipped = 0;
    const results = [], read = () => { const d = new Uint8Array(W * H * 4); three.readRenderTargetPixels(target, 0, 0, W, H, d); return d; };
    three.shadowMap.autoUpdate = false;
    camera.fov = 80; camera.aspect = W / H;
    const shoot = near => { camera.near = near; camera.updateProjectionMatrix(); three.setRenderTarget(target); three.clear(); three.render(scene, camera); three.setRenderTarget(null); return read(); };
    // The first draws compile and upload what the match had not shown yet.
    camera.position.fromArray(eyes[0]); camera.lookAt(0, 4, 0); camera.updateMatrixWorld(); for (let i = 0; i < 6; i++) { shoot(0.08); shoot(0.0813); await new Promise(requestAnimationFrame); }
    // The frames just waited for were the game's own and asked for new shadows: let these take them.
    shoot(0.08); shoot(0.08);
    for (const eye of eyes) for (let k = 0; k < 4; k++) {
      const yaw = k * Math.PI / 2 + 0.4, tilt = k % 2 ? -0.35 : -0.08;
      camera.position.fromArray(eye); camera.lookAt(eye[0] + Math.sin(yaw), eye[1] + tilt, eye[2] + Math.cos(yaw)); camera.updateMatrixWorld();
      const a = shoot(0.08), b = shoot(0.0813), c = shoot(0.0787), mark = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) { const at = i * 4; const far = q => Math.abs(a[at] - q[at]) + Math.abs(a[at + 1] - q[at + 1]) + Math.abs(a[at + 2] - q[at + 2]); if (far(b) > 24 || far(c) > 24) mark[i] = 1; }
      // Something against the lens is cut by the near plane itself, and moves with it: not a fight.
      const cut = shoot(0.4); let touching = 0;
      for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - cut[i]) + Math.abs(a[i + 1] - cut[i + 1]) + Math.abs(a[i + 2] - cut[i + 2]) > 24) touching++;
      if (touching > 300) { skipped++; continue; }
      let n = 0, su = 0, sv = 0;
      // An edge's rounding changes lone pixels; a fight changes patches.
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!mark[i]) continue; let near = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near += mark[i + dy * W + dx]; if (near >= 4) { n++; su += x; sv += y; } else mark[i] = 0; }
      if (n > 40) results.push({ n, eye: eye.map(v => +v.toFixed(1)), yaw: +yaw.toFixed(2), tilt, at: [Math.round(su / n), Math.round(H - sv / n)] });
    }
    results.sort((p, q) => q.n - p.n);
    // The worst views as pictures, the fighting pixels in red.
    const shots = [];

    for (const v of results.slice(0, 6)) {
      camera.position.fromArray(v.eye); camera.lookAt(v.eye[0] + Math.sin(v.yaw), v.eye[1] + v.tilt, v.eye[2] + Math.cos(v.yaw)); camera.updateMatrixWorld();
      const a = shoot(0.08), b = shoot(0.0813), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const ctx = c2.getContext('2d'), img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, t = ((H - 1 - y) * W + x) * 4; const hit = Math.abs(a[s] - b[s]) + Math.abs(a[s + 1] - b[s + 1]) + Math.abs(a[s + 2] - b[s + 2]) > 24; img.data[t] = hit ? 255 : a[s]; img.data[t + 1] = hit ? 0 : a[s + 1]; img.data[t + 2] = hit ? 40 : a[s + 2]; img.data[t + 3] = 255; }
      ctx.putImageData(img, 0, 0); shots.push(c2.toDataURL('image/png').split(',')[1]);
    }
    return { views: eyes.length * 4 - skipped, skipped, results, shots };
  });
  await Promise.all(found.shots.map((s, i) => writeFile(`${out}/${map}-${preset}-${i}.png`, Buffer.from(s, 'base64'))));
  await page.close();
  const over = found.results.filter(v => v.n > limit).length; bad += over;
  return `${map} ${preset}: ${found.views} views (${found.skipped} skipped: something against the lens), ${found.results.length} with flicker, ${found.results.reduce((s, v) => s + v.n, 0)} pixels, ${over} over ${limit}${errors.length ? ` ERRORS ${errors.join(' | ')}` : ''}\n${found.results.slice(0, 6).map(v => `   ${v.n} px from ${v.eye} yaw ${v.yaw} tilt ${v.tilt}, about ${v.at}`).join('\n')}`;
})));
await browser.close();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
