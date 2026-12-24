// Browser check of the Character page's 3D look at a character: every one of them comes up as a model, turns and zooms by
// mouse, wheel, keys and touch, never starts a game, and gives its GPU context back when the page closes.
//   node tests/character-stage.check.mjs URL [OUTDIR]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { HEROES } from '../src/engine/heroes.ts';

const url = process.argv[2] ?? 'http://localhost:3000', out = process.argv[3];
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', `--use-angle=${process.platform === 'darwin' ? 'metal' : 'swiftshader'}`, '--ignore-gpu-blocklist'] });
const errors = [];
async function open(name, options, preset) {
  const press = options.hasTouch ? 'tap' : 'click';
  const context = await browser.newContext(options), page = await context.newPage();
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  // The game's renderer and the stage's each have a texture loader of their own: three points it out, and it is meant.
  page.on('console', m => { if (/Multiple active KTX2 loaders/.test(m.text())) return; if (m.type() === 'error' || /^character/.test(m.text()) || /THREE/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
  await page.addInitScript(() => {
    localStorage.setItem('cs6_music', '0');
    // Every WebGL context made, to see each given back.
    const get = HTMLCanvasElement.prototype.getContext; window.contexts = [];
    HTMLCanvasElement.prototype.getContext = function (...a) { const c = get.apply(this, a); if (c && String(a[0]).startsWith('webgl') && !window.contexts.includes(c)) window.contexts.push(c); return c; };
  });
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.live === 1);
  if (preset) await page.evaluate(p => window.__game.hud.onUiAction('gfxPreset', p, new Event('click')), preset);
  await page.locator('.menu-nav button', { hasText: 'character' })[press]();
  await page.locator('.character-stage[data-live]').waitFor({ timeout: 20000 });
  return { page, context };
}
const settle = page => page.waitForTimeout(450);
const stage = page => page.locator('.character-model');
const picture = async page => { await settle(page); return (await stage(page).screenshot()).toString('base64'); };
const wear = async (page, id) => {
  await page.locator(`.character-card[data-value="${id}"]`).click();
  await page.waitForFunction(id => document.querySelector(`.character-card[data-value="${id}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('.character-stage[data-live]'), id, { timeout: 15000 });
};
try {
  await Promise.all([
    (async () => {
      const { page } = await open('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
      for (const id of ['', ...HEROES.map(h => h.id)]) {
        await wear(page, id);
        // The first look is still turning by itself: a key takes hold of it, and 0 brings it back.
        await stage(page).focus(); await page.keyboard.press('0'); await settle(page);
        if (out) await page.locator('.character-stage').screenshot({ path: `${out}/${id || 'operator'}.png` });
      }
      const box = await stage(page).boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      const front = await picture(page);
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + box.width * 0.9, y, { steps: 6 }); await page.mouse.up();
      const back = await picture(page);
      assert.notEqual(front, back, 'a drag turns it');
      if (out) await page.locator('.character-stage').screenshot({ path: `${out}/turned.png` });
      await page.mouse.move(x, box.y + box.height * 0.3);
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
      assert.notEqual(back, await picture(page), 'the wheel zooms');
      if (out) await page.locator('.character-stage').screenshot({ path: `${out}/close.png` });
      await page.getByRole('button', { name: 'Reset view' }).click(); await settle(page);
      if (out) await page.locator('.character-stage').screenshot({ path: `${out}/reset.png` });
      await stage(page).focus();
      for (const key of ['0', 'ArrowLeft', 'ArrowUp', '+']) await page.keyboard.press(key);
      await settle(page);
      assert.equal(await page.evaluate(() => window.__game.gs.state), 'start', 'nothing here starts a game');
      const cost = await page.evaluate(() => new Promise(done => { const t = []; let was = performance.now(); const tick = now => { t.push(now - was); was = now; t.length < 90 ? requestAnimationFrame(tick) : done(t.slice(5).sort((a, b) => a - b)[42].toFixed(1)); }; requestAnimationFrame(tick); }));
      // In and out of the page: one context while it is open, none after.
      const open_ = () => page.evaluate(() => window.contexts.filter(c => !c.isContextLost()).length), on = await open_();
      for (let i = 0; i < 3; i++) {
        await page.locator('.menu-nav button', { hasText: 'weapons' }).click();
        assert.equal(await open_(), on - 1, 'closed, it gives its context back');
        await page.locator('.menu-nav button', { hasText: 'character' }).click();
        await page.locator('.character-stage[data-live]').waitFor({ timeout: 15000 });
        assert.equal(await open_(), on);
      }
      console.log(`desktop: ok, ${cost} ms a frame`);
    })(),
    (async () => {
      const { page, context } = await open('phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, 'low');
      await stage(page).scrollIntoViewIfNeeded();
      const box = await stage(page).boundingBox(), x = box.x + box.width / 2, y = Math.max(box.y, 0) + 120, cdp = await context.newCDPSession(page);
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
      const front = await picture(page);
      await touch('touchStart', [[x, y]]); for (let i = 1; i < 9; i++) await touch('touchMove', [[x + i * 20, y]]); await touch('touchEnd', []);
      const turned = await picture(page);
      assert.notEqual(front, turned, 'a finger turns it');
      await touch('touchStart', [[x - 20, y], [x + 20, y]]); for (let i = 1; i < 9; i++) await touch('touchMove', [[x - 20 - i * 8, y], [x + 20 + i * 8, y]]); await touch('touchEnd', []);
      assert.notEqual(turned, await picture(page), 'two fingers zoom');
      if (out) await page.screenshot({ path: `${out}/phone.png` });
      assert.equal(await page.evaluate(() => window.visualViewport.scale), 1, 'the page itself does not zoom');
      console.log('phone: ok');
    })(),
  ]);
  assert.deepEqual([...new Set(errors)], []);
} finally { await browser.close(); }
