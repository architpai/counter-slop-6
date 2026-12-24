import * as THREE from 'three';
import { ATMOSPHERE, GRADE, REAL_GRADE } from '../render/palette';
import {
  Kit, ammoCrate, camoNet, furnish, hazard, lamp, lettering, metal, missile, plastic, radar, razorWire, sandbags, setPower, shards, steel, tank, wooden,
} from './kits';
import { floor, markers, rails, walls } from './parts';
import type { Rect } from './parts';
import type { BuildOpts, LevelBuilder } from './build';

/**
 * FORT CROSSFIRE, the war world (docs/WORLDS.md): a dusty airfield at the end of the day. A transport plane has come
 * down across the middle and broken in two: run through it, over it, or up a wing. A catwalk goes from its roof through
 * the hangar to the north; earthworks with trenches between them lie west, the command post east, the motor pool and
 * the container yard south.
 */
const P = 54;
/** The plane's roof, the hangar's catwalk, the command post's first floor and the motor pool's roof. */
const HULL = 4.2, CAT = 5, POST = 4.4, POOL = 5;

const CONCRETE: BuildOpts = { mat: 'blockAlt', material: 'cast-concrete', tint: 0xe6dcc6 };
const TIN: BuildOpts = { mat: 'olive', material: 'corrugated' };
const PAINT: BuildOpts = { mat: 'olive', material: 'painted-metal' };
const HIDE: BuildOpts = { mat: 'metal', material: 'painted-metal', tint: 0xd8d2bf };
const EARTH: BuildOpts = { mat: 'sandstone', material: 'sand', tint: 0xc9a883 };
const PLANKS: BuildOpts = { mat: 'wood', material: 'planks' };
const TREADS: BuildOpts = { mat: 'metal', material: 'tread-plate' };
const DARK: BuildOpts = { mat: 'dark', material: 'painted-metal' };

export function buildOutpost(level: LevelBuilder): void {
  setPower(0.14);
  const detail = furnish(level), b = detail.builder;
  b.level.bounds = { minX: -P, maxX: P, minZ: -P, maxZ: P };
  b.level.playerStart.set(0, 0, 42);
  b.level.shadow = { center: new THREE.Vector3(), radius: P * 1.15 };
  b.level.mood = { horizon: 0xf0c48c, zenith: 0x6f93b0, fog: 0xdcb88c, sun: 0xffc98a, sunIntensity: 2.2, hemiIntensity: 1.3,
    hemiSky: 0xc6cdd0, hemiGround: 0x8a6d4e, fogNear: 50, fogFar: 200, sunDisc: true, sunDir: [-140, 92, -90],
    grade: GRADE.outpost, sky: 'outpost', realistic: { exposure: -0.15, grade: REAL_GRADE.outpost, atmosphere: ATMOSPHERE.outpost } };
  ground(b);
  edges(b);
  plane(b);
  hangar(b);
  trenches(b);
  command(b);
  motorPool(b);
  yard(b);
  watchtower(b);
  launchers(b);
  for (const [x, y, z] of [[0, 14, 12], [-14, 13, -12], [14, 13, -12], [-28, 13, 6], [28, 14, 18], [-20, 13, 30], [0, 15, 26]] as const) b.ring(x, y, z);
  b.planes(3, 32, 26, { scale: 1.6, radiusStep: 7, heightStep: 5, speed: 0.12, mat: 'olive' });
  shards(b, 0, 26, 0, 8, 40, 'military', 11); shards(b, 36, 24, -30, 6, 28, 'military', 12);
  detail.flush();
  markers(b, 'arenaSpawns', [[0, 0, 44], [0, 0, -36], [-50.5, 0, 34], [50, 0, 24], [-20, 0, -20], [50, 0, -46], [8, HULL, 0], [-10, HULL, 0], [-20.5, CAT, -42], [20.5, CAT, -42],
    [30, POST, -4], [26, POOL, 42], [-29, 2.2, 26], [-12, 0, 14]]);
  b.level.teamSpawns = ([
    [[-50.5, 0, 34], [-29, 2.2, 26], [-20, 0, -20], [-20.5, CAT, -42], [-10, HULL, 0]],
    [[50, 0, 24], [26, POOL, 42], [50, 0, -46], [20.5, CAT, -42], [30, POST, -4]],
  ] as const).map(team => team.map(p => new THREE.Vector3(...p)));
}

function ground(b: LevelBuilder): void {
  b.box(0, -1, 0, 2 * P + 6, 1, 2 * P + 6, { mat: 'sand', material: 'sand', tint: 0xd8c3a0 });
  b.box(1, 0, 23, 2 * P - 6, 0.03, 11, { mat: 'road', material: 'asphalt', noCollide: true });
  for (let x = -46; x <= 48; x += 6) b.box(x, 0.03, 23, 3, 0.01, 0.4, { mat: 'paving', material: 'road-paint', noCollide: true });
  for (const x of [-42, 44]) for (let i = 0; i < 5; i++) b.box(x, 0.03, 19 + i * 2, 5, 0.01, 0.8, { mat: 'paving', material: 'road-paint', noCollide: true });
  b.box(0, 0, -22, 30, 0.03, 8, { mat: 'ground', material: 'concrete', noCollide: true });
}

/** Blast walls with wire on them, gates, and the hills the base lies between. */
function edges(b: LevelBuilder): void {
  for (const s of [-1, 1]) { b.box(0, 0, s * P, 2 * P + 6, 9, 6, CONCRETE); b.box(s * P, 0, 0, 6, 9, 2 * P + 6, CONCRETE); }
  const inner = P - 3, words = ['FORT CROSSFIRE', 'NO RUNNING', 'CHECK YOUR SIX', 'KEEP OUT'];
  for (const [i, yaw] of [Math.PI, 0, Math.PI / 2, -Math.PI / 2].entries()) {
    const kit = new Kit(b, -Math.sin(yaw) * inner, 0, -Math.cos(yaw) * inner, yaw);
    for (let x = -48; x <= 48; x += 4) kit.box(x, 0, 0, 0.25, 9, 0.12, { ...metal('blockAlt') });
    razorWire(new Kit(b, kit.x - Math.sin(yaw) * 0.6, 9, kit.z - Math.cos(yaw) * 0.6, yaw), 100, 0, 0.5);
    lettering(kit, words[i]!, 0, 6.2, 0.05, 0.34, 'dark', m => metal(m));
    for (const x of [-34, -14, 14, 34]) {
      kit.box(x, 0, 0.12, 3.2, 3.4, 0.2, metal('olive')); hazard(kit, x, 3.42, 0.2, 3.6, 0.34);
      for (const k of [-1, 0, 1]) kit.box(x + k * 0.95, 0.15, 0.24, 0.12, 3.1, 0.08, metal('dark'));
      kit.box(x, 4.1, 0.1, 0.6, 0.3, 0.3, lamp('accent'));
      if (Math.abs(x) === 34) { const at = new THREE.Vector3(x, 0, 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); b.marker('spawns', kit.x + at.x, 0, kit.z + at.z); }
    }
  }
  for (const [x, z, r, h] of [[-92, -78, 34, 30], [-34, -100, 40, 26], [40, -96, 36, 34], [98, -52, 38, 28], [104, 26, 34, 32], [66, 92, 38, 26], [-8, 104, 42, 30], [-76, 88, 36, 28], [-106, 18, 38, 34]] as const) {
    const hill = new THREE.CylinderGeometry(r * 0.52, r * 1.05, h * 0.8, 9, 1).rotateY(x); b.mesh(hill, [x, h * 0.4 - 5, z], { mat: 'sandstone', material: 'sandstone', noCollide: true, unbaked: true } as BuildOpts);
  }
}

/** The transport, broken in two over the middle: a corridor of ribs inside, a run along its back, a wing down each side. */
function plane(b: LevelBuilder): void {
  const w = 2.6;
  for (const [x1, x2, doors] of [[-21, -3, [[-14.5, -11.5, 0, 3], [-6.5, -4.4, 0.9, 2.6]]], [1, 18, [[9, 12, 0, 3], [3.6, 5.8, 0.9, 2.6]]]] as const) {
    const gaps = (doors as readonly (readonly [number, number, number, number])[]).map(([a, c, lo, hi]): [number, number, number, number] => [a, c, lo, hi]);
    b.wall('x', x1, x2, w - 0.15, 0, HULL - 0.35, 0.3, gaps, HIDE); b.wall('x', x1, x2, -w + 0.15, 0, HULL - 0.35, 0.3, gaps, HIDE);
    b.slab(x1, -w, x2, w, HULL, 0.35, HIDE);
    const kit = new Kit(b, 0, 0, 0);
    // The belly's curve over the straight walls, the stripe, the ribs inside.
    for (const s of [-1, 1]) {
      kit.box((x1 + x2) / 2, HULL - 1.02, s * (w + 0.12), x2 - x1, 0.95, 0.3, metal('metal'), s * -0.5); kit.box((x1 + x2) / 2, 0, s * (w + 0.08), x2 - x1, 0.8, 0.3, metal('olive'), s * 0.3);
      for (let x = x1 + 1; x < x2 - 0.5; x += 1.7) if (!gaps.some(g => x > g[0] - 0.7 && x < g[1] + 0.7)) kit.bar(x, 2.3, s * (w + 0.03), 0.24, 0.08, 'z', metal('dark'), 12);
    }
    for (let x = x1 + 0.6; x < x2; x += 1.8) { kit.box(x, HULL - 0.55, 0, 0.12, 0.2, 2 * w - 0.6, steel); for (const s of [-1, 1]) if (!gaps.some(g => x > g[0] - 0.2 && x < g[1] + 0.2)) kit.box(x, 0, s * (w - 0.36), 0.12, HULL - 0.4, 0.14, steel); }
  }
  // Torn edges at the break.
  for (const [x, s] of [[-2.8, 1], [0.8, -1]] as const) for (let i = 0; i < 9; i++) new Kit(b, x, 0, 0).box(0, i % 2 ? HULL - 0.4 : 0.2 + (i % 4) * 0.5, -w + i * w / 4, 0.7 + (i * 3 % 4) * 0.25, 0.5 + (i % 3) * 0.3, 0.1, metal(i % 3 ? 'metal' : 'dark'), 0, s * 0.3, (i % 5 - 2) * 0.22);
  // One wing down to the ground each side is the way up to its back.
  b.stairs(6, 0, 8.9, '-z', 14, 5, { rise: 0.3, ...HIDE }); b.stairs(-9, 0, -8.9, '+z', 14, 5, { rise: 0.3, ...HIDE });
  for (const [x, z, s] of [[6, 9.4, 1], [-9, -9.4, -1]] as const) {
    b.box(x, 0, z + s * 3.6, 4.4, 0.5, 6.4, HIDE); const kit = new Kit(b, x, 0.5, z + s * 3.6); lettering(new Kit(b, x, 0.51, z + s * 3.6), '86', 0, 0, 0, 0.01, 'dark'); hazard(kit, 0, -0.3, 3.2, 4.4, 0.24);
    b.cylinder(x + 4.6, 0, z + s * 1.4, 1.15, 2.1, { segments: 16, ...DARK }); const engine = new Kit(b, x + 4.6, 2.1, z + s * 1.4); for (let i = 0; i < 4; i++) engine.box(0, 0.05, 0, 4.4, 0.08, 0.34, metal('dark'), 0, i * Math.PI / 4 + 0.3); engine.cone(0, 0, 0, 0.4, 0.5, metal('hot'));
  }
  // The tail fin, and the nose where it rolled to.
  b.box(-20, HULL, 0, 3.6, 5.2, 0.4, { ...PAINT, noNav: true }); b.box(-20.4, HULL + 4, 0, 2.6, 0.3, 8, { ...HIDE, noCollide: true });
  const tail = new Kit(b, -20, HULL + 1.6, 0.21); lettering(tail, 'GG', 0, 1.4, 0, 0.28, 'cloud', m => metal(m)); lettering(new Kit(b, -20, HULL + 1.6, -0.21, Math.PI), 'GG', 0, 1.4, 0, 0.28, 'cloud', m => metal(m));
  const nose = new THREE.SphereGeometry(2.4, 16, 10); nose.scale(1.35, 0.95, 1); b.mesh(nose, [20.5, 1.6, 12.5], { ...HIDE, noCollide: true }); b.collider(20.5, 0, 12.5, 5.2, 3.4, 4);
  for (const [dy, dz] of [[1, 0.9], [1, -0.9], [1.25, 0]] as const) new Kit(b, 20.5, 1.6, 12.5).box(1.9, dy - 0.2, dz, 0.9, 0.6, 0.75, { mat: 'dark', material: 'glass', noCollide: true, unbaked: true } as BuildOpts, 0, 0, -0.6);
  // Its cargo.
  for (const [x, z, s] of [[-17, -1.3, 1.1], [-8.3, 1.2, 1.2], [4.4, -1.2, 1.1], [14.6, 1.2, 1.2], [-1, 3.6, 1.4], [-2.2, -4.6, 1.2]] as const) ammoCrate(b, x, 0, z, s * 1.2, s, s);
  sandbags(new Kit(b, 14, HULL, 0, Math.PI / 2), 3.2, 3);
  b.slab(18, -1.4, 23.8, 1.3, POST, 0.3, TREADS); rails(b, POST, [[18.2, -1.3, 23.8, -1.3], [18.2, 1.2, 23.8, 1.2]]);
  markers(b, 'spawns', [[-10, 0, 0], [12, HULL, 0]]);
  markers(b, 'snipers', [[-17.4, HULL, 1.2]]);
  markers(b, 'pickups', [[-1, 0, 0], [5, HULL, -1], [12, 0, -0.4]]);
}

/** The hangar: open to the south, a gallery on three sides, the catwalk through the middle and a way onto its roof. */
function hangar(b: LevelBuilder): void {
  const rect: Rect = [-24, -48, 24, -26], top = 11;
  walls(b, rect, 0, top - 0.4, 0.4, TIN, { s: [[-12, 12, 0, 8.4], [-21, -18, 0, 3.4], [17, 20, 0, 3.4]], n: [[-3, 1, 0, 3.4], [12, 15, 6.2, 8.4], [-15, -12, 6.2, 8.4]], w: [[-40, -36, 0, 3.4], [-34, -30, 6.2, 8.4]], e: [[-46, -42, 0, 3.4], [-38.4, -36, CAT, 8.2]] });
  floor(b, rect, top, 0.4, TIN);
  floor(b, [-23.6, -47.6, -17, -26.4], CAT, 0.35, TREADS); floor(b, [17, -47.6, 23.6, -26.4], CAT, 0.35, TREADS); floor(b, [-17, -47.6, 17, -43], CAT, 0.35, TREADS);
  for (const s of [-1, 1]) {
    b.stairs(s * 15.8, 0, -28.5, '-z', 17, 2.2, { rise: CAT / 17, ...TREADS }); b.slab(Math.min(s * 14.7, s * 17), -38.5, Math.max(s * 14.7, s * 17), -36.1, CAT, 0.35, TREADS);
    rails(b, CAT, [[s * 14.8, -38.5, s * 14.8, -36.2], [s * 14.7, -38.4, s * 17, -38.4], [s * 17.1, -43, s * 17.1, -38.5], [s * 17.1, -36.1, s * 17.1, -26.4]]);
    for (const z of [-46, -37, -28]) b.box(s * 17.4, 0, z, 0.5, CAT - 0.35, 0.5, PAINT);
  }
  // The catwalk: out of the hangar's mouth and down onto the plane.
  b.slab(1.8, -43, 4.6, -3.85, CAT, 0.3, TREADS); b.stairs(3.2, HULL, -2.5, '-z', 3, 2.8, { rise: (CAT - HULL) / 3, ...TREADS });
  rails(b, CAT, [[1.9, -43, 1.9, -3.9], [4.5, -43, 4.5, -3.9], [-17, -43.1, 1.8, -43.1], [4.6, -43.1, 17, -43.1]]);
  for (const z of [-21, -12]) for (const x of [1.95, 4.45]) b.box(x, 0, z, 0.24, CAT - 0.3, 0.24, PAINT);
  // To the roof, up the east side.
  b.slab(23.6, -38.6, 26.2, -35.8, CAT, 0.35, TREADS); b.stairs(25.1, CAT, -35.9, '+z', 20, 2, { rise: 0.3, ...TREADS }); b.slab(24, -26.9, 26.2, -24.6, top, 0.35, TREADS);
  rails(b, CAT, [[23.8, -38.5, 26.2, -38.5], [26.1, -38.6, 26.1, -35.9]]); rails(b, top, [[26.1, -26.9, 26.1, -24.6], [24, -24.7, 26.2, -24.7], [-24, -47.9, 24, -47.9], [-23.9, -48, -23.9, -26], [23.9, -48, 23.9, -27]]);
  const kit = new Kit(b, 0, 0, -26);
  lettering(kit, 'HANGAR 01', 0, 9.3, 0, 0.3, 'cloud', m => metal(m)); hazard(kit, 0, 8.35, 0.06, 24, 0.4);
  for (let i = 0; i < 7; i++) { const x = -21 + i * 7; new Kit(b, x, 0, -37).box(0, top - 0.75, 0, 0.3, 0.35, 21, metal('dark')); if (i % 2) new Kit(b, x, 0, -36).box(0, top - 1.2, 0, 2.2, 0.16, 0.6, lamp('cloud')); }
  missile(new Kit(b, -7, 0.9, -36, Math.PI / 2), 9, 0.9, true); b.box(-7, 0, -36, 9.5, 0.9, 1.4, PAINT); b.collider(-7, 0.9, -36, 11, 1.8, 1.8);
  tank(new Kit(b, 10.5, 0, -33, 0.0));
  for (const [x, y, z, w, h] of [[-20, 0, -30, 2, 1.5], [-20, 0, -44, 2.4, 1.3], [20.6, 0, -40, 1.8, 1.4], [0, 0, -45.5, 3, 1.2], [21, CAT, -31, 1.4, 1.1], [-21.4, CAT, -36, 1.4, 1.2], [8, CAT, -46.8, 1.6, 1.1]] as const) ammoCrate(b, x, y, z, w, h, 1.4);
  b.box(-9, top, -37, 5, 1.4, 3, CONCRETE); b.box(10, top, -41, 3, 1.2, 4, CONCRETE); radar(b, -18, top, -44, 2.4);
  markers(b, 'spawns', [[-1, 0, -40], [20.4, CAT, -44]]);
  markers(b, 'snipers', [[2, top, -27.6], [-20, CAT, -28]]);
  markers(b, 'pickups', [[-15, 0, -45], [3.2, CAT, -30], [-20, CAT, -46], [12, top, -35]]);
}

/** Earth banks to the shoulder with trenches between them, planks across, a pillbox and wire. */
function trenches(b: LevelBuilder): void {
  const top = 2.2, banks: readonly Rect[] = [[-50, 22, -38, 30], [-34, 22, -24, 30], [-50, 8, -42, 18.6], [-38.4, 8, -30, 18.6], [-26.4, 8, -20, 18.6], [-50, -6, -38, 4.6], [-34.4, -6, -25, 4.6], [-50, -20, -42, -9.6], [-38.4, -20, -27, -9.6]];
  for (const [x1, z1, x2, z2] of banks) {
    b.box((x1 + x2) / 2, 0, (z1 + z2) / 2, x2 - x1, top, z2 - z1, EARTH);
    // Boards hold the trench sides up.
    const kit = new Kit(b, (x1 + x2) / 2, 0, (z1 + z2) / 2), w = x2 - x1, d = z2 - z1;
    for (const s of [-1, 1]) {
      for (const y of [0.25, 0.95, 1.6]) { kit.box(0, y, s * (d / 2 + 0.05), w - 0.3, 0.4, 0.08, wooden); kit.box(s * (w / 2 + 0.05), y, 0, 0.08, 0.4, d - 0.3, wooden); }
      for (let x = -w / 2 + 0.8; x < w / 2; x += 2.1) kit.box(x, 0, s * (d / 2 + 0.13), 0.14, 2.3, 0.1, wooden);
    }
  }
  for (const [x1, z1, x2, z2] of [[-38.6, 24.8, -33.4, 26.4], [-42.6, 12, -37.8, 13.6], [-30.6, 12, -25.8, 13.6], [-38.6, -1.6, -33.8, 0], [-42.6, -15.6, -37.8, -14], [-46.8, 18, -45.2, 22.6], [-30, 18, -28.4, 22.6], [-45.8, 4, -44.2, 8.6], [-32.8, 4, -31.2, 8.6], [-46.8, -10.2, -45.2, -5.4], [-33, -10.2, -31.4, -5.4]] as const) b.slab(x1, z1, x2, z2, top + 0.12, 0.12, PLANKS);
  b.stairs(-20.35, 0, 26, '-x', 8, 3, { rise: top / 8, ...PLANKS }); b.stairs(-23.35, 0, -14, '-x', 8, 3, { rise: top / 8, ...PLANKS }); b.stairs(-16.35, 0, 13, '-x', 8, 3, { rise: top / 8, ...PLANKS });
  for (const [x, z, yaw, n] of [[-29, 22.8, 0, 6], [-44, 29.2, 0, 7], [-34, 18, 0, 5], [-20.6, 10, Math.PI / 2, 3], [-29.6, -5.4, 0, 6], [-49, -1, Math.PI / 2, 6], [-32, -19.4, 0, 6], [-46, 8.6, 0, 5]] as const) sandbags(new Kit(b, x, top, z, yaw), n, 3);
  // The pillbox on the west bank.
  walls(b, [-49.6, -5.6, -42, 2], top, 2.5, 0.5, CONCRETE, { e: [[-3, -1, 0, 2.1]], n: [[-48, -44, 1, 1.7]], s: [[-48, -44, 1, 1.7]] }); b.slab(-50, -6, -41.6, 2.4, top + 2.9, 0.4, CONCRETE);
  camoNet(new Kit(b, -34, top, 13), 8, 9, 3.6); razorWire(new Kit(b, -30, 0, 32.6), 14, 0, 0.45);
  // A field gun.
  const gun = new Kit(b, -46, top, -14.6, Math.PI / 2);
  gun.bar(0, 1.4, 2.4, 0.16, 5, 'z', metal('olive'), 10); gun.box(0, 0.7, 0.6, 2.4, 1.5, 0.14, metal('olive'), -0.12); for (const s of [-1, 1]) { gun.bar(s * 0.95, 0.62, 0, 0.62, 0.2, 'x', metal('dark'), 14); gun.box(s * 0.7, 0.2, -1.9, 0.16, 0.2, 3.6, metal('olive'), 0, s * 0.2); } gun.solid(0, 0, 0.2, 2.2, 1.5, 1.6);
  markers(b, 'spawns', [[-36, 0, 20.4], [-46, top, 25], [-40, 0, -8]]);
  markers(b, 'snipers', [[-32, top, 27], [-39.6, top, 3.6]]);
  markers(b, 'pickups', [[-40, 0, 6.4], [-24, top, 16], [-40.2, 0, -12], [-45.6, top, -2.6]]);
}

/** The command post: a map room and stores under a terrace, a radio room on that, the radar on top. */
function command(b: LevelBuilder): void {
  const rect: Rect = [26, -14, 48, 8], high = 8.2;
  walls(b, rect, 0, POST - 0.4, 0.5, CONCRETE, { w: [[-9, -5, 0, 3.3], [3, 6, 1.2, 2.6]], s: [[29, 32, 0, 3.3], [40, 45, 1.2, 2.6]], e: [[-4, 0, 0, 3.3], [-12, -8, 1.2, 2.6]], n: [[36, 40, 0, 3.3]] });
  floor(b, rect, POST, 0.4, CONCRETE);
  b.wall('z', -13.5, 7.5, 36.5, 0, POST - 0.4, 0.3, [[-11, -8, 0, 3], [1, 4, 0, 3]], CONCRETE);
  walls(b, [34, -14, 48, -2], POST, high - POST - 0.4, 0.4, CONCRETE, { s: [[38, 41, 0, 2.9], [43, 47, 1, 2.6]], w: [[-13, -10, 1, 2.6]], e: [[-11, -5, 1, 2.6]], n: [[36, 46, 1, 2.6]] });
  floor(b, [34, -14, 48, -2], high, 0.4, CONCRETE);
  b.stairs(24.9, 0, 8, '-z', 15, 2, { rise: POST / 15, ...TREADS }); b.slab(23.8, -1.4, 26, 1.3, POST, 0.35, TREADS);
  b.stairs(32.9, POST, -0.6, '-z', 13, 2, { rise: (high - POST) / 13, ...TREADS }); b.slab(31.8, -8.7, 34, -6.4, high, 0.35, TREADS);
  rails(b, high, [[31.9, -8.7, 31.9, -6.4], [31.8, -8.6, 34, -8.6], [34, -2.1, 48, -2.1], [47.9, -14, 47.9, -2], [34, -13.9, 48, -13.9], [34.1, -14, 34.1, -8.7], [34.1, -6.4, 34.1, -2]]);
  sandbags(new Kit(b, 26.5, POST, -9, Math.PI / 2), 8, 3); sandbags(new Kit(b, 29.6, POST, 7.5), 5, 3); sandbags(new Kit(b, 44, POST, 7.5), 6, 3); sandbags(new Kit(b, 26.5, POST, 5, Math.PI / 2), 4, 3); sandbags(new Kit(b, 47.6, POST, 3, Math.PI / 2), 7, 3);
  radar(b, 44, high, -10.5, 2, 2.2); b.box(37, high, -11, 2.4, 1.2, 2, PAINT);
  const kit = new Kit(b, 26, 0, -3, -Math.PI / 2); lettering(kit, 'COMMAND', -4, 3.6, 0.05, 0.2, 'dark', m => metal(m)); hazard(kit, 4, 3.4, 0.05, 4.4, 0.24);
  // The map table and its screens.
  b.box(31, 0, -3, 4.2, 1, 2.4, PLANKS); const table = new Kit(b, 31, 1, -3); table.box(0, 0, 0, 3.9, 0.04, 2.1, plastic('sand')); for (const [x, z, m] of [[-1.2, 0.4, 'hot'], [0.3, -0.5, 'cyan'], [1.2, 0.5, 'hot'], [-0.3, 0.2, 'cyan']] as const) table.cone(x, 0.04, z, 0.12, 0.3, plastic(m));
  for (const [x, y, z, w, h] of [[45, 0, 5.4, 2.4, 1.4], [40, 0, -12, 2, 1.3], [28, 0, -12, 1.6, 1.5], [46, POST, -12, 1.6, 1], [31, POST, 3, 2, 1.2]] as const) ammoCrate(b, x, y, z, w, h, 1.4);
  for (const x of [31, 42]) new Kit(b, x, 0, -3).box(0, POST - 0.55, 0, 1.6, 0.14, 0.4, lamp('cloud'));
  markers(b, 'spawns', [[42, 0, 2], [40, POST, -8]]);
  markers(b, 'snipers', [[36, high, -4], [28, POST, 6]]);
  markers(b, 'pickups', [[31, 0, 4.6], [44, POST, -4], [45, high, -5], [42, 0, -9]]);
}

/** Three bays with a roof to fight over; a bridge from it to the command post. */
function motorPool(b: LevelBuilder): void {
  const rect: Rect = [20, 32, 46, 47.5];
  walls(b, rect, 0, POOL - 0.4, 0.4, TIN, { n: [[22, 28, 0, 3.7], [30, 36, 0, 3.7], [38, 44, 0, 3.7]], w: [[35, 38, 0, 3.3]], e: [[40, 43, 0, 3.3]], s: [[31, 35, 1.2, 3]] });
  floor(b, rect, POOL, 0.4, CONCRETE);
  for (const x of [29, 37]) b.wall('z', 34.5, 47.1, x, 0, POOL - 0.4, 0.3, [[43, 46, 0, 3.2]], TIN);
  b.stairs(18.9, 0, 47, '-z', 17, 2, { rise: POOL / 17, ...TREADS }); b.slab(17.8, 37, 20, 39.4, POOL, 0.35, TREADS); rails(b, POOL, [[17.9, 37, 17.9, 39.3], [17.8, 37.1, 20, 37.1], [20.1, 32, 20.1, 37], [20.1, 39.4, 20.1, 47.5], [20, 47.4, 46, 47.4], [45.9, 32, 45.9, 47.5]]);
  b.slab(37, 8.95, 39.4, 32, POOL, 0.35, TREADS); b.stairs(38.2, POST, 7.95, '+z', 2, 2.4, { rise: 0.3, ...TREADS }); rails(b, POOL, [[37.1, 9, 37.1, 32], [39.3, 9, 39.3, 32]]);
  for (const z of [14, 28]) b.box(38.2, 0, z, 0.4, POOL - 0.35, 0.4, PAINT);
  const kit = new Kit(b, 33, 0, 32, Math.PI); lettering(kit, 'MOTOR POOL', 0, 4.1, 0, 0.13, 'cloud', m => metal(m)); for (const x of [-8, 0, 8]) hazard(kit, x, 3.72, 0.05, 6, 0.24);
  tank(new Kit(b, 33, 0, 40.5, Math.PI), true, 'khaki'); for (const [x, y, z, w, h] of [[24, 0, 44, 3, 1.3], [42, 0, 36.5, 2.4, 1.4], [43.6, 0, 45.4, 2, 1.5], [26, POOL, 35, 2, 1.1], [41, POOL, 44, 3, 1.2]] as const) ammoCrate(b, x, y, z, w, h, 1.4);
  sandbags(new Kit(b, 29, POOL, 32.6), 7, 3); b.box(31, POOL, 42, 3, 1.6, 2.4, CONCRETE);
  markers(b, 'spawns', [[25, 0, 38], [43, POOL, 36]]);
  markers(b, 'snipers', [[23, POOL, 34]]);
  markers(b, 'pickups', [[41, 0, 41], [33, POOL, 46], [38.2, POOL, 20]]);
}

/** Containers stacked to climb, by the way in. */
function yard(b: LevelBuilder): void {
  const paint = { 0x9c5a3c: 'roof', 0x6b7349: 'olive', 0x4f6b7c: 'water', 0xa88a4a: 'accent' } as const;
  const box = (x: number, y: number, z: number, long: 'x' | 'z', colour: number): void => { b.box(x, y, z, long === 'x' ? 6.2 : 2.6, 2.6, long === 'x' ? 2.6 : 6.2, { mat: paint[colour as keyof typeof paint], material: 'corrugated', tint: 0xcfc6b4 }); };
  for (const [x, y, z, long, tint] of [[-42, 0, 38, 'x', 0x9c5a3c], [-42, 0, 41, 'x', 0x6b7349], [-42, 2.6, 39.4, 'x', 0x4f6b7c], [-33, 0, 44, 'z', 0xa88a4a], [-26, 0, 37, 'x', 0x4f6b7c], [-26, 0, 46, 'x', 0x9c5a3c], [-26, 2.6, 46, 'x', 0x6b7349], [-17, 0, 42, 'z', 0x6b7349], [-17, 2.6, 42, 'z', 0xa88a4a]] as const) box(x, y, z, long, tint);
  // Crates to get onto them, two planks to stay up.
  for (const [x, z, h] of [[-37.6, 37.4, 1.3], [-29.6, 41, 1.3], [-20.6, 45.8, 1.3], [-21.4, 38, 1.2]] as const) b.box(x, 0, z, 1.6, h, 1.6, PLANKS);
  b.slab(-33.8, 37.6, -28.6, 39, 2.72, 0.12, PLANKS); b.slab(-38.9, 41.8, -34, 43.2, 2.72, 0.12, PLANKS); b.slab(-23.2, 44.6, -18.2, 46, 5.32, 0.12, PLANKS);
  for (const [x, z, w, d] of [[-9, 34, 3, 1.4], [9, 34, 3, 1.4], [-6, 13, 1.6, 1.6], [12, 20, 3, 1.4], [-10, 26, 1.6, 3], [13, 29, 1.4, 3], [28, 14, 3, 1.4], [30, 24, 1.4, 3], [46, 14, 3, 1.4]] as const) { b.box(x, 0, z, w, 1.15, d, CONCRETE); hazard(new Kit(b, x, 0, z), 0, 0.7, d / 2 + 0.01, w, 0.28); }
  tank(new Kit(b, 4.5, 0, 31.5, 2.0 * Math.PI / 4));
  for (const x of [-13, 13]) { b.box(x, 0, 47, 0.24, 6.4, 0.24, { ...PAINT, noNav: true }); const kit = new Kit(b, x, 6.4, 47); kit.box(0, 0, -0.3, 1.5, 0.5, 0.3, lamp('cloud'), 0.4); }
  markers(b, 'snipers', [[-46, 0, 46]]);
  markers(b, 'pickups', [[-34, 0, 34], [-21.6, 0, 42], [0, 0, 18]]);
}

/** The tower in the north-west: two flights to a roofed platform. */
function watchtower(b: LevelBuilder): void {
  const top = 8;
  for (const [x, z] of [[-45.6, -45.6], [-40.4, -45.6], [-45.6, -40.4], [-40.4, -40.4]] as const) b.box(x, 0, z, 0.5, top + 3, 0.5, { ...PLANKS, noNav: true });
  b.slab(-46.4, -46.4, -39.6, -39.6, top, 0.35, PLANKS); b.slab(-47, -47, -39, -39, top + 3.2, 0.25, TIN);
  b.stairs(-38.5, 0, -30.4, '-z', 14, 2, PLANKS); b.slab(-39.6, -39.1, -37.4, -36.6, 4, 0.3, PLANKS); b.stairs(-38.5, 4, -39, '-z', 14, 2, PLANKS); b.slab(-39.6, -47.6, -37.4, -45.2, top, 0.35, PLANKS); b.slab(-46.4, -47.6, -39.6, -46.4, top, 0.35, PLANKS);
  rails(b, 4, [[-39.5, -39, -39.5, -36.7]]); rails(b, top, [[-37.5, -47.6, -37.5, -45.3], [-46.4, -47.5, -37.4, -47.5], [-46.3, -47.6, -46.3, -39.6], [-46.4, -39.7, -39.6, -39.7], [-39.7, -45.2, -39.7, -39.6]]);
  new Kit(b, -43, top + 2.6, -43).box(0, 0, 0, 0.7, 0.4, 0.7, lamp('cloud')); sandbags(new Kit(b, -43, top, -40.2), 5, 3);
  ammoCrate(b, -43, 0, -43, 2.4, 1.4, 2); markers(b, 'snipers', [[-43, top, -42]]); markers(b, 'pickups', [[-44.6, top, -45]]); markers(b, 'spawns', [[-33, 0, -30]]);
}

/** Missiles in the north-east, standing where you would rather they did not. */
function launchers(b: LevelBuilder): void {
  for (const [x, z] of [[33, -34], [40, -40], [46.5, -30]] as const) { b.box(x, 0, z, 3.4, 1.1, 3.4, CONCRETE); missile(new Kit(b, x, 1.1, z), 6.4, 0.62); b.collider(x, 1.1, z, 1.2, 7, 1.2, { noNav: true, material: 'painted-metal' }); hazard(new Kit(b, x, 0, z), 0, 0.75, 1.71, 3.4, 0.28); }
  for (const [x, z, yaw] of [[37, -27, 0], [30, -43.6, 0], [43, -35, Math.PI / 2]] as const) sandbags(new Kit(b, x, 0, z, yaw), 5, 5);
  camoNet(new Kit(b, 36, 0, -46), 9, 6, 3.6); ammoCrate(b, 36, 0, -47, 3, 1.4, 1.6);
  markers(b, 'pickups', [[36.4, 0, -36.6]]); markers(b, 'spawns', [[46, 0, -44]]);
}
