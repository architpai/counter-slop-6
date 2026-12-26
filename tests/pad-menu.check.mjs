// The menus by gamepad alone, in the real game: a scripted pad stands in for navigator.getGamepads.
// node tests/pad-menu.check.mjs URL [OUTDIR]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const [url = 'http://127.0.0.1:4201', out = '/tmp/shooter-pad-check'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [];
page.setDefaultTimeout(20000);
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  localStorage.setItem('cs6_music', '0'); localStorage.setItem('cs6_gfx_preset', 'low');
  const pad = window.__pad = { index: 0, id: 'scripted', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
});
const A = 0, B = 1, LB = 4, RB = 5, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const frames = (n = 2) => page.evaluate(n => new Promise(done => { const tick = () => n-- ? requestAnimationFrame(tick) : done(); tick(); }), n);
const set = (i, on) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: Number(on) }; }, [i, on]);
const press = async (...list) => { for (const i of list) { await set(i, true); await frames(3); await set(i, false); await frames(3); } };
const stick = (...axes) => page.evaluate(axes => { window.__pad.axes = axes; }, axes);
const focus = () => page.evaluate(() => { const el = document.activeElement; return { act: el?.dataset?.act, value: el?.dataset?.value, text: el?.textContent?.trim().slice(0, 40), type: el?.type, tag: el?.tagName }; });
const state = () => page.evaluate(() => ({ state: window.__game.gs.state, mode: window.__game.gs.mode, menu: window.__game.gs.menu }));
const tab = () => page.locator('.menu-nav button[aria-pressed="true"]').textContent();
const shot = name => page.screenshot({ path: `${out}/${name}.png` });
/** Walk to a control the way a player does: keep pressing towards it. */
const walk = async (selector, limit = 40) => {
  const seen = [];
  for (let i = 0; i < limit; i++) {
    const way = await page.evaluate(selector => {
      const at = document.activeElement, to = document.querySelector(selector);
      if (!to) return 'missing'; if (at === to) return 'there';
      const a = at.getBoundingClientRect(), b = to.getBoundingClientRect();
      const dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2;
      const slides = at.type === 'range' || at.tagName === 'SELECT';
      return Math.abs(dy) > 8 && (slides || b.top >= a.bottom - 2 || b.bottom <= a.top + 2) ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left';
    }, selector);
    if (way === 'there') return;
    assert.notEqual(way, 'missing', selector);
    seen.push(way + ':' + (await focus()).text);
    await press({ down: DOWN, up: UP, left: LEFT, right: RIGHT }[way]);
  }
  assert.fail(`${selector} not reached: ${seen.join(' > ')}`);
};
try {
  await page.goto(url);
  await page.waitForFunction(() => !!window.__game && document.querySelector('.menu-nav'));
  await frames(5);
  assert.notEqual((await focus()).act, 'start', 'an idle pad takes nothing');

  await press(DOWN);
  assert.equal(await page.evaluate(() => window.__game.input.usingGamepad), true);
  assert.equal(await tab(), 'play', 'waking the pad does not change the page');
  await walk('[data-act="start"]'); await shot('main');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineWidth);
  assert.equal(outline, '4px', 'the control in focus is marked');

  // Worlds.
  await walk('.map-choice[data-world="arcade"]'); await press(A);
  assert.equal(await page.evaluate(() => localStorage.getItem('cs6_map')?.includes('arcade')), true, 'a world is picked');
  assert.equal((await focus()).act, 'pickMap', 'and stays in focus');

  // Pages, and a character.
  await press(RB); assert.equal(await tab(), 'daily');
  await press(RB); assert.equal(await tab(), 'character');
  await frames(4); assert.equal((await focus()).act, 'hero', 'a page opens on what is chosen');
  await walk('.character-card:nth-child(4)'); await press(A);
  const worn = await focus();
  assert.equal(await page.locator('.character-card[aria-pressed="true"]').getAttribute('data-value'), worn.value);
  await page.locator('.character-stage[data-live]').waitFor(); await frames(4); await shot('character');
  await stick(0, 0, 1, 0); await frames(20); await stick(0, 0, 0, 0); await frames(4);
  assert.equal(await page.getByText('Reset view').count(), 1, 'the right stick turns the model'); await shot('character-turned');

  // The loadout.
  await press(RB); assert.equal(await tab(), 'weapons'); await frames(4);
  const before = await page.locator('.slot-weapon').count();
  await walk('.slot-weapon'); await press(A);
  assert.equal(await page.locator('.slot-weapon').count(), before - 1, 'a slot empties');
  assert.notEqual((await focus()).tag, 'BODY', 'focus survives its control going away');
  await walk('.loadout-card[aria-pressed="false"]'); await press(A);
  assert.equal(await page.locator('.slot-weapon').count(), before, 'and fills again'); await shot('weapons');

  // Settings: a slider, a tick box, a list. All three stop the game's own input while focused.
  await press(RB, RB); assert.equal(await tab(), 'settings'); await frames(4);
  await walk('input[data-act="sens"]');
  const sens = () => page.evaluate(() => Number(document.querySelector('input[data-act="sens"]').value));
  const was = await sens(); await press(RIGHT, RIGHT); assert(await sens() > was, 'right raises a slider');
  assert.equal(await page.evaluate(() => Number(localStorage.getItem('cs6_sens'))), await sens(), 'and it is saved');
  await press(LEFT); assert(await sens() > was);
  await walk('input[data-act="invert"]'); await press(A);
  assert.equal(await page.evaluate(() => window.__game.input.invertY), true); await press(A);
  await walk('.graphics-advanced[open] > summary, .graphics-settings summary'); await press(A); await frames(4);
  await walk('.graphics-grid select');
  const list = () => page.evaluate(() => document.querySelector('.graphics-grid select').value);
  const fps = await list(); await press(LEFT); assert.notEqual(await list(), fps, 'left moves a list back'); await shot('settings');

  // Back is home, never away.
  await press(B); assert.equal(await tab(), 'play'); assert.equal((await focus()).act, 'start');
  await press(B); assert.equal((await state()).state, 'start');

  // Online, and out again without joining anything.
  await walk('[data-act="online"]'); await press(A); await page.locator('[data-act="quickPlay"]').waitFor(); await frames(3);
  assert.equal((await focus()).act, 'quickPlay'); await walk('input[value="private"]'); await press(A);
  assert.equal(await page.locator('input[value="private"]').isChecked(), true);
  await shot('online'); await press(B); await page.locator('[data-act="start"]').waitFor(); await frames(3);
  assert.equal((await focus()).act, 'start');

  // Play, pause, resume. The press that did it never reaches the game.
  await walk('[data-act="training"]'); await set(A, true); await frames(8);
  assert.deepEqual(await state(), { state: 'play', mode: 'training', menu: false });
  assert.equal(await page.evaluate(() => window.__game.input.down('jump')), false, 'A chose; it does not jump');
  await set(A, false); await frames(3);
  await set(START, true); await frames(10); assert.equal((await state()).state, 'pause', 'Start held pauses once'); await set(START, false); await frames(3);
  assert.equal((await focus()).act, 'resume'); await shot('pause');
  await press(LB); assert.equal(await tab(), 'character'); await press(RB); assert.equal(await tab(), 'controls'); await shot('pause-controls');
  await set(B, true); await frames(6); assert.equal((await state()).state, 'play', 'B resumes');
  assert.equal(await page.evaluate(() => window.__game.input.down('crouch')), false); await set(B, false); await frames(3);
  await press(START); await press(RB); await frames(3); await walk('input[data-act="sens"]');
  await set(START, true); await frames(10); assert.equal((await state()).state, 'play', 'Start resumes from a slider, and does not pause again'); await set(START, false); await frames(3);
  await press(A); // A jump, now that it is the game's again.
  await press(START); await walk('[data-act="mainMenu"]'); await press(A); assert.equal((await state()).state, 'start');

  // Death: a jump in that moment does not skip the screen.
  await press(START); await frames(5); assert.deepEqual(await state(), { state: 'play', mode: 'solo', menu: false });
  await page.evaluate(() => window.__game.player.die());
  await page.waitForFunction(() => window.__game.gs.state === 'dead'); await shot('dead');
  await page.waitForTimeout(900); await frames(3); assert.equal((await focus()).act, 'start'); await press(A);
  assert.equal((await state()).state, 'play');

  // The mouse takes over again.
  await press(START); await page.mouse.click(5, 5); await frames(3);
  assert.deepEqual(errors, []);
  console.log(`PASS: worlds, pages, character, model, loadout, slider, tick box, list, online, play, pause, resume, death by pad alone. Screenshots: ${out}`);
} catch (error) {
  console.error('Browser errors:', errors, 'focus', await focus(), await state());
  await shot('failure'); throw error;
} finally { await browser.close(); }
