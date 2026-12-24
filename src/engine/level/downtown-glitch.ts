import * as THREE from 'three';
import {
  Kit, SPRITES, cabinet, camoNet, furnish, gamepad, giantEye, gothicWindow, gravestone, hazard, ironFence, lamp, lettering, metal, missile, neon, neonFrame,
  pixels, plastic, pumpkin, questionBlock, radar, razorWire, riftGate, sandbags, screen, setPower, shards, spinningCoin, stone, tentacle, wooden,
} from './kits';
import type { LevelBuilder } from './build';
import type { WorldStyle } from '../types';

/**
 * What has leaked into Downtown (docs/WORLDS.md): the multiverse glitched, and everything came here. The city's layout is
 * the one it always had, so all of this is paint and scenery: not one collider, floor, spawn or marker
 * (tests/level-visuals.test.ts holds both layouts to that). The gamer world has the west, the army the east, the dead the
 * north; the tower stands where the three meet, a storey to each, and the square in front of it is anybody's.
 *
 * Pieces keep out of the way: on walls, on roofs' edges, over head height, or on something solid that was there before.
 */
export function glitchDowntown(level: LevelBuilder): void {
  setPower(0.14);
  const detail = furnish(level), b = detail.builder, arena = b.level.arena;
  west(b);
  east(b);
  north(b);
  if (arena) heart(b);
  else { tower(b); plaza(b); }
  walls(b);
  beyond(b);
  rifts(b);
  detail.flush();
}

/** Building A: an arcade has grown through it. */
function west(b: LevelBuilder): void {
  const east_ = new Kit(b, -24.8, 0, 12, Math.PI / 2), south = new Kit(b, -34, 0, 20.2), north_ = new Kit(b, -34, 0, 3.8, Math.PI), back = new Kit(b, -43.2, 0, 12, -Math.PI / 2);
  // The street face: a marquee over the door, a tube round every window.
  lettering(east_, 'ARCADE', 0, 4.15, 0.02, 0.3, 'accent'); neonFrame(east_, 0, 3.35, 0.04, 8.4, 1.75, 'magenta', 0.12);
  for (const z of [-4.5, 4.5]) for (const y of [5, 9]) neonFrame(east_, z, y, 0.05, 3.2, 2.1, y === 5 ? 'cyan' : 'violet', 0.1);
  neonFrame(east_, -0.5, 0, 0.05, 3.2, 3.2, 'slime', 0.1);
  for (const x of [-7.6, 7.6]) pixels(east_, SPRITES.invader, x > 0 ? 7 : -7.2, 2.6, 0.02, 0.13);
  pixels(south, SPRITES.heart, 7.6, 9.9, 0.02, 0.17); pixels(south, SPRITES.ghost, -8, 10, 0.02, 0.17);
  lettering(north_, 'GAME ON', -3.4, 9.9, 0.02, 0.22, 'magenta'); pixels(north_, SPRITES.sword, 6.6, 3.6, 0.02, 0.3); neonFrame(north_, -0.5, 0, 0.05, 3.2, 3.2, 'cyan', 0.1);
  pixels(back, SPRITES.star, 5.6, 6, 0.02, 0.3); pixels(back, SPRITES.coin, -5.4, 6, 0.02, 0.3); lettering(back, 'P2', 5.6, 9.8, 0.02, 0.3, 'accent');
  // The roof's edge, lit; a cabinet's marquee on it, coins over it.
  for (const [x, z, w, d] of [[-34, 3.72, 18.4, 0.08], [-34, 20.28, 18.4, 0.08], [-43.28, 12, 0.08, 16.4], [-24.72, 12, 0.08, 16.4]] as const) { b.box(x, 11.86, z, w, 0.12, d, neon('magenta')); b.box(x, 7.86, z, w, 0.09, d, neon('cyan')); }
  for (const [x, y, z] of [[-34, 14.6, 8], [-38, 15.4, 14], [-30, 15.8, 16]] as const) spinningCoin(b, x, y, z, 0.5, 1.8);
  for (const [x, y, z, s] of [[-22, 14.8, 14, 1.7], [-19.4, 16.6, 10.6, 1.4], [-22.4, 18.4, 18, 1.2]] as const) questionBlock(b, x, y, z, s, false);
  // Cabinets against the rooms' walls, flat enough to brush past.
  for (const [x, y, z, yaw, c, g] of [[-42.55, 0, 6.4, Math.PI / 2, 'plum', 'cyan'], [-42.55, 4, 16.6, Math.PI / 2, 'hot', 'accent'], [-25.45, 4, 5.2, -Math.PI / 2, 'water', 'magenta']] as const) {
    const kit = new Kit(b, x, y, z, yaw, 0.9); kit.box(0, 0, -0.1, 0.86, 1.9, 0.16, metal(c)); kit.box(0, 1.02, 0, 0.7, 0.56, 0.04, screen('cyan')); kit.box(0, 1.62, 0, 0.8, 0.22, 0.04, neon(g));
  }
  // Pixels eating the bridge.
  for (let i = 0; i < 16; i++) { const s = 0.18 + (i * 7 % 4) * 0.09; b.box(-24 + i * 1.05, 11.35 - (i * 5 % 4) * 0.16, 4.7 + (i % 2) * 2.6, s, s, s, i % 3 ? neon(i % 2 ? 'cyan' : 'magenta') : plastic('plum')); }
}

/** Building B: the army has it. */
function east(b: LevelBuilder): void {
  const west_ = new Kit(b, 23.8, 0, 12, -Math.PI / 2), south = new Kit(b, 34, 0, 20.2), north_ = new Kit(b, 34, 0, 3.8, Math.PI);
  lettering(west_, 'SECTOR B', 0, 4.35, 0.02, 0.26, 'cloud', m => metal(m)); hazard(west_, 0, 3.66, 0.03, 4.6, 0.3);
  for (const z of [-4.5, 4.5]) hazard(west_, z, 6.62, 0.03, 3.2, 0.24);
  for (const [x, w] of [[-5.5, 3], [6.5, 3]] as const) hazard(south, x, 3.26, 0.03, w + 0.4, 0.26);
  lettering(north_, 'KEEP OUT', 5.6, 4.6, 0.02, 0.2, 'accent', m => metal(m)); hazard(north_, 0, 3.66, 0.03, 4.4, 0.3);
  // Camouflage over the open roof, sandbags and wire along its edge, a dish that listens to nobody.
  camoNet(new Kit(b, 40.4, 12.05, 12.6), 6.2, 9, 3.4);
  for (const [x, z, yaw, n] of [[27.4, 4.45, 0, 5.6], [40.6, 4.45, 0, 5.6], [43.5, 12, Math.PI / 2, 14], [28.6, 19.55, 0, 8]] as const) { sandbags(new Kit(b, x, 12, z, yaw), n, 3, false); }
  razorWire(new Kit(b, 34, 12.05, 20.32), 19, 0.6, 0.34); razorWire(new Kit(b, 34, 12.05, 3.68), 6, 0.6, 0.34);
  radar(b, 25.4, 12, 18.8, 2.6, 1.3);
  for (const [x, z] of [[-1, 0], [1, 0]] as const) { const flag = new Kit(b, 24 + 0.2, 12, 12 + x * 7.6 + z); flag.bar(0, 2.4, 0, 0.05, 4.8, 'y', metal('dark'), 6); flag.box(0.85, 3.7, 0, 1.6, 1, 0.04, plastic(x > 0 ? 'hot' : 'olive')); }
  // Missiles leaned on the wall behind, crates stencilled inside.
  for (const z of [6, 18.6]) missile(new Kit(b, 44.75, 0, z), 6.4, 0.42);
  const crate = new Kit(b, 34, 0, 13.21); lettering(crate, 'AMMO', 0, 1.2, 0, 0.13, 'accent', m => metal(m)); hazard(crate, 0, 0.3, 0.01, 2.3, 0.24);
  // Bullet holes and burn marks: the fight has been through.
  for (let i = 0; i < 18; i++) west_.bar(-7 + (i * 37 % 140) / 10, 0.8 + (i * 53 % 90) / 10, 0.015, 0.05 + (i % 3) * 0.02, 0.03, 'z', metal('dark'), 7);
}

/** The highway and the row behind it: what came here did not come alive. */
function north(b: LevelBuilder): void {
  // The manor, the church and the crypt: their fronts, a spire and a rose window.
  const manor = new Kit(b, -30, 0, -40), church = new Kit(b, -8, 0, -40), crypt = new Kit(b, 16, 0, -40);
  for (const x of [-4.6, 4.6]) { gothicWindow(manor, x, 2.6, 0.03, 1.7, 2.8, 'accent'); gothicWindow(crypt, x, 2.6, 0.03, 1.7, 2.8, 'slime'); }
  for (const x of [-4.8, 4.8]) gothicWindow(church, x, 3.2, 0.03, 2, 5, 'violet');
  church.ringed(0, 8.6, 0.08, 1.35, 0.2, stone('blockDeep'), 0, 0, 24); church.bar(0, 8.6, 0.05, 1.25, 0.05, 'z', lamp('violet'), 24); for (let i = 0; i < 6; i++) church.box(0, 8.55, 0.1, 2.5, 0.09, 0.08, metal('dark'), 0, 0, i * Math.PI / 6);
  const spire = new Kit(b, -8, 11, -47.4); for (const s of [-1, 1]) spire.box(s * 5.8, 0, 1.4, 0.9, 3.4, 0.9, stone('stone')); for (const s of [-1, 1]) spire.put(new THREE.ConeGeometry(0.85, 3.2, 4), s * 5.8, 5, 1.4, stone('blockDeep'), 0, Math.PI / 4);
  for (const s of [-1, 1]) { const gable = new Kit(b, -30 + s * 5, 7, -47.6); gable.put(new THREE.ConeGeometry(2, 4.4, 4), 0, 2.2, 0, { mat: 'shingle', material: 'shingles', noCollide: true, unbaked: true } as never, 0, Math.PI / 4); }
  ironFence(new Kit(b, 16, 7, -40.15), 13, 1.2, false); ironFence(new Kit(b, -30, 7, -40.15), 11, 1.2, false);
  for (const [x, z, k] of [[11.4, -48, 0], [13.6, -48.6, 1], [-34.6, -42, 2], [21, -48.6, 3]] as const) gravestone(new Kit(b, x, 7, z), k, false, 0.1);
  for (const [x, y, z, r] of [[-25.6, 7, -41.4, 0.6], [21.4, 7, -41.2, 0.6], [-13.4, 11, -41.2, 0.55]] as const) pumpkin(new Kit(b, x, y, z, 0.2), r);
  giantEye(new Kit(b, 16, 0, -40), 0, 5.4, 0.2, 0.9, 'slime');
  // Tentacles over the highway's edge and round its piers; its lamps burn green.
  for (const [x, y, z, h, yaw] of [[-44, 0, -36.4, 10.5, 0.2], [-19.6, 0, -36.4, 9.4, 0.4], [23.4, 0, -36.6, 10, -0.3], [44.6, 0, -36.4, 11, -0.2], [5.6, 0, -36.6, 8.8, 0]] as const) tentacle(b, x, y, z, h, yaw, 'boss');
  for (let x = -42; x <= 42; x += 12) { const kit = new Kit(b, x, 6.4, -30); kit.box(0, -0.12, 0, 1.3, 0.1, 0.3, lamp('slime')); }
  for (const x of [-48, -24, 0, 24, 48]) { const pier = new Kit(b, x, 0, -29.28); pier.box(0, 2.5, 0, 0.5, 1.6, 0.05, lamp('slime')); pier.box(0, 3.4, 0.02, 1, 0.3, 0.06, lamp('slime')); }
}

/** The tower's storeys: a game's, the army's, the graveyard's, and a cabinet's crown. */
function tower(b: LevelBuilder): void {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const kit = new Kit(b, Math.sin(yaw) * 7.03, 0, Math.cos(yaw) * 7.03, yaw);
    // A band round each floor's edge in its world's light.
    kit.box(0, 3.62, 0, 14.1, 0.14, 0.05, neon('magenta')); kit.box(0, 7.62, 0, 14.1, 0.14, 0.05, neon('accent')); kit.box(0, 11.62, 0, 14.1, 0.14, 0.05, neon('slime')); kit.box(0, 15.62, 0, 14.1, 0.16, 0.05, neon('cyan'));
    // Columns wear their storey: tubes, stripes, stone.
    for (const x of [-6.6, 0, 6.6]) { kit.box(x, 1.8, 0.0, 0.1, 1.7, 0.05, neon('cyan')); kit.box(x, 4.02, 0, 0.82, 3.3, 0.03, metal('olive')); hazard(kit, x, 5.6, 0.02, 0.8, 0.3); kit.box(x, 8.02, 0, 0.84, 3.3, 0.04, stone('stone')); kit.box(x, 9.4, 0.03, 0.3, 0.9, 0.05, lamp('slime')); }
  }
  const south = new Kit(b, 0, 0, 7.05);
  pixels(south, SPRITES.invader, -3.3, 13.8, 0.3, 0.27); pixels(south, SPRITES.skull, 3.3, 13.8, 0.3, 0.32);
  // On the crane: the eye it was lifting. In its cab's place, a radar.
  giantEye(new Kit(b, 14.4, 23.2, 5.5, 0.5), 0, 0, 0, 1.4, 'slime'); b.box(14.4, 24.2, 5.5, 0.08, 0.9, 0.08, metal('dark'));
  shards(b, 0, 29, 0, 5, 72, 'gamer', 31); shards(b, 5, 32, -6, 4.4, 48, 'horror', 32); shards(b, -6, 31, 5, 4.4, 48, 'military', 33);
}

/** What the square was furnished with, as other worlds see it. */
function plaza(b: LevelBuilder): void {
  // The stacked containers at (-14, 34) are one tall cabinet; the pair at (14, 36) an army store; the truck runs a ghost line.
  for (const s of [-1, 1]) { const kit = new Kit(b, -14 + s * 1.27, 0, 34, s * Math.PI / 2); neonFrame(kit, 0, 0.1, 0.02, 6, 5, s > 0 ? 'cyan' : 'magenta', 0.1); kit.box(0, 2.95, 0, 4.6, 1.7, 0.05, screen('violet')); pixels(kit, s > 0 ? SPRITES.ghost : SPRITES.invader, 0, 3.8, 0.05, 0.18, m => plastic(m)); lettering(kit, s > 0 ? 'INSERT COIN' : 'GAME OVER', 0, 1.5, 0.02, 0.1, 'accent'); }
  const store = new Kit(b, 14, 0, 37.27); lettering(store, 'AMMO', -1, 1.5, 0, 0.22, 'accent', m => metal(m)); hazard(store, 0, 0.3, 0, 6, 0.3); const store2 = new Kit(b, 14, 0, 34.73, Math.PI); lettering(store2, 'GG', 1.4, 1.5, 0, 0.26, 'cloud', m => metal(m)); hazard(store2, 0, 0.3, 0, 6, 0.3);
  missile(new Kit(b, 17, 5.2, 36, Math.PI / 2), 2.4, 0.26, true);
  const truck = new Kit(b, 24, 0, 41.42); gothicWindow(truck, -3, 1.4, 0, 0.9, 1.7, 'slime'); gothicWindow(truck, 0, 1.4, 0, 0.9, 1.7, 'slime'); gothicWindow(truck, 3, 1.4, 0, 0.9, 1.7, 'slime'); const truck2 = new Kit(b, 24, 0, 38.58, Math.PI); lettering(truck2, 'LAST STOP', 0, 2.5, 0, 0.17, 'slime');
  // The giant pencil is a missile now, its rubber the motor. The concrete tank is a warp pipe.
  for (let x = -37; x <= -23; x += 2.4) new Kit(b, x, 0.8, 44).bar(0, 0, 0, 0.835, 0.3, 'x', x % 4.8 < 1 ? metal('dark') : metal('accent'), 6);
  for (const a of [0, 1]) new Kit(b, -38.2, 0.8, 44).box(0, a ? -1.5 : -0.05, 0, 1.4, a ? 3 : 0.1, a ? 0.1 : 3, metal('hot'));
  const pipe = new Kit(b, -40, 3.4, 32); pipe.bar(0, -0.22, 0, 2.85, 0.5, 'y', plastic('foliage'), 20); pipe.bar(0, 0.05, 0, 2.3, 0.06, 'y', metal('dark'), 20); new Kit(b, -40, 0, 32).bar(0, 1.55, 0, 2.63, 2.9, 'y', plastic('foliage'), 20);
  // Benches and crates: a pad, a coffin's cross, a question.
  for (const [x, z] of [[-16, -8], [18, -10]] as const) { const y = x < 0 ? 1.2 : 1.6, kit = new Kit(b, x, 0, z); for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const side = new Kit(b, x + Math.sin(yaw) * 1.11, 0, z + Math.cos(yaw) * 1.11, yaw); if (x < 0) pixels(side, SPRITES.heart, 0, 0.65, 0, 0.11); else hazard(side, 0, y - 0.36, 0, 2.2, 0.26); } kit.box(0, y - 0.01, 0, 2.24, 0.04, 2.24, x < 0 ? neon('magenta') : metal('olive')); }
  gamepad(new Kit(b, 0, 0.5, 22, 0, 0.62), 'plum');
  for (const [x, z, k] of [[-8, -18, 0], [8, -18, 2]] as const) for (const s of [-1, 0, 1]) gravestone(new Kit(b, x + s * 1.3, 1.1, z, 0, 0.7), k + s + 1, false, 0.08 * s);
  for (const [x, z] of [[-24, -18], [26, -18]] as const) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const side = new Kit(b, x + Math.sin(yaw) * 1.21, 0, z + Math.cos(yaw) * 1.21, yaw); if (x < 0) pixels(side, ['.yy.', 'y..y', '..y.', '....', '..y.'], 0, 1.3, 0, 0.24, () => neon('cloud')); else pixels(side, SPRITES.skull, 0, 1.4, 0, 0.2, m => metal(m)); }
  // The lamp posts disagree about what a lamp is.
  for (const [x, z, k] of [[-10, 46, 0], [10, 46, 1], [-22, 24, 2], [22, 24, 1]] as const) { const kit = new Kit(b, x, 5.4, z); if (k === 0) pixels(kit, SPRITES.star, 0, 1.6, 0, 0.16); else if (k === 1) kit.box(0, 0.95, 0, 1.6, 0.4, 0.6, metal('olive')); else { kit.box(0.6, -0.2, 0, 0.42, 0.6, 0.42, lamp('slime')); kit.box(0.6, 0.42, 0, 0.5, 0.1, 0.5, metal('dark')); } }
  for (const [x, z, r, yaw] of [[-4, 46, 0.36, 0], [4, 46, 0.36, 0]] as const) pumpkin(new Kit(b, x + 0.9, 0.55, z, yaw), r);
}

/** The arena has no tower: the glitch itself hangs there, a wheel of pieces from all three. */
function heart(b: LevelBuilder): void {
  shards(b, 0, 20, 0, 8, 78, 'gamer', 41); shards(b, 0, 26, 0, 8, 66, 'horror', 42); shards(b, 0, 23, 0, 10, 66, 'military', 43);
}

/** The perimeter: where the city's backs stop being the city's. High up, over the band a figure is read against. */
function walls(b: LevelBuilder): void {
  const p = (b.level.arena ? 68 : 55) - 3, up = b.level.arena ? 7 : 4.2;
  const west_ = new Kit(b, -p, 0, 0, Math.PI / 2), east_ = new Kit(b, p, 0, 0, -Math.PI / 2), south = new Kit(b, 0, 0, p, Math.PI), north_ = new Kit(b, 0, 0, -p);
  // The gamer world's end.
  pixels(west_, SPRITES.ghost, 21, up + 5.4, 0.05, 0.62); pixels(west_, SPRITES.invader, -21, up + 5.4, 0.05, 0.5); lettering(west_, 'NO SIGNAL', 0, up + 2.6, 0.05, 0.42, 'cyan'); neonFrame(west_, 0, up + 1, 0.08, 17, 3.2, 'magenta', 0.14);
  // The army's.
  lettering(east_, 'SECTOR LOST', 0, up + 2.6, 0.05, 0.4, 'cloud', m => metal(m)); for (const x of [-9.6, 9.6]) hazard(east_, x, up + 2, 0.05, 3, 1.1); hazard(east_, 0, up + 0.9, 0.05, 22, 0.4);
  for (const x of [-22, 22]) { east_.box(x, up + 0.6, 0.02, 7, 5, 0.12, metal('olive')); razorWire(new Kit(b, p - 0.3, up + 5.6, x, -Math.PI / 2), 7, 0, 0.5); }
  // The dead's.
  for (const x of [-46, -20, 4, 30, 44]) gothicWindow(north_, x, up + 4.4, 0.06, 2.8, 5.6, x % 4 ? 'slime' : 'violet');
  // And the front of house: three words from three worlds.
  lettering(south, 'RELOADING', 14, up + 3, 0.05, 0.36, 'accent'); lettering(south, 'REALITY', -13, up + 3, 0.05, 0.36, 'slime');
  // Tears down the walls, cubes falling out of them.
  for (const [kit, x, style] of [[west_, 36, 'gamer'], [west_, -37, 'gamer'], [east_, 37, 'military'], [east_, -36, 'military'], [south, -38, 'horror'], [south, 38, 'gamer'], [north_, 14, 'horror']] as const) tear(kit, x, up, style);
}
/** A break in a wall: a jagged column of light with the wall's blocks hanging off it. */
function tear(kit: Kit, x: number, up: number, style: WorldStyle): void {
  const [bright, other] = ({ gamer: ['cyan', 'magenta'], military: ['accent', 'hot'], horror: ['slime', 'violet'] } as const)[style];
  for (let i = 0; i < 16; i++) {
    const y = up + i * 0.62, off = (i * 7 % 5 - 2) * 0.22, w = 0.35 + (i * 5 % 4) * 0.22;
    kit.box(x + off, y, 0.03, w, 0.6, 0.05, neon(i % 3 ? bright : other));
    if (i % 2) kit.box(x + off + w * 0.9, y, 0.18 + (i % 4) * 0.16, 0.34, 0.34, 0.34, metal('blockDeep'));
    else kit.box(x + off - w * 0.95, y + 0.1, 0.14 + (i % 3) * 0.2, 0.26, 0.26, 0.26, neon(other));
  }
}

/** Over the walls: pieces of the three worlds, still arriving. */
function beyond(b: LevelBuilder): void {
  const far = b.level.arena ? 1.35 : 1;
  // West: a cabinet as tall as a tower block.
  const arcade = new Kit(b, -92 * far, 14, 26, Math.PI / 2 - 0.25, 17); cabinet(arcade, 'plum', 'magenta');
  // East: the fort's transport, falling.
  const plane = new Kit(b, 94 * far, 34, 30, -0.6, 1); plane.bar(0, 0, 0, 5, 44, 'z', metal('metal'), 14); plane.put(new THREE.SphereGeometry(5, 14, 10), 0, 0, 22, metal('metal')); plane.box(0, 3, -20, 0.8, 12, 7, metal('olive')); plane.box(0, 1.6, 2, 46, 0.9, 7, metal('metal')); plane.box(0, 1.6, -20, 18, 0.7, 4.4, metal('metal')); for (const s of [-1, 1]) for (const x of [9, 16]) { plane.bar(s * x, 0.4, 5.4, 1.4, 5, 'z', metal('dark'), 10); plane.box(s * x, -3.2, 8.1, 0.5, 7.6, 0.14, metal('dark'), 0, 0, s * 0.7); }
  // North: the churchyard's eye, and its church upside down.
  giantEye(new Kit(b, 26, 46, -112 * far), 0, 0, 0, 12, 'slime');
  const church = new Kit(b, -44, 62, -96 * far, 0.3, 1); church.box(0, -14, 0, 18, 14, 26, stone('stone')); church.box(0, -30, 10, 7, 18, 7, stone('stone')); church.put(new THREE.ConeGeometry(6, 14, 4).rotateX(Math.PI), 0, -37, 10, stone('blockDeep'), 0, Math.PI / 4); for (const x of [-5, 5]) church.box(x, -10, 13.1, 2.2, 7, 0.2, lamp('violet')); church.box(0, 0, 0, 26, 3, 34, wooden);
  // Loose land, and the cubes it is coming apart into.
  for (const [x, y, z, s, style] of [[-70, 36, -44, 9, 'gamer'], [72, 40, -36, 9, 'military'], [0, 44, -84, 11, 'horror'], [-60, 34, 74, 8, 'horror'], [58, 38, 78, 9, 'gamer']] as const) {
    shards(b, x * far, y, z * far, s, 42, style, Math.abs(x) + y);
    const island = new Kit(b, x * far, y - s, z * far); island.put(new THREE.ConeGeometry(s * 0.8, s * 1.1, 7).rotateX(Math.PI), 0, 0, 0, stone('stone')); island.bar(0, s * 0.58, 0, s * 0.8, s * 0.1, 'y', { mat: style === 'gamer' ? 'violet' : style === 'military' ? 'khaki' : 'foliage', material: 'plastic', noCollide: true, unbaked: true } as never, 7);
  }
}

/** Three short cuts the glitch opened, one in each world's corner (game/rifts.ts). */
function rifts(b: LevelBuilder): void {
  const pairs: readonly (readonly [readonly [number, number, number, number], readonly [number, number, number, number], WorldStyle])[] = b.level.arena ? [
    [[-46.4, 0, 24, Math.PI / 2 + Math.PI], [-39, 12, 8, Math.PI], 'gamer'], [[47.4, 0, 24, Math.PI / 2], [41.4, 12, 16.6, 0], 'military'], [[-19, 0, -37.6, Math.PI], [-26, 7, -28, Math.PI], 'horror'],
  ] : [
    [[-46.4, 0, 24, -Math.PI / 2], [-39, 12, 8, Math.PI], 'gamer'], [[47.4, 0, 24, Math.PI / 2], [41.4, 12, 16.6, 0], 'military'], [[-19, 0, -37.6, Math.PI], [4.4, 16, -4.6, Math.PI], 'horror'],
  ];
  for (const [[ax, ay, az, ayaw], [bx, by, bz, byaw], style] of pairs) {
    // A gate's front, where it lets you out, is its +z; a player's yaw of 0 looks down -z.
    riftGate(b, ax, ay, az, ayaw + Math.PI, style); riftGate(b, bx, by, bz, byaw + Math.PI, style);
    (b.level.rifts ??= []).push({ a: new THREE.Vector3(ax, ay, az), b: new THREE.Vector3(bx, by, bz), yawA: ayaw, yawB: byaw, style });
  }
}
