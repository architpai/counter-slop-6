// Every control of every menu page can be reached with the d-pad alone: a flood fill from where the page starts.
// node tests/pad-reach.check.mjs URL [OUTDIR]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const [url = 'http://127.0.0.1:4201', out = '/tmp/shooter-pad-reach'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader'])] });
const problems = [];
async function sweep(width, height, id, choose) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', error => problems.push(error.message));
  await page.addInitScript(id => {
    localStorage.setItem('cs6_music', '0');
    localStorage.setItem('cs6_gfx', JSON.stringify({ v: 1, preset: 'low', custom: null, fpsCounter: false, auto: null }));
    const pad = window.__pad = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad];
  }, id);
  await page.goto(url); await page.waitForFunction(() => !!window.__game && document.querySelector('.menu-nav'));
  const flood = name => page.evaluate(async name => {
    const frame = () => new Promise(requestAnimationFrame);
    const press = async i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; await frame(); await frame(); window.__pad.buttons[i] = { pressed: false, value: 0 }; await frame(); await frame(); };
    for (const d of document.querySelectorAll('.menu-page details')) d.open = true;
    await frame(); await frame(); await press(13);
    const items = () => [...document.querySelectorAll('.screen-panel :is(button:not(:disabled), summary, select:not(:disabled), input:not(:disabled):not([type="text"]))')].filter(el => el.getClientRects().length && el.checkVisibility({ visibilityProperty: true }));
    const label = el => `${el.dataset.act ?? el.tagName}:${el.dataset.value ?? el.dataset.world ?? ''}:${(el.closest('label') ?? el).textContent.trim().slice(0, 24)}`;
    const seen = new Set([items().indexOf(document.activeElement)]), queue = [...seen];
    while (queue.length) {
      const at = queue.shift();
      for (const way of [12, 13, 14, 15]) {
        const el = items()[at];
        if (way > 13 && (el.type === 'range' || el.tagName === 'SELECT')) continue; // These change it instead.
        el.focus(); await press(way);
        const to = items().indexOf(document.activeElement);
        if (to >= 0 && !seen.has(to)) { seen.add(to); queue.push(to); }
      }
      if (seen.size === items().length) break;
    }
    return { name, total: items().length, missed: items().filter((_, i) => !seen.has(i)).map(label) };
  }, `${width} ${name}`);
  const check = async name => {
    const result = await flood(name.replace(/ /g, '-'));
    console.log(result.name, result.total, 'controls', result.missed.length ? result.missed : 'all reached');
    if (result.missed.length) problems.push(result);
    // It names the buttons as this pad prints them.
    const hint = await page.locator('.pad-hints').textContent();
    if (!hint.startsWith(`${choose} select`)) problems.push({ name, hint });
    // The hint bar must not sit on a control.
    const hidden = await page.evaluate(() => {
      const bar = document.querySelector('.pad-hints').getBoundingClientRect();
      return [...document.querySelectorAll('.screen-panel :is(button, input, select, summary)')].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && el.checkVisibility() && r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top;
      }).map(el => el.textContent.trim().slice(0, 30));
    });
    if (hidden.length) problems.push({ name, underHints: hidden });
    await page.screenshot({ path: `${out}/${width}-${name.replace(/ /g, '-')}.png` });
  };
  for (const tab of ['play', 'daily', 'character', 'weapons', 'controls', 'settings']) {
    await page.locator('.menu-nav button', { hasText: tab }).evaluate(el => el.click()); await check(tab);
  }
  await page.evaluate(() => window.__game.hud.onUiAction('online', null, new Event('click'))); await page.waitForTimeout(100); await check('online');
  await page.evaluate(() => { window.__game.beginTraining(); }); await page.waitForTimeout(200); await page.evaluate(() => window.__game.pause());
  for (const tab of ['controls', 'settings', 'weapons', 'character']) {
    await page.locator('.menu-nav button', { hasText: tab }).evaluate(el => el.click()); await check('pause ' + tab);
  }
  await page.close();
}
try { await Promise.all([sweep(1440, 900, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', '✕ / A'), sweep(900, 600, 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'B')]); assert.deepEqual(problems, []); console.log(`PASS. Screenshots: ${out}`); }
finally { await browser.close(); }
