import * as THREE from 'three';
import manifest from './operator-assets.json';
import { OPERATOR_AO, levelDepthMat, levelDepthSkinnedMat, levelDepthTwin, operatorMaterial, quietly, twinMaterial, wearMaps } from './materials';
import { ClipLibrary, LOOPS, ONE_SHOTS, type ClipGroup, type OperatorMotion } from './operator-motion';
import { ANISOTROPY, TEXTURE_MAPS, TEXTURE_SIZE } from './surfaces';
import { textureBytes } from './textures';
import { staleFigure } from './fresh';
import type { HeroId } from '../heroes';
import type { FigureRig, OperatorSource } from './figure';
import type { GfxValues } from './quality';
import type { TextureMap, TextureSize } from './surfaces';
import type { SetMaps } from './textures';
import type { LoadedModel, WeaponLoaders } from './weapons';

/**
 * The realistic tiers' characters (docs/VISUALS.md, R7): Blender-made
 * operators and machines, skinned on bones that sit on the game's own
 * pivots (render/figure.ts), with keyframed clips (render/operator-motion.ts).
 * Made by `npm run operators` (tools/characters/operators.mjs, from the
 * scripts in tools/blender/characters/). Two glbs, LOD0 for the Textures
 * setting's 1K and 2K (High and Ultra) and LOD1 for its 512 (Medium), and
 * two texture sets at the Textures size: `operator`, the player's, and
 * `finish`, the grain every enemy's painted colours wear (cloth, leather,
 * metal, bone and the like: tools/characters/cast.mjs).
 * Low loads none of it and keeps the optimised flat models (render/tactical.ts).
 *
 * The flat model stays under every realistic figure as its hit surface
 * (`HIT_LAYER`: rays test it, nothing draws it), so the hit areas, parts
 * and radii are the Low tier's on every tier.
 */
export const OPERATOR_SETS = ['operator', 'finish'] as const;
export type OperatorSet = (typeof OPERATOR_SETS)[number];
export const OPERATOR_GLB = ['/models/operators.glb', '/models/operators-lod1.glb'] as const;
export type OperatorLod = 0 | 1;
/** A playable character's own glb (tools/characters/heroes.mjs): on the `finish` maps, moved by the operators' clips. */
export const heroGlb = (hero: HeroId, lod: OperatorLod): string => `/models/heroes/${hero}${lod ? '-lod1' : ''}.glb`;
export const operatorMapUrl = (set: OperatorSet, size: TextureSize, map: TextureMap): string => `/characters/${size}/${set}-${map}.ktx2`;

type Vec3 = readonly [number, number, number];
/** `operator-assets.json`: file sizes, each kind's triangles per LOD and bones, the clips. */
export interface OperatorManifest {
  glb: readonly [number, number];
  sets: Readonly<Record<string, { bytes: Readonly<Partial<Record<`${TextureSize}`, Vec3>>> }>>;
  kinds: Readonly<Record<string, { triangles: readonly [number, number]; bones: readonly (readonly [string, string | null, Vec3])[] }>>;
  clips: Readonly<Record<string, { duration: number; loop: boolean }>>;
}

/** Check `operator-assets.json`, so a hand edit that breaks it fails at load rather than as missing characters. */
export function parseOperatorManifest(raw: unknown): OperatorManifest {
  const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<OperatorManifest>;
  if (!Array.isArray(m.glb) || m.glb.length !== 2 || typeof m.sets !== 'object' || typeof m.kinds !== 'object' || typeof m.clips !== 'object'
    || m.sets === null || m.kinds === null || m.clips === null) throw new Error('malformed operator-assets.json');
  for (const set of OPERATOR_SETS) {
    const info = m.sets[set];
    if (!info || !Object.values(TEXTURE_SIZE).every(size => info.bytes[`${size}`]?.length === 3)) throw new Error(`operator-assets.json: set ${set}`);
  }
  return m as OperatorManifest;
}

export const OPERATOR_MANIFEST = parseOperatorManifest(manifest);

/** Which glb and map size a look wears: LOD1 with the 512 maps (Medium's), LOD0 above; null on the flat look. */
export function operatorWant(values: Pick<GfxValues, 'look' | 'textures'>): { lod: OperatorLod; size: TextureSize } | null {
  if (values.look !== 'realistic') return null;
  const size = TEXTURE_SIZE[values.textures];
  return { lod: size <= 512 ? 1 : 0, size };
}

/**
 * A caster for the menu's warm-up draw (render/index.ts `_warmPrograms`, realistic tiers) that links the worn
 * operators' shadow-pass program there: no glb's compile links a shadow program, so a glb that lands in a match
 * (after Start) linked it at its warm-up's (or a body's) first shadow draw, in a match frame. It draws as a body's
 * mesh does in the shadow pass (`levelDepthSkinnedMat`'s program: skinned, on a map, back faces, no other
 * attribute that keys a program), with a twin of that material (`levelDepthTwin`: the same patch and key) as its
 * depth and its own material, so the warm-up's main pass draws it on that program too. It draws nothing: its one
 * triangle's skin weights are zero, so every vertex skins to its origin and the triangle has no area (no fragment in
 * the shadow maps or the frame). A new one each call (each renderer owns one: `Renderer._depthProbe`), without a uuid
 * draw (`quietly`), its bone texture too.
 */
export function skinnedDepthProbe(): THREE.SkinnedMesh {
  return quietly(() => {
    // The glb's quantised layout (KHR_mesh_quantization, as its loader gives it): positions normalised int16 in
    // 8-byte strides, uv normalised uint16, joints uint8, weights normalised uint8, so the pass's draw takes the
    // same vertex formats as a body's (ANGLE Metal keys its pipelines on them too).
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(12), 4), 3, 0, true));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(6), 2, true));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(12), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    const material = levelDepthTwin();
    // A map on channel 0 (a body's set albedo; the patched shader never samples it), and back faces as the pass
    // gives a front-faced body (`shadowSide` keeps it so: the pass takes this material's side from itself).
    const map = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    map.needsUpdate = true;
    material.map = map;
    material.side = material.shadowSide = THREE.BackSide;
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = 'skinned-depth-probe';
    mesh.customDepthMaterial = material;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.bind(new THREE.Skeleton([new THREE.Bone()]));
    mesh.skeleton.computeBoneTexture();
    return mesh;
  });
}

/** Frees a probe (render/index.ts `Renderer.dispose`, for the renderer's own probe): its geometry, material, map and
 * bone texture. */
export function disposeSkinnedDepthProbe(probe: THREE.SkinnedMesh): void {
  const material = probe.material as THREE.MeshDepthMaterial;
  probe.geometry.dispose();
  material.map?.dispose();
  material.dispose();
  probe.skeleton.dispose();
}

/** What a tier downloads for its characters: its glb and every set's maps at its size. */
export function operatorDownloadBytes(lod: OperatorLod, size: TextureSize): number {
  return OPERATOR_SETS.reduce((sum, set) => sum + OPERATOR_MANIFEST.sets[set]!.bytes[`${size}`]!.reduce((a, b) => a + b, 0), OPERATOR_MANIFEST.glb[lod]);
}

/** The layer the flat model's surfaces go to under a worn operator: rays test it (figure.ts `raycastFigure`), no camera draws it. */
export const HIT_LAYER = 30;

/** The pivots a limb can be torn off at (enemies/index.ts `_detach`, players.ts `ragdoll`, the shield's break): each has a rigid gib. */
export const GIB_BONES = ['head', 'torso', 'upperL', 'upperR', 'thighL', 'thighR', 'shield'] as const;

/** One kind's skinned model, shared by every figure of the kind. */
export interface KindTemplate {
  kind: string;
  group: ClipGroup;
  /** Bones parents first: name, parent's index (-1 for a root), rest position under the parent. */
  bones: { name: string; parent: number; position: THREE.Vector3 }[];
  boneInverses: THREE.Matrix4[];
  /** One per material: the geometry (shared, never disposed by a figure) and its set. */
  meshes: { geometry: THREE.BufferGeometry; set: OperatorSet }[];
  /** Per gib bone, per mesh: the geometry of the triangles under that bone's subtree (shares the attributes). */
  gibs: Map<string, THREE.BufferGeometry[]>;
  /**
   * The figure-space sphere its worn meshes are culled by, per camera and shadow cascade, whatever
   * the pose (`restBounds`); three never skins vertices on the CPU for it.
   */
  bounds: THREE.Sphere;
  /**
   * A worn figure's one draw per shadow cascade (`OperatorAssets.shadowSwap`): every mesh's attributes that the
   * skinned depth program reads, laid out as the meshes lay them, and their triangles, in mesh order; null for a
   * kind of one mesh.
   */
  shadow: THREE.BufferGeometry | null;
}

/** How far the trunk may move inside the figure (the hips sinking and sliding back in a death fall, a lean), metres of figure space. */
export const BOUNDS_MARGIN = 0.45;
/** The bones that carry the limbs: a limb swings about where it hangs off them. */
const TRUNK = new Set(['hips', 'torso', 'chest']);

interface HeroModel { root: THREE.Object3D | null; template: KindTemplate | null; warm: boolean }

interface Maps {
  size: TextureSize;
  sets: Map<OperatorSet, SetMaps> | null;
  uploaded: number;
  bytes: number;
}

/** A kind's clip group: the operators', the walkers', or none for the drones. */
function clipGroup(kind: string, root: THREE.Object3D): ClipGroup {
  if (root.getObjectByName(`${kind}__thighL`) && root.getObjectByName(`${kind}__shoulderL`)) return 'humanoid';
  return root.getObjectByName(`${kind}__thighL`) ? 'machine' : 'drone';
}

/**
 * Streams the operators for the realistic tiers, like the weapons
 * (render/weapons.ts `WeaponAssets`): `want({ lod, size })` downloads the
 * glb and the maps (the menu never waits); `pump()` uploads one map a call
 * in the renderer's upload slots. As soon as a glb is in, its programs
 * compile and it is drawn once where nobody sees it (skinned, and its shadow
 * pass), on stand-in maps; once that is done and the maps are on, `ready`
 * turns true and figures start wearing it (`frame`): a figure made from then
 * on wears it at once, one already in play only while the camera cannot see
 * it, so nothing changes looks in the middle of a fight. `want(null)` (Low)
 * takes it off every figure at once and frees it all.
 */
export class OperatorAssets implements OperatorSource {
  readonly #loaders: WeaponLoaders;
  #want: { lod: OperatorLod; size: TextureSize } | null = null;
  /** The glb being worn or loading, by LOD. */
  #lod: OperatorLod | null = null;
  #template: THREE.Object3D | null = null;
  #kinds = new Map<string, KindTemplate>();
  /** The playable characters' models at the worn LOD, for whoever is in play (`cast`, or a figure that looks like one): `warm` once they can be worn. */
  readonly #heroes = new Map<HeroId, HeroModel>();
  readonly #cast = new Set<HeroId>();
  #clips: ClipLibrary | null = null;
  #loading: OperatorLod | null = null;
  #materials = new Map<OperatorSet, THREE.MeshStandardMaterial>();
  /**
   * The set materials' shared twins (`twinMaterial`) that the figures' meshes wear while their tint is off
   * (`FigureRig.wear`), skinned and the gibs' rigid ones apart (a material that switches between the two looks its
   * program up again), each in the order made: three draws opaque meshes by material id, so a kind takes twins
   * whose order is its meshes', the order its own copies had (`#twins`). Made on first use, after the level's
   * materials, as the copies were.
   */
  readonly #skinned: THREE.MeshStandardMaterial[] = [];
  readonly #rigid: THREE.MeshStandardMaterial[] = [];
  /** Each kind's twins, per mesh, skinned and rigid. */
  readonly #kindTwins = new Map<string, readonly THREE.Material[]>();
  #maps: Maps[] = [];
  #worn: Maps | null = null;
  #failed = false;
  #warm = false;
  #occlusion: number = OPERATOR_AO.withGtao;
  #ready = false;
  #generation = 0;
  readonly #warned = new Set<string>();
  /** Every figure that can wear an operator, and the ones that do. */
  readonly #figures = new Set<FigureRig>();
  readonly #bodies = new Map<FigureRig, OperatorBody>();
  /**
   * What `shadowSwap` draws once per cascade: the worn bodies of the kinds with a merged shadow geometry, and those
   * kinds' template meshes (the warm-up draws them into the shadow maps, so the merged buffers upload there).
   */
  readonly #casters: { readonly meshes: readonly THREE.SkinnedMesh[]; readonly template: KindTemplate }[] = [];
  /** The subtrees `shadowSwap` hid for the pass (`OperatorBody.bare`), the first `#hiddenCount`, shown again after it. */
  readonly #hidden: (THREE.Object3D | null)[] = [];
  #hiddenCount = 0;
  readonly #bare = (body: OperatorBody): void => { this.#hiddenCount = body.bare(this.#hidden, this.#hiddenCount); };
  /**
   * Figures that go straight to their operator once it is in, in view or not: those in play at a settings
   * change (another LOD or size, or Low to a realistic tier), which is not a fight's surprise. Only a
   * session's first load keeps the figures already in play on stand-ins until they leave the view.
   */
  readonly #settle = new Set<FigureRig>();
  /** A look has been asked for before: the next change is a settings change (`#settle`). */
  #asked = false;

  constructor(loaders: WeaponLoaders) {
    this.#loaders = loaders;
  }

  get ready(): boolean { return this.#ready; }
  get pending(): boolean {
    return this.#want !== null && !this.#failed && (this.#lod !== this.#want.lod || this.#worn?.size !== this.#want.size || !this.#ready);
  }
  get template(): THREE.Object3D | null { return this.#template; }
  holds(root: THREE.Object3D): boolean {
    if (root === this.#template) return true;
    for (const hero of this.#heroes.values()) if (hero.root === root) return true;
    return false;
  }
  get lod(): OperatorLod | null { return this.#ready ? this.#lod : null; }
  /** The clips of the worn glb. */
  get clips(): ClipLibrary | null { return this.#clips; }
  kind(kind: string): KindTemplate | null { return this.#kinds.get(kind) ?? null; }
  /** A playable character's model, once it can be worn. */
  hero(hero: HeroId): KindTemplate | null { const model = this.#heroes.get(hero); return model?.warm ? model.template : null; }
  /** Figures wearing an operator now. */
  get worn(): number { return this.#bodies.size; }

  /** The baked occlusion's strength (`OPERATOR_AO`, by the AO setting), on the set materials: their twins and the figures' copies read it there. */
  occlusion(intensity: number): void {
    this.#occlusion = intensity;
    for (const material of this.#materials.values()) material.aoMapIntensity = intensity;
  }

  want(spec: { lod: OperatorLod; size: TextureSize } | null): void {
    const change = this.#asked;
    this.#asked = true;
    if (spec?.lod === this.#want?.lod && spec?.size === this.#want?.size) return;
    if (spec === null) {
      this.clear();
      return;
    }
    if (change) for (const rig of this.#figures) this.#settle.add(rig);
    this.#want = spec;
    this.#failed = false;
    if (this.#lod !== spec.lod && this.#loading !== spec.lod) this.#loadModel(spec.lod);
    for (const maps of this.#maps) if (maps !== this.#worn && maps.size !== spec.size) this.#free(maps);
    this.#maps = this.#maps.filter(maps => maps === this.#worn || maps.size === spec.size);
    if (!this.#maps.some(maps => maps.size === spec.size)) this.#loadMaps(spec.size);
  }

  #warn(what: string, error: unknown): void {
    this.#failed = true;
    if (!this.#warned.has(what)) console.warn(`operators ${what}: ${error instanceof Error ? error.message : String(error)}`);
    this.#warned.add(what);
  }

  #loadModel(lod: OperatorLod): void {
    this.#loading = lod;
    const generation = this.#generation;
    this.#loaders.model(OPERATOR_GLB[lod]).then(gltf => {
      if (generation !== this.#generation || this.#want?.lod !== lod) {
        if (this.#loading === lod) this.#loading = null;
        disposeTree(gltf.scene);
        return;
      }
      this.#loading = null;
      // A LOD change: every figure goes back to its stand-in, then wears the new one as soon as it is in (`#settle`).
      if (this.#template) {
        for (const rig of this.#bodies.keys()) this.#settle.add(rig);
        this.#drop();
      }
      try {
        this.#adopt(gltf, lod);
      } catch (error) {
        // A glb that does not match operator-assets.json (a stale cached file): free what was built, keep the flat models.
        this.#template = gltf.scene;
        this.#drop();
        this.#warn(`LOD${lod}`, error);
        return;
      }
      this.#warmUp();
    }, (error: unknown) => {
      if (generation !== this.#generation) return;
      this.#loading = null;
      this.#warn(`LOD${lod}`, error);
    });
  }

  /** The kinds' templates from the glb: set materials, the attributes renamed, the gibs' index subsets. */
  #adopt(gltf: LoadedModel, lod: OperatorLod): void {
    for (const set of OPERATOR_SETS) {
      if (this.#materials.has(set)) continue;
      const material = operatorMaterial(set);
      material.aoMapIntensity = this.#occlusion;
      this.#materials.set(set, material);
    }
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    for (const kind of Object.keys(OPERATOR_MANIFEST.kinds)) this.#kinds.set(kind, this.#build(scene, kind));
    const loops = new Set(Object.entries(OPERATOR_MANIFEST.clips).filter(([, clip]) => clip.loop).map(([name]) => name));
    this.#clips = new ClipLibrary(gltf.animations, loops);
    for (const group of ['humanoid', 'machine'] as const) {
      for (const clip of group === 'humanoid' ? [...LOOPS, ...ONE_SHOTS] : ['idle', 'walk'] as const) {
        if (!this.#clips.get(group, clip)) throw new Error(`operators: no clip ${group}.${clip}`);
      }
    }
    this.#template = scene;
    this.#lod = lod;
  }

  /** One kind's template from a glb's scene: set materials, the attributes renamed, the gibs' index subsets. */
  #build(scene: THREE.Object3D, kind: string): KindTemplate {
    const holder = scene.getObjectByName(`${kind}__body`);
    if (!holder) throw new Error(`operators: ${kind} is missing`);
    const skinned: THREE.SkinnedMesh[] = [];
    holder.traverse(node => { if (node instanceof THREE.SkinnedMesh) skinned.push(node); });
    const skeleton = skinned[0]!.skeleton;
    const index = new Map(skeleton.bones.map((bone, i) => [bone, i]));
    const bones = skeleton.bones.map(bone => ({
      name: bone.name.replace(`${kind}__`, ''),
      parent: bone.parent instanceof THREE.Bone ? index.get(bone.parent) ?? -1 : -1,
      position: bone.position.clone(),
    }));
    const meshes = skinned.map(mesh => {
      const set = (mesh.material as THREE.Material).name as OperatorSet;
      if (!OPERATOR_SETS.includes(set)) throw new Error(`operators: ${kind} wears ${set}`);
      const geometry = mesh.geometry;
      const fx = geometry.getAttribute('_fx');
      if (fx) {
        geometry.deleteAttribute('_fx');
        geometry.setAttribute('fx', fx);
      }
      geometry.userData.shared = true;
      // Worn meshes cull by the kind's own sphere (`KindTemplate.bounds`); none is computed from the skinned vertices.
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2);
      (mesh.material as THREE.Material).dispose();
      mesh.material = this.#materials.get(set)!;
      // The template is drawn once where nobody sees it (the warm-up), whatever the camera's view.
      mesh.frustumCulled = false;
      // Warmed as the figures draw it: into the shadow maps too, with their depth material.
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = levelDepthSkinnedMat();
      return { geometry, set };
    });
    const template: KindTemplate = {
      kind, group: clipGroup(kind, scene), bones, boneInverses: skeleton.boneInverses, meshes, gibs: new Map(), bounds: new THREE.Sphere(),
      shadow: null,
    };
    template.gibs = gibGeometries(template);
    template.bounds = restBounds(template);
    // Made off the random draws (three's uuids take four each), as the glb's callback made no such geometry before.
    template.shadow = quietly(() => shadowGeometry(template));
    if (template.shadow) this.#casters.push({ meshes: skinned, template });
    // A rigid gib's program (a figure's torn-off limb) is warmed with the template: one per material.
    const gib = template.gibs.get('head');
    gib?.forEach((geometry, i) => {
      const mesh = new THREE.Mesh(geometry, this.#materials.get(meshes[i]!.set)!);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = levelDepthMat();
      holder.add(mesh);
    });
    return template;
  }

  /** The characters of the players about to be drawn: their models come in ahead of their figures. */
  cast(heroes: Iterable<HeroId>): void {
    for (const hero of heroes) this.#cast.add(hero);
    if (this.#ready) for (const hero of this.#cast) this.#loadHero(hero);
  }

  /**
   * A playable character's glb at the worn LOD, warmed as the operators' was before any figure wears it: until then
   * (and if it fails) its figures wear the player's own operator. It wears the shared `finish` set, so nothing else streams.
   */
  #loadHero(hero: HeroId): void {
    const lod = this.#lod;
    if (lod === null || this.#heroes.has(hero)) return;
    const entry: HeroModel = { root: null, template: null, warm: false };
    this.#heroes.set(hero, entry);
    const current = () => this.#heroes.get(hero) === entry;
    this.#loaders.model(heroGlb(hero, lod)).then(async gltf => {
      if (!current()) { disposeTree(gltf.scene); return; }
      gltf.scene.updateMatrixWorld(true);
      entry.root = gltf.scene;
      entry.template = this.#build(gltf.scene, hero);
      await (this.#loaders.compile?.(gltf.scene) ?? Promise.resolve()).catch(() => {});
      if (current()) await this.#loaders.warm?.(gltf.scene).catch(() => {});
      if (!current()) return;
      entry.warm = true;
      // At once, in view or not: a player seen as somebody else is worse than one that changes.
      for (const rig of this.#figures) if (rig.hero === hero) this.#settle.add(rig);
    }).catch((error: unknown) => {
      if (this.#warned.has(hero)) return;
      this.#warned.add(hero);
      console.warn(`character ${hero}: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /** What a figure wears: its character's model once that is in, its kind's until then. */
  #templateOf(rig: FigureRig): KindTemplate | undefined {
    return (rig.hero ? this.hero(rig.hero) : null) ?? this.#kinds.get(rig.kind);
  }

  #loadMaps(size: TextureSize): void {
    const maps: Maps = { size, sets: null, uploaded: 0, bytes: 0 };
    this.#maps.push(maps);
    const generation = this.#generation;
    Promise.all(OPERATOR_SETS.map(set => Promise.all(TEXTURE_MAPS.map(map => this.#loaders.texture(operatorMapUrl(set, size, map), ANISOTROPY[size])))
      .then(([albedo, normal, orm]) => [set, { albedo: albedo!, normal: normal!, orm: orm! }] as const))).then(sets => {
      if (generation !== this.#generation || !this.#maps.includes(maps)) {
        for (const [, set] of sets) for (const texture of Object.values(set)) texture.dispose();
        return;
      }
      maps.sets = new Map(sets);
    }, (error: unknown) => {
      if (generation !== this.#generation || !this.#maps.includes(maps)) return;
      this.#warn(`${size} maps`, error);
    });
  }

  #next(): Maps | null {
    return this.#maps.find(maps => maps.size === this.#want?.size && maps !== this.#worn && maps.sets !== null) ?? null;
  }

  /** Upload the next downloaded map; once all are up and the glb is in, put them on. Returns the map's GPU bytes, or 0 (none, or over `limit` bytes). */
  pump(limit = Infinity): number {
    const maps = this.#next();
    if (!maps?.sets) return 0;
    const total = OPERATOR_SETS.length * TEXTURE_MAPS.length;
    if (maps.uploaded >= total) {
      this.#wear();
      return 0;
    }
    const set = OPERATOR_SETS[Math.floor(maps.uploaded / TEXTURE_MAPS.length)]!;
    const texture = maps.sets.get(set)![TEXTURE_MAPS[maps.uploaded % TEXTURE_MAPS.length]!];
    const bytes = textureBytes(texture);
    if (bytes > limit) return 0;
    this.#loaders.upload(texture);
    if (texture instanceof THREE.CompressedTexture) texture.mipmaps = [];
    maps.bytes += bytes;
    maps.uploaded++;
    if (maps.uploaded === total) this.#wear();
    return bytes;
  }

  #warmUp(): void {
    const template = this.#template!, generation = this.#generation;
    const warmed = (this.#loaders.compile?.(template) ?? Promise.resolve()).catch(() => {})
      .then(() => (generation === this.#generation && this.#template === template ? this.#loaders.warm?.(template) : undefined));
    warmed.catch(() => {}).then(() => {
      if (generation !== this.#generation || this.#template !== template) return;
      this.#warm = true;
      this.#wear();
    });
  }

  /** Put the wanted size's maps on once they and a warm glb are in; free the size they replace. */
  #wear(): void {
    const maps = this.#next() ?? (this.#worn?.size === this.#want?.size ? this.#worn : null);
    if (!this.#template || !this.#warm || !maps?.sets || maps.uploaded < OPERATOR_SETS.length * TEXTURE_MAPS.length) return;
    if (maps !== this.#worn) {
      for (const [set, material] of this.#materials) wearMaps(material, maps.sets.get(set)!);
      if (this.#worn) this.#free(this.#worn);
      this.#maps = this.#maps.filter(m => m === maps);
      this.#worn = maps;
    }
    this.#ready = true;
    this.cast([...this.#figures].flatMap(rig => rig.hero ?? []));
  }

  #free(maps: Maps): void {
    for (const set of maps.sets?.values() ?? []) for (const texture of Object.values(set)) texture.dispose();
    maps.sets = null;
  }

  /** A figure that can wear an operator (render/figure.ts, while it lives): it wears one now if they are in, as it spawns. */
  enlist(rig: FigureRig): () => void {
    this.#figures.add(rig);
    if (rig.hero) this.cast([rig.hero]);
    if (this.#ready) this.#put(rig);
    return () => {
      this.#figures.delete(rig);
      this.#settle.delete(rig);
      this.#take(rig);
    };
  }

  /**
   * Every frame, before the scene is drawn: figures in play put their
   * operator on while the camera cannot see them (a figure already in view
   * keeps its stand-in until it is not; after a settings change, all at
   * once, `#settle`), then every worn operator follows its figure's pivots
   * and clips.
   */
  frame(camera: THREE.Camera): void {
    if (!this.#ready) return;
    let frustum: THREE.Frustum | null = null;
    for (const rig of this.#figures) {
      const template = this.#templateOf(rig);
      if (!template || this.#bodies.get(rig)?.template === template || rig.disposed || rig.lent.size > 0) continue;
      if (this.#settle.has(rig)) {
        this.#put(rig);
        continue;
      }
      frustum ??= _frustum.setFromProjectionMatrix(_matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!seen(rig.root, template.bounds, frustum)) this.#put(rig);
    }
    this.#settle.clear();
    for (const body of this.#bodies.values()) body.sync(this.#clips);
  }

  #put(rig: FigureRig): void {
    const template = this.#templateOf(rig);
    if (!template || this.#bodies.get(rig)?.template === template) return;
    this.#take(rig);
    const body = new OperatorBody(rig, template, rigid => this.#twins(template, rigid));
    this.#bodies.set(rig, body);
    if (template.shadow) this.#casters.push(body);
  }

  /**
   * Around the shadow pass (render/index.ts): `on`, each worn operator of more than one mesh draws once per cascade,
   * its first mesh on its kind's merged geometry (`KindTemplate.shadow`), the others out of the pass; off, back. The
   * meshes are siblings with one skeleton, bind matrix, sphere and depth material, drawn one after another, so the
   * one draw runs the same program on the same vertices and triangles in the same order. Also, `on` with `walk`
   * (High and Ultra: render/index.ts `_fightCpu`), every worn figure's subtrees that hold no caster are hidden
   * (`OperatorBody.bare`): three walks every shown node once per cascade, and a hidden one ends the walk there. Its
   * casters are drawn as before, in the same order. Off shows again whatever was hidden. No allocation.
   */
  shadowSwap(on: boolean, walk = false): void {
    for (let i = 0; i < this.#casters.length; i++) {
      const { meshes, template } = this.#casters[i]!;
      meshes[0]!.geometry = on ? template.shadow! : template.meshes[0]!.geometry;
      for (let k = 1; k < meshes.length; k++) meshes[k]!.castShadow = !on;
    }
    if (on) {
      if (walk) this.#bodies.forEach(this.#bare);
    } else {
      for (let i = 0; i < this.#hiddenCount; i++) {
        this.#hidden[i]!.visible = true;
        this.#hidden[i] = null;
      }
      this.#hiddenCount = 0;
    }
  }

  /**
   * A kind's shared twins, one per mesh, from the chain (`#skinned` or `#rigid`): for each mesh in turn the first
   * twin of its set made after the previous mesh's, or a new one. Their ids then rise in its meshes' order, so a
   * figure's meshes draw in the order its copies gave them (the operator's glb puts `kit` before `operator` on one
   * kind and after it on others).
   */
  #twins(template: KindTemplate, rigid: boolean): readonly THREE.Material[] {
    const key = `${template.kind}${rigid ? '|rigid' : ''}`;
    let twins = this.#kindTwins.get(key);
    if (!twins) {
      const chain = rigid ? this.#rigid : this.#skinned;
      let at = -1;
      twins = template.meshes.map(({ set }) => {
        let i = chain.findIndex((twin, k) => k > at && twin.name === set);
        // Made at a spawn, inside the step: off its random draws.
        if (i < 0) i = chain.push(quietly(() => twinMaterial(this.#materials.get(set)!))) - 1;
        at = i;
        return chain[i]!;
      });
      this.#kindTwins.set(key, twins);
    }
    return twins;
  }

  #take(rig: FigureRig): void {
    const body = this.#bodies.get(rig);
    if (!body) return;
    body.dispose();
    this.#bodies.delete(rig);
    const at = this.#casters.indexOf(body);
    if (at >= 0) this.#casters.splice(at, 1);
  }

  /** Every figure back to its stand-in (the glb is going, or another LOD replaces it). */
  #drop(): void {
    for (const rig of [...this.#bodies.keys()]) this.#take(rig);
    this.#ready = this.#warm = false;
    if (this.#template) disposeTree(this.#template);
    const kinds = [...this.#kinds.values()];
    for (const { root, template } of this.#heroes.values()) {
      if (root) disposeTree(root);
      if (template) kinds.push(template);
    }
    this.#heroes.clear();
    // The gibs share the meshes' attributes (freed with them above); only their index buffers are their own.
    for (const kind of kinds) for (const gibs of kind.gibs.values()) for (const gib of gibs) gib.dispose();
    // The merged shadow geometries own their attributes.
    for (const kind of kinds) kind.shadow?.dispose();
    this.#casters.length = 0;
    this.#template = null;
    this.#kinds.clear();
    this.#kindTwins.clear();
    this.#clips = null;
    this.#lod = null;
  }

  /** Free the glb, the materials and every map; every figure goes back to its flat model. */
  clear(): void {
    this.#generation++;
    this.#want = null;
    this.#loading = null;
    this.#failed = false;
    this.#settle.clear();
    this.#drop();
    for (const maps of this.#maps) this.#free(maps);
    this.#maps = [];
    this.#worn = null;
    for (const material of [...this.#materials.values(), ...this.#skinned, ...this.#rigid]) material.dispose();
    this.#materials.clear();
    this.#skinned.length = this.#rigid.length = 0;
  }

  get stats(): { textures: number; residentBytes: number; model: boolean; worn: number } {
    let textures = 0, residentBytes = 0;
    for (const maps of this.#maps) {
      textures += (maps.sets?.size ?? 0) * TEXTURE_MAPS.length;
      residentBytes += maps.bytes;
    }
    return { textures, residentBytes, model: this.#template !== null, worn: this.#bodies.size };
  }
}

const _frustum = new THREE.Frustum();
const _matrix = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

/** The camera can see the figure: its kind's worn bounds (`KindTemplate.bounds`) are in the frustum and it is shown. */
function seen(root: THREE.Object3D, bounds: THREE.Sphere, frustum: THREE.Frustum): boolean {
  for (let node: THREE.Object3D | null = root; node; node = node.parent) if (!node.visible) return false;
  if (!root.parent) return false;
  root.updateWorldMatrix(true, false);
  return frustum.intersectsSphere(_sphere.copy(bounds).applyMatrix4(root.matrixWorld));
}

/**
 * A sphere round the rest pose (skinned once on the CPU) that holds the kind
 * in any pose: each vertex may swing about the joint its limb hangs from
 * (a limb bone's first ancestor off the trunk), so it stays within that
 * joint's distance from the centre plus its own from the joint; a trunk
 * vertex stays where it is. `BOUNDS_MARGIN` covers the trunk's own moves.
 */
function restBounds(template: KindTemplate): THREE.Sphere {
  const armature = new THREE.Group();
  const bones = template.bones.map(({ position }) => {
    const bone = new THREE.Bone();
    bone.position.copy(position);
    return bone;
  });
  template.bones.forEach(({ parent }, i) => (parent >= 0 ? bones[parent]! : armature).add(bones[i]!));
  armature.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones, template.boneInverses);
  // Each bone's limb joint: the bone of its chain that hangs off the trunk (none for the trunk and a root).
  const joint = template.bones.map((_, i) => {
    let at = i;
    for (let up = template.bones[at]!.parent; up >= 0 && !TRUNK.has(template.bones[up]!.name); up = template.bones[at]!.parent) at = up;
    const { name, parent } = template.bones[at]!;
    return TRUNK.has(name) || parent < 0 ? null : bones[at]!.getWorldPosition(new THREE.Vector3());
  });
  const meshes = template.meshes.map(({ geometry }) => {
    const mesh = new THREE.SkinnedMesh(geometry);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  });
  // Each mesh skinned once (`skinnedPositions`, three's own arithmetic), for both the box and the reach.
  const positions = meshes.map(skinnedPositions);
  const box = new THREE.Box3();
  meshes.forEach((mesh, m) => {
    const own = new THREE.Box3(), points = positions[m]!;
    for (let v = 0; v < points.length; v += 3) own.expandByPoint(_skinned.set(points[v]!, points[v + 1]!, points[v + 2]!));
    box.union(own);
  });
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  let radius = 0;
  const vertex = new THREE.Vector3();
  meshes.forEach((mesh, m) => {
    const joints = mesh.geometry.getAttribute('skinIndex'), weights = mesh.geometry.getAttribute('skinWeight'), points = positions[m]!;
    for (let v = 0; v < joints.count; v++) {
      vertex.set(points[v * 3]!, points[v * 3 + 1]!, points[v * 3 + 2]!);
      let reach = vertex.distanceTo(sphere.center);
      for (let k = 0; k < 4; k++) {
        const at = weights.getComponent(v, k) > 0 ? joint[joints.getComponent(v, k)] : null;
        if (at) reach = Math.max(reach, at.distanceTo(sphere.center) + vertex.distanceTo(at));
      }
      radius = Math.max(radius, reach);
    }
    (mesh.material as THREE.Material).dispose();
  });
  sphere.radius = radius + BOUNDS_MARGIN;
  return sphere;
}

const _skinned = new THREE.Vector3();
const _base = new THREE.Vector3();
const _bone = new THREE.Vector3();
const _skinIndex = new THREE.Vector4();
const _skinWeight = new THREE.Vector4();

/**
 * Every vertex of a skinned mesh as `SkinnedMesh.getVertexPosition` gives it (x, y, z per vertex, as doubles), with each
 * bone's skinning matrix made once, not once per vertex weight: the same products of the same matrices in the same
 * order (three r170 `applyBoneTransform`), so the same numbers.
 */
function skinnedPositions(mesh: THREE.SkinnedMesh): Float64Array {
  const { skeleton, geometry } = mesh;
  const count = geometry.getAttribute('position').count;
  const matrices: (THREE.Matrix4 | undefined)[] = [];
  const out = new Float64Array(count * 3);
  for (let v = 0; v < count; v++) {
    THREE.Mesh.prototype.getVertexPosition.call(mesh, v, _skinned);
    _skinIndex.fromBufferAttribute(geometry.attributes.skinIndex as THREE.BufferAttribute, v);
    _skinWeight.fromBufferAttribute(geometry.attributes.skinWeight as THREE.BufferAttribute, v);
    _base.copy(_skinned).applyMatrix4(mesh.bindMatrix);
    _skinned.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const weight = _skinWeight.getComponent(k);
      if (weight === 0) continue;
      const bone = _skinIndex.getComponent(k);
      const matrix = matrices[bone] ??= new THREE.Matrix4().multiplyMatrices(skeleton.bones[bone]!.matrixWorld, skeleton.boneInverses[bone]!);
      _skinned.addScaledVector(_bone.copy(_base).applyMatrix4(matrix), weight);
    }
    _skinned.applyMatrix4(mesh.bindMatrixInverse);
    out[v * 3] = _skinned.x;
    out[v * 3 + 1] = _skinned.y;
    out[v * 3 + 2] = _skinned.z;
  }
  return out;
}

/**
 * Each gib bone's triangles, per mesh: those whose first corner's heaviest
 * bone is in the bone's subtree. They share the mesh's attributes, so a
 * gib uploads only its index buffer.
 */
function gibGeometries(template: KindTemplate): Map<string, THREE.BufferGeometry[]> {
  const out = new Map<string, THREE.BufferGeometry[]>();
  const under = (bone: number, root: number): boolean => {
    for (let b = bone; b >= 0; b = template.bones[b]!.parent) if (b === root) return true;
    return false;
  };
  // Each mesh's triangles by the heaviest bone of their first corner, found once (at the first gib bone) for all of them.
  let firsts: Int32Array[] | null = null;
  const heaviestFirsts = () => template.meshes.map(({ geometry }) => {
    const joints = geometry.getAttribute('skinIndex'), weights = geometry.getAttribute('skinWeight'), index = geometry.index!;
    const heaviest = (v: number) => {
      let best = 0, bone = 0;
      for (let k = 0; k < 4; k++) {
        const w = weights.getComponent(v, k);
        if (w > best) { best = w; bone = joints.getComponent(v, k); }
      }
      return bone;
    };
    const bones = new Int32Array(index.count / 3);
    for (let i = 0; i < index.count; i += 3) bones[i / 3] = heaviest(index.getX(i));
    return bones;
  });
  for (const name of GIB_BONES) {
    const root = template.bones.findIndex(b => b.name === name);
    if (root < 0) continue;
    firsts ??= heaviestFirsts();
    const inside = template.bones.map((_, bone) => under(bone, root));
    out.set(name, template.meshes.map(({ geometry }, m) => {
      const index = geometry.index!, first = firsts![m]!;
      const kept: number[] = [];
      for (let i = 0; i < index.count; i += 3) {
        if (inside[first[i / 3]!] ?? under(first[i / 3]!, root)) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
      }
      const gib = new THREE.BufferGeometry();
      for (const [key, attribute] of Object.entries(geometry.attributes)) gib.setAttribute(key, attribute);
      gib.setIndex(kept);
      gib.userData.shared = true;
      gib.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
      return gib;
    }));
  }
  return out;
}

/**
 * The attributes the shadow pass's skinned depth program reads (`levelDepthSkinnedMat`, three's depth shader):
 * the positions and skin, and the uv its map's varying is made from (the map is never sampled).
 */
export const SHADOW_ATTRIBUTES = ['position', 'uv', 'skinIndex', 'skinWeight'] as const;

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** An attribute's elements as stored: the typed array, the elements per vertex in it and the attribute's first. */
function rawLayout(attribute: Attribute): { array: THREE.TypedArray; stride: number; offset: number } {
  return attribute instanceof THREE.InterleavedBufferAttribute
    ? { array: attribute.data.array, stride: attribute.data.stride, offset: attribute.offset }
    : { array: attribute.array, stride: attribute.itemSize, offset: 0 };
}

/**
 * A kind's meshes as one geometry for the shadow pass (`KindTemplate.shadow`): each attribute of
 * `SHADOW_ATTRIBUTES` as the meshes store it (the glb's quantised, interleaved layout, copied element for element,
 * never through `getX`, which would denormalise), one after another, and their triangles in order, each mesh's
 * indices moved past the vertices before it. Null for one mesh, or meshes that do not share a layout.
 */
export function shadowGeometry(template: KindTemplate): THREE.BufferGeometry | null {
  const parts = template.meshes.map(({ geometry }) => geometry);
  if (parts.length < 2) return null;
  const counts = parts.map(geometry => geometry.getAttribute('position').count);
  const fits = parts.every((geometry, i) => geometry.index !== null && geometry.index.count === geometry.index.array.length
    && Object.keys(geometry.morphAttributes).length === 0 && geometry.drawRange.start === 0 && geometry.drawRange.count === Infinity
    && SHADOW_ATTRIBUTES.every(name => {
      const attribute = geometry.getAttribute(name) as Attribute | undefined, first = parts[0]!.getAttribute(name) as Attribute | undefined;
      if (!attribute || !first || attribute.count !== counts[i]) return false;
      const own = rawLayout(attribute), base = rawLayout(first);
      return own.array.length === counts[i]! * own.stride && own.array.constructor === base.array.constructor && own.stride === base.stride
        && own.offset === base.offset && attribute.itemSize === first.itemSize && attribute.normalized === first.normalized
        && (attribute instanceof THREE.InterleavedBufferAttribute) === (first instanceof THREE.InterleavedBufferAttribute)
        && (attribute as THREE.BufferAttribute).gpuType === (first as THREE.BufferAttribute).gpuType;
    }));
  if (!fits) return null;
  const total = counts.reduce((sum, count) => sum + count, 0);
  const merged = new THREE.BufferGeometry();
  for (const name of SHADOW_ATTRIBUTES) {
    const first = parts[0]!.getAttribute(name) as Attribute, { array: base, stride, offset } = rawLayout(first);
    const array = new (base.constructor as new (length: number) => THREE.TypedArray)(total * stride);
    let at = 0;
    for (const geometry of parts) {
      const own = rawLayout(geometry.getAttribute(name) as Attribute).array;
      array.set(own, at);
      at += own.length;
    }
    if (first instanceof THREE.InterleavedBufferAttribute) {
      merged.setAttribute(name, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(array, stride), first.itemSize, offset, first.normalized));
    } else {
      const attribute = new THREE.BufferAttribute(array, first.itemSize, first.normalized);
      attribute.gpuType = first.gpuType;
      merged.setAttribute(name, attribute);
    }
  }
  // 32-bit when an index reaches 65535: in 16 bits that is WebGL2's primitive-restart index.
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(parts.reduce((sum, geometry) => sum + geometry.index!.count, 0));
  let at = 0, start = 0;
  parts.forEach((geometry, i) => {
    const own = geometry.index!.array;
    for (let k = 0; k < own.length; k++) index[at++] = own[k]! + start;
    start += counts[i]!;
  });
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.userData.shared = true;
  // As the meshes' (never read: a worn mesh culls by its kind's sphere, the template by none).
  merged.boundingSphere = parts[0]!.boundingSphere!.clone();
  return merged;
}

const _q = new THREE.Quaternion();

/**
 * An operator worn by one figure: its bones (children of the figure's root,
 * mirroring the pivots), the skinned meshes on the figure's own tinted
 * copies of the set materials, and the prop moved into its hand. The flat
 * model's surfaces stay where they are, on `HIT_LAYER`.
 */
export class OperatorBody {
  readonly rig: FigureRig;
  readonly template: KindTemplate;
  readonly bones: THREE.Bone[];
  /** Per bone, the pivot or node it mirrors, or null for a bone of its own (the chest, the feet, the rotors). */
  readonly sources: (THREE.Object3D | null)[];
  readonly skeleton: THREE.Skeleton;
  readonly meshes: THREE.SkinnedMesh[];
  readonly armature = new THREE.Group();
  /** Where the prop sits in the hand: its grip in the gun glove's fist (`FIST`), laid as the weapon group lays it, under the forearm's bone. */
  readonly socket = new THREE.Group();
  /** Where the grip hand and the support hand hold the prop in hand, in the prop's frame (`PROP_HOLDS`). */
  readonly #grip = new THREE.Vector3();
  readonly #support = new THREE.Vector3();
  readonly #gibs: THREE.Mesh[] = [];
  #prop: THREE.Object3D | null = null;
  /** The kind's shared twins of the set materials, per mesh, for the skinned meshes or the rigid gibs (`OperatorAssets.#twins`). */
  readonly #twins: (rigid: boolean) => readonly THREE.Material[];

  constructor(rig: FigureRig, template: KindTemplate, twins: (rigid: boolean) => readonly THREE.Material[]) {
    this.rig = rig;
    this.template = template;
    this.#twins = twins;
    this.armature.name = 'operator';
    this.bones = template.bones.map(({ name, position }) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.copy(position);
      return bone;
    });
    template.bones.forEach(({ parent }, i) => (parent >= 0 ? this.bones[parent]! : this.armature).add(this.bones[i]!));
    this.sources = template.bones.map(({ name }) => rig.parts[name as keyof typeof rig.parts] ?? rig.root.getObjectByName(name) ?? null);
    this.skeleton = new THREE.Skeleton(this.bones, template.boneInverses);
    const worn = twins(false);
    this.meshes = template.meshes.map(({ geometry, set }, i) => {
      const mesh = new THREE.SkinnedMesh(geometry, worn[i]!);
      // The figure's tinted copy while it flashes.
      rig.wear(mesh, worn[i]!);
      mesh.name = `operator ${set}`;
      mesh.bind(this.skeleton, new THREE.Matrix4());
      // Culled per camera and per shadow cascade by the kind's sphere, never by its skinned vertices.
      mesh.boundingSphere = template.bounds;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = levelDepthSkinnedMat();
      // Rays test the flat model; a skinned mesh's own test would skin every vertex on the CPU.
      mesh.raycast = () => {};
      this.armature.add(mesh);
      return mesh;
    });
    // The prop leaves the weapon group for the hand (`#holdProp`): the next scene update walks the whole figure.
    staleFigure(rig.root);
    rig.root.add(this.armature);
    rig.worn = true; rig.armature = this.armature;
    rig.dress(true);
    const fore = this.bones[template.bones.findIndex(b => b.name === 'foreR')];
    if (fore && rig.parts.gunMount) fore.add(this.socket);
    rig.onWeapon = () => this.#holdProp();
    rig.onLend = part => this.#lend(part);
    this.#holdProp();
    this.sync(null);
  }

  /**
   * The prop in hand into the socket, laid as the figure's weapon group lays
   * it (render/figure.ts `setWeapon`): a Blender gun at its true size with
   * its grip in the fist, a flat prop by its origin (its grip).
   */
  #holdProp(): void {
    const prop = this.rig.prop();
    if (this.#prop && this.#prop !== prop) this.#returnProp();
    if (!prop || !this.socket.parent) return;
    const weapon = prop.parent;
    if (!weapon) return;
    this.#prop = prop;
    const hold = prop.name.startsWith('prop__') ? PROP_HOLDS[weapon.name] : undefined;
    const scale = hold ? OPERATOR_PROP_SCALE : 1;
    this.socket.quaternion.copy(weapon.quaternion);
    this.socket.scale.setScalar(scale);
    this.#grip.fromArray(hold?.grip ?? [0, 0, 0]);
    this.socket.position.copy(FIST).sub(_g.copy(this.#grip).multiplyScalar(scale).applyQuaternion(this.socket.quaternion));
    this.#support.fromArray(hold?.support ?? (weapon.name === 'pistol' ? FLAT_PISTOL_SUPPORT : FLAT_LONG_SUPPORT));
    prop.userData.operatorHome = weapon;
    this.socket.add(prop);
  }

  #returnProp(): void {
    const prop = this.#prop, home = prop?.userData.operatorHome as THREE.Object3D | undefined;
    if (prop && home && prop.parent === this.socket) home.add(prop);
    this.#prop = null;
  }

  /**
   * A piece of the figure goes to the debris: the gun takes its prop back
   * (so does a limb that carries it, the gun arm or the torso, as on Low),
   * a limb takes a rigid copy of its part of the operator (in its rest pose),
   * and the body's bones under it fold away.
   */
  #lend(part: THREE.Object3D): void {
    const home = this.#prop?.userData.operatorHome as THREE.Object3D | undefined;
    if (home && attached(home, part)) this.#returnProp();
    const at = this.sources.indexOf(part);
    const name = this.template.bones[at]?.name;
    const gibs = name ? this.template.gibs.get(name) : undefined;
    if (!gibs) return;
    // Rigid twins and copies of their own: on the skinned meshes' materials, every switch between a body and a gib in
    // the draw list looked the program up again (three keys it on skinning).
    const rigid = this.#twins(true);
    gibs.forEach((geometry, i) => {
      const gib = new THREE.Mesh(geometry, rigid[i]!);
      // A limb is torn off inside the step: its copies are made off the step's random draws (`quietly`).
      quietly(() => this.rig.wear(gib, rigid[i]!));
      gib.name = `operator gib ${name}`;
      // The geometry's (quantised) space to the bone's: its inverse bind matrix.
      gib.matrixAutoUpdate = false;
      gib.matrix.copy(this.template.boneInverses[at]!);
      gib.castShadow = true;
      gib.customDepthMaterial = levelDepthMat();
      gib.raycast = () => {};
      part.add(gib);
      this.#gibs.push(gib);
    });
  }

  /** Follow the pivots (and nodes), times the clips' deltas; a bone whose source left the figure folds to nothing. */
  sync(clips: ClipLibrary | null): void {
    const { rig, template } = this, motion: OperatorMotion = rig.motion;
    for (let i = 0; i < template.bones.length; i++) {
      const { name, position } = template.bones[i]!, bone = this.bones[i]!, source = this.sources[i];
      if (source) {
        if (!attached(source, rig.root) || !source.visible) {
          bone.scale.setScalar(1e-4);
          continue;
        }
        bone.position.copy(source.position);
        bone.quaternion.copy(source.quaternion);
        bone.scale.copy(source.scale);
      } else {
        bone.position.copy(position);
        bone.quaternion.identity();
        bone.scale.setScalar(1);
      }
      if (!source && sway(bone, name, motion, i)) continue;
      if (name.includes('-rotor')) {
        bone.quaternion.multiply(_q.setFromAxisAngle(_up, name.endsWith('F') === name.includes('wingL') ? motion.spin : -motion.spin));
      } else if (clips && motion.group !== 'drone') {
        bone.quaternion.multiply(motion.delta(clips, name, _q));
        if (motion.grounded && (name === 'footL' || name === 'footR')) {
          // Counter-rotate a planted boot. Blend back to the authored toe roll in the swing.
          const shin = bone.parent!, thigh = shin.parent!;
          const plant = 1 - (name === 'footL' ? motion.swingL : motion.swingR);
          _q.multiplyQuaternions(thigh.quaternion, shin.quaternion).invert();
          bone.quaternion.slerp(_q, plant);
        }
      }
    }
    if (motion.group === 'humanoid' && this.#prop && (motion.carry === 'long' || motion.carry === 'pistol') && motion.aim > 0.02) this.#reach(motion);
  }

  /**
   * The support hand on the gun (two-bone IK on the left arm's bones, never
   * its pivots): as the figure aims, the left hand goes to the foregrip of
   * a long gun, or round the grip hand on a pistol, the elbow down and out.
   */
  #reach(motion: OperatorMotion): void {
    const at = (name: string) => this.bones[this.template.bones.findIndex(b => b.name === name)];
    const upper = at('upperL'), fore = at('foreL');
    if (!upper || !fore || upper.scale.x < 0.5) return;
    this.rig.root.updateWorldMatrix(true, false);
    this.armature.updateMatrixWorld(true);
    const shoulder = upper.getWorldPosition(_s), scale = this.rig.root.matrixWorld.getMaxScaleOnAxis();
    const a = 0.3 * scale, b = 0.29 * scale;
    // The handguard where the arm reaches it; with the gun arm straight out (the game's aim pose) it often
    // does not, and the hand takes the gun as far forward of the grip as it reaches, or cups the grip hand.
    const grip = this.socket.localToWorld(_g.copy(this.#grip)), target = this.socket.localToWorld(_t.copy(this.#support));
    const reach = (a + b) * 0.98;
    if (target.distanceTo(shoulder) > reach) {
      const along = _d.subVectors(target, grip), from = _o.subVectors(grip, shoulder);
      const qa = along.lengthSq(), qb = 2 * from.dot(along), qc = from.lengthSq() - reach * reach, disc = qb * qb - 4 * qa * qc;
      const t = disc < 0 || qa < 1e-8 ? 0 : Math.min(1, Math.max(0, (-qb + Math.sqrt(disc)) / (2 * qa)));
      target.copy(grip).addScaledVector(along, t);
    }
    const toTarget = _u.subVectors(target, shoulder);
    const d = Math.min(Math.max(toTarget.length(), Math.abs(a - b) + 1e-3), a + b - 1e-3);
    toTarget.normalize();
    // The elbow hangs down and out, away from the chest.
    const pole = _v.set(-0.5, -1, -0.2).transformDirection(this.rig.root.matrixWorld);
    pole.addScaledVector(toTarget, -pole.dot(toTarget)).normalize();
    const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    const elbow = _e.copy(shoulder).addScaledVector(toTarget, a * cos).addScaledVector(pole, a * sin);
    const hand = _h.copy(shoulder).addScaledVector(toTarget, d);
    const weight = Math.min(1, motion.aim);
    aimBone(upper, _w.subVectors(elbow, shoulder).normalize(), weight);
    upper.updateMatrixWorld(true);
    aimBone(fore, _w.subVectors(hand, fore.getWorldPosition(_f)).normalize(), weight);
  }

  /**
   * For one shadow pass (`OperatorAssets.shadowSwap`), hide what casts nothing, into `hidden` from slot `at` (returns
   * the next free one): the flat model's pivots (its surfaces on `HIT_LAYER`, stubs, anchors, the weapon group) and
   * the bones (the socket, the prop: render/figure.ts `propMesh`); the skinned meshes stay. Not while a piece is lent
   * (the debris casts all its meshes, a prop's too) or a gib rides a pivot (a lend the debris refused leaves it on the
   * figure); the bones not while the socket holds a caster (a prop back from the debris, put in the hand of the next
   * LOD's body).
   */
  bare(hidden: (THREE.Object3D | null)[], at: number): number {
    const { rig } = this, pivots = rig.parts.hips ?? rig.parts.torso;
    if (rig.disposed || rig.lent.size > 0 || this.#gibs.length > 0 || !pivots || pivots.parent !== rig.root) return at;
    if (pivots.visible) {
      pivots.visible = false;
      hidden[at++] = pivots;
    }
    if (casts(this.socket)) return at;
    const nodes = this.armature.children;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!;
      if (!(node as THREE.Bone).isBone || !node.visible) continue;
      node.visible = false;
      hidden[at++] = node;
    }
    return at;
  }

  /** Back to the flat model: its surfaces drawn again, the prop in its weapon group, the operator's pieces gone. */
  dispose(): void {
    // The prop goes back to its weapon group, under the figure's pivots.
    staleFigure(this.rig.root);
    this.#returnProp();
    this.rig.dress(false);
    for (const gib of this.#gibs) gib.removeFromParent();
    this.#gibs.length = 0;
    this.armature.removeFromParent();
    this.skeleton.dispose();
    this.rig.onWeapon = this.rig.onLend = null;
    this.rig.worn = false; this.rig.armature = null;
    this.rig.disown();
  }
}

const _up = new THREE.Vector3(0, 1, 0);

/**
 * The bones a design adds to its body, moved by what they are called: capes, lanterns and scarves (`sway`), fans and
 * rotors (`spin`, their axis after it, `B` for backwards), a jaw. Looks only. False for any other bone.
 */
export function sway(bone: THREE.Bone, name: string, motion: OperatorMotion, i: number): boolean {
  const { time, pace } = motion;
  if (name.startsWith('sway')) bone.rotation.set(0.07 * Math.sin(time * 1.9 + i) - 0.22 * pace, 0, 0.07 * Math.sin(time * 1.5 + i * 2.3));
  else if (name.startsWith('spin')) {
    const angle = time * 7 * (name.endsWith('B') ? -1 : 1), axis = name.charAt(4);
    bone.rotation.set(axis === 'X' ? angle : 0, axis === 'Y' ? angle : 0, axis === 'Z' ? angle : 0);
  } else if (name === 'jaw') bone.rotation.set(0.06 + 0.04 * Math.sin(time * 1.7) + (motion.shots.has('melee') ? 0.3 : 0), 0, 0);
  else return false;
  return true;
}
/** The gun glove's fist in its forearm bone's frame (tools/blender/characters/body.py `glove`, the grip's hollow): a prop's grip goes there. */
export const FIST = new THREE.Vector3(0, -0.3, 0.02);
/** The Blender props are built a quarter over size for the flat figures (tools/weapons/build.mjs `PROP_SCALE`); an operator holds them at their true size. */
export const OPERATOR_PROP_SCALE = 0.8;
/**
 * Each Blender prop's grip (the fist's place on it) and where the support
 * hand holds it (a long gun's handguard or pump, round the grip hand on a
 * pistol), in the prop's frame as built (forward +z, up +y), measured from
 * public/models/weapons.glb.
 */
export const PROP_HOLDS: Readonly<Record<string, { grip: Vec3; support: Vec3 }>> = {
  r4c: { grip: [0, -0.08, 0.01], support: [0, -0.02, 0.42] },
  rifle: { grip: [0, -0.08, 0.07], support: [0, -0.01, 0.4] },
  shotgun: { grip: [0, -0.08, -0.04], support: [0, -0.03, 0.32] },
  sniper: { grip: [0, -0.07, -0.11], support: [0, -0.03, 0.34] },
  lmg: { grip: [0, -0.08, -0.04], support: [0, -0.035, 0.34] },
  pistol: { grip: [0, -0.07, 0.08], support: [-0.04, -0.09, 0.07] },
  knife: { grip: [0, 0.01, 0.04], support: [0, 0.01, 0.04] },
  blade: { grip: [0, 0.01, 0], support: [0, 0.01, 0] },
};
/** A flat prop's support hold (render/figure.ts props: the grip at the origin, +z forward). */
const FLAT_LONG_SUPPORT: Vec3 = [0, -0.04, 0.36];
const FLAT_PISTOL_SUPPORT: Vec3 = [-0.035, -0.07, -0.01];
const _g = new THREE.Vector3();
const _s = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3();
const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();
const _d = new THREE.Vector3(), _o = new THREE.Vector3();
const _world = new THREE.Quaternion(), _parent = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _was = new THREE.Quaternion();
const _down = new THREE.Vector3(0, -1, 0), _dir = new THREE.Vector3();

/** Turn a limb bone so its length (its -y) points along `dir` in the world, by the shortest turn from where it points, `weight` of the way. */
function aimBone(bone: THREE.Bone, dir: THREE.Vector3, weight: number): void {
  bone.getWorldQuaternion(_world);
  _dir.copy(_down).applyQuaternion(_world);
  _turn.setFromUnitVectors(_dir, dir);
  _world.premultiply(_turn);
  bone.parent!.getWorldQuaternion(_parent);
  _was.copy(bone.quaternion);
  bone.quaternion.copy(_parent.invert().multiply(_world));
  if (weight < 1) bone.quaternion.copy(_was.slerp(bone.quaternion, weight));
}

/** `node` or a node under it is a mesh, line or points that casts: three's shadow pass may draw it. */
function casts(node: THREE.Object3D): boolean {
  if (node.castShadow && ((node as THREE.Mesh).isMesh || (node as THREE.Line).isLine || (node as THREE.Points).isPoints)) return true;
  const children = node.children;
  for (let i = 0; i < children.length; i++) if (casts(children[i]!)) return true;
  return false;
}

function attached(part: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = part; node; node = node.parent) if (node === root) return true;
  return false;
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse(node => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
    if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
  });
}
