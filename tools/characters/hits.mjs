// How much of each enemy a shot can hit, head and all, seen from the front and the side: this file's flat model against another's.
//   git show <commit>:public/models/tactical.glb > before.glb && node tools/characters/hits.mjs before.glb
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const CELL = 0.01, N = 300;
export async function areas(file) {
  const doc = await io.read(file), out = {};
  for (const top of doc.getRoot().listScenes()[0].listChildren()) {
    const kind = top.getName().split('__')[0], seen = { front: new Uint8Array(N * N), side: new Uint8Array(N * N) }, depth = { front: new Float32Array(N * N).fill(-9), side: new Float32Array(N * N).fill(-9) };
    const walk = (node, part) => {
      const name = node.getName().replace(/^[a-z]+__/, '').replace(/\.\d+$/, '');
      if (name.startsWith('viewhand') || name === 'heavy-melee' || name.includes('-trim-')) return;
      if (name.endsWith('-surface')) part = name.slice(0, -8);
      if (/^struck-(torso|head)$/.test(name)) part = name.slice(7);
      const matrix = node.getWorldMatrix();
      for (const prim of node.getMesh()?.listPrimitives() ?? []) {
        const p = prim.getAttribute('POSITION'), at = [], e = [];
        for (let i = 0; i < p.getCount(); i++) { p.getElement(i, e); at.push([0, 1, 2].map(r => matrix[r] * e[0] + matrix[4 + r] * e[1] + matrix[8 + r] * e[2] + matrix[12 + r])); }
        const index = prim.getIndices().getArray();
        for (let t = 0; t < index.length; t += 3) for (const [view, u, d, sign] of [['front', 0, 2, 1], ['side', 2, 0, 1]]) {
          const [a, b, c] = [0, 1, 2].map(k => { const v = at[index[t + k]]; return [v[u] / CELL + N / 2, v[1] / CELL + 20, v[d] * sign]; });
          const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if (Math.abs(area) < 1e-9) continue;
          for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(N - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(N - 1, Math.max(a[0], b[0], c[0])); x++) {
            const px = x + 0.5, py = y + 0.5, w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            const z = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * N + x;
            if (z > depth[view][i]) { depth[view][i] = z; seen[view][i] = part === 'head' ? 2 : part === 'shield' ? 3 : 1; }
          }
        }
      }
      node.listChildren().forEach(child => walk(child, part));
    };
    walk(top, '');
    const count = (view, test) => seen[view].reduce((n, v) => n + (test(v) ? 1 : 0), 0) * CELL * CELL;
    out[kind] = { seen, all: count('front', v => v > 0) + count('side', v => v > 0), head: count('front', v => v === 2) + count('side', v => v === 2), shield: count('front', v => v === 3) };
  }
  return out;
}
/** The hit areas as a picture: head red, body grey, shield blue, front and side. */
export function picture(seen) {
  const W = 2 * 170, H = 260, rgb = Buffer.alloc(3 * W * H, 24);
  [['front', 0], ['side', 170]].forEach(([view, ox]) => { for (let y = 0; y < H; y++) for (let x = 0; x < 170; x++) { const v = seen[view][(H - 1 - y) * N + x + 65]; if (v) rgb.set([[0, 0, 0], [150, 156, 162], [235, 60, 60], [70, 120, 235]][v], 3 * (y * W + x + ox)); } });
  return Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), rgb]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [before, now] = [await areas(process.argv[2]), await areas(process.argv[3] ?? path.join(root, 'public/models/tactical.glb'))];
  console.log('kind          all (m2)   was   ratio | head   was   ratio | shield  was');
  for (const kind of Object.keys(now).sort()) { const a = now[kind], b = before[kind]; if (b) console.log(kind.padEnd(13), a.all.toFixed(2).padStart(6), b.all.toFixed(2).padStart(6), (a.all / b.all).toFixed(2).padStart(6), ' |', a.head.toFixed(3), b.head.toFixed(3), b.head ? (a.head / b.head).toFixed(2).padStart(5) : '    -', ' |', a.shield.toFixed(2), b.shield.toFixed(2)); }
  if (process.env.SHEET) {
    const { writeFileSync, mkdirSync } = await import('node:fs'), { execFileSync } = await import('node:child_process'), dir = path.join(root, 'tools/characters/.build/hits');
    mkdirSync(dir, { recursive: true });
    const kinds = Object.keys(now).sort();
    for (const kind of kinds) writeFileSync(path.join(dir, `${kind}.ppm`), picture(now[kind].seen));
    execFileSync('montage', [...kinds.flatMap(k => ['-label', k, path.join(dir, `${k}.ppm`)]), '-tile', '6x', '-geometry', '+3+3', process.env.SHEET]);
  }
}
