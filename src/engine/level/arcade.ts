import * as THREE from 'three';
import { ATMOSPHERE, GRADE, REAL_GRADE } from '../render/palette';
import {
  Kit, SPRITES, cabinet, furnish, gamepad, lettering, letteringWidth, metal, neon, neonFrame, pixels, plastic, questionBlock, screen, setPower, shards, spinningCoin,
} from './kits';
import { floor, markers, rails, walls } from './parts';
import type { Rect } from './parts';
import type { BuildOpts, LevelBuilder } from './build';
import type { SurfKey } from '../render/palette';

/**
 * CONTINUE CITY, the gamer world (docs/WORLDS.md): a neon night round an arcade cabinet the size of a house. You look
 * out of its screen and stand at its controls, where the buttons throw you up to its roof. West of it a platform game
 * stands about in blocks and pipes, east is an esports arena under its lighting truss, north a server farm and a PC
 * room, south the shops. One walk at six metres joins every roof to the cabinet; everything over it is for those who
 * jump, bounce and grapple.
 */
const P = 54;
/** The walk that joins the roofs. */
const DECK = 6;

const PLUM: BuildOpts = { mat: 'plum', material: 'stucco' };
const NIGHT: BuildOpts = { mat: 'midnight', material: 'painted-metal' };
const SLATE: BuildOpts = { mat: 'blockDeep', material: 'cast-concrete' };
const TILE: BuildOpts = { mat: 'blockAlt', material: 'tile' };
/** Pale, so a stair reads against the night. */
const TREADS: BuildOpts = { mat: 'blockAlt', material: 'painted-metal', tint: 0xa79fdc };
const GRASS: BuildOpts = { mat: 'slime', material: 'plastic', tint: 0x9fcf86 };
const BRICK: BuildOpts = { mat: 'roof', material: 'brick' };
const PIPE: BuildOpts = { mat: 'foliage', material: 'plastic' };
const PINK: BuildOpts = { mat: 'magenta', material: 'painted-metal', tint: 0xb9a4b4 };

export function buildArcade(level: LevelBuilder): void {
  setPower(1);
  const detail = furnish(level), b = detail.builder;
  b.level.bounds = { minX: -P, maxX: P, minZ: -P, maxZ: P };
  b.level.playerStart.set(0, 0, 41);
  b.level.shadow = { center: new THREE.Vector3(), radius: P * 1.15 };
  b.level.mood = { horizon: 0xb15ac2, zenith: 0x120f3a, fog: 0x5a3a8c, sun: 0xb48cff, sunIntensity: 0.9, hemiIntensity: 1.35,
    hemiSky: 0x8478d8, hemiGround: 0x5a3560, fogNear: 50, fogFar: 210, sunDisc: false, night: true, sunDir: [90, 70, 120],
    grade: GRADE.arcade, sky: 'arcade', realistic: { exposure: -4.5, signGlow: 10, fill: 4.6, rim: 0.7, grade: REAL_GRADE.arcade, atmosphere: ATMOSPHERE.arcade } };
  ground(b);
  edges(b);
  machine(b);
  park(b);
  arena(b);
  servers(b);
  pcRoom(b);
  shops(b);
  walk(b);
  sky(b);
  detail.flush();
  markers(b, 'arenaSpawns', [[0, 0, 41], [0, 0, -50], [-49, 0, 24], [49, 0, 26], [-49, 0, -20], [49, 0, -22], [0, 11, 0], [-41, 6, -4],
    [-21, 6, -36], [18, 6, -38], [-26, 6, 43], [26, 6, 43], [28, 0, 9.5], [0, 0, -18]]);
  b.level.teamSpawns = ([
    [[-49, 0, 24], [-26, 6, 43], [-49, 0, -20], [-21, 6, -36], [-41, 6, -4]],
    [[49, 0, 26], [26, 6, 43], [49, 0, -22], [18, 6, -38], [32, 4, 17]],
  ] as const).map(team => team.map(p => new THREE.Vector3(...p)));
}

function ground(b: LevelBuilder): void {
  b.box(0, -1, 0, 2 * P + 6, 1, 2 * P + 6, { mat: 'boss', material: 'paving', tint: 0x9d93b8 });
  // Dance floor tiles round the cabinet, and a grid of light over the whole floor, as an old racing game draws it.
  for (let x = -12; x < 12; x += 4) for (let z = 12; z < 28; z += 4) {
    b.box(x + 2, 0, z + 2, 3.9, 0.02, 3.9, { mat: ((x + z) / 4) % 2 ? 'plum' : 'violet', material: 'tile', noCollide: true });
  }
  for (let i = -48; i <= 48; i += 8) {
    b.box(i, 0, 0, 0.07, 0.03, 2 * P - 6, neon('violet')); b.box(0, 0, i, 2 * P - 6, 0.03, 0.07, neon('violet'));
  }
}

/** The perimeter: tall backs of buildings with screens, sprites and lit windows, and the doors enemies come through. */
function edges(b: LevelBuilder): void {
  const h = 20;
  for (const s of [-1, 1]) {
    b.box(0, 0, s * P, 2 * P + 6, h, 6, PLUM); b.box(s * P, 0, 0, 6, h, 2 * P + 6, PLUM);
  }
  const inner = P - 3, signs: readonly (readonly [number, number, string, SurfKey, readonly string[], SurfKey])[] = [
    [-Math.PI, 1, 'GAME OVER', 'hot', SPRITES.skull, 'violet'], [0, 1, 'NEW HIGH SCORE', 'accent', SPRITES.star, 'cyan'],
    [Math.PI / 2, 1, 'LEVEL UP', 'slime', SPRITES.arrow, 'magenta'], [-Math.PI / 2, 1, 'RAGE QUIT', 'magenta', SPRITES.ghost, 'cyan'],
  ];
  for (const [yaw, , text, mat, sprite, frame] of signs) {
    // Each side's frame: standing on the wall, looking in.
    const kit = new Kit(b, -Math.sin(yaw) * inner, 0, -Math.cos(yaw) * inner, yaw);
    // The east wall's middle is the arena's big screen.
    if (yaw !== -Math.PI / 2) { lettering(kit, text, 0, 15.4, 0, 0.62, mat); neonFrame(kit, 0, 12.7, 0.1, letteringWidth(text, 0.62) + 2.4, 5.2, frame, 0.16); }
    for (const s of [-1, 1]) {
      pixels(kit, sprite, s * 27, 13.6, 0, 0.72);
      kit.box(s * 40, 9.6, 0, 11, 6.4, 0.2, screen(s < 0 ? 'violet' : 'cyan')); neonFrame(kit, s * 40, 9.4, 0.16, 11.4, 6.8, s < 0 ? 'magenta' : 'accent', 0.14);
      pixels(kit, s < 0 ? SPRITES.invader : SPRITES.sword, s * 40, 12.8, 0.2, 0.55, m => plastic(m === 'cyan' ? 'cloud' : m));
    }
    // Lit windows, some dark: a night in.
    for (let i = -10; i <= 10; i++) for (const y of [4.6, 7]) {
      if ((i * 7 + y * 3 | 0) % 5 === 0 || Math.abs(i * 4.6) > 48) continue;
      kit.box(i * 4.6, y, 0, 1.7, 1.15, 0.08, (i * 5 + (y | 0)) % 3 ? { mat: (i + (y | 0)) % 2 ? 'siding' : 'cyan', material: 'plastic', noCollide: true, unbaked: true, glow: 3, light: 0 } : metal('midnight'));
    }
    for (const x of [-30, -12, 12, 30]) {
      kit.box(x, 0, 0.1, 2.6, 3.1, 0.24, metal('midnight')); neonFrame(kit, x, 0, 0.26, 2.8, 3.2, 'cyan', 0.1);
      const at = new THREE.Vector3(x, 0, 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      if (Math.abs(x) === 30) b.marker('spawns', kit.x + at.x, 0, kit.z + at.z);
    }
  }
  // The city goes on behind the walls.
  for (const [x, z, w, tall, mat] of [[-70, -76, 22, 46, 'midnight'], [-34, -84, 16, 62, 'plum'], [4, -88, 26, 40, 'midnight'], [38, -80, 18, 56, 'plum'], [76, -62, 24, 44, 'midnight'],
    [88, -18, 20, 60, 'plum'], [84, 30, 26, 42, 'midnight'], [58, 82, 20, 54, 'plum'], [10, 90, 30, 38, 'midnight'], [-40, 84, 18, 58, 'plum'], [-84, 52, 24, 44, 'midnight'], [-90, 6, 20, 62, 'plum']] as const) {
    b.box(x, -4, z, w, tall, w, { ...metal(mat), light: 0 });
    const face = Math.abs(x) > Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0, kit = new Kit(b, x + Math.sin(face) * w / 2, 0, z + Math.cos(face) * w / 2, face);
    for (let r = 0; r < 5; r++) kit.box(0, tall - 10 - r * 5, 0.1, w * (0.5 + (r * 3 + w) % 4 * 0.12), 0.35, 0.2, { ...neon((['magenta', 'cyan', 'violet', 'accent'] as const)[(r + w) % 4]!), light: 0 });
  }
}

/** The cabinet: a hall below, a room behind its screen, the control deck in front and a roof. */
function machine(b: LevelBuilder): void {
  const [x1, z1, x2, z2]: Rect = [-9, -7, 9, 7], top = 11;
  for (const [x, z] of [[-8.6, -6.6], [8.6, -6.6], [-8.6, 6.6], [8.6, 6.6]] as const) b.box(x, 0, z, 0.8, DECK - 0.4, 0.8, NIGHT);
  walls(b, [x1, z1, x2, z2], 0, DECK - 0.4, 0.4, PINK, { n: [[-3, 3, 0, 4]], s: [[-6, -2, 0, 4], [2, 6, 0, 4]], w: [[-2, 2, 0, 3.6]], e: [[-2, 2, 0, 3.6]] });
  const up: Rect = [-7.8, -6.5, 1.2, -4.4], over: Rect = [-1.9, 4.4, 7.1, 6.5];
  floor(b, [x1, z1, x2, z2], DECK, 0.4, TILE, [up]);
  b.stairs(-7.7, 0, -5.5, '+x', 20, 1.9, { rise: 0.3, ...TREADS });
  // Behind the screen: the glass is out of it, so it is the best window on the map and the worst place to stand.
  walls(b, [x1, z1, x2, z2], DECK, top - DECK - 0.4, 0.4, PINK, { n: [[-2, 2, 0, 3.4], [4, 7.5, 1.2, 3.4]], s: [[-6.5, 6.5, 0.9, 4.1], [-6, -3.4, 0, 4.1]], w: [[-3, 3, 1.2, 3.4]], e: [[-3, 3, 1.2, 3.4]] });
  floor(b, [x1, z1, x2, z2], top, 0.4, NIGHT, [over]);
  b.stairs(6.95, DECK, 5.5, '-x', 20, 1.9, { rise: 0.25, ...TREADS });
  rails(b, DECK, [[-7.8, -4.4, 1.2, -4.4]]);
  rails(b, top, [[-1.9, 4.4, 7.1, 4.4], [7.1, 4.4, 7.1, 6.5]]);
  for (const [w0, w1, d0, d1] of [[-9, 9, -6.8, -6.8], [-8.8, -8.8, -7, 3], [8.8, 8.8, -7, 7]] as const) b.box((w0 + w1) / 2, top, (d0 + d1) / 2, Math.max(0.4, w1 - w0), 0.9, Math.max(0.4, d1 - d0), PINK);
  // The marquee over the front, with a gap behind it to shoot round.
  b.box(0, top, 7.1, 18, 3.6, 1, NIGHT);
  const front = new Kit(b, 0, 0, 7.6);
  lettering(front, 'CONTINUE?', 0, top + 1.95, 0, 0.42, 'accent'); neonFrame(front, 0, top + 0.35, 0.06, 17.2, 2.95, 'magenta', 0.16);
  const back = new Kit(b, 0, 0, -7, Math.PI);
  pixels(back, SPRITES.heart, -5.6, 8.6, 0, 0.36); lettering(back, 'P1', 5.7, 8.9, 0, 0.42, 'cyan');
  for (const s of [-1, 1]) {
    const side = new Kit(b, s * 9, 0, 0, s * Math.PI / 2);
    pixels(side, s < 0 ? SPRITES.sword : SPRITES.ghost, 0, 4.85, 0, 0.16); neonFrame(side, 0, 0.3, 0.05, 13.4, 13.6, s < 0 ? 'cyan' : 'violet', 0.16);
    lettering(side, 'INSERT COIN', 0, 10.35, 0, 0.17, 'accent');
    for (const x of [-5, 5]) pixels(side, SPRITES.invader, x, 9, 0, 0.17);
  }
  neonFrame(front, 0, DECK + 0.9, 0.05, 13.2, 3.2, 'cyan', 0.14);

  // The controls: a stick to swing round and three buttons that throw you.
  floor(b, [-8, 7, 8, 12.6], DECK, 0.5, NIGHT);
  for (const [x, z] of [[-7.4, 12], [7.4, 12], [0, 12]] as const) b.box(x, 0, z, 0.8, DECK - 0.5, 0.8, NIGHT);
  b.box(0, DECK - 0.55, 12.62, 16, 0.55, 0.08, neon('violet'));
  b.stairs(-17, 0, 11.4, '+x', 20, 2.2, { rise: 0.3, ...TREADS });
  b.stairs(17, 0, 8.4, '-x', 20, 2.2, { rise: 0.3, ...TREADS });
  rails(b, DECK, [[-8, 12.5, 8, 12.5], [-8, 7.2, -8, 10.2], [8, 9.6, 8, 12.5]]);
  b.cylinder(-4.6, DECK, 10, 0.9, 0.3, { segments: 20, mat: 'dark', material: 'plastic' });
  b.box(-4.6, DECK, 10, 0.34, 3.4, 0.34, { mat: 'metal', material: 'steel' });
  b.sphere(-4.6, DECK + 3.8, 10, 0.75, { mat: 'hot', material: 'plastic', segments: 18 });
  for (const [x, z, mat] of [[1.6, 10.6, 'accent'], [4, 9.6, 'slime'], [6.4, 10.6, 'magenta']] as const) pad(b, x, DECK, z, 0.95, 17.6, mat, -Math.sign(z) * 3.4);
  spinningCoin(b, 0, top + 6.4, 7.1, 1.3);
  // The hall: two rows of cabinets to fight between.
  for (const [i, z] of [-2.2, 2.6].entries()) for (let k = 0; k < 5; k++) {
    const x = -5.2 + k * 2.6;
    if (i === 0 && k === 2) continue;
    cabinet(new Kit(b, x, 0, z, i ? 0 : Math.PI, 1.05), (['plum', 'hot', 'boss', 'water', 'accent'] as const)[(k + i * 2) % 5]!, (['magenta', 'cyan', 'accent', 'slime', 'violet'] as const)[(k * 2 + i) % 5]!, true);
  }
  for (const x of [-5, 0, 5]) b.box(x, DECK - 0.52, 0, 0.2, 0.1, 9, neon(x ? 'magenta' : 'cyan'));
  for (const x of [-4, 4]) b.box(x, top - 0.5, 0, 0.2, 0.09, 8, neon('violet'));
  b.box(-4, DECK, 1.6, 2.6, 0.9, 1, TILE); b.box(4.2, DECK, -1.6, 1.2, 1.4, 2.4, NIGHT);
  b.box(-5.6, top, -2, 2.2, 1.3, 1.6, NIGHT); b.box(3.2, top, -1.4, 1.6, 1.1, 2.6, NIGHT);
  markers(b, 'spawns', [[0, 0, 0], [4, 6, 2]]);
  markers(b, 'snipers', [[-4, 11, 4.6], [-7.4, 6, 5.4]]);
  markers(b, 'pickups', [[0, 0, -3.4], [-6, 6, 3], [5.6, 11, 1.4], [0, 6, 9]]);
}

/** A pad that throws whoever steps on it: a lit button in a ring. */
function pad(b: LevelBuilder, x: number, y: number, z: number, r: number, up: number, mat: SurfKey, along = 0): void {
  const kit = new Kit(b, x, y, z);
  kit.bar(0, 0.05, 0, r + 0.18, 0.1, 'y', metal('midnight'), 24); kit.bar(0, 0.11, 0, r, 0.1, 'y', neon(mat), 24); kit.ringed(0, 0.16, 0, r * 0.62, 0.05, plastic('cloud'), Math.PI / 2);
  (b.level.pads ??= []).push({ pos: new THREE.Vector3(x, y, z), radius: r + 0.1, velocity: new THREE.Vector3(0, up, along) });
}

/** A platform game left lying about: hills of block, a pipe that spits you out, question blocks to hop up. */
function park(b: LevelBuilder): void {
  const block = (x1: number, z1: number, x2: number, z2: number, h: number): void => {
    b.box((x1 + x2) / 2, 0, (z1 + z2) / 2, x2 - x1, h - 0.4, z2 - z1, BRICK); b.slab(x1 - 0.12, z1 - 0.12, x2 + 0.12, z2 + 0.12, h, 0.4, GRASS);
  };
  block(-32, -8, -22, 4, 3); block(-48, -10, -37, 6, DECK);
  b.stairs(-27, 0, 8.65, '-z', 10, 3, { rise: 0.3, ...BRICK });
  b.stairs(-32.45, 3, -2, '-x', 10, 3, { rise: 0.3, ...BRICK });
  b.box(-34.7, 0, -2, 4.4, 2.99, 3, BRICK);
  // From the high hill to the cabinet's roof by its own blocks.
  for (const [x, y, z, s] of [[-33.6, 7, -7.6, 2], [-28.6, 8.2, -9, 2], [-23.4, 9.2, -8, 2], [-18, 10, -6, 2], [-13, 10.6, -3.4, 2]] as const) questionBlock(b, x, y - s / 2, z, s);
  for (const [x, y, z] of [[-28.6, 11, -9], [-18, 12.8, -6], [-42, 8.6, -2]] as const) spinningCoin(b, x, y, z, 0.55, 2);
  for (const [x, z] of [[-24, 14], [-44, 16], [-20, -14]] as const) {
    b.cylinder(x, 0, z, 1.5, 1, { segments: 20, ...PIPE }); b.cylinder(x, 1, z, 1.75, 0.35, { segments: 20, ...PIPE });
    pad(b, x, 1.35, z, 0.95, 18.4, 'slime');
  }
  // The goal pole at the edge of the high hill.
  b.box(-46.5, DECK, 4.6, 0.7, 0.7, 0.7, BRICK); b.box(-46.5, DECK + 0.7, 4.6, 0.14, 8, 0.14, { mat: 'metal', material: 'steel', noNav: true });
  const flag = new Kit(b, -46.5, DECK + 8.7, 4.6);
  flag.ball(0, 0, 0, 0.24, neon('accent')); pixels(new Kit(b, -45.2, DECK + 7.6, 4.6), SPRITES.skull, 0, 0, 0, 0.3);
  for (const [x, z, s] of [[-19, 1, 1.4], [-34, 11, 1.4], [-34, 12.4, 1.4], [-39, 13, 1.2], [-18.6, 18, 1.4], [-30, 19, 1.2]] as const) b.box(x, 0, z, s, s, s, { mat: 'accent', material: 'plastic', tint: 0xd9b98a });
  // Clouds that are only pretending.
  for (const [x, y, z] of [[-38, 13, -14], [-24, 15.5, 6], [-46, 14.6, 12]] as const) {
    const kit = new Kit(b, x, y, z, 0.4);
    for (const [dx, dy, r] of [[-1.5, 0, 0.9], [0, 0.4, 1.3], [1.6, 0.05, 1]] as const) kit.ball(dx, dy, 0, r, plastic('cloud'), 9);
  }
  markers(b, 'spawns', [[-42, 6, -6], [-27, 3, -5], [-40, 0, 20]]);
  markers(b, 'snipers', [[-39, 6, 3]]);
  markers(b, 'pickups', [[-27, 3, 0], [-45, 6, -7], [-30, 0, 14]]);
}

/** The esports arena: a stage with two teams' desks, a gallery round it at four metres and a truss walk over it. */
function arena(b: LevelBuilder): void {
  const x1 = 19, z1 = -16, x2 = 50, z2 = 21, y = 4;
  floor(b, [x1, z1, x2, z2], y, 0.4, SLATE, [[24, -11, 45, 16]]);
  for (const [x, z] of [[19.6, -15.4], [34.5, -15.4], [49.4, -15.4], [19.6, 20.4], [34.5, 20.4], [49.4, 20.4], [19.6, 2.5], [49.4, 2.5]] as const) b.box(x, 0, z, 0.8, y - 0.4, 0.8, NIGHT);
  rails(b, y, [[24, -11, 45, -11], [24, 16, 45, 16], [24, -11, 24, -2], [24, 7, 24, 16], [45, -11, 45, 16], [19.1, -15.9, 19.1, -4.6], [19.1, 9.6, 19.1, 20.9], [22.8, -15.9, 50, -15.9], [22.8, 20.9, 50, 20.9]]);
  b.stairs(24.6, 0, 13.4, '-z', 14, 2.2, TREADS); b.slab(23.4, 6.0, 25.8, 7.1, y, 0.4, SLATE);
  b.stairs(24.6, 0, -8.4, '+z', 14, 2.2, TREADS); b.slab(23.4, -2.1, 25.8, -1.0, y, 0.4, SLATE);
  // The stage.
  b.box(35, 0, 2.5, 10, 0.9, 12, NIGHT);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(35, 0, 2.5 + s * (6.3 + i * 0.6), 3.4, 0.6 - i * 0.3, 0.6, TREADS);
  b.box(35, 0.9, 2.5, 10.04, 0.05, 0.12, neon('cloud'));
  for (const [x, mat, yaw] of [[31.6, 'cyan', Math.PI / 2], [38.4, 'magenta', -Math.PI / 2]] as const) {
    b.box(x, 0.9, 2.5, 1.1, 0.95, 8.4, { mat: 'midnight', material: 'plastic' });
    for (let i = 0; i < 5; i++) {
      const kit = new Kit(b, x, 1.85, -0.9 + i * 1.7, yaw);
      kit.box(0, 0.05, 0.1, 0.95, 0.52, 0.05, metal('midnight')); kit.box(0, 0.08, 0.13, 0.88, 0.45, 0.03, screen(mat)); kit.box(0, 0, 0.02, 0.2, 0.1, 0.12, metal('dark'));
      kit.box(0, -0.9, -1.15, 0.6, 0.5, 0.6, metal(i % 2 ? 'plum' : 'hot')); kit.box(0, -0.4, -1.42, 0.6, 1.05, 0.12, metal(i % 2 ? 'plum' : 'hot'));
    }
    b.box(x + (x < 35 ? -0.57 : 0.57), 1.05, 2.5, 0.05, 0.12, 8.2, neon(mat));
  }
  // The truss: up from the gallery, along the middle over the stage.
  b.stairs(47.6, y, 13.2, '-z', 14, 2, TREADS); b.slab(46.5, 4.4, 48.7, 6.95, 8, 0.3, TREADS);
  b.slab(22, 4.4, 46.5, 6.4, 8, 0.3, TREADS); rails(b, 8, [[22, 4.5, 46.5, 4.5], [22, 6.3, 46.5, 6.3], [46.5, 4.5, 48.7, 4.5], [48.7, 4.5, 48.7, 6.9]]);
  for (const x of [27, 35, 43]) { b.box(x, 8.4, 5.4, 0.16, 6, 0.16, { ...metal(), noNav: true }); for (const z of [1.5, 9.3]) { const lamp = new Kit(b, x, 7.6, z); lamp.box(0, 0, 0, 0.5, 0.5, 0.5, metal('dark')); lamp.box(0, -0.08, 0, 0.4, 0.08, 0.4, neon(x === 35 ? 'cloud' : x < 35 ? 'cyan' : 'magenta')); } }
  for (const z of [1.5, 9.3]) b.box(35, 8.1, z, 25, 0.12, 0.12, metal('metal'));
  // The big screen.
  const wall = new Kit(b, 50.9, 0, 2.5, -Math.PI / 2);
  wall.box(0, 9, 0, 19, 8, 0.25, screen('midnight')); neonFrame(wall, 0, 8.9, 0.2, 19.4, 8.3, 'cyan', 0.18);
  lettering(wall, 'VS', 0, 13.2, 0.25, 0.6, 'accent'); pixels(wall, SPRITES.invader, -5.6, 13, 0.25, 0.42); pixels(wall, SPRITES.ghost, 5.6, 13, 0.25, 0.5);
  lettering(wall, 'BEST OF 1', 0, 10, 0.25, 0.2, 'cloud');
  const sign = new Kit(b, 19, 0, 2.5, -Math.PI / 2);
  lettering(sign, 'ARENA', 0, 5.6, 0, 0.3, 'cyan'); neonFrame(sign, 0, 0, 0.05, 9, 3.5, 'magenta', 0.12);
  for (const [x, z] of [[21.4, 9.5], [21.4, -6.5], [47.6, -6], [30, 18.4], [41, -13.4]] as const) b.box(x, 0, z, 1.5, 1.3, 1.5, NIGHT);
  for (const [x, z] of [[21.4, -8], [38, 18.6], [30, -13.6]] as const) b.box(x, y, z, 1.8, 1.1, 1, PLUM);
  markers(b, 'spawns', [[35, 0.9, 2.5], [47.5, 4, -13], [47, 0, 12]]);
  markers(b, 'snipers', [[35, 8, 5.4], [21.5, 4, 18.5]]);
  markers(b, 'pickups', [[35, 0.9, 6.5], [24, 8, 5.4], [47.5, 4, -8], [41, 0, -8]]);
}

/** The server farm: aisles of racks indoors, a deck of fans on top. */
function servers(b: LevelBuilder): void {
  const rect: Rect = [-38, -47, -8, -27];
  walls(b, rect, 0, DECK - 0.4, 0.4, SLATE, { s: [[-34, -31, 0, 3.4], [-22, -18, 0, 3.4], [-12, -9.5, 1.4, 3.4]], n: [[-26, -22, 0, 3.2]], w: [[-39, -35, 0, 3.4]], e: [[-39, -35, 0, 3.4], [-45, -42, 1.4, 3.4]] });
  floor(b, rect, DECK, 0.4, SLATE);
  for (let i = 0; i < 4; i++) for (const [z0, z1] of [[-45, -39.4], [-34.8, -29]] as const) {
    const x = -33 + i * 7;
    b.box(x, 0, (z0 + z1) / 2, 1.2, 2.5, z1 - z0, NIGHT);
    for (const s of [-1, 1]) for (let r = 0; r < 5; r++) {
      b.box(x + s * 0.61, 0.35 + r * 0.42, (z0 + z1) / 2, 0.02, 0.05, z1 - z0 - 0.4, { ...neon((['slime', 'cyan', 'accent', 'cyan', 'hot'] as const)[(r + i) % 5]!), light: 60 });
    }
  }
  for (const x of [-29.5, -22.5, -15.5]) b.box(x, DECK - 0.5, -37, 0.18, 0.08, 17, neon('cyan'));
  // The fans on the roof, and the stairs up from the lane.
  for (const [x, z] of [[-33, -42], [-25, -42], [-17, -42], [-25, -32]] as const) {
    b.box(x, DECK, z, 3, 1.1, 3, { mat: 'metal', material: 'painted-metal' });
    const kit = new Kit(b, x, DECK + 1.1, z); kit.ringed(0, 0.06, 0, 1.15, 0.1, metal('dark'), Math.PI / 2); for (let k = 0; k < 4; k++) kit.box(0, 0.02, 0, 2.1, 0.05, 0.3, metal('dark'), 0, k * Math.PI / 4);
  }
  b.stairs(-8.9, 0, -25.8, '-x', 20, 1.9, { rise: 0.3, ...TREADS }); b.slab(-20.2, -27, -17.9, -24.8, DECK, 0.4, TREADS);
  rails(b, DECK, [[-20.2, -24.9, -17.9, -24.9], [-20.2, -27, -20.2, -24.9], [-38, -46.8, -8, -46.8], [-37.8, -47, -37.8, -29.8], [-35.2, -27.1, -20.2, -27.1], [-17.9, -27.1, -8, -27.1], [-8.1, -47, -8.1, -39], [-8.1, -34, -8.1, -27]]);
  const kit = new Kit(b, -26.5, 0, -27);
  lettering(kit, 'DATA', 0, 4.8, 0, 0.26, 'slime'); neonFrame(kit, 6.5, 0, 0.05, 4.2, 3.5, 'cyan'); neonFrame(kit, -6, 0, 0.05, 3.2, 3.5, 'cyan');
  markers(b, 'spawns', [[-29.5, 0, -37], [-14, 6, -30]]);
  markers(b, 'snipers', [[-10, 6, -45]]);
  markers(b, 'pickups', [[-15.5, 0, -37], [-29, 6, -45], [-22.5, 0, -44]]);
}

/** The PC room: booths below, a mezzanine room with a balcony above. */
function pcRoom(b: LevelBuilder): void {
  const rect: Rect = [8, -47, 40, -27];
  walls(b, rect, 0, DECK - 0.4, 0.4, PLUM, { s: [[12, 15, 0, 3.4], [24, 28, 0, 3.4], [33, 37, 1.4, 3.4]], n: [[20, 24, 0, 3.2]], w: [[-39, -35, 0, 3.4]], e: [[-39, -35, 0, 3.4]] });
  floor(b, rect, DECK, 0.4, SLATE);
  walls(b, [24, -47, 40, -35], DECK, 3.8, 0.4, PINK, { s: [[27, 30, 0, 3], [33, 37, 1, 3]], w: [[-43, -40, 0, 3]], e: [[-43, -39, 1, 3]] });
  floor(b, [24, -47, 40, -35], 10.2, 0.4, NIGHT);
  b.stairs(12.2, DECK, -45.9, '+x', 14, 1.8, { rise: 0.3, ...TREADS }); b.slab(18.4, -47, 24, -44.9, 10.2, 0.4, TREADS); rails(b, 10.2, [[18.4, -45, 24, -45], [24.1, -35.1, 40, -35.1], [39.9, -47, 39.9, -35], [24.1, -44.9, 24.1, -35]]);
  for (let i = 0; i < 4; i++) for (const z of [-43, -31]) {
    const x = 12.5 + i * 7;
    if (i === 1 && z === -31) continue;
    b.box(x, 0, z, 3.6, 1.05, 1, { mat: 'wood', material: 'painted-wood' }); b.box(x, 1.05, z, 3.6, 0.9, 0.12, NIGHT);
    for (const s of [-1, 1]) for (const t of [-1, 1]) new Kit(b, x + s * 0.9, 1.15, z + t * 0.1, t > 0 ? 0 : Math.PI).box(0, 0, 0, 0.95, 0.6, 0.05, screen((['cyan', 'violet', 'magenta', 'slime'] as const)[(i + (s + 1) + (t + 1) / 2) % 4]!));
  }
  for (const x of [16, 24, 32]) b.box(x, DECK - 0.5, -37, 0.18, 0.08, 17, neon('magenta'));
  b.stairs(40.95, 0, -29.2, '-z', 20, 1.6, { rise: 0.3, ...TREADS }); b.slab(39.9, -40.6, 42, -38.1, DECK, 0.4, TREADS);
  rails(b, DECK, [[41.9, -40.6, 41.9, -38.1], [39.9, -40.6, 42, -40.6], [8, -46.8, 24, -46.8], [8.1, -47, 8.1, -39], [8.1, -34, 8.1, -27], [8, -27.1, 19.8, -27.1], [22.4, -27.1, 40, -27.1], [39.9, -35, 39.9, -27]]);
  const kit = new Kit(b, 24, 0, -27);
  lettering(kit, 'PC BANG', 5, 4.8, 0, 0.26, 'magenta'); neonFrame(kit, 2, 0, 0.05, 4.2, 3.5, 'violet'); neonFrame(kit, -10.5, 0, 0.05, 3.2, 3.5, 'violet');
  const top = new Kit(b, 32, 0, -35); lettering(top, '24H', 0, 9.2, 0, 0.18, 'accent');
  b.box(13, DECK, -33, 3, 1.1, 2, NIGHT); b.box(30, DECK, -31, 2, 1.2, 2, PLUM);
  markers(b, 'spawns', [[24, 0, -37], [32, 6, -41], [14, 6, -30]]);
  markers(b, 'snipers', [[32, 10.2, -36.6]]);
  markers(b, 'pickups', [[31, 0, -37], [36, 6, -44], [28, 10.2, -45], [17, 6, -37]]);
}

/** The shops the match starts between, and the game pad in the middle of the square. */
function shops(b: LevelBuilder): void {
  for (const s of [-1, 1] as const) {
    const x = (v: number) => s * v, rect: Rect = s < 0 ? [-47, 30, -21, 47] : [21, 30, 47, 47];
    const mirror = (gaps: readonly (readonly [number, number, number, number])[]) => gaps.map(([a, c, lo, hi]): [number, number, number, number] => (s < 0 ? [-c, -a, lo, hi] : [a, c, lo, hi]));
    const inner: [number, number, number, number][] = [[36, 40, 0, 3.4]], outer: [number, number, number, number][] = [[34, 38, 0, 3.4]];
    walls(b, rect, 0, DECK - 0.4, 0.4, s < 0 ? PLUM : SLATE, { n: mirror([[24, 28, 0, 3.4], [34, 38, 1.1, 3.4], [42, 45, 0, 3.2]]), s: mirror([[30, 34, 0, 3.2]]), w: s < 0 ? outer : inner, e: s < 0 ? inner : outer });
    floor(b, rect, DECK, 0.4, SLATE);
    b.stairs(x(19.9), 0, 46.6, '-z', 20, 1.9, { rise: 0.3, ...TREADS }); b.slab(Math.min(x(18.9), x(21)), 35.2, Math.max(x(18.9), x(21)), 37.7, DECK, 0.4, TREADS);
    rails(b, DECK, [[x(18.95), 35.2, x(18.95), 37.7], [x(18.95), 35.2, x(21), 35.2], [x(21.1), 30, x(21.1), 35.2], [x(21.1), 37.7, x(21.1), 47], [x(21), 46.9, x(47), 46.9], [x(46.9), 30, x(46.9), 47]]);
    for (const [px, pz, w, d] of [[26, 41, 5, 1], [34, 35.5, 1, 5], [40, 42, 5, 1], [30, 44, 1.2, 2.6]] as const) { b.box(x(px), 0, pz, w, 1.15, d, NIGHT); b.box(x(px), 1.15, pz, w + 0.04, 0.05, d + 0.04, neon(s < 0 ? 'magenta' : 'cyan')); }
    for (const z of [35, 42]) b.box(x(34), DECK - 0.5, z, 20, 0.08, 0.18, neon(s < 0 ? 'magenta' : 'cyan'));
    for (let i = 0; i < 4; i++) cabinet(new Kit(b, x(24 + i * 5.6), 0, 46, Math.PI, 0.95), (['hot', 'water', 'plum', 'accent'] as const)[i]!, (['cyan', 'magenta', 'slime', 'violet'] as const)[i]!, true);
    const front = new Kit(b, x(34), 0, 30, Math.PI);
    lettering(front, s < 0 ? 'LOOT BOX' : 'PIXEL BURGER', 0, 4.75, 0, s < 0 ? 0.3 : 0.24, s < 0 ? 'accent' : 'slime'); neonFrame(front, 0, 3.75, 0.06, 15, 1.95, s < 0 ? 'magenta' : 'cyan', 0.12);
    // On the roofs: a loot crate; a burger.
    if (s < 0) {
      b.box(-34, DECK, 38.5, 4, 2.6, 3, { mat: 'accent', material: 'planks' }); const kit = new Kit(b, -34, DECK, 38.5);
      for (const v of [-1.5, 1.5]) kit.box(v, 0, 0, 0.3, 2.66, 3.08, metal('wood')); pixels(new Kit(b, -34, DECK + 1.3, 40), ['.yy.', 'yyyy', 'yyyy'], 0, 0, 0, 0.2);
      shards(b, -34, DECK + 5, 38.5, 1.6, 18, 'gamer', 5);
    } else {
      b.cylinder(34, DECK, 38.5, 2.1, 2.5, { segments: 20, mat: 'wood', material: 'plastic', noCollide: true }); b.collider(34, DECK, 38.5, 3.6, 2.6, 3.6);
      const kit = new Kit(b, 34, DECK, 38.5); kit.bar(0, 0.75, 0, 2.3, 0.35, 'y', plastic('hot'), 20); kit.bar(0, 1.15, 0, 2.4, 0.3, 'y', plastic('slime'), 9); const bun = new THREE.SphereGeometry(2.2, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); bun.scale(1, 0.62, 1); kit.put(bun, 0, 2.4, 0, plastic('roof'));
    }
    markers(b, 'spawns', [[x(38), 0, 38], [x(24), 6, 33]]);
    markers(b, 'pickups', [[x(30), 0, 38], [x(42), 6, 34]]);
    markers(b, 'snipers', [[x(23), 6, 45]]);
  }
  gamepad(new Kit(b, 0, 0, 33, 0, 1.35), 'plum', true);
  for (const [x, z, w, d, h] of [[-13, 31, 3, 1.2, 1.2], [13, 31, 3, 1.2, 1.2], [-11, 22, 1.4, 1.4, 1.4], [11, 22, 1.4, 1.4, 1.4], [-14, -18, 1.4, 3, 1.3], [14, -18, 1.4, 3, 1.3], [0, -13, 4, 1.2, 1.2]] as const) { b.box(x, 0, z, w, h, d, NIGHT); b.box(x, h, z, w + 0.04, 0.05, d + 0.04, neon('magenta')); }
  pad(b, 0, 0, 24.4, 1.1, 19, 'cyan', -6.4);
  // Lamp posts that are pixel mushrooms of light.
  for (const [x, z] of [[-9, 45], [9, 45], [-16, 26], [16, 26], [-14, -24.5], [14, -24.5]] as const) { b.box(x, 0, z, 0.22, 5, 0.22, { ...NIGHT, noNav: true }); const kit = new Kit(b, x, 5, z); kit.box(0, 0, 0, 1.1, 0.35, 1.1, neon(x < 0 ? 'cyan' : 'magenta')); }
  markers(b, 'pickups', [[0, 0, 28], [-10, 0, 36], [0, 0, -20]]);
}

/** The walk at six metres that joins the roofs, and what hangs over it. */
function walk(b: LevelBuilder): void {
  const bridge = (x1: number, z1: number, x2: number, z2: number): void => {
    b.slab(x1, z1, x2, z2, DECK, 0.35, TREADS);
    const alongX = x2 - x1 > z2 - z1;
    for (const s of [0, 1]) {
      const edge: Rect = alongX ? [x1, s ? z2 - 0.1 : z1 + 0.1, x2, s ? z2 - 0.1 : z1 + 0.1] : [s ? x2 - 0.1 : x1 + 0.1, z1, s ? x2 - 0.1 : x1 + 0.1, z2];
      b.rail(...edge, DECK); const mid = [(edge[0] + edge[2]) / 2, (edge[1] + edge[3]) / 2] as const;
      b.box(mid[0], DECK - 0.3, mid[1], alongX ? x2 - x1 : 0.06, 0.12, alongX ? 0.06 : z2 - z1, neon(s ? 'cyan' : 'magenta'));
    }
  };
  bridge(-8, -39, 8, -34);                 // server roof to PC room roof
  bridge(-1.6, -34, 1.6, -7);              // and down the middle into the cabinet
  bridge(-37.8, -27, -35.2, -10);          // server roof to the high hill
  bridge(-43.6, 6, -40.6, 30);             // the high hill to the loot shop
  // PC room to the gallery, and the gallery to the burger bar: down a short flight each.
  b.slab(19.8, -27, 22.4, -19.4, DECK, 0.35, TREADS); b.stairs(21.1, 4, -15.8, '-z', 8, 2.6, { rise: 0.25, ...TREADS }); rails(b, DECK, [[19.9, -27, 19.9, -19.4], [22.3, -27, 22.3, -19.4]]);
  b.slab(24.4, 24.6, 27, 30, DECK, 0.35, TREADS); b.stairs(25.7, 4, 21, '+z', 8, 2.6, { rise: 0.25, ...TREADS }); rails(b, DECK, [[24.5, 24.6, 24.5, 30], [26.9, 24.6, 26.9, 30]]);
  for (const [x, y, z] of [[0, 17, 22], [-20, 15, 14], [18, 15, 26], [-16, 15, -20], [16, 15, -20], [35, 13.6, -4], [35, 13.6, 13], [-42, 14, -18], [0, 16, -26]] as const) b.ring(x, y, z);
}

function sky(b: LevelBuilder): void {
  b.planes(3, 30, 24, { scale: 1.3, radiusStep: 7, heightStep: 5, speed: 0.12, mat: 'magenta', material: 'plastic' });
  shards(b, 0, 27, -20, 9, 54, 'gamer', 1); shards(b, -34, 24, 26, 7, 36, 'gamer', 2); shards(b, 38, 26, -26, 7, 36, 'gamer', 3);
}
