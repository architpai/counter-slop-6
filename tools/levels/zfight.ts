// Lists where a map's faces fight over the same pixels, and which lines of the map drew them:
//   npm run -s zfight -- downtown downtown-arena arcade [...]       (tests/worlds.test.ts holds that there are none)
import * as THREE from 'three';
import { buildLevel } from '../../src/engine/level/index';
import { LevelBuilder } from '../../src/engine/level/build';
import { World } from '../../src/engine/physics';
import { fights } from './coplanar';

const stub = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) });
(globalThis as Record<string, unknown>).document ??= { createElement: stub };
Error.stackTraceLimit = 30;

let pieces: { box: THREE.Box3; from: string }[] = [];
const draw = LevelBuilder.prototype.mesh;
LevelBuilder.prototype.mesh = function (geometry, pos, opts = {}) {
  const from = (new Error().stack ?? '').split('\n').map(line => /level\/([\w-]+)\.ts[^:]*:(\d+)/.exec(line)).filter(m => m && !['build', 'detail'].includes(m[1]!)).slice(0, 3).map(m => `${m![1]}:${m![2]}`).join('<');
  const at = new THREE.Object3D();
  if (Array.isArray(pos)) at.position.fromArray(pos); else at.position.copy(pos);
  if (opts.rotation) at.rotation.copy(opts.rotation);
  at.updateMatrix(); geometry.computeBoundingBox();
  pieces.push({ box: geometry.boundingBox!.clone().applyMatrix4(at.matrix), from: `${from}${opts.realOnly ? ' trim' : ''}` });
  return draw.call(this, geometry, pos, opts);
};

let total = 0;
for (const arg of process.argv.slice(2)) {
  const [key, variant] = arg.split('-'), world = new World();
  pieces = [];
  const level = buildLevel(new THREE.Scene(), world, key, { arena: variant === 'arena' }), r = (v: number[]) => v.map(c => +c.toFixed(2)).join(',');
  for (const look of ['low', 'real'] as const) {
    const list = fights(level, world, look);
    total += list.length;
    console.log(`${arg} ${look}: ${list.length} places, ${list.reduce((s, f) => s + f.area, 0).toFixed(2)} m²`);
    for (const f of list) {
      const axis = f.normal.map(Math.abs).indexOf(Math.max(...f.normal.map(Math.abs))), up = f.normal[axis]! > 0;
      const near = pieces.filter(({ box }) => { const p = new THREE.Vector3(...(f.at as [number, number, number])); return box.clone().expandByScalar(0.006).containsPoint(p) && Math.abs((up ? box.max : box.min).getComponent(axis) - f.at[axis]!) < 0.006; });
      console.log(`  ${f.area.toFixed(3)} m² gap ${(f.gap * 1000).toFixed(1)} mm  ${f.a} | ${f.b}  n ${f.normal}  ${r(f.min)} .. ${r(f.max)}  ${[...new Set(near.map(n => n.from))].join('  ')}`);
    }
  }
}
process.exitCode = total ? 1 : 0;
