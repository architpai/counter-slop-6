import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TONE } from '../render/index';
import { ATMOSPHERE, GRADE, REAL_GRADE } from '../render/palette';
import type { BuildOpts, Gap, LevelBuilder, MarkerKind } from './build';

/**
 * SHIBUYA (docs/shibuya.md): the scramble crossing and the streets round it outdoors, the station's three floors
 * indoors, the JR viaduct along the east side and Shibuya Stream's river walk below the street in the south.
 * North is −Z. Same geometry in solo and arena; every collider comes from fixed tables, so every peer builds the
 * same map.
 */

type Point = readonly [number, number, number];
/** x1, z1, x2, z2 */
type Rect = readonly [number, number, number, number];

export const P = 72;
/** Station 2F, the JR deck and platform walkways, the JR train's floor. */
export const F2 = 7;
/** The Ginza Line platform and its viaduct. */
export const F3 = 13.5;
/** QFRONT's café floor. */
export const CAFE = 5;
/** Shibuya Stream's river walk. */
export const RIVER = -3;
/** Pavements, the plaza and the station's ground floor. */
const KERB = 0.15;
/** The south street's edge, where the river walk drops away. */
export const EDGE = 55.6;

const ASPHALT: BuildOpts = { mat: 'road', material: 'asphalt' };
const PAVE: BuildOpts = { mat: 'paving', material: 'paving' };
const TILE: BuildOpts = { mat: 'plaster', material: 'tile' };
const CONCRETE: BuildOpts = { mat: 'blockAlt', material: 'concrete' };
const CAST: BuildOpts = { mat: 'plaster', material: 'cast-concrete' };
const RENDER: BuildOpts = { mat: 'block', material: 'plaster' };
/** Facade finishes, so neighbours differ on the flat look too: cool grey, silver, grey-blue and cream tile. */
const TILED_FACADE: BuildOpts = { mat: 'plaster', material: 'tile' };
const SILVER_TILE: BuildOpts = { mat: 'metal', material: 'tile' };
const GREY_TILE: BuildOpts = { mat: 'blockAlt', material: 'tile' };
const CREAM_TILE: BuildOpts = { mat: 'siding', material: 'tile' };
const DEEP: BuildOpts = { mat: 'blockDeep', material: 'cast-concrete' };
const STEEL: BuildOpts = { mat: 'metal', material: 'steel' };
const SILVER: BuildOpts = { mat: 'metal', material: 'painted-metal' };
const TREADS: BuildOpts = { mat: 'metal', material: 'tread-plate' };
/**
 * A look for detail left out of the bake (`unbaked`): window bands, glass, signs, screens, lamps, wires, the mural.
 * Hundreds of small faces, each a lightmap chart with its own padding, took a third of the atlas and halved the map's
 * lightmap resolution; probe-lit and merged per look (`unbakedDetail`), like the skyline, they cost a draw call each.
 */
type Look = BuildOpts & { unbaked?: true };
const PAINT: BuildOpts = { mat: 'block', noCollide: true, material: 'road-paint' };
const YELLOW_PAINT: BuildOpts = { mat: 'accent', noCollide: true, material: 'road-paint' };
const GLASS: Look = { tone: TONE.DARK, noCollide: true, material: 'glass', unbaked: true };
const DARK: Look = { mat: 'dark', noCollide: true, material: 'painted-metal', unbaked: true };
const STEEL_DETAIL: Look = { mat: 'metal', noCollide: true, material: 'steel', unbaked: true };
const PLASTIC = (mat: BuildOpts['mat'], collide = false): Look =>
  ({ mat, material: 'plastic', ...(collide ? {} : { noCollide: true, unbaked: true }) });
const SIGN = (tone: number): Look => ({ tone, noCollide: true, material: 'plastic', unbaked: true });
const WATER: BuildOpts = { surface: 'water', noCollide: true, material: 'water' };
const SPRAY: BuildOpts = { surface: 'water', noCollide: true, material: 'spray' };
const FOLIAGE: BuildOpts = { mat: 'foliage', noCollide: true, material: 'foliage' };
const BARK: BuildOpts = { mat: 'wood', material: 'bark' };
/** Hachikō's bronze, gone green-grey. */
const BRONZE: BuildOpts = { mat: 'blockDeep', material: 'painted-metal' };

/** Paint on a floor (`y` its top): one upward face, an overlay of the floor's collider, `angle` round Y. */
function paint(b: LevelBuilder, x: number, y: number, z: number, w: number, d: number, opts: BuildOpts = PAINT, angle = 0) {
  b.mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), [x, y + 0.004, z], { ...opts, ...(angle ? { rotation: new THREE.Euler(0, angle, 0) } : {}) });
}

function markers(b: LevelBuilder, kind: MarkerKind, points: readonly Point[]) {
  for (const point of points) b.marker(kind, ...point);
}

/** `rect` less every hole, as rectangles: cut along X at each hole edge, then each strip along Z. */
export function minus(rect: Rect, holes: readonly Rect[]): Rect[] {
  const [x1, z1, x2, z2] = rect;
  const cuts = [...new Set([x1, x2, ...holes.flatMap(h => [h[0], h[2]]).map(x => Math.max(x1, Math.min(x2, x)))])].sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!, c = cuts[i]!, mid = (a + c) / 2;
    if (c - a < 0.005) continue;
    const spans = holes.filter(h => h[0] < mid && h[2] > mid).map(h => [Math.max(z1, h[1]), Math.min(z2, h[3])] as const)
      .filter(s => s[1] > s[0]).sort((p, q) => p[0] - q[0]);
    let from = z1;
    for (const [s0, s1] of spans) {
      if (s0 - from > 0.005) out.push([a, from, c, s0]);
      from = Math.max(from, s1);
    }
    if (z2 - from > 0.005) out.push([a, from, c, z2]);
  }
  return out;
}

function slab(b: LevelBuilder, rect: Rect, top: number, thickness: number, opts: BuildOpts, holes: readonly Rect[] = []) {
  for (const r of minus(rect, holes)) b.slab(r[0], r[1], r[2], r[3], top, thickness, opts);
}

/** A walled box with open faces: four walls of `t` inside the footprint, each with its own gaps. */
function shell(b: LevelBuilder, [x1, z1, x2, z2]: Rect, base: number, height: number, t: number, opts: BuildOpts,
  gaps: { n?: Gap[]; s?: Gap[]; w?: Gap[]; e?: Gap[] } = {}) {
  b.wall('x', x1, x2, z1 + t / 2, base, height, t, gaps.n ?? [], opts);
  b.wall('x', x1, x2, z2 - t / 2, base, height, t, gaps.s ?? [], opts);
  b.wall('z', z1 + t, z2 - t, x1 + t / 2, base, height, t, gaps.w ?? [], opts);
  b.wall('z', z1 + t, z2 - t, x2 - t / 2, base, height, t, gaps.e ?? [], opts);
}

/** Bands of dark glass round a solid block, one per storey, visual only. */
function windowBands(b: LevelBuilder, [x1, z1, x2, z2]: Rect, from: number, to: number, storey: number, skip: readonly ('n' | 's' | 'w' | 'e')[] = []) {
  const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  for (let y = from; y + 1.6 <= to; y += storey) {
    if (!skip.includes('n')) b.box(cx, y, z1 - 0.03, w - 1.2, 1.6, 0.06, GLASS);
    if (!skip.includes('s')) b.box(cx, y, z2 + 0.03, w - 1.2, 1.6, 0.06, GLASS);
    if (!skip.includes('w')) b.box(x1 - 0.03, y, cz, 0.06, 1.6, d - 1.2, GLASS);
    if (!skip.includes('e')) b.box(x2 + 0.03, y, cz, 0.06, 1.6, d - 1.2, GLASS);
  }
}

/** A roof's parapet, 1 m, with an opening where a stair arrives. */
function parapet(b: LevelBuilder, [x1, z1, x2, z2]: Rect, top: number, opts: BuildOpts, gaps: { n?: Gap[]; s?: Gap[]; w?: Gap[]; e?: Gap[] } = {}) {
  shell(b, [x1, z1, x2, z2], top, 1, 0.3, opts, gaps);
}

/**
 * A steel switchback fire stair against a wall along X: the first flight climbs from `x0` along `dir` in lane A,
 * a landing spans both lanes, the second flight climbs back to `x0` in lane B (against the wall), level with the roof.
 */
function fireStair(b: LevelBuilder, x0: number, dir: 1 | -1, laneA: number, laneB: number, rise: number, n: number) {
  const run = 0.45, width = 1.6, half = rise / 2, x1 = x0 + dir * n * run;
  const opts = { ...TREADS, rise: half / n, run };
  b.stairs(x0, 0, laneA, dir > 0 ? '+x' : '-x', n, width, opts);
  const lo = Math.min(laneA, laneB) - width / 2, hi = Math.max(laneA, laneB) + width / 2;
  b.slab(Math.min(x1, x1 + 2 * dir), lo, Math.max(x1, x1 + 2 * dir), hi, half, 0.3, TREADS);
  b.stairs(x1, half, laneB, dir > 0 ? '-x' : '+x', n, width, opts);
  // The posts under the landing.
  for (const z of [lo + 0.1, hi - 0.1]) b.box(x1 + 1.9 * dir, 0, z, 0.15, half - 0.3, 0.15, { ...DARK, material: 'steel' });
}

/**
 * A train car on its floor `y`: walls with doors and open windows, bench seats, a roof you can stand on and the
 * line's colour band. Along `axis` from `a1` to `a2`, centred on `c` across it.
 */
function trainCar(b: LevelBuilder, axis: 'x' | 'z', a1: number, a2: number, c: number, y: number, width: number,
  doorsAt: readonly number[], body: BuildOpts, band: BuildOpts) {
  const t = 0.12, h = 2.9, length = a2 - a1;
  const doors: Gap[] = doorsAt.map(d => [a1 + d, a1 + d + 1.3, 0, 2.05]);
  const windows: Gap[] = [];
  const edges = [0.5, ...doorsAt.flatMap(d => [d - 0.3, d + 1.6]), length - 0.5];
  for (let i = 0; i + 1 < edges.length; i += 2) windows.push([a1 + edges[i]!, a1 + edges[i + 1]!, 0.95, 2.15]);
  const gaps = [...doors, ...windows];
  const across = axis === 'x' ? 'z' : 'x';
  for (const side of [-1, 1]) b.wall(axis, a1, a2, c + side * (width / 2 - t / 2), y, h, t, gaps, body);
  for (const end of [a1 + t / 2, a2 - t / 2]) b.wall(across, c - width / 2 + t, c + width / 2 - t, end, y, h, t, [[c - 0.45, c + 0.45, 0.95, 2.15]], body);
  const box = (along: number, alongW: number, at: number, atW: number, yy: number, hh: number, opts: BuildOpts) =>
    axis === 'x' ? b.box(along, yy, at, alongW, hh, atW, opts) : b.box(at, yy, along, atW, hh, alongW, opts);
  box((a1 + a2) / 2, length, c, width, y + h, 0.3, { ...body });
  // Bench seats along both sides between the doors.
  const seat = { mat: 'boss', material: 'fabric' } as const satisfies BuildOpts;
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const s0 = a1 + edges[i]! + 0.2, s1 = a1 + edges[i + 1]! - 0.2;
    if (s1 - s0 < 0.8) continue;
    for (const side of [-1, 1]) box((s0 + s1) / 2, s1 - s0, c + side * (width / 2 - t - 0.2), 0.38, y, 0.45, seat);
  }
  // The band outside, under the windows.
  for (const side of [-1, 1]) {
    box((a1 + a2) / 2, length, c + side * (width / 2 + 0.02), 0.04, y + 0.45, 0.35, band);
  }
}

/** A Japanese traffic signal: a pole, an arm and a horizontal three-lamp head (blue, amber, red). */
function signal(b: LevelBuilder, x: number, z: number, armX: number, armZ: number) {
  b.box(x, 0, z, 0.28, 5.6, 0.28, { ...STEEL, noNav: true });
  const length = Math.hypot(armX, armZ), alongX = Math.abs(armX) > Math.abs(armZ);
  b.box(x + armX / 2, 5.2, z + armZ / 2, alongX ? length : 0.16, 0.16, alongX ? 0.16 : length, STEEL_DETAIL);
  const hx = x + armX, hz = z + armZ;
  b.box(hx, 4.75, hz, alongX ? 0.36 : 1.3, 0.42, alongX ? 1.3 : 0.36, DARK);
  [TONE.PRIMARY, TONE.ACCENT, TONE.HOSTILE].forEach((tone, i) => {
    const off = (i - 1) * 0.4;
    b.sphere(hx + (alongX ? 0 : off), 4.96, hz + (alongX ? off : 0), 0.13, SIGN(tone));
  });
  // The pedestrian signal under it, the walking man's box.
  b.box(x, 2.6, z, 0.4, 0.8, 0.4, DARK);
}

/** A 5 x 7 pixel font, the rows top first: the lettering of the map's signs, LED-style. */
const FONT: Readonly<Record<string, readonly string[]>> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
};
/** Reading to the right, seen from in front of a face: which way along the wall that is. */
const READS: Readonly<Record<'n' | 's' | 'w' | 'e', 1 | -1>> = { n: -1, s: 1, w: 1, e: -1 };

/**
 * Lettering on a face (`plane`, facing `face`), centred on `along` with its foot at `y`: a box per run of lit pixels,
 * `px` metres a pixel, standing 3 cm proud. `vertical` stacks the letters top to bottom.
 */
function lettering(b: LevelBuilder, text: string, face: 'n' | 's' | 'w' | 'e', plane: number, along: number, y: number, px: number,
  look: BuildOpts, vertical = false) {
  const alongX = face === 'n' || face === 's', out = face === 'n' || face === 'w' ? -1 : 1, dir = READS[face];
  const chars = [...text.toUpperCase()], step = 6 * px, lines = 8 * px;
  const width = vertical ? 5 * px : chars.length * step - px, height = vertical ? chars.length * lines - px : 7 * px;
  chars.forEach((ch, k) => {
    const rows = FONT[ch];
    if (!rows) throw new Error(`lettering: no glyph for ${ch}`);
    const left = along - dir * width / 2 + (vertical ? 0 : dir * k * step);
    const top = y + height - (vertical ? k * lines : 0);
    rows.forEach((row, r) => {
      for (const run of row.matchAll(/1+/g)) {
        const a = left + dir * (run.index! + run[0].length / 2) * px, len = run[0].length * px;
        const at = plane + out * 0.015, yy = top - (r + 1) * px;
        if (alongX) b.box(a, yy, at, len, px, 0.03, look);
        else b.box(at, yy, a, 0.03, px, len, look);
      }
    });
  });
}

/** A drinks vending machine against a wall: white or coloured body, a lit row of sample cans. */
function vending(b: LevelBuilder, x: number, z: number, face: 'n' | 's' | 'w' | 'e', colour: BuildOpts['mat']) {
  const alongX = face === 'n' || face === 's', w = alongX ? 1.05 : 0.75, d = alongX ? 0.75 : 1.05;
  b.box(x, 0, z, w, 1.85, d, PLASTIC(colour, true));
  const fx = face === 'w' ? -1 : face === 'e' ? 1 : 0, fz = face === 'n' ? -1 : face === 's' ? 1 : 0;
  const px = x + fx * (d / 2 + 0.01), pz = z + fz * (d / 2 + 0.01);
  b.box(px, 1.05, pz, alongX ? 0.85 : 0.04, 0.55, alongX ? 0.04 : 0.85, PLASTIC('metal'));
  b.box(px, 0.25, pz, alongX ? 0.6 : 0.04, 0.2, alongX ? 0.04 : 0.6, DARK);
}

/** A bright billboard screen on a facade: a dark frame and a panel standing proud of the wall. */
function screen(b: LevelBuilder, face: 'n' | 's' | 'w' | 'e', plane: number, a1: number, a2: number, y: number, h: number, panel: BuildOpts['mat']) {
  const alongX = face === 'n' || face === 's', out = face === 'n' || face === 'w' ? -1 : 1, mid = (a1 + a2) / 2, len = a2 - a1;
  const at = (depth: number, offset: number) => plane + out * (offset + depth / 2);
  if (alongX) {
    b.box(mid, y - 0.3, at(0.5, 0), len + 0.6, h + 0.6, 0.5, { ...DARK, noCollide: true });
    b.box(mid, y, at(0.05, 0.5), len, h, 0.05, PLASTIC(panel));
  } else {
    b.box(at(0.5, 0), y - 0.3, mid, 0.5, h + 0.6, len + 0.6, { ...DARK, noCollide: true });
    b.box(at(0.05, 0.5), y, mid, 0.05, h, len, PLASTIC(panel));
  }
}

/** Shop signs hung out over a street, one above the other (tategaki). */
function verticalSigns(b: LevelBuilder, x: number, z: number, alongX: boolean, from: number, n: number, seed: number) {
  const tones = [TONE.HOSTILE, TONE.ACCENT, TONE.PRIMARY, TONE.HEAL, TONE.BOSS];
  for (let i = 0; i < n; i++) {
    const tone = tones[(seed + i) % tones.length]!;
    b.box(x, from + i * 2.6, z, alongX ? 0.7 : 0.25, 2.2, alongX ? 0.25 : 0.7, SIGN(tone));
  }
}

/** An icosahedron, indexed (three's comes without an index, and the level merges indexed pieces). */
function canopy(r: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(r, 0);
  geometry.setIndex([...Array(geometry.getAttribute('position').count).keys()]);
  return geometry;
}

/** A street tree in a granite planter. */
function tree(b: LevelBuilder, x: number, z: number, base = KERB) {
  b.box(x, base, z, 2.6, 0.55, 2.6, CONCRETE);
  b.box(x, base + 0.55, z, 0.4, 3.2, 0.4, { ...BARK, noNav: true });
  // Low-poly canopies (an icosahedron each): a smooth sphere's every face would be a lightmap chart of its own.
  b.mesh(canopy(2.2).scale(1, 0.85, 1), [x, base + 4.6, z], FOLIAGE);
  b.mesh(canopy(1.5), [x + 0.9, base + 3.8, z - 0.4], FOLIAGE);
}

/** A utility pole with its transformer and crossarm, and the sagging wires to the next one. */
function pole(b: LevelBuilder, x: number, z: number) {
  b.cylinder(x, 0, z, 0.18, 9, { ...CAST, segments: 8, noNav: true });
  b.box(x, 8.2, z, 1.8, 0.12, 0.12, DARK);
  b.cylinder(x + 0.35, 6.6, z, 0.3, 0.9, { ...STEEL_DETAIL, segments: 8 });
}

function wires(b: LevelBuilder, from: Point, to: Point, sag: number, n = 8) {
  const dx = (to[0] - from[0]) / n, dz = (to[2] - from[2]) / n, len = Math.hypot(dx, dz);
  const rotation = new THREE.Euler(0, -Math.atan2(dz, dx), 0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const y = from[1] + (to[1] - from[1]) * t - sag * Math.sin(Math.PI * t);
    b.mesh(new THREE.BoxGeometry(len + 0.04, 0.04, 0.04), [from[0] + dx * (i + 0.5), y, from[2] + dz * (i + 0.5)], { ...DARK, rotation });
  }
}

/**
 * The builder as the map sees it: a piece whose look is `unbaked` goes to the detail meshes instead of the merged,
 * baked level. Every primitive (box, wall, sphere, cylinder) draws through `mesh`, so only `mesh` is wrapped.
 */
function unbakedDetail(b: LevelBuilder): { builder: LevelBuilder; flush(): void } {
  const groups = new Map<string, { opts: BuildOpts; parts: THREE.BufferGeometry[] }>();
  const builder = new Proxy(b, {
    get(target, prop, receiver) {
      if (prop !== 'mesh') return Reflect.get(target, prop, receiver);
      return (geometry: THREE.BufferGeometry, pos: THREE.Vector3 | [number, number, number], opts: Look = {}): THREE.Mesh => {
        if (!opts.unbaked) return target.mesh(geometry, pos, opts);
        const { unbaked: _, rotation, ...look } = opts;
        const moved = new THREE.Object3D();
        if (Array.isArray(pos)) moved.position.fromArray(pos);
        else moved.position.copy(pos);
        if (rotation) moved.rotation.copy(rotation);
        moved.updateMatrix();
        geometry.applyMatrix4(moved.matrix);
        const key = JSON.stringify([look.mat, look.surface, look.tone, look.material, look.tint]);
        let group = groups.get(key);
        if (!group) groups.set(key, group = { opts: look, parts: [] });
        group.parts.push(geometry.index ? geometry : geometry);
        return new THREE.Mesh(geometry);
      };
    },
  });
  return {
    builder,
    flush() {
      for (const { opts, parts } of groups.values()) {
        const geometry = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
        for (const part of parts) part.dispose();
        if (!geometry) throw new Error('Shibuya detail could not be merged.');
        b.mesh(geometry, [0, 0, 0], { ...opts, noCollide: true, separate: true, moving: true });
      }
    },
  };
}

export function buildShibuya(level: LevelBuilder) {
  const detail = unbakedDetail(level), b = detail.builder;
  b.level.key = 'shibuya';
  b.level.playerStart.set(-4, KERB, 20);
  b.level.bounds = { minX: -P, maxX: P, minZ: -P, maxZ: P };
  // A clear winter afternoon: the sun low in the south-west, cool shade down the streets, warm light on the north
  // row's facades and screens (docs/shibuya.md).
  b.level.mood = { horizon: 0xdfe7ec, zenith: 0x4f86bd, fog: 0xd3dde4, sun: 0xffe6c4, sunIntensity: 2.15, hemiIntensity: 1,
    hemiSky: 0xadc6de, hemiGround: 0x676b72, fogNear: 55, fogFar: 240, sunDisc: true, sunDir: [-110, 95, 105],
    grade: GRADE.shibuya, sky: 'shibuya', realistic: { exposure: -0.25, grade: REAL_GRADE.shibuya, atmosphere: ATMOSPHERE.shibuya } };

  ground(b);
  crossing(b);
  northRow(b);
  west(b);
  tracks(b);
  plaza(b);
  station(b);
  markCity(b);
  stream(b);
  edges(b);
  skyline(b);
  detail.flush();

  markers(b, 'spawns', [
    [0, 0, -69], [-29, 0, -69], [-69, 0, -20], [-69, 0, 10], [69, 0, -2], [41, F2, -69], [41, F2, 69],
    [-69, RIVER, 59], [69, RIVER, 68], [-48, 0, 69], [50, F3, 46.5], [-50, F2, 40], [10, KERB, 46],
    [24, 0, -48.8], [-41, 0, -52.5],
  ]);
  markers(b, 'snipers', [[-16, 18, -22], [20, 14, -21], [-52, 24, -4], [-4, F2, 28.5], [41, F2 + 3.2, -20], [40, F3, 46.5], [-38, 11, -30]]);
  markers(b, 'pickups', [
    [-12, 0, 10], [-29, 0, -36], [-16, CAFE, -26], [-10, 0, -42], [20, 14, -30], [-50, 0, -14], [16, KERB, 44],
    [6, F2, 30], [10, F3, 40], [41, F2, 12], [-40, RIVER, 58], [0, RIVER, 68], [-50, F2, 30], [41, 0, -30],
    [22, F2, 44], [14, 0, -4],
  ]);
  markers(b, 'arenaSpawns', [
    [-29, 0, -60], [0, 0, -60], [24, 0, -48.8], [-60, 0, -20], [-60, 0, 10], [60, 0, -2], [41, F2, -55],
    [41, F2, 50], [-16, CAFE, -30], [-50, F2, 36], [10, KERB, 44], [-4, F2, 30], [12, F3, 38], [-60, RIVER, 60],
    [33, RIVER, 68], [-48, 0, 66],
  ]);
  b.level.teamSpawns = ([
    [[-66, 0, 8], [-66, 0, 11.5], [-63, 0, 8], [-63, 0, 11.5], [-50, F2, 36]],
    [[41, 0, -14], [41, 0, -11], [41, 0, 8], [41, 0, 11], [22, F2, 44]],
  ] as const).map(team => team.map(point => new THREE.Vector3(...point)));
}

// --------------------------------------------------------------- ground and streets

function ground(b: LevelBuilder) {
  // The street level, which ends at the river walk's retaining wall; the walk and the channel below it.
  b.box(0, -4, (-77 + EDGE) / 2, 154, 4, EDGE + 77, ASPHALT);
  b.box(0, -4, (EDGE + 62) / 2, 154, 1, 62 - EDGE, PAVE);
  b.box(0, -4, 63.5, 154, 0.5, 3, { mat: 'blockAlt', material: 'cast-concrete' });
  b.box(0, -4, (65 + 77) / 2, 154, 1, 12, PAVE);
  // Pavements: kerbed slabs in front of each row.
  for (const r of [
    [-32, -18, -6, -16], [6, -18, 34, -16], [-32, -16, -22, -14], [22, -16, 34, -14], [-32, -72, -26, -18],
    [-6, -72, -4.5, -18], [4.5, -72, 6, -18], [-44, -16, -22, -12], [-44, 4, -22, 6], [-30, 6, -22, 12],
    [-72, -24, -46, -22], [-72, 14, -30, 16], [-30, 50, 34, 52],
  ] as const satisfies readonly Rect[]) b.slab(r[0], r[1], r[2], r[3], KERB, KERB, PAVE);
  // Yellow tactile paving along the main pavements.
  for (const [x1, z1, x2, z2] of [[-31.6, -60, -31.3, -18.5], [-29, -15.8, -22.5, -15.5], [-40, 5.2, -22.5, 5.5],
    [-28, 13, 30, 13.3], [-6, 14, -5.7, 25]] as const) paint(b, (x1 + x2) / 2, KERB, (z1 + z2) / 2, x2 - x1, z2 - z1, YELLOW_PAINT);
}

function crossing(b: LevelBuilder) {
  // The intersection: stop lines, four zebra crossings and the two diagonals that make it a scramble.
  const zebra = (x1: number, z1: number, x2: number, z2: number, alongX: boolean) => {
    const len = alongX ? x2 - x1 : z2 - z1, n = Math.floor(len / 1.1);
    for (let i = 0; i < n; i++) {
      const a = (alongX ? x1 : z1) + 0.3 + i * 1.1;
      if (alongX) paint(b, a + 0.25, 0, (z1 + z2) / 2, 0.5, z2 - z1);
      else paint(b, (x1 + x2) / 2, 0, a + 0.25, x2 - x1, 0.5);
    }
  };
  zebra(-14, -15.5, 14, -11.5, true);
  zebra(-14, 8.5, 14, 12.5, true);
  zebra(-18.5, -10, -14.5, 7, false);
  zebra(14.5, -10, 18.5, 7, false);
  for (const sign of [-1, 1]) {
    const angle = Math.atan2(19, 26) * sign, len = Math.hypot(26, 19);
    for (let i = 0; i < 22; i++) {
      const t = (i + 0.5) / 22 - 0.5;
      paint(b, t * len * Math.cos(angle), 0, -1.5 - t * len * Math.sin(angle), 0.5, 3.2, PAINT, angle);
    }
  }
  for (const [x, z, w, d] of [[0, -11, 26, 0.3], [0, 8, 26, 0.3], [-14, -1.5, 0.3, 17], [14, -1.5, 0.3, 17]] as const) {
    paint(b, x, 0, z, w, d);
  }

  // Stopped traffic: a city bus across the middle, two taxis, a delivery van.
  bus(b, 4, -8);
  car(b, -9, 3.5, true, TONE.DARK);
  car(b, 12, 4, false, TONE.ACCENT);
  b.box(-17, 0, -6, 2.1, 2.3, 5.2, { ...RENDER, tint: 0xf4f6f8 });
  b.box(-17, 0.6, -8.66, 1.9, 0.8, 0.04, GLASS);
  // Crowd barriers, yellow and black.
  for (const [x1, z1, x2, z2] of [[-12, 6, -6, 6], [6, -13, 12, -13], [20, -14, 20, -10]] as const) {
    b.rail(x1, z1, x2, z2, 0, { mat: 'accent', material: 'painted-metal' });
  }
  // The signals at the four corners, their arms out over the road.
  signal(b, -21, -16, 4, 0);
  signal(b, 21, -16, -4, 0);
  signal(b, -21, 12.6, 4, 0);
  signal(b, 21, 12.6, -4, 0);
  signal(b, -22.5, -11, 0, 3);
  signal(b, 22.5, 6, 0, -3);
}

function bus(b: LevelBuilder, x: number, z: number) {
  b.box(x, 0.3, z, 11, 2.9, 2.5, { mat: 'block', material: 'painted-metal', tint: 0xf8fbff });
  b.collider(x, 0, z, 11, 0.3, 2.5);
  b.box(x, 1.4, z - 1.27, 10.2, 1.1, 0.04, GLASS);
  b.box(x, 1.4, z + 1.27, 10.2, 1.1, 0.04, GLASS);
  b.box(x - 5.52, 1.2, z, 0.04, 1.6, 2.2, GLASS);
  b.box(x, 0.65, z - 1.27, 11, 0.25, 0.05, SIGN(TONE.HEAL));
  b.box(x, 0.65, z + 1.27, 11, 0.25, 0.05, SIGN(TONE.HEAL));
  for (const dx of [-3.6, 3.4]) for (const s of [-1, 1]) {
    b.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10).rotateX(Math.PI / 2), [x + dx, 0.5, z + s * 1.15], { ...DARK, material: 'plastic' });
  }
}

function car(b: LevelBuilder, x: number, z: number, alongZ: boolean, tone: number) {
  const w = alongZ ? 1.75 : 4.6, d = alongZ ? 4.6 : 1.75;
  b.box(x, 0.25, z, w, 0.8, d, { tone, material: 'painted-metal' });
  b.collider(x, 0, z, w, 0.25, d);
  b.box(x, 1.05, z, alongZ ? 1.55 : 2.6, 0.6, alongZ ? 2.6 : 1.55, { tone: TONE.DARK, material: 'glass' });
  // The roof lamp of a Tokyo taxi.
  b.box(x, 1.65, z, 0.5, 0.2, 0.2, PLASTIC('accent'));
}

// --------------------------------------------------------------- north row

function northRow(b: LevelBuilder) {
  // Behind and beside Center Gai.
  b.box(-59, 0, -48, 26, 13, 48, GREY_TILE);
  windowBands(b, [-72, -72, -46, -24], 2, 13, 3.4, ['n', 'w']);
  b.box(-39, 0, -63, 14, 11, 18, { ...CAST, tint: 0xf3efe8 });
  b.box(-39, 0, -36, 14, 11, 24, { ...RENDER, tint: 0xeef2f6 });
  windowBands(b, [-46, -48, -32, -24], 2.4, 11, 3, ['n', 'w']);
  parapet(b, [-46, -48, -32, -24], 11, CAST, { n: [[-36, -32]] });
  // The alley off Center Gai and its fire stair to the roof over Center Gai and Bunkamura-dori.
  fireStair(b, -33.6, -1, -50.4, -48.8, 11, 19);
  vending(b, -44.6, -51, 'e', 'hot');
  vending(b, -44.6, -52.4, 'e', 'block');

  // Center Gai: the gate over its mouth, signs hung out over the street, poles and their wires.
  for (const x of [-31.6, -26.4]) b.box(x, 0, -19.2, 0.4, 6.2, 0.4, { ...STEEL, noNav: true });
  b.box(-29, 6.2, -19.2, 6.6, 1.2, 0.5, { ...PLASTIC('hot', true), noNav: true });
  lettering(b, 'CENTER GAI', 's', -18.95, -29, 6.5, 0.09, PLASTIC('block'));
  for (let i = 0; i < 6; i++) {
    const z = -24 - 7.5 * i;
    verticalSigns(b, -31.6, z, false, 3.4, 2 + (i % 2), i);
    if (z > -40 || z < -44) verticalSigns(b, -26.4, z - 3.5, false, 3.4, 2, i + 2);
  }
  pole(b, -31.4, -30);
  pole(b, -31.4, -58);
  pole(b, -26.6, -44.5);
  wires(b, [-31.4, 8.2, -30], [-31.4, 8.2, -58], 0.9, 12);
  wires(b, [-31.4, 7.9, -30], [-26.6, 8.0, -44.5], 0.6);
  wires(b, [-26.6, 8.2, -44.5], [-31.4, 8.0, -58], 0.7);
  wires(b, [-31.4, 7.6, -30], [-26.6, 7.2, -21], 0.4, 4);
  vending(b, -31.1, -40.5, 'e', 'water');
  vending(b, -31.1, -64, 'e', 'block');
  vending(b, -26.9, -56, 'w', 'hot');
  // Center Gai's east side, beyond the alley; its shop fronts.
  b.box(-16, 0, -58, 20, 10, 28, { ...CREAM_TILE, tint: 0xf6ece2 });
  windowBands(b, [-26, -72, -6, -44], 2.6, 10, 3.2, ['n']);
  for (const z of [-50, -60, -68]) b.box(-26.03, 0.2, z, 0.06, 2.6, 5, GLASS);

  // The alley behind QFRONT, from Center Gai to the north road.
  vending(b, -24, -43.4, 's', 'block');
  vending(b, -22.8, -43.4, 's', 'water');
  b.box(-12, 0, -43.3, 1.6, 1.2, 1.2, { mat: 'dark', material: 'plastic' });
  qfront(b);

  // Signs up the north road's facades.
  for (let i = 0; i < 4; i++) {
    verticalSigns(b, -5.6, -26 - 6 * i, false, 3.2, 3, i + 1);
    verticalSigns(b, 6.4, -50 - 6 * i, false, 3.2, 2, i + 3);
    verticalSigns(b, -5.6, -50 - 6 * i, false, 3.2, 2, i);
  }
  // The north road: a utility pole and its wires.
  pole(b, 6.6, -40);
  wires(b, [6.6, 8.2, -40], [6.6, 8.2, -70], 1, 10);

  neBlock(b);
}

function qfront(b: LevelBuilder) {
  const outer: Rect = [-26, -40, -6, -18];
  // Ground floor shop and the café above, open to the crossing and Center Gai; the screen floors above them are solid.
  shell(b, outer, 0, 9.9, 0.4, { ...SILVER_TILE, tint: 0xf1f4f6 }, {
    s: [[-22, -10, 0, 4.2], [-25, -7, CAFE + 1, CAFE + 3.8]],
    w: [[-30, -22, 0, 4.2], [-38, -20, CAFE + 1, CAFE + 3.8]],
    e: [[-26, -20, 0, 4.2]],
    n: [[-12, -9.6, 0, 2.6]],
  });
  b.slab(-26, -40, -6, -18, 0.08, 0.08, TILE);
  slab(b, [-25.6, -39.6, -6.4, -18.4], CAFE, 0.4, { mat: 'wood', material: 'planks' }, [[-24.2, -39.6, -16.3, -37.2]]);
  b.stairs(-24, 0.08, -38.4, '+x', 17, 1.8, { ...STEEL, rise: (CAFE - 0.08) / 17, run: 0.45 });
  b.box(-16, 9.9, -29, 20, 8.1, 22, { ...SILVER_TILE, tint: 0xf1f4f6 });
  windowBands(b, outer, 10.6, 18, 3.2, ['s']);
  parapet(b, outer, 18, CAST);
  // The giant screen over the crossing, and a smaller one on the corner.
  screen(b, 's', -18, -24, -8, 10.6, 6.8, 'water');
  screen(b, 'w', -26, -36, -24, 11, 5, 'boss');
  // The café: a counter along the north wall and its tables at the glazing.
  b.box(-11, CAFE, -38.6, 8, 1.1, 0.8, { mat: 'dark', material: 'painted-wood' });
  for (const [x, z] of [[-22, -20.6], [-17, -20.6], [-12, -20.6], [-24.4, -26], [-24.4, -32], [-13, -27], [-18, -32]] as const) {
    b.box(x, CAFE, z, 0.9, 0.75, 0.9, { mat: 'wood', material: 'painted-wood' });
  }
  // The shop below: shelves and a till.
  for (const x of [-20, -14]) b.box(x, 0.08, -30, 4, 1.6, 1, { mat: 'blockAlt', material: 'painted-metal' });
  b.box(-10, 0.08, -24, 2.4, 1.05, 1, { mat: 'dark', material: 'painted-wood' });
}

function neBlock(b: LevelBuilder) {
  const rect: Rect = [6, -44, 32, -18];
  b.box(19, 0, -31, 26, 14, 26, { ...TILED_FACADE, tint: 0xf4f1ea });
  windowBands(b, rect, 2.2, 14, 3.4, ['s']);
  b.box(19, 0.3, -17.96, 22, 2.8, 0.06, GLASS);
  screen(b, 's', -18, 9, 29, 5.6, 7, 'hot');
  screen(b, 'w', 6, -40, -30, 6, 6, 'accent');
  parapet(b, rect, 14, CAST, { n: [[28.4, 30.2]] });
  // The roof deck: benches and a water tank for cover.
  b.box(13, 14, -40, 3, 2.6, 3, STEEL);
  b.box(24, 14, -26, 4, 0.5, 1, { mat: 'wood', material: 'planks' });
  // The fire stair in the alley behind, against the block's north wall, and the block beyond.
  fireStair(b, 30, -1, -46.4, -44.8, 14, 24);
  b.box(19, 0, -61, 26, 9, 22, { ...RENDER, tint: 0xe9edf0 });
  windowBands(b, [6, -72, 32, -50], 2.4, 9, 3.2, ['n']);
  vending(b, 8, -49.4, 's', 'block');
  vending(b, 9.2, -49.4, 's', 'hot');
}

// --------------------------------------------------------------- west: the 109 fork

function west(b: LevelBuilder) {
  // The 1O9 tower at the fork: a silver drum with its sign tower at the prow; two crossed boxes make its collider.
  const [x, z, r, h] = [-52, -4, 7.5, 24];
  b.mesh(new THREE.CylinderGeometry(r, r, h, 20), [x, h / 2, z], { ...SILVER, noCollide: true, tint: 0xf2f4f7 });
  b.collider(x, 0, z, 2 * r, h, 1.38 * r);
  b.collider(x, 0, z, 1.38 * r, h, 2 * r);
  for (let y = 3.2; y < h - 1; y += 3.4) {
    b.mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 1.3, 20), [x, y + 0.65, z], GLASS);
  }
  b.mesh(new THREE.CylinderGeometry(r - 0.3, r - 0.3, 1, 20, 1, true), [x, h + 0.5, z], { ...SILVER, noCollide: true });
  b.cylinder(x + r - 0.8, 0, z, 1.9, h + 7, { ...SILVER, segments: 12, noNav: true });
  // The sign on the tower's face, standing clear of it (its radius reaches x + r + 1.1).
  b.box(x + r + 1.25, h - 6, z, 0.2, 11, 2.2, PLASTIC('hot'));
  lettering(b, '1O9', 'e', x + r + 1.35, z, h - 4.6, 0.3, PLASTIC('block'), true);
  // The ring of shop fronts at its foot.
  b.mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 2.6, 20, 1, true), [x, 1.6, z], { ...GLASS });

  // West of it to the edge, and the buildings either side of the two roads.
  b.box(-66, 0, -5, 12, 14, 22, { ...CREAM_TILE, tint: 0xe7ebee });
  windowBands(b, [-72, -16, -60, 6], 2.4, 14, 3.2, ['w']);
  verticalSigns(b, -59.7, -12, false, 4, 3, 3);
  verticalSigns(b, -59.7, 2, false, 4, 3, 1);
  vending(b, -59.4, -8, 'e', 'water');
  pole(b, -44.5, 5.5);
  pole(b, -44.5, -15.5);
  wires(b, [-44.5, 8.2, 5.5], [-30, 8, 13], 0.8);
  wires(b, [-44.5, 8.2, -15.5], [-31.5, 8, -24], 0.8);
  tree(b, -36, -14);
}

// --------------------------------------------------------------- east: the JR viaduct

function tracks(b: LevelBuilder) {
  // The Yamanote Line's deck, north to south along the whole east side, on piers you can walk between.
  b.box(41, F2 - 1, 0, 10, 1, 2 * P + 4, { ...CAST, tint: 0xd9dcdf });
  for (let z = -66; z <= 66; z += 12) {
    const foot = z > EDGE ? RIVER : 0;
    for (const x of [36.6, 45.4]) b.box(x, foot, z, 1.2, F2 - 1 - foot, 1.2, CONCRETE);
  }
  // The deck's railings, open where the stair, the station and the train's doors meet it.
  b.wall('z', -P - 2, P + 2, 45.92, F2, 1.1, 0.16, [], { ...STEEL, noNav: true });
  b.wall('z', -P - 2, P + 2, 36.08, F2, 1.1, 0.16, [[-64.6, -61.2], [26, 50]], { ...STEEL, noNav: true });
  // The track bed, visual.
  for (const x of [40.3, 41.7]) for (const [a, c] of [[-P - 2, -48], [-7.4, P + 2]] as const) {
    b.box(x, F2, (a + c) / 2, 0.1, 0.12, c - a, { ...DARK, material: 'steel' });
  }
  // The stair up from the street at the north end, and its landing.
  b.stairs(35, 0, -52, '-z', 24, 2, { ...TREADS, rise: F2 / 24, run: 0.45 });
  b.slab(34, -64.8, 36, -62.8, F2, 0.3, TREADS);
  // A Yamanote train in the platform: silver cars with the green band.
  const body: BuildOpts = { mat: 'metal', material: 'painted-metal', tint: 0xf3f5f7 };
  const green: Look = { tone: TONE.HEAL, noCollide: true, material: 'painted-metal', unbaked: true };
  trainCar(b, 'z', -48, -28, 41, F2, 3, [2.5, 7.2, 11.9, 16.6], body, green);
  trainCar(b, 'z', -27.4, -7.4, 41, F2, 3, [2.5, 7.2, 11.9, 16.6], body, green);
  // Platform furniture on the walkways: a bench and a sign post.
  for (const z of [-58, 12]) b.box(44.6, F2, z, 0.6, 0.45, 2.4, { mat: 'boss', material: 'plastic' });
  for (const z of [-56, 14, -2]) b.box(37.4, F2, z, 0.25, 2.6, 0.25, { ...STEEL, noNav: true });
}

// --------------------------------------------------------------- Hachikō plaza

function plaza(b: LevelBuilder) {
  b.slab(-30, 12, 34, 26, KERB, KERB, PAVE);
  // Hachikō on his plinth, sitting, looking towards the station.
  const [hx, hz] = [-18, 21];
  b.box(hx, KERB, hz, 2.2, 1.5, 1.5, { mat: 'blockAlt', material: 'concrete', tint: 0xb8b4ae });
  const top = KERB + 1.5;
  b.box(hx, top, hz - 0.15, 0.62, 0.55, 0.85, { ...BRONZE, noCollide: true });
  b.box(hx, top + 0.45, hz + 0.18, 0.55, 0.75, 0.5, { ...BRONZE, noCollide: true });
  b.box(hx, top + 1.05, hz + 0.32, 0.42, 0.4, 0.42, { ...BRONZE, noCollide: true });
  b.box(hx, top + 1.0, hz + 0.6, 0.24, 0.2, 0.24, { ...BRONZE, noCollide: true });
  for (const s of [-1, 1]) {
    b.mesh(new THREE.ConeGeometry(0.09, 0.2, 4), [hx + s * 0.14, top + 1.55, hz + 0.3], { ...BRONZE, noCollide: true });
    b.box(hx + s * 0.16, top, hz + 0.35, 0.12, 0.6, 0.12, { ...BRONZE, noCollide: true });
  }
  b.mesh(new THREE.TorusGeometry(0.16, 0.05, 5, 8, Math.PI), [hx, top + 0.25, hz - 0.62], { ...BRONZE, noCollide: true, rotation: new THREE.Euler(0, Math.PI / 2, 0) });
  b.collider(hx, top, hz, 0.7, 1.6, 1.1);

  // The kōban: a small white police box with its red lamp.
  const [kx, kz] = [18, 18.5];
  b.box(kx, KERB, kz, 5, 3.6, 4, { ...RENDER, tint: 0xfafafa });
  b.box(kx, KERB + 3.6, kz, 5.8, 0.4, 4.8, DEEP);
  b.box(kx, KERB, kz - 2.01, 1.2, 2.3, 0.04, GLASS);
  b.box(kx - 1.7, KERB + 1, kz - 2.01, 1.1, 1.2, 0.04, GLASS);
  b.sphere(kx, KERB + 4.3, kz - 2.2, 0.28, SIGN(TONE.HOSTILE));
  b.box(kx, KERB + 2.7, kz - 2.03, 2.2, 0.5, 0.04, PLASTIC('block'));
  lettering(b, 'KOBAN', 'n', kz - 2.05, kx, KERB + 2.73, 0.062, PLASTIC('dark'));

  for (const [x, z] of [[-26, 18], [-9, 23], [5, 23], [28, 23]] as const) tree(b, x, z);
  // Benches round the planters and a bus shelter on the west edge.
  for (const x of [-13, 0]) b.box(x, KERB, 18, 3, 0.45, 0.6, { mat: 'wood', material: 'planks' });
  b.box(-28.5, KERB, 15, 0.12, 2.5, 3.6, { ...GLASS, noCollide: false });
  b.box(-27.5, KERB + 2.5, 15, 2.2, 0.15, 4, STEEL_DETAIL);
}

// --------------------------------------------------------------- the station

/** The station's footprint; walls 0.5 inside it. */
const STATION: Rect = [-30, 26, 34, 50];
/** The stairs from the concourse to 2F, and from 2F to 3F (`x` the flight's centre, along +Z or +X). */
const S1 = { x: -24, z: 37 }, S2 = { x: 28, z: 37 }, S3 = { x: -26, z: 35 };
const UP2 = 24, UP3 = 23, RUN = 0.45;

function station(b: LevelBuilder) {
  const [x1, z1, x2, z2] = STATION, t = 0.5;
  const walls: BuildOpts = { ...CAST, tint: 0xeef0f1 };
  // Outer walls, all the way up: the exits on the ground floor, the corridor's glass wall, the JR and Ginza openings.
  b.wall('x', x1, x2, z1 + t / 2, 0, 20, t, [[-22, -12, 0, 4.5], [2, 10, 0, 4.5], [-28, 32, F2 + 1, F2 + 5.2]], walls);
  b.wall('x', x1, x2, z2 - t / 2, 0, 20, t, [[-8, 2, 0, 4.5]], walls);
  b.wall('z', z1 + t, z2 - t, x1 + t / 2, 0, 20, t, [[z1 + t, 33, F2, F2 + 5.5]], walls);
  b.wall('z', z1 + t, z2 - t, x2 - t / 2, 0, 20, t, [[28, 34, 0, 4.5], [36, 48, F2, F2 + 4], [44.5, 48.5, F3, F3 + 3.6]], walls);
  // The corridor's glazing: mullions only, the panes are open (the view down onto the plaza and the crossing).
  for (let x = -28; x <= 32; x += 3) b.box(x, F2 + 1, z1 + 0.25, 0.14, 4.2, 0.3, STEEL_DETAIL);
  b.box((x1 + x2) / 2 + 2, F2 + 0.9, z1 + 0.25, 60, 0.12, 0.5, STEEL_DETAIL);
  // A sign over the Hachikō exit.
  b.box(-17, 4.7, z1 - 0.06, 7, 0.8, 0.1, PLASTIC('dark'));
  lettering(b, 'HACHIKO', 'n', z1 - 0.11, -17, 4.8, 0.085, PLASTIC('block'));
  windowBands(b, STATION, 14.5, 20, 3, ['n', 's']);

  // Floors: the concourse's tile, 2F with the two stair wells, 3F with the third, the roof.
  const inner: Rect = [x1 + t, z1 + t, x2 - t, z2 - t];
  b.slab(inner[0], inner[1], inner[2], inner[3], KERB, KERB, TILE);
  const well2 = (s: { x: number; z: number }): Rect => [s.x - 1.2, s.z, s.x + 1.2, s.z + UP2 * RUN];
  slab(b, inner, F2, 0.5, TILE, [well2(S1), well2(S2)]);
  slab(b, inner, F3, 0.5, TILE, [[inner[0], 33.6, S3.x + UP3 * RUN, 36.4]]);
  b.box((x1 + x2) / 2, 20, (z1 + z2) / 2, x2 - x1 + 0.6, 0.6, z2 - z1 + 0.6, { ...CAST, noNav: true });
  b.stairs(S1.x, KERB, S1.z, '+z', UP2, 2.4, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.stairs(S2.x, KERB, S2.z, '+z', UP2, 2.4, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.stairs(S3.x, F2, S3.z, '+x', UP3, 2.2, { ...STEEL, rise: (F3 - F2) / UP3, run: RUN });
  // The stair wells' balustrades on 2F and 3F.
  for (const s of [S1, S2]) for (const side of [-1, 1]) b.rail(s.x + side * 1.3, s.z, s.x + side * 1.3, s.z + 9.5, F2);
  b.rail(S3.x, 33.55, S3.x + UP3 * RUN - 1, 33.55, F3);

  // Ground floor: ticket gates across the middle, pillars, two kiosks.
  for (let x = -21; x <= 25; x += 2.3) {
    if (Math.abs(x - 2) < 1.4) continue;
    b.box(x, KERB, 38.4, 0.32, 1.0, 1.6, { mat: 'metal', material: 'painted-metal', tint: 0xdfe3e6 });
    b.box(x, KERB + 1.0, 37.7, 0.3, 0.05, 0.3, PLASTIC('foliage'));
  }
  for (const x of [-14, 0, 14]) for (const z of [31, 44.5]) {
    b.box(x, KERB, z, 1, F2 - 0.5 - KERB, 1, CONCRETE);
    b.box(x, F2, z, 1, F3 - 0.5 - F2, 1, CONCRETE);
  }
  for (const [x, z] of [[-6, 45], [18, 45]] as const) {
    b.box(x, KERB, z, 3.2, 2.4, 2, { mat: 'hot', material: 'painted-metal' });
    b.box(x, KERB + 2.4, z, 3.6, 0.2, 2.4, DARK);
  }
  for (const z of [32, 35]) b.box(-28.9, KERB + 1.4, z, 0.1, 1.4, 2.4, PLASTIC('water'));

  stationDetail(b, inner);

  // 2F: the mural wall between the corridor and the JR concourse, the mural on its north face.
  b.wall('x', inner[0], inner[2], 33.25, F2, F3 - 0.5 - F2, 0.5, [[inner[0], -25.5], [20, inner[2]]], walls);
  mural(b, -18, 16, 33);
  for (let x = -20; x <= 12; x += 8) b.box(x, F2, 29.5, 2.4, 0.45, 0.6, { mat: 'wood', material: 'planks' });
  // The JR concourse: gates to the deck, a departures board.
  for (let z = 37; z <= 47; z += 2.4) b.box(31.6, F2, z, 1.6, 1, 0.32, { mat: 'metal', material: 'painted-metal', tint: 0xdfe3e6 });
  b.box(33.1, F2 + 3, 42, 0.3, 1.2, 6, PLASTIC('dark'));
  b.slab(33.5, 36, 36.1, 48, F2, 0.5, TILE);

  // 3F: the Ginza Line platform under its arched roof, a lemon-yellow train in it, the viaduct over the JR tracks.
  const RIBS: Look = { mat: 'block', noCollide: true, material: 'painted-metal', unbaked: true };
  for (let x = -14; x <= 32; x += 4) {
    b.mesh(new THREE.TorusGeometry(6.6, 0.18, 5, 18, Math.PI).rotateY(Math.PI / 2), [x, F3 - 0.2, 43], RIBS);
  }
  const yellow: BuildOpts = { mat: 'accent', material: 'painted-metal' };
  const brown: Look = { mat: 'wood', noCollide: true, material: 'painted-metal', unbaked: true };
  trainCar(b, 'x', -12, 4, 46.7, F3, 2.6, [2.5, 7.3, 12.1], yellow, brown);
  trainCar(b, 'x', 4.6, 20.6, 46.7, F3, 2.6, [2.5, 7.3, 12.1], yellow, brown);
  for (const x of [-8, 6, 24]) b.box(x, F3, 38, 2.6, 0.45, 0.6, { mat: 'boss', material: 'plastic' });
  for (const x of [-10, 12]) b.box(x, F3 + 3.4, 40, 3, 0.7, 0.2, PLASTIC('accent'));
  b.box(42.75, F3 - 0.8, 46.5, 18.5, 0.8, 4, CONCRETE);
  b.rail(34, 44.6, 48, 44.6, F3);
  b.rail(34, 48.4, 48, 48.4, F3);
  b.box(41, F2, 46.5, 1, F3 - 0.8 - F2, 1, CONCRETE);
}

/** Lights, signs and line colours inside the station, the platform screen doors and the exit's canopy. */
function stationDetail(b: LevelBuilder, [x1, z1, x2, z2]: Rect) {
  const light = PLASTIC('block'), sign = PLASTIC('accent');
  // Ceiling light strips under 2F, 3F and the roof.
  for (const [y, from, to] of [[F2 - 0.55, z1 + 1, z2 - 1], [F3 - 0.55, z1 + 1, 33], [F3 - 0.55, 34, z2 - 1], [19.95, 36, z2 - 1]] as const) {
    for (let x = x1 + 3; x < x2 - 1; x += 6) b.box(x, y, (from + to) / 2, 0.35, 0.05, to - from, light);
  }
  // Hanging wayfinding signs over the concourse: yellow panels with a dark band.
  for (const [x, z] of [[-17, 30], [6, 30], [-2, 36.5], [20, 36.5], [24, 44]] as const) {
    b.box(x, 4.7, z, 3.2, 0.55, 0.08, sign);
    b.box(x, 4.8, z - 0.05, 2.6, 0.3, 0.02, PLASTIC('dark'));
    for (const s of [-1, 1]) b.box(x + s * 1.3, 5.25, z, 0.04, 1.2, 0.04, DARK);
  }
  // The JR line's green band round the 2F concourse, the Ginza line's orange round 3F.
  for (const [y, opts] of [[F2 + 2.6, { tone: TONE.HEAL, noCollide: true, material: 'painted-metal' }], [F3 + 2.4, { mat: 'accent', noCollide: true, material: 'painted-metal' }]] as const) {
    b.box((x1 + x2) / 2, y, z2 - 0.03, x2 - x1, 0.3, 0.04, opts);
    b.box(x1 + 0.03, y, (34 + z2) / 2, 0.04, 0.3, z2 - 34, opts);
  }
  // Tactile paving from the Hachikō exit to the gates.
  paint(b, -17, KERB, (z1 + 37.4) / 2, 0.3, 37.4 - z1, YELLOW_PAINT);
  paint(b, -6, KERB, 37.2, 22, 0.3, YELLOW_PAINT);
  // Platform screen doors along the Ginza platform's edge, open where the train's doors are.
  const doors: Gap[] = [-12, 4.6].flatMap(a => [2.5, 7.3, 12.1].map((d): Gap => [a + d - 0.15, a + d + 1.45]));
  b.wall('x', -14, 22, 45.15, F3, 1.3, 0.16, doors, { mat: 'metal', material: 'painted-metal', tint: 0xeef1f3 });
  b.box(4, F3 + 1.3, 45.15, 36, 0.06, 0.2, PLASTIC('accent'));
  // The canopy over the Hachikō exit and the station's name over the corridor's glass.
  b.box(-17, 4.6, z1 - 1.2, 12, 0.3, 2.4, { ...DEEP, noNav: true });
  b.box(-1, 20.6, z1 + 0.6, 30, 2.4, 0.4, PLASTIC('dark', true));
  lettering(b, 'SHIBUYA', 'n', z1 + 0.4, -1, 20.85, 0.27, PLASTIC('block'));
}

/**
 * Our own mural in the spirit of Okamoto's "Myth of Tomorrow" (not a copy): a long white panel with a burst of red
 * and orange at its heart, black figures fleeing outwards, on the corridor's inner wall.
 */
function mural(b: LevelBuilder, xa: number, xb: number, z: number) {
  const face = z - 0.02, y0 = F2 + 0.6, h = 4.8;
  b.box((xa + xb) / 2, y0 - 0.15, face, xb - xa + 0.3, h + 0.3, 0.04, { ...DARK, noCollide: true });
  b.box((xa + xb) / 2, y0, face - 0.03, xb - xa, h, 0.02, PLASTIC('siding'));
  const mid = (xa + xb) / 2 - 2, at = face - 0.06;
  const piece = (x: number, y: number, w: number, hh: number, tone: number, angle = 0) =>
    b.mesh(new THREE.BoxGeometry(w, hh, 0.02), [x, y, at], { ...SIGN(tone), rotation: new THREE.Euler(0, 0, angle) });
  // The burst: rays out of a red core.
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 + 0.2;
    piece(mid + 1.5 * Math.cos(a), y0 + 2.4 + 1.2 * Math.sin(a), 2.6, 0.5, i % 2 ? TONE.ACCENT : TONE.HOSTILE, a);
  }
  piece(mid, y0 + 2.4, 1.6, 1.6, TONE.HOSTILE, 0.785);
  piece(mid, y0 + 2.4, 0.7, 0.7, TONE.DARK, 0.3);
  // Figures and flames either side, smaller towards the ends.
  for (let i = 1; i <= 7; i++) for (const s of [-1, 1]) {
    const x = mid + s * (2.6 + i * 2.6), size = 1.6 - i * 0.12;
    if (x < xa + 0.6 || x > xb - 0.6) continue;
    piece(x, y0 + 1.8 + 0.5 * Math.sin(i * 1.7), 0.35 * size, 1.5 * size, TONE.DARK, s * 0.4);
    piece(x + s * 0.4, y0 + 2.6 + 0.4 * Math.cos(i), 0.9 * size, 0.3 * size, TONE.DARK, -s * 0.6);
    piece(x - s * 0.6, y0 + 0.9, 0.8, 0.5 + 0.1 * i, i % 3 ? TONE.ACCENT : TONE.HEAL, s * 0.2);
  }
}

function markCity(b: LevelBuilder) {
  // Mark City: a solid ground floor along Dōgenzaka, its 2F hall joined to the station's corridor, and an outside
  // stair up from the Dōgenzaka pavement into the hall.
  const rect: Rect = [-60, 16, -30, 50], walls: BuildOpts = { ...SILVER_TILE, tint: 0xe9ecef };
  b.box(-45, 0, 33, 30, F2 - 0.4, 34, { ...CAST, tint: 0xe4e6e8 });
  b.slab(-60, 16, -30, 50, F2, 0.4, TILE);
  shell(b, rect, F2, 6, 0.5, walls, { n: [[-48.6, -44.8, 0, 3]], e: [[26.5, 33]] });
  b.slab(-60, 16, -30, 50, 16, 3, { ...walls, noNav: true });
  windowBands(b, rect, 1.2, 5.2, 3, ['e']);
  windowBands(b, rect, F2 + 1.2, 16, 3.2, ['e']);
  b.stairs(-34, KERB, 15, '-x', UP2, 1.8, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.slab(-46.8 - 2, 14.1, -44.8, 16, F2, 0.4, TREADS);
  // The hall: shop kiosks, pillars, a bench row.
  for (const [x, z] of [[-52, 24], [-38, 24], [-52, 42], [-38, 42]] as const) b.box(x, F2, z, 1, 5.5, 1, CONCRETE);
  for (const [x, z, w, d] of [[-45, 38, 4, 2.4], [-55, 33, 2.4, 4], [-45, 22, 3.4, 1.2]] as const) {
    b.box(x, F2, z, w, 2.2, d, { mat: 'boss', material: 'painted-metal' });
  }
  for (const z of [30, 45]) b.box(-34, F2, z, 0.6, 0.45, 3, { mat: 'wood', material: 'planks' });
  // Shop fronts round the hall's walls, and its ceiling lights.
  [-56, -48, -40].forEach((x, i) => {
    b.box(x, F2 + 0.2, 49.47, 5, 2.8, 0.04, PLASTIC((['hot', 'water', 'boss'] as const)[i]));
    b.box(x, F2 + 3.1, 49.45, 5, 0.6, 0.06, PLASTIC('block'));
  });
  for (const z of [36, 44]) b.box(-59.47, F2 + 0.2, z, 0.04, 2.8, 5, PLASTIC(z === 36 ? 'accent' : 'foliage'));
  for (let x = -57; x < -31; x += 6) b.box(x, 12.95, 33, 0.35, 0.05, 32, PLASTIC('block'));
}

// --------------------------------------------------------------- south: Shibuya Stream

function stream(b: LevelBuilder) {
  // The retaining wall's face, open where the terrace, the stairs and the bridge meet it, and its railing.
  for (const [a, c] of [[-72, -62.5], [-58, -52], [-44, -26], [-6, 20], [24.5, 72]] as const) {
    b.box((a + c) / 2, RIVER - 1, EDGE + 0.2, c - a, 4, 0.4, CONCRETE);
  }
  for (const [a, c] of [[-72, -62.5], [-58, -52], [-44, -26], [-6, 23], [26, 72]] as const) b.rail(a, EDGE + 0.2, c, EDGE + 0.2, 0, STEEL);
  // The stepped terrace down towards the water (a metre of walk at its foot, so the channel's 0.5 m edge is a step
  // and the terrace's first one too), two narrow stairs along the wall.
  b.stairs(-16, RIVER, 61, '-z', 10, 20, { ...PAVE, rise: 0.3, run: 0.54 });
  b.stairs(20, RIVER, EDGE + 1, '+x', 10, 2, { ...PAVE, rise: 0.3, run: 0.45 });
  b.stairs(-58, RIVER, EDGE + 1, '-x', 10, 2, { ...PAVE, rise: 0.3, run: 0.45 });
  // The river in its channel, shallow enough to wade.
  paint(b, 0, RIVER - 0.25, 63.5, 154, 3, WATER);
  // The waterfall wall beside the terrace.
  for (let x = -4; x <= 18; x += 1.1) b.box(x, RIVER, EDGE + 0.45, 0.7, 2.8, 0.05, SPRAY);
  b.box(7, RIVER, 56.9, 22, 0.35, 1.4, { mat: 'blockAlt', material: 'cast-concrete' });
  // Inari bridge: the street over the river walk in the west, its parapets.
  b.box(-48, -0.8, (EDGE + P + 4) / 2, 8, 0.8, P + 4 - EDGE, CONCRETE);
  for (const x of [-51.85, -44.15]) b.box(x, 0, (EDGE + P) / 2, 0.3, 1.1, P - EDGE, { ...CAST, noNav: true });
  for (const z of [60, 68]) for (const x of [-51.4, -44.6]) b.box(x, RIVER, z, 0.8, 2.2, 0.8, CONCRETE);
  // Shibuya Stream's restaurant arcade along the south side, open fronts under a canopy.
  b.box(0, RIVER - 1, 75, 154, 8, 6, { ...TILED_FACADE, tint: 0xd9d4cc });
  for (let x = -66; x <= 66; x += 12) {
    if (Math.abs(x + 48) < 6) continue;
    b.box(x, RIVER, 71.4, 0.6, 3.6, 0.6, CONCRETE);
    b.box(x + 6, RIVER + 0.2, 71.98, 5, 2.6, 0.04, GLASS);
    b.box(x + 6, RIVER + 3, 72, 3, 0.5, 0.06, PLASTIC(x % 24 === 6 ? 'hot' : 'accent'));
  }
  b.box(0, RIVER + 3.6, 71.6, 154, 0.25, 1.6, STEEL_DETAIL);
  for (const x of [-30, 30]) tree(b, x, 68.5, RIVER);
  for (const x of [-38, 2, 52]) b.box(x, RIVER, 58.6, 3, 0.45, 0.7, { mat: 'wood', material: 'planks' });
  // The street behind the station: a bus stop and its shelter.
  b.box(-20, 2.6, 54.6, 4, 0.12, 1.2, STEEL_DETAIL);
  b.box(-20, 0, 54.6, 0.12, 2.6, 1.2, GLASS);
}

// --------------------------------------------------------------- the edges and the skyline

/** A rooftop billboard: two legs, a frame and a bright panel, facing `face`. Visual only. */
function billboard(b: LevelBuilder, face: 'n' | 's' | 'w' | 'e', plane: number, a1: number, a2: number, roof: number, h: number, panel: BuildOpts['mat']) {
  const alongX = face === 'n' || face === 's', mid = (a1 + a2) / 2, len = a2 - a1;
  for (const a of [a1 + 1, a2 - 1]) {
    if (alongX) b.box(a, roof, plane, 0.25, 2, 0.25, { ...DARK, material: 'steel' });
    else b.box(plane, roof, a, 0.25, 2, 0.25, { ...DARK, material: 'steel' });
  }
  screen(b, face, plane, a1, a2, roof + 2.3, h, panel);
}

function edges(b: LevelBuilder) {
  // The blocks that close the street ends, the east side's buildings and the invisible shell.
  for (const [x, z, w, d, h] of [
    [0, -74.5, 12, 5, 12], [-29, -74.5, 6, 5, 11], [-74.5, -20, 5, 8, 13], [-74.5, 10, 5, 8, 14], [74.5, -2, 5, 12, 16],
    [40, -75, 16, 6, 14], [41, 75.5, 10, 3, 14], [-74.5, 52.8, 5, 5.6, 12],
  ] as const) b.box(x, 0, z, w, h, d, { ...CAST, tint: 0xe8eaec });
  // The blocks west of Mark City, to the edge.
  b.box(-66, 0, 32, 12, 16, 36, { ...GREY_TILE, tint: 0xe2e5e8 });
  windowBands(b, [-72, 14, -60, 50], 2.4, 16, 3.2, ['w']);
  b.box(-74.5, RIVER - 1, 64, 5, 8, 16, CONCRETE);
  b.box(74.5, RIVER - 1, 64, 5, 8, 16, CONCRETE);
  b.box(60, 0, -40, 24, 16, 64, { ...CREAM_TILE, tint: 0xeceae6 });
  windowBands(b, [48, -72, 72, -8], 2.4, 16, 3.2, ['e']);
  // Scramble Square's base beside the station; the Ginza viaduct runs into its west face.
  const base: BuildOpts = { mat: 'blockAlt', material: 'concrete', tint: 0xdfe3e6 };
  b.box(60, 0, 24.25, 24, 20, 40.5, base);
  b.box(60, 0, 52, 24, 20, 7, base);
  b.box(62, 0, 46.5, 20, 20, 4, base);
  b.box(50, 0, 46.5, 4, F3 - 0.8, 4, base);
  b.box(50, F3 + 3.6, 46.5, 4, 20 - F3 - 3.6, 4, base);
  windowBands(b, [48, 4, 72, 55.6], 2.4, 20, 3.4, ['e']);
  screen(b, 'w', 48, 10, 30, 8, 7, 'boss');
  screen(b, 'w', 48, -40, -22, 6, 6, 'water');
  // The billboards that look down on the crossing from the roofs round it.
  billboard(b, 'w', 48.5, -66, -46, 16, 6, 'hot');
  billboard(b, 'n', 16.5, -58, -40, 16, 5.5, 'accent');
  billboard(b, 'e', -60.5, -14, 2, 14, 6, 'foliage');
  billboard(b, 's', -24.5, -70, -50, 13, 5, 'boss');
  for (const sign of [-1, 1]) b.collider(sign * (P + 1.5), -4, 0, 1, 64, 2 * P + 10, { noNav: true, noShoot: true, noGrapple: true });
  for (const sign of [-1, 1]) b.collider(0, -4, sign * (P + 1.5), 2 * P + 10, 64, 1, { noNav: true, noShoot: true, noGrapple: true });
  b.collider(0, 60, 0, 2 * P + 20, 6, 2 * P + 20, { noNav: true, noGrapple: true });
}

/**
 * The skyline beyond the edge: Shibuya Scramble Square over the station, Hikarie in the east, Shibuya Stream's
 * tower in the south, Cerulean Tower in the south-west and a row of towers to the north. Two meshes for all of it,
 * on every tier, left out of the bake (they would take a large share of its atlas).
 */
function skyline(b: LevelBuilder) {
  const solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const tower = (x: number, z: number, w: number, d: number, h: number, base = 0, bands = 4) => {
    solid.push(new THREE.BoxGeometry(w, h, d).translate(x, base + h / 2, z));
    for (let y = base + bands; y + 2 < base + h; y += bands) {
      glass.push(new THREE.BoxGeometry(w + 0.1, 2.2, d + 0.1).translate(x, y + 1.1, z));
    }
  };
  // Scramble Square: the tower over the east of the station, its crown stepped back.
  tower(62, 30, 22, 26, 150, 20, 4.4);
  tower(62, 30, 16, 20, 18, 170, 6);
  tower(102, -2, 26, 30, 170, 0, 4.2);
  tower(32, 100, 30, 22, 105, 0, 4);
  tower(-80, 96, 18, 18, 160, 0, 4.4);
  for (const [x, z, w, h] of [[-110, -110, 30, 70], [-60, -118, 26, 52], [-12, -112, 34, 64], [38, -120, 28, 82],
    [90, -100, 30, 58], [-120, -40, 28, 60], [-118, 30, 24, 46], [120, 60, 30, 66], [80, 120, 26, 54]] as const) {
    tower(x, z, w, w * 0.8, h, 0, 4.6);
  }
  const merge = (parts: THREE.BufferGeometry[]) => {
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!geometry) throw new Error('Shibuya skyline could not be merged.');
    return geometry;
  };
  b.mesh(merge(solid), [0, 0, 0], { mat: 'blockAlt', material: 'concrete', noCollide: true, separate: true, moving: true, tint: 0xe6eaee });
  b.mesh(merge(glass), [0, 0, 0], { tone: TONE.DARK, material: 'glass', noCollide: true, separate: true, moving: true });
}
