import * as THREE from 'three';
import { boxGeo, coneGeo, cylGeo, sphereGeo, torusGeo } from '../render/index';
import { unbakedDetail, type Look } from './detail';
import type { BuildOpts, LevelBuilder } from './build';
import type { SurfKey } from '../render/palette';
import type { WorldStyle } from '../types';

/**
 * The three worlds' own things (docs/WORLDS.md): what the gamer, war and horror maps are furnished with, and what has
 * leaked into Downtown. The characters and enemies come from the same three. Each piece is a function on a `Kit`, set
 * down at a place and turned; what a body can stand behind asks for a collider (`solid`), the rest is only drawn.
 *
 * Looks: big shapes are ordinary level geometry (baked light, shadows). Small ones are `unbaked` (level/detail.ts):
 * merged per look and lit by the probes, as each of their faces would otherwise be a chart in the lightmap. What
 * glows also lights the bake round it (`BuildOpts.light`).
 */

export const NEON = 14, LAMP = 10, SCREEN = 7;
/** How strongly neon, lamps and screens light the bake: small things that must reach across a street. */
const NEON_LIGHT = 260, LAMP_LIGHT = 340, SCREEN_LIGHT = 26;

/**
 * How bright a map's lights are: 1 on the night maps, whose exposure is far down (as Shibuya's), a small share by day, where
 * the same neon would burn out white. A map sets it before it builds anything (`setPower`).
 */
let power = 1;
export const setPower = (value: number): void => { power = value; };
const shine = (glow: number, light: number): Pick<BuildOpts, 'glow' | 'light'> => ({ glow: glow * power, light: light * power });

const small = (look: BuildOpts): Look => ({ noCollide: true, unbaked: true, ...look });
export const neon = (mat: SurfKey): Look => small({ mat, material: 'plastic', ...shine(NEON, NEON_LIGHT) });
export const screen = (mat: SurfKey): Look => small({ mat, material: 'plastic', ...shine(SCREEN, SCREEN_LIGHT) });
export const lamp = (mat: SurfKey = 'accent'): Look => small({ mat, material: 'plastic', ...shine(LAMP, LAMP_LIGHT) });
export const plastic = (mat: SurfKey): Look => small({ mat, material: 'plastic' });
export const metal = (mat: SurfKey = 'dark'): Look => small({ mat, material: 'painted-metal' });
export const steel: Look = small({ mat: 'metal', material: 'steel' });
export const wooden: Look = small({ mat: 'wood', material: 'wood' });
export const stone = (mat: SurfKey = 'stone'): Look => small({ mat, material: 'cast-concrete' });
/** Level geometry: baked, with a shadow. */
const body = (mat: SurfKey, material: BuildOpts['material']): BuildOpts => ({ mat, material, noCollide: true });

const Y = new THREE.Vector3(0, 1, 0);

/** A place on the map to build at, turned `yaw` about it. Pieces are given in its own metres: x across, y up, z towards its front. */
export class Kit {
  readonly #turn: THREE.Quaternion;
  constructor(readonly b: LevelBuilder, readonly x: number, readonly y: number, readonly z: number, readonly yaw = 0, readonly scale = 1) {
    this.#turn = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  }

  /** `geometry` at a place in the kit's frame, with its own turn (`rx`, `ry`, `rz`) first. */
  put(geometry: THREE.BufferGeometry, x: number, y: number, z: number, look: Look, rx = 0, ry = 0, rz = 0): void {
    const at = new THREE.Vector3(x, y, z).multiplyScalar(this.scale).applyQuaternion(this.#turn);
    const turn = this.#turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
    if (this.scale !== 1) geometry.scale(this.scale, this.scale, this.scale);
    this.b.mesh(geometry, [this.x + at.x, this.y + at.y, this.z + at.z], { ...look, rotation: new THREE.Euler().setFromQuaternion(turn) });
  }
  /** A box standing on `y`. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, look: Look, rx = 0, ry = 0, rz = 0): void {
    this.put(boxGeo(w, h, d), x, y + h / 2, z, look, rx, ry, rz);
  }
  /** A round bar or drum along `axis`, by its middle. */
  bar(x: number, y: number, z: number, r: number, length: number, axis: 'x' | 'y' | 'z', look: Look, segments = 10): void {
    this.put(cylGeo(r, length, segments, axis), x, y, z, look);
  }
  ball(x: number, y: number, z: number, r: number, look: Look, segments = 10): void { this.put(sphereGeo(r, segments), x, y, z, look); }
  ringed(x: number, y: number, z: number, r: number, tube: number, look: Look, rx = 0, ry = 0, segments = 18): void { this.put(torusGeo(r, tube, 6, segments), x, y, z, look, rx, ry); }
  cone(x: number, y: number, z: number, r: number, h: number, look: Look, segments = 8, rx = 0, rz = 0): void { this.put(coneGeo(r, h, segments), x, y + h / 2, z, look, rx, 0, rz); }
  /** What stops a body and a bullet: a box standing on `y`. Colliders are square to the map, so turn a solid kit by quarters. */
  solid(x: number, y: number, z: number, w: number, h: number, d: number, opts: BuildOpts = {}): void {
    const s = this.scale, across = Math.abs(Math.sin(this.yaw)) > 0.7, at = new THREE.Vector3(x, y, z).multiplyScalar(s).applyQuaternion(this.#turn);
    this.b.collider(this.x + at.x, this.y + at.y, this.z + at.z, (across ? d : w) * s, h * s, (across ? w : d) * s, opts);
  }
}

// ---------------------------------------------------------------- pixels

/** Letters and signs five pixels high, for lettering made of blocks. */
const FONT: Readonly<Record<string, string>> = {
  A: '.#.|#.#|###|#.#|#.#', B: '##.|#.#|##.|#.#|##.', C: '.##|#..|#..|#..|.##', D: '##.|#.#|#.#|#.#|##.', E: '###|#..|##.|#..|###', F: '###|#..|##.|#..|#..',
  G: '.##|#..|#.#|#.#|.##', H: '#.#|#.#|###|#.#|#.#', I: '###|.#.|.#.|.#.|###', J: '..#|..#|..#|#.#|.#.', K: '#.#|#.#|##.|#.#|#.#', L: '#..|#..|#..|#..|###',
  M: '#...#|##.##|#.#.#|#...#|#...#', N: '#..#|##.#|#.##|#..#|#..#', O: '.#.|#.#|#.#|#.#|.#.', P: '##.|#.#|##.|#..|#..', Q: '.#.|#.#|#.#|.#.|..#', R: '##.|#.#|##.|#.#|#.#',
  S: '.##|#..|.#.|..#|##.', T: '###|.#.|.#.|.#.|.#.', U: '#.#|#.#|#.#|#.#|###', V: '#.#|#.#|#.#|#.#|.#.', W: '#...#|#...#|#.#.#|##.##|#...#', X: '#.#|#.#|.#.|#.#|#.#',
  Y: '#.#|#.#|.#.|.#.|.#.', Z: '###|..#|.#.|#..|###', 0: '###|#.#|#.#|#.#|###', 1: '.#.|##.|.#.|.#.|###', 2: '##.|..#|.#.|#..|###', 3: '##.|..#|.#.|..#|##.', 4: '#.#|#.#|###|..#|..#',
  5: '###|#..|##.|..#|##.', 6: '.##|#..|###|#.#|###', 7: '###|..#|..#|.#.|.#.', 8: '###|#.#|###|#.#|###', 9: '###|#.#|###|..#|##.', '?': '##.|..#|.#.|...|.#.', '!': '#|#|#|.|#', '-': '...|...|###|...|...',
  '.': '.|.|.|.|#', ':': '.|#|.|#|.', '>': '#..|.#.|..#|.#.|#..', '/': '..#|..#|.#.|#..|#..', ' ': '..|..|..|..|..',
};

/** Pixel art, a letter to a colour (`INK`), rows top to bottom. */
export const SPRITES = {
  invader: ['..g.....g..', '...g...g...', '..ggggggg..', '.gg.ggg.gg.', 'ggggggggggg', 'g.ggggggg.g', 'g.g.....g.g', '...gg.gg...'],
  heart: ['.rr.rr.', 'rrwrrrr', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  skull: ['.bbbbb.', 'bbbbbbb', 'b..b..b', 'b..b..b', 'bbb.bbb', '.bbbbb.', '.b.b.b.'],
  coin: ['..yyy..', '.yywyy.', 'yywyyyy', 'yywyyyy', 'yywyyyy', '.yyyyy.', '..yyy..'],
  ghost: ['..vvvv..', '.vvvvvv.', 'vwwvvwwv', 'vwmvvwmv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'v.vv.vv.'],
  sword: ['......cw', '.....cwc', '....cwc.', 'y..cwc..', '.ycwc...', '..yc....', '.w.yy...', 'w...y...'],
  star: ['...y...', '...y...', 'yyyyyyy', '.yywyy.', '.yyyyy.', '.yy.yy.', 'yy...yy'],
  arrow: ['...c...', '..ccc..', '.ccccc.', 'ccccccc', '..ccc..', '..ccc..', '..ccc..'],
} as const satisfies Record<string, readonly string[]>;
const INK: Readonly<Record<string, SurfKey>> = { g: 'slime', r: 'hot', w: 'cloud', b: 'bone', y: 'accent', v: 'violet', m: 'midnight', c: 'cyan', p: 'magenta', k: 'dark' };

/** Rows of pixels as blocks, runs of one colour in one box: middle of the picture at `(x, y)`, its back on `z`. */
export function pixels(kit: Kit, rows: readonly string[], x: number, y: number, z: number, size: number, look: (mat: SurfKey) => Look = neon, only?: SurfKey, depth = size * 0.6): void {
  const wide = Math.max(...rows.map(r => r.length));
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length;) {
      const ink = row[i]!;
      let n = 1;
      while (row[i + n] === ink) n++;
      const mat = ink === '#' ? only : INK[ink];
      if (mat) kit.box(x + (i + n / 2 - wide / 2) * size, y + (rows.length / 2 - j - 1) * size, z + depth / 2, n * size * 0.96, size * 0.96, depth, look(mat));
      i += n;
    }
  });
}
/** Block lettering, five pixels high: the line's middle at `(x, y)`. */
export function lettering(kit: Kit, text: string, x: number, y: number, z: number, size: number, mat: SurfKey, look: (mat: SurfKey) => Look = neon): void {
  const rows = ['', '', '', '', ''];
  for (const char of text.toUpperCase()) (FONT[char] ?? FONT['?']!).split('|').forEach((row, j) => { rows[j] += `${row}.`; });
  pixels(kit, rows.map(r => r.slice(0, -1)), x, y, z, size, look, mat);
}
/** How wide a line of `lettering` comes out. */
export const letteringWidth = (text: string, size: number): number =>
  size * ([...text.toUpperCase()].reduce((n, c) => n + (FONT[c] ?? FONT['?']!).split('|')[0]!.length + 1, 0) - 1);

// ---------------------------------------------------------------- gamer

/** An arcade cabinet, two metres tall at scale 1, its screen towards the front. */
export function cabinet(kit: Kit, colour: SurfKey, glow: SurfKey, solid = false): void {
  const shell = kit.scale > 1.5 ? body(colour, 'painted-metal') : metal(colour);
  kit.box(0, 0, -0.08, 0.86, 1.9, 0.62, shell);
  kit.box(0, 0.86, 0.34, 0.86, 0.12, 0.42, shell, 0.16);
  kit.box(0, 0, 0.22, 0.78, 0.84, 0.18, metal('midnight'));
  kit.box(0, 1.62, 0.26, 0.86, 0.3, 0.3, shell);
  kit.box(0, 1.65, 0.42, 0.78, 0.24, 0.03, neon(glow));
  kit.box(0, 1.03, 0.24, 0.7, 0.55, 0.04, screen('cyan'), -0.14);
  for (const x of [-0.44, 0.44]) kit.box(x, 0, 0.02, 0.04, 1.94, 0.9, metal('midnight'));
  kit.bar(-0.2, 1.06, 0.36, 0.018, 0.16, 'y', steel, 6); kit.ball(-0.2, 1.15, 0.36, 0.045, plastic('hot'), 8);
  for (const [i, mat] of (['accent', 'slime', 'magenta'] as const).entries()) kit.bar(0.08 + i * 0.1, 0.99, 0.36, 0.035, 0.03, 'y', plastic(mat), 8);
  if (solid) kit.solid(0, 0, 0.05, 0.94, 1.94, 0.95);
}
/** A game pad lying flat, `4` m wide at scale 1: a place to run over. */
export function gamepad(kit: Kit, shell: SurfKey = 'plum', solid = false): void {
  const skin = body(shell, 'plastic');
  kit.box(0, 0, 0, 3.2, 0.7, 1.9, skin);
  for (const s of [-1, 1]) { kit.bar(s * 1.6, 0.35, 0.05, 0.98, 0.7, 'y', skin, 20); kit.bar(s * 1.85, 0.3, 0.95, 0.5, 0.6, 'y', skin, 16); }
  kit.box(-1.6, 0.7, 0, 1.1, 0.12, 0.34, plastic('dark')); kit.box(-1.6, 0.7, 0, 0.34, 0.13, 1.1, plastic('dark'));
  for (const [x, z, mat] of [[1.6, -0.42, 'slime'], [1.6, 0.42, 'hot'], [1.18, 0, 'cyan'], [2.02, 0, 'accent']] as const) kit.bar(x, 0.76, z, 0.2, 0.12, 'y', neon(mat), 14);
  for (const s of [-1, 1]) { kit.bar(s * 0.55, 0.84, 0.6, 0.12, 0.28, 'y', plastic('dark'), 10); kit.bar(s * 0.55, 1, 0.6, 0.27, 0.1, 'y', plastic('dark'), 16); }
  if (solid) { kit.solid(0, 0, 0.1, 5, 0.7, 1.9); }
}
/** A block of a platform game: brick, or a glowing question. */
export function questionBlock(b: LevelBuilder, x: number, y: number, z: number, size: number, solid = true): void {
  const kit = new Kit(b, x, y, z);
  if (solid) b.box(x, y, z, size, size, size, { mat: 'accent', material: 'plastic' });
  else kit.box(0, 0, 0, size, size, size, body('accent', 'plastic'));
  const rows = ['##.', '..#', '.#.', '...', '.#.'];
  for (let i = 0; i < 4; i++) pixels(new Kit(b, x, y + size / 2, z, i * Math.PI / 2), rows, 0, 0.02, size / 2 - 0.02, size * 0.13, neon, 'cloud', 0.05);
  for (const s of [-1, 1]) for (const t of [-1, 1]) kit.box(s * size * 0.42, size * (0.5 + t * 0.42) - 0.05, 0, 0.09, 0.09, size + 0.04, metal('wood'));
}
/** Neon round a rectangle on a wall that faces the kit's front: a tube's middle runs on its edges. */
export function neonFrame(kit: Kit, x: number, y: number, z: number, w: number, h: number, mat: SurfKey, thick = 0.09): void {
  const look = neon(mat);
  for (const s of [-1, 1]) { kit.box(x, y + (s + 1) / 2 * h - thick / 2, z, w + thick, thick, thick, look); kit.box(x + s * w / 2, y, z, thick, h, thick, look); }
}
/** A coin on edge, turning. */
export function spinningCoin(b: LevelBuilder, x: number, y: number, z: number, r: number, speed = 1.4): void {
  const geometry = cylGeo(r, r * 0.18, 24, 'z'), mesh = b.mesh(geometry, [x, y, z], { mat: 'accent', material: 'plastic', noCollide: true, separate: true, moving: true, ...shine(3, 0) });
  b.level.animated.push({ mesh, update: time => { mesh.rotation.y = time * speed; mesh.position.y = y + Math.sin(time * 1.6 + x) * 0.18; } });
}

// ---------------------------------------------------------------- military

/** Sandbags laid as a wall along the kit's x, `rows` high (0.24 m each). */
export function sandbags(kit: Kit, length: number, rows: number, solid = true): void {
  const n = Math.max(1, Math.round(length / 0.62)), step = length / n;
  for (let row = 0; row < rows; row++) {
    const odd = row % 2;
    for (let i = 0; i < n - odd; i++) {
      const bag = sphereGeo(0.5, 6);
      bag.scale(step * 1.08, 0.3, 0.62);
      kit.put(bag, -length / 2 + (i + 0.5 + odd / 2) * step, 0.13 + row * 0.24, 0, small({ mat: 'khaki', material: 'fabric' }), 0, (i * 7 + row * 3) % 5 * 0.05 - 0.1);
    }
  }
  if (solid) kit.solid(0, 0, 0, length, rows * 0.24 + 0.04, 0.6, { material: 'sand' });
}
/** A wooden ammunition crate with stencilled bands. */
export function ammoCrate(b: LevelBuilder, x: number, y: number, z: number, w: number, h: number, d: number): void {
  b.box(x, y, z, w, h, d, { mat: 'olive', material: 'painted-wood' });
  const kit = new Kit(b, x, y, z);
  for (const s of [-0.36, 0.36]) { kit.box(s * w, -0.005, 0, 0.09, h + 0.02, d + 0.05, metal('dark')); }
  kit.box(0, h * 0.42, d / 2 + 0.005, w * 0.36, h * 0.16, 0.02, metal('accent'));
}
/** A tank, 6 m of it, its gun towards the kit's front. */
export function tank(kit: Kit, solid = true, paint: SurfKey = 'olive'): void {
  const hull = body(paint, 'painted-metal');
  kit.box(0, 0.5, 0, 2.5, 0.85, 5.6, hull);
  kit.box(0, 1.05, 2.6, 2.4, 0.5, 1.1, hull, 0.5);
  for (const s of [-1, 1]) {
    kit.box(s * 1.42, 0.08, 0, 0.62, 0.98, 6, body('dark', 'painted-metal'));
    for (let i = 0; i < 6; i++) kit.bar(s * 1.75, 0.5, -2.45 + i * 0.98, 0.42, 0.1, 'x', steel, 12);
    kit.box(s * 1.42, 1.06, -0.1, 0.78, 0.08, 5.7, metal(paint));
  }
  kit.box(0, 1.35, -0.3, 2, 0.72, 2.6, hull); kit.box(0, 1.35, 1.1, 1.3, 0.6, 0.6, hull);
  kit.bar(0, 1.7, 3.1, 0.13, 3.8, 'z', metal(paint), 10); kit.bar(0, 1.7, 5, 0.2, 0.5, 'z', metal('dark'), 10);
  kit.bar(-0.45, 2.15, -0.5, 0.4, 0.2, 'y', metal(paint), 14); kit.bar(0.75, 2.9, -1.2, 0.02, 1.8, 'y', steel, 5);
  kit.box(1.02, 1.55, -0.3, 0.02, 0.4, 0.4, metal('cloud')); kit.box(-1.02, 1.55, -0.3, 0.02, 0.4, 0.4, metal('cloud'));
  if (solid) { kit.solid(0, 0, 0, 3.4, 1.35, 6); kit.solid(0, 1.35, -0.15, 2, 0.72, 2.9); }
}
/** Camouflage net on four poles over a rectangle: patches at two heights, open underneath. */
export function camoNet(kit: Kit, w: number, d: number, h: number): void {
  const nx = Math.max(2, Math.round(w / 1.7)), nz = Math.max(2, Math.round(d / 1.7));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const at = (i * 5 + j * 3) % 7, sag = 0.5 * Math.sin((i + 0.5) / nx * Math.PI) * Math.sin((j + 0.5) / nz * Math.PI);
    if (at === 6) continue;
    kit.box(-w / 2 + (i + 0.5) * w / nx, h - sag, -d / 2 + (j + 0.5) * d / nz, w / nx * 1.12, 0.04, d / nz * 1.12, small({ mat: at % 3 === 0 ? 'khaki' : at % 3 === 1 ? 'olive' : 'foliage', material: 'fabric' }), (at - 3) * 0.05, at * 0.4, (at - 2) * 0.04);
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) kit.bar(s * w / 2, h / 2, t * d / 2, 0.06, h, 'y', metal('olive'), 6);
}
/** Coils of razor wire along the kit's x. */
export function razorWire(kit: Kit, length: number, y = 0, r = 0.42): void {
  for (let i = 0; i <= length / 0.5; i++) kit.put(torusGeo(r, 0.018, 3, 9), -length / 2 + i * 0.5, y + r, 0, steel, 0, Math.PI / 2 + (i % 2 ? 0.45 : -0.45));
}
/** A radar dish that turns, on a mast `h` high. */
export function radar(b: LevelBuilder, x: number, y: number, z: number, h: number, r = 1.8): void {
  const kit = new Kit(b, x, y, z);
  kit.bar(0, h / 2, 0, 0.16, h, 'y', metal('olive'), 8);
  const dish = sphereGeo(r, 14);
  dish.scale(1, 0.72, 0.28);
  const mesh = b.mesh(dish, [x, y + h + r * 0.4, z], { mat: 'metal', material: 'painted-metal', noCollide: true, separate: true, moving: true });
  b.level.animated.push({ mesh, update: time => { mesh.rotation.y = time * 0.7; } });
}
/** A missile standing on its fins, or lying if the kit is told so by `lie`. */
export function missile(kit: Kit, length: number, r: number, lie = false): void {
  const skin = body('cloud', 'painted-metal'), nose = metal('hot');
  const tip = coneGeo(r, r * 3, 14);
  if (lie) {
    kit.bar(0, r, 0, r, length, 'z', skin, 16); kit.put(tip.rotateX(Math.PI / 2), 0, r, length / 2 + r * 1.5, nose);
    for (let i = 0; i < 4; i++) kit.box(0, r - 0.04, -length / 2 + 0.4, r * 4.4, 0.08, 0.9, nose, 0, 0, i * Math.PI / 4);
  } else {
    kit.bar(0, length / 2, 0, r, length, 'y', skin, 16); kit.put(tip, 0, length + r * 1.5, 0, nose);
    for (let i = 0; i < 2; i++) kit.box(0, 0, 0, r * 4.4, r * 2.6, 0.1, nose, 0, i * Math.PI / 2);
  }
}
/** Warning stripes along a bar on the kit's front face. */
export function hazard(kit: Kit, x: number, y: number, z: number, w: number, h: number): void {
  kit.box(x, y, z, w, h, 0.03, metal('accent'));
  const n = Math.max(1, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) kit.box(x - w / 2 + (i + 0.5) * w / n, y, z + 0.012, w / n * 0.42, h, 0.03, metal('dark'), 0, 0, -0.35);
}

// ---------------------------------------------------------------- horror

/** A headstone, one of four shapes; `lean` tips it. */
export function gravestone(kit: Kit, shape: number, solid = false, lean = 0): void {
  const rock = stone(shape % 2 ? 'stone' : 'blockAlt'), dark = stone('blockDeep');
  kit.box(0, 0, 0, 0.95, 0.16, 0.5, dark);
  if (shape % 4 === 0) { kit.box(0, 0.16, 0, 0.72, 0.62, 0.17, rock, lean); kit.bar(0, 0.78, 0, 0.36, 0.17, 'z', rock, 16); }
  else if (shape % 4 === 1) { kit.box(0, 0.16, 0, 0.2, 1.24, 0.18, rock, lean); kit.box(0, 0.86, 0, 0.74, 0.2, 0.18, rock, lean); }
  else if (shape % 4 === 2) { kit.box(0, 0.16, 0, 0.66, 0.92, 0.2, rock, lean, 0, 0.05); kit.box(0, 1.06, 0, 0.8, 0.12, 0.28, dark, lean); }
  else { kit.box(0, 0.16, 0, 0.42, 0.4, 0.42, dark); kit.put(coneGeo(0.3, 1.5, 4), 0, 1.3, 0, rock, 0, Math.PI / 4); }
  if (solid) kit.solid(0, 0, 0, 0.9, 1.1, 0.45, { material: 'concrete' });
}
/** Railings with spear heads along the kit's x. */
export function ironFence(kit: Kit, length: number, h = 1.9, solid = true): void {
  const n = Math.round(length / 0.28);
  for (let i = 0; i <= n; i++) {
    const x = -length / 2 + i * length / n, tall = i % 8 === 0;
    kit.box(x, 0, 0, tall ? 0.11 : 0.04, tall ? h + 0.12 : h, tall ? 0.11 : 0.04, metal('dark'));
    kit.put(coneGeo(tall ? 0.1 : 0.05, tall ? 0.34 : 0.2, 4), x, (tall ? h + 0.12 : h) + 0.1, 0, metal('dark'));
  }
  for (const y of [0.22, h - 0.3]) kit.box(0, y, 0, length, 0.05, 0.05, metal('dark'));
  if (solid) kit.solid(0, 0, 0, length, h, 0.14, { material: 'painted-metal', noShoot: true });
}
/** A dead tree of forked limbs, `h` high. */
export function deadTree(kit: Kit, h: number, seed: number, solid = false): void {
  let s = seed * 7919 + 13;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const bark = small({ mat: 'dark', material: 'bark' });
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, length: number, r: number, depth: number): void => {
    const to = from.clone().addScaledVector(dir, length), geometry = new THREE.CylinderGeometry(r * 0.62, r, length * 1.04, 6);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir)), mid = from.clone().add(to).multiplyScalar(0.5);
    kit.put(geometry, mid.x, mid.y, mid.z, bark, e.x, e.y, e.z);
    if (depth === 0) return;
    for (let i = 0; i < (depth === 3 ? 3 : 2); i++) {
      const next = dir.clone().add(new THREE.Vector3(rnd() * 2 - 1, rnd() * 0.7 - 0.1, rnd() * 2 - 1).multiplyScalar(0.95)).normalize();
      limb(to, next, length * (0.56 + rnd() * 0.2), r * 0.6, depth - 1);
    }
  };
  limb(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(rnd() * 0.2 - 0.1, 1, rnd() * 0.2 - 0.1).normalize(), h * 0.42, h * 0.05, 3);
  if (solid) kit.solid(0, 0, 0, h * 0.09, h * 0.45, h * 0.09, { material: 'bark', noNav: true });
}
/** A carved pumpkin, lit from inside, its face to the front. */
export function pumpkin(kit: Kit, r: number): void {
  for (let i = 0; i < 6; i++) { const lobe = sphereGeo(r * 0.62, 8); lobe.scale(1, 1.25, 1); const a = i * Math.PI / 3; kit.put(lobe, Math.cos(a) * r * 0.42, r * 0.74, Math.sin(a) * r * 0.42, small({ mat: 'roof', material: 'plastic' })); }
  kit.bar(0, r * 1.6, 0, r * 0.12, r * 0.4, 'y', small({ mat: 'foliage', material: 'bark' }), 6);
  for (const s of [-1, 1]) kit.put(coneGeo(r * 0.2, r * 0.34, 3), s * r * 0.36, r * 0.98, r * 0.95, lamp('accent'), 0.1);
  kit.box(0, r * 0.4, r * 0.96, r * 0.9, r * 0.17, 0.06, lamp('accent'));
}
/** Candles of a few heights in a huddle. */
export function candles(kit: Kit, n: number, spread: number): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = spread * Math.sqrt((i + 0.4) / n), h = 0.14 + (i * 5 % 4) * 0.09;
    kit.bar(Math.cos(a) * r, h / 2, Math.sin(a) * r, 0.045, h, 'y', small({ mat: 'bone', material: 'plaster' }), 7);
    kit.put(coneGeo(0.03, 0.12, 5), Math.cos(a) * r, h + 0.07, Math.sin(a) * r, lamp('accent'));
  }
}
/** A pointed window, lit behind its bars, flat on a wall that faces the front: `w` wide, `h` to the point. */
export function gothicWindow(kit: Kit, x: number, y: number, z: number, w: number, h: number, glow: SurfKey | null = 'accent'): void {
  const pane = glow ? small({ mat: glow, material: 'plastic', ...shine(4, 30) }) : small({ mat: 'dark', material: 'glass' }), frame = stone('blockDeep'), straight = h - w * 0.8;
  kit.box(x, y, z, w, straight, 0.05, pane);
  const point = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w * 0.32, w * 0.45), new THREE.Vector2(0, w * 0.8), new THREE.Vector2(-w * 0.32, w * 0.45)]);
  kit.put(new THREE.ShapeGeometry(point), x, y + straight, z + 0.025, pane);
  for (const s of [-1, 1]) {
    kit.box(x + s * w / 2, y - 0.1, z + 0.02, 0.13, straight + 0.1, 0.16, frame);
    const slope = Math.atan2(w * 0.8, w / 2);
    kit.box(x + s * w / 4, y + straight + w * 0.4 - 0.06, z + 0.02, Math.hypot(w / 2, w * 0.8) + 0.1, 0.13, 0.16, frame, 0, 0, -s * slope);
  }
  kit.box(x, y, z + 0.04, 0.05, h - 0.12, 0.05, metal('dark'));
  for (let i = 1; i < straight / 0.8; i++) kit.box(x, y + i * 0.8, z + 0.04, w, 0.05, 0.05, metal('dark'));
  kit.box(x, y - 0.18, z + 0.08, w + 0.4, 0.14, 0.26, frame);
}
/** A tentacle out of the ground that sways: `h` high, curling to the kit's front. */
export function tentacle(b: LevelBuilder, x: number, y: number, z: number, h: number, yaw: number, mat: SurfKey = 'plum'): void {
  // One bent tube (and its cups) that leans about its foot: a chain of links would be a draw each.
  const n = 14, body: THREE.BufferGeometry[] = [], cups: THREE.BufferGeometry[] = [], at = new THREE.Vector3(), dir = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const t = i / n, r = h * 0.075 * (1 - t * 0.9), length = h / n;
    const bend = 0.07 + 0.42 * t * t, twist = Math.sin(i * 0.9 + x) * 0.09;
    dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), bend).applyAxisAngle(new THREE.Vector3(0, 0, 1), twist).normalize(); q.setFromUnitVectors(Y, dir);
    body.push(new THREE.CylinderGeometry(r * 0.9, r, length * 1.2, 8).applyQuaternion(q).translate(at.x + dir.x * length / 2, at.y + dir.y * length / 2, at.z + dir.z * length / 2));
    if (i > 2) cups.push(new THREE.SphereGeometry(r * 0.4, 6, 4).translate(0, 0, r * 0.9).applyQuaternion(q).translate(at.x + dir.x * length / 2, at.y + dir.y * length / 2, at.z + dir.z * length / 2));
    at.addScaledVector(dir, length);
  }
  for (const [parts, look] of [[body, mat], [cups, 'bone']] as const) {
    const mesh = b.mesh(merged(parts), [x, y, z], { mat: look, material: 'plastic', noCollide: true, separate: true, moving: true });
    mesh.rotation.order = 'YXZ';
    b.level.animated.push({ mesh, update: time => { mesh.rotation.set(0.07 * Math.sin(time * 1.1 + x), yaw + 0.12 * Math.sin(time * 0.6 + z), 0.08 * Math.sin(time * 0.8 + z)); } });
  }
}
/** An eye that opens on a wall or in the sky, looking at the front. */
export function giantEye(kit: Kit, x: number, y: number, z: number, r: number, iris: SurfKey = 'slime'): void {
  const white = sphereGeo(r, 18); white.scale(1.35, 0.8, 0.42);
  kit.put(white, x, y, z, small({ mat: 'bone', material: 'plastic' }));
  const disc = sphereGeo(r * 0.52, 16); disc.scale(1, 1, 0.3);
  kit.put(disc, x, y, z + r * 0.36, neon(iris));
  const slit = sphereGeo(r * 0.3, 10); slit.scale(0.42, 1.35, 0.3);
  kit.put(slit, x, y, z + r * 0.49, small({ mat: 'midnight', material: 'plastic' }));
  for (const s of [-1, 1]) { const lid = torusGeo(r * 1.02, r * 0.13, 6, 24); lid.scale(1.32, 0.8, 1); if (s > 0) kit.put(lid, x, y, z + r * 0.1, small({ mat: 'crimson', material: 'plastic' })); }
}
/** A coffin, its foot to the front; `open` slides the lid off. */
export function coffin(kit: Kit, open = false, solid = true): void {
  const outline = new THREE.Shape([[-0.28, 1], [0.28, 1], [0.44, 0.45], [0.26, -1], [-0.26, -1], [-0.44, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wood = small({ mat: 'wood', material: 'painted-wood' });
  kit.put(new THREE.ExtrudeGeometry(outline, { depth: 0.42, bevelEnabled: false }).rotateX(-Math.PI / 2), 0, 0, 0, wood);
  kit.put(new THREE.ExtrudeGeometry(outline, { depth: 0.09, bevelEnabled: false }).rotateX(-Math.PI / 2), open ? 0.4 : 0, 0.42, open ? 0.12 : 0, wood, 0, open ? 0.5 : 0);
  kit.box(open ? 0.4 : 0, 0.51, open ? -0.3 : -0.35, 0.08, 0.03, 0.6, metal('accent')); kit.box(open ? 0.4 : 0, 0.51, open ? -0.36 : -0.45, 0.34, 0.03, 0.08, metal('accent'));
  if (solid) kit.solid(0, 0, 0, 0.9, 0.52, 2);
}

// ---------------------------------------------------------------- the glitch

/** What each world's rifts and breaks glow in. */
export const RIFT: Readonly<Record<WorldStyle, readonly [SurfKey, SurfKey]>> = { gamer: ['cyan', 'magenta'], military: ['accent', 'hot'], horror: ['slime', 'violet'] };

/** Blocks torn out of the world, drifting: `n` cubes in a cloud of `spread`, in a style's colours. Moves as one or a few pieces. */
export function shards(b: LevelBuilder, x: number, y: number, z: number, spread: number, n: number, style: WorldStyle, seed: number): void {
  let s = seed * 6007 + 71;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const [bright, other] = RIFT[style], dull: SurfKey = style === 'gamer' ? 'plum' : style === 'military' ? 'olive' : 'stone';
  for (const [k, mat] of ([bright, other, dull] as const).entries()) {
    const boxes: THREE.BufferGeometry[] = [];
    for (let i = k; i < n; i += 3) {
      const size = 0.12 + rnd() ** 2 * Math.min(spread * 0.15, 0.55 + spread * 0.04), box = boxGeo(size, size, size), up = rnd() * 2 - 1;
      box.translate((rnd() * 2 - 1) * spread, up * spread * 0.8, (rnd() * 2 - 1) * spread);
      boxes.push(box);
    }
    if (!boxes.length) continue;
    const mesh = b.mesh(merged(boxes), [x, y, z], { mat, material: 'plastic', noCollide: true, separate: true, moving: true, ...(k < 2 ? shine(5, 0) : {}) });
    const phase = seed + k * 2.1;
    b.level.animated.push({ mesh, update: time => {
      mesh.position.y = y + Math.sin(time * 0.5 + phase) * 0.25;
      // A stutter now and then: the frame it lost.
      const beat = Math.sin(time * 1.7 + phase * 3), skip = beat > 0.985 ? 0.35 : 0;
      mesh.position.x = x + skip; mesh.rotation.y = Math.sin(time * 0.13 + phase) * 0.12;
    } });
  }
}
function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Boxes all alike: their arrays laid end to end.
  const count = parts.reduce((n, p) => n + p.getAttribute('position').count, 0), out = new THREE.BufferGeometry(), index: number[] = [];
  for (const name of ['position', 'normal', 'uv'] as const) {
    const size = name === 'uv' ? 2 : 3, array = new Float32Array(count * size);
    let at = 0;
    for (const part of parts) { array.set(part.getAttribute(name).array as Float32Array, at); at += part.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  let base = 0;
  for (const part of parts) { for (const i of part.index!.array) index.push(base + i); base += part.getAttribute('position').count; part.dispose(); }
  out.setIndex(index);
  return out;
}

/**
 * A rift (game/rifts.ts): a torn hoop of blocks with light turning in it, `yaw` the way it lets you out. Only drawn: the map
 * lists its two ends in `Level.rifts`.
 */
export function riftGate(b: LevelBuilder, x: number, y: number, z: number, yaw: number, style: WorldStyle): void {
  const [bright, other] = RIFT[style], kit = new Kit(b, x, y + 1.35, z, yaw);
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2, r = 1.28 + (i * 7 % 5) * 0.05, size = 0.16 + (i * 5 % 4) * 0.055;
    kit.put(boxGeo(size, size, size), Math.cos(a) * r, Math.sin(a) * r * 1.02, (i % 3 - 1) * 0.07, i % 4 === 0 ? metal('dark') : neon(i % 2 ? bright : other), 0, 0, a);
  }
  for (const [k, mat] of ([other, bright] as const).entries()) {
    // Arms of a whirl, thin, one behind the other and turning against it.
    const arms: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
      const r = 0.22 + j * 0.21, a = i / 6 * Math.PI * 2 + j * 0.42;
      arms.push(boxGeo(0.24 - j * 0.012, 0.075, 0.02).rotateZ(a + Math.PI / 2 - 0.5).translate(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const mesh = b.mesh(merged(arms), [x + Math.sin(yaw) * (k * 0.06 - 0.03), y + 1.35, z + Math.cos(yaw) * (k * 0.06 - 0.03)], { mat, material: 'plastic', noCollide: true, separate: true, moving: true, ...shine(9, 0) });
    mesh.rotation.order = 'YXZ';
    b.level.animated.push({ mesh, update: time => { mesh.rotation.set(0, yaw, time * (k ? -1.7 : 1.1)); } });
  }
}

/** The detail builder a map's kits draw their small pieces with; `flush` once it is furnished. */
export const furnish = (b: LevelBuilder): { builder: LevelBuilder; flush(): void } => unbakedDetail(b);
