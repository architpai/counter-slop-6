// Pictures of the concept viewer's models, for checking them:  node tools/characters/concepts/shots.mjs <out dir> [grunt,heavy] [pose] [extra hash]
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const [dir, kinds = 'grunt,rusher,heavy,sniper,bomber', pose = 'stand', extra = ''] = process.argv.slice(2);
const page = fileURLToPath(new URL('../.build/concepts/enemy-concepts.html', import.meta.url));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
let bad = 0;
await Promise.all(kinds.split(',').map(async kind => {
  const tab = await browser.newPage({ viewport: { width: 1640, height: 1010 }, deviceScaleFactor: 1 });
  tab.on('pageerror', e => { bad++; console.log(kind, 'error', e.message); });
  tab.on('console', m => { if (m.type() === 'error' || /THREE/.test(m.text())) { bad++; console.log(kind, m.text().slice(0, 600)); } });
  await tab.goto(`file://${page}#${/still=/.test(extra) ? "" : "still=1&"}spin=false&kind=${kind}&pose=${pose}&${extra}`);
  await tab.waitForSelector('body[data-ready]', { timeout: 60000 });
  for (const [name, yaw] of (process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [['front', 0], ['quarter', 0.6], ['back', 3.6]])) {
    await tab.evaluate(y => { const v = window.viewer; v.state.yaw = y; v.tick(1 / 60); }, yaw);
    await tab.locator('#cards').screenshot({ path: `${dir}/${kind}-${pose}-${name}.png`, clip: undefined });
  }
}));
await browser.close();
console.log(bad ? `${bad} problems` : 'no errors');
