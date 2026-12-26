import * as THREE from 'three';
import type { World } from '../physics';
import type { Level } from '../types';

/**
 * Two faces of a map in one plane that look different flicker as the view moves (z-fighting): a wall's top level with
 * the roof slab it carries, a pillar flush with a floor's edge. Maps are put together from boxes, so it happens
 * wherever two of them end at the same height. `partPlanes` runs once a map's pieces are all there: of each such pair
 * the smaller face goes `STEP` into its own piece, so the larger one covers it. Only what is drawn moves; the colliders,
 * and so play, stay as they were built. tests/worlds.test.ts checks the finished maps with a finder of its own.
 */

/** A piece as it was drawn: triangles `first` to `first + count` of a geometry, and what they look like on each look (null: not drawn). */
export interface Piece {
  geometry: THREE.BufferGeometry;
  /** Set for a piece that keeps its own place; a merged piece's geometry is in the world's. */
  object: THREE.Object3D | null;
  first: number;
  count: number;
  low: string | null;
  real: string | null;
}

/** Faces nearer than this fight at some distance (at 80 m the depth buffer's step is about 5 mm). */
const CLOSE = 0.005;
/** How far a face goes in: over a depth step at any distance on a map, too little to see. */
const STEP = 0.012;
/** What must be left of a thin piece; one with less to spare comes forward instead. */
const LEFT = 0.008;
const FORWARD = 0.007;
/** The furthest two faces can start apart and still meet. */
const REACH = 6 * STEP + CLOSE;
/** An overlap smaller than this (m²) is a corner's rounding. */
const SPECK = 1e-5;

type Triple = [number, number, number];
interface Face { piece: Piece; n: Triple; d: number; rect: [number, number, number, number]; tris: number[]; area: number; u: number; w: number; axis: number; deep: number; moved: number; foes: Face[] }

const point = new THREE.Vector3(), normal = new THREE.Vector3(), corner = new Float64Array(9);

/** The part two triangles share, both given by their corners in the plane: `[area, middle u, middle w]`. */
function shared(a: readonly number[], b: readonly number[]): Triple {
  let poly = a.slice();
  const turn = Math.sign((b[2]! - b[0]!) * (b[5]! - b[1]!) - (b[3]! - b[1]!) * (b[4]! - b[0]!));
  for (let i = 0; i < 3 && poly.length; i++) {
    const ax = b[2 * i]!, ay = b[2 * i + 1]!, bx = b[(2 * i + 2) % 6]!, by = b[(2 * i + 3) % 6]!, next: number[] = [];
    for (let k = 0; k < poly.length; k += 2) {
      const px = poly[k]!, py = poly[k + 1]!, qx = poly[(k + 2) % poly.length]!, qy = poly[(k + 3) % poly.length]!;
      const p = turn * ((bx - ax) * (py - ay) - (by - ay) * (px - ax)), q = turn * ((bx - ax) * (qy - ay) - (by - ay) * (qx - ax));
      if (p >= 0) next.push(px, py);
      if ((p > 0 && q < 0) || (p < 0 && q > 0)) { const t = p / (p - q); next.push(px + (qx - px) * t, py + (qy - py) * t); }
    }
    poly = next;
  }
  let area = 0, u = 0, w = 0;
  for (let k = 0; k < poly.length; k += 2) {
    area += poly[k]! * poly[(k + 3) % poly.length]! - poly[k + 1]! * poly[(k + 2) % poly.length]!;
    u += poly[k]!; w += poly[k + 1]!;
  }
  const n = poly.length / 2 || 1;
  return [Math.abs(area) / 2, u / n, w / n];
}

/** A piece's flat faces, each with its triangles as corners in its plane (six numbers a triangle). */
function facesOf(piece: Piece, add: (key: number, face: Face) => void): void {
  const position = piece.geometry.getAttribute('position').array, index = piece.geometry.index?.array, m = piece.object?.matrixWorld.elements;
  const faces: Face[] = [];
  let face: Face | undefined;
  for (let i = 3 * piece.first; i < 3 * (piece.first + piece.count); i += 3) {
    for (let k = 0; k < 3; k++) {
      const at = 3 * (index ? index[i + k]! : i + k), x = position[at]!, y = position[at + 1]!, z = position[at + 2]!;
      if (m) for (let r = 0; r < 3; r++) corner[3 * k + r] = m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!;
      else { corner[3 * k] = x; corner[3 * k + 1] = y; corner[3 * k + 2] = z; }
    }
    const ax = corner[3]! - corner[0]!, ay = corner[4]! - corner[1]!, az = corner[5]! - corner[2]!, bx = corner[6]! - corner[0]!, by = corner[7]! - corner[1]!, bz = corner[8]! - corner[2]!;
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    const size = Math.sqrt(x * x + y * y + z * z);
    if (size < 1e-7) continue;
    x /= size; y /= size; z /= size;
    const d = x * corner[0]! + y * corner[1]! + z * corner[2]!, same = (f: Face): boolean => Math.abs(f.d - d) < 0.001 && f.n[0] * x + f.n[1] * y + f.n[2] * z > 0.99999;
    // A quad's two triangles come one after the other.
    if (!face || !same(face)) face = faces.find(same);
    if (!face) {
      const px = Math.abs(x), py = Math.abs(y), pz = Math.abs(z), axis = py >= px && py >= pz ? 1 : px >= pz ? 0 : 2;
      faces.push(face = { piece, n: [x, y, z], d, rect: [Infinity, -Infinity, Infinity, -Infinity], tris: [], area: 0, axis, u: axis === 0 ? 1 : 0, w: axis === 2 ? 1 : 2, deep: 0, moved: 0, foes: [] });
      add((Math.round(x * 50) + 50) * 10201 + (Math.round(y * 50) + 50) * 101 + Math.round(z * 50) + 50, face);
    }
    const { rect } = face;
    for (let k = 0; k < 9; k += 3) {
      const u = corner[k + face.u]!, w = corner[k + face.w]!;
      if (u < rect[0]) rect[0] = u;
      if (u > rect[1]) rect[1] = u;
      if (w < rect[2]) rect[2] = w;
      if (w > rect[3]) rect[3] = w;
      face.tris.push(u, w);
    }
    face.area += size / 2;
  }
}

const along = (n: Triple, p: THREE.Vector3): number => n[0] * p.x + n[1] * p.y + n[2] * p.z;

/** How far a piece goes back from one of its faces. */
function depthOf({ piece, n, d }: Face): number {
  const position = piece.geometry.getAttribute('position'), index = piece.geometry.index;
  let low = d;
  for (let i = 3 * piece.first; i < 3 * (piece.first + piece.count); i++) {
    point.fromBufferAttribute(position, index ? index.getX(i) : i);
    if (piece.object) point.applyMatrix4(piece.object.matrixWorld);
    low = Math.min(low, along(n, point));
  }
  return d - low;
}

/** Take a face `by` metres along its own normal: every corner of the piece in its plane, so the sides follow. */
function shift({ piece, n, d }: Face, by: number): void {
  const position = piece.geometry.getAttribute('position'), index = piece.geometry.index, done = new Set<number>();
  const back = piece.object?.matrixWorld.clone().invert();
  for (let i = 3 * piece.first; i < 3 * (piece.first + piece.count); i++) {
    const id = index ? index.getX(i) : i;
    if (done.has(id)) continue;
    done.add(id);
    point.fromBufferAttribute(position, id);
    if (piece.object) point.applyMatrix4(piece.object.matrixWorld);
    if (Math.abs(along(n, point) - d) > 0.001) continue;
    point.addScaledVector(normal.fromArray(n), by);
    if (back) point.applyMatrix4(back);
    position.setXYZ(id, point.x, point.y, point.z);
  }
  position.needsUpdate = true;
}

const differ = (a: Piece, b: Piece): boolean => (a.low !== null && b.low !== null && a.low !== b.low) || (a.real !== null && b.real !== null && a.real !== b.real);

/** Whether two parallel faces cover one another, and somewhere it can be seen (`seen`: not inside a solid, nor off the map). */
function meet(a: Face, b: Face, seen: (face: Face, u: number, w: number) => boolean): boolean {
  if (Math.min(a.rect[1], b.rect[1]) - Math.max(a.rect[0], b.rect[0]) < 1e-4 || Math.min(a.rect[3], b.rect[3]) - Math.max(a.rect[2], b.rect[2]) < 1e-4) return false;
  for (let i = 0; i < a.tris.length; i += 6) for (let j = 0; j < b.tris.length; j += 6) {
    const [area, u, w] = shared(a.tris.slice(i, i + 6), b.tris.slice(j, j + 6));
    if (area > SPECK && seen(a, u, w)) return true;
  }
  return false;
}

/** Part the map's coplanar faces; returns how many it moved. */
export function partPlanes(pieces: readonly Piece[], level: Level, world: World): number {
  const parallel = new Map<number, Face[]>();
  const add = (key: number, face: Face): void => { const list = parallel.get(key); if (list) list.push(face); else parallel.set(key, [face]); };
  for (const piece of pieces) {
    piece.object?.updateWorldMatrix(true, false);
    facesOf(piece, add);
  }
  const { minX, maxX, minZ, maxZ } = level.bounds;
  const seen = (face: Face, u: number, w: number): boolean => {
    const { n, axis } = face;
    point.setComponent(face.u, u); point.setComponent(face.w, w);
    point.setComponent(axis, (face.d - n[face.u]! * u - n[face.w]! * w) / n[axis]!);
    const { x, y, z } = point.addScaledVector(normal.fromArray(n), 0.02);
    if (x < minX || x > maxX || z < minZ || z > maxZ || y < 0) return false;
    return !world.boxes.some(b => x > b.min.x && x < b.max.x && y > b.min.y && y < b.max.y && z > b.min.z && z < b.max.z);
  };
  const anywhere = (): boolean => true;
  let moved = 0;
  for (const list of parallel.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.d - b.d);
    const fighting = new Set<Face>();
    // Faces in one plane swept along it, so a street's thousand are not each held against all the others.
    for (let from = 0, to; from < list.length; from = to) {
      to = from + 1;
      while (to < list.length && list[to]!.d - list[to - 1]!.d <= CLOSE) to++;
      if (to - from < 2) continue;
      const flat = list.slice(from, to).sort((a, b) => a.rect[0] - b.rect[0]);
      for (let i = 0; i < flat.length; i++) for (let j = i + 1, a = flat[i]!; j < flat.length && flat[j]!.rect[0] < a.rect[1]; j++) {
        const b = flat[j]!;
        if (a.rect[3] - b.rect[2] < 1e-4 || b.rect[3] - a.rect[2] < 1e-4 || Math.abs(a.d - b.d) > CLOSE || a.piece === b.piece || !differ(a.piece, b.piece) || !meet(a, b, seen)) continue;
        a.foes.push(b); b.foes.push(a);
        fighting.add(a); fighting.add(b);
      }
    }
    // The face that stays is placed first: one too thin to give way, then one Low draws too, then the larger.
    const order = [...fighting];
    for (const face of order) face.deep = depthOf(face);
    const thin = (face: Face): boolean => face.deep < STEP + LEFT;
    order.sort((a, b) => Number(thin(b)) - Number(thin(a)) || Number(b.piece.low !== null) - Number(a.piece.low !== null) || b.area - a.area);
    const placed = new Set<Face>();
    for (const face of order) {
      // Every face near enough to be met wherever either of them ends up.
      const at = list.indexOf(face), around: Face[] = [];
      for (const way of [-1, 1]) for (let i = at + way; list[i] && Math.abs(list[i]!.d - face.d) < REACH; i += way) {
        const other = list[i]!;
        if (other.piece !== face.piece && other.rect[0] < face.rect[1] && other.rect[1] > face.rect[0] && other.rect[2] < face.rect[3] && other.rect[3] > face.rect[2] && differ(face.piece, other.piece) && !face.foes.includes(other)) around.push(other);
      }
      const free = (by: number): boolean => face.foes.every(foe => !placed.has(foe) || Math.abs(face.d + by - foe.d - foe.moved) > CLOSE)
        && (by === 0 || around.every(other => Math.abs(face.d + by - other.d - other.moved) > CLOSE || !meet(face, other, anywhere)));
      const steps = thin(face) ? [0, FORWARD, 2 * FORWARD, 3 * FORWARD] : [0, -STEP, -2 * STEP, -3 * STEP, FORWARD, 2 * FORWARD].filter(by => face.deep + by >= LEFT);
      const by = steps.find(free) ?? 0;
      face.moved = by;
      placed.add(face);
    }
    // Moved last: a face's plane is how its corners are found.
    for (const face of placed) if (face.moved) { shift(face, face.moved); moved++; }
  }
  return moved;
}
