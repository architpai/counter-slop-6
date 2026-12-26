// The menu's pictures of the playable characters: public/characters/portraits/<id>.webp, cut out, from the page they were
// picked on (`npm run concepts -- --players` first). `operator` is the plain one.
//   node tools/characters/concepts/player-portraits.mjs [id...]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEROES } from '../../../src/engine/heroes.ts';
const only = process.argv.slice(2), out = fileURLToPath(new URL('../../../public/characters/portraits/', import.meta.url));
const who = [['operator', 'operator'], ...HEROES.map(h => [h.id, `hero-${h.design}`])].filter(([id]) => !only.length || only.includes(id));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const tab = await browser.newPage({ viewport: { width: 1760, height: 4300 }, deviceScaleFactor: 2 }), errors = [];
tab.on('pageerror', e => { errors.push(e.message); console.log(e.message.slice(0, 400)); });
await tab.goto(`file://${fileURLToPath(new URL('../.build/concepts/player-concepts.html', import.meta.url))}#still=60&yaw=0.42&pitch=0.05&zoom=1.04`);
await tab.waitForSelector('body[data-ready]', { timeout: 25000 });
const scratch = mkdtempSync(path.join(tmpdir(), 'portraits-'));
mkdirSync(out, { recursive: true });
for (const [id, figure] of who) {
  const png = await tab.evaluate(figure => {
    const { views, scene, floor, draw } = window.viewer, canvas = [...views.values()][0], back = scene.background;
    if (!views.has(figure)) for (let i = 0; i < 60; i++) window.viewer.figures.get(figure).update(1 / 60, i / 60);
    views.set(figure, canvas);
    floor.visible = false; scene.fog.far = 1e6;
    // Wings need the room.
    window.viewer.state.zoom = figure.startsWith('hero-finalbossC') ? 0.88 : 1.04;
    // Drawn on black and on white: what differs is what shows through.
    const shot = tone => { scene.background = back.clone().set(tone); draw(figure); return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height); };
    const dark = shot(0x000000), light = shot(0xffffff), to = document.createElement('canvas');
    const seen = light.data, full = light.data[1] - dark.data[1] || 255;
    for (let i = 0; i < seen.length; i += 4) {
      const a = Math.min(1, Math.max(0, 1 - (light.data[i + 1] - dark.data[i + 1]) / full));
      for (let k = 0; k < 3; k++) seen[i + k] = a > 0.004 ? Math.min(255, dark.data[i + k] / a) : 0;
      seen[i + 3] = 255 * a;
    }
    to.width = canvas.width; to.height = canvas.height; to.getContext('2d').putImageData(light, 0, 0);
    return to.toDataURL('image/png').split(',')[1];
  }, figure);
  const file = path.join(scratch, `${id}.png`);
  writeFileSync(file, Buffer.from(png, 'base64'));
  execFileSync('cwebp', ['-quiet', '-q', '84', '-alpha_q', '90', '-resize', '540', '720', file, '-o', path.join(out, `${id}.webp`)]);
}
rmSync(scratch, { recursive: true });
await browser.close();
console.log(errors.length ? errors.join('\n') : `${who.length} portraits`);
