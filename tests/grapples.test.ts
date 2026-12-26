import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { GRAPPLE_SOUNDS } from '@/engine/audio.grapples';
import { HEROES, type HeroId } from '@/engine/heroes';
import { World } from '@/engine/physics';
import { GrappleLine, grappleTemplate, type GrappleStage } from '@/engine/render/grapples';

const EVERYONE: (HeroId | null)[] = [null, ...HEROES.map(h => h.id)];
const setup = (hero: HeroId | null, own = false) => {
  const world = new World(), scene = new THREE.Scene(), particle = vi.fn();
  world.addBox(new THREE.Vector3(-5, 0, -21), new THREE.Vector3(5, 90, -20), {});
  const camera = new THREE.PerspectiveCamera(); camera.position.set(4, 2, 4); camera.updateMatrixWorld();
  const line = new GrappleLine({ world, camera, effects: { particle } } as unknown as GrappleStage, scene, own);
  line.wear(hero);
  return { line, scene, particle };
};
const many = (line: GrappleLine) => line.root.children.filter((c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh);
const hand = new THREE.Vector3(0, 1.5, 0), hook = new THREE.Vector3(0, 4, -19.88);

test('every character has a grapple that draws from hand to hook and bites the wall', () => {
  const seen = new Set<string>();
  for (const hero of EVERYONE) {
    const { line, scene, particle } = setup(hero);
    expect(line.visible).toBe(false);
    line.update(0.02, hand, hook.clone().lerp(hand, 0.5), false);
    expect(particle, String(hero)).not.toHaveBeenCalled();
    for (let i = 0; i < 12; i++) line.update(0.02, hand, hook, true);
    expect(line.visible).toBe(true);
    expect(particle, String(hero)).toHaveBeenCalledTimes(14);
    scene.updateMatrixWorld(true);
    // The point is at the wall, and the line runs all the way between, with no holes, no thinner than the plain rope was.
    const tip = line.root.children[0]!;
    expect(tip.position.z, String(hero)).toBeGreaterThanOrEqual(-20.001); expect(tip.position.z, String(hero)).toBeLessThanOrEqual(-19.79);
    const cord = many(line).at(-1)!, m = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    let near = Infinity, reached = 0;
    for (let i = 0; i < cord.count; i++) { cord.getMatrixAt(i, m); m.decompose(at, q, s); near = Math.min(near, at.distanceTo(hand)); reached += s.x; expect(s.y).toBeGreaterThanOrEqual(0.0299); }
    expect(near).toBeLessThan(0.1); expect(reached).toBeGreaterThan(hand.distanceTo(hook) - 0.6);
    for (const mesh of many(line)) for (const v of mesh.instanceMatrix.array.subarray(0, mesh.count * 16)) if (!Number.isFinite(v)) throw new Error(`${hero}: a piece has no place`);
    seen.add(many(line).map(mesh => mesh.geometry.uuid).join());
    line.dispose(); expect(scene.children).toHaveLength(0);
  }
  expect(seen.size).toBe(12);
});

test('a line is let go, comes back and is gone; a moved owner or a death takes it at once', () => {
  const { line } = setup('lostking');
  for (let i = 0; i < 12; i++) line.update(0.02, hand, hook, true);
  line.rest(0.1, hand); expect(line.visible).toBe(true);
  expect(line.root.children[0]!.position.distanceTo(hand)).toBeLessThan(hook.distanceTo(hand) - 3);
  line.rest(0.15, hand); expect(line.visible).toBe(false);
  line.update(0.02, hand, hook, true); line.rest(0.02, new THREE.Vector3(30, 0, 0)); expect(line.visible).toBe(false);
  line.update(0.02, hand, hook, true); line.hide(); line.rest(0.02, hand); expect(line.visible).toBe(false);
});

test('the longest line stays within its pieces, and two of a kind share their shapes', () => {
  for (const hero of EVERYONE) {
    const { line } = setup(hero), other = setup(hero).line;
    line.update(0.02, hand, new THREE.Vector3(0, 60, -70), false);
    for (const mesh of many(line).slice(0, -1)) expect(mesh.count, String(hero)).toBeLessThan(mesh.instanceMatrix.count);
    const shapes = many(line).map(m => m.geometry), freed = vi.fn();
    expect(many(other).map(m => m.geometry)).toEqual(shapes);
    shapes.forEach(g => g.addEventListener('dispose', freed));
    line.dispose(); expect(freed).not.toHaveBeenCalled(); other.dispose();
  }
});

test('one\'s own line is small at the hand and full size far out', () => {
  const { line } = setup('finalboss', true), m = new THREE.Matrix4(), s = new THREE.Vector3();
  line.update(0.02, hand, new THREE.Vector3(0, 1.5, -19), false);
  const bar = many(line)[0]!, size = (i: number) => { bar.getMatrixAt(i, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s); return s.y; };
  expect(size(0)).toBeCloseTo(1, 2); expect(size(bar.count - 1)).toBeLessThan(0.3);
});

test('the menu warms every kind of mesh a grapple draws', () => {
  const kinds = (meshes: THREE.Object3D[]) => new Set(meshes.filter((n): n is THREE.Mesh => n instanceof THREE.Mesh).map(n => `${n instanceof THREE.InstancedMesh}:${(n.material as THREE.Material).uuid}:${n.receiveShadow}`));
  const warm = kinds(grappleTemplate());
  for (const hero of EVERYONE) { const nodes: THREE.Object3D[] = []; setup(hero).line.root.traverse(n => nodes.push(n)); for (const kind of kinds(nodes)) expect(warm.has(kind), `${hero} ${kind}`).toBe(true); }
});

test('the sounds are about as loud and as long as one another', () => {
  for (const [who, sound] of Object.entries(GRAPPLE_SOUNDS)) for (const when of ['fire', 'hit', 'release'] as const) {
    const cues = sound[when];
    const long = Math.max(...cues.map(c => (c.delay ?? 0) + c.duration)), loud = Math.max(...cues.map(c => c.gain));
    expect(cues.length, `${who} ${when}`).toBeGreaterThan(0);
    expect(long, `${who} ${when}`).toBeLessThanOrEqual(0.43); expect(loud, `${who} ${when}`).toBeLessThanOrEqual(0.6);
  }
  expect(Object.keys(GRAPPLE_SOUNDS)).toHaveLength(12);
});

test('the pieces near whoever looks are whole, at the wall as at the hand', () => {
  const far = new THREE.Vector3(0, 6, -60), m = new THREE.Matrix4(), at = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  for (const hero of ['insertcoin', 'fallen', 'lostking'] as const) for (const spot of [new THREE.Vector3(2, 5, -57), new THREE.Vector3(2, 2, 1), new THREE.Vector3(3, 4, -30)]) {
    const { line } = setup(hero), camera = line.stage.camera; camera.position.copy(spot); camera.updateMatrixWorld();
    line.update(0.02, hand, far, false);
    let near = 0;
    for (const mesh of many(line).slice(0, -1)) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); m.decompose(at, q, s); if (at.distanceTo(spot) < 5) { near++; expect(s.x, `${hero} ${spot.toArray()}`).toBeCloseTo(1, 3); } }
    expect(near).toBeGreaterThan(10);
  }
});
