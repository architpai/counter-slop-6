// npm run build && node tests/survival.check.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../perf/serve.mjs';

const server = await serve(0);
const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('cs6_gfx', JSON.stringify({ v: 1, preset: 'low', custom: null, fpsCounter: false, auto: null }));
    localStorage.setItem('cs6_map', 'shibuya');
    localStorage.setItem('cs6_music', '0');
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.waitForFunction(() => window.__game);
  await page.locator('[data-act="start"]').click();
  await page.evaluate(() => {
    const g = window.__game;
    // First eligible site is outside in the crossing, with room for a full jump.
    const random = Math.random;
    try { Math.random = () => 0; g.jumpToWave(2); }
    finally { Math.random = random; }
    g.gs.spawnT = 100;
  });
  await page.locator('.relay span').waitFor();
  assert.equal(await page.evaluate(() => new Set(window.__game.pickups.map(p => p.mesh.position.x + ',' + p.mesh.position.z)).size), 7);
  await page.evaluate(() => {
    const g = window.__game;
    const ring = g.ctx.scene.children.find(o => o.visible && o.geometry?.type === 'RingGeometry' && o.scale.x === 2.5);
    g.player.body.pos.copy(ring.position);
    g.player.body.vel.set(0, 0, 0);
  });
  await page.waitForFunction(() => window.__game.player.launchReady, null, { timeout: 12000 });
  assert.equal(await page.evaluate(() => window.__game.gs.score), 500);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__game.player.body.vel.y > 12);
  await page.keyboard.up('Space');
  await page.evaluate(() => { window.__game.gs.queue.length = 0; });
  await page.locator('.upgrade-offer').waitFor();
  assert.equal(await page.locator('.upgrade-offer button').count(), 3);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  const slot = await page.evaluate(() => window.__game.player.wi);
  await page.keyboard.down('Digit2');
  await page.locator('.upgrade-offer').waitFor({ state: 'hidden' });
  await page.keyboard.up('Digit2');
  assert.equal(await page.evaluate(() => window.__game.player.wi), slot);
  assert.ok(await page.evaluate(() => window.__game.hud.killFeed.some(row => row.text.includes('RANK 1'))));
  await page.keyboard.down('Enter');
  await page.waitForFunction(() => window.__game.gs.wave === 3);
  await page.keyboard.up('Enter');
  await page.evaluate(() => {
    const g = window.__game;
    g.player.takeDamage(10000); g.gs.deathT = 2;
  });
  await page.waitForFunction(() => window.__game.gs.state === 'dead');
  assert.match(await page.locator('.screen-stats').textContent(), /reached wave 3 · 1 cleared this run.*objectives 1/);
  await page.locator('[data-act="start"]').click();
  assert.deepEqual(await page.evaluate(() => {
    const { player, gs } = window.__game;
    return [player.regenRate, player.regenDelay, player.launchReady, gs.score, gs.wave];
  }), [11, 4.5, false, 0, 1]);
  // Finish a normal boss wave and bank the bonus with the keyboard.
  await page.evaluate(() => {
    const g = window.__game;
    g.jumpToWave(5); g.gs.queue.length = 0;
  });
  await page.locator('.extract').waitFor();
  await page.keyboard.down('Digit4');
  await page.getByRole('heading', { name: 'EXTRACTED' }).waitFor();
  await page.keyboard.up('Digit4');
  await page.locator('[data-act="mainMenu"]').click();
  await page.getByRole('button', { name: 'daily', exact: true }).click();
  await page.locator('[data-act="daily"]').click();
  const lineup = () => page.evaluate(() => {
    const g = window.__game;
    g.gs.spawnT = 100;
    return [g.level.key, g.gs.wave, ...g.gs.queue];
  });
  const first = await lineup();
  assert.equal(first[1], 1);
  await page.evaluate(() => {
    const g = window.__game;
    g.pause(); g.resume();
    g.player.takeDamage(10000); g.gs.deathT = 2;
  });
  await page.waitForFunction(() => window.__game.gs.state === 'dead');
  await page.locator('[data-act="start"]').click();
  assert.deepEqual(await lineup(), first);
  for (let wave = 1; wave <= 5; wave++) {
    await page.waitForFunction(n => window.__game.gs.wave === n, wave);
    await page.evaluate(() => { window.__game.gs.queue.length = 0; });
    if (wave < 5) {
      await page.waitForFunction(() => window.__game.gs.intermission > 0);
      await page.keyboard.down('Enter');
      await page.waitForFunction(n => window.__game.gs.wave === n + 1, wave);
      await page.keyboard.up('Enter');
    }
  }
  await page.getByRole('heading', { name: 'EXTRACTED' }).waitFor();
  assert.match(await page.locator('.screen-stats').textContent(), /Extraction bonus earned 1000/);
  await page.locator('[data-act="mainMenu"]').click();
  await page.getByRole('button', { name: 'daily', exact: true }).click();
  assert.equal(await page.locator('.daily-row').count(), 2);
  assert.match(await page.locator('.daily-row').first().textContent(), /EXTRACTED/);
  await page.evaluate(() => window.__game.beginTraining());
  for (const [gate, xyz] of [[0, [0, 0, 17]], [1, [-32, 4, 21]], [2, [32, 1, 19]], [3, [32, 2, 24]], [4, [0, 0, 10]]]) {
    await page.evaluate(pos => {
      const { body } = window.__game.player; body.pos.fromArray(pos); body.vel.set(0, 0, 0);
    }, xyz);
    await page.waitForFunction(n => n < 4 ? window.__game.hud.modifier.startsWith('CIRCUIT ' + (n + 1)) :
      Number(localStorage.getItem('cs6_course')) > 0, gate);
  }
  const mobile = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.addInitScript(() => {
    localStorage.setItem('cs6_install_dismissed', '1');
    localStorage.setItem('cs6_music', '0');
    localStorage.setItem('cs6_gfx', JSON.stringify({ v: 1, preset: 'low', custom: null, fpsCounter: false, auto: null }));
  });
  await mobile.goto(page.url());
  await mobile.waitForFunction(() => window.__game?.input.usingTouch);
  await mobile.getByRole('button', { name: 'settings', exact: true }).tap();
  await mobile.getByText('Audio & motion', { exact: true }).tap();
  await mobile.getByRole('slider', { name: 'Camera shake & roll' }).evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '35');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await mobile.reload();
  await mobile.waitForFunction(() => window.__game?.input.usingTouch);
  assert.equal(await mobile.evaluate(() => window.__game.player.motion), 0.35);
  await mobile.locator('[data-act="start"]').tap();
  await mobile.evaluate(() => {
    const g = window.__game;
    g.jumpToWave(5); g.gs.queue.length = 0;
  });
  await mobile.locator('.upgrade-offer .rare').tap();
  await mobile.waitForFunction(() => window.__game.hud.killFeed.some(row => row.text.includes('RANK 1')));
  assert.equal(await mobile.locator('.upgrade-offer > div').count(), 0);
  await mobile.locator('.extract').tap();
  await mobile.getByRole('heading', { name: 'EXTRACTED' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Passed relay, launch, upgrades, recap, retry, daily extraction and standings, training, mobile extraction and saved settings');
} finally {
  await browser.close();
  server.close();
}
