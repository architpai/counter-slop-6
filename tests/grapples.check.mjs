// Every character's grapple in a live solo match, thrown, held and let go, as its owner and as another player:
//   node tests/grapples.check.mjs URL
// Environment: CS6_PRESETS=low,ultra  CS6_MAP=downtown
// Fails on a page error, a hook that does not hold, a line left behind, a shader program linked for one (the menu warms
// them all), a frame over STALL_MS, or meshes that pile up.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { HEROES } from '../src/engine/heroes.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:3000/', presets = (process.env.CS6_PRESETS ?? 'low,ultra').split(','), map = process.env.CS6_MAP ?? 'downtown';
const STALL_MS = 100;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let failed = false;
// One after the other: they are timed.
for (const preset of presets) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  try {
    await page.addInitScript(() => localStorage.setItem('cs6_music', '0'));
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.live === 1);
    await page.evaluate(({ preset, map }) => { const g = window.__game; g.hud.onUiAction('gfxPreset', preset, new Event('click')); g.hud.onUiAction('pickMap', map, new Event('click')); }, { preset, map });
    const landed = () => page.waitForFunction(() => { const r = window.__game.ctx.renderer; return !r.skyPending && !r.texturesPending && !r.bakePending && !r.bakeFading && !r.operatorsPending && !r.weaponsPending && !(r.propsPending ?? false); }, null, { timeout: 45_000 });
    await landed(); await page.waitForTimeout(1500);
    await page.click('.screen-button[data-act="start"]');
    await page.waitForFunction(() => window.__game.gs.state === 'play'); await landed(); await page.waitForTimeout(1500);
    const result = await page.evaluate(async who => {
      const g = window.__game, p = g.player, r = g.ctx.renderer, V = p.body.pos.constructor, line = p.grapple.line, out = [];
      const frame = () => new Promise(requestAnimationFrame), programs = () => r.three.info.programs.map(x => x.cacheKey);
      const linked = [];
      // What draws with a program: its mesh, its parents and its material.
      const whose = program => {
        const users = [];
        g.ctx.scene.traverse(n => { for (const m of [n.material ?? []].flat()) if (r.three.properties.get(m).programs?.has(program.cacheKey)) users.push(`${n.parent?.name || n.parent?.type}/${n.name || n.type} ${m.type} ${m.name} ${n.isInstancedMesh ? 'instanced' : ''} #${m.color?.getHexString()} side ${m.side} ${m.transparent ? 'see-through' : 'solid'} shadow ${n.receiveShadow} ${n.geometry.type} ${JSON.stringify(n.geometry.parameters ?? {})} at ${n.position.toArray().map(v => v.toFixed(1))} t ${g.gs.time.toFixed(1)}`); });
        return users.length ? [...new Set(users)].slice(0, 4).join(' | ') : `nothing still in the scene, ${program.name}`;
      };
      g.input.requestLock = () => {}; g.pause = () => {};
      const quiet = () => { p.hp = p.maxHp; g.enemies.clear(); if (g.gs.menu) g.resume(); };
      // A wall to throw at from where the match starts: 10 to 40 m off, above the eye, and one farther.
      const home = p.body.pos.clone();
      let aim = null;
      for (let i = 0; i < 72 && !aim; i++) for (const pitch of [0.35, 0.2, 0.5]) {
        const yaw = i * Math.PI / 36, d = new V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), hit = g.world.raycast(p.eye, d, 75, b => !!b.data.noGrapple);
        if (hit && hit.dist > 12 && hit.dist < 40) { aim = { yaw, pitch }; break; }
      }
      if (!aim) return { problem: 'no wall to throw at' };
      const before = new Set(programs()), geometries = [];
      let last = performance.now(), worst = 0;
      const step = async n => { for (let i = 0; i < n; i++) { await frame(); quiet(); const now = performance.now(); worst = Math.max(worst, now - last); last = now; } };
      await step(30); worst = 0;
      for (const id of who) {
        const hero = id === 'operator' ? null : id;
        g.hud.onUiAction('hero', id, new Event('click'));
        p.reset(home); p.breath = 1; p.yaw = aim.yaw; p.pitch = aim.pitch;
        await step(6); worst = 0;
        const pressed = g.input.pressed; let thrown = false;
        g.input.pressed = action => { if (action === 'grapple' && !thrown) { thrown = true; return true; } return pressed.call(g.input, action); };
        let on = 0, seen = 0;
        for (let i = 0; i < 32; i++) { p.yaw = aim.yaw; p.pitch = aim.pitch; await step(1); if (p.grapple.mode === 'on') on++; if (line.visible) seen++; }
        g.input.pressed = pressed;
        p.detachGrapple(false); await step(16);
        const mine = { on, seen, left: line.visible, worst: Math.round(worst) };
        // The same thrown by somebody else.
        worst = 0;
        const peer = g.addPeer('peer', hero, 2), at = p.body.pos.clone().add(new V(-Math.sin(aim.yaw) * 4, 0, -Math.cos(aim.yaw) * 4)), to = at.clone().add(new V(3, 8, -3));
        // Solo steps nobody else, so this does.
        const both = async () => { await step(1); peer.update(1 / 60, g.gs.time); };
        for (let i = 0; i < 6; i++) await both(); worst = 0;
        const push = flags => peer.push([at.x, at.y, at.z, 0, 0, 0, 64 | 16 | flags, 100, 0, 0, 0, ...(flags ? [to.x, to.y, to.z] : [])], g.gs.time);
        for (let i = 0; i < 18; i++) { if (i % 3 === 0) push(128); await both(); }
        const held = peer._line.holds; for (let i = 0; i < 16; i++) { if (i % 3 === 0) push(0); await both(); }
        const theirs = { held, left: peer._line.visible, worst: Math.round(worst) };
        peer.dispose(); g.remotes.delete('peer');
        geometries.push(r.three.info.memory.geometries);
        for (const x of r.three.info.programs) if (!before.has(x.cacheKey)) { before.add(x.cacheKey); linked.push(`${id}: ${whose(x)}`); }
        out.push({ id, mine, theirs });
      }
      const roots = []; g.ctx.scene.traverse(n => { if (n.name === 'grapple') roots.push(n); });
      return { out, linked, lines: roots.length, geometries };
    }, [...HEROES.map(h => h.id), 'operator', 'lostking', 'handheld']);
    assert.ok(!result.problem, result.problem);
    console.log(`${preset}: longest frame ${Math.max(...result.out.map(x => x.mine.worst))} ms thrown, ${Math.max(...result.out.map(x => x.theirs.worst))} ms seen; programs linked ${result.linked.length}; geometries ${result.geometries.join(' ')}`, ...result.linked);
    for (const { id, mine, theirs } of result.out) {
      assert.ok(mine.on > 5 && mine.seen > 20, `${id}: its hook did not hold (${JSON.stringify(mine)})`);
      assert.ok(!mine.left && !theirs.left, `${id}: a line was left behind`);
      assert.ok(theirs.held, `${id}: another player's hook did not land`);
      assert.ok(Math.max(mine.worst, theirs.worst) < STALL_MS, `${id}: a ${Math.max(mine.worst, theirs.worst)} ms frame`);
    }
    assert.deepEqual(result.linked, [], 'a grapple linked a program in the match');
    assert.equal(result.lines, 1, 'only the player\'s own line is left');
    // Everyone's shapes are made once: the two thrown again add none.
    assert.ok(result.geometries.at(-1) <= result.geometries.at(-3) + 2, `meshes pile up: ${result.geometries.join(' ')}`);
    assert.deepEqual(errors, []);
  } catch (error) { failed = true; console.log(`FAIL ${preset}: ${error.message}`, errors.slice(0, 5)); }
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
console.log('PASS: twelve grapples thrown, held and let go in a match, as their owner and as another player');
