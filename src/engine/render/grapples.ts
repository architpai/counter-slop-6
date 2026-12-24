import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heroOf, type HeroId } from '../heroes';
import type { World } from '../physics';
import { clamp } from '../util';
import { quietly } from './materials';

/**
 * The characters' grapples (the user's picks from tools/characters/concepts/grapple-viewer.ts): what flies out, the line
 * behind it and what happens where it bites. Looks only: reach, speed and cooldown are `player/grapple.ts`'s, the same
 * for everyone, and every line is at least as thick to other players as the plain rope it replaced. Its sounds are in
 * audio.grapples.ts.
 */

type G = THREE.Object3D;
type At = readonly [number, number, number];
/** Where a throw has got to: seconds since it, how far its hook has bitten (0 to 1), seconds it has held, and the same up to 1. */
interface Beat { t: number; bite: number; hung: number; held: number }
interface Look {
  /** What flies out, facing +x, its point at the origin. Named parts keep moving (`each`); the rest is one mesh. */
  tip: () => G;
  /** The pieces of the line, along x, `gap` apart, and which of them the `i`th is, `share` of the way from the point to the hand (one after the other if left out). */
  links?: (() => G)[]; gap?: number; pick?: (i: number, share: number, beat: Beat) => number;
  /** The cord under or instead of the pieces: colour, radius, and whether it glows. */
  cord: readonly [number, number, boolean?];
  /** Where the line runs off the straight, `s` metres behind the tip. */
  sway?: (s: number, t: number, held: number) => readonly [number, number];
  /** The turn of a piece about the line. */
  roll?: (i: number, t: number) => number;
  /** The pieces turn their flat side to whoever looks. */
  faces?: true;
  /** Bits thrown off the wall when it bites. */
  burst: readonly number[];
  /** It ends up lying flat on the wall. */
  flush?: true;
  /** How far off the wall its point stops (`FLUSH` for what lies flat, else 0), so what grips or stares is not sunk in it. */
  stand?: number;
  each?: (part: (name: string) => G, beat: Beat) => void;
  /** Something that stands at the hand while the line is out, turned to whoever looks. */
  base?: () => G;
}

// ---------------------------------------------------------------- parts

const matte = quietly(() => new THREE.MeshLambertMaterial({ name: 'grapple', vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
const glowing = quietly(() => new THREE.MeshBasicMaterial({ name: 'grapple:glow', vertexColors: true, side: THREE.DoubleSide }));

const put = (geometry: THREE.BufferGeometry, color: number, at: At = [0, 0, 0], turn: At = [0, 0, 0], glow = false): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, glow ? glowing : matte);
  mesh.userData.color = color; mesh.position.set(...at); mesh.rotation.set(...turn);
  return mesh;
};
const box = (w: number, h: number, d: number, c: number, at?: At, turn?: At, glow?: boolean): THREE.Mesh => put(new THREE.BoxGeometry(w, h, d), c, at, turn, glow);
/** A round bar along x. */
const bar = (r: number, l: number, c: number, at?: At, turn?: At, glow?: boolean): THREE.Mesh => put(new THREE.CylinderGeometry(r, r, l, 7).rotateZ(-Math.PI / 2), c, at, turn, glow);
const ball = (r: number, c: number, at?: At, glow?: boolean): THREE.Mesh => put(new THREE.IcosahedronGeometry(r, 1), c, at, undefined, glow);
/** A spike pointing +x. */
const spike = (r: number, l: number, c: number, at?: At, turn?: At, glow?: boolean, sides = 5): THREE.Mesh => put(new THREE.ConeGeometry(r, l, sides).rotateZ(-Math.PI / 2), c, at, turn, glow);
const hoop = (r: number, thick: number, c: number, at?: At, turn?: At, glow?: boolean): THREE.Mesh => put(new THREE.TorusGeometry(r, thick, 5, 14), c, at, turn, glow);
const flat = (points: readonly (readonly [number, number])[], color: number): THREE.Mesh => put(new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p)))), color);
const set = (...parts: G[]): THREE.Group => { const g = new THREE.Group(); if (parts.length) g.add(...parts); return g; };
/** A part that moves on its own. */
const named = (name: string, g: G): THREE.Group => { const part = new THREE.Group(); part.name = name; part.position.copy(g.position); g.position.set(0, 0, 0); return part.add(g); };
/** `n` fingers round the line, each a part that opens (`spread`). */
const fingers = (n: number, x: number, make: () => G): G[] => Array.from({ length: n }, (_, i) => {
  const arm = set(named(`finger${i}`, make())); arm.rotation.x = i / n * Math.PI * 2; arm.position.x = x;
  return arm;
});
const spread = (part: (name: string) => G, n: number, open: number): void => { for (let i = 0; i < n; i++) part(`finger${i}`).rotation.z = open; };
const finger = (c: number, l: number, r: number) => (): G => set(bar(r, l, c, [l / 2 - 0.02, 0.07, 0]), bar(r * 0.8, l * 0.8, c, [l + 0.24 * l - 0.03, 0.07 - 0.25 * l, 0], [0, 0, -0.75]));
/** A picture in blocks, one letter each; it lies across the line's side. */
const grid = (rows: readonly string[], colors: Readonly<Record<string, number>>, s: number): THREE.Group => set(...rows.flatMap((row, y) => [...row].flatMap((c, x) => (
  colors[c] === undefined ? [] : [box(s, s, s, colors[c], [(x - row.length / 2 + 0.5) * s, ((rows.length - 1) / 2 - y) * s, 0], undefined, true)]))));
const feather = (c: number, l: number): THREE.Mesh => flat([[0, 0], [l * 0.25, 0.055], [l * 0.8, 0.05], [l, 0], [l * 0.8, -0.04], [l * 0.25, -0.05]], c);
const around = (n: number, make: (angle: number, i: number) => G): G[] => Array.from({ length: n }, (_, i) => make(i / n * Math.PI * 2, i));

const BONE = 0xe3dac2, GOLD = 0xe0a92e, STEEL = 0x9aa4ad, DARK = 0x23262e, BLUE = 0x4a90ff, CYAN = 0x55d6ff, WHITE = 0xf4f3ea, RED = 0xd9252b, PINK = 0xff7fa8;

// ---------------------------------------------------------------- the picks

const LOOKS: Readonly<Record<HeroId | 'operator', Look>> = {
  // A long spine, a skeleton hand on the end.
  lostking: {
    tip: () => set(box(0.12, 0.15, 0.17, BONE, [-0.2, 0, 0]), ...fingers(4, -0.16, finger(BONE, 0.19, 0.028))),
    links: [() => set(box(0.09, 0.09, 0.1, BONE), box(0.04, 0.16, 0.035, 0xcabf9f, [-0.02, 0.09, 0], [0, 0, 0.5]), box(0.03, 0.03, 0.24, 0xcabf9f))], gap: 0.155,
    cord: [0x6b6350, 0.018], sway: (s, t, h) => [Math.sin(s * 3 - t * 9) * 0.05 * (1 - h * 0.8), 0], burst: [BONE, 0xb9ad8d],
    stand: 0.14, each: (part, b) => spread(part, 4, 0.75 - b.bite * 0.3),
  },
  // A vine; roots spread and flowers open where it lands.
  oldstag: {
    tip: () => set(spike(0.06, 0.2, 0x5c7a34, [-0.1, 0, 0]), named('roots', set(...around(7, (a, i) => set(
      put(new THREE.CylinderGeometry(0.012, 0.032, 0.42, 5).translate(0, 0.21, 0), 0x6b4d2c, [-0.02, 0, 0], [a, 0, 0.1]),
      ball(0.045, i % 2 ? 0xf3a6d0 : 0xffe9a8, [-0.05, Math.cos(a) * 0.36, Math.sin(a) * 0.36], true)))))),
    links: [0x6fae3f, 0x9ccc52, 0x6fae3f].map(c => () => set(bar(0.034, 0.12, 0x5c7a34), flat([[0, 0], [0.07, 0.055], [0.17, 0], [0.07, -0.055]], c).translateY(0.025).rotateZ(0.6))), gap: 0.1, roll: i => i * 2.4,
    cord: [0x5c7a34, 0.024], sway: (s, t) => [Math.sin(s * 5) * 0.05, Math.cos(s * 5) * 0.05 + Math.sin(t * 2 + s) * 0.01], burst: [0x6fae3f, 0x9ccc52, 0x6b4d2c], flush: true,
    each: (part, b) => part('roots').scale.setScalar(Math.max(0.01, b.bite)),
  },
  // The hero's scarf, longer than it should be, tied in a knot.
  seasonone: {
    tip: () => set(ball(0.1, RED, [-0.08, 0, 0]), box(0.26, 0.09, 0.02, RED, [-0.14, 0.15, 0], [0, 0, -0.8]), box(0.26, 0.09, 0.02, 0xb51a20, [-0.14, -0.15, 0], [0, 0, 0.8])),
    links: [RED, RED, RED, RED, RED, WHITE].map(c => () => box(0.138, 0.15, 0.012, c)), gap: 0.13,
    cord: [0xb51a20, 0.014], sway: (s, t, h) => [Math.sin(s * 5 - t * 10) * 0.08 * (1 - h * 0.7), 0], roll: (i, t) => Math.sin(i * 0.35 - t * 7) * 0.7, burst: [RED, WHITE], stand: 0.08,
  },
  // A bronze spear on a steel cable, in up to its barbs.
  dragoon: {
    tip: () => set(spike(0.075, 0.3, 0xc88636, [0.02, 0, 0], undefined, false, 4), bar(0.028, 0.6, 0x5a3d2a, [-0.42, 0, 0]), spike(0.03, 0.17, 0xc88636, [-0.17, 0.08, 0], [0, 0, 2.6]), spike(0.03, 0.17, 0xc88636, [-0.17, -0.08, 0], [0, 0, -2.6]), box(0.05, 0.16, 0.012, BLUE, [-0.62, -0.09, 0])),
    cord: [STEEL, 0.02], sway: (s, t, h) => [Math.sin(s * 9 - t * 30) * 0.025 * Math.max(0, 1 - h * 3), 0], burst: [0xffc56b, STEEL],
  },
  // Links of light; a seal draws itself on the wall.
  paladin: {
    tip: () => set(named('seal', set(hoop(0.34, 0.013, 0xffdf7a, undefined, [0, Math.PI / 2, 0], true), hoop(0.24, 0.01, 0xffdf7a, undefined, [0, Math.PI / 2, 0], true), ...around(8, a => box(0.01, 0.1, 0.016, 0xfff3c4, [0, Math.cos(a) * 0.29, Math.sin(a) * 0.29], [a, 0, 0], true)))), spike(0.06, 0.18, 0xfff3c4, [-0.08, 0, 0], undefined, true, 4)),
    links: [0, 1].map(k => () => put(new THREE.TorusGeometry(0.055, 0.0165, 5, 10).scale(1.5, 1, 1), 0xffd65c, undefined, [k * Math.PI / 2, 0, 0], true)), gap: 0.13,
    cord: [0xffe9a0, 0.007, true], burst: [0xffdf7a, 0xffffff], flush: true,
    each: (part, b) => { const seal = part('seal'); seal.scale.setScalar(Math.max(0.05, b.bite)); seal.rotation.x = b.t * 0.8; },
  },
  // The forearm, on its own rocket.
  markvii: {
    tip: () => set(box(0.26, 0.19, 0.19, 0xd5cebb, [-0.4, 0, 0]), box(0.1, 0.13, 0.14, DARK, [-0.22, 0, 0]), box(0.12, 0.03, 0.2, CYAN, [-0.4, 0.05, 0], undefined, true), ...fingers(4, -0.18, finger(DARK, 0.17, 0.034)),
      named('flame', set(spike(0.07, 0.3, CYAN, [-0.15, 0, 0], [0, 0, Math.PI], true), spike(0.045, 0.38, 0xffffff, [-0.17, 0, 0], [0, 0, Math.PI], true))).translateX(-0.53)),
    cord: [0x59616a, 0.024], burst: [CYAN, STEEL, 0xffffff],
    stand: 0.14, each: (part, b) => { spread(part, 4, 0.7 - b.bite * 0.3); part('flame').scale.set(b.bite ? 0.001 : 0.9 + Math.sin(b.t * 90) * 0.25, 1, 1); },
  },
  // A small black sun, and gold rings turning round the line behind it.
  eclipse: {
    tip: () => set(ball(0.14, 0x050409, [-0.12, 0, 0]), named('corona', put(new THREE.RingGeometry(0.145, 0.195, 28), 0xffd98a, [-0.12, 0, 0], undefined, true)), named('orbit', set(hoop(0.27, 0.012, GOLD, undefined, undefined, true))).translateX(-0.12)),
    links: [() => ball(0.02, 0xffd98a, undefined, true), () => set(hoop(0.1, 0.012, GOLD, undefined, [0, Math.PI / 2 - 0.5, 0], true), ball(0.032, 0x6e7bff, [0, 0.1, 0], true)), () => set(hoop(0.1, 0.012, GOLD, undefined, [0, Math.PI / 2 - 0.5, 0], true), ball(0.032, 0xff9f5c, [0, 0.1, 0], true))], gap: 0.12, pick: i => (i % 3 ? 0 : 1 + i % 2),
    cord: [0x3d3870, 0.014], roll: (i, t) => t * (i % 2 ? 3 : -2.2) + i, burst: [0xffd98a, 0x6e7bff],
    stand: 0.2, each: (part, b) => part('orbit').rotation.set(1.1, 0.3, b.t * 3),
  },
  // Black feathers, nose to tail; they fan open on the wall.
  fallen: {
    tip: () => set(...Array.from({ length: 9 }, (_, i) => { const f = named(`feather${i}`, set(feather([0x34334a, 0x4b5d9c, 0x23222e][i % 3]!, 0.4))), arm = set(f); f.position.z = i * 0.006; arm.rotation.y = -Math.PI / 2; return arm; })),
    links: [0xdfe6ff, 0x34334a, 0x4b5d9c, 0x34334a].map(c => () => feather(c, 0.27).translateX(-0.13)), gap: 0.075, roll: (i, t) => i * 1.9 + t * 1.5,
    cord: [0x4b5d9c, 0.012], sway: (s, t) => [Math.sin(s * 5 - t * 8) * 0.04, Math.cos(s * 6 - t * 7) * 0.04], burst: [0x23222e, 0x4b5d9c, 0xdfe6ff], flush: true,
    each: (part, b) => { for (let i = 0; i < 9; i++) part(`feather${i}`).rotation.z = Math.PI / 2 + (i - 4) * (0.08 + 0.36 * b.bite); },
  },
  // The boss's own health bar. It drains while it hangs, just for show.
  finalboss: {
    tip: () => set(named('skull', grid(['.wwwww.', 'wwwwwww', 'wkkwkkw', 'wkkwkkw', 'wwwkwww', '.wwwww.', '.wkwkw.'], { w: WHITE, k: 0x15131c }, 0.05)).translateX(-0.12)),
    links: [true, false].map(full => () => set(box(0.13, 0.19, 0.03, 0x15131c), ...(full ? [box(0.13, 0.12, 0.05, 0xf01428, undefined, undefined, true)] : []), box(0.13, 0.02, 0.055, GOLD, [0, 0.1, 0]), box(0.13, 0.02, 0.055, GOLD, [0, -0.1, 0]))), gap: 0.128,
    pick: (_i, share, b) => (share < 1 - Math.min(0.85, b.hung / 11) ? 0 : 1), faces: true, stand: 0.16,
    cord: [0x15131c, 0.02], burst: [0xff2d3f, WHITE],
  },
  // The claw out of the prize machine, on a wobbly spring.
  insertcoin: {
    tip: () => set(ball(0.1, 0xd8dde3, [-0.34, 0, 0]), box(0.12, 0.1, 0.1, 0xffc52e, [-0.42, 0, 0]), ...fingers(3, -0.33, () => set(bar(0.022, 0.24, 0xd8dde3, [0.1, 0.05, 0], [0, 0, 0.4]), bar(0.022, 0.2, 0xd8dde3, [0.28, 0.05, 0], [0, 0, -0.5])))),
    links: [STEEL, 0xe4e8ec].map(c => () => hoop(0.045, 0.011, c, undefined, [0, Math.PI / 2 - 0.4, 0])), gap: 0.045,
    cord: [0xffc52e, 0.012], sway: (s, t, h) => [Math.sin(s * 7 - t * 12) * 0.05 * (1 - h * 0.7), 0], burst: [0xffc52e, 0xffe79a],
    stand: 0.1, each: (part, b) => spread(part, 3, 0.55 - b.bite * 0.3),
  },
  // A pixel frog sits at the hand; its tongue is the line.
  handheld: {
    tip: () => set(grid(['.pp.', 'pppp', 'pppp', '.pp.'], { p: PINK }, 0.08).rotateY(Math.PI / 2).translateZ(-0.04)),
    links: [PINK, 0xff96b8].map(c => () => box(0.1, 0.08, 0.08, c, undefined, undefined, true)), gap: 0.1,
    cord: [0xe86a94, 0.03, true], sway: (s, t, h) => [Math.sin(s * 5 - t * 14) * 0.06 * (1 - h), 0], burst: [PINK, 0x7ddb3c], flush: true,
    base: () => grid(['.gg.gg.', 'gkgggkg', 'ggggggg', 'gmmmmmg', '.ggggg.'], { g: 0x7ddb3c, k: 0x142008, m: PINK }, 0.07).translateY(0.07),
  },
  // Issued, not chosen: a folding grapnel on climbing rope, taped at every metre.
  operator: {
    tip: () => set(bar(0.035, 0.3, 0x59616a, [-0.26, 0, 0]), hoop(0.05, 0.014, STEEL, [-0.44, 0, 0]), ...fingers(4, -0.02, () => set(bar(0.02, 0.22, STEEL, [-0.1, 0.06, 0], [0, 0, -0.55]), spike(0.026, 0.13, STEEL, [-0.13, 0.17, 0], [0, 0, 1.1])))),
    links: [() => bar(0.031, 0.086, 0x1d2126), () => bar(0.026, 0.086, 0xffa14d), () => bar(0.026, 0.086, 0xf07a24)], gap: 0.085, pick: i => (i % 12 ? 1 + i % 2 : 0),
    cord: [0xf07a24, 0.022], burst: [STEEL, 0xd9c9a5], each: (part, b) => spread(part, 4, 0.5 - 0.5 * Math.max(Math.min(1, b.t * 4), b.bite)),
  },
};

// ---------------------------------------------------------------- made into meshes, once for all who wear it

interface Skin { look: Look; tip: G; base: G | null; links: { geometry: THREE.BufferGeometry; material: THREE.Material; variant: number }[]; cord: THREE.BufferGeometry }
const skins = new Map<string, Skin>();
const white = new THREE.Color();

/** Everything under `node` as one mesh for each material; named parts below it stay their own, to move. */
function bake(node: G): G {
  const out = new THREE.Group(), pieces = new Map<THREE.Material, THREE.BufferGeometry[]>();
  out.name = node.name; out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
  const walk = (child: G, within: THREE.Matrix4): void => {
    child.updateMatrix();
    const matrix = new THREE.Matrix4().multiplyMatrices(within, child.matrix);
    if (child.name) {
      const part = bake(child);
      // Its parent folded into this one: it hangs from the folded place, and moves within that.
      const mount = new THREE.Group(); within.decompose(mount.position, mount.quaternion, mount.scale);
      mount.add(part); out.add(mount);
      return;
    }
    if (child instanceof THREE.Mesh) {
      const geometry = (child.geometry as THREE.BufferGeometry).index ? (child.geometry as THREE.BufferGeometry).toNonIndexed() : (child.geometry as THREE.BufferGeometry).clone();
      geometry.applyMatrix4(matrix).deleteAttribute('uv');
      white.setHex(child.userData.color as number);
      const colors = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) white.toArray(colors, i);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const material = child.material as THREE.Material, list = pieces.get(material);
      if (list) list.push(geometry); else pieces.set(material, [geometry]);
    }
    for (const next of child.children) walk(next, matrix);
  };
  for (const child of node.children) walk(child, new THREE.Matrix4());
  for (const [material, list] of pieces) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, material);
    mesh.castShadow = material === matte; mesh.receiveShadow = true; mesh.frustumCulled = false;
    out.add(mesh);
  }
  return out;
}

function skinOf(hero: HeroId | null): Skin {
  const id = heroOf(hero)?.id ?? 'operator';
  let skin = skins.get(id);
  if (!skin) {
    const look = LOOKS[id];
    const links = (look.links ?? []).flatMap((make, variant) => bake(set(make())).children.map(child => ({ geometry: (child as THREE.Mesh).geometry, material: (child as THREE.Mesh).material as THREE.Material, variant })));
    const cord = (bake(set(bar(1, 1, look.cord[0], undefined, undefined, look.cord[2]))).children[0] as THREE.Mesh).geometry;
    skins.set(id, skin = { look, tip: bake(look.tip()), base: look.base ? bake(look.base()) : null, links, cord });
  }
  return skin;
}

/** One of each mesh a grapple draws, for the menu's warm-up (fx.ts `fxTemplate`): no match links a program for the first one thrown. */
export function grappleTemplate(): THREE.Mesh[] {
  const geometry = (): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(0.01, 0.01, 0.01); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3)); return g; };
  return [matte, glowing].flatMap(material => {
    const plain = new THREE.Mesh(geometry(), material);
    plain.castShadow = material === matte; plain.receiveShadow = true;
    const many = new THREE.InstancedMesh(geometry(), material, 1); many.setMatrixAt(0, new THREE.Matrix4()); many.receiveShadow = true;
    return [plain, many];
  });
}

// ---------------------------------------------------------------- one player's line

/** The pieces nearest to whoever looks, each drawn; past them one in `SPARSE`, as long as that many. A 75 m line of the closest-set links stays under `MOST`. */
const NEAR = 300, SPARSE = 4, MOST = 680, CORDS = 56;
/** The thinnest a line is to other players: the plain rope's radius before the characters had their own. */
const SEEN = 0.03;
/** How far off the wall's own plane what lies flat on it sits: a map's panels and trims stand a few centimetres proud. */
const FLUSH = 0.07;
/** Where the first piece sits behind the point, and how far the spent line takes to come back. */
const TAIL = 0.42, BACK = 0.2;

const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), end = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), tangent = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), eye = new THREE.Vector3(), fling = new THREE.Vector3();
const turn = new THREE.Quaternion(), toward = new THREE.Quaternion();

/** What a line needs of the game: the wall it bites, whoever looks at it, and the bits it throws. */
export interface GrappleStage {
  world: Pick<World, 'raycast'>;
  camera: THREE.Object3D;
  effects: { particle(p: { kind: 'drop'; pos: THREE.Vector3; vel: THREE.Vector3; hex: number; size: number; life: number; gravity: number; drag: number; glow: boolean }): void };
}

export class GrappleLine {
  readonly root = quietly(() => new THREE.Group());
  #hero: HeroId | null | undefined;
  #look: Look = LOOKS.operator;
  #tip: G | null = null;
  #base: G | null = null;
  #parts = new Map<string, G>();
  #links: { mesh: THREE.InstancedMesh; variant: number }[] = [];
  #cord: THREE.InstancedMesh | null = null;
  /** `out`: thrown or holding. `back`: let go, coming back. */
  #state: 'off' | 'out' | 'back' = 'off';
  #t = 0;
  #hung = 0;
  #bite = 0;
  #backT = 0;
  readonly #hook = new THREE.Vector3();
  readonly #hand = new THREE.Vector3();
  /** From the hook to the wall itself, and which way the tip faces on it. */
  readonly #off = new THREE.Vector3();
  readonly #rest = new THREE.Quaternion();

  /** `own`: seen from the eyes of whoever throws it (a spectator looks out of others'), so what is close to the hand is small. */
  constructor(readonly stage: GrappleStage, scene: THREE.Object3D, public own: boolean) {
    this.root.name = 'grapple'; this.root.visible = false;
    scene.add(this.root);
  }

  get visible(): boolean { return this.root.visible; }
  /** It has bitten, and holds until it is let go. */
  get holds(): boolean { return this.#state === 'out' && this.#hung > 0; }

  /** Whose grapple it is; null the plain operator's. */
  wear(hero: HeroId | null): void {
    if (hero === this.#hero) return;
    this.#clear();
    this.#hero = hero;
    quietly(() => {
      const skin = skinOf(hero);
      this.#look = skin.look;
      this.root.add(this.#tip = skin.tip.clone());
      this.#tip.traverse(node => { if (node.name) this.#parts.set(node.name, node); });
      if (skin.base) this.root.add(this.#base = skin.base.clone());
      const many = (geometry: THREE.BufferGeometry, material: THREE.Material, n: number): THREE.InstancedMesh => {
        const mesh = new THREE.InstancedMesh(geometry, material, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
        this.root.add(mesh);
        return mesh;
      };
      this.#links = skin.links.map(l => ({ mesh: many(l.geometry, l.material, MOST), variant: l.variant }));
      this.#cord = many(skin.cord, skin.look.cord[2] ? glowing : matte, CORDS);
    });
  }

  /** A step with the line out: from `hand` to `hook`, which `held` something or is still on its way. */
  update(dt: number, hand: THREE.Vector3, hook: THREE.Vector3, held: boolean): void {
    if (this.#hero === undefined) this.wear(null);
    if (this.#state !== 'out') { this.#state = 'out'; this.#t = this.#hung = this.#bite = 0; this.#off.set(0, 0, 0); }
    this.#t += dt;
    this.#hand.copy(hand); this.#hook.copy(hook);
    if (held && !this.#hung) this.#land();
    if (held || this.#hung) { this.#hung += Math.max(dt, 1e-4); this.#bite = Math.min(1, this.#hung / 0.16); }
    this.#draw(hook);
  }

  /** A step with nothing out: what was comes back to the hand, and is gone. */
  rest(dt: number, hand: THREE.Vector3): void {
    if (this.#state === 'off') return;
    // Its owner was put somewhere else.
    if (hand.distanceToSquared(this.#hand) > 16) { this.hide(); return; }
    if (this.#state === 'out') { this.#state = 'back'; this.#backT = 0; }
    this.#t += dt; this.#backT += dt;
    const f = this.#backT / BACK;
    if (f >= 1) { this.hide(); return; }
    this.#hand.copy(hand); this.#bite = Math.min(this.#bite, 1 - f);
    this.#draw(a.copy(this.#hook).lerp(hand, f * f));
  }

  hide(): void { this.#state = 'off'; this.root.visible = false; }

  dispose(): void { this.#clear(); this.root.removeFromParent(); }

  #clear(): void {
    this.hide();
    // The geometry is shared by everyone who looks like this; only the places are this line's.
    for (const { mesh } of this.#links) mesh.dispose();
    this.#cord?.dispose();
    this.root.clear(); this.#parts.clear(); this.#links = []; this.#cord = this.#base = this.#tip = null; this.#hero = undefined;
  }

  /** The hook has hold: face the wall if there is one (a ring or a drone hangs free) and throw bits off it. */
  #land(): void {
    const { world, effects } = this.stage;
    dir.subVectors(this.#hook, this.#hand).normalize();
    const wall = world.raycast(a.copy(this.#hook).addScaledVector(dir, -0.5), dir, 1.6, box => !!box.data.noGrapple);
    const near = wall && wall.point.distanceToSquared(this.#hook) < 1 ? wall : null;
    if (near) this.#off.subVectors(near.point, this.#hook).addScaledVector(near.normal, this.#look.stand ?? (this.#look.flush ? FLUSH : 0));
    this.#rest.setFromUnitVectors(X, near && this.#look.flush ? b.copy(near.normal).negate() : dir);
    const from = near ? near.normal : b.copy(dir).negate();
    for (let i = 0; i < 14; i++) {
      fling.set(Math.sin(i * 2.4), Math.cos(i * 1.7), Math.cos(i * 2.4)).multiplyScalar(1.6 + i % 3 * 0.5).addScaledVector(from, 1.5 + i % 4 * 0.7);
      effects.particle({ kind: 'drop', pos: end.copy(this.#hook).add(this.#off), vel: fling, hex: this.#look.burst[i % this.#look.burst.length]!, size: 0.035 + i % 3 * 0.01, life: 0.5 + i % 4 * 0.08, gravity: 9, drag: 1, glow: false });
    }
  }

  /** How big a piece `d` metres from the hand is drawn: full size to others, and small near one's own. */
  #size(d: number): number { if (!this.own) return 1; const f = clamp(d / 7, 0, 1); return 0.26 + 0.74 * f * f * (3 - 2 * f); }

  #draw(hook: THREE.Vector3): void {
    const look = this.#look, tip = this.#tip!, cord = this.#cord!, hand = this.#hand, t = this.#t;
    const beat: Beat = { t, bite: this.#bite, hung: this.#hung, held: Math.min(1, this.#hung / 1.2) };
    end.copy(hook).addScaledVector(this.#off, this.#bite);
    dir.subVectors(end, hand);
    const length = dir.length();
    this.root.visible = length > 0.05;
    if (!this.root.visible) return;
    dir.divideScalar(length);
    side.crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    up.crossVectors(side, dir);
    eye.setFromMatrixPosition(this.stage.camera.matrixWorld);

    // The point: along the line as it flies, then as it landed.
    tip.position.copy(end); tip.scale.setScalar((this.own ? 1.25 : 1.45) * this.#size(length));
    tip.quaternion.setFromUnitVectors(X, dir);
    if (this.#bite) tip.quaternion.slerp(this.#rest, this.#bite);
    const part = (name: string): G => this.#parts.get(name)!;
    look.each?.(part, beat);
    for (const name of ['corona', 'skull']) { const facing = this.#parts.get(name); if (facing) this.#face(facing, eye); }
    if (this.#base) {
      this.#base.position.copy(hand); this.#base.scale.setScalar(this.own ? 0.3 : 1); this.#base.scale.y *= 1 + Math.sin(t * 12) * 0.05;
      a.subVectors(eye, hand); this.#base.rotation.set(0, Math.atan2(a.x, a.z), 0);
    }

    const at = (out: THREE.Vector3, s: number): THREE.Vector3 => {
      out.copy(end).addScaledVector(dir, -s);
      if (look.sway) { const [v, w] = look.sway(s, t, beat.held), ends = Math.min(1, s * 3, Math.max(0, (length - s) * 3)); out.addScaledVector(up, v * ends).addScaledVector(side, w * ends); }
      return out;
    };
    // Where on the line whoever looks is closest to it: the hand, for its owner.
    const focus = clamp(a.subVectors(end, eye).dot(dir), 0, length);
    // The cord, in shorter steps there, where every bend shows.
    const radius = this.own ? look.cord[1] : Math.max(SEEN, look.cord[1]);
    const tail = Math.min(TAIL, length * 0.5), mid = Math.max(focus, tail), toHand = Math.sqrt(length - mid), toTail = Math.sqrt(mid - tail);
    const hands = Math.round(CORDS * toHand / Math.max(1e-6, toHand + toTail));
    at(a, length);
    for (let i = 0; i < CORDS; i++) {
      const s = i < hands ? mid + (toHand * (1 - (i + 1) / hands)) ** 2 : mid - (toTail * (i + 1 - hands) / (CORDS - hands)) ** 2;
      at(b, s);
      const l = a.distanceTo(b), k = radius * this.#size(length - s);
      tangent.subVectors(b, a); if (l > 1e-6) tangent.divideScalar(l); else tangent.copy(dir);
      this.#place(cord, i, a.lerp(b, 0.5), l * 1.04, k, 0, null);
      a.copy(b);
    }
    cord.count = CORDS;
    if (this.#links.length) {
      const gap = look.gap!, counts = this.#links.map(() => 0);
      const variants = look.links!.length, total = Math.max(0, (length - TAIL) / gap);
      const from = Math.floor(clamp((focus - TAIL) / gap - NEAR / 2, 0, Math.max(0, total - NEAR)) / SPARSE) * SPARSE;
      for (let i = 0; ; i++) {
        const far = i < from || i >= from + NEAR + SPARSE;
        if (far && i % SPARSE) continue;
        const s = (i + (far ? SPARSE / 2 : 0.5)) * gap + TAIL;
        if (s > length - 0.02) break;
        at(a, s); at(b, s - 0.03);
        tangent.subVectors(b, a).normalize();
        const k = this.#size(length - s), n = far ? i / SPARSE : i;
        const which = look.pick ? look.pick(n, s / length, beat) : n % variants;
        for (const [j, link] of this.#links.entries()) {
          if (link.variant !== which || counts[j]! >= MOST) continue;
          this.#place(link.mesh, counts[j]!++, a, far ? SPARSE : 1, k, look.roll ? look.roll(i, t) : 0, look.faces ? eye : null);
        }
      }
      this.#links.forEach((link, j) => { link.mesh.count = counts[j]!; this.#sent(link.mesh); });
    }
    this.#sent(cord);
  }

  /** Instance `i` at `pos` along `tangent`, `long` times its length and `k` its size, turned `roll` about it or with its flat side to `to`. */
  #place(mesh: THREE.InstancedMesh, i: number, pos: THREE.Vector3, long: number, k: number, roll: number, to: THREE.Vector3 | null): void {
    if (to) {
      z.subVectors(to, pos); z.addScaledVector(tangent, -z.dot(tangent)); if (z.lengthSq() < 1e-6) z.copy(side); z.normalize();
      y.crossVectors(z, tangent); if (y.y < 0) { y.negate(); z.negate(); }
    } else {
      y.copy(up).addScaledVector(tangent, -up.dot(tangent)).normalize(); z.crossVectors(tangent, y);
      if (roll) { const c = Math.cos(roll), s = Math.sin(roll), yx = y.x, yy = y.y, yz = y.z; y.multiplyScalar(c).addScaledVector(z, s); z.multiplyScalar(c); z.x -= yx * s; z.y -= yy * s; z.z -= yz * s; }
    }
    const e = mesh.instanceMatrix.array, o = i * 16;
    e[o] = tangent.x * long; e[o + 1] = tangent.y * long; e[o + 2] = tangent.z * long; e[o + 3] = 0;
    e[o + 4] = y.x * k; e[o + 5] = y.y * k; e[o + 6] = y.z * k; e[o + 7] = 0;
    e[o + 8] = z.x * k; e[o + 9] = z.y * k; e[o + 10] = z.z * k; e[o + 11] = 0;
    e[o + 12] = pos.x; e[o + 13] = pos.y; e[o + 14] = pos.z; e[o + 15] = 1;
  }

  #sent(mesh: THREE.InstancedMesh): void {
    mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = mesh.count > 0;
  }

  /** Turn a flat part of the tip to whoever looks. */
  #face(node: G, to: THREE.Vector3): void {
    turn.copy(this.#tip!.quaternion); if (node.parent && node.parent !== this.#tip) turn.multiply(node.parent.quaternion);
    a.subVectors(to, end); toward.setFromEuler(new THREE.Euler(-Math.atan2(a.y, Math.hypot(a.x, a.z)), Math.atan2(a.x, a.z), 0, 'YXZ'));
    node.quaternion.copy(turn.invert()).multiply(toward);
  }
}
