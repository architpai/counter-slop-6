import * as THREE from 'three';
import { ATMOSPHERE, GRADE, REAL_GRADE } from '../render/palette';
import {
  Kit, candles, coffin, deadTree, furnish, giantEye, gothicWindow, gravestone, ironFence, lamp, metal, plastic, pumpkin, setPower, shards, stone, tentacle, wooden,
} from './kits';
import { floor, markers, rails, walls } from './parts';
import type { Rect } from './parts';
import type { BuildOpts, LevelBuilder } from './build';

/**
 * GRAVE HOLLOW, the horror world (docs/WORLDS.md): a churchyard under a sick moon. The ruined church in the middle has
 * a gallery on both sides, half a roof with a beam to run along, and a bell tower; bridges go from its galleries to the
 * manor in the east and the graves on their terraces in the west. Under the northern graves are the catacombs. Something
 * large lives beneath it all.
 */
const P = 54;
/** The church's galleries, the manor's upper floor and the cottages' roofs. */
const UP = 5, ROOF = 10.4;

const WALL: BuildOpts = { mat: 'stone', material: 'cast-concrete' };
const DARKSTONE: BuildOpts = { mat: 'blockAlt', material: 'cast-concrete', tint: 0xc9cfd4 };
const FLAG: BuildOpts = { mat: 'stone', material: 'paving' };
const BOARDS: BuildOpts = { mat: 'wood', material: 'planks', tint: 0xb3a59a };
const TIMBER: BuildOpts = { mat: 'dark', material: 'wood' };
const MANOR: BuildOpts = { mat: 'boss', material: 'siding', tint: 0xddd0f0 };
const SLATES: BuildOpts = { mat: 'shingle', material: 'shingles' };

export function buildGravehollow(level: LevelBuilder): void {
  setPower(1);
  const detail = furnish(level), b = detail.builder;
  b.level.bounds = { minX: -P, maxX: P, minZ: -P, maxZ: P };
  b.level.playerStart.set(0, 0, 42);
  b.level.shadow = { center: new THREE.Vector3(), radius: P * 1.15 };
  b.level.mood = { horizon: 0x5f8f86, zenith: 0x12202e, fog: 0x466b68, sun: 0xb9e8d2, sunIntensity: 1.35, hemiIntensity: 1.75,
    hemiSky: 0x8fb4bd, hemiGround: 0x55655c, fogNear: 45, fogFar: 180, sunDisc: false, night: true, sunDir: [-80, 90, -120],
    grade: GRADE.gravehollow, sky: 'gravehollow', realistic: { exposure: -2.9, signGlow: 4.6, fill: 5, rim: 0.8, grade: REAL_GRADE.gravehollow, atmosphere: ATMOSPHERE.gravehollow } };
  ground(b);
  edges(b);
  church(b);
  graves(b);
  manor(b);
  catacombs(b);
  cottage(b);
  village(b);
  sky(b);
  detail.flush();
  markers(b, 'arenaSpawns', [[0, 0, 44], [0, 0, -46], [-50, 0, 24], [50, 0, 24], [-20, 0, -22], [50, 0, -24], [-7, UP, 6], [7, UP, 6], [-30, 2.2, 8], [35, UP, 4], [-28, 3.8, -36], [30, UP, -36], [-33, UP, 38], [33, UP, 38]]);
  b.level.teamSpawns = ([
    [[-50, 0, 24], [-33, UP, 38], [-20, 0, -22], [-28, 3.8, -36], [-7, UP, 6]],
    [[50, 0, 24], [33, UP, 38], [50, 0, -24], [30, UP, -36], [35, UP, 4]],
  ] as const).map(team => team.map(p => new THREE.Vector3(...p)));
}

function ground(b: LevelBuilder): void {
  b.box(0, -1, 0, 2 * P + 6, 1, 2 * P + 6, { mat: 'foliage', material: 'grass', tint: 0xffffff });
  const path: BuildOpts = { ...FLAG, noCollide: true };
  b.box(0, 0, 32, 5, 0.03, 36, path); b.box(0, 0, 20, 84, 0.028, 4, path); b.box(16.5, 0, 0, 15, 0.03, 4, path); b.box(-17, 0, 6, 15, 0.03, 4, path); b.box(-13, 0, -13, 4, 0.03, 26, path); b.box(14, 0, -20, 4, 0.03, 40, path);
}

/** The churchyard wall, railings on it, and the woods outside. */
function edges(b: LevelBuilder): void {
  for (const s of [-1, 1]) { b.box(0, 0, s * P, 2 * P + 6, 6.5, 6, WALL); b.box(s * P, 0, 0, 6, 6.5, 2 * P + 6, WALL); }
  const inner = P - 3;
  for (const yaw of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) {
    const kit = new Kit(b, -Math.sin(yaw) * inner, 0, -Math.cos(yaw) * inner, yaw), back = new Kit(b, kit.x - Math.sin(yaw) * 0.6, 6.5, kit.z - Math.cos(yaw) * 0.6, yaw);
    ironFence(back, 100, 2.2, false);
    for (let x = -48; x <= 48; x += 8) { kit.box(x, 0, 0.1, 1, 7.4, 0.5, stone('stone')); kit.put(new THREE.ConeGeometry(0.8, 1, 4), x, 7.9, 0.1, stone('blockDeep'), 0, Math.PI / 4); }
    for (const x of [-36, -12, 12, 36]) {
      kit.box(x, 0, 0.14, 2.8, 3.2, 0.24, wooden); kit.box(x, 3.2, 0.14, 3.4, 0.4, 0.4, stone('blockDeep')); for (const s of [-1, 1]) { kit.box(x + s * 1.55, 0, 0.14, 0.4, 3.3, 0.4, stone('blockDeep')); kit.box(x + s * 2.4, 2.2, 0.3, 0.3, 0.5, 0.3, lamp('slime')); kit.box(x + s * 2.4, 2.7, 0.3, 0.42, 0.1, 0.42, metal('dark')); }
      if (Math.abs(x) === 36) { const at = new THREE.Vector3(x, 0, 1.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); b.marker('spawns', kit.x + at.x, 0, kit.z + at.z); }
    }
  }
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = 66 + (i * 7 % 5) * 5; deadTree(new Kit(b, Math.cos(a) * r, 0, Math.sin(a) * r, i), 17 + (i * 5 % 6) * 2, i + 40); }
}

/** The church: nave, galleries, half a roof and the bell tower. */
function church(b: LevelBuilder): void {
  const rect: Rect = [-9, -14, 9, 14], tall = 10, lights: [number, number, number, number][] = [[-11.5, -9.3, 1.2, 4.2], [-6, -3.8, 1.2, 4.2], [4.4, 6.6, 1.2, 4.2], [9, 11.2, 1.2, 4.2], [-10.5, -8.3, 6, 8.8], [4.6, 6.8, 6, 8.8]];
  walls(b, rect, 0, tall, 0.6, WALL, { s: [[-2.2, 2.2, 0, 4.4], [-1.8, 1.8, 5.9, 9]], n: [[-1.6, 1.6, 0, 3.6], [-8, -5.2, UP, 8], [5.2, 8, UP, 8]], w: [...lights, [-1.4, 1.4, 0, 3.4], [-1.2, 1.2, UP, 8]], e: [...lights, [-1.4, 1.4, 0, 3.4], [-1.2, 1.2, UP, 8]] });
  b.box(0, 0, 0, 16.8, 0.04, 26.8, { ...FLAG, noCollide: true });
  floor(b, [-8.4, -13.4, -5, 13.4], UP, 0.4, BOARDS); floor(b, [5, -13.4, 8.4, 13.4], UP, 0.4, BOARDS); floor(b, [-5, 9.8, 5, 13.4], UP, 0.4, BOARDS);
  for (const s of [-1, 1]) {
    for (const z of [-11, -5.6, 2.8, 9.4]) { b.box(s * 5.1, 0, z, 0.7, UP - 0.4, 0.7, WALL); }
    const start = s < 0 ? 3 : -0.5; b.stairs(s * 3.9, 0, start, '-z', 17, 2, { rise: UP / 17, ...BOARDS });
    const z = start - 7.65; b.slab(Math.min(s * 2.8, s * 5), z - 2.2, Math.max(s * 2.8, s * 5), z + 0.05, UP, 0.35, BOARDS);
    rails(b, UP, [[s * 2.9, z - 2.2, s * 2.9, z], [s * 2.8, z - 2.1, s * 5, z - 2.1], [s * 5.1, -13.4, s * 5.1, z - 2.2], [s * 5.1, z, s * 5.1, 9.8]], TIMBER);
    for (const [k, z2] of [[0, -10.5], [1, 6], [2, 11.6]] as const) { const arch = new Kit(b, s * 9.02, 0, z2, s * Math.PI / 2); if (k !== 2) gothicWindow(arch, 0, 5.9, 0.02, 2.3, 3.2, null); }
  }
  rails(b, UP, [[-5, 9.9, 5, 9.9]], TIMBER);
  // What is left of the roof, and the ridge beam between its halves.
  floor(b, [-9.4, -14.4, 9.4, -6], ROOF, 0.4, SLATES); floor(b, [-9.4, 10, 9.4, 14.4], ROOF, 0.4, SLATES); b.slab(-0.7, -6, 0.7, 10, ROOF, 0.4, TIMBER);
  const top = new Kit(b, 0, ROOF - 0.4, 0); for (const z of [-4, -1, 2, 5, 8]) for (const s of [-1, 1]) top.box(s * (3.4 + (z * 7 % 3) * 0.5), 0, z, 6 - (z % 3), 0.22, 0.24, wooden, 0, 0, s * -0.05);
  for (const s of [-1, 1]) for (const z of [-14, -7, 11, 14]) { b.box(s * 9.6, 0, z, 1.1, 8.6, 1.1, DARKSTONE); new Kit(b, s * 9.6, 8.6, z).put(new THREE.ConeGeometry(0.75, 2.4, 4), 0, 1.2, 0, stone('blockDeep'), 0, Math.PI / 4); }
  const front = new Kit(b, 0, 0, 14); front.ringed(0, 7.45, 0.1, 2, 0.24, stone('blockDeep'), 0, 0, 24); for (let i = 0; i < 6; i++) front.box(0, 7.4, 0.1, 3.7, 0.1, 0.1, metal('dark'), 0, 0, i * Math.PI / 6); front.box(0, 4.4, 0.1, 5.4, 0.5, 0.5, stone('blockDeep'));
  for (const s of [-1, 1]) { front.box(s * 2.5, 0, 0.1, 0.6, 4.5, 0.5, stone('blockDeep')); front.box(s * 3.5, 2.6, 0.3, 0.34, 0.6, 0.34, lamp('accent')); }
  // The altar, the pews, the candles.
  b.box(0, 0, -11.6, 4, 1.2, 1.4, DARKSTONE); candles(new Kit(b, 0, 1.2, -11.6), 9, 1.3); candles(new Kit(b, -7.2, 0, -12), 7, 0.8); candles(new Kit(b, 7.2, 0, -12), 7, 0.8); candles(new Kit(b, 0, 0, -3), 6, 0.6);
  giantEye(new Kit(b, 0, 0, -13.3), 0, 6.4, 0, 1.5, 'crimson');
  for (const z of [7.6, 5.2]) for (const s of [-1, 1]) { if (s < 0 && z < 6) continue; b.box(s * 1.9, 0, z, 2, 0.95, 0.6, BOARDS); }
  for (const [x, z] of [[-6.8, 8], [6.9, 4], [-6.8, -3.6]] as const) coffin(new Kit(b, x, 0, z), z > 5);

  // The bell tower: up from the west gallery round its side, in at the top.
  walls(b, [-4, -22, 4, -14], 0, ROOF - 0.4, 0.6, WALL, { s: [[-1.6, 1.6, 0, 3.6]], n: [[-1.4, 1.4, 0, 3.4]], w: [[-19, -17, 6, 8.6]], e: [[-19, -17, 6, 8.6]] }); floor(b, [-4, -22, 4, -14], ROOF, 0.4, FLAG);
  for (const [x, z] of [[-3.5, -21.5], [3.5, -21.5], [-3.5, -14.6], [3.5, -14.6]] as const) b.box(x, ROOF, z, 0.9, 5.3, 0.9, WALL); b.slab(-4.4, -22.4, 4.4, -13.8, ROOF + 5.7, 0.4, WALL); b.mesh(new THREE.ConeGeometry(6, 8, 4).rotateY(Math.PI / 4), [0, ROOF + 9.7, -18.1], { ...SLATES, noCollide: true }); b.collider(0, ROOF + 5.7, -18.1, 5, 5, 5, { noNav: true, material: 'shingles' });
  const bell = new Kit(b, 0, ROOF + 3.3, -18); bell.put(new THREE.CylinderGeometry(0.6, 1.25, 1.5, 16), 0, 0.9, 0, metal('accent')); bell.ball(0, 0.1, 0, 0.26, metal('dark')); bell.bar(0, 1.9, 0, 0.12, 7, 'x', wooden);
  b.slab(-8.6, -16.4, -4, -14, UP, 0.35, BOARDS); b.stairs(-5.1, UP, -16.3, '-z', 18, 1.9, { rise: (ROOF - UP) / 18, ...BOARDS }); b.slab(-6.2, -26.8, 1.6, -24.35, ROOF, 0.35, BOARDS); b.slab(-1.6, -24.4, 1.6, -22, ROOF, 0.35, BOARDS); rails(b, UP, [[-8.5, -16.4, -8.5, -14], [-8.6, -16.3, -6.2, -16.3]], TIMBER); rails(b, ROOF, [[-6.1, -26.8, -6.1, -24.4], [-6.2, -26.7, 1.6, -26.7], [1.5, -26.8, 1.5, -22], [-1.5, -24.4, -1.5, -22], [-4, -21.9, -1.6, -21.9], [1.6, -21.9, 4, -21.9]], TIMBER);
  for (const x of [-6, 1.4]) b.box(x, 0, -26.6, 0.4, ROOF - 0.35, 0.4, TIMBER);
  b.slab(4, -16.4, 8.6, -14, UP, 0.35, BOARDS); b.stairs(16.2, 0, -15.2, '-x', 17, 2, { rise: UP / 17, ...BOARDS }); rails(b, UP, [[4, -16.3, 8.6, -16.3]], TIMBER);
  markers(b, 'spawns', [[0, 0, -7.4], [7, UP, -10], [0, 0, -19]]);
  markers(b, 'snipers', [[-2.4, ROOF, -17], [-4, ROOF, 12], [0, UP, 11.6]]);
  markers(b, 'pickups', [[0, 0, 2], [-7, UP, -11], [2, ROOF, -20], [6.6, ROOF, 12], [0, UP, 12]]);
}

/** Graves on two terraces, tombs to climb, the bridge in from the west gallery. */
function graves(b: LevelBuilder): void {
  const low = 2.2, high = 4.4, EARTH: BuildOpts = { mat: 'foliage', material: 'grass', tint: 0xf4fff0 };
  b.box(-38, 0, -2, 24, low, 28, EARTH); b.box(-45, low, -2, 10, high - low, 28, EARTH);
  const edge = new Kit(b, -26, 0, -2, Math.PI / 2); for (let i = 0; i < 14; i++) edge.box(-13 + i * 2, 0, 0.04, 1.9, low + 0.1, 0.16, stone(i % 2 ? 'stone' : 'blockAlt')); const back = new Kit(b, -40, low, -2, Math.PI / 2); for (let i = 0; i < 14; i++) back.box(-13 + i * 2, 0, 0.04, 1.9, high - low + 0.1, 0.16, stone(i % 2 ? 'blockAlt' : 'stone'));
  b.stairs(-22.35, 0, -11, '-x', 8, 3, { rise: low / 8, ...FLAG }); b.stairs(-22.35, 0, 8, '-x', 8, 3, { rise: low / 8, ...FLAG }); b.stairs(-36.35, low, -12, '-x', 8, 3, { rise: low / 8, ...FLAG }); b.stairs(-36.35, low, 8.4, '-x', 8, 3, { rise: low / 8, ...FLAG });
  b.slab(-21.8, -1.2, -9, 1.2, UP, 0.35, BOARDS); b.stairs(-26.35, low, 0, '+x', 10, 2.4, { rise: (UP - low) / 10, ...BOARDS }); rails(b, UP, [[-21.8, -1.1, -9.2, -1.1], [-21.8, 1.1, -9.2, 1.1]], TIMBER); for (const s of [-1, 1]) b.box(-16, 0, s, 0.4, UP - 0.35, 0.4, TIMBER);
  // Tombs with flat roofs: cover, and a step up.
  for (const [x, z, y, glow] of [[-33, -6, low, 'slime'], [-32, 4.4, low, 'violet'], [-46, -10, high, 'slime'], [-46, 5, high, 'violet']] as const) {
    b.box(x, y, z, 3.6, 2.6, 4, WALL); b.box(x, y + 2.6, z, 4.2, 0.35, 4.6, DARKSTONE);
    const kit = new Kit(b, x + 1.8, y, z, Math.PI / 2); kit.box(0, 0, 0.02, 1.2, 1.9, 0.1, metal('dark')); kit.box(0, 1.95, 0.05, 1.7, 0.3, 0.24, stone('blockDeep')); for (const s of [-1, 1]) { kit.box(s * 1.2, 0, 0.08, 0.36, 2.5, 0.3, stone('blockAlt')); kit.box(s * 0.3, 0.9, 0.09, 0.12, 0.5, 0.05, lamp(glow)); }
  }
  let n = 0;
  for (const [x1, x2, y] of [[-38, -28, low], [-49, -42, high]] as const) for (let x = x1; x <= x2; x += 3.2) for (let z = -13.5; z <= 11; z += 3.4) {
    n++;
    const near = [[-33, -6], [-32, 4.4], [-46, -10], [-46, 5]].some(([tx, tz]) => Math.abs(x - tx!) < 3 && Math.abs(z - tz!) < 3.4) || Math.abs(z + 12) < 2 || Math.abs(z - 8.4) < 2 || (y === low && Math.abs(z) < 2) || n % 4 === 0;
    if (!near) gravestone(new Kit(b, x, y, z, Math.PI / 2, 1.1), n, n % 3 === 0, (n % 5 - 2) * 0.07);
  }
  deadTree(new Kit(b, -29, low, -13.6), 9, 3, true); deadTree(new Kit(b, -48.6, high, -2.6), 11, 5, true); deadTree(new Kit(b, -20, 0, 14.6), 10, 9, true);
  markers(b, 'spawns', [[-35.6, low, 0], [-43, high, -3]]);
  markers(b, 'snipers', [[-41.4, high, -7]]);
  markers(b, 'pickups', [[-28, low, -0.4], [-48, high, 0.6], [-37.6, low, -9]]);
}

/** The manor: hall and dining room, bedrooms over them, a flat roof between the gables. */
function manor(b: LevelBuilder): void {
  const rect: Rect = [24, -14, 46, 14], top = 9.6, up: Rect = [43.4, 0.65, 45.6, 8.4], over: Rect = [43.4, -8.4, 45.6, -0.6];
  walls(b, rect, 0, top - 0.4, 0.4, MANOR, { w: [[-1.8, 1.8, 0, 3.4], [-10, -7.4, 1.1, 3.3], [7.4, 10, 1.1, 3.3], [-1.4, 1.4, UP, 8], [-10, -7.4, 6, 8.2], [7.4, 10, 6, 8.2]], n: [[34, 37, 0, 3.3], [30, 32.6, UP, 8], [38, 41, 6, 8.2]], s: [[27, 30, 1.1, 3.3], [38, 41, 0, 3.3], [32, 34.6, UP, 8]], e: [[-10, -7, 0, 3.3], [9.4, 12, 6, 8.2]] });
  b.box(35, 0, 0, 21.2, 0.03, 27.2, { ...BOARDS, noCollide: true });
  floor(b, [24.4, -13.6, 45.6, 13.6], UP, 0.4, BOARDS, [up]); floor(b, rect, top, 0.4, SLATES, [over]);
  b.stairs(44.5, 0, 8.3, '-z', 17, 2, { rise: UP / 17, ...BOARDS }); b.stairs(44.5, UP, -0.8, '-z', 16, 2, { rise: (top - UP) / 16, ...BOARDS });
  rails(b, UP, [[43.3, 0.6, 43.3, 8.4], [43.4, 8.5, 45.6, 8.5]], TIMBER); rails(b, top, [[43.3, -8, 43.3, -0.6], [43.4, -0.5, 45.6, -0.5], [24.1, -14, 24.1, 14], [24, -13.9, 46, -13.9], [24, 13.9, 46, 13.9], [45.9, -14, 45.9, 14]], TIMBER);
  b.wall('z', -13.6, 13.6, 34, 0, UP - 0.4, 0.25, [[-9, -6, 0, 3], [3, 7, 0, 3]], MANOR); b.wall('x', 24.4, 34, -4, 0, UP - 0.4, 0.25, [[27, 30, 0, 3]], MANOR);
  b.wall('x', 24.4, 43, 3.4, UP, 4.2, 0.25, [[30, 33, 0, 3], [38, 41, 0, 3]], MANOR); b.wall('z', -13.6, 3.4, 36, UP, 4.2, 0.25, [[-9, -5, 0, 3]], MANOR);
  // The balcony over the door, and the bridge to it.
  b.slab(20.6, -6, 24, 6, UP, 0.4, BOARDS); for (const z of [-5.6, -2, 2, 5.6]) b.box(20.9, 0, z, 0.45, UP - 0.4, 0.45, TIMBER); b.slab(9, -1.2, 20.6, 1.2, UP, 0.35, BOARDS);
  rails(b, UP, [[9.2, -1.1, 20.6, -1.1], [9.2, 1.1, 20.6, 1.1], [20.7, -6, 20.7, -1.2], [20.7, 1.2, 20.7, 6], [20.6, -5.9, 24, -5.9], [20.6, 5.9, 24, 5.9]], TIMBER);
  const face = new Kit(b, 24, 0, 0, -Math.PI / 2); for (const x of [-8.7, 8.7]) { gothicWindow(face, x, 1.2, 0.03, 2.3, 2.6, null); face.box(x, 8.3, 0.2, 3.4, 0.3, 0.6, wooden); } for (const s of [-1, 1]) { face.box(s * 2.6, 2.4, 0.3, 0.34, 0.6, 0.34, lamp('accent')); face.put(new THREE.ConeGeometry(3.4, 5, 4), s * 10, top + 2.4, -3.2, { ...SLATES, noCollide: true, unbaked: true } as BuildOpts, 0, Math.PI / 4); b.collider(27.2, top, s * 10, 3.6, 3.4, 3.6, { noNav: true, material: 'shingles' }); }
  const south = new Kit(b, 35, 0, 14); for (const [x, y] of [[-6.5, 1.3], [-4, 6], [6, 6]] as const) gothicWindow(south, x, y, 0.03, 1.8, 2.3, 'accent'); const north = new Kit(b, 35, 0, -14, Math.PI); for (const [x, y] of [[8, 1.3], [-8, 1.3], [-8, 6]] as const) gothicWindow(north, x, y, 0.03, 1.8, 2.3, 'accent');
  // Furniture to hide behind; the table is laid.
  b.box(38.6, 0, -4, 2.2, 1.05, 7, TIMBER); candles(new Kit(b, 38.6, 1.05, -4), 7, 1.6); b.box(29, 0, 9.6, 3, 1.1, 1.4, TIMBER); b.box(27, 0, -11.6, 4, 2.6, 0.9, TIMBER); b.box(36.6, 0, 12, 1.4, 2.4, 2, TIMBER); b.box(28.4, UP, 8, 2.4, 0.9, 3.4, { mat: 'crimson', material: 'fabric' }); b.box(40, UP, 9.6, 2.4, 0.9, 3.4, { mat: 'crimson', material: 'fabric' }); b.box(27, UP, -10, 1.2, 2.4, 3, TIMBER); b.box(39.6, UP, -11.6, 4, 1, 1.2, TIMBER); b.box(34, top, 1, 1.8, 2.4, 2.4, { mat: 'roof', material: 'brick' }); b.box(30, top, -8, 3, 1, 1.4, TIMBER);
  for (const [x, y, z] of [[29, 0, 4], [39, 0, 8], [29, UP, -4], [40, UP, -3]] as const) { const kit = new Kit(b, x, y + UP - 1.5, z); kit.ringed(0, 0.4, 0, 0.7, 0.05, metal('dark'), Math.PI / 2); kit.bar(0, 0.75, 0, 0.03, 0.8, 'y', metal('dark'), 5); for (let i = 0; i < 5; i++) kit.box(Math.cos(i * 1.257) * 0.7, 0.44, Math.sin(i * 1.257) * 0.7, 0.09, 0.2, 0.09, lamp('accent')); }
  markers(b, 'spawns', [[38, 0, 6], [30, UP, -8]]);
  markers(b, 'snipers', [[22, UP, 4], [32, top, 10]]);
  markers(b, 'pickups', [[30, 0, -9], [42, UP, 11], [40, top, 5], [26.6, 0, 1]]);
}

/** Tunnels of tombs under a terrace of graves. */
function catacombs(b: LevelBuilder): void {
  const rect: Rect = [-44, -47, -12, -26], top = 3.8;
  walls(b, rect, 0, top - 0.4, 0.6, DARKSTONE, { s: [[-40, -36.6, 0, 3], [-29, -25.6, 0, 3], [-18.4, -15, 0, 3]], e: [[-42.6, -39.4, 0, 3]], w: [[-38.6, -35, 0, 3]] }); floor(b, rect, top, 0.4, { mat: 'foliage', material: 'grass', tint: 0xf4fff0 });
  b.box(-28, 0, -36.5, 30.6, 0.03, 19.6, { ...FLAG, noCollide: true });
  for (const [x1, x2, z1, z2] of [[-41, -33.4, -44, -40], [-30.6, -23, -44, -40], [-20.2, -14.6, -44, -40], [-36, -32.6, -37, -29], [-29.8, -25, -37, -32], [-22, -17.6, -37, -29]] as const) {
    b.box((x1 + x2) / 2, 0, (z1 + z2) / 2, x2 - x1, top - 0.4, z2 - z1, DARKSTONE);
    for (const s of [-1, 1]) { const kit = new Kit(b, (x1 + x2) / 2, 0, s > 0 ? z2 : z1, s > 0 ? 0 : Math.PI); for (let x = -(x2 - x1) / 2 + 1; x < (x2 - x1) / 2 - 0.5; x += 1.6) { kit.box(x, 1.1, -0.02, 1.1, 0.8, 0.1, plastic('midnight')); kit.ball(x, 1.35, 0.02, 0.17, stone('bone'), 8); for (const e of [-1, 1]) kit.box(x + e * 0.06, 1.34, 0.17, 0.05, 0.06, 0.05, lamp(x % 2 > 1 ? 'slime' : 'hot')); } }
  }
  for (const [x, z] of [[-42, -38.6], [-31.6, -38.4], [-22, -38.6], [-13.8, -38.4], [-31.4, -30], [-23.4, -30]] as const) candles(new Kit(b, x, 0, z), 5, 0.4);
  b.stairs(-10.9, 0, -27, '-z', 13, 2, { rise: top / 13, ...FLAG }); b.slab(-12, -35.2, -9.8, -32.8, top, 0.35, FLAG); rails(b, top, [[-9.9, -35.2, -9.9, -32.8], [-12, -35.1, -9.8, -35.1]], TIMBER);
  let n = 0; for (let x = -41; x < -15; x += 4) for (let z = -44; z < -28; z += 4) { n++; if (n % 3 && !(x > -18 && z > -37 && z < -31)) gravestone(new Kit(b, x, top, z, 0, 1.15), n, n % 2 === 0, (n % 5 - 2) * 0.08); }
  deadTree(new Kit(b, -36.8, top, -33), 10, 21, true); ironFence(new Kit(b, -26, top, -26.4), 28, 1.4); b.box(-22, top, -40, 3, 2.4, 3.4, WALL); b.box(-22, top + 2.4, -40, 3.6, 0.3, 4, DARKSTONE);
  tentacle(b, -31.5, top, -38.5, 7, 0.6); tentacle(b, -28.6, top, -40.6, 5, 2.4);
  markers(b, 'spawns', [[-31.4, 0, -34], [-14, 0, -45.6], [-24.6, top, -31]]);
  markers(b, 'snipers', [[-16, top, -28]]);
  markers(b, 'pickups', [[-22, 0, -45.6], [-39, 0, -32], [-42, top, -29]]);
}

/** The gravedigger's cottage in the pumpkin field, with a bridge to the manor. */
function cottage(b: LevelBuilder): void {
  const rect: Rect = [20, -44, 40, -28];
  walls(b, rect, 0, UP - 0.4, 0.4, { mat: 'wood', material: 'siding', tint: 0xa89a8c }, { s: [[23, 26, 0, 3.3], [34, 37, 1.1, 3]], w: [[-42, -39, 0, 3.3]], e: [[-38, -35, 0, 3.3]], n: [[28, 31, 1.1, 3]] }); floor(b, rect, UP, 0.4, SLATES); b.wall('x', 20.4, 39.6, -36, 0, UP - 0.4, 0.25, [[29, 32, 0, 3]], BOARDS);
  b.stairs(18.9, 0, -28.5, '-z', 17, 2, { rise: UP / 17, ...BOARDS }); b.slab(17.8, -38.5, 20, -36.1, UP, 0.35, BOARDS); b.slab(30, -28, 32.6, -14, UP, 0.35, BOARDS); b.box(31.3, 0, -21, 0.4, UP - 0.35, 0.4, TIMBER);
  rails(b, UP, [[17.9, -38.5, 17.9, -36.2], [17.8, -38.4, 20, -38.4], [30.1, -28, 30.1, -14.2], [32.5, -28, 32.5, -14.2], [20, -28.1, 30, -28.1], [32.6, -28.1, 40, -28.1], [20, -43.9, 40, -43.9], [39.9, -44, 39.9, -28], [20.1, -44, 20.1, -38.5], [20.1, -36.1, 20.1, -28]], TIMBER);
  const front = new Kit(b, 30, 0, -28); for (const x of [5.5]) gothicWindow(front, x, 1.2, 0.03, 2.2, 2, 'accent'); front.box(-5.5, 3.5, 0.2, 0.4, 0.6, 0.4, lamp('accent'));
  b.box(26, 0, -33, 3, 1, 1.6, TIMBER); coffin(new Kit(b, 34, 0, -40, 0.0), true); coffin(new Kit(b, 36.4, 0, -40)); b.box(23, 0, -41, 1.4, 2.2, 2.6, TIMBER); b.box(34, UP, -40, 2, 2.2, 2, { mat: 'roof', material: 'brick' }); b.box(26, UP, -33, 3, 1.1, 1.6, TIMBER);
  for (const [x, z, r, yaw] of [[44, -40, 1.1, -0.6], [46.6, -34, 0.7, -1], [43, -30, 0.8, -0.4], [48, -44, 0.9, -0.9], [26, -22, 0.8, 0.3], [21, -20, 0.6, 0.2], [44, -20, 1, -0.5], [37, -20, 0.6, 0]] as const) { pumpkin(new Kit(b, x, 0, z, yaw), r); if (r > 0.75) b.collider(x, 0, z, r * 1.8, r * 1.5, r * 1.8, { material: 'plastic' }); }
  deadTree(new Kit(b, 47.4, 0, -24), 12, 31, true); markers(b, 'spawns', [[25, 0, -39], [36, UP, -32], [46, 0, -37]]); markers(b, 'snipers', [[38, UP, -42]]); markers(b, 'pickups', [[37, 0, -31], [23, UP, -31], [42, 0, -45]]);
}

/** Two crypt houses by the gate, a well, a gallows and lanterns on the way in. */
function village(b: LevelBuilder): void {
  for (const s of [-1, 1] as const) {
    const x = (v: number) => s * v, rect: Rect = s < 0 ? [-44, 30, -22, 46] : [22, 30, 44, 46], m = (g: readonly (readonly [number, number, number, number])[]) => g.map(([a, c, lo, hi]): [number, number, number, number] => (s < 0 ? [-c, -a, lo, hi] : [a, c, lo, hi]));
    const inner: [number, number, number, number][] = [[32.6, 35.6, 0, 3.3]], outer: [number, number, number, number][] = [[38, 41, 0, 3.3]];
    walls(b, rect, 0, UP - 0.4, 0.4, s < 0 ? WALL : MANOR, { n: m([[26, 29, 0, 3.3], [35, 39, 1.1, 3]]), s: m([[30, 33, 0, 3.2]]), w: s < 0 ? outer : inner, e: s < 0 ? inner : outer }); floor(b, rect, UP, 0.4, SLATES);
    b.stairs(x(20.9), 0, 45.7, '-z', 17, 2, { rise: UP / 17, ...BOARDS }); b.slab(Math.min(x(19.8), x(22)), 35.6, Math.max(x(19.8), x(22)), 38.1, UP, 0.35, BOARDS); rails(b, UP, [[x(19.9), 35.6, x(19.9), 38], [x(19.8), 35.7, x(22), 35.7], [x(22.1), 30, x(22.1), 35.6], [x(22.1), 38.1, x(22.1), 46], [x(22), 45.9, x(44), 45.9], [x(43.9), 30, x(43.9), 46]], TIMBER);
    if (s > 0) { b.slab(32, 14, 34.6, 30, UP, 0.35, BOARDS); rails(b, UP, [[32.1, 14.2, 32.1, 30], [34.5, 14.2, 34.5, 30]], TIMBER); b.box(33.3, 0, 23, 0.4, UP - 0.35, 0.4, TIMBER); }
    else { b.slab(-36, 11.95, -33.4, 30, UP, 0.35, BOARDS); b.stairs(-34.7, 2.2, 7.5, '+z', 10, 2.6, { rise: 0.28, ...BOARDS }); rails(b, UP, [[-35.9, 12, -35.9, 30], [-33.5, 12, -33.5, 30]], TIMBER); b.box(-34.7, 0, 22, 0.4, UP - 0.35, 0.4, TIMBER); }
    const front = new Kit(b, x(33), 0, 30, Math.PI); gothicWindow(front, s < 0 ? -4 : 4, 1.2, 0.03, 2.4, 2, s < 0 ? 'slime' : 'accent'); front.box(s < 0 ? 5.5 : -5.5, 3.5, 0.2, 0.4, 0.6, 0.4, lamp(s < 0 ? 'slime' : 'accent'));
    for (const [px, pz, w, d, h] of [[27, 41, 3, 1.4, 1.1], [36, 36, 1.4, 4, 1.1], [40, 43, 2, 1.4, 2.2]] as const) b.box(x(px), 0, pz, w, h, d, TIMBER); b.box(x(30), UP, 41, 2, 2.4, 2, { mat: 'roof', material: 'brick' }); b.box(x(38), UP, 34, 3, 1.1, 1.4, TIMBER); coffin(new Kit(b, x(31), 0, 34.6, Math.PI / 2), s > 0);
    markers(b, 'spawns', [[x(34), 0, 39], [x(26), UP, 43]]); markers(b, 'snipers', [[x(40), UP, 31.6]]); markers(b, 'pickups', [[x(38), 0, 33], [x(41), UP, 43]]);
    for (const z of [26, 34, 46]) { b.box(s * 5, 0, z, 0.2, 3.4, 0.2, { ...TIMBER, noNav: true }); const kit = new Kit(b, s * 5, 3.4, z); kit.box(0, -0.1, 0, 1.2, 0.12, 0.12, wooden); kit.box(-s * 0.5, -0.75, 0, 0.34, 0.5, 0.34, lamp(z === 34 ? 'slime' : 'accent')); }
    ironFence(new Kit(b, x(12), 0, 24.4), 9, 1.3); for (const [gx, gz] of [[9, 28], [13, 31], [10, 35], [15, 37], [11.5, 41]] as const) gravestone(new Kit(b, x(gx), 0, gz, Math.PI, 1.2), gx + (s + 1) + gz, true, 0.06 * s);
  }
  // The well, and the thing in it.
  b.cylinder(12.6, 0, 11, 1.5, 1.1, { segments: 16, ...WALL }); const well = new Kit(b, 12.6, 0, 11); well.bar(0, 1.12, 0, 1.15, 0.06, 'y', lamp('slime'), 16); for (const s of [-1, 1]) well.box(s * 1.3, 1, 0, 0.16, 2, 0.16, wooden); well.put(new THREE.ConeGeometry(1.9, 1.1, 4), 0, 3.4, 0, { ...SLATES, noCollide: true, unbaked: true } as BuildOpts, 0, Math.PI / 4); tentacle(b, 12.6, 1, 11, 4.2, -2.4);
  for (const [x, z, r, yaw] of [[-3.4, 24, 0.8, 0.3], [3.6, 38, 0.7, -0.3], [-3.6, 44, 0.9, 0.2], [17, 22, 1, -0.6], [-17, 24, 0.9, 0.5]] as const) pumpkin(new Kit(b, x, 0, z, yaw), r);
  // The gallows.
  b.box(-13, 0, -14, 3.6, 1.2, 3.6, BOARDS); b.box(-14.4, 1.2, -14, 0.3, 4.2, 0.3, { ...TIMBER, noNav: true }); const kit = new Kit(b, -13, 1.2, -14); kit.box(-0.3, 4, 0, 2.6, 0.24, 0.24, wooden); kit.bar(0.6, 3.3, 0, 0.03, 1.4, 'y', plastic('bone'), 5); kit.ringed(0.6, 2.4, 0, 0.24, 0.04, plastic('bone'));
  markers(b, 'pickups', [[0, 0, 24], [16, 0, -8]]);
}

/** The moon that is not one, and what holds the ground up. */
function sky(b: LevelBuilder): void {
  giantEye(new Kit(b, -52, 62, -92, 0.5), 0, 0, 0, 11, 'slime');
  for (const [x, z, h, yaw] of [[-49, -26, 13, 0.8], [49.4, 16, 12, -1.6], [49, -48.6, 14, -0.8], [-49.4, 47, 12, 2.4]] as const) tentacle(b, x, 0, z, h, yaw);
  for (const [x, y, z] of [[0, 17, 8], [-16, 14, -6], [16, 14, -6], [-24, 14, 20], [24, 14, 20], [-24, 13, -22], [20, 14, -22]] as const) b.ring(x, y, z);
  b.planes(3, 30, 24, { scale: 1.3, radiusStep: 7, heightStep: 5, speed: 0.12, mat: 'crimson' });
  shards(b, 0, 25, 2, 7, 36, 'horror', 21); shards(b, -34, 20, -36, 6, 28, 'horror', 22);
}
