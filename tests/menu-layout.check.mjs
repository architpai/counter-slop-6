// No menu page lets its text or controls overlap or run out of their box, from a phone to a wide window.
// node tests/menu-layout.check.mjs URL [OUTDIR]
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const [url = 'http://127.0.0.1:4201', out = '/tmp/shooter-menu-layout'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader'])] });
const problems = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', error => problems.push({ error: error.message }));
await page.addInitScript(() => {
  localStorage.setItem('cs6_music', '0');
  localStorage.setItem('cs6_gfx', JSON.stringify({ v: 1, preset: 'low', custom: null, fpsCounter: false, auto: null }));
});
await page.goto(url); await page.waitForFunction(() => !!window.__game && document.querySelector('.menu-nav'));

const measure = () => page.evaluate(() => {
  const root = document.querySelector('.screen-panel'), found = [];
  for (const d of root.querySelectorAll('.menu-page details')) d.open = true;
  const shown = el => el.getClientRects().length && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const name = el => `${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 24)}"`;
  // What a reader sees: each run of text by its own ink, each control by its frame.
  const boxes = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || !shown(el) || el.closest('option, svg, h1, .screen-title, .menu-worlds')) continue; // The logo and the world's title are layered on purpose.
    const ink = parseFloat(getComputedStyle(el).fontSize) * .7; // Line boxes of poster type are taller than the letters.
    const range = document.createRange(); range.selectNodeContents(walk.currentNode);
    for (const r of range.getClientRects()) { const h = Math.min(ink, r.height); boxes.push({ el, r: new DOMRect(r.x, r.y + (r.height - h) / 2, r.width, h) }); }
    // Text wider than the control or badge that frames it.
    const frame = el.closest('button, .slot-badge, summary');
    if (frame) {
      const f = frame.getBoundingClientRect(), t = range.getBoundingClientRect();
      if (t.left < f.left - 1 || t.right > f.right + 1) found.push(`spills: ${name(frame)}`);
    }
  }
  for (const el of root.querySelectorAll('button, input, select')) if (shown(el) && !el.closest('.menu-worlds')) boxes.push({ el, r: el.getBoundingClientRect() });
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 3 && y > 5) found.push(`overlap ${Math.round(x)}x${Math.round(y)}: ${name(a.el)} / ${name(b.el)}`);
  }
  for (const { el, r } of boxes) if (r.right > innerWidth + 1 || r.left < -1) found.push(`off screen: ${name(el)}`);
  return [...new Set(found)];
});
const sizes = [[1920, 1080], [1600, 900], [1440, 900], [1280, 720], [1200, 800], [1100, 800], [1050, 800], [1000, 800], [950, 700], [900, 700], [820, 700], [760, 700], [700, 700], [620, 700], [500, 800], [390, 844], [844, 390]];
const sweep = async (tabs, where = '') => {
  for (const tab of tabs) {
    await page.locator('.menu-nav button', { hasText: tab }).first().evaluate(el => el.click());
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const found = await measure();
      if (!found.length) continue;
      problems.push({ tab: where + tab, width, height, found });
      await page.screenshot({ path: `${out}/${where}${tab}-${width}x${height}.png` });
    }
  }
};
await sweep(['play', 'daily', 'character', 'weapons', 'controls', 'settings']);
await page.evaluate(() => window.__game.beginTraining()); await page.waitForTimeout(300); await page.evaluate(() => window.__game.pause());
await page.waitForSelector('[data-screen-kind="pause"] .menu-nav');
await sweep(await page.locator('.menu-nav button').allTextContents(), 'pause ');
await browser.close();
for (const p of problems) console.log(p.error ?? `${p.tab} ${p.width}x${p.height}\n  ${p.found.slice(0, 12).join('\n  ')}`);
console.log(problems.length ? `FAIL ${problems.length}` : `PASS ${sizes.length} sizes`);
process.exitCode = problems.length ? 1 : 0;
