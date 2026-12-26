// Real-browser check of the eleven abilities (engine/game/abilities.ts). Each part stands alone, so run them side by side:
//   node tests/abilities.check.mjs http://localhost:3000 solo|versus|coop [pictures directory]
// `solo` presses the key as each character and looks at what it did; `versus` and `coop` do it over PeerJS.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [url = 'http://localhost:3000', part = 'solo', out] = process.argv.slice(2);
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', `--use-angle=${process.platform === 'darwin' ? 'metal' : 'swiftshader'}`, '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const errors = [];
const wait = (page, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout });
const act = (page, name, value = null) => page.evaluate(([name, value]) => window.__game.hud.onUiAction(name, value, new Event('click')), [name, value]);
async function open(name, hero, map = 'outpost') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
  page.on('pageerror', error => errors.push(`${name}: ${error}`));
  await page.addInitScript(([name, hero]) => { localStorage.setItem('cs6_name', name); localStorage.setItem('cs6_music', '0'); localStorage.setItem('cs6_hero', hero); }, [name, hero ?? '']);
  await page.goto(url);
  await wait(page, () => window.__game?.live === 1, null, 20000);
  await act(page, 'gfxPreset', 'medium'); await act(page, 'pickMap', map);
  return page;
}
const shot = (page, name) => out ? page.screenshot({ path: `${out}/${name}.png` }) : null;
const press = async (page, ms = 90) => { await page.evaluate(() => { const g = window.__game; if (g.gs.menu) { g.gs.menu = false; g.hud.hideScreen(); } }); await page.keyboard.down('b'); await page.waitForTimeout(ms); await page.keyboard.up('b'); };

/** Alone on open ground, looking north, with three runners held still ahead; `log` gets every hurt by what did it. */
async function stage(page, away = 5) {
  await page.evaluate(away => {
    const g = window.__game, p = g.player;
    g.gs.state = 'play'; g.gs.menu = false; g.gs.queue.length = 0; g.enemies.clear();
    p.body.pos.set(0, 0.02, 47); p.body.vel.set(0, 0, 0); p.yaw = 0; p.pitch = 0; p.hp = 100;
    p.takeDamage = () => {};
    window.log = {};
    if (!g.enemies._real) { g.enemies._real = g.enemies.damage.bind(g.enemies); g.enemies.damage = (e, amount, info) => { window.log[info?.source ?? '?'] = (window.log[info?.source ?? '?'] ?? 0) + amount; g.enemies._real(e, amount, info); }; }
    window.foes = [-1.6, 0, 1.6].map(x => { const e = g.enemies.spawn('grunt', p.body.pos.clone().add({ x, y: 0, z: -away })) ?? null; if (e) { e.hp = e.maxHp = 5000; } return e; }).filter(Boolean);
  }, away);
  await wait(page, () => window.foes.length === 3 && window.foes.every(e => e.state !== 'spawn'));
}
/** Put the three back in a row `away` metres ahead, `gap` apart: they walk off by themselves. */
const row = (page, away, gap = 1.6) => page.evaluate(([away, gap]) => { const p = window.__game.player.body.pos; window.foes.forEach((e, i) => { e.body.pos.set(p.x + (i - 1) * gap, 0.02, p.z - away); e.body.vel.set(0, 0, 0); }); }, [away, gap]);
const hurt = (page, hero) => page.evaluate(hero => window.log[`ability:${hero}`] ?? 0, hero);
const active = page => page.evaluate(() => window.__game.ability.active);

const SOLO = {
  async lostking(page) {
    await stage(page, 8); await press(page); await page.waitForTimeout(700); await shot(page, 'lostking');
    const stopped = await page.evaluate(() => { const g = window.__game, p = g.player.body.pos, V = p.constructor; return [-0.85, 0, 0.85].map(x => g.ctx.game.barrier(new V(p.x + x, 1.2, p.z - 9), new V(0, 0, 1), 12)); });
    assert(stopped[0] !== null && stopped[2] !== null, 'the guards stop shots at them'); assert.equal(stopped[1], null, 'and leave the middle open to shoot through');
    assert.equal(await page.evaluate(() => { const g = window.__game, p = g.player.body.pos, V = p.constructor; return g.ctx.game.barrier(new V(p.x + 0.85, 1.2, p.z), new V(0, 0, -1), 12, true); }), null, 'their own king shoots past them');
    for (let i = 0; i < 4; i++) { await row(page, 3); await page.waitForTimeout(400);  } assert(await hurt(page, 'lostking') > 0, 'they swing at what comes close');
  },
  async oldstag(page) {
    await stage(page, 9); await page.evaluate(() => { window.__game.player.pitch = -0.16; }); await page.waitForTimeout(100);
    await row(page, 9); await press(page); await page.waitForTimeout(250); await shot(page, 'oldstag');
    const held = await page.evaluate(() => window.foes.filter(e => e.state === 'stunned').length); assert(held >= 2, `${held} of 3 rooted`); assert(await hurt(page, 'oldstag') > 0);
    await page.waitForTimeout(2300); assert.equal(await page.evaluate(() => window.foes.filter(e => e.state === 'stunned').length), 0, 'and let go again');
  },
  async seasonone(page) {
    await stage(page, 14); await page.keyboard.down('b'); await page.waitForTimeout(1650);
    await page.keyboard.down('w'); const at = await page.evaluate(() => window.__game.player.body.pos.z); await page.waitForTimeout(300);
    assert(Math.abs(await page.evaluate(() => window.__game.player.body.pos.z) - at) < 0.3, 'no walking while it charges'); await page.keyboard.up('w'); await shot(page, 'seasonone-charge');
    await row(page, 14, 0.8); await page.keyboard.up('b'); await page.waitForTimeout(90); await shot(page, 'seasonone'); await page.waitForTimeout(200);
    assert(await hurt(page, 'seasonone') >= 200, `a full beam: ${await hurt(page, 'seasonone')}`);
  },
  async dragoon(page) { await stage(page, 4.5); await row(page, 4.5, 1); await press(page); await page.waitForTimeout(900); await shot(page, 'dragoon'); await page.waitForTimeout(1500); assert(await hurt(page, 'dragoon') >= 150, `fire: ${await hurt(page, 'dragoon')}`); },
  async paladin(page) {
    await stage(page, 9); await press(page); await page.waitForTimeout(400); await shot(page, 'paladin');
    const [into, outof, inside] = await page.evaluate(() => { const g = window.__game, p = g.player.body.pos, V = p.constructor, b = (z, d, m) => g.ctx.game.barrier(new V(p.x, 1.4, p.z + z), new V(0, 0, d), m); return [b(-10, 1, 20), b(0, -1, 20), b(-1, 1, 2)]; });
    assert(into > 5 && into < 7, `a shot in stops at the skin (${into})`); assert(outof > 3 && outof < 5, `so does one out (${outof})`); assert.equal(inside, null, 'inside it they are free');
  },
  async markvii(page) {
    await stage(page, 12); const y = await page.evaluate(() => window.__game.player.body.pos.y);
    await press(page); await page.keyboard.down(' '); await page.waitForTimeout(1300); await shot(page, 'markvii');
    const up = await page.evaluate(() => window.__game.player.body.pos.y) - y; await page.keyboard.up(' '); assert(up > 4, `it climbs (${up.toFixed(1)} m)`);
    await page.waitForTimeout(3600); assert(await page.evaluate(() => window.__game.player.body.onGround), 'and comes down');
  },
  async eclipse(page) {
    await stage(page, 10); const spread = () => page.evaluate(() => Math.max(...window.foes.map(e => Math.hypot(e.body.pos.x - window.foes[1].body.pos.x, e.body.pos.z - window.foes[1].body.pos.z))));
    await row(page, 9, 3); await press(page); await page.waitForTimeout(1700); await shot(page, 'eclipse'); const near = await spread(); await page.waitForTimeout(2300);
    assert(near < 3, `drags them together (${near.toFixed(1)} m)`); assert(await hurt(page, 'eclipse') >= 95, 'and bursts');
  },
  async fallen(page) {
    await stage(page, 6); await row(page, 6); await press(page); await page.waitForTimeout(350); await shot(page, 'fallen'); const there = await hurt(page, 'fallen'); assert(there > 0, 'on the way out');
    await press(page); await page.waitForTimeout(700); assert(await hurt(page, 'fallen') > there, 'and on the way back'); assert.equal(await active(page), false);
  },
  async finalboss(page) {
    await stage(page, 5); await press(page); await page.waitForTimeout(700); await shot(page, 'finalboss');
    await page.keyboard.down('s'); await page.waitForTimeout(1500); await page.keyboard.up('s');
    const gone = await page.evaluate(() => 47 - window.__game.player.body.pos.z); assert(Math.abs(gone) < 7, `its own caster stays in (${gone.toFixed(1)} m)`);
    // Gone from it by a rift, a coin or a respawn: out is out.
    await page.evaluate(() => { const g = window.__game; g.player.body.pos.set(0, 0.02, 20); g.player.body.vel.set(0, 0, 0); });
    await page.waitForTimeout(300); assert(await page.evaluate(() => window.__game.player.body.pos.z) < 24, 'someone gone from it is not pulled back');
  },
  async insertcoin(page) {
    await stage(page, 12); await press(page); await page.waitForTimeout(400); await shot(page, 'insertcoin');
    await page.evaluate(() => { const g = window.__game; g.player.hp = 12; g.player.body.pos.x += 6; }); await page.waitForTimeout(100); await press(page); await page.waitForTimeout(150);
    const back = await page.evaluate(() => [window.__game.player.body.pos.x, window.__game.player.hp]); assert(Math.abs(back[0]) < 1, 'back at the coin'); assert(back[1] >= 100, `with the health of then (${back[1]})`);
  },
  async handheld(page) {
    await stage(page, 8); await press(page); await page.waitForTimeout(500);
    await page.evaluate(() => { window.__game.input.onLockChange?.(true); }); await page.mouse.move(640, 360); await page.mouse.down(); await page.waitForTimeout(700); await shot(page, 'handheld'); await page.mouse.up();
    assert(await hurt(page, 'handheld') > 0, 'it shoots at what they shoot');
  },
};
async function solo() {
  const names = Object.keys(SOLO), lanes = [0, 1, 2].map(i => names.filter((_, at) => at % 3 === i)).filter(lane => lane.length), wrong = [];
  await Promise.all(lanes.map(async (lane, i) => {
    const page = await open(`Lane ${i}`, lane[0]);
    for (const hero of lane) {
      await act(page, 'mainMenu'); await act(page, 'hero', hero);
      await page.evaluate(() => { window.__game.beginSolo(); });
      await page.waitForTimeout(400);
      try { await SOLO[hero](page); console.log(`OK ${hero}`); } catch (error) { wrong.push(hero); console.log(`FAIL ${hero}: ${error.message}`); }
      for (const key of ['b', 'w', 's', ' ']) await page.keyboard.up(key);
      const after = await page.evaluate(() => window.__game.ability); if (!after.active && after.ready > 0.6) { wrong.push(hero); console.log(`FAIL ${hero}: no cooldown (${after.ready})`); }
    }
    // Changing character mid-run is no way round the wait.
    await act(page, 'hero', 'paladin'); await act(page, 'hero', 'dragoon'); assert(await page.evaluate(() => window.__game.ability.ready) < 0.1, 'a new character starts on the cooldown');
    await act(page, 'hero', ''); await page.waitForTimeout(200); assert.equal(await page.locator('[data-hud="ability"]').count(), 0, 'the operator has no meter');
  }));
  assert.deepEqual(wrong, []);
}

async function lobby(mode, hostHero, clientHero) {
  const [host, client] = await Promise.all([open('Host', hostHero), open('Client', clientHero)]);
  await Promise.all([host, client].map(p => p.locator('[data-act="online"]').click()));
  await host.getByRole('button', { name: mode, exact: true }).click();
  await host.locator('input[value="private"]').check(); await host.locator('[data-act="create"]').click();
  await wait(host, () => window.__game.gs.state === 'lobby', null, 20000);
  const code = await host.evaluate(() => window.__game.net.code);
  await client.locator('[data-act="joinCode"]').fill(code); await client.locator('[data-act="join"]').click();
  await wait(host, () => window.__game.lobby.players.size === 2, null, 20000);
  await host.locator('[data-act="startMatch"]').click();
  await Promise.all([host, client].map(p => wait(p, () => window.__game.gs.state === 'play' && window.__game.remotes.size === 1, null, 20000)));
  await Promise.all([host, client].map(p => p.evaluate(() => { window.__game.gs.menu = false; window.__game.hud.hideScreen(); })));
  return [host, client];
}
const place = (page, x, z, yaw) => page.evaluate(([x, z, yaw]) => { const p = window.__game.player; p.body.pos.set(x, 0.02, z); p.body.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = 0; p.shieldT = 0; }, [x, z, yaw]);

async function versus() {
  const [host, client] = await lobby('Solo Deathmatch', 'paladin', 'dragoon');
  await host.waitForTimeout(3500);
  await Promise.all([place(host, 0, 47, 0), place(client, 0, 41, Math.PI)]); await host.waitForTimeout(500);
  assert.equal(await client.evaluate(() => { const g = window.__game, V = g.player.body.pos.constructor; return g.ctx.game.barrier(new V(0, 1.4, 41), new V(0, 0, 1), 20); }), null, 'nothing between them yet');
  await press(host);
  await wait(client, () => { const g = window.__game, V = g.player.body.pos.constructor; return g.ctx.game.barrier(new V(0, 1.4, 41), new V(0, 0, 1), 20) !== null; });
  await shot(client, 'versus-sanctuary'); console.log('OK the client’s shots stop at the host’s dome');
  // The dragoon steps in and breathes: only the breather’s machine deals it, and the paladin loses health.
  await Promise.all([place(client, 0, 43.5, Math.PI), place(host, 0, 47, 0)]); await client.waitForTimeout(250);
  const before = await host.evaluate(() => window.__game.player.hp); await press(client); await client.waitForTimeout(700); await shot(host, 'versus-breath');
  await wait(host, before => window.__game.player.hp < before || !window.__game.player.alive, before); console.log('OK the breath hurts the other player');
  // A made-up cast is refused: not their character, too far, not a direction.
  await client.waitForTimeout(2500);
  const count = () => host.evaluate(() => { let n = 0; window.__game.ctx.scene.traverse(o => { if (o.isMesh && !o.geometry.userData.shared && o.parent?.type === 'Group' && o.material?.type === 'MeshBasicMaterial' && !o.frustumCulled) n++; }); return n; }), quiet = await count();
  await client.evaluate(() => { const g = window.__game, p = g.player.body.pos.toArray(); for (const bad of [{ a: 'eclipse', s: 0, p, d: [0, 0, 1] }, { a: 'dragoon', s: 0, p: [500, 0, 0], d: [0, 0, 1] }, { a: 'dragoon', s: 0, p, d: [0, 0, 9] }, { a: 'constructor', s: 0, p, d: [0, 0, 1] }, { a: 'finalboss', s: 'x', p: null }]) g.net.broadcast('abil', bad); });
  await host.waitForTimeout(500); const casts = await count() - quiet;
  assert.equal(casts, 0, 'made-up casts are refused'); console.log('OK made-up casts are refused');
}
async function coop() {
  const [host, client] = await lobby('Co-op Survival', 'markvii', 'oldstag');
  for (const p of [host, client]) await p.evaluate(() => { window.__game.player.takeDamage = () => {}; });
  await host.evaluate(() => { const g = window.__game; g.gs.queue.length = 0; g.enemies.clear(); });
  await place(client, 0, 47, 0); await place(host, 6, 47, 0); await host.waitForTimeout(400); await host.evaluate(() => { const g = window.__game; g.gs.menu = false; g.hud.hideScreen(); });
  await host.evaluate(() => { const g = window.__game, V = g.player.body.pos.constructor; window.foes = [-1, 1].map(x => { const e = g.enemies.spawn('grunt', new V(x, 0, 38)); e.hp = e.maxHp = 5000; return e; }); });
  await wait(host, () => window.foes.every(e => e.state !== 'spawn')); await wait(client, () => window.__game.enemies.list.length >= 2);
  await client.evaluate(() => { const g = window.__game, p = g.player, e = g.enemies.list[0].body.pos; p.yaw = Math.atan2(p.body.pos.x - e.x, p.body.pos.z - e.z); p.pitch = -0.2; }); await client.waitForTimeout(100);
  await press(client);
  await wait(host, () => window.foes.some(e => e.state === 'stunned')); await shot(client, 'coop-roots'); console.log('OK the client’s roots hold the host’s enemies');
  await wait(host, () => window.foes.some(e => e.hp < 5000)); console.log('OK and hurt them');
  await press(host); await host.keyboard.down(' ');
  await wait(client, () => [...window.__game.remotes.values()][0].body.pos.y > 3.5); await shot(client, 'coop-thrusters'); await host.keyboard.up(' '); console.log('OK the client sees the host fly');
}
try {
  await { solo, versus, coop }[part]();
  assert.deepEqual(errors, []);
  console.log(`abilities ${part}: all right`);
} finally { await browser.close(); }
