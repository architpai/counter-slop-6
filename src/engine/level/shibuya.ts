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

export const P = 60;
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
export const EDGE = 47.5;
/** The river channel's north edge (3 m wide), a metre past the terrace's foot. */
const CHANNEL = 53.9;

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
/** Glow strengths (`BuildOpts.glow`): neon, letters and screens; lamps and light boxes; lit office windows; the thin
 * neon tubes and the street lamps' heads, small, so bright, to light the street round them in the bake. */
const NEON = 18, LAMP = 12, WINDOW = 5, TUBE = 40, STREETLIGHT = 30;
/** How strongly the tubes and the lamps' heads light the bake (`BuildOpts.light`): far more than they are drawn. */
const TUBE_LIGHT = 500, STREETLIGHT_LIGHT = 400;
/** How strongly the ceiling light strips indoors light the bake: the station's floors and Mark City's hall. */
const CEILING_LIGHT = 220;
/** An unbaked look that glows. */
const lit = (look: Look, glow = NEON): Look => ({ ...look, glow });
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

/** Office windows with the lights on, warm white. */
const LIT_WINDOW: Look = { mat: 'siding', noCollide: true, material: 'plastic', unbaked: true, glow: WINDOW };
/** Is this storey's band on this face lit? About two in five, fixed by the block's place. */
const litBand = (cx: number, cz: number, storey: number, face: number) => (Math.round(cx * 3 + cz * 7) + storey * 3 + face * 2) % 5 < 2;

/** Bands of glass round a solid block, one per storey, some of them lit; visual only. */
function windowBands(b: LevelBuilder, [x1, z1, x2, z2]: Rect, from: number, to: number, storey: number, skip: readonly ('n' | 's' | 'w' | 'e')[] = []) {
  const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  for (let y = from, k = 0; y + 1.6 <= to; y += storey, k++) {
    const look = (face: number) => (litBand(cx, cz, k, face) ? LIT_WINDOW : GLASS);
    if (!skip.includes('n')) b.box(cx, y, z1 - 0.03, w - 1.2, 1.6, 0.06, look(0));
    if (!skip.includes('s')) b.box(cx, y, z2 + 0.03, w - 1.2, 1.6, 0.06, look(1));
    if (!skip.includes('w')) b.box(x1 - 0.03, y, cz, 0.06, 1.6, d - 1.2, look(2));
    if (!skip.includes('e')) b.box(x2 + 0.03, y, cz, 0.06, 1.6, d - 1.2, look(3));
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
  // Suspended hand straps, ventilator grilles and the inset over-door route strip.
  for (const s of [-1, 1]) {
    const at = c + s * (width / 2 - 0.55);
    box((a1 + a2) / 2, length - 0.5, at, 0.045, y + 2.48, 0.045, STEEL_DETAIL);
    for (let along = a1 + 0.8; along < a2 - 0.4; along += 0.72) {
      box(along, 0.028, at, 0.04, y + 2.22, 0.26, DARK);
      box(along, 0.14, at, 0.04, y + 2.17, 0.05, PLASTIC('block'));
    }
    for (const d of doorsAt) {
      const wall = c + s * (width / 2 - 0.14);
      box(a1 + d + 0.65, 1.5, wall, 0.035, y + 2.26, 0.26, DARK);
      for (let i = 0; i < 6; i++) box(a1 + d + 0.1 + i * 0.22, 0.13, wall - s * 0.03, 0.04, y + 2.36, 0.06, PLASTIC('accent'));
    }
  }
  for (let along = a1 + 1; along < a2 - 1; along += 2) box(along, 1.25, c, 0.48, y + 2.86, 0.04, STEEL_DETAIL);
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
    b.sphere(hx + (alongX ? 0 : off), 4.96, hz + (alongX ? off : 0), 0.13, lit(SIGN(tone), LAMP));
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
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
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
  b.box(px, 1.05, pz, alongX ? 0.85 : 0.04, 0.55, alongX ? 0.04 : 0.85, lit(PLASTIC('metal'), LAMP));
  b.box(px, 0.25, pz, alongX ? 0.6 : 0.04, 0.2, alongX ? 0.04 : 0.6, DARK);
}

/** A bright billboard screen on a facade: a dark frame and a panel standing proud of the wall. */
function screen(b: LevelBuilder, face: 'n' | 's' | 'w' | 'e', plane: number, a1: number, a2: number, y: number, h: number, panel: BuildOpts['mat'], reflection?: 'left' | 'right') {
  const alongX = face === 'n' || face === 's', out = face === 'n' || face === 'w' ? -1 : 1, mid = (a1 + a2) / 2, len = a2 - a1;
  const at = (depth: number, offset: number) => plane + out * (offset + depth / 2);
  if (alongX) {
    b.box(mid, y - 0.3, at(0.5, 0), len + 0.6, h + 0.6, 0.5, { ...DARK, noCollide: true });
    b.box(mid, y, at(0.05, 0.5), len, h, 0.05, lit(PLASTIC(panel)));
  } else {
    b.box(at(0.5, 0), y - 0.3, mid, 0.5, h + 0.6, len + 0.6, { ...DARK, noCollide: true });
    b.box(at(0.05, 0.5), y, mid, 0.05, h, len, lit(PLASTIC(panel)));
  }
  // The original emissive panel stays in the light bake. The display face sits just ahead of it.
  (b.level.displays ??= []).push({
    reflection, x: alongX ? mid : at(0, 0.565), y: y + h / 2, z: alongX ? at(0, 0.565) : mid,
    yaw: alongX ? (out > 0 ? 0 : Math.PI) : out * Math.PI / 2, width: len, height: h,
    colour: panel === 'magenta' || panel === 'violet' || panel === 'accent' ? panel : 'cyan',
  });
  // A neon frame round the panel, in the colour that sets it off.
  const rim: BuildOpts['mat'] = panel === 'cyan' || panel === 'water' ? 'magenta' : 'cyan', front = at(0.06, 0.52);
  for (const yy of [y - 0.32, y + h + 0.26]) tube(b, alongX, front, a1 - 0.3, a2 + 0.3, yy, rim);
  for (const a of [a1 - 0.3, a2 + 0.3]) vtube(b, alongX ? a : front, alongX ? front : a, y - 0.32, y + h + 0.32, rim);
}

/** Shop signs hung out over a street, one above the other (tategaki). */
function verticalSigns(b: LevelBuilder, x: number, z: number, alongX: boolean, from: number, n: number, seed: number) {
  const mats = ['magenta', 'cyan', 'violet', 'accent', 'magenta', 'cyan', 'hot'] as const;
  for (let i = 0; i < n; i++) {
    const mat = mats[(seed + i) % mats.length]!;
    b.box(x, from + i * 2.6, z, alongX ? 0.7 : 0.25, 2.2, alongX ? 0.25 : 0.7, lit(PLASTIC(mat)));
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
        const key = JSON.stringify([look.mat, look.surface, look.tone, look.material, look.tint, look.glow, look.light]);
        let group = groups.get(key);
        if (!group) groups.set(key, group = { opts: look, parts: [] });
        group.parts.push(geometry);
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
  b.level.playerStart.set(-4, KERB, 19);
  b.level.bounds = { minX: -P, maxX: P, minZ: -P, maxZ: P };
  // Blue hour (docs/shibuya.md): the sun just set behind the station to the west-south-west, an orange afterglow
  // there, violet shade down the streets and the screens, signs and windows lit. The realistic tiers' sky is drawn
  // with the sun under the horizon and gives no direct sun (tools/blender/sky.py `twilight`); Low keeps a weak
  // orange sun on the same bearing, 10 degrees up, so the faces turned to the sunset still read.
  b.level.mood = { horizon: 0xe68aa6, zenith: 0x24306e, fog: 0x8e62a8, sun: 0xff9a5c, sunIntensity: 0.9, hemiIntensity: 1.25,
    hemiSky: 0x7c7cc8, hemiGround: 0x4e3858, fogNear: 50, fogFar: 220, sunDisc: false, sunDir: [-110, 27, 105],
    grade: GRADE.shibuya, sky: 'shibuya', realistic: { exposure: -5.2, signGlow: 12, fill: 4, grade: REAL_GRADE.shibuya, atmosphere: ATMOSPHERE.shibuya } };

  ground(b);
  crossing(b);
  northRow(b);
  west(b);
  tracks(b);
  plaza(b);
  station(b);
  markCity(b);
  stream(b);
  stands(b);
  lights(b);
  edges(b);
  skyline(b);
  detail.flush();

  markers(b, 'spawns', [
    [0, 0, -57], [-29, 0, -57], [-57, 0, -20], [-57, 0, 10], [57, 0, -2], [37, F2, -57], [37, F2, 57],
    [-57, RIVER, 50.5], [57, RIVER, 58.5], [-40, 0, 58], [46, F3, 40.5], [-42, F2, 40], [6, KERB, 37],
    [24, 0, -44.6], [-36, 0, -48.3],
  ]);
  markers(b, 'snipers', [[-16, 18, -22], [20, 14, -21], [-44, 24, -4], [-4, F2, 24.5], [37, F2 + 3.2, -20], [36, F3, 40.5], [-38, 11, -30]]);
  markers(b, 'pickups', [
    [-12, 0, 10], [-29, 0, -32], [-16, CAFE, -26], [-10, 0, -38], [20, 14, -30], [-46, 0, -14], [16, KERB, 36],
    [8, F2, 24.5], [10, F3, 36.5], [34.5, F2, 12], [-30, RIVER, 50.5], [-10, RIVER, 58.5], [-49, F2, 40], [37, 0, -30],
    [22, F2, 36], [14, 0, -4],
  ]);
  markers(b, 'arenaSpawns', [
    [-29, 0, -52], [0, 0, -52], [24, 0, -44.6], [-54, 0, -20], [-54, 0, 10], [54, 0, -2], [37, F2, -50],
    [37, F2, 48], [-16, CAFE, -30], [-44, F2, 41], [-4, KERB, 36], [-12, F2, 24.5], [14, F3, 36.5], [-50, RIVER, 50.5],
    [30, RIVER, 58.5], [-40, 0, 56],
  ]);
  b.level.teamSpawns = ([
    [[-56, 0, 8], [-56, 0, 11.5], [-53, 0, 8], [-53, 0, 11.5], [-42, F2, 40]],
    [[37, 0, -14], [37, 0, -11], [37, 0, 8], [37, 0, 11], [22, F2, 36]],
  ] as const).map(team => team.map(point => new THREE.Vector3(...point)));
}

// --------------------------------------------------------------- ground and streets

function ground(b: LevelBuilder) {
  // The street level, which ends at the river walk's retaining wall; the walk, the channel and the south walk below.
  b.box(0, -4, (-65 + EDGE) / 2, 2 * P + 12, 4, EDGE + 65, ASPHALT);
  b.box(0, -4, (EDGE + CHANNEL) / 2, 2 * P + 12, 1, CHANNEL - EDGE, PAVE);
  b.box(0, -4, CHANNEL + 1.5, 2 * P + 12, 0.5, 3, { mat: 'blockAlt', material: 'cast-concrete' });
  b.box(0, -4, (CHANNEL + 3 + 66) / 2, 2 * P + 12, 1, 66 - CHANNEL - 3, PAVE);
  // Pavements: kerbed slabs in front of each row.
  for (const r of [
    [-32, -18, -6, -16], [6, -18, 30, -16], [-32, -16, -22, -14], [22, -16, 30, -14], [-32, -60, -26, -18],
    [-6, -60, -4.5, -18], [4.5, -60, 6, -18], [-44, -16, -22, -12], [-44, 4, -22, 6], [-26, 6, -22, 12],
    [-60, -24, -44, -22], [-60, 14, -26, 16], [-60, 44, 32, EDGE],
  ] as const satisfies readonly Rect[]) b.slab(r[0], r[1], r[2], r[3], KERB, KERB, PAVE);
  // Yellow tactile paving along the main pavements.
  for (const [x1, z1, x2, z2] of [[-31.6, -54, -31.3, -18.5], [-29, -15.8, -22.5, -15.5], [-40, 5.2, -22.5, 5.5],
    [-24, 13, 28, 13.3], [-6, 14, -5.7, 21.5], [-3, 45.6, 7, 45.9]] as const) paint(b, (x1 + x2) / 2, KERB, (z1 + z2) / 2, x2 - x1, z2 - z1, YELLOW_PAINT);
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
  // Van door seams, mirrors, wheel arches and pressed steel hubs.
  for (const s of [-1, 1]) {
    const side = -17 + s * 1.07;
    b.box(side, 1.14, -7.48, 0.04, 0.86, 1.63, GLASS);
    b.box(side, 0.28, -6.53, 0.04, 1.86, 0.036, DARK);
    b.box(side, 0.93, -6.9, 0.055, 0.08, 0.25, DARK);
    b.box(side + s * 0.08, 1.34, -8.2, 0.16, 0.31, 0.18, DARK);
    b.box(-17 + s * 0.73, 0.51, -3.38, 0.2, 0.43, 0.06, PLASTIC('hot'));
    b.box(-17 + s * 0.5, 1.16, -3.38, 0.87, 0.83, 0.04, GLASS);
    for (const z of [-7.6, -4.44]) for (const hub of [false, true]) {
      const radius = hub ? 0.21 : 0.43;
      b.mesh(new THREE.CylinderGeometry(radius, radius, 0.055, 12).rotateZ(Math.PI / 2),
        [side + s * (hub ? 0.05 : 0), 0.43, z], hub ? STEEL_DETAIL : DARK);
    }
  }
  b.box(-17, 0.25, -3.37, 0.045, 1.96, 0.04, DARK);
  b.box(-17, 0.12, -3.36, 2.1, 0.18, 0.1, DARK);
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
  for (const side of [-1, 1]) {
    const edge = z + side * 1.305;
    for (let i = -4; i <= 4; i++) b.box(x + i * 1.12, 1.38, edge, 0.085, 1.14, 0.04, STEEL_DETAIL);
    for (const dx of [-4.55, 1.7]) {
      b.box(x + dx, 0.34, edge + side * 0.03, 1.12, 2.32, 0.04, DARK);
      for (const offset of [-0.26, 0.26]) b.box(x + dx + offset, 1.12, edge + side * 0.06, 0.45, 1.37, 0.04, GLASS);
    }
    for (const dx of [-3.6, 3.4]) b.mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 12).rotateX(Math.PI / 2),
      [x + dx, 0.5, edge], STEEL_DETAIL);
    b.box(x - 5.53, 0.67, z + side * 0.86, 0.07, 0.24, 0.43, PLASTIC('block'));
  }
  b.box(x - 5.53, 2.83, z, 0.06, 0.27, 1.9, DARK);
  for (const dx of [-3.6, 3.4]) for (const s of [-1, 1]) {
    b.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10).rotateX(Math.PI / 2), [x + dx, 0.5, z + s * 1.15], { ...DARK, material: 'plastic' });
  }
}

function car(b: LevelBuilder, x: number, z: number, alongZ: boolean, tone: number) {
  const w = alongZ ? 1.75 : 4.6, d = alongZ ? 4.6 : 1.75;
  b.box(x, 0.25, z, w, 0.8, d, { tone, material: 'painted-metal' });
  b.collider(x, 0, z, w, 0.25, d);
  b.box(x, 1.05, z, alongZ ? 1.55 : 2.6, 0.6, alongZ ? 2.6 : 1.55, { tone: TONE.DARK, material: 'glass' });
  const trim = (a: number, side: number, y: number, l: number, d: number, h: number, look: Look) =>
    alongZ ? b.box(x + side, y, z + a, d, h, l, look) : b.box(x + a, y, z + side, l, h, d, look);
  trim(0, 0, 1.6, 2.64, 1.6, 0.055, STEEL_DETAIL);
  for (const s of [-1, 1]) {
    trim(0, s * 0.78, 1.02, 0.1, 0.04, 0.6, STEEL_DETAIL);
    trim(0, s * 0.88, 0.78, 4.55, 0.025, 0.065, PLASTIC('block'));
    trim(-1.08, s * 0.89, 1.12, 0.22, 0.25, 0.12, DARK);
    trim(-2.31, s * 0.61, 0.7, 0.05, 0.39, 0.19, PLASTIC('block'));
    trim(2.31, s * 0.62, 0.68, 0.05, 0.42, 0.2, PLASTIC('hot'));
    for (const a of [-1.5, 1.5]) for (const hub of [false, true]) {
      const r = hub ? 0.18 : 0.36, offset = s * (hub ? 0.94 : 0.84);
      const wheel = new THREE.CylinderGeometry(r, r, hub ? 0.04 : 0.18, 12);
      b.mesh(alongZ ? wheel.rotateZ(Math.PI / 2) : wheel.rotateX(Math.PI / 2),
        [x + (alongZ ? offset : a), 0.36, z + (alongZ ? a : offset)], hub ? STEEL_DETAIL : DARK);
    }
  }
  trim(-2.31, 0, 0.45, 0.05, 0.7, 0.33, DARK);
  trim(2.31, 0, 0.46, 0.05, 0.45, 0.22, PLASTIC('block'));
  // The roof lamp of a Tokyo taxi.
  b.box(x, 1.65, z, 0.5, 0.2, 0.2, lit(PLASTIC('accent'), LAMP));
}

// --------------------------------------------------------------- north row

function northRow(b: LevelBuilder) {
  // Behind and beside Center Gai.
  b.box(-52, 0, -42, 16, 13, 36, GREY_TILE);
  windowBands(b, [-60, -60, -44, -24], 2, 13, 3.4, ['n', 'w']);
  b.box(-38, 0, -55, 12, 11, 10, { ...CAST, tint: 0xf3efe8 });
  b.box(-38, 0, -34, 12, 11, 20, { ...RENDER, tint: 0xeef2f6 });
  windowBands(b, [-44, -44, -32, -24], 2.4, 11, 3, ['n', 'w']);
  parapet(b, [-44, -44, -32, -24], 11, CAST, { n: [[-36, -32]] });
  // The alley off Center Gai and its fire stair to the roof over Center Gai and Bunkamura-dori.
  fireStair(b, -33.4, -1, -46.4, -44.8, 11, 19);
  vending(b, -40, -49.6, 's', 'hot');
  vending(b, -38.8, -49.6, 's', 'block');

  // Center Gai: the gate over its mouth, signs hung out over the street, poles and their wires.
  for (const x of [-31.6, -26.4]) b.box(x, 0, -19.2, 0.4, 6.2, 0.4, { ...STEEL, noNav: true });
  b.box(-29, 6.2, -19.2, 6.6, 1.2, 0.5, { ...PLASTIC('hot', true), noNav: true });
  lettering(b, 'CENTER GAI', 's', -18.95, -29, 6.5, 0.09, lit(PLASTIC('block')));
  for (let i = 0; i < 5; i++) {
    const z = -24 - 7.5 * i;
    verticalSigns(b, -31.6, z, false, 3.4, 2 + (i % 2), i);
    if (z - 3.5 > -36 || z - 3.5 < -40) verticalSigns(b, -26.4, z - 3.5, false, 3.4, 2, i + 2);
  }
  pole(b, -31.4, -30);
  pole(b, -31.4, -53);
  pole(b, -26.6, -38);
  wires(b, [-31.4, 8.2, -30], [-31.4, 8.2, -53], 0.9, 12);
  wires(b, [-31.4, 7.9, -30], [-26.6, 8.0, -38], 0.6);
  wires(b, [-26.6, 8.2, -38], [-31.4, 8.0, -53], 0.7);
  wires(b, [-31.4, 7.6, -30], [-26.6, 7.2, -21], 0.4, 4);
  vending(b, -31.1, -34, 'e', 'water');
  vending(b, -31.1, -56, 'e', 'block');
  vending(b, -26.9, -50, 'w', 'hot');
  // Center Gai's east side, beyond the alley; its shop fronts.
  b.box(-16, 0, -50, 20, 10, 20, { ...CREAM_TILE, tint: 0xf6ece2 });
  windowBands(b, [-26, -60, -6, -40], 2.6, 10, 3.2, ['n']);
  for (const z of [-45, -54]) b.box(-26.03, 0.2, z, 0.06, 2.6, 5, GLASS);

  // The alley behind QFRONT, from Center Gai to the north road.
  vending(b, -24, -39.4, 's', 'block');
  vending(b, -22.8, -39.4, 's', 'water');
  b.box(-12, 0, -39.3, 1.6, 1.2, 1.2, { mat: 'dark', material: 'plastic' });
  qfront(b);

  // Signs up the north road's facades.
  for (let i = 0; i < 3; i++) {
    verticalSigns(b, -5.6, -24 - 5 * i, false, 3.2, 3, i + 1);
    verticalSigns(b, 6.4, -47 - 5 * i, false, 3.2, 2, i + 3);
    verticalSigns(b, -5.6, -44 - 5 * i, false, 3.2, 2, i);
  }
  // The north road: a utility pole and its wires.
  pole(b, 6.6, -36);
  wires(b, [6.6, 8.2, -36], [6.6, 8.2, -59], 1, 10);

  neBlock(b);
}

function qfront(b: LevelBuilder) {
  const outer: Rect = [-26, -36, -6, -18];
  // Ground floor shop and the café above, open to the crossing and Center Gai; the screen floors above them are solid.
  shell(b, outer, 0, 9.9, 0.4, { ...SILVER_TILE, tint: 0xf1f4f6 }, {
    s: [[-22, -10, 0, 4.2], [-25, -7, CAFE + 1, CAFE + 3.8]],
    w: [[-28, -22, 0, 4.2], [-34, -20, CAFE + 1, CAFE + 3.8]],
    e: [[-24, -20, 0, 4.2]],
    n: [[-12, -9.6, 0, 2.6]],
  });
  b.slab(-26, -36, -6, -18, 0.08, 0.08, TILE);
  slab(b, [-25.6, -35.6, -6.4, -18.4], CAFE, 0.4, { mat: 'wood', material: 'planks' }, [[-24.2, -35.6, -16.3, -33.2]]);
  b.stairs(-24, 0.08, -34.4, '+x', 17, 1.8, { ...STEEL, rise: (CAFE - 0.08) / 17, run: 0.45 });
  b.box(-16, 9.9, -27, 20, 8.1, 18, { ...SILVER_TILE, tint: 0xf1f4f6 });
  windowBands(b, outer, 10.6, 18, 3.2, ['s']);
  parapet(b, outer, 18, CAST);
  // The giant screen over the crossing, and a smaller one on the corner.
  screen(b, 's', -18, -24, -8, 10.6, 6.8, 'cyan', 'left');
  screen(b, 'w', -26, -32, -22, 11, 5, 'violet');
  // The café: a counter along the north wall and its tables at the glazing.
  b.box(-11, CAFE, -34.6, 8, 1.1, 0.8, { mat: 'dark', material: 'painted-wood' });
  for (const [x, z] of [[-22, -20.6], [-17, -20.6], [-12, -20.6], [-24.4, -25], [-24.4, -30], [-13, -26], [-18, -30]] as const) {
    b.box(x, CAFE, z, 0.9, 0.75, 0.9, { mat: 'wood', material: 'painted-wood' });
  }
  // Small, repeated stock on the shelf faces and shop valance.
  for (const x of [-20, -14]) for (const s of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      b.box(x, 0.14 + row * 0.39, -28 + s * 0.53, 4, 0.07, 0.1, DARK);
      for (let i = 0; i < 13; i++) b.box(x - 1.8 + i * 0.3, 0.21 + row * 0.39, -28 + s * 0.52,
        0.24, 0.2 + (i % 3) * 0.04, 0.055, PLASTIC((['cyan', 'accent', 'block', 'hot'] as const)[(row + Math.floor(i / 3)) % 4]));
    }
  }
  for (let i = 0; i < 20; i++) b.box(-21.7 + 0.6 * i, 4.25, -17.96, 0.6, 0.34, 0.15, PLASTIC(i % 2 ? 'block' : 'cyan'));
  // The shop below: shelves and a till.
  for (const x of [-20, -14]) b.box(x, 0.08, -28, 4, 1.6, 1, { mat: 'blockAlt', material: 'painted-metal' });
  b.box(-10, 0.08, -24, 2.4, 1.05, 1, { mat: 'dark', material: 'painted-wood' });
}

function neBlock(b: LevelBuilder) {
  const rect: Rect = [6, -40, 28, -18];
  b.box(17, 0, -29, 22, 14, 22, { ...TILED_FACADE, tint: 0xf4f1ea });
  windowBands(b, rect, 2.2, 14, 3.4, ['s']);
  b.box(17, 0.3, -17.96, 18, 2.8, 0.06, GLASS);
  screen(b, 's', -18, 9, 25, 5.6, 7, 'magenta', 'right');
  screen(b, 'w', 6, -36, -26, 6, 6, 'accent');
  parapet(b, rect, 14, CAST, { n: [[24.4, 26.2]] });
  // The roof deck: benches and a water tank for cover.
  b.box(12, 14, -36, 3, 2.6, 3, STEEL);
  b.box(22, 14, -24, 4, 0.5, 1, { mat: 'wood', material: 'planks' });
  // The fire stair in the alley behind, against the block's north wall, and the block beyond.
  fireStair(b, 26, -1, -42.4, -40.8, 14, 24);
  b.box(17, 0, -53, 22, 9, 14, { ...RENDER, tint: 0xe9edf0 });
  windowBands(b, [6, -60, 28, -46], 2.4, 9, 3.2, ['n']);
  vending(b, 8, -45.4, 's', 'block');
  vending(b, 9.2, -45.4, 's', 'hot');
}

// --------------------------------------------------------------- west: the 109 fork

function west(b: LevelBuilder) {
  // The 1O9 tower at the fork: a silver drum with its sign tower at the prow; two crossed boxes make its collider.
  const [x, z, r, h] = [-44, -4, 7.5, 24];
  b.mesh(new THREE.CylinderGeometry(r, r, h, 20), [x, h / 2, z], { ...SILVER, noCollide: true, tint: 0xf2f4f7 });
  b.collider(x, 0, z, 2 * r, h, 1.38 * r);
  b.collider(x, 0, z, 1.38 * r, h, 2 * r);
  for (let y = 3.2; y < h - 1; y += 3.4) {
    b.mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 1.3, 20), [x, y + 0.65, z], GLASS);
  }
  b.mesh(new THREE.CylinderGeometry(r - 0.3, r - 0.3, 1, 20, 1, true), [x, h + 0.5, z], { ...SILVER, noCollide: true });
  b.cylinder(x + r - 0.8, 0, z, 1.9, h + 7, { ...SILVER, segments: 12, noNav: true });
  // The sign on the tower's face, standing clear of it (its radius reaches x + r + 1.1).
  b.box(x + r + 1.25, h - 6, z, 0.2, 11, 2.2, lit(PLASTIC('hot'), LAMP));
  lettering(b, '1O9', 'e', x + r + 1.35, z, h - 4.6, 0.3, lit(PLASTIC('block')), true);
  // The ring of shop fronts at its foot.
  b.mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 2.6, 20, 1, true), [x, 1.6, z], { ...GLASS });

  // West of it to the edge, and the buildings either side of the two roads.
  b.box(-56, 0, -5, 8, 14, 22, { ...CREAM_TILE, tint: 0xe7ebee });
  windowBands(b, [-60, -16, -52, 6], 2.4, 14, 3.2, ['w']);
  verticalSigns(b, -51.7, -14, false, 4, 3, 3);
  verticalSigns(b, -51.7, 4, false, 4, 3, 1);
  vending(b, -51.4, -14.5, 'e', 'water');
  pole(b, -36.5, 5.5);
  pole(b, -36.5, -15.5);
  wires(b, [-36.5, 8.2, 5.5], [-26.5, 8, 15.8], 0.8);
  wires(b, [-36.5, 8.2, -15.5], [-32, 8, -24], 0.8);
  tree(b, -30, -14);
}

// --------------------------------------------------------------- east: the JR viaduct

function tracks(b: LevelBuilder) {
  // The Yamanote Line's deck, north to south along the whole east side, on piers you can walk between.
  b.box(37, F2 - 1, 0, 10, 1, 2 * P + 4, { ...CAST, tint: 0xd9dcdf });
  for (let z = -54; z <= 54; z += 12) {
    const foot = z > EDGE ? RIVER : 0;
    for (const x of [32.6, 41.4]) b.box(x, foot, z, 1.2, F2 - 1 - foot, 1.2, CONCRETE);
  }
  // The deck's railings, open where the stair, the station and the train's doors meet it.
  b.wall('z', -P - 2, P + 2, 41.92, F2, 1.1, 0.16, [], { ...STEEL, noNav: true });
  b.wall('z', -P - 2, P + 2, 32.08, F2, 1.1, 0.16, [[-52.6, -49.2], [28, 44]], { ...STEEL, noNav: true });
  // The track bed, visual.
  for (const x of [36.3, 37.7]) for (const [a, c] of [[-P - 2, -42], [-1.4, P + 2]] as const) {
    b.box(x, F2, (a + c) / 2, 0.1, 0.12, c - a, { ...DARK, material: 'steel' });
  }
  // The stair up from the street at the north end, and its landing.
  b.stairs(31, 0, -40, '-z', 24, 2, { ...TREADS, rise: F2 / 24, run: 0.45 });
  b.slab(30, -52.8, 32, -50.8, F2, 0.3, TREADS);
  // A Yamanote train in the platform: silver cars with the green band.
  const body: BuildOpts = { mat: 'metal', material: 'painted-metal', tint: 0xf3f5f7 };
  const green: Look = { tone: TONE.HEAL, noCollide: true, material: 'painted-metal', unbaked: true };
  trainCar(b, 'z', -42, -22, 37, F2, 3, [2.5, 7.2, 11.9, 16.6], body, green);
  trainCar(b, 'z', -21.4, -1.4, 37, F2, 3, [2.5, 7.2, 11.9, 16.6], body, green);
  // Platform furniture on the walkways: a bench and a sign post.
  for (const z of [-50, 12]) b.box(40.6, F2, z, 0.6, 0.45, 2.4, { mat: 'boss', material: 'plastic' });
  for (const z of [-48, 14, -4]) b.box(33.4, F2, z, 0.25, 2.6, 0.25, { ...STEEL, noNav: true });
}

// --------------------------------------------------------------- Hachikō plaza

function plaza(b: LevelBuilder) {
  b.slab(-26, 12, 30, 22, KERB, KERB, PAVE);
  // Hachikō on his plinth, sitting, looking towards the station.
  const [hx, hz] = [-16, 17.5];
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
  const [kx, kz] = [18, 17];
  b.box(kx, KERB, kz, 5, 3.6, 4, { ...RENDER, tint: 0xfafafa });
  b.box(kx, KERB + 3.6, kz, 5.8, 0.4, 4.8, DEEP);
  b.box(kx, KERB, kz - 2.01, 1.2, 2.3, 0.04, GLASS);
  b.box(kx - 1.7, KERB + 1, kz - 2.01, 1.1, 1.2, 0.04, GLASS);
  b.sphere(kx, KERB + 4.3, kz - 2.2, 0.28, lit(SIGN(TONE.HOSTILE)));
  b.box(kx, KERB + 2.7, kz - 2.03, 2.2, 0.5, 0.04, lit(PLASTIC('block'), LAMP));
  lettering(b, 'KOBAN', 'n', kz - 2.05, kx, KERB + 2.73, 0.062, PLASTIC('dark'));

  for (const [x, z] of [[-23, 16.5], [-9, 19.5], [8, 19.5], [26, 19.5]] as const) tree(b, x, z);
  // Benches round the planters and a bus shelter on the west edge.
  for (const x of [-12, 3]) b.box(x, KERB, 16, 3, 0.45, 0.6, { mat: 'wood', material: 'planks' });
  b.box(-24.5, KERB, 13.8, 0.12, 2.5, 3.2, { ...GLASS, noCollide: false });
  b.box(-23.5, KERB + 2.5, 13.8, 2.2, 0.15, 3.6, STEEL_DETAIL);
}

// --------------------------------------------------------------- the station

/** The station's footprint; walls 0.5 inside it. */
const STATION: Rect = [-26, 22, 30, 44];
/**
 * The two stairs from the concourse to 2F run along the south wall towards the side walls (`x` the foot, `z` the
 * flight's centre); the third, from 2F to 3F, runs east behind the mural wall.
 */
const S1 = { x: -13, z: 42.3 }, S2 = { x: 17, z: 42.3 }, S3 = { x: -20, z: 30.5 };
const UP2 = 24, UP3 = 23, RUN = 0.45;
/** The mural wall on 2F, between the corridor and the JR concourse. */
const MURAL_Z = 28.75;
/** The Ginza Line's track, its train and its viaduct over the JR tracks. */
const GINZA_Z = 40.6;

function station(b: LevelBuilder) {
  const [x1, z1, x2, z2] = STATION, t = 0.5;
  const walls: BuildOpts = { ...CAST, tint: 0xeef0f1 };
  // Outer walls, all the way up: the exits on the ground floor, the corridor's glass wall, the JR and Ginza openings.
  // The plaza's second exit, the gates' gap and the south exit line up, so the river terrace shows from the plaza.
  b.wall('x', x1, x2, z1 + t / 2, 0, 20, t, [[-20, -12, 0, 4.5], [-2, 6, 0, 4.5], [-24, 28, F2 + 1, F2 + 5.2]], walls);
  b.wall('x', x1, x2, z2 - t / 2, 0, 20, t, [[-3, 7, 0, 4.5]], walls);
  b.wall('z', z1 + t, z2 - t, x1 + t / 2, 0, 20, t, [[z1 + t, MURAL_Z - 0.25, F2, F2 + 5.5]], walls);
  b.wall('z', z1 + t, z2 - t, x2 - t / 2, 0, 20, t, [[30, 36, 0, 4.5], [30, 40, F2, F2 + 4], [GINZA_Z - 2, GINZA_Z + 2, F3, F3 + 3.6]], walls);
  // The corridor's glazing: mullions only, the panes are open (the view down onto the plaza and the crossing).
  for (let x = -24; x <= 28; x += 3) b.box(x, F2 + 1, z1 + 0.25, 0.14, 4.2, 0.3, STEEL_DETAIL);
  b.box(2, F2 + 0.9, z1 + 0.25, 52, 0.12, 0.5, STEEL_DETAIL);
  // Signs over the Hachikō exit and over the exit to the river walk, and the same over the south exit inside.
  b.box(-16, 4.7, z1 - 0.06, 7, 0.8, 0.1, PLASTIC('dark'));
  lettering(b, 'HACHIKO', 'n', z1 - 0.11, -16, 4.8, 0.085, lit(PLASTIC('block')));
  b.box(2, 4.7, z1 - 0.06, 7.4, 0.8, 0.1, lit(PLASTIC('water'), LAMP));
  lettering(b, 'SHIBUYA STREAM', 'n', z1 - 0.11, 2, 4.82, 0.08, lit(PLASTIC('block')));
  b.box(2, 4.7, z2 - t - 0.06, 7.4, 0.8, 0.1, lit(PLASTIC('water'), LAMP));
  lettering(b, 'SHIBUYA STREAM', 'n', z2 - t - 0.11, 2, 4.82, 0.08, lit(PLASTIC('block')));
  windowBands(b, STATION, 14.5, 20, 3, ['n', 's']);

  // Floors: the concourse's tile, 2F with the two stair wells, 3F with the third, the roof.
  const inner: Rect = [x1 + t, z1 + t, x2 - t, z2 - t];
  b.slab(inner[0], inner[1], inner[2], inner[3], KERB, KERB, TILE);
  const top1 = S1.x - UP2 * RUN, top2 = S2.x + UP2 * RUN, top3 = S3.x + UP3 * RUN;
  slab(b, inner, F2, 0.5, TILE, [[top1, S1.z - 1.2, S1.x, inner[3]], [S2.x, S2.z - 1.2, top2, inner[3]]]);
  slab(b, inner, F3, 0.5, TILE, [[S3.x, S3.z - 1.1, top3, S3.z + 1.1]]);
  b.box((x1 + x2) / 2, 20, (z1 + z2) / 2, x2 - x1 + 0.6, 0.6, z2 - z1 + 0.6, { ...CAST, noNav: true });
  b.stairs(S1.x, KERB, S1.z, '-x', UP2, 2.4, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.stairs(S2.x, KERB, S2.z, '+x', UP2, 2.4, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.stairs(S3.x, F2, S3.z, '+x', UP3, 2.2, { ...STEEL, rise: (F3 - F2) / UP3, run: RUN });
  // The stair wells' balustrades on 2F and 3F.
  b.rail(top1 + 1, S1.z - 1.25, S1.x, S1.z - 1.25, F2);
  b.rail(S2.x, S2.z - 1.25, top2 - 1, S2.z - 1.25, F2);
  b.rail(S3.x, S3.z - 1.15, top3 - 1, S3.z - 1.15, F3);

  // Ground floor: ticket gates across the middle, pillars, two kiosks.
  for (let x = -21; x <= 25; x += 2.3) {
    if (Math.abs(x - 2) < 1.4) continue;
    b.box(x, KERB, 33, 0.32, 1.0, 1.6, { mat: 'metal', material: 'painted-metal', tint: 0xdfe3e6 });
    b.box(x, KERB + 1.0, 32.3, 0.3, 0.05, 0.3, lit(PLASTIC('foliage'), LAMP));
  }
  for (const x of [-14, -4.5, 14]) for (const z of [27, 38]) {
    b.box(x, KERB, z, 1, F2 - 0.5 - KERB, 1, CONCRETE);
    b.box(x, F2, z, 1, F3 - 0.5 - F2, 1, CONCRETE);
  }
  for (const [x, z] of [[-8, 38.5], [12, 38.5]] as const) {
    b.box(x, KERB, z, 3.2, 2.4, 2, { mat: 'hot', material: 'painted-metal' });
    b.box(x, KERB + 2.4, z, 3.6, 0.2, 2.4, DARK);
  }
  for (const z of [27, 30]) b.box(x1 + 0.6, KERB + 1.4, z, 0.1, 1.4, 2.4, lit(PLASTIC('water'), LAMP));

  stationDetail(b, inner);

  // 2F: the mural wall between the corridor and the JR concourse, the mural on its north face.
  b.wall('x', inner[0], inner[2], MURAL_Z, F2, F3 - 0.5 - F2, 0.5, [[inner[0], -21.5], [20, inner[2]]], walls);
  mural(b, -18, 16, MURAL_Z - 0.25);
  for (let x = -20; x <= 12; x += 8) b.box(x, F2, 26, 2.4, 0.45, 0.6, { mat: 'wood', material: 'planks' });
  // The JR concourse: gates to the deck, a departures board.
  for (let z = 31; z <= 39; z += 2.4) b.box(27.6, F2, z, 1.6, 1, 0.32, { mat: 'metal', material: 'painted-metal', tint: 0xdfe3e6 });
  b.box(29.1, F2 + 3, 35, 0.3, 1.2, 6, PLASTIC('dark'));
  b.slab(29.5, 30, 32.1, 40, F2, 0.5, TILE);

  // 3F: the Ginza Line platform under its arched roof, a lemon-yellow train in it, the viaduct over the JR tracks.
  const RIBS: Look = { mat: 'block', noCollide: true, material: 'painted-metal', unbaked: true };
  for (let x = -14; x <= 28; x += 4) {
    b.mesh(new THREE.TorusGeometry(6.6, 0.18, 5, 18, Math.PI).rotateY(Math.PI / 2), [x, F3 - 0.2, GINZA_Z - 3.7], RIBS);
  }
  const yellow: BuildOpts = { mat: 'accent', material: 'painted-metal' };
  const brown: Look = { mat: 'wood', noCollide: true, material: 'painted-metal', unbaked: true };
  trainCar(b, 'x', -12, 4, GINZA_Z, F3, 2.6, [2.5, 7.3, 12.1], yellow, brown);
  trainCar(b, 'x', 4.6, 20.6, GINZA_Z, F3, 2.6, [2.5, 7.3, 12.1], yellow, brown);
  for (const x of [-8, 6, 24]) b.box(x, F3, 34, 2.6, 0.45, 0.6, { mat: 'boss', material: 'plastic' });
  for (const x of [-10, 12]) b.box(x, F3 + 3.4, 36, 3, 0.7, 0.2, lit(PLASTIC('accent'), LAMP));
  b.box(38.75, F3 - 0.8, GINZA_Z, 18.5, 0.8, 4, CONCRETE);
  b.rail(30, GINZA_Z - 1.9, 48, GINZA_Z - 1.9, F3);
  b.rail(30, GINZA_Z + 1.9, 48, GINZA_Z + 1.9, F3);
  b.box(37, F2, GINZA_Z, 1, F3 - 0.8 - F2, 1, CONCRETE);
}

/** Lights, signs and line colours inside the station, the platform screen doors and the exit's canopy. */
function stationDetail(b: LevelBuilder, [x1, z1, x2, z2]: Rect) {
  const light: Look = { ...lit(PLASTIC('block'), LAMP), light: CEILING_LIGHT }, sign = lit(PLASTIC('accent'), LAMP);
  // Ceiling light strips under 2F, 3F and the roof.
  for (const [y, from, to] of [[F2 - 0.55, z1 + 1, z2 - 1], [F3 - 0.55, z1 + 1, MURAL_Z - 0.3], [F3 - 0.55, MURAL_Z + 0.3, z2 - 1], [19.95, 30, z2 - 1]] as const) {
    for (let x = x1 + 3; x < x2 - 1; x += 6) b.box(x, y, (from + to) / 2, 0.35, 0.05, to - from, light);
  }
  // Hanging wayfinding signs over the concourse: yellow panels with a dark band.
  for (const [x, z] of [[-16, 26], [6, 26], [-6, 35.5], [20, 35.5]] as const) {
    b.box(x, 4.7, z, 3.2, 0.55, 0.08, sign);
    b.box(x, 4.8, z - 0.05, 2.6, 0.3, 0.02, PLASTIC('dark'));
    for (const s of [-1, 1]) b.box(x + s * 1.3, 5.25, z, 0.04, 1.2, 0.04, DARK);
  }
  // The JR line's green band round the 2F concourse, the Ginza line's orange round 3F.
  for (const [y, opts] of [[F2 + 2.6, { tone: TONE.HEAL, noCollide: true, material: 'painted-metal' }], [F3 + 2.4, { mat: 'accent', noCollide: true, material: 'painted-metal' }]] as const) {
    b.box((x1 + x2) / 2, y, z2 - 0.03, x2 - x1, 0.3, 0.04, opts);
    b.box(x1 + 0.03, y, (MURAL_Z + 0.3 + z2) / 2, 0.04, 0.3, z2 - MURAL_Z - 0.3, opts);
  }
  // Tactile paving from the Hachikō exit to the gates, and from the plaza's second exit straight to the south exit.
  paint(b, -16, KERB, (z1 + 32) / 2, 0.3, 32 - z1, YELLOW_PAINT);
  paint(b, 2, KERB, (z1 + z2) / 2, 0.3, z2 - z1, YELLOW_PAINT);
  paint(b, -7, KERB, 31.8, 18, 0.3, YELLOW_PAINT);
  for (const x of [-8, 6, 24]) {
    for (let i = -2; i < 3; i++) b.box(x + 0.5 * i, F3 + 0.45, 34, 0.46, 0.045, 0.56, PLASTIC('violet'));
    for (const dx of [-1.25, 0, 1.25]) b.box(x + dx, F3 + 0.46, 34, 0.05, 0.13, 0.47, STEEL_DETAIL);
  }
  // Platform screen doors along the Ginza platform's edge, open where the train's doors are.
  const doors: Gap[] = [-12, 4.6].flatMap(a => [2.5, 7.3, 12.1].map((d): Gap => [a + d - 0.15, a + d + 1.45]));
  b.wall('x', -14, 22, GINZA_Z - 1.55, F3, 1.3, 0.16, doors, { mat: 'metal', material: 'painted-metal', tint: 0xeef1f3 });
  b.box(4, F3 + 1.3, GINZA_Z - 1.55, 36, 0.06, 0.2, lit(PLASTIC('accent'), LAMP));
  // The canopy over the Hachikō exit and the station's name over the corridor's glass.
  b.box(-16, 4.6, z1 - 1.2, 12, 0.3, 2.4, { ...DEEP, noNav: true });
  b.box(2, 20.6, z1 + 0.6, 30, 2.4, 0.4, PLASTIC('dark', true));
  lettering(b, 'SHIBUYA', 'n', z1 + 0.4, 2, 20.85, 0.27, lit(PLASTIC('block')));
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
  const rect: Rect = [-52, 16, -26, 44], walls: BuildOpts = { ...SILVER_TILE, tint: 0xe9ecef };
  b.box(-39, 0, 30, 26, F2 - 0.4, 28, { ...CAST, tint: 0xe4e6e8 });
  b.slab(-52, 16, -26, 44, F2, 0.4, TILE);
  shell(b, rect, F2, 6, 0.5, walls, { n: [[-44.6, -40.8, 0, 3]], e: [[22.5, MURAL_Z - 0.25]] });
  b.slab(-52, 16, -26, 44, 16, 3, { ...walls, noNav: true });
  windowBands(b, rect, 1.2, 5.2, 3, ['e']);
  windowBands(b, rect, F2 + 1.2, 16, 3.2, ['e']);
  b.stairs(-30, KERB, 15, '-x', UP2, 1.8, { ...STEEL, rise: (F2 - KERB) / UP2, run: RUN });
  b.slab(-44.8, 14.1, -40.8, 16, F2, 0.4, TREADS);
  // The hall: shop kiosks, pillars, a bench row.
  for (const [x, z] of [[-46, 24], [-32, 24], [-46, 36], [-32, 36]] as const) b.box(x, F2, z, 1, 5.5, 1, CONCRETE);
  for (const [x, z, w, d] of [[-39, 33, 4, 2.4], [-48, 29, 2.4, 4], [-39, 22, 3.4, 1.2]] as const) {
    b.box(x, F2, z, w, 2.2, d, { mat: 'boss', material: 'painted-metal' });
  }
  for (const z of [35, 40]) b.box(-28, F2, z, 0.6, 0.45, 3, { mat: 'wood', material: 'planks' });
  // Shop fronts round the hall's walls, and its ceiling lights.
  [-48, -40, -32].forEach((x, i) => {
    b.box(x, F2 + 0.2, 43.47, 5, 2.8, 0.04, lit(PLASTIC((['hot', 'water', 'boss'] as const)[i]), LAMP));
    b.box(x, F2 + 3.1, 43.45, 5, 0.6, 0.06, lit(PLASTIC('block')));
  });
  for (const z of [30, 38]) b.box(-51.47, F2 + 0.2, z, 0.04, 2.8, 5, lit(PLASTIC(z === 30 ? 'accent' : 'foliage'), LAMP));
  for (let x = -49; x < -27; x += 6) b.box(x, 12.95, 30, 0.35, 0.05, 26, { ...lit(PLASTIC('block'), LAMP), light: CEILING_LIGHT });
}

// --------------------------------------------------------------- south: Shibuya Stream

function stream(b: LevelBuilder) {
  // The retaining wall's face, open where the terrace, the stairs and the bridge meet it, and its railing.
  for (const [a, c] of [[-P, -54.5], [-50, -44], [-36, -6], [10, 34], [38.5, P]] as const) {
    b.box((a + c) / 2, RIVER - 1, EDGE + 0.2, c - a, 4, 0.4, CONCRETE);
  }
  for (const [a, c] of [[-P, -54.5], [-50, -44], [-36, -6], [10, 37], [40, P]] as const) b.rail(a, EDGE + 0.2, c, EDGE + 0.2, 0, STEEL);
  // The stepped terrace down towards the water, straight out of the station's south exit (a metre of walk at its
  // foot, so the channel's 0.5 m edge is a step and the terrace's first one too); two narrow stairs along the wall,
  // the east one under the JR tracks.
  b.stairs(2, RIVER, CHANNEL - 1, '-z', 10, 16, { ...PAVE, rise: 0.3, run: 0.54 });
  b.stairs(34, RIVER, EDGE + 1, '+x', 10, 2, { ...PAVE, rise: 0.3, run: 0.45 });
  b.stairs(-50, RIVER, EDGE + 1, '-x', 10, 2, { ...PAVE, rise: 0.3, run: 0.45 });
  // The river in its channel, shallow enough to wade.
  paint(b, 0, RIVER - 0.25, CHANNEL + 1.5, 2 * P + 12, 3, WATER);
  // The waterfall wall beside the terrace.
  for (let x = 12; x <= 30; x += 1.1) b.box(x, RIVER, EDGE + 0.45, 0.7, 2.8, 0.05, SPRAY);
  b.box(21, RIVER, EDGE + 1.3, 18, 0.35, 1.4, { mat: 'blockAlt', material: 'cast-concrete' });
  // Inari bridge: the street over the river walk in the west, its parapets.
  b.box(-40, -0.8, (EDGE + P + 4) / 2, 8, 0.8, P + 4 - EDGE, CONCRETE);
  for (const x of [-43.85, -36.15]) b.box(x, 0, (EDGE + P) / 2, 0.3, 1.1, P - EDGE, { ...CAST, noNav: true });
  for (const z of [51.5, 58.5]) for (const x of [-43.4, -36.6]) b.box(x, RIVER, z, 0.8, 2.2, 0.8, CONCRETE);
  // Shibuya Stream's restaurant arcade along the south side, open fronts under a canopy.
  b.box(0, RIVER - 1, 63.5, 2 * P + 12, 8, 6, { ...TILED_FACADE, tint: 0xd9d4cc });
  for (let x = -54; x <= 54; x += 12) {
    if (Math.abs(x + 40) < 6) continue;
    b.box(x, RIVER, 59.9, 0.6, 3.6, 0.6, CONCRETE);
    b.box(x + 6, RIVER + 0.2, 60.48, 5, 2.6, 0.04, GLASS);
    b.box(x + 6, RIVER + 3, 60.5, 3, 0.5, 0.06, lit(PLASTIC(x % 24 === 6 ? 'hot' : 'accent')));
  }
  b.box(0, RIVER + 3.6, 60.1, 2 * P + 12, 0.25, 1.6, STEEL_DETAIL);
  for (const x of [-26, 26]) tree(b, x, 58.8, RIVER);
  for (const x of [-28, -14, 22]) b.box(x, RIVER, EDGE + 3, 3, 0.45, 0.7, { mat: 'wood', material: 'planks' });
  // The street behind the station: a bus stop and its shelter.
  b.box(-18, 2.6, 46.5, 4, 0.12, 1.2, STEEL_DETAIL);
  b.box(-18, 0, 46.5, 0.12, 2.6, 1.2, GLASS);
}

// --------------------------------------------------------------- neon and street lamps

/** A neon tube (6 cm) along X or Z from `a1` to `a2`, `out` of a wall at `plane`: visual, and a light in the bake. */
function tube(b: LevelBuilder, alongX: boolean, plane: number, a1: number, a2: number, y: number, mat: BuildOpts['mat']) {
  const look: Look = { mat, noCollide: true, material: 'plastic', unbaked: true, glow: TUBE, light: TUBE_LIGHT };
  const mid = (a1 + a2) / 2, len = Math.abs(a2 - a1);
  if (alongX) b.box(mid, y, plane, len, 0.06, 0.06, look);
  else b.box(plane, y, mid, 0.06, 0.06, len, look);
}

/** The warm white of a street lamp's head and a bollard's top. */
const STREET_LAMP: Look = { mat: 'siding', noCollide: true, material: 'plastic', unbaked: true, glow: STREETLIGHT, light: STREETLIGHT_LIGHT };

/** A neon tube standing upright at (`x`, `z`) from `y1` to `y2`. */
function vtube(b: LevelBuilder, x: number, z: number, y1: number, y2: number, mat: BuildOpts['mat']) {
  const look: Look = { mat, noCollide: true, material: 'plastic', unbaked: true, glow: TUBE, light: TUBE_LIGHT };
  b.box(x, y1, z, 0.06, y2 - y1, 0.06, look);
}

/**
 * Neon round a block's top: a tube along each face named, just under the roof's edge, and one up each of its corners
 * from `low`. The cyberpunk outline that draws the city against the dusk.
 */
function outline(b: LevelBuilder, [x1, z1, x2, z2]: Rect, top: number, faces: string, mat: BuildOpts['mat'], low = 3) {
  const o = 0.1, y = top - 0.2;
  if (faces.includes('n')) tube(b, true, z1 - o, x1, x2, y, mat);
  if (faces.includes('s')) tube(b, true, z2 + o, x1, x2, y, mat);
  if (faces.includes('w')) tube(b, false, x1 - o, z1, z2, y, mat);
  if (faces.includes('e')) tube(b, false, x2 + o, z1, z2, y, mat);
  const corners: [number, number, string][] = [[x1, z1, 'nw'], [x2, z1, 'ne'], [x1, z2, 'sw'], [x2, z2, 'se']];
  for (const [x, z, at] of corners) {
    if (faces.includes(at[0]!) || faces.includes(at[1]!)) vtube(b, x + (x === x1 ? -o : o), z + (z === z1 ? -o : o), low, top, mat);
  }
}

/** A Japanese street lamp: a grey pole, an arm out over the road (`dx`, `dz`), a flat warm head. */
function lamp(b: LevelBuilder, x: number, y: number, z: number, dx: number, dz: number) {
  b.cylinder(x, y, z, 0.08, 6.2, { ...CAST, segments: 8, noNav: true });
  b.box(x + dx / 2, y + 6.0, z + dz / 2, Math.abs(dx) + 0.1, 0.08, Math.abs(dz) + 0.1, STEEL_DETAIL);
  b.box(x + dx, y + 5.86, z + dz, 0.55, 0.12, 0.3, DARK);
  b.box(x + dx, y + 5.8, z + dz, 0.5, 0.03, 0.26, STREET_LAMP);
}

/** A bollard light on the river walk: a short post, its top glowing. */
function bollard(b: LevelBuilder, x: number, y: number, z: number) {
  b.box(x, y, z, 0.22, 0.8, 0.22, { ...STEEL, noNav: true });
  b.box(x, y + 0.8, z, 0.22, 0.12, 0.22, STREET_LAMP);
}

/**
 * The night's light: neon tubes along the shop fronts of Center Gai and its alleys, Bunkamura-dori, Dōgenzaka and the
 * station, strips under the JR deck, a ring round the 1O9, the river arcade's canopy; street lamps along the roads and
 * the station's back street, bollards on the river walk. Each glows, and the bake takes it as a light
 * (render/lightmap.ts `glowEmitters`), so the streets wear its colour.
 */
function lights(b: LevelBuilder) {
  // Center Gai, both sides: tubes over the shop fronts and a second row higher up, magenta, cyan and violet.
  for (const [a1, a2, mat] of [[-59, -51, 'violet'], [-43, -37, 'magenta'], [-33, -25, 'cyan']] as const) {
    tube(b, false, -31.88, a1, a2, 3.0, mat);
    tube(b, false, -31.88, a1 + 0.5, a2 - 0.5, 6.8, mat === 'cyan' ? 'magenta' : 'cyan');
  }
  for (const [a1, a2, mat] of [[-59, -55.5, 'magenta'], [-51, -45, 'cyan'], [-35, -29, 'violet']] as const) {
    tube(b, false, -26.12, a1, a2, a1 > -36 ? 4.6 : 3.0, mat);
    if (a1 < -36) tube(b, false, -26.12, a1 + 0.5, a2 - 0.5, 6.4, mat === 'cyan' ? 'violet' : 'cyan');
  }
  // The alleys: behind QFRONT and off Center Gai.
  for (const [a1, a2, mat] of [[-25.5, -20.5, 'magenta'], [-15.5, -11, 'accent'], [-9, -6.2, 'cyan']] as const) tube(b, true, -39.88, a1, a2, 2.85, mat);
  tube(b, true, -39.88, -25.5, -6.2, 6.2, 'violet');
  tube(b, true, -49.88, -43.5, -38.5, 2.85, 'magenta');
  tube(b, true, -49.88, -43.5, -32.5, 7.6, 'cyan');
  // Bunkamura-dori and the north road: the NE block's and the WN block's street faces.
  tube(b, true, -17.88, 7, 27, 4.7, 'cyan');
  tube(b, true, -23.88, -59, -46, 3.2, 'violet');
  tube(b, true, -23.88, -59, -46, 8.2, 'magenta');
  tube(b, false, -5.88, -35, -24, 4.6, 'cyan');
  tube(b, false, 6.12, -39, -24, 3.2, 'magenta');
  // Dōgenzaka: Mark City's street face, the west block's.
  tube(b, true, 15.88, -51.5, -45.5, 4.4, 'magenta');
  tube(b, false, -51.88, -15, 5, 3.4, 'cyan');
  // The station: a band over the plaza's exits, another over the south exit.
  tube(b, true, 21.88, -24, 28, 5.6, 'cyan');
  tube(b, true, 44.12, -24, 28, 5.6, 'magenta');
  // Under the JR deck: strips along both edges of its underside, and along its outer faces.
  for (const x of [32.15, 41.85]) {
    tube(b, false, x, -50, -10, 5.85, 'cyan');
    tube(b, false, x, 10, 44, 5.85, 'magenta');
  }
  for (const x of [31.95, 42.05]) tube(b, false, x, -P - 2, P + 2, 6.5, 'violet');
  // Inside: the corridor's sill and the mural wall's top, the Ginza platform's back wall, Mark City's hall.
  tube(b, true, 22.62, -24, 28, F2 + 1.02, 'cyan');
  tube(b, true, MURAL_Z - 0.3, -21, 19.5, F3 - 0.75, 'magenta');
  tube(b, true, 22.62, -24, 28, F3 + 3.2, 'violet');
  tube(b, true, GINZA_Z - 1.9, -14, 22, F3 + 0.05, 'magenta');
  tube(b, false, -51.38, 18, 42, F2 + 4.8, 'cyan');
  tube(b, true, 43.38, -50, -28, F2 + 4.8, 'magenta');
  // The 1O9: a ring round its foot and one round its crown, upright strips down the face towards the crossing.
  const ring = (y: number, mat: BuildOpts['mat']) => b.mesh(new THREE.TorusGeometry(7.62, 0.05, 4, 40).rotateX(Math.PI / 2), [-44, y, -4],
    { mat, noCollide: true, material: 'plastic', unbaked: true, glow: TUBE, light: TUBE_LIGHT } as Look);
  ring(3.0, 'magenta');
  ring(23.6, 'cyan');
  for (const deg of [-62, -38, 38, 62]) {
    const t = deg * Math.PI / 180;
    vtube(b, -44 + 7.6 * Math.cos(t), -4 + 7.6 * Math.sin(t), 3.2, 23.4, deg < 0 ? 'cyan' : 'magenta');
  }
  // The blocks round the crossing outlined in neon along their roofs and up their corners.
  outline(b, [-26, -36, -6, -18], 18, 'swe', 'magenta', 10);
  outline(b, [6, -40, 28, -18], 14, 'sw', 'cyan');
  outline(b, [-44, -44, -32, -24], 11, 'se', 'violet');
  outline(b, [-60, -60, -44, -24], 13, 's', 'cyan');
  outline(b, [-26, -60, -6, -40], 10, 'e', 'magenta');
  outline(b, [6, -60, 28, -46], 9, 'w', 'violet');
  outline(b, [-60, -16, -52, 6], 14, 'e', 'magenta');
  outline(b, [-52, 16, -26, 44], 16, 'n', 'cyan', 8);
  outline(b, [44, -60, 60, -8], 16, 'ws', 'violet');
  outline(b, [44, 4, 60, EDGE], 20, 'wn', 'magenta');
  outline(b, [-26, 22, 30, 44], 20.3, 'ns', 'cyan', 8);
  // More vertical signs, stacked high: the north road, Bunkamura-dori, the east road, Dōgenzaka.
  for (const [x, z, alongX, from, n, seed] of [
    [43.6, -12, false, 3.5, 4, 1], [43.6, -24, false, 3.5, 4, 3], [43.6, -46, false, 3.5, 4, 5], [43.6, 8, false, 3.5, 5, 2], [43.6, 30, false, 3.5, 5, 4],
    [-58, -23.6, true, 3.4, 3, 0], [-49, -23.6, true, 3.4, 3, 2], [7.2, -17.6, true, 3.2, 4, 6], [27, -17.6, true, 3.2, 4, 1],
    [-50, 15.6, true, 8.2, 2, 3], [-28, 15.6, true, 8.2, 2, 5], [-6.4, -45, false, 3.2, 3, 4], [5.6, -30, false, 3.2, 3, 0],
  ] as const) verticalSigns(b, x, z, alongX, from, n, seed);
  // The river arcade's canopy edge, warm, and a cool line along the water.
  for (let x = -57; x < 57; x += 12) tube(b, true, 59.28, x, x + 9, RIVER + 3.5, x % 24 === 3 ? 'magenta' : 'accent');
  tube(b, true, CHANNEL - 0.05, -P, P, RIVER - 0.4, 'cyan');

  // Street lamps along the roads and the station's back street; bollards on the river walk.
  for (const [x, y, z, dx, dz] of [[-5.3, KERB, -30, 1.4, 0], [-5.3, KERB, -52, 1.4, 0], [5.3, KERB, -42, -1.4, 0],
    [-56, KERB, -22.5, 0, 1.4], [-48, KERB, -22.5, 0, 1.4], [-40, KERB, 5.4, 0, 1.4], [-30, KERB, 5.4, 0, 1.4],
    [-22, KERB, 47.1, 0, -1.4], [24, KERB, 47.1, 0, -1.4], [-54, KERB, 46.8, 0, -1.4]] as const) lamp(b, x, y, z, dx, dz);
  for (let x = -52; x <= 52; x += 13) bollard(b, x, RIVER, 60);
}

// --------------------------------------------------------------- street things

/**
 * The street things where walkers go (bicycle bays, A-frame boards, potted plants, post boxes, roof tanks, a kei
 * truck): a kit piece without a collider may only stand where nobody walks (level/dressing.ts `propIfClear`), so
 * these are level geometry. Each is a collider with a plain stand-in drawn on Low only (`flatOnly`); the realistic
 * tiers draw the Japan kit's piece in its place (shibuya-dressing.ts reads the same tables). Same colliders on
 * every tier.
 */
/** A bay of `n` mamachari side by side, 0.65 m apart, each 1.8 m long: along X (the bikes pointing along Z) or Z. */
export const BIKE_BAYS: readonly (readonly [x: number, y: number, z: number, n: number, alongX: boolean])[] = [
  [15, KERB, 44.95, 6, true], [-13, KERB, 44.95, 6, true], [34.2, 0, -25, 5, false], [34.2, 0, 16, 5, false], [24, KERB, 15.2, 4, true],
];
/** A-frame shop boards: where, facing (yaw: 0 faces +Z), and the `signs` cell on the board. */
export const BOARDS: readonly (readonly [x: number, y: number, z: number, yaw: number, cell: string])[] = [
  [-31.5, KERB, -29, Math.PI / 2, 'kanban-menu'], [-26.5, KERB, -46, -Math.PI / 2, 'ramen'], [-17, 0, -39.4, 0, 'kanban-menu'],
  [-9, 0, -39.4, 0, 'izakaya'], [-25.3, KERB, 20, Math.PI / 2, 'kanban-menu'], [-49, KERB, 15.4, Math.PI, 'gyudon'],
];
export const POTS: readonly (readonly [x: number, y: number, z: number])[] = [
  [-31.3, KERB, -23.6], [-26.7, KERB, -58], [-21, 0, -39.4], [13, 0, -45.55], [-37.5, 0, -49.4],
];
export const POSTBOXES: readonly (readonly [x: number, y: number, z: number, yaw: number])[] = [
  [14.6, KERB, 15.5, Math.PI], [-31.5, KERB, -21.8, Math.PI / 2], [-25, KERB, 46.6, 0],
];
/** FRP panel water tanks on the roofs (3 x 2 m, yaw 0 long along X). */
export const TANKS: readonly (readonly [x: number, y: number, z: number, yaw: number])[] = [
  [-52, 13, -50, 0], [52, 16, -40, Math.PI / 2], [-44, 16, 36, 0],
];
/** A kei truck under the JR deck, along Z. */
export const TRUCK = [38, 0, 25.5] as const;

function stands(b: LevelBuilder) {
  const flat = (mat: BuildOpts['mat'], extra: BuildOpts = {}): BuildOpts => ({ mat, flatOnly: true, ...extra });
  for (const [x, y, z, n, alongX] of BIKE_BAYS) {
    const w = n * 0.65;
    const [sx, sz] = alongX ? [w, 1.8] : [1.8, w];
    // The bay's volume (no-nav: nobody routes over the bikes), and on Low a steel rack: a rail along the bay, posts.
    b.collider(x, y, z, sx, 1.1, sz, { noNav: true });
    b.box(x, y + 0.3, z, alongX ? w : 0.06, 0.06, alongX ? 0.06 : w, flat('metal', { noCollide: true }));
    for (let i = 0; i <= n; i++) {
      const a = -w / 2 + i * 0.65;
      b.box(x + (alongX ? a : 0), y, z + (alongX ? 0 : a), 0.05, 0.75, 0.05, flat('metal', { noCollide: true }));
    }
  }
  for (const [x, y, z, yaw] of BOARDS) {
    const [sx, sz] = Math.abs(Math.sin(yaw)) > 0.5 ? [0.5, 0.62] : [0.62, 0.5];
    b.box(x, y, z, sx, 0.92, sz, flat('dark'));
  }
  for (const [x, y, z] of POTS) {
    b.box(x, y, z, 0.95, 0.35, 0.85, flat('roof', { noCollide: true }));
    b.box(x, y + 0.35, z, 0.85, 0.4, 0.75, flat('foliage', { noCollide: true }));
    b.collider(x, y, z, 0.95, 0.75, 0.85, { noNav: true });
  }
  for (const [x, y, z, yaw] of POSTBOXES) {
    const [sx, sz] = Math.abs(Math.sin(yaw)) > 0.5 ? [0.38, 0.44] : [0.44, 0.38];
    b.box(x, y, z, sx, 1.21, sz, flat('hot'));
  }
  for (const [x, y, z, yaw] of TANKS) {
    const [sx, sz] = Math.abs(Math.sin(yaw)) > 0.5 ? [2.1, 3.0] : [3.0, 2.1];
    b.box(x, y, z, sx, 1.7, sz, flat('siding'));
  }
  const [tx, ty, tz] = TRUCK;
  b.box(tx, ty, tz - 0.6, 1.45, 0.8, 2.2, flat('block', { noNav: true }));
  b.box(tx, ty, tz + 1.05, 1.45, 1.57, 1.25, flat('block', { noNav: true }));
  b.box(tx, ty + 1.0, tz + 1.69, 1.3, 0.45, 0.04, flat('dark', { noCollide: true }));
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
    [0, -62.5, 12, 5, 12], [-29, -62.5, 6, 5, 11], [-62.5, -20, 5, 8, 13], [-62.5, 10, 5, 8, 14], [62.5, -2, 5, 12, 16],
    [37, -63, 16, 6, 14], [37, 63.5, 10, 3, 14], [-62.5, (44 + EDGE) / 2, 5, EDGE - 44, 12],
  ] as const) b.box(x, 0, z, w, h, d, { ...CAST, tint: 0xe8eaec });
  // The blocks west of Mark City, to the edge.
  b.box(-56, 0, 29, 8, 16, 30, { ...GREY_TILE, tint: 0xe2e5e8 });
  windowBands(b, [-60, 14, -52, 44], 2.4, 16, 3.2, ['w']);
  b.box(-62.5, RIVER - 1, (EDGE + 62) / 2, 5, 8, 62 - EDGE, CONCRETE);
  b.box(62.5, RIVER - 1, (EDGE + 62) / 2, 5, 8, 62 - EDGE, CONCRETE);
  b.box(52, 0, -34, 16, 16, 52, { ...CREAM_TILE, tint: 0xeceae6 });
  windowBands(b, [44, -60, 60, -8], 2.4, 16, 3.2, ['e']);
  // Scramble Square's base beside the station; the Ginza viaduct runs into its west face.
  const base: BuildOpts = { mat: 'blockAlt', material: 'concrete', tint: 0xdfe3e6 };
  b.box(52, 0, (4 + GINZA_Z - 2) / 2, 16, 20, GINZA_Z - 2 - 4, base);
  b.box(52, 0, (GINZA_Z + 2 + EDGE) / 2, 16, 20, EDGE - GINZA_Z - 2, base);
  b.box(54, 0, GINZA_Z, 12, 20, 4, base);
  b.box(46, 0, GINZA_Z, 4, F3 - 0.8, 4, base);
  b.box(46, F3 + 3.6, GINZA_Z, 4, 20 - F3 - 3.6, 4, base);
  windowBands(b, [44, 4, 60, EDGE], 2.4, 20, 3.4, ['e']);
  screen(b, 'w', 44, 10, 28, 8, 7, 'violet');
  screen(b, 'w', 44, -40, -22, 6, 6, 'cyan');
  // The billboards that look down on the crossing from the roofs round it.
  billboard(b, 'w', 44.5, -56, -40, 16, 6, 'magenta');
  billboard(b, 'n', 16.5, -50, -36, 16, 5.5, 'accent');
  billboard(b, 'e', -52.5, -12, 0, 14, 6, 'cyan');
  billboard(b, 's', -24.5, -58, -46, 13, 5, 'violet');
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
  const solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], lights: THREE.BufferGeometry[] = [];
  const neon: Record<'magenta' | 'cyan' | 'violet', THREE.BufferGeometry[]> = { magenta: [], cyan: [], violet: [] };
  const colours = ['magenta', 'cyan', 'violet'] as const;
  let k = 0;
  const tower = (x: number, z: number, w: number, d: number, h: number, base = 0, bands = 4) => {
    solid.push(new THREE.BoxGeometry(w, h, d).translate(x, base + h / 2, z));
    // Cyberpunk towers: neon up the two corners nearest the map, and a giant ad on the face that looks at it.
    const sx = -Math.sign(x) || 1, sz = -Math.sign(z) || 1, edge = colours[k++ % 3]!, ad = colours[k % 3]!;
    for (const [cx, cz] of [[x + sx * (w / 2 + 0.2), z - sz * (d / 2 + 0.2)], [x - sx * (w / 2 + 0.2), z + sz * (d / 2 + 0.2)], [x + sx * (w / 2 + 0.2), z + sz * (d / 2 + 0.2)]]) {
      neon[edge].push(new THREE.BoxGeometry(0.5, h, 0.5).translate(cx!, base + h / 2, cz!));
    }
    const facesX = Math.abs(x) > Math.abs(z), size = Math.min(facesX ? d : w, 24) * 0.7, adH = Math.min(h * 0.22, 26);
    (b.level.displays ??= []).push({
      skyline: true, x: facesX ? x + sx * (w / 2 + 0.47) : x, y: base + h * 0.55,
      z: facesX ? z : z + sz * (d / 2 + 0.47),
      yaw: facesX ? sx * Math.PI / 2 : sz > 0 ? 0 : Math.PI, width: size, height: adH, colour: ad,
    });
    for (let pane = 1; pane < 9; pane++) {
      solid.push(new THREE.BoxGeometry(0.19, h, 0.18).translate(x - w / 2 + w * pane / 9, base + h / 2, z + sz * (d / 2 + 0.06)));
      solid.push(new THREE.BoxGeometry(0.18, h, 0.19).translate(x + sx * (w / 2 + 0.06), base + h / 2, z - d / 2 + d * pane / 9));
    }
    neon[ad].push((facesX ? new THREE.BoxGeometry(0.3, adH, size) : new THREE.BoxGeometry(size, adH, 0.3))
      .translate(facesX ? x + sx * (w / 2 + 0.3) : x, base + h * 0.55, facesX ? z : z + sz * (d / 2 + 0.3)));
    for (let y = base + bands, k = 0; y + 2 < base + h; y += bands, k++) {
      (litBand(x, z, k, 0) ? lights : glass).push(new THREE.BoxGeometry(w + 0.1, 2.2, d + 0.1).translate(x, y + 1.1, z));
    }
  };
  // Scramble Square: the tower over the east of the station, its crown stepped back.
  tower(54, 24, 18, 24, 150, 20, 4.4);
  tower(54, 24, 13, 18, 18, 170, 6);
  tower(90, -2, 26, 30, 170, 0, 4.2);
  tower(32, 88, 30, 22, 105, 0, 4);
  tower(-70, 84, 18, 18, 160, 0, 4.4);
  for (const [x, z, w, h] of [[-100, -100, 30, 70], [-54, -106, 26, 52], [-12, -100, 34, 64], [34, -108, 28, 82],
    [80, -90, 30, 58], [-108, -40, 28, 60], [-106, 28, 24, 46], [108, 56, 30, 66], [72, 108, 26, 54]] as const) {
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
  b.mesh(merge(lights), [0, 0, 0], { ...LIT_WINDOW, separate: true, moving: true });
  for (const mat of colours) b.mesh(merge(neon[mat]), [0, 0, 0], { mat, noCollide: true, material: 'plastic', separate: true, moving: true, glow: NEON });
}
