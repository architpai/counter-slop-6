import { expect, test } from 'vitest';
import { DataTexture, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Mesh, Object3D, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HEROES, heroOf } from '@/engine/heroes';
import type { HeroId } from '@/engine/heroes';
import { validEnvelope } from '@/engine/net';
import { RemotePlayer, encodeState } from '@/engine/players';
import { makeFigure, raycastFigure, useOperatorSource } from '@/engine/render/figure';
import type { Figure } from '@/engine/render/figure';
import { HIT_LAYER, OperatorAssets, heroGlb } from '@/engine/render/operators';
import { heroPart, loadHeroParts, tacticalPart } from '@/engine/render/tactical';
import { firstPersonLegs } from '@/engine/render/stride';
import { paintHands } from '@/engine/render/hands';
import { HAND_PAINT } from '@/engine/render/materials';
import assets from '@/engine/render/hero-assets.json';
import type { Ctx } from '@/engine/types';

const IDS = HEROES.map(hero => hero.id);
let textures = 0;
const loaders = {
  model: (url: string) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url),
  texture: async (): Promise<Texture> => {
    const texture = new DataTexture(new Uint8Array(4), 1, 1);
    textures++;
    texture.addEventListener('dispose', () => { textures--; });
    return texture;
  },
  upload: () => {},
};
const until = async (done: () => boolean, what: string): Promise<void> => {
  for (let i = 0; i < 1500 && !done(); i++) await new Promise(resolve => setTimeout(resolve, 10));
  if (!done()) throw new Error(`timed out waiting for ${what}`);
};
const player = (hero: HeroId | null): Figure => makeFigure({ kind: 'humanoid', tactical: 'player', hero, color: 0x4c7dff, weapon: 'r4c', bodyWidth: 1, limbR: 0.033, hat: 'cap' });
/** The meshes a camera draws. */
const drawn = (root: Object3D): Mesh[] => { const out: Mesh[] = []; root.traverseVisible(node => { if ((node as Mesh).isMesh && node.layers.mask & 1 && (node as Mesh).geometry.index) out.push(node as Mesh); }); return out; };

/** What a grid of shots from the front, the side and above meets: the part and how far. */
function shots(figure: Figure): string[] {
  const out: string[] = [];
  figure.root.updateMatrixWorld(true);
  for (const [from, across, up] of [
    [new Vector3(0, 1, 6), new Vector3(1, 0, 0), new Vector3(0, 1, 0)], [new Vector3(6, 1, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
    [new Vector3(0, 6, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
  ] as const) {
    const ahead = new Vector3(0, from.y > 2 ? 0 : 1, 0).sub(from).normalize();
    for (let i = -14; i <= 14; i++) for (let k = -16; k <= 18; k++) {
      const hit = raycastFigure(figure.root, from.clone().addScaledVector(across, i * 0.07).addScaledVector(up, k * 0.07), ahead, 20);
      out.push(hit ? `${hit.part} ${hit.dist.toFixed(4)}` : '-');
    }
  }
  return out;
}
/** Limbs bent as in play, the same way on every figure. */
function bend(figure: Figure): void {
  const set = (name: 'upperL' | 'upperR' | 'foreL' | 'thighL' | 'thighR' | 'shinL' | 'torso', x: number, y: number, z: number) => figure.parts[name]!.rotation.set(x, y, z);
  set('upperL', -1.25, 0.55, 0); set('upperR', -1.35, 0, 0.1); set('foreL', -0.45, 0, 0); set('thighL', 0.5, 0, 0); set('thighR', -0.6, 0, 0); set('shinL', 0.7, 0, 0); set('torso', 0.12, -0.3, 0);
}

test('the list, its files and what a peer may say agree', async () => {
  expect(new Set(IDS).size).toBe(11);
  expect(Object.keys(assets).sort()).toEqual([...IDS].sort());
  expect(heroOf('paladin')?.name).toBe('The Paladin');
  for (const bad of ['', 'nobody', 'constructor', '__proto__', null, 4, {}]) expect(heroOf(bad), String(bad)).toBeNull();
  await Promise.all(HEROES.flatMap(({ id }) => {
    const { bytes, triangles } = assets[id];
    // A player's own operator is 23,296 and 9,784 triangles.
    expect(triangles[0], id).toBeLessThanOrEqual(23296);
    expect(triangles[1], id).toBeLessThanOrEqual(14500);
    expect(triangles[2], id).toBeLessThanOrEqual(8500);
    return [heroGlb(id, 0), heroGlb(id, 1), `/models/heroes/${id}-low.glb`].map(async (url, i) => expect((await (await fetch(url)).arrayBuffer()).byteLength, url).toBe(bytes[i]))
      .concat(fetch(`/characters/portraits/${id}.webp`).then(r => { expect(r.headers.get('content-type'), id).toContain('image/webp'); }));
  }));
  const sent = (t: string, d: unknown) => validEnvelope({ t, d, from: 'host' });
  expect(sent('look', { hero: 'paladin' }) && sent('look', { hero: '' }) && sent('looks', { host: 'paladin' }) && sent('looks', {})).toBe(true);
  expect(sent('look', {}) || sent('look', { hero: 4 }) || sent('look', { hero: 'x'.repeat(25) }) || sent('look', { hero: 'a', by: 'b' })).toBe(false);
  expect(sent('looks', { host: 1 }) || sent('looks', []) || sent('looks', Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, 'paladin'])))).toBe(false);
});

test('a sword stroke that cuts bullets reaches the others: every state flag may be sent', () => {
  const p = { grapple: { mode: 'idle' }, holdingSword: true, sword: { slashing: true }, crouching: true, sliding: true, blocking: true, aiming: true, firing: true, alive: true, parryWindow: true, slashCutting: () => true,
    body: { onGround: true, pos: new Vector3(), vel: new Vector3() }, yaw: 0, pitch: 0, hp: 100, weapon: { kind: 'sword' } };
  expect(validEnvelope({ t: 'ps', d: encodeState(p as never), from: 'host' })).toBe(true);
});

test('whoever is worn, shots meet the plain operator, on Low and in detail', async () => {
  await Promise.all(IDS.map(loadHeroParts));
  const plain = player(null), bent = player(null);
  bend(bent);
  const still = shots(plain), moving = shots(bent);
  expect(new Set(still.map(s => s.split(' ')[0])).size, 'every part is met').toBeGreaterThanOrEqual(10);
  const compare = (id: HeroId, how: string) => {
    const figure = player(id);
    expect(shots(figure), `${id} ${how}`).toEqual(still);
    bend(figure);
    expect(shots(figure), `${id} ${how}, moving`).toEqual(moving);
    return figure;
  };
  for (const id of IDS) {
    const figure = compare(id, 'low'), seen = drawn(figure.root);
    // Its own surfaces are drawn, no more draws than the plain one, and the plain one's are only there to be hit.
    expect(seen.filter(mesh => mesh.parent!.name.endsWith('-skin')).length, id).toBe(11);
    expect(seen.some(mesh => mesh.parent!.name.endsWith('-surface')), id).toBe(false);
    expect(seen.length, id).toBe(drawn(plain.root).length);
    figure.dispose();
  }

  const source = new OperatorAssets(loaders);
  useOperatorSource(source);
  try {
    source.cast(IDS);
    source.want({ lod: 1, size: 512 });
    await until(() => { source.pump(); return !source.pending; }, 'the operators');
    await until(() => IDS.every(id => source.hero(id) !== null), 'the characters');
    for (const id of IDS) {
      const figure = compare(id, 'worn');
      expect(figure.rig!.worn, id).toBe(true);
      expect(source.hero(id)!.bones.filter(bone => ['head', 'chest', 'foreR', 'footL'].includes(bone.name)).length, id).toBe(4);
      // One mesh and the gun; both flat models only to be hit.
      expect(drawn(figure.root).length, id).toBeLessThanOrEqual(2);
      figure.rig!.low.forEach(mesh => expect(mesh.layers.mask, id).toBe(1 << HIT_LAYER));
      figure.dispose();
    }
    expect(source.worn).toBe(0);
  } finally {
    useOperatorSource(null, source);
    source.clear();
  }
  expect(textures).toBe(0);
  plain.dispose(); bent.dispose();
}, 30_000);

test('a character that comes in late is put on at once, also over the plain operator and after a settings change', async () => {
  const source = new OperatorAssets(loaders), camera = new PerspectiveCamera(70, 1.6, 0.1, 500), scene = new Scene();
  camera.position.set(0, 1.6, 6); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  useOperatorSource(source);
  try {
    source.want({ lod: 1, size: 512 });
    await until(() => { source.pump(); return !source.pending; }, 'the operators');
    const figure = player('dragoon'), body = () => figure.root.getObjectByName('operator');
    scene.add(figure.root); scene.updateMatrixWorld(true);
    expect(body(), 'the plain operator until then').toBeDefined();
    const first = body();
    await until(() => source.hero('dragoon') !== null, 'the character');
    source.frame(camera);
    expect(body()).not.toBe(first);
    expect(source.worn).toBe(1);
    source.want({ lod: 0, size: 1024 });
    await until(() => { source.pump(); return !source.pending && source.hero('dragoon') !== null; }, 'the finer one');
    source.frame(camera);
    expect(figure.rig!.worn).toBe(true);
    expect(source.hero('dragoon')!.meshes[0]!.geometry.index!.count / 3).toBe(assets.dragoon.triangles[0]);
    source.want(null);
    expect(figure.rig!.worn).toBe(false);
    // Low: its own flat surfaces are drawn again.
    await loadHeroParts('dragoon');
    expect(drawn(figure.root).filter(mesh => mesh.parent!.name.endsWith('-skin')).length).toBe(11);
    figure.dispose();
  } finally {
    useOperatorSource(null, source);
    source.clear();
  }
}, 30_000);

test('another player keeps their character through a change of team and a respawn', async () => {
  await loadHeroParts('markvii');
  const ctx = { scene: new Scene(), camera: new PerspectiveCamera(), world: undefined, audio: { nearbyStep: () => {} }, effects: {} } as unknown as Ctx;
  const peer = new RemotePlayer(ctx, 'a', 'a'), skin = () => peer.root?.getObjectByName('torso-skin');
  const state = (alive: boolean) => [0, 0, 0, 0, 0, 0, alive ? 80 : 16, 100, 0, 0, 0];
  expect(skin()).toBeUndefined();
  peer.setHero('markvii');
  expect(skin()).toBeDefined();
  peer.setTeam(2);
  expect(skin()).toBeDefined();
  peer.push(state(true), 1); peer.push(state(false), 2);
  peer._figure?.dispose(); peer._figure = null;
  peer.push(state(true), 3);
  expect(skin()).toBeDefined();
  peer.setHero(null);
  expect(skin()).toBeUndefined();
  peer.dispose();
});

test('the player\'s own legs and hands follow the choice, and go back', async () => {
  await loadHeroParts('eclipse');
  const legs = firstPersonLegs(), names = () => { const out: string[] = []; legs.root.traverse(node => { if (/-(skin|surface)$/.test(node.name)) out.push(node.name); }); return out.sort(); };
  const plain = names();
  legs.wear('eclipse');
  expect(names()).toEqual(['shinL-skin', 'shinR-skin', 'thighL-skin', 'thighR-skin']);
  legs.wear(null);
  expect(names()).toEqual(plain);
  const colors = () => { const out: number[] = []; tacticalPart('player', 'viewhandL').traverse(node => { if ((node as Mesh).isMesh) out.push(...(node as Mesh).geometry.getAttribute('color').array); }); return out; };
  const was = colors();
  paintHands(heroOf('eclipse'));
  expect(colors()).not.toEqual(was);
  expect(HAND_PAINT.handPaint.value).toBe(1);
  paintHands(null);
  expect(colors()).toEqual(was);
  expect(HAND_PAINT.handPaint.value).toBe(0);
  expect(heroPart('eclipse', 'viewhandL')).toBeNull();
});
