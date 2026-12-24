// Run after npm run build. Exercise the renderer lifecycle and a real physics step.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../perf/serve.mjs';

const server = await serve(0);
const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => {
    localStorage.setItem('cs6_map', 'downtown');
    localStorage.setItem('cs6_music', '0');
    localStorage.setItem('cs6_gfx', JSON.stringify({ v: 1, preset: 'low', custom: null, fpsCounter: false, auto: null }));
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.waitForFunction(() => window.__game);
  await page.locator('[data-act="start"]').click();
  const read = () => page.evaluate(() => {
    const { level, ctx, world } = window.__game;
    const glass = level.breakables.filter(p => p.kind === 'window' && p.alive);
    return [level.key, glass.length, world.boxes.filter(b => b.data.breakable?.kind === 'window').length,
      ctx.scene.children.filter(o => o.name === 'Window glass').length,
      ctx.scene.children.filter(o => o.name === 'Local weather' && o.visible).length];
  });
  assert.deepEqual(await read(), ['downtown',6,6,1,0]);
  await page.keyboard.down('KeyW');
  await page.evaluate(() => {
    const g = window.__game;
    const pane = window.pane = g.level.breakables.find(p => p.kind === 'window'), alongX = pane.box.max.x - pane.box.min.x > pane.box.max.z - pane.box.min.z;
    window.beforeWindowBreak = g.level;
    g.gs.spawnT = 100;
    // Run at it square on, from whichever side has room to stand.
    g.player.yaw = alongX ? 0 : Math.PI / 2;
    g.player.body.pos.set(pane.pos.x + (alongX ? 0 : 0.39), pane.box.min.y + 0.025, pane.pos.z + (alongX ? 0.39 : 0));
    g.player.body.vel.set(alongX ? 0 : -9, 0, alongX ? -9 : 0);
  });
  await page.waitForFunction(() => !window.pane.alive);
  await page.keyboard.up('KeyW');
  assert.deepEqual(await read(), ['downtown',5,5,1,0]);
  await page.evaluate(() => {
    const g = window.__game;
    g.jumpToWave(1);
    g.hud.onUiAction('gfxPreset', 'high', new Event('click'));
  });
  await page.waitForFunction(() => window.__game.ctx.scene.getObjectByName('Local weather')?.visible);
  assert.deepEqual(await read(), ['downtown',6,6,1,1]);
  assert.equal(await page.evaluate(() => window.beforeWindowBreak === window.__game.level), true);
  for (const [key, count] of [['arcade',0], ['outpost',0], ['gravehollow',0], ['downtown',6]]) {
    await page.evaluate(map => {
      const g = window.__game;
      g.hud.onUiAction('pickMap', map, new Event('click'));
      g.jumpToWave(2);
    }, key);
    await page.waitForFunction(map => window.__game.level.key === map && window.__game.gs.time > 0.2, key);
    assert.deepEqual(await read(), [key,count,count,count ? 1 : 0,1]);
  }
  // The first boss opens every shutter. The same boss on the next circuit calls the lift.
  const phaseTwo = wave => page.evaluate(wave => {
    const g = window.__game;
    g.jumpToWave(wave);
    g.gs.spawnT = 100;
    const boss = g.enemies.spawn('boss', g.level.playerStart.clone().set(0,0,-20));
    boss.hp = boss.maxHp / 2;
    return g.ctx.scene.getObjectByName('Freight lift').position.y;
  }, wave);
  await phaseTwo(5);
  await page.waitForFunction(() => {
    const panels = window.__game.world.boxes.filter(b => b.data.tag === 'shutter');
    return panels.length === 2 && panels.every(b => b.min.y > 2.5);
  });
  const bottom = await phaseTwo(35);
  await page.waitForFunction(y => window.__game.ctx.scene.getObjectByName('Freight lift').position.y > y + 0.5, bottom);
  await page.evaluate(() => {
    const g = window.__game;
    g.jumpToWave(1);
    g.gs.spawnT = 100;
    g.player.pitch = -1.43;
  });
  await page.waitForFunction(() => window.__game.ctx.scene.getObjectByName('First person legs')?.visible);
  await page.keyboard.down('ControlLeft');
  await page.waitForFunction(() => window.__game.player.crouching);
  await page.keyboard.up('ControlLeft');
  await page.evaluate(() => { window.__game.player.pitch = 0; });
  await page.waitForFunction(() => !window.__game.ctx.scene.getObjectByName('First person legs').visible);
  await page.evaluate(() => window.__game.beginTraining());
  assert.deepEqual(await read(), ['training',0,0,0,0]);
  assert.deepEqual(errors, []);
  console.log('Passed window contact, break, restart, preset change, four maps, boss rematch events, first-person stance and training cleanup');
} finally {
  await browser.close();
  server.close();
}
