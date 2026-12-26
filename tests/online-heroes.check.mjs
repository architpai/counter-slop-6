// Real PeerJS/WebRTC browser check of the playable characters: each player sees the others as they chose to look, whoever
// joined first, through a change in the lobby, a match and a late join. Run with a local app server:
// node tests/online-heroes.check.mjs http://localhost:3000
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:3000', out = '/tmp/shooter-heroes-check';
const browser = await chromium.launch({ args: ['--use-gl=angle', `--use-angle=${process.platform === 'darwin' ? 'metal' : 'swiftshader'}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const errors = [];
const wait = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 });
async function open(name, hero, preset) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
  page.on('pageerror', error => errors.push(`${name}: ${error}`));
  page.on('console', m => { if (/^character /.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await page.addInitScript(name => { localStorage.setItem('cs6_name', name); localStorage.setItem('cs6_music', '0'); }, name);
  await page.goto(url);
  await wait(page, () => !!window.__game);
  await page.evaluate(preset => window.__game.hud.onUiAction('gfxPreset', preset, new Event('click')), preset);
  if (hero) {
    await page.locator('.menu-nav button', { hasText: 'character' }).click();
    await page.locator(`.character-card[data-value="${hero}"]`).click();
    assert.equal(await page.locator('.character-card[aria-pressed="true"]').getAttribute('data-value'), hero);
  }
  await page.locator('[data-act="online"]').click();
  return page;
}
const join = async (page, code) => {
  await page.locator('[data-act="joinCode"]').fill(code);
  await page.locator('[data-act="join"]').click();
  await wait(page, () => ['lobby', 'play'].includes(window.__game.gs.state) && window.__game.lobby.players.has(window.__game.net.id));
};
/** `page` sees the player called `name` as `hero`: in the lobby's list, and as the figure it draws. */
const sees = (page, name, hero) => wait(page, ({ name, hero }) => {
  const g = window.__game, id = [...g.lobby.players].find(([, n]) => n === name)?.[0], peer = g.remotes.get(id);
  return peer && peer.hero === hero && (g.lobby.heroes[id] ?? null) === hero && peer._figure?.rig.hero === hero && (!hero || !!peer.root.getObjectByName('torso-skin'));
}, { name, hero });
try {
  await mkdir(out, { recursive: true });
  const [host, client] = await Promise.all([open('Host', 'paladin', 'medium'), open('Client', 'markvii', 'low')]);
  await host.locator('input[value="private"]').check();
  await host.locator('[data-act="create"]').click();
  await wait(host, () => window.__game.gs.state === 'lobby');
  const code = await host.evaluate(() => window.__game.net.code);
  await join(client, code);
  await Promise.all([sees(host, 'Client', 'markvii'), sees(client, 'Host', 'paladin')]);
  // Changed in the lobby, by the picker there.
  await client.locator('summary', { hasText: 'Character' }).click();
  await client.locator('.character-card[data-value="fallen"]').click();
  await sees(host, 'Client', 'fallen');
  await host.screenshot({ path: `${out}/lobby.png` });
  await client.screenshot({ path: `${out}/picker.png` });
  await host.locator('[data-act="startMatch"]').click();
  await Promise.all([host, client].map(p => wait(p, () => window.__game.gs.state === 'play')));
  // On Medium the host draws the detailed model.
  await wait(host, () => { const g = window.__game, peer = [...g.remotes.values()][0]; return peer._figure?.rig.worn && g.ctx.renderer.operators.hero('fallen'); });
  await Promise.all([sees(host, 'Client', 'fallen'), sees(client, 'Host', 'paladin')]);
  // A third player joins the running match, plain, and sees both; both see them.
  const late = await open('Late', null, 'low');
  await join(late, code);
  await Promise.all([sees(late, 'Host', 'paladin'), sees(late, 'Client', 'fallen'), sees(host, 'Late', null), sees(client, 'Late', null)]);
  // Back plain mid-match.
  await client.evaluate(() => window.__game.hud.onUiAction('hero', '', new Event('click')));
  await Promise.all([sees(host, 'Client', null), sees(late, 'Client', null)]);
  assert.deepEqual(errors, []);
  console.log('every player is seen as they chose');
} finally { await browser.close(); }
