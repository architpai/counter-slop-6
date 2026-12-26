// Three grapples for each character, thrown at a wall over and over, to pick one of (the page's words are in here too).
// Looks only: reach, speed and cooldown stay the game's. Built by grapples.mjs.
import * as THREE from 'three';
import { HEROES } from '../../../src/engine/heroes';

type G = THREE.Object3D;
interface Beat { t: number; fly: number; held: number; bite: number; reel: number }
interface Look {
  /** What flies out, facing +x, its point at the origin. */
  tip: () => G;
  /** One piece of the line, along x, and how far apart they sit. */
  link?: (i: number) => G; gap?: number;
  /** A plain cord under or instead of the pieces: colour, radius, and whether it glows. */
  cord?: [number, number, boolean?];
  /** Where the line runs off the straight, `s` metres behind the tip. */
  sway?: (s: number, t: number, held: number) => [number, number];
  /** The turn of a piece about the line. */
  roll?: (i: number, t: number) => number;
  /** Bits thrown off the wall when it bites. */
  burst: number[];
  /** It ends up lying flat on the wall. */
  flush?: true; bits?: 'box' | 'leaf' | 'ring';
  each?: (tip: G, beat: Beat, links: G[]) => void;
}
interface Option { name: string; text: string; sound: string; job: 'small' | 'medium' | 'large'; look: Look }
interface Who { id: string; name: string; best: number; options: [Option, Option, Option] }

// ---------------------------------------------------------------- parts

const mats = new Map<string, THREE.Material>();
const paint = (color: number, glow = false): THREE.Material => {
  const key = `${color}${glow}`;
  let m = mats.get(key);
  if (!m) mats.set(key, m = glow ? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide }));
  return m;
};
type At = [number, number, number];
const put = (g: THREE.BufferGeometry, color: number, at: At = [0, 0, 0], turn: At = [0, 0, 0], glow = false): THREE.Mesh => {
  const m = new THREE.Mesh(g, paint(color, glow)); m.position.set(...at); m.rotation.set(...turn); return m;
};
const box = (w: number, h: number, d: number, c: number, at?: At, turn?: At, glow?: boolean): THREE.Mesh => put(new THREE.BoxGeometry(w, h, d), c, at, turn, glow);
/** A round bar along x. */
const bar = (r: number, l: number, c: number, at?: At, turn?: At, glow?: boolean, r2 = r): THREE.Mesh => put(new THREE.CylinderGeometry(r, r2, l, 8).rotateZ(-Math.PI / 2), c, at, turn, glow);
const ball = (r: number, c: number, at?: At, glow?: boolean): THREE.Mesh => put(new THREE.IcosahedronGeometry(r, 1), c, at, undefined, glow);
/** A spike pointing +x. */
const spike = (r: number, l: number, c: number, at?: At, turn?: At, glow?: boolean, sides = 5): THREE.Mesh => put(new THREE.ConeGeometry(r, l, sides).rotateZ(-Math.PI / 2), c, at, turn, glow);
/** A hoop; lying along the line unless turned. */
const hoop = (r: number, thick: number, c: number, at?: At, turn?: At, glow?: boolean, arc = Math.PI * 2): THREE.Mesh => put(new THREE.TorusGeometry(r, thick, 6, 20, arc), c, at, turn, glow);
const set = (...parts: G[]): THREE.Group => { const g = new THREE.Group(); g.add(...parts); return g; };
const flat = (points: [number, number][], color: number, glow = false): THREE.Mesh => put(new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p)))), color, undefined, undefined, glow);
const named = <T extends G>(name: string, g: T): T => { g.name = name; return g; };
const part = (g: G, name: string): G => g.getObjectByName(name)!;
/** Fingers or prongs round the line; `open` 0 to 1 spreads them. */
const claws = (n: number, make: () => G): THREE.Group => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const arm = set(named('prong', make())); arm.rotation.x = i / n * Math.PI * 2; g.add(arm); } return named('claws', g); };
const spread = (g: G, open: number): void => { part(g, 'claws').children.forEach(arm => { arm.children[0]!.rotation.z = open; }); };
const chain = (r: number, c: number, glow = false) => (i: number): G => set(put(new THREE.TorusGeometry(r, r * 0.3, 5, 10).scale(1.5, 1, 1), c, undefined, [i % 2 * Math.PI / 2, 0, 0], glow));
const grid = (rows: string[], colors: Record<string, number>, s: number, glow = false): THREE.Group => { const g = new THREE.Group(); rows.forEach((row, y) => [...row].forEach((c, x) => { if (colors[c] !== undefined) g.add(box(s, s, s, colors[c]!, [(x - row.length / 2 + 0.5) * s, ((rows.length - 1) / 2 - y) * s, 0], undefined, glow)); })); return g; };
const finger = (c: number, l = 0.17, r = 0.028) => (): G => set(bar(r, l, c, [l / 2 - 0.02, 0, 0]), named('nail', set(bar(r * 0.8, l * 0.8, c, [l * 0.36, 0, 0]))).translateX(l - 0.03).rotateZ(-0.75)).translateY(0.07);
const wings = (c: number, c2 = c): THREE.Group => { const g = new THREE.Group(); for (const s of [1, -1]) { const w = named(s > 0 ? 'wingL' : 'wingR', new THREE.Group()); for (let i = 0; i < 4; i++) w.add(put(new THREE.PlaneGeometry(0.11, 0.3 - i * 0.035), i % 2 ? c : c2, [-i * 0.08, 0, s * (0.17 - i * 0.015)], [Math.PI / 2, 0, s * i * 0.22])); g.add(w); } return g; };
const flap = (g: G, a: number): void => { part(g, 'wingL').rotation.x = -a; part(g, 'wingR').rotation.x = a; };
const leaf = (c: number): THREE.Mesh => flat([[0, 0], [0.07, 0.05], [0.16, 0], [0.07, -0.05]], c);
const feather = (c: number, l = 0.34): THREE.Mesh => flat([[0, 0], [l * 0.25, 0.055], [l * 0.8, 0.05], [l, 0], [l * 0.8, -0.04], [l * 0.25, -0.05]], c);

const BONE = 0xe3dac2, GOLD = 0xe0a92e, STEEL = 0x9aa4ad, DARK = 0x23262e, BLUE = 0x4a90ff, WHITE = 0xf4f3ea;

// ---------------------------------------------------------------- the picks

const CAST: Who[] = [
  { id: 'lostking', name: 'The Lost King', best: 0, options: [
    { name: 'Spine Chain', text: 'A long spine rattles out bone by bone, with a skeleton hand on the end. The hand grabs the wall and holds on.', sound: 'bones rattling', job: 'medium', look: {
      tip: () => { const g = set(box(0.12, 0.15, 0.17, BONE, [-0.2, 0, 0]), claws(4, finger(BONE, 0.19, 0.026))); g.children[1]!.position.x = -0.16; return g; },
      link: () => set(box(0.09, 0.09, 0.1, BONE), box(0.04, 0.16, 0.035, 0xcabf9f, [-0.02, 0.09, 0], [0, 0, 0.5]), box(0.03, 0.03, 0.24, 0xcabf9f)), gap: 0.155, cord: [0x4a4436, 0.018],
      sway: (s, t, h) => [Math.sin(s * 3 - t * 9) * 0.05 * h, 0], burst: [BONE, 0xb9ad8d], each: (g, b) => spread(g, 0.75 - b.bite * 0.95) } },
    { name: 'Crown Toss', text: 'The crown itself, thrown on a gold chain. Its points dig into the wall, and the gems light up.', sound: 'coins and a clang', job: 'small', look: {
      tip: () => { const g = new THREE.Group(); g.add(put(new THREE.CylinderGeometry(0.2, 0.17, 0.13, 10, 1, true).rotateZ(-Math.PI / 2), GOLD, [-0.18, 0, 0])); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(spike(0.05, 0.17, GOLD, [-0.05, Math.cos(a) * 0.19, Math.sin(a) * 0.19], undefined, false, 4), ball(0.026, 0x57b6ff, [-0.17, Math.cos(a) * 0.2, Math.sin(a) * 0.2], true)); } return g; },
      link: chain(0.05, GOLD), gap: 0.12, burst: [GOLD, 0xffe08a], each: (g, b) => { g.rotation.x = b.held ? 0 : b.t * 16; } } },
    { name: 'Grave Cloth', text: 'A torn strip of burial cloth winds out like a snake, then wraps round what it hits. A bone pin holds it.', sound: 'cloth snapping in wind', job: 'medium', look: {
      tip: () => set(bar(0.022, 0.42, BONE, [-0.16, 0, 0], [0, 0, 0.5]), ball(0.05, BONE, [-0.34, -0.1, 0]), hoop(0.12, 0.035, 0x7d2832, [-0.12, 0, 0], [0, Math.PI / 2, 0])),
      link: i => put(new THREE.PlaneGeometry(0.17, 0.17 + (i * 7 % 5) * 0.012), i % 3 ? 0x8c2f3a : 0x6e2430), gap: 0.145,
      sway: (s, t) => [Math.sin(s * 4 - t * 7) * 0.09 * Math.min(1, s), Math.cos(s * 3 - t * 6) * 0.05], roll: (i, t) => Math.sin(i * 0.5 - t * 5) * 0.9, burst: [0x8c2f3a, BONE] } },
  ] },
  { id: 'oldstag', name: 'The Old Stag', best: 0, options: [
    { name: 'Living Vine', text: 'A vine grows out of the palm, sprouting leaves on the way. Where it lands, roots spread over the wall and a few flowers open.', sound: 'wood creaking, leaves', job: 'medium', look: {
      tip: () => { const g = set(spike(0.06, 0.2, 0x5c7a34, [-0.1, 0, 0])); const roots = named('roots', new THREE.Group()); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; roots.add(put(new THREE.CylinderGeometry(0.012, 0.032, 0.42, 5).translate(0, 0.21, 0), 0x6b4d2c, [0, 0, 0], [a, 0, 0.1]), ball(0.045, i % 2 ? 0xf3a6d0 : 0xffe9a8, [-0.04, Math.cos(a) * 0.36, Math.sin(a) * 0.36], true)); } g.add(roots); return g; },
      link: i => set(bar(0.034, 0.12, 0x5c7a34), leaf(i % 3 ? 0x6fae3f : 0x9ccc52).rotateX(i * 2.4).translateY(0.02)), gap: 0.1, sway: (s, t) => [Math.sin(s * 5) * 0.05, Math.cos(s * 5) * 0.05 + Math.sin(t * 2 + s) * 0.01], burst: [0x6fae3f, 0x9ccc52, 0x6b4d2c], bits: 'leaf', flush: true,
      each: (g, b) => part(g, 'roots').scale.setScalar(Math.max(0.01, b.bite)) } },
    { name: 'Antler Hook', text: 'A shed antler tied to braided leather. It spins through the air and its points catch.', sound: 'a whirl, then a thunk', job: 'small', look: {
      tip: () => { const g = new THREE.Group(); for (const s of [1, -1]) { g.add(bar(0.03, 0.34, BONE, [-0.16, s * 0.11, 0], [0, 0, s * 0.55], false, 0.04)); for (let i = 0; i < 3; i++) g.add(spike(0.026, 0.19, BONE, [-0.2 + i * 0.1, s * (0.13 + i * 0.06), 0], [0, 0, s * (0.95 - i * 0.5)])); } g.add(bar(0.05, 0.14, 0x6a4630, [-0.32, 0, 0])); return g; },
      link: i => set(ball(0.045, i % 2 ? 0x7a5236 : 0x553720)), gap: 0.062, sway: s => [Math.sin(s * 24) * 0.014, Math.cos(s * 24) * 0.014], burst: [BONE, 0x6a4630], each: (g, b) => { g.rotation.x = b.held ? 0.3 : b.t * 22; } } },
    { name: 'Ghost Owl', text: 'A pale owl flies out with the line in its feet and holds on, flapping, until you let go.', sound: 'one hoot, soft wings', job: 'large', look: {
      tip: () => set(ball(0.13, 0xbfe9d2, [-0.2, 0, 0], true), ball(0.105, 0xe5fff2, [-0.08, 0.07, 0], true), ball(0.026, DARK, [0.0, 0.09, 0.055]), ball(0.026, DARK, [0.0, 0.09, -0.055]), spike(0.025, 0.07, 0xe9a93a, [0.03, 0.055, 0]), spike(0.03, 0.09, 0xbfe9d2, [-0.1, 0.18, 0.06], [0, 0, 1.4], true), spike(0.03, 0.09, 0xbfe9d2, [-0.1, 0.18, -0.06], [0, 0, 1.4], true), wings(0x8fd9b8, 0xc9f5de).translateX(-0.12)),
      link: i => ball(0.018 + (i % 3) * 0.008, i % 2 ? 0x8fd9b8 : 0xe5fff2, undefined, true), gap: 0.085, cord: [0x6fbf9b, 0.008, true], sway: (s, t) => [Math.sin(s * 6 - t * 4) * 0.03, 0], burst: [0x8fd9b8, 0xe5fff2], each: (g, b) => flap(g, Math.sin(b.t * (b.held ? 13 : 24)) * 0.75) } },
  ] },
  { id: 'seasonone', name: 'Season One', best: 0, options: [
    { name: 'Energy Fist', text: 'A blue fist of pure energy on a crackling beam. It hits with a shock ring, like the last ten seconds of an episode.', sound: 'charge up, boom', job: 'medium', look: {
      tip: () => { const g = set(box(0.2, 0.2, 0.2, 0x8fd0ff, [-0.16, 0, 0], undefined, true)); for (let i = 0; i < 4; i++) g.add(box(0.09, 0.055, 0.07, 0xe8f7ff, [-0.05, 0.075 - i * 0.05, 0.02], undefined, true)); g.add(box(0.12, 0.05, 0.07, 0xe8f7ff, [-0.12, 0.02, 0.12], [0, 0.5, 0], true), named('ring', hoop(0.2, 0.018, 0xffffff, [-0.02, 0, 0], [0, Math.PI / 2, 0], true))); return g; },
      link: i => box(0.15, 0.022, 0.022, i % 2 ? 0xffe066 : 0x8fd0ff, undefined, undefined, true), gap: 0.12, cord: [0xbfe6ff, 0.026, true], sway: (s, t) => [(Math.sin(s * 31 + Math.floor(t * 22) * 7) * 0.09) * Math.min(1, s * 2), (Math.cos(s * 27 + Math.floor(t * 22) * 5) * 0.09) * Math.min(1, s * 2)], burst: [0x8fd0ff, 0xffe066, 0xffffff],
      each: (g, b) => { const ring = part(g, 'ring'); ring.scale.setScalar(0.4 + b.bite * 2.2 * (b.held < 0.35 ? 1 : 0.35)); } } },
    { name: 'Speed Lines', text: 'No rope at all: black and white manga lines pull tight towards the wall, and a comic star bursts where you hit.', sound: 'whoosh, cymbal', job: 'small', look: {
      tip: () => { const star: [number, number][] = []; for (let i = 0; i < 20; i++) { const r = i % 2 ? 0.17 : 0.34, a = i / 20 * Math.PI * 2; star.push([Math.cos(a) * r, Math.sin(a) * r]); } const g = named('star', set(flat(star, 0xffffff, true), flat(star.map(([x, y]) => [x * 0.62, y * 0.62]), 0xffd21f, true).translateZ(0.015))); g.rotation.y = -0.35; return set(g); },
      link: i => box(0.34, 0.016, 0.016, i % 3 ? 0xffffff : 0x111111, undefined, undefined, true), gap: 0.09, sway: (s, t) => { const k = Math.floor(s / 0.09 + t * 14); return [Math.sin(k * 12.9) * 0.12, Math.cos(k * 7.3) * 0.12]; }, burst: [0xffffff, 0xffd21f], each: (g, b) => part(g, 'star').scale.setScalar(0.25 + b.bite * (0.8 + Math.sin(b.t * 20) * 0.06)) } },
    { name: 'Red Scarf', text: 'The hero’s scarf shoots out, longer than it should be, and ties itself in a knot.', sound: 'cloth crack', job: 'medium', look: {
      tip: () => set(ball(0.1, 0xd9252b, [-0.08, 0, 0]), box(0.26, 0.09, 0.02, 0xd9252b, [-0.14, 0.15, 0], [0, 0, -0.8]), box(0.26, 0.09, 0.02, 0xb51a20, [-0.14, -0.15, 0], [0, 0, 0.8])),
      link: i => put(new THREE.PlaneGeometry(0.15, 0.15), i % 6 ? 0xd9252b : 0xf4f3ea), gap: 0.13, sway: (s, t) => [Math.sin(s * 5 - t * 10) * 0.08 * Math.min(1, s), 0], roll: (i, t) => Math.sin(i * 0.35 - t * 7) * 0.7, burst: [0xd9252b, 0xf4f3ea] } },
  ] },
  { id: 'dragoon', name: 'The Dragoon', best: 0, options: [
    { name: 'Dragon Tail', text: 'The tail of the dragon that armour came from. It uncoils plate by plate, and the blade at its end hooks in.', sound: 'scales scraping', job: 'medium', look: {
      tip: () => set(flat([[-0.34, 0], [-0.2, 0.17], [0.06, 0], [-0.2, -0.17]], 0xb0702a), bar(0.045, 0.2, 0x2f6b52, [-0.32, 0, 0]), spike(0.05, 0.16, 0xd59a45, [-0.12, 0.13, 0], [0, 0, 2.4])),
      link: i => { const r = 0.1 - Math.exp(-i / 6) * 0.045; return set(put(new THREE.ConeGeometry(r, 0.17, 6).rotateZ(Math.PI / 2), i % 2 ? 0x2f6b52 : 0x397d60), spike(0.03, 0.11, 0xd59a45, [0, r, 0], [0, 0, 2])); }, gap: 0.115, sway: (s, t) => [Math.sin(s * 3 - t * 5) * 0.09 * Math.min(1, s), Math.cos(s * 2.4 - t * 4) * 0.05], burst: [0xd59a45, 0x397d60] } },
    { name: 'Harpoon Spear', text: 'A bronze spear on a steel cable. Straight, fast and heavy: it goes into the wall up to its barbs.', sound: 'steel whine, heavy thud', job: 'small', look: {
      tip: () => set(spike(0.075, 0.3, 0xc88636, [0.02, 0, 0], undefined, false, 4), bar(0.028, 0.6, 0x5a3d2a, [-0.42, 0, 0]), spike(0.03, 0.17, 0xc88636, [-0.17, 0.08, 0], [0, 0, 2.6]), spike(0.03, 0.17, 0xc88636, [-0.17, -0.08, 0], [0, 0, -2.6]), box(0.05, 0.16, 0.012, BLUE, [-0.62, -0.09, 0])),
      cord: [STEEL, 0.02], sway: (s, t, h) => [Math.sin(s * 9 - t * 30) * 0.02 * Math.max(0, 1 - h * 3), 0], burst: [0xffc56b, STEEL] } },
    { name: 'Wyrmling', text: 'A baby dragon in a tiny harness flies the line out and bites the wall. It puffs smoke while it waits for you.', sound: 'a small, brave roar', job: 'large', look: {
      tip: () => set(ball(0.13, 0x397d60, [-0.28, 0, 0]), ball(0.095, 0x4a9a78, [-0.12, 0.07, 0]), named('jaw', set(box(0.15, 0.035, 0.09, 0x4a9a78, [0.07, 0, 0]))).translateX(-0.1).translateY(0.03), box(0.16, 0.05, 0.1, 0x4a9a78, [-0.02, 0.09, 0]), ball(0.022, 0xffd21f, [-0.07, 0.13, 0.07], true), ball(0.022, 0xffd21f, [-0.07, 0.13, -0.07], true), spike(0.022, 0.12, 0xd59a45, [-0.2, 0.17, 0.05], [0, 0, 2.5]), spike(0.022, 0.12, 0xd59a45, [-0.2, 0.17, -0.05], [0, 0, 2.5]), wings(0xb0702a, 0xd59a45).translateX(-0.2), hoop(0.135, 0.015, BLUE, [-0.29, 0, 0], [0, Math.PI / 2, 0])),
      cord: [0x6a4630, 0.018], burst: [0xffa53c, 0x8b8b8b], each: (g, b) => { flap(g, Math.sin(b.t * (b.held ? 10 : 26)) * 0.8); part(g, 'jaw').rotation.z = -0.75 * (1 - b.bite); } } },
  ] },
  { id: 'paladin', name: 'The Paladin', best: 0, options: [
    { name: 'Chain of Light', text: 'Glowing gold links that seem to come from nowhere. A holy seal draws itself on the wall and the chain runs into it.', sound: 'a bell, a choir note', job: 'medium', look: {
      tip: () => { const seal = named('seal', set(hoop(0.34, 0.013, 0xffdf7a, undefined, undefined, true), hoop(0.24, 0.01, 0xffdf7a, undefined, undefined, true))); for (let i = 0; i < 8; i++) seal.add(box(0.1, 0.016, 0.01, 0xfff3c4, [Math.cos(i * Math.PI / 4) * 0.29, Math.sin(i * Math.PI / 4) * 0.29, 0], [0, 0, i * Math.PI / 4], true)); seal.rotation.y = Math.PI / 2; return set(seal, spike(0.06, 0.18, 0xfff3c4, [-0.08, 0, 0], undefined, true, 4)); },
      link: chain(0.055, 0xffd65c, true), gap: 0.13, burst: [0xffdf7a, 0xffffff], flush: true, each: (g, b) => { const seal = part(g, 'seal'); seal.scale.setScalar(Math.max(0.05, b.bite)); seal.children.forEach(c => { c.rotation.z += 0; }); seal.rotation.z = b.t * 0.8; } } },
    { name: 'Hammer Throw', text: 'A winged warhammer, thrown on a white cord. Subtle it is not.', sound: 'a church bell, struck hard', job: 'small', look: {
      tip: () => set(box(0.2, 0.34, 0.2, 0xd9dce2, [-0.1, 0, 0]), box(0.06, 0.37, 0.23, GOLD, [-0.06, 0, 0]), box(0.05, 0.05, 0.05, 0x8fd0ff, [-0.1, 0, 0.11], undefined, true), bar(0.03, 0.44, 0x6a4630, [-0.4, 0, 0]), ball(0.045, GOLD, [-0.62, 0, 0]), flat([[-0.2, 0.17], [-0.42, 0.34], [-0.3, 0.16]], WHITE).translateZ(0.08), flat([[-0.2, 0.17], [-0.42, 0.34], [-0.3, 0.16]], WHITE).translateZ(-0.08)),
      cord: [WHITE, 0.026], burst: [GOLD, 0xd9dce2, 0xffffff], each: (g, b) => { g.rotation.z = b.held ? 0 : Math.sin(b.t * 30) * 0.12; } } },
    { name: 'Borrowed Halo', text: 'The halo comes off, flies out and hangs on the wall by itself. Three threads of light lead back to the hand.', sound: 'a rim of a glass, ringing', job: 'small', look: {
      tip: () => { const halo = named('halo', set(hoop(0.24, 0.026, 0xffe9a0, undefined, undefined, true))); for (let i = 0; i < 12; i++) halo.add(spike(0.022, 0.12, 0xffffff, [Math.cos(i * Math.PI / 6) * 0.31, Math.sin(i * Math.PI / 6) * 0.31, 0], [0, 0, i * Math.PI / 6], true)); halo.rotation.y = Math.PI / 2; return set(halo); },
      link: i => box(0.12, 0.014, 0.014, i % 3 ? 0xffe9a0 : 0xffffff, undefined, undefined, true), gap: 0.05, sway: s => { const k = Math.round(s / 0.05) % 3 * 2.094, r = 0.16 * Math.exp(-s * 0.7); return [Math.cos(k) * r, Math.sin(k) * r]; }, burst: [0xffe9a0, 0xffffff], flush: true, bits: 'ring', each: (g, b) => { part(g, 'halo').rotation.z = b.held ? b.t : b.t * 14; } } },
  ] },
  { id: 'markvii', name: 'Mark VII', best: 0, options: [
    { name: 'Rocket Hand', text: 'The whole forearm fires off on its own rocket, trailing a cable. The hand grabs the wall, and the rest of Mark VII follows.', sound: 'rocket, servo, clank', job: 'medium', look: {
      tip: () => { const g = set(box(0.26, 0.19, 0.19, 0xd5cebb, [-0.4, 0, 0]), box(0.1, 0.13, 0.14, DARK, [-0.22, 0, 0]), claws(4, finger(DARK, 0.17, 0.034)), box(0.12, 0.03, 0.02, 0x55d6ff, [-0.4, 0.05, 0.1], undefined, true), named('flame', set(spike(0.07, 0.3, 0x55d6ff, [-0.15, 0, 0], [0, 0, Math.PI], true), spike(0.045, 0.2, 0xffffff, [-0.1, 0, 0], [0, 0, Math.PI], true)))); g.children[2]!.position.x = -0.18; part(g, 'flame').position.x = -0.53; return g; },
      cord: [0x3b4048, 0.024], burst: [0x55d6ff, STEEL, 0xffffff], each: (g, b) => { spread(g, 0.7 - b.bite * 0.85); part(g, 'flame').scale.set(b.held ? 0.01 : 0.8 + Math.random() * 0.5, 1, 1); } } },
    { name: 'Magnet Winch', text: 'Two cables and a big red magnet. It flips over and slams on flat, even where there is no metal. Nobody asks.', sound: 'hum, clunk, winch', job: 'small', look: {
      tip: () => { const g = new THREE.Group(); const u = hoop(0.17, 0.065, 0xd4322f, [-0.2, 0, 0], [0, 0, Math.PI / 2], false, Math.PI); g.add(u, box(0.16, 0.13, 0.13, 0xd4322f, [-0.13, 0.17, 0]), box(0.16, 0.13, 0.13, 0xd4322f, [-0.13, -0.17, 0]), box(0.08, 0.135, 0.135, 0xe6e8ea, [-0.03, 0.17, 0]), box(0.08, 0.135, 0.135, 0xe6e8ea, [-0.03, -0.17, 0]), box(0.13, 0.14, 0.16, DARK, [-0.4, 0, 0])); return g; },
      link: () => set(bar(0.013, 0.1, 0x3b4048, [0, 0.05, 0]), bar(0.013, 0.1, 0x3b4048, [0, -0.05, 0]), box(0.02, 0.12, 0.02, STEEL)), gap: 0.1, burst: [0xffe066, 0xffffff], each: (g, b) => { g.rotation.z = b.held ? 0 : Math.PI * (1 - b.fly) ** 2; } } },
    { name: 'Tractor Beam', text: 'A blue beam with rings running along it. The spot on the wall lights up in hexagons.', sound: 'a rising hum', job: 'small', look: {
      tip: () => { const hex = named('hex', new THREE.Group()); for (const [x, y] of [[0, 0], [0.2, 0.115], [0.2, -0.115], [0, 0.23], [0, -0.23], [-0.2, 0.115], [-0.2, -0.115]] as const) hex.add(put(new THREE.TorusGeometry(0.115, 0.011, 4, 6), 0x55d6ff, [x, y, 0], undefined, true)); hex.rotation.y = Math.PI / 2; return set(hex, ball(0.05, 0xffffff, [-0.04, 0, 0], true)); },
      link: i => put(new THREE.TorusGeometry(0.095, 0.012, 5, 14).rotateY(Math.PI / 2), i % 2 ? 0x55d6ff : 0xb9f1ff, undefined, undefined, true), gap: 0.22, cord: [0x7fe3ff, 0.03, true], burst: [0x55d6ff, 0xffffff], flush: true, bits: 'ring', each: (g, b, links) => { part(g, 'hex').scale.setScalar(Math.max(0.05, b.bite)); links.forEach((l, i) => l.scale.setScalar(1 + Math.sin(i * 1.1 + b.t * 9) * 0.3)); } } },
  ] },
  { id: 'eclipse', name: 'The Eclipse', best: 0, options: [
    { name: 'Orbit Line', text: 'A tiny black sun flies out, with gold rings turning round the line behind it like planets on a string.', sound: 'a deep, slow note', job: 'medium', look: {
      tip: () => set(ball(0.14, 0x050409, [-0.12, 0, 0]), named('corona', set(put(new THREE.RingGeometry(0.145, 0.19, 28), 0xffd98a, [-0.12, 0, 0], undefined, true))), named('orbit', hoop(0.27, 0.012, GOLD, [-0.12, 0, 0], [1.1, 0.3, 0]))),
      link: i => i % 3 ? ball(0.014, 0xffd98a, undefined, true) : set(hoop(0.1, 0.012, GOLD, undefined, [0, Math.PI / 2 - 0.5, 0]), ball(0.032, i % 2 ? 0x6e7bff : 0xff9f5c, [0, 0.1, 0], true)), gap: 0.12, cord: [0x15132c, 0.014], roll: (i, t) => t * (i % 2 ? 3 : -2.2) + i, burst: [0xffd98a, 0x6e7bff], bits: 'ring', each: (g, b) => { part(g, 'orbit').rotation.z = b.t * 3; part(g, 'corona').scale.setScalar(1); } } },
    { name: 'Solar Whip', text: 'A whip of fire with a black core, the kind that comes off the edge of the sun.', sound: 'a roar and a crack', job: 'medium', look: {
      tip: () => set(spike(0.1, 0.36, 0xffb13b, [-0.14, 0, 0], undefined, true), spike(0.055, 0.3, 0x120a08, [-0.1, 0, 0.05])),
      link: i => set(put(new THREE.OctahedronGeometry(0.075), i % 3 ? 0xff7a1f : 0xffd35c, [0, 0, -0.03], undefined, true), bar(0.034, 0.14, 0x120a08, [0, 0, 0.05])), gap: 0.1, sway: (s, t) => [Math.sin(s * 3.2 - t * 8) * 0.13 * Math.min(1, s), 0], roll: (i, t) => Math.sin(i + t * 9) * 0.4, burst: [0xff7a1f, 0xffd35c] } },
    { name: 'Crescent and Stars', text: 'A silver moon for a hook, and a line of stars that join up like a constellation.', sound: 'glass chimes', job: 'small', look: {
      tip: () => { const s = new THREE.Shape(); s.absarc(0, 0, 0.27, -1.9, 1.9, false); s.absarc(-0.13, 0, 0.255, 1.55, -1.55, true); const m = put(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), 0xdfe6ff, [-0.25, 0, -0.02], undefined, true); return set(m); },
      link: i => put(new THREE.OctahedronGeometry(i % 4 ? 0.03 : 0.06), i % 4 ? 0xaab6ff : 0xffffff, undefined, undefined, true), gap: 0.15, cord: [0x5964c9, 0.007, true], sway: s => [Math.sin(Math.round(s / 0.15) * 2.1) * 0.06, 0], burst: [0xffffff, 0xaab6ff], each: (_g, b, links) => links.forEach((l, i) => l.scale.setScalar(1 + Math.sin(b.t * 6 + i * 2) * 0.3)) } },
  ] },
  { id: 'fallen', name: 'The Fallen', best: 0, options: [
    { name: 'Feather Line', text: 'Black feathers pour out of the broken wing, nose to tail. They fan open on the wall like a small wing.', sound: 'a flock taking off', job: 'medium', look: {
      tip: () => { const fan = named('fan', new THREE.Group()); for (let i = 0; i < 9; i++) { const f = feather(i % 3 ? 0x23222e : 0x4b5d9c, 0.4); f.rotation.z = Math.PI + (i - 4) * 0.42; f.position.z = i * 0.006; fan.add(f); } fan.rotation.y = Math.PI / 2; return set(fan); },
      link: i => set(feather(i % 4 ? 0x23222e : 0xdfe6ff, 0.27).translateX(-0.13)), gap: 0.075, sway: (s, t) => [Math.sin(s * 5 - t * 8) * 0.04, Math.cos(s * 6 - t * 7) * 0.04], roll: (i, t) => i * 1.9 + t * 1.5, burst: [0x23222e, 0x4b5d9c, 0xdfe6ff], flush: true, bits: 'leaf', each: (g, b) => part(g, 'fan').children.forEach((f, i) => { f.rotation.z = Math.PI + (i - 4) * (0.08 + 0.36 * b.bite); }) } },
    { name: 'Broken Halo', text: 'What is left of the halo, thrown like a hook. It still flickers.', sound: 'cracked glass', job: 'small', look: {
      tip: () => set(named('half', hoop(0.24, 0.03, 0xcfe0ff, [-0.22, 0, 0], [0, 0, -2.2], true, 4.4)), spike(0.035, 0.16, 0xffffff, [-0.36, -0.2, 0], [0, 0, 0.8], true)),
      link: i => box(0.09, 0.012, 0.012, i % 5 ? 0x8aa4e6 : 0xffffff, undefined, undefined, true), gap: 0.1, cord: [0x39415f, 0.012], burst: [0xcfe0ff, 0xffffff], each: (g, b) => { part(g, 'half').visible = Math.sin(b.t * 41) + Math.sin(b.t * 13) > -1.5; } } },
    { name: 'Shadow Arm', text: 'An arm of black smoke stretches out, much too long, and its claws sink in. Blue sparks run along it.', sound: 'a whisper, backwards', job: 'medium', look: {
      tip: () => { const g = set(ball(0.11, 0x16151f, [-0.22, 0, 0]), claws(5, () => set(spike(0.03, 0.3, 0x16151f, [0.13, 0, 0]), spike(0.012, 0.1, 0x7fa2ff, [0.25, 0, 0], undefined, true)).translateY(0.06))); g.children[1]!.position.x = -0.2; return g; },
      link: i => set(ball(0.07 + (i * 5 % 4) * 0.013, i % 2 ? 0x16151f : 0x26243a), ...(i % 5 ? [] : [ball(0.018, 0x7fa2ff, [0, 0.08, 0.04], true)])), gap: 0.075, sway: (s, t) => [Math.sin(s * 4 - t * 5) * 0.05, Math.sin(s * 6 + t * 4) * 0.04], burst: [0x26243a, 0x7fa2ff], each: (g, b) => spread(g, 0.65 - b.bite * 0.75) } },
  ] },
  { id: 'finalboss', name: 'The Final Boss', best: 2, options: [
    { name: 'Hell Chain', text: 'A red-hot chain with a hooked blade. The links glow brighter while it pulls.', sound: 'iron, dragged and dropped', job: 'small', look: {
      tip: () => { const s = new THREE.Shape(); s.moveTo(-0.3, 0.02); s.quadraticCurveTo(-0.12, 0.3, 0.1, 0.02); s.quadraticCurveTo(-0.1, 0.13, -0.22, -0.05); return set(put(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }), 0x2b2632, [0, 0, -0.02]), bar(0.03, 0.18, 0xff5a1f, [-0.32, 0, 0], undefined, true), box(0.05, 0.3, 0.05, 0x2b2632, [-0.28, 0, 0])); },
      link: i => i % 3 ? chain(0.062, 0x2b2632)(i) : chain(0.062, 0xff5a1f, true)(i), gap: 0.135, burst: [0xff5a1f, 0xffc36b] } },
    { name: 'Big Tongue', text: 'It comes out of the shadow under the helmet. It is wet, it sticks, and nobody wants to talk about it.', sound: 'you can guess', job: 'medium', look: {
      tip: () => set(put(new THREE.SphereGeometry(0.17, 10, 8).scale(1.1, 0.55, 1), 0xe86a86, [-0.12, 0, 0]), named('splat', put(new THREE.CylinderGeometry(0.24, 0.17, 0.07, 10).rotateZ(-Math.PI / 2), 0xd9506f, [-0.02, 0, 0]))),
      link: i => put(new THREE.SphereGeometry(0.085, 8, 6).scale(1.2, 0.7, 1), i % 2 ? 0xe06380 : 0xd9506f), gap: 0.085, sway: (s, t, h) => [Math.sin(s * 3 - t * 6) * 0.05 - Math.sin(Math.min(1, s / 5) * Math.PI) * 0.14 * (1 - h), 0], burst: [0xf3a0b3, 0xe06380], flush: true, each: (g, b) => { part(g, 'splat').scale.set(1, Math.max(0.1, b.bite), Math.max(0.1, b.bite)); } } },
    { name: 'Boss Health Bar', text: 'The line is the boss’s own health bar, frame, skull and all. It drains while you hang on, just for show.', sound: 'the boss fight sting', job: 'medium', look: {
      tip: () => set(grid(['.wwwww.', 'wwwwwww', 'wkkwkkw', 'wkkwkkw', 'wwwkwww', '.wwwww.', '.wkwkw.'], { w: 0xf4f3ea, k: 0x15131c }, 0.05, true).rotateY(-0.5).translateX(-0.12)),
      link: () => set(box(0.13, 0.19, 0.03, 0x15131c), named('fill', box(0.13, 0.12, 0.05, 0xff2d3f, undefined, undefined, true)), box(0.13, 0.02, 0.055, GOLD, [0, 0.1, 0]), box(0.13, 0.02, 0.055, GOLD, [0, -0.1, 0])), gap: 0.128, burst: [0xff2d3f, 0xf4f3ea], each: (_g, b, links) => { const shown = links.filter(l => l.visible).length; links.forEach((l, i) => { part(l, 'fill').visible = i < shown * (1 - b.held * 0.75); }); } } },
  ] },
  { id: 'insertcoin', name: 'Insert Coin', best: 0, options: [
    { name: 'Prize Claw', text: 'The claw from the prize machine, on its own wobbly cable. This time it does not drop you. Usually.', sound: 'claw machine music, a click', job: 'small', look: {
      tip: () => { const g = set(ball(0.1, 0xd8dde3, [-0.34, 0, 0]), box(0.12, 0.1, 0.1, 0xffc52e, [-0.42, 0, 0]), claws(3, () => set(bar(0.022, 0.24, 0xd8dde3, [0.1, 0.05, 0], [0, 0, 0.4]), bar(0.022, 0.2, 0xd8dde3, [0.28, 0.05, 0], [0, 0, -0.5])))); g.children[2]!.position.x = -0.33; return g; },
      link: i => hoop(0.045, 0.011, i % 2 ? STEEL : 0xc7cdd3, undefined, [0, Math.PI / 2 - 0.4, 0]), gap: 0.045, sway: (s, t, h) => [Math.sin(s * 7 - t * 12) * 0.05 * (1 - h * 0.7), 0], burst: [0xffc52e, 0xffe79a], bits: 'ring', each: (g, b) => spread(g, 0.55 - b.bite * 0.6) } },
    { name: 'Snake', text: 'A green snake made of blocks, straight from the old phone game. It turns corners on the way and eats a pixel out of the wall.', sound: 'four beeps', job: 'medium', look: {
      tip: () => set(box(0.2, 0.2, 0.2, 0x7ddb3c, [-0.12, 0, 0], undefined, true), box(0.05, 0.05, 0.05, 0x142008, [-0.04, 0.05, 0.1]), box(0.05, 0.05, 0.05, 0x142008, [-0.13, 0.05, 0.1]), named('food', box(0.1, 0.1, 0.1, 0xff3b30, [0.05, 0, 0], undefined, true))),
      link: i => box(0.14, 0.14, 0.14, i % 2 ? 0x5cb82a : 0x7ddb3c, undefined, undefined, true), gap: 0.16, sway: (s, t, h) => { const k = Math.floor(s / 0.48 + t * 2.4) % 4; return [(k === 0 || k === 1 ? 0.13 : -0.13) * Math.min(1, s) * (1 - h * 0.65), 0]; }, burst: [0x7ddb3c, 0xff3b30], each: (g, b) => { part(g, 'food').visible = !b.bite; } } },
    { name: 'Joystick', text: 'The joystick, thrown cord and all. It lands plug first and stays plugged in.', sound: 'button mashing', job: 'small', look: {
      tip: () => set(box(0.16, 0.05, 0.03, 0xd8dde3, [-0.06, 0.05, 0]), box(0.16, 0.05, 0.03, 0xd8dde3, [-0.06, -0.05, 0]), box(0.13, 0.26, 0.2, 0x3a2670, [-0.2, 0, 0]), bar(0.025, 0.2, STEEL, [-0.24, 0.2, 0], [0, 0, Math.PI / 2]), ball(0.085, 0xff3b30, [-0.24, 0.33, 0]), ball(0.03, 0xffd21f, [-0.2, -0.06, 0.1], true), ball(0.03, 0x4fd8ff, [-0.2, 0.04, 0.1], true)),
      link: () => bar(0.022, 0.06, 0x7a55d6), gap: 0.04, sway: s => [Math.sin(s * 22) * 0.06, Math.cos(s * 22) * 0.06], burst: [0xff3b30, 0xffd21f, 0x4fd8ff] } },
  ] },
  { id: 'handheld', name: 'Handheld', best: 0, options: [
    { name: 'Link Cable', text: 'The old cable for playing with a friend. It plugs itself into the wall, and little blocks of data run along it.', sound: 'plug click, connected!', job: 'small', look: {
      tip: () => set(box(0.13, 0.12, 0.1, 0xb8b4c8, [-0.02, 0, 0]), box(0.24, 0.21, 0.16, 0x8a86a0, [-0.2, 0, 0]), box(0.03, 0.17, 0.165, 0x6d6985, [-0.26, 0, 0]), box(0.08, 0.05, 0.01, 0x7a64b8, [-0.18, 0, 0.085], undefined, true)),
      link: i => box(0.075, 0.075, 0.075, i % 2 ? 0x9b7bff : 0x7ddb8a, undefined, undefined, true), gap: 0.3, cord: [0x5e5a75, 0.034], sway: (s, _t, h) => [-Math.sin(Math.min(1, s / 5) * Math.PI) * 0.2 * (1 - h), 0], burst: [0x9b7bff, 0x7ddb8a], each: (_g, b, links) => links.forEach((l, i) => l.scale.setScalar(Math.sin(b.t * 10 + i * 1.6) > 0 ? 1 : 0.55)) } },
    { name: 'Pixel Frog', text: 'A pixel frog pops up on the screen and does what frogs do. Its tongue is the line.', sound: 'ribbit, boing', job: 'medium', look: {
      tip: () => set(grid(['.pp.', 'pppp', 'pppp', '.pp.'], { p: 0xff7fa8 }, 0.08, true).translateX(-0.06)), link: i => box(0.1, 0.08, 0.08, i % 2 ? 0xff7fa8 : 0xff96b8, undefined, undefined, true), gap: 0.1, sway: (s, t, h) => [Math.sin(s * 5 - t * 14) * 0.06 * (1 - h), 0], burst: [0xff7fa8, 0x7ddb3c], flush: true,
      each: (g, b) => { const frog = g.parent!.parent!.getObjectByName('frog'); if (frog) frog.scale.y = 1 + Math.sin(b.t * 12) * 0.05; } } },
    { name: 'Full Signal', text: 'No cable: curved signal waves travel along the line, and five bars rise on the wall when it connects.', sound: 'dial-up, very short', job: 'small', look: {
      tip: () => { const bars = named('bars', new THREE.Group()); for (let i = 0; i < 5; i++) bars.add(put(new THREE.BoxGeometry(0.07, 0.1 + i * 0.08, 0.04).translate(0, (0.1 + i * 0.08) / 2, 0), 0x7ddb8a, [(i - 2) * 0.1, -0.2, 0], undefined, true)); bars.rotation.y = -Math.PI / 2; return set(bars.translateX(-0.1)); },
      link: i => put(new THREE.TorusGeometry(0.16, 0.016, 5, 12, 1.7).rotateZ(-0.85), i % 2 ? 0x9b7bff : 0xd5c8ff, undefined, undefined, true), gap: 0.19, burst: [0x7ddb8a, 0x9b7bff], flush: true, each: (g, b, links) => { part(g, 'bars').children.forEach((c, i) => c.scale.setY(Math.max(0.05, Math.min(1, b.bite * 5 - i)))); links.forEach((l, i) => l.scale.setScalar(0.75 + (Math.sin(i * 0.9 + b.t * 12) + 1) * 0.25)); } } },
  ] },
  { id: 'operator', name: 'Operator', best: 1, options: [
    { name: 'Keep today’s', text: 'The plain blue line and small ring in the game now. Nothing changes.', sound: 'today’s', job: 'small', look: {
      tip: () => set(hoop(0.11, 0.02, 0xe7b34f, [-0.05, 0, 0], [0, Math.PI / 2 - 0.5, 0]), bar(0.016, 0.2, STEEL, [-0.1, 0, 0])), cord: [BLUE, 0.012, true], burst: [BLUE] } },
    { name: 'Field Grapnel', text: 'A folding steel grapnel on orange climbing rope, with tape at every metre. Issued, not chosen.', sound: 'launcher pop, steel bite', job: 'small', look: {
      tip: () => { const g = set(bar(0.035, 0.3, 0x59616a, [-0.26, 0, 0]), claws(4, () => set(bar(0.02, 0.22, STEEL, [-0.1, 0.06, 0], [0, 0, -0.55]), spike(0.026, 0.13, STEEL, [-0.13, 0.17, 0], [0, 0, 1.1]))), hoop(0.05, 0.014, STEEL, [-0.44, 0, 0])); g.children[1]!.position.x = -0.02; return g; },
      link: i => bar(i % 8 ? 0.026 : 0.031, 0.09, i % 8 ? (i % 2 ? 0xf07a24 : 0xffa14d) : 0x1d2126), gap: 0.085, burst: [STEEL, 0xd9c9a5], each: (g, b) => { part(g, 'claws').children.forEach(c => { c.children[0]!.rotation.z = 0.5 - 0.5 * Math.max(b.fly, b.bite); }); } } },
    { name: 'Laser Line', text: 'A thin black cable with a clamp. A red laser draws the way first, then the cable follows it.', sound: 'beep, zip, clamp', job: 'medium', look: {
      tip: () => set(box(0.2, 0.17, 0.15, 0x2a2f36, [-0.2, 0, 0]), box(0.16, 0.045, 0.12, 0x59616a, [-0.04, 0.08, 0]), box(0.16, 0.045, 0.12, 0x59616a, [-0.04, -0.08, 0]), ball(0.025, 0xff2d3f, [-0.18, 0.04, 0.08], true), named('laser', box(6, 0.012, 0.012, 0xff2d3f, [-3, 0.1, 0], undefined, true))),
      cord: [0x101317, 0.022], burst: [0xff2d3f, STEEL], each: (g, b) => { part(g, 'laser').visible = b.held < 0.5; } } },
  ] },
];

// ---------------------------------------------------------------- the stage

const W = 440, H = 220, HAND = new THREE.Vector3(-2.45, -0.72, 0.5), WALL = new THREE.Vector3(2.05, 0.42, 0), X = new THREE.Vector3(1, 0, 0), FLAT = new THREE.Quaternion();
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(1); renderer.setSize(W * 2, H * 2, false);
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 40);
camera.position.set(-3.5, 0.75, 4.6); camera.lookAt(0.02, -0.1, -0.1);

interface Show { canvas: HTMLCanvasElement; draw: (now: number) => void; seen: boolean }
const shows: Show[] = [], full = HAND.distanceTo(WALL);

function stage(canvas: HTMLCanvasElement, who: Who, option: Option, order: number): Show {
  const scene = new THREE.Scene(), look = option.look, hero = HEROES.find(h => h.id === who.id), gap = look.gap ?? 0.2;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x4b4238, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(-2, 4, 5); scene.add(sun);
  scene.add(box(0.9, 3.4, 3.4, 0x95a1ae, [WALL.x + 0.47, 0, -0.3]), box(0.94, 0.1, 3.44, 0x6d7884, [WALL.x + 0.47, -0.62, -0.3]), box(9, 0.1, 3, 0x39434e, [0, -1.5, -0.3]));
  // The hand that throws it, in its gloves.
  const hand = set(box(0.34, 0.24, 0.24, hero?.glove ?? 0x3a4048), box(0.7, 0.28, 0.28, hero?.sleeve ?? 0x7d8b98, [-0.5, -0.03, 0]), box(0.05, 0.3, 0.3, BLUE, [-0.24, -0.02, 0]));
  hand.position.copy(HAND).add(new THREE.Vector3(-0.2, -0.05, 0)); hand.rotation.z = 0.24; scene.add(hand);
  if (option.name === 'Pixel Frog') { const frog = named('frog', grid(['.gg.gg.', 'gkgggkg', 'ggggggg', 'gmmmmmg', '.ggggg.'], { g: 0x7ddb3c, k: 0x142008, m: 0xff7fa8 }, 0.07, true)); frog.position.copy(HAND).add(new THREE.Vector3(-0.1, 0.3, 0.1)); scene.add(frog); }
  // `aim` points along the line; what a look does to its own tip is on top of that.
  const tip = look.tip(), aim = set(tip); aim.scale.setScalar(1.45); scene.add(aim);
  const links: G[] = [];
  if (look.link) for (let i = 0; i < Math.ceil(full / gap); i++) { const holder = set(look.link(i)); links.push(holder); scene.add(holder); }
  const cord: THREE.Mesh[] = [];
  if (look.cord) for (let i = 0; i < 24; i++) { const c = bar(look.cord[1], 1, look.cord[0], undefined, undefined, look.cord[2]); cord.push(c); scene.add(c); }
  const bits = Array.from({ length: 16 }, (_, i) => { const c = look.burst[i % look.burst.length]!, m = look.bits === 'leaf' ? leaf(c) : look.bits === 'ring' ? hoop(0.05, 0.012, c, undefined, undefined, true) : box(0.06, 0.06, 0.06, c, undefined, undefined, true); scene.add(m); return { m, v: new THREE.Vector3(-0.7 - (i * 7 % 5) * 0.28, Math.sin(i * 2.4) * 1.5 + 0.5, Math.cos(i * 2.4) * 1.1) }; });
  const context = canvas.getContext('2d')!, dir = new THREE.Vector3(), end = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3(), side = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3();
  const along = (out: THREE.Vector3, s: number, t: number, held: number, length: number): THREE.Vector3 => {
    const [y, z] = look.sway ? look.sway(s, t, held) : [0, 0], ends = Math.min(1, s * 3, Math.max(0, (length - s) * 3));
    return out.copy(end).addScaledVector(dir, -s).addScaledVector(up, y * ends).addScaledVector(side, z * ends);
  };
  return { canvas, seen: false, draw(now) {
    // Out, bites, holds, comes back; the cards a little apart so they do not all throw at once.
    const T = 4.2, t = (now + order * 0.55) % T, fly = Math.min(1, Math.max(0, (t - 0.25) / 0.5)), held = Math.min(1, Math.max(0, (t - 0.75) / 2.5)), back = Math.min(1, Math.max(0, (t - 3.3) / 0.45));
    const reach = fly * (1 - back), beat: Beat = { t: now, fly, held: back ? 0 : held, bite: back ? 1 - back : Math.min(1, Math.max(0, (t - 0.72) / 0.18)), reel: back };
    end.lerpVectors(HAND, WALL, reach); dir.subVectors(WALL, HAND).normalize(); up.crossVectors(side, dir).normalize();
    const length = full * reach, out = reach > 0.02;
    aim.visible = out; aim.position.copy(end); aim.quaternion.setFromUnitVectors(X, dir);
    if (look.flush) { aim.quaternion.slerp(FLAT, beat.bite); aim.position.x -= 0.05 * beat.bite; }
    links.forEach((l, i) => {
      const s = (i + 0.5) * gap + 0.42;
      l.visible = out && s < length; if (!l.visible) return;
      along(l.position, s, now, beat.held, length); along(b2, s - 0.03, now, beat.held, length);
      l.quaternion.setFromUnitVectors(X, b2.sub(l.position).normalize()); if (look.roll) l.rotateX(look.roll(i, now));
    });
    cord.forEach((c, i) => {
      c.visible = out; const step = Math.max(0.001, length - 0.3) / cord.length;
      along(a, 0.3 + step * i, now, beat.held, length); along(b2, 0.3 + step * (i + 1), now, beat.held, length);
      const l = a.distanceTo(b2); c.position.lerpVectors(a, b2, 0.5); c.scale.set(l * 1.03, 1, 1); if (l > 1e-4) c.quaternion.setFromUnitVectors(X, a.sub(b2).normalize());
    });
    look.each?.(tip, beat, links);
    const age = t - 0.75;
    for (const [i, { m, v }] of bits.entries()) { m.visible = age > 0 && age < 0.75; if (m.visible) { m.position.copy(WALL).addScaledVector(v, age); m.position.y -= 2.4 * age * age; m.rotation.set(age * 9 + i, age * 7, i); m.scale.setScalar(1 - age); } }
    hand.position.x = HAND.x - 0.2 - (fly > 0 && fly < 1 ? 0.12 * (1 - fly) : 0);
    renderer.render(scene, camera);
    context.clearRect(0, 0, canvas.width, canvas.height); context.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
  } };
}

// ---------------------------------------------------------------- the page

const KEY = 'grapple-picks-1';
let picks: Record<string, number | undefined> = {};
try { picks = JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof picks; } catch { /* Private window: picks last until it closes. */ }
const main = document.getElementById('m')!, count = document.getElementById('n')!, buttons: [HTMLButtonElement, string, number][] = [];
const text = (): string => CAST.map(c => `${c.name}: ${c.options[picks[c.id] as 0 | 1 | 2]?.name ?? '-'}`).join('\n');
let timer = 0;
function save(): void {
  for (const [b, id, i] of buttons) b.setAttribute('aria-pressed', String(picks[id] === i));
  count.textContent = `${CAST.filter(c => picks[c.id] !== undefined).length} of ${CAST.length} characters chosen`;
  try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch { /* As above. */ }
}
const send = (): void => { clearTimeout(timer); timer = window.setTimeout(() => { fetch('/concept-picks', { method: 'POST', body: JSON.stringify({ page: 'grapples', picks: text() }) }).catch(() => {}); }, 400); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const watch = new IntersectionObserver(entries => { for (const e of entries) { const s = shows.find(x => x.canvas === e.target); if (s) { s.seen = e.isIntersecting; if (still && s.seen) s.draw(2 - shows.indexOf(s) % 3 * 0.55); } } }, { rootMargin: '80px' });
for (const who of CAST) {
  const row = document.createElement('section'); row.className = 'row';
  row.innerHTML = `<div class="who"><img src="/characters/portraits/${who.id}.webp" alt=""><h2>${who.name}</h2></div><div class="opts" role="group" aria-label="${who.name}"></div>`;
  who.options.forEach((option, i) => {
    const b = document.createElement('button'); b.className = 'o'; b.type = 'button';
    b.innerHTML = `<canvas width="${W * 2}" height="${H * 2}" aria-hidden="true"></canvas><b>${option.name}${i === who.best ? ' <em>My pick</em>' : ''}</b><span>${option.text}</span><small>Sounds like: ${option.sound} · ${option.job} job</small>`;
    b.onclick = () => { picks[who.id] = picks[who.id] === i ? undefined : i; save(); send(); };
    row.lastElementChild!.append(b); buttons.push([b, who.id, i]);
    const show = stage(b.querySelector('canvas')!, who, option, i); shows.push(show); watch.observe(show.canvas);
  });
  main.append(row);
}
document.getElementById('all')!.onclick = () => { for (const who of CAST) picks[who.id] ??= who.best; save(); send(); };
document.getElementById('copy')!.onclick = async e => { const b = e.target as HTMLButtonElement; let ok = true; try { await navigator.clipboard.writeText(text()); } catch { ok = false; } b.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { b.textContent = 'Copy my choices'; }, 1500); };
save();
const at = new URLSearchParams(location.search).get('t');
if (at !== null) { for (const s of shows) s.draw(+at - shows.indexOf(s) % 3 * 0.55); document.body.dataset.ready = '1'; }
else if (!still) { let last = 0; const frame = (ms: number): void => { requestAnimationFrame(frame); if (ms - last < 24 || document.hidden) return; last = ms; for (const s of shows) if (s.seen) s.draw(ms / 1000); }; requestAnimationFrame(frame); }
