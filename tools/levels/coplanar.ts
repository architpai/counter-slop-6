import * as THREE from 'three';
import { SURF } from '../../src/engine/render/palette';
import type { Level } from '../../src/engine/types';
import type { World } from '../../src/engine/physics';

/**
 * Where a map's own faces fight over the same pixels (z-fighting): two faces that look the same way, in the same plane or
 * nearly, over the same place, and are different to look at. Works on the triangles as they are drawn, per look: `low`
 * draws one flat colour per surface, `real` the textured materials and the trim. A place buried in a solid is left out.
 */
export interface Fight { look: 'low' | 'real'; a: string; b: string; gap: number; area: number; normal: number[]; min: number[]; max: number[]; at: number[] }

/** Faces nearer than this fight at some distance: at 100 m a depth step is about 8 mm (near plane 0.08 m, 24 bits). */
export const CLOSE = 0.0045;
const CELL = 4;

interface Tri { p: number[]; look: string; n: number[]; d: number; axis: number; box: number[] }

function triangles(level: Level, look: Fight['look']): Tri[] {
  const out: Tri[] = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
  for (const s of level.surfaces) {
    if (s.moving || (look === 'low' && s.realOnly)) continue;
    s.mesh.updateWorldMatrix(true, false);
    const g = s.mesh.geometry, pos = g.getAttribute('position'), index = g.index, total = index?.count ?? pos.count;
    const groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const { start, count, materialIndex = 0 } of groups) {
      const tag = s.materials[materialIndex] ?? null;
      if (look === 'real' && tag === null) continue;
      for (let i = start; i + 2 < start + count; i += 3) {
        const c = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
        c.forEach((id, k) => v[k]!.fromBufferAttribute(pos, id).applyMatrix4(s.mesh.matrixWorld));
        n.subVectors(v[1]!, v[0]!).cross(e.subVectors(v[2]!, v[0]!));
        if (n.length() < 1e-7) continue;
        n.normalize();
        const colour = look === 'low' ? `${SURF[s.surf].toString(16).padStart(6, '0')}${s.glow ? '*' : ''}`
          : `${tag}/${s.surf}${s.glow ? '*' : ''}${s.colours ? `#${[0, 1, 2].map(k => s.colours![3 * c[0]! + k]!.toFixed(2)).join()}` : ''}`;
        const abs = n.toArray().map(Math.abs), axis = abs.indexOf(Math.max(...abs));
        const p = v.flatMap(q => q.toArray());
        out.push({ p, look: colour, n: n.toArray(), d: n.dot(v[0]!), axis,
          box: [0, 1, 2].flatMap(k => [Math.min(p[k]!, p[3 + k]!, p[6 + k]!), Math.max(p[k]!, p[3 + k]!, p[6 + k]!)]) });
      }
    }
  }
  return out;
}

/** The shared part of two triangles seen along `axis`: its corners in that plane. */
function clip(a: Tri, b: Tri): [number, number][] {
  const [u, w] = [0, 1, 2].filter(k => k !== a.axis) as [number, number];
  const flat = (t: Tri): [number, number][] => [0, 3, 6].map(k => [t.p[k + u]!, t.p[k + w]!]);
  let poly = flat(a);
  const q = flat(b), turn = Math.sign((q[1]![0] - q[0]![0]) * (q[2]![1] - q[0]![1]) - (q[1]![1] - q[0]![1]) * (q[2]![0] - q[0]![0]));
  for (let i = 0; i < 3 && poly.length; i++) {
    const [ax, ay] = q[i]!, [bx, by] = q[(i + 1) % 3]!;
    const side = (p: [number, number]): number => turn * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax));
    const next: [number, number][] = [];
    poly.forEach((p, k) => {
      const r = poly[(k + 1) % poly.length]!, sp = side(p), sr = side(r);
      if (sp >= 0) next.push(p);
      if ((sp > 0 && sr < 0) || (sp < 0 && sr > 0)) { const t = sp / (sp - sr); next.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]); }
    });
    poly = next;
  }
  return poly;
}
const areaOf = (p: [number, number][]): number => Math.abs(p.reduce((sum, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]!; return sum + x * b - a * y; }, 0)) / 2;

export function fights(level: Level, world: World, look: Fight['look'], close = CLOSE): Fight[] {
  const cells = new Map<string, Tri[]>(), tris = triangles(level, look), found = new Map<string, Fight>();
  const { minX, maxX, minZ, maxZ } = level.bounds;
  const solid = (x: number, y: number, z: number): boolean => world.boxes.some(b => x > b.min.x && x < b.max.x && y > b.min.y && y < b.max.y && z > b.min.z && z < b.max.z);
  for (const t of tris) {
    const facing = `${t.axis}${t.n[t.axis]! > 0 ? '+' : '-'}`, [u, w] = [0, 1, 2].filter(k => k !== t.axis) as [number, number];
    // Filed under every cell its box touches; a pair is taken in the cell its shared corner is in, so once.
    for (let i = Math.floor(t.box[2 * u]! / CELL); i <= Math.floor(t.box[2 * u + 1]! / CELL); i++)
      for (let j = Math.floor(t.box[2 * w]! / CELL); j <= Math.floor(t.box[2 * w + 1]! / CELL); j++) {
        const key = `${facing}|${i}|${j}`, list = cells.get(key);
        if (list) list.push(t); else cells.set(key, [t]);
      }
  }
  for (const [key, list] of cells) {
    const [, ci, cj] = key.split('|').map(Number);
    list.sort((a, b) => a.box[2 * a.axis]! - b.box[2 * b.axis]!);
    list.forEach((a, i) => {
      const [u, w] = [0, 1, 2].filter(k => k !== a.axis) as [number, number];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (b.box[2 * a.axis]! > a.box[2 * a.axis + 1]! + close) break;
        if (a.look === b.look) continue;
        if (a.n[0]! * b.n[0]! + a.n[1]! * b.n[1]! + a.n[2]! * b.n[2]! < 0.99999 || Math.abs(a.d - b.d) > close) continue;
        const lo = [Math.max(a.box[2 * u]!, b.box[2 * u]!), Math.max(a.box[2 * w]!, b.box[2 * w]!)];
        if (Math.floor(lo[0]! / CELL) !== ci || Math.floor(lo[1]! / CELL) !== cj) continue;
        const poly = clip(a, b), area = areaOf(poly);
        if (area < 0.0004) continue;
        const cu = poly.reduce((s, p) => s + p[0], 0) / poly.length, cw = poly.reduce((s, p) => s + p[1], 0) / poly.length;
        const at = [0, 0, 0]; at[u] = cu; at[w] = cw; at[a.axis] = (a.d - a.n[u]! * cu - a.n[w]! * cw) / a.n[a.axis]!;
        const [x, y, z] = at.map((c, k) => c + a.n[k]! * 0.02) as [number, number, number];
        if (x < minX || x > maxX || z < minZ || z > maxZ || y < 0 || solid(x, y, z)) continue;
        const names = [a.look, b.look].sort() as [string, string], id = [names, a.n.map(c => c.toFixed(2)), Math.round(a.d * 50), Math.floor(at[u]! / 12), Math.floor(at[w]! / 12)].join('|');
        const gap = Math.abs(a.d - b.d), old = found.get(id);
        if (!old) found.set(id, { look, a: names[0], b: names[1], gap, area, normal: a.n.map(c => +c.toFixed(2)), min: [...at], max: [...at], at });
        const f = found.get(id)!;
        if (old) { f.area += area; f.gap = Math.min(f.gap, gap); }
        for (const [pu, pw] of poly) {
          f.min[u] = Math.min(f.min[u]!, pu); f.max[u] = Math.max(f.max[u]!, pu); f.min[w] = Math.min(f.min[w]!, pw); f.max[w] = Math.max(f.max[w]!, pw);
        }
      }
    });
  }
  return [...found.values()].sort((p, q) => q.area - p.area);
}
