import * as THREE from 'three';
import { installDisplays } from './displays';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FOG_UNIFORMS, fogAt, setAtmosphere } from './atmosphere';
import { GRADE, LIGHT, SURF } from './palette';
import { Composite, RIG_DEPTH } from './postfx';
import {
  BAKE_UNIFORMS, GRID_FLOOR, GRID_UNIFORMS, GRID_VIEW_FLOOR, OPERATOR_AO, casterGroups, fixUv, hiddenMat, levelDepthMat, realMat, realMaterials, setAoAlpha, setNightRim, signsMat, skyMat, standInGrid,
  standInLightmap, standInMaps, surfMat, glowMat, wearMaps,
} from './materials';
import { BAKE_FILE, bakeFor, bakedTriangles, wearLightmapUVs } from './lightmap';
import { dropLayout, postLayout } from './lightmapJob';
import { bakeLayoutSteps, laidOut } from './lightmapLayout';
import { ANTIALIAS_SPEC, AO_SCALE, PRESET_VALUES, SHADOW_SPEC, VIEW_SCALE, fightCpuPaths } from './quality';
import { GpuFences, MatchClock } from './pacing';
import { aimShadowBox, cascadeCentre, sizeShadowBox } from './shadows';
import { disposeSky, loadSky } from './sky';
import { TEXTURE_SETS, TEXTURE_SIZE, resolveMaterial, setInfo, setsFor } from './surfaces';
import { BakeStreamer, TextureStreamer, fetchGrid, ktx2Loader, lightmapLoader, warmCompressedUploads } from './textures';
import { WeaponAssets, weaponTextureSize } from './weapons';
import { FX_UNIFORMS, FxAssets, fxLateTemplate, fxTemplate, fxTextureSize } from './fx';
import { useOperatorSource, usePropSource } from './figure';
import { OperatorAssets, disposeSkinnedDepthProbe, operatorWant, skinnedDepthProbe } from './operators';
import { PropAssets, dressingSets, propTextureSize } from './props';
import type { PostFX } from './postfx';
import type { SkyUniforms } from './materials';
import type { GfxValues, ShadowBox } from './quality';
import type { SkyAssets, SkySource } from './sky';
import type { TextureSet } from './surfaces';
import type { BakedLight, LoadBake } from './textures';
import type { BakeInfo, BakedTriangles, LightmapLayout } from './lightmap';
import type { LayoutTicket } from './lightmapJob';
import type { PropRequest } from './props';
import type { Level, LevelSurface, Mood } from '../types';

export { TONE, TONE_HEX, WHITE_HEX, SMOKE_HEX, SURF, BLOOD } from './palette';
export { surfMat, glowMat, charMat, bladeMaterial, toneMat, unlitMat, cloudMat } from './materials';
export { boxGeo, cylGeo, sphereGeo, coneGeo, torusGeo, starGeo, ringGeo } from './prims';
export { makeFigure, makeWeaponProp, makeNameTag } from './figure';
export type { PostFX } from './postfx';

/** Half-width of Low's shadow box in metres; it follows the camera instead of covering the level. */
const SHADOW_EXTENT = 35;
/** Enough IBL to stop GLB metal reading as black, not enough to gloss up the toon look. */
const ENV_INTENSITY = 0.35;
/**
 * Realistic tiers, once the map's sky is in: the sky's own PMREM at full
 * strength. The GLB characters get it on top of the sky probe every material
 * gets, which is double the physical sky fill on them alone; that keeps
 * enemies readable in shade (VISUALS.md, readability guardrail).
 */
const REAL_ENV_INTENSITY = 1;
/**
 * Realistic exposure before the mood's own EV. The sky data puts a white
 * horizontal surface in full sun at radiance 1, which AgX shows at 77 % of
 * full scale; this lifts it to 80 % and keeps shade from sinking. The flat
 * palette's bright albedos then sit high on AgX's shoulder, where it
 * desaturates, so each map sets a fraction of a stop less (the levels' moods):
 * House most, for a deeper evening and a green lawn.
 */
const REAL_EXPOSURE = 1.2;
/** The visible sky's lift overhead on realistic tiers (materials.ts `skyMat`); the lighting stays physical. */
const SKY_GAIN = 1.6;
const SKY_SATURATION = 1.3;
/**
 * The realistic fog (and the sky's horizon band) is the physical horizon's
 * brightness in the hue of the mood's own fog colour: House's warm haze,
 * Downtown's cool morning. AgX desaturates it at that brightness, so its
 * colour is pushed this far from grey first; at 1 Downtown's haze reads grey.
 */
const HAZE_CHROMA = 1.5;
/**
 * Share of the sky probe's colour kept on realistic tiers. The probe is sky
 * only, and a clear sky is deep blue, so shade came out navy (grey concrete
 * more saturated than the sky above it). In a real street the sunlit walls
 * and ground bounce warm light into that shade. The probe keeps its
 * brightness and loses some of its blue. Where a map is baked (R3) the bake
 * carries that bounce instead; the probe still lights backdrops, and Medium's
 * level times its AO map.
 */
const PROBE_CHROMA = 0.6;
/** Towards the sun when a mood sets none; `tools/blender/sky.py` renders training's sky with it. */
export const SUN_DIR = new THREE.Vector3(0.38, 0.82, 0.42).normalize();
/** Far plane and sky-dome radius in metres at the "normal" view distance; both scale with it. */
const FAR = 420;
/** The camera's near plane: the view model is kept beyond it wherever it is in view (weapons/models.ts, `REAL_AIM_DEPTH`). */
export const NEAR = 0.08;
const SKY_RADIUS = 380;
/** Fog range for a mood that sets none. Per-map ranges live on each level's mood. */
const FOG_NEAR = 50;
const FOG_FAR = 190;
/**
 * Streamed map uploads are spaced out in time (`_streamTextures`), so a map
 * textures as fast on a 60 Hz screen or under an FPS cap as at 144 Hz. The
 * download and the transcode are off the main thread; the upload is not, and
 * when maps come faster than the browser's GPU process takes them, one upload
 * blocks until it catches up: on an M4 Pro (ANGLE Metal, Ultra) a 1K or 2K
 * map every 8 ms frame piled up into 25-200 ms stalls. At least
 * `UPLOAD_GAP_MS` apart and at most `UPLOAD_BYTES_PER_MS` on average (a 2K
 * map about every 47 ms, a 1K or 512 one every 24 ms: 60 MB/s), an upload
 * costs 0.1-0.6 ms. An upload slower than `UPLOAD_SLOW_MS` shows the GPU
 * process is behind anyway (a busier machine): the gaps then double, up to 4
 * times, for the rest of that stream.
 */
export const UPLOAD_GAP_MS = 24;
const UPLOAD_BYTES_PER_MS = 6e4;
const UPLOAD_SLOW_MS = 4;
/**
 * A slot uploads several streamed items, from one stream or the next ones in
 * line, as long as they sum to at most a gap's worth of the average rate
 * (`UPLOAD_GAP_MS` × `UPLOAD_BYTES_PER_MS`, 1.44 MB: eight 512 maps, two 1K
 * ones) and the slot has spent under `SLOT_PACK_MS` uploading; the gap after
 * it follows the slot's sum as it follows one map's bytes. A bigger item
 * still goes alone, first in a slot, as before.
 */
export const SLOT_BYTES = UPLOAD_GAP_MS * UPLOAD_BYTES_PER_MS;
const SLOT_PACK_MS = 2;
/**
 * The wait after a level load or a look change before the first upload. The
 * GPU process is still busy with the new level's buffers and programs then,
 * and an upload in that time waited 60-130 ms for it (Ultra, second and later
 * maps of a session); half a second later none did.
 */
export const UPLOAD_SETTLE_MS = 500;
/** Script a slot spends laying a bake's charts out (`_layBake`): a map's layout takes several slots, no frame a long one. */
const LAYOUT_STEP_MS = 4;

/**
 * A map's bake fades in over this long (eased) once it is on the GPU, so the
 * light does not pop: indoors the bake is about half the probe's light, and a
 * short fade reads as the room dimming at spawn.
 */
export const BAKE_FADE_MS = 1500;
/**
 * three's shader checks (`renderer.debug.checkShaderErrors`): on in development and the tests, off in a production
 * build (Next inlines `NODE_ENV`). With them on, three reads each program's link status and its three logs at its
 * first use: blocking queries that wait for the link. The programs and what they draw are the same either way; off,
 * a shader that fails to link only goes unreported (no `diagnostics`, no console error).
 */
export const CHECK_SHADER_ERRORS = process.env.NODE_ENV !== 'production';

/**
 * The room environment's PMREM (`fromScene`), its scene's programs linking side by side: at fromScene's first draw
 * (its cube target and tone mapping set, as for the room's draws) the room is compiled (three's `compile`, no
 * query), so the room's programs link while the background box's links and draws. The same programs (their keys
 * are made as at the room's own draws), objects and pixels as `pmrem.fromScene(room, 0.04)`.
 */
export function roomEnvironment(three: THREE.WebGLRenderer, pmrem: THREE.PMREMGenerator, room: THREE.Scene): THREE.WebGLRenderTarget {
  const render = three.render;
  three.render = function (scene, camera) {
    three.render = render;
    three.compile(room, camera);
    render.call(three, scene, camera);
  };
  try {
    return pmrem.fromScene(room, 0.04);
  } finally {
    three.render = render;
  }
}
/**
 * Point lights the realistic tiers' shots and blasts share (R5): always in
 * the scene there, at zero until an effect takes one, since a light count is
 * part of every lit program and a change would recompile them all mid-match.
 * One: every lit fragment pays for each light, lit or not (0.1 ms a light on
 * Ultra at 2880 x 1800), and a blast takes it from a shot. Low has none.
 */
export const FX_LIGHTS = 1;
/** The weapon rig's fixed vertical FOV (V8). The world keeps its own, speed kick and all. */
export const VIEW_MODEL_FOV = 65;
const _follow = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _size = new THREE.Vector2();
const _tint = new THREE.Color();
const _haze = new THREE.Color();
const _grey = new THREE.Vector3();
const _irradiance = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const luminance = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * A caster drawn with the view models' warm-up, so the shadow pass's depth
 * program for the characters (three's own, front-faced) is linked at the menu
 * too, not with a wave's first spawn in a cascade.
 */
const SHADOW_PROBE = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
SHADOW_PROBE.castShadow = true;

/**
 * A root whose shader work is held off a match's frames (`Renderer._compiles`,
 * `_warmups`); `valid` is false once it was freed. `inMatch`: its warm-up draw
 * may also run in a live match once its quiet start is over. `own`: work that
 * is not the world pass's (the soft layer's sprites, the post passes), which
 * compiles and draws itself where it draws in a frame, in place of the root
 * compiled for the scene and drawn in it.
 */
interface Warmup {
  root: THREE.Object3D;
  done: () => void;
  valid: () => boolean;
  inMatch: boolean;
  drawn: boolean;
  own?: OwnWarmup;
}

/** A warm-up's own compile (returns the materials, as `three.compile` does) and its unseen draw. */
interface OwnWarmup {
  compile(): THREE.Material[];
  draw(): void;
}

/** Vertex colours that have gone to the GPU (`wearColours`). */
const uploadedColours = new WeakSet<THREE.BufferAttribute>();

/** White vertex colours shared by every level mesh without its own: one buffer on the GPU, as long as the longest. */
let whiteColours: THREE.BufferAttribute | null = null;

/**
 * The realistic materials' vertex colours (level/build.ts `BuildOpts.tint`),
 * put on a level mesh when a realistic look goes on: its own, or the shared
 * white (a draw reads only its own vertices' share of it).
 */
function wearColours({ mesh, colours }: LevelSurface): void {
  const geometry = mesh.geometry;
  if (geometry.getAttribute('color')) return;
  const count = geometry.getAttribute('position').count;
  let attribute: THREE.BufferAttribute;
  if (colours) attribute = new THREE.BufferAttribute(colours, 3);
  else {
    if (!whiteColours || whiteColours.count < count) whiteColours = new THREE.BufferAttribute(new Float32Array(3 * count).fill(1), 3);
    attribute = whiteColours;
  }
  attribute.onUpload(function (this: THREE.BufferAttribute) { uploadedColours.add(this); });
  geometry.setAttribute('color', attribute);
}

/**
 * The flat look draws no vertex colour: take a level mesh's off while it has
 * never been drawn (the first level is built before the quality goes on), so
 * Low never uploads them. Once uploaded they stay (a desktop that switched to
 * Low): a removed attribute's buffer would outlive its geometry's disposal.
 */
function shedColours({ mesh }: LevelSurface): void {
  const colour = mesh.geometry.getAttribute('color');
  if (colour instanceof THREE.BufferAttribute && !uploadedColours.has(colour)) mesh.geometry.deleteAttribute('color');
}

export class Renderer {
  readonly three: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly rig: THREE.Group;
  readonly sun: THREE.DirectionalLight;
  readonly post: Composite;
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly hemi: THREE.HemisphereLight;
  /**
   * Realistic tiers: the sky's irradiance as spherical harmonics, in place of
   * the hemisphere light. Both lights stay in the scene on those tiers (the one
   * not in use at zero), so the sky landing mid-match changes uniforms only:
   * a light count is part of every lit shader program, and changing one
   * recompiled them all (a 40-70 ms hitch).
   */
  readonly probe: THREE.LightProbe;
  /** Dark shadow-only lights for cascades 1+ (cascade 0 is `sun`); empty on Low and Medium. */
  readonly cascades: THREE.DirectionalLight[] = [];
  readonly _sky: SkyUniforms;
  readonly _beforeRig: () => void;
  readonly _afterRig: () => void;
  readonly _prepareRigMesh: (object: THREE.Object3D) => void;
  readonly _onResize: () => void;
  /** A restored context lost every texture; streamed maps keep no CPU copy, so stream them again. */
  readonly _onContextRestored: () => void;
  _shadowRadius = 1;
  /** Redraw the shadow map every Nth frame. */
  _shadowEvery = 1;
  _frame = 0;
  _fogNear = FOG_NEAR;
  _fogFar = FOG_FAR;
  _quality: Readonly<GfxValues> = PRESET_VALUES.high;
  /**
   * High and Ultra (`fightCpuPaths`, set by `applyQuality`): each shadow redraw hides the rig and the worn operators'
   * caster-free subtrees (`OperatorAssets.shadowSwap`), and the post chain runs in one render (`Composite._oneRender`).
   * Off on Low, Medium and custom values: the shadow pass walks every shown node, and each post pass renders itself.
   */
  _fightCpu = false;
  /** This renderer's skinned depth probe (render/operators.ts `skinnedDepthProbe`): made at its first realistic menu
   * warm-up, freed in `dispose`. Not shared, so one renderer's dispose cannot free a probe another has queued. */
  _depthProbe: THREE.SkinnedMesh | null = null;
  /** Dynamic resolution's share of the render-scaled target, per axis. */
  _dynamicScale = 1;
  /** Shadow boxes in force; null is Low's box centred on the eye. */
  _boxes: readonly ShadowBox[] | null = null;
  _mood: Mood = {};
  readonly _roomEnv: THREE.Texture;
  /**
   * One PMREM generator for the room environment and every sky, while a
   * realistic look is in force (Low frees it). Its blur shader, compiled for
   * the room's 256 cube, serves the skies' (tools/blender/sky.py sizes them to
   * match), so a sky landing mid-match compiles nothing.
   */
  _pmrem: THREE.PMREMGenerator | null;
  /** The loaded sky (it may belong to a map other than the current one) and the one loading. */
  _skyAssets: SkyAssets | null = null;
  _skyLoading: string | null = null;
  readonly _skyFailed = new Set<string>();
  /** The current level's surface meshes; the look in force decides their materials (`_applySurfaces`). */
  _surfaces: readonly LevelSurface[] = [];
  /**
   * Realistic tiers: the level meshes with one material per group, and what
   * the shadow pass draws them with instead (materials.ts `casterGroups`):
   * three draws every group of a multi-material mesh on its own, into every
   * cascade, though the level's all cast alike.
   */
  _casters: { mesh: THREE.Mesh; material: THREE.Material[]; groups: THREE.GeometryGroup[] }[] = [];
  /** The casters' own materials and groups while the shadow pass swaps them out, reused from frame to frame. */
  readonly _ownMaterials: (THREE.Material | THREE.Material[])[] = [];
  readonly _ownGroups: THREE.GeometryGroup[][] = [];
  /** The texture sets the current level's tags need, and its detail kit's (R6) once `_dress` has asked. */
  _surfaceSets: readonly TextureSet[] = [];
  /** What the current level asks of the detail kit (its dressing and drones), null for none (Training). Made by `_dress`. */
  _propRequest: PropRequest | null = null;
  /** `_dress` has read the current level's dressing. */
  _dressed = false;
  /**
   * Realistic tiers: the texture sets streaming or on the level, and their KTX2
   * loader (its transcoder workers). Both null on Low, which loads no texture.
   */
  _textures: TextureStreamer | null = null;
  _ktx2: ReturnType<typeof ktx2Loader> | null = null;
  /** The streamer has been told the current sets and size (`want`). */
  _texturesAsked = false;
  /** No upload before this time (`performance.now()`), and the current stream's slow-down factor (1, 2 or 4). */
  _uploadAt = 0;
  _uploadPace = 1;
  /** This frame's upload slot once something went up in it (`_upload`): when it opened, its bytes, and whether more may join. */
  _slotFrame = -1;
  _slotStart = 0;
  _slotBytes = 0;
  _slotOpen = false;
  /** A compressed upload has warmed the driver (`warmCompressedUploads`). */
  _uploadsWarm = false;
  /** The streamer's current sets are on the materials. */
  _texturesWorn = false;
  /** The current level's key, arena flag and bounds: which bake it takes, if any (R3); its dressing and drones (R6, `_dress`). */
  private displays: ReturnType<typeof installDisplays> | null = null;
  relaySignal = 0;
  cloudCover = 0;
  outage = 0;
  private clearSun = 2;
  get exposure(): number { return this._quality.look === 'realistic' ? REAL_EXPOSURE * 2 ** (this._mood.realistic?.exposure ?? 0) : 1; }
  _level: (Pick<Level, 'key' | 'arena' | 'bounds'> & Partial<Pick<Level, 'dressing' | 'movers'>>) | null = null;
  /**
   * The current level's bake, once its geometry is checked against the
   * manifest (`_checkBake`, on the first realistic frame); null without one.
   */
  _bake: { name: string; info: BakeInfo } | null = null;
  _bakeChecked: readonly LevelSurface[] | null = null;
  /** Each bake's checked `uv1` per static surface, kept for the session: its geometry is the manifest's, so it never changes. */
  _bakeLayouts = new Map<string, Float32Array[]>();
  /**
   * The current level's lightmap layout still to make (`_layBake`): its
   * triangles, the chart pass and packing as steps (render/lightmap.ts), and
   * the `uv1` arrays (zeros till then) they fill, and the same layout
   * posted to the worker (render/lightmapJob.ts; null without one). Null once
   * laid out, or with no bake.
   */
  _bakeLayout: { triangles: BakedTriangles; steps: Generator<void, LightmapLayout | null>; uvs: Float32Array[]; ticket: LayoutTicket | null } | null = null;
  /** Realistic tiers: the bake streaming or on the level. Null on Low. */
  _bakes: BakeStreamer | null = null;
  /**
   * The bakes' KTX2 loader: its own transcoder (UASTC to ASTC or BC7) next to
   * the textures'. Made on the first download, kept while the look stays
   * realistic, so a map change does not fetch and compile the transcoder again.
   */
  _bakeKtx2: ReturnType<typeof lightmapLoader> | null = null;
  _bakeAsked = false;
  /** The bake on the materials (its map's name), and when it started fading in (`performance.now()`). */
  _bakeWorn: string | null = null;
  _bakeFade = 0;
  /**
   * Realistic tiers: the Blender weapons and arms (R4), streamed in the
   * upload slots at the Textures size; the view models listen for them.
   * Empty on Low.
   */
  readonly weapons: WeaponAssets;
  /**
   * Realistic tiers: the Blender operators (R7), streamed in the upload
   * slots at the Textures size (LOD1 with its 512 maps, LOD0 above); every
   * figure with a Blender model wears one once they are in. Empty on Low.
   */
  readonly operators: OperatorAssets;
  /** One fence a frame, so boot keeps the GPU at most `MAX_FRAMES_IN_FLIGHT` frames behind (render/pacing.ts). */
  readonly _fences: GpuFences;
  /** Whether a match is live and in its quiet start, as boot says every frame (`setLive`). */
  readonly _match = new MatchClock();
  /**
   * Shader work kept off a match's frames. `_compiles`: roots whose programs
   * compile off the frame (`compileAsync`), not in a match's quiet start.
   * `_warmups`: roots then drawn once where nobody sees it, never in a
   * match's quiet start, and in a live match only the weapons' template; on
   * ANGLE Metal a program's first draw can stall its frame even once
   * compiled (the Blender weapons' about 0.4 s, 10-11 ms once compiled).
   */
  _compiles: Warmup[] = [];
  _warmups: Warmup[] = [];
  /** Roots whose programs compile and draw once for every look put in force (`prewarm`); the rig's view models always do. */
  readonly _prewarmed = new Set<THREE.Object3D>();
  /** The rig's and the prewarmed roots' programs are queued for the look in force. */
  _programsWarm = false;
  /**
   * The characters' programs for the look in force are queued (`_warmPrograms`): in a
   * live match too, so their templates hold them and a wave's last death frees none.
   */
  _charactersHeld = false;
  /** A downloaded sky being put on a step a frame (`_landSky`): its background uploaded, then its environment made. */
  _skyLanding: { key: string; source: SkySource; uploaded: boolean; env: THREE.WebGLRenderTarget | null } | null = null;
  /**
   * The dome's material with the streamed sky (`SKY_MAP`) on a 1 x 1 stand-in,
   * compiled and drawn once at the menu (`_warmPrograms`), so the sky landing
   * later links no program.
   */
  readonly _skyProbe: THREE.Mesh;
  /**
   * Realistic tiers: the effect atlases (R5, render/fx.ts), streamed in the
   * upload slots at the Textures size; the effects listen for them. Empty on Low.
   */
  readonly fx: FxAssets;
  /**
   * Realistic tiers: the detail kit (R6, render/props.ts): the map family's
   * props, the signs and grime atlases, the drones' model. Streamed in the
   * upload slots once the level's bake and sets are on; empty on Low.
   */
  readonly props: PropAssets;
  /**
   * The soft particles' pass (R5): drawn after the scene into their own layer
   * (postfx.ts `drawSoft`), reading the scene's depth, so smoke and fire can
   * fade where they meet it. Only while soft particles are on and something is in it.
   */
  readonly fxScene = new THREE.Scene();
  /** The pooled point lights of shots and blasts (`FX_LIGHTS`, realistic tiers); empty on Low. */
  readonly fxLights: THREE.PointLight[] = [];
  /** Soft particles are in force: a realistic look with them on, and a depth texture to read (`msaaDepthReadable`). */
  _softFx = false;
  _disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    // No depth buffer on the canvas: every draw into it is a post pass over the whole frame, with no depth test
    // (SMAA's blend pass tests, but alone on a cleared canvas it always passes, as with no depth buffer).
    this.three = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.three.debug.checkShaderErrors = CHECK_SHADER_ERRORS;
    this.three.outputColorSpace = THREE.SRGBColorSpace;
    this.three.toneMapping = THREE.NoToneMapping;
    this.three.autoClear = false;
    this.three.shadowMap.enabled = true;
    // Updates are requested per frame in `render`, so Low can redraw it every other frame.
    this.three.shadowMap.autoUpdate = false;
    this.three.setClearColor(SURF.fog);
    Object.assign(canvas.style, { position: 'fixed', inset: '0', display: 'block' });
    // No `scene.background`: the dome covers every pixel, and a background colour
    // would make three clear the target again inside each render call.
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SURF.fog, FOG_NEAR, FOG_FAR);
    this._pmrem = new THREE.PMREMGenerator(this.three);
    this.scene.environment = this._roomEnv = roomEnvironment(this.three, this._pmrem, new RoomEnvironment()).texture;
    this.scene.environmentIntensity = ENV_INTENSITY;
    this._sky = {
      horizon: { value: new THREE.Color(SURF.fog) }, zenith: { value: new THREE.Color(LIGHT.zenith) },
      sunDir: { value: SUN_DIR.clone() }, sunColor: { value: new THREE.Color(LIGHT.sun) }, sunDisc: { value: 0 },
      skyMap: { value: null }, skyScale: { value: 1 }, skyGain: { value: SKY_GAIN }, skySaturation: { value: SKY_SATURATION },
      ...FOG_UNIFORMS,
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 24, 12), skyMat(this._sky));
    const standIn = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    standIn.needsUpdate = true;
    const probe = skyMat({ ...this._sky, skyMap: { value: standIn } });
    probe.defines.SKY_MAP = '';
    this._skyProbe = new THREE.Mesh(new THREE.PlaneGeometry(), probe);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    this.camera = new THREE.PerspectiveCamera(80, 1, NEAR, FAR);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.rig = new THREE.Group();
    this.rig.name = 'viewModelRig';
    this.camera.add(this.rig);
    this.sun = new THREE.DirectionalLight(LIGHT.sun, 2.0);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.hemi = new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, 1.0);
    this.probe = new THREE.LightProbe();
    // Cascade lights are added after these, so three's light order (shadow casters
    // first, then scene order) keeps the sun as cascade 0.
    this.scene.add(this.sun, this.sun.target, this.hemi, this.probe);
    this.post = new Composite();
    const gl = this.three.getContext();
    this._fences = new GpuFences(gl as WebGL2RenderingContext);
    // The rig draws into [0, RIG_DEPTH] of the depth range, so it always wins the depth test and the
    // world's depth survives it: AO and the soft particles read that depth, and the transparent world
    // effects (tracers, decals, smoke), which three draws after every opaque mesh, test against it.
    this._beforeRig = () => gl.depthRange(0, RIG_DEPTH);
    this._afterRig = () => gl.depthRange(0, 1);
    this._prepareRigMesh = object => {
      if (!isMesh(object)) return;
      object.castShadow = object.receiveShadow = false;
      object.renderOrder = 1000;
      object.onBeforeRender = this._beforeRig;
      object.onAfterRender = this._afterRig;
    };
    // Between the scene's draw list and its draws: the level's casters and the detail kit's (R6) swap to their shadow
    // groups for this pass only, and the worn operators to one draw each (`OperatorAssets.shadowSwap`). No frame
    // allocates here: the casters' own materials and groups wait in two reused arrays.
    const shadowMap = this.three.shadowMap, drawShadows = shadowMap.render.bind(shadowMap);
    const swap = (list: readonly { mesh: THREE.Mesh; material: THREE.Material[]; groups: THREE.GeometryGroup[] }[], i: number): number => {
      for (const { mesh, material, groups } of list) {
        this._ownMaterials[i] = mesh.material;
        this._ownGroups[i++] = mesh.geometry.groups;
        mesh.material = material;
        mesh.geometry.groups = groups;
      }
      return i;
    };
    const restore = (list: readonly { mesh: THREE.Mesh }[], i: number): number => {
      for (const { mesh } of list) {
        mesh.material = this._ownMaterials[i]!;
        mesh.geometry.groups = this._ownGroups[i++]!;
      }
      return i;
    };
    const drawCasters: typeof drawShadows = (lights, scene, camera) => {
      const props = this.props.casters, casters = this._casters, count = casters.length + props.length;
      if (count === 0) return drawShadows(lights, scene, camera);
      swap(props, swap(casters, 0));
      try {
        drawShadows(lights, scene, camera);
      } finally {
        restore(props, restore(casters, 0));
        // Hold no reference past this map's casters (a smaller map's list after a bigger one).
        if (this._ownMaterials.length > count) this._ownMaterials.length = this._ownGroups.length = count;
      }
    };
    // High and Ultra (`_fightCpu`, read at each redraw): the rig casts nothing (`_prepareRigMesh`), so it is hidden
    // for the pass and the cascades' walks skip it (three has listed the main pass's draws before its shadow pass, so
    // that pass sees it as it was), and the worn operators' caster-free subtrees are hidden too. Low and Medium walk
    // every shown node, as before.
    shadowMap.render = (lights, scene, camera) => {
      if (!shadowMap.needsUpdate) return drawShadows(lights, scene, camera);
      const walk = this._fightCpu, rig = this.rig.visible;
      if (walk) this.rig.visible = false;
      this.operators.shadowSwap(true, walk);
      try {
        drawCasters(lights, scene, camera);
      } finally {
        this.operators.shadowSwap(false);
        if (walk) this.rig.visible = rig;
      }
    };
    this.weapons = new WeaponAssets({
      model: url => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url),
      texture: (url, anisotropy) => (this._ktx2 ??= ktx2Loader(this.three)).load(url, anisotropy),
      upload: texture => this.three.initTexture(texture),
      // A template that Low or a lost context freed meanwhile is neither compiled nor drawn.
      compile: root => this._hold(this._compiles, root, () => this.weapons.holds(root)),
      // A glb that lands after Start is drawn once the match's quiet start is over, not held to the next menu.
      warm: root => this._hold(this._warmups, root, () => this.weapons.holds(root), true),
    });
    // Enemies hold the Blender guns' LODs while the weapons are in (render/figure.ts).
    usePropSource(this.weapons);
    this.operators = new OperatorAssets({
      model: url => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url),
      texture: (url, anisotropy) => (this._ktx2 ??= ktx2Loader(this.three)).load(url, anisotropy),
      upload: texture => this.three.initTexture(texture),
      compile: root => this._hold(this._compiles, root, () => this.operators.holds(root)),
      // Like the weapons': a glb that lands after Start is drawn once the match's quiet start is over.
      warm: root => this._hold(this._warmups, root, () => this.operators.holds(root), true),
    });
    // Figures with a Blender model wear the realistic operators while they are in (render/figure.ts).
    useOperatorSource(this.operators);
    this.fx = new FxAssets({
      texture: (url, anisotropy) => (this._ktx2 ??= ktx2Loader(this.three)).load(url, anisotropy),
      upload: texture => this.three.initTexture(texture),
    });
    this.props = new PropAssets({
      model: url => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url),
      texture: (url, anisotropy) => (this._ktx2 ??= ktx2Loader(this.three)).load(url, anisotropy),
      upload: texture => this.three.initTexture(texture),
      // Compiled off the frame, then drawn once unseen (past a match's quiet start too), before they are shown.
      warm: root => this._hold(this._compiles, root, () => this.props.holds(root))
        .then(() => this._hold(this._warmups, root, () => this.props.holds(root), true)),
    });
    this.scene.add(this.props.root);
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._onContextRestored = () => {
      this.weapons.clear();
      this.operators.clear();
      this.fx.clear();
      this.props.clear();
      this._releaseTextures();
      this._fences.clear();
      this._programsWarm = this._charactersHeld = false;
    };
    canvas.addEventListener('webglcontextrestored', this._onContextRestored);
    this.applyQuality(this._quality);
    this.setLevelShadow(new THREE.Vector3(), 80);
  }

  resize(): void {
    const width = Math.max(2, window.innerWidth), height = Math.max(2, window.innerHeight);
    this.three.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this._sizeTarget();
  }

  /** The post targets: canvas pixels × render scale. Dynamic resolution draws into a share of them. */
  _sizeTarget(): void {
    const size = this.three.getSize(_size);
    const ratio = this.three.getPixelRatio() * this._quality.renderScale;
    this.post.resize(Math.max(2, Math.floor(size.x * ratio)), Math.max(2, Math.floor(size.y * ratio)), this.camera.aspect);
  }

  /**
   * Apply a quality preset's values (see `quality.ts`) without a reload. Pixel
   * ratio, render scale, the look, the post chain, shadows and view distance
   * take effect on the next frame; a shadow-filter or cascade-count change
   * recompiles the lit materials once. A realistic look streams the map's sky
   * from its first frame. The view models' programs compile again for the new
   * look before the next match shows them (`_warmPrograms`).
   */
  applyQuality(q: Readonly<GfxValues>): void {
    this._quality = q;
    // Read at each shadow redraw and post draw: a change takes effect at the next frame, with nothing left over.
    this.post._oneRender = this._fightCpu = fightCpuPaths(q);
    this._programsWarm = this._charactersHeld = false;
    this.three.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    const aa = ANTIALIAS_SPEC[q.antialias], ao = AO_SCALE[q.ao], samples = Math.min(aa.samples, this.three.capabilities.maxSamples);
    // The soft particles read the scene's depth texture: with MSAA, the resolve's copy, which some GPUs do not make.
    this._softFx = q.look === 'realistic' && q.softParticles && (samples === 0 || this.msaaDepthReadable);
    // The shafts read the scene's depth texture too (R8).
    const shafts = q.look === 'realistic' && q.shafts && (samples === 0 || this.msaaDepthReadable);
    this.post.configure({ look: q.look, samples, fxaa: aa.fxaa, smaa: aa.smaa, ao, depth: this._softFx, bloom: q.bloom, shafts });
    this.operators.occlusion(ao > 0 ? OPERATOR_AO.withGtao : OPERATOR_AO.alone);
    // The patched lit materials write the scene alpha GTAO reads only while AO is on (materials.ts `setAoAlpha`).
    let relink = setAoAlpha(ao > 0);
    this._setFxLights(q.look === 'realistic' ? FX_LIGHTS : 0);
    const shadow = SHADOW_SPEC[q.shadows];
    this.sun.castShadow = shadow !== null;
    this._setBoxes(shadow?.boxes ?? null, shadow?.size ?? this.sun.shadow.mapSize.x);
    if (!shadow) {
      // Off frees the map; three builds a new one when shadows come back.
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    } else {
      if (this.sun.shadow.mapSize.x !== shadow.size) {
        this.sun.shadow.mapSize.set(shadow.size, shadow.size);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
      const type = shadow.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      if (this.three.shadowMap.type !== type) {
        this.three.shadowMap.type = type;
        relink = true;
      }
      this._shadowEvery = shadow.every;
    }
    if (relink) {
      // three keys programs on the shadow filter (and the hooks' keys on the AO alpha) but never checks
      // either again once a material has compiled. It does check the fog object, on every fogged
      // material's next draw, so a new one reaches the cached enemy and weapon materials that are not in
      // the scene now. The unfogged ones (clouds) receive no shadows and have no hook; the traversal still
      // marks those in view.
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog = this.scene.fog.clone();
      this.scene.traverse(node => {
        if (!isMesh(node)) return;
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.needsUpdate = true;
      });
    }
    const view = VIEW_SCALE[q.viewDistance];
    this.camera.far = FAR * view;
    this.camera.updateProjectionMatrix();
    this.sky.scale.setScalar(view);
    this.setLevelShadow(this.sun.target.position, this._shadowRadius);
    this._applyFog();
    this._applyLook();
    // Low frees the weapons (the flat guns come back) and the effect atlases before the texture loader they share goes.
    if (q.look !== 'realistic') {
      this.weapons.want(null);
      this.operators.want(null);
      this.fx.want(null);
      this.props.want(null, null);
    }
    this._applySurfaces();
    if (q.look !== 'realistic') {
      // The flat look never shows a sky; a realistic tier streams it again.
      disposeSky(this._skyAssets);
      this._skyAssets = null;
      if (this._skyLanding) {
        this._skyLanding.env?.dispose();
        disposeSky(this._skyLanding.source);
        this._skyLanding = null;
        this._skyLoading = null;
      }
      this._pmrem?.dispose();
      this._pmrem = null;
      // It puts no fences (`render`): none kept from the last realistic frames for a later realistic tier to read.
      this._fences.clear();
    }
    this.resize();
  }

  /**
   * The multisampled scene target leaves a depth texture to read (soft
   * particles). With WEBGL_multisampled_render_to_texture (mobile GPUs) three
   * draws it straight into its textures with no resolve, and a tiled GPU need
   * not keep the depth of such a pass: with MSAA the smoke dithers there.
   */
  get msaaDepthReadable(): boolean {
    return !this.three.extensions.has('WEBGL_multisampled_render_to_texture');
  }

  /** Keep `count` pooled point lights in the scene (`FX_LIGHTS`), dark until an effect lights one. */
  _setFxLights(count: number): void {
    while (this.fxLights.length > count) {
      const light = this.fxLights.pop()!;
      this.scene.remove(light);
      light.dispose();
    }
    while (this.fxLights.length < count) {
      const light = new THREE.PointLight(0xffb266, 0, 6, 2);
      light.castShadow = false;
      light.name = 'fx-light';
      this.scene.add(light);
      this.fxLights.push(light);
    }
  }

  /** Where the realistic effects draw (effects.ts `setRealistic`), once their atlases are in; null on Low or before. */
  fxContext(): { scene: THREE.Scene; late: THREE.Scene; camera: THREE.Camera; lights: readonly THREE.PointLight[]; soft: boolean } | null {
    return this._quality.look === 'realistic' && this.fx.ready
      ? { scene: this.scene, late: this.fxScene, camera: this.camera, lights: this.fxLights, soft: this._softFx } : null;
  }

  /**
   * Make one shadow light per box: the sun for the first, dark shadow-only
   * lights for the rest (render/shadows.ts reads them as cascades). Null, or
   * shadows off, leaves the sun alone with Low's box.
   */
  _setBoxes(boxes: readonly ShadowBox[] | null, size: number): void {
    this._boxes = this.sun.castShadow ? boxes : null;
    const extra = Math.max(0, (this._boxes?.length ?? 1) - 1);
    while (this.cascades.length > extra) {
      const light = this.cascades.pop()!;
      this.scene.remove(light, light.target);
      light.shadow.map?.dispose();
      light.dispose();
    }
    while (this.cascades.length < extra) {
      const light = new THREE.DirectionalLight(0xffffff, 0);
      light.castShadow = true;
      light.shadow.bias = this.sun.shadow.bias;
      this.scene.add(light, light.target);
      this.cascades.push(light);
    }
    for (const light of this.cascades) {
      if (light.shadow.mapSize.x === size) continue;
      light.shadow.mapSize.set(size, size);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }

  /**
   * Dynamic resolution: the scene, AO and bloom draw into this share of their
   * targets (viewports), and the tone pass scales the frame back up. Nothing
   * is reallocated, so a step costs no more than any other frame.
   */
  setDynamicScale(scale: number): void {
    if (scale === this._dynamicScale) return;
    this._dynamicScale = scale;
    this.post.setScale(scale);
  }

  /** The light's level-wide position and depth range; the ortho boxes themselves follow the viewer. */
  setLevelShadow(center: THREE.Vector3, radius: number): void {
    radius = Math.max(1, radius);
    this._shadowRadius = radius;
    const boxes = this._boxes;
    if (boxes) {
      boxes.forEach((box, i) => sizeShadowBox(this._shadowLight(i), box.extent, radius));
      this._aimBoxes(center, _forward.set(0, 0, -1));
      return;
    }
    const extent = Math.min(radius, SHADOW_EXTENT);
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -extent;
    camera.right = camera.top = extent;
    camera.near = 0.1;
    camera.far = radius * 4;
    camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.03;
    this._aimShadow(center);
  }

  /** Box `i`'s light: the sun, then the cascades. */
  _shadowLight(i: number): THREE.DirectionalLight {
    return i === 0 ? this.sun : this.cascades[i - 1]!;
  }

  /** Put every box ahead of `eye` along `forward`, each snapped to its own texel grid. */
  _aimBoxes(eye: THREE.Vector3, forward: THREE.Vector3): void {
    const sunDir = this._sky.sunDir.value;
    this._boxes?.forEach((box, i) =>
      aimShadowBox(this._shadowLight(i), cascadeCentre(eye, forward, box.ahead, _centre), sunDir, this._shadowRadius));
  }

  /** Re-centre the shadow box on `point`, snapped to the texel grid so it does not swim. */
  _aimShadow(point: THREE.Vector3): void {
    const texel = 2 * Math.min(this._shadowRadius, SHADOW_EXTENT) / this.sun.shadow.mapSize.x;
    _follow.set(Math.round(point.x / texel) * texel, Math.round(point.y / texel) * texel, Math.round(point.z / texel) * texel);
    this.sun.position.copy(_offset.copy(this._sky.sunDir.value).multiplyScalar(this._shadowRadius * 2)).add(_follow);
    this.sun.target.position.copy(_follow);
    this.sun.target.updateMatrixWorld();
  }

  /** Freeze the view-model flags once, on attach, instead of every frame. */
  prepareRig(root: THREE.Object3D): void {
    root.traverse(this._prepareRigMesh);
  }

  /**
   * Draw the rig as a `fov` camera would, inside the world pass (V8). Scaling
   * the rig's x and y in camera space by tan(world/2) / tan(fov/2) lands every
   * point on the same screen spot at the same depth, so there is no second
   * pass, and rig points read with `getWorldPosition` (muzzle, ejection port)
   * are already where the player sees them.
   */
  setViewFov(fov: number): void {
    const k = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(fov) / 2);
    this.rig.scale.set(k, k, 1);
  }

  /** A level's sky, light, fog and grade. Called with `undefined` to restore the default. */
  setMood(mood: Mood = {}): void {
    this._mood = mood;
    // One direction for the disc and the light, so the sun you see casts the shadows.
    const sunDir = this._sky.sunDir.value;
    if (mood.sunDir) sunDir.fromArray(mood.sunDir).normalize();
    else sunDir.copy(SUN_DIR);
    if (this._boxes) this._aimBoxes(this.sun.target.position, _forward.set(0, 0, -1));
    else this._aimShadow(this.sun.target.position);
    this._fogNear = mood.fogNear ?? FOG_NEAR;
    this._fogFar = mood.fogFar ?? FOG_FAR;
    this._applyFog();
    this._applyLook();
  }

  /**
   * The mood's light, sky and grade for the look in force. Low (and a realistic
   * tier whose sky is still streaming, or failed) uses the mood's colours, the
   * hemisphere light and the gradient dome; a realistic tier with its sky in
   * takes the sun, the sky probe, the fog colour and the environment from the
   * Blender sky, in the same units. Uniform and light writes only.
   */
  _applyLook(): void {
    const mood = this._mood, realistic = this._quality.look === 'realistic';
    const sky = realistic && mood.sky !== undefined && this._skyAssets?.key === mood.sky ? this._skyAssets : null;
    const fog = mood.fog ?? SURF.fog;
    const uniforms = this._sky;
    uniforms.horizon.value.set(mood.horizon ?? fog);
    uniforms.zenith.value.set(mood.zenith ?? LIGHT.zenith);
    uniforms.sunDisc.value = mood.sunDisc ? 1 : 0;
    const dome = this.sky.material;
    if (('SKY_MAP' in dome.defines) !== (sky !== null)) {
      if (sky) dome.defines.SKY_MAP = '';
      else delete dome.defines.SKY_MAP;
      dome.needsUpdate = true;
    }
    this.post.setGrade((realistic ? mood.realistic?.grade : undefined) ?? mood.grade ?? GRADE.neutral);
    this.post.setExposure(this.exposure);
    signsMat().emissiveIntensity = realistic ? mood.realistic?.signGlow ?? 0 : 0;
    const fill = realistic ? mood.realistic?.fill ?? 1 : 1;
    GRID_UNIFORMS.probeGridFloor.value = GRID_FLOOR * fill;
    GRID_UNIFORMS.probeGridViewFloor.value = GRID_VIEW_FLOOR * fill;
    GRID_UNIFORMS.probeGridViewFill.value = fill;
    const fogColor = this.scene.fog instanceof THREE.Fog ? this.scene.fog.color : null;
    if (sky) {
      const { sun, sh, fog: horizon, background } = sky.data;
      const peak = Math.max(...sun);
      // Blue hour (tools/blender/sky.py `twilight`): no direct sun, the sky lights everything.
      if (peak > 0) this.sun.color.setRGB(sun[0] / peak, sun[1] / peak, sun[2] / peak, THREE.LinearSRGBColorSpace);
      else this.sun.color.setRGB(0, 0, 0);
      this.sun.intensity = this.clearSun = peak;
      uniforms.sunColor.value.copy(this.sun.color);
      uniforms.skyMap.value = sky.background;
      uniforms.skyScale.value = background;
      this.hemi.intensity = 0;
      this.probe.visible = true;
      this.probe.sh.fromArray(sh.flat());
      for (const c of this.probe.sh.coefficients) c.lerp(_grey.setScalar(0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z), 1 - PROBE_CHROMA);
      // Same PMREM size as the room environment, so no program changes (tools/blender/sky.py).
      this.scene.environment = sky.env.texture;
      this.scene.environmentIntensity = REAL_ENV_INTENSITY;
      // The physical horizon's brightness in the mood's fog hue (see HAZE_CHROMA).
      const physical = luminance(_haze.setRGB(horizon[0], horizon[1], horizon[2], THREE.LinearSRGBColorSpace));
      const tint = _tint.set(fog), grey = Math.max(1e-4, luminance(tint));
      const haze = _haze.setScalar(grey).lerp(tint, HAZE_CHROMA).multiplyScalar(physical / grey);
      uniforms.horizon.value.copy(haze);
      fogColor?.copy(haze);
      this.three.setClearColor(haze);
      this._applyAtmosphere();
      return;
    }
    uniforms.sunColor.value.set(mood.sun ?? LIGHT.sun);
    uniforms.skyMap.value = null;
    fogColor?.set(fog);
    this.three.setClearColor(fog);
    this.sun.color.set(mood.sun ?? LIGHT.sun);
    this.sun.intensity = this.clearSun = mood.sunIntensity ?? 2.0;
    // Realistic tiers keep the (empty) probe while the sky streams; see `probe`.
    this.probe.visible = realistic;
    this.probe.sh.zero();
    this.hemi.intensity = mood.hemiIntensity ?? 1.0;
    this.hemi.color.set(mood.hemiSky ?? LIGHT.sky);
    this.hemi.groundColor.set(mood.hemiGround ?? LIGHT.ground);
    this.scene.environment = this._roomEnv;
    this.scene.environmentIntensity = ENV_INTENSITY;
    this._applyAtmosphere();
  }

  /**
   * The map's haze and light shafts (R8, render/atmosphere.ts) on the
   * realistic look, in the fog colour and sun in force, stretched by the view
   * distance as the fog is; none on Low. Uniform writes only.
   */
  _applyAtmosphere(): void {
    const atmosphere = this._quality.look === 'realistic' ? this._mood.realistic?.atmosphere ?? null : null;
    const fog = this.scene.fog instanceof THREE.Fog ? this.scene.fog.color : _tint.set(SURF.fog);
    setAtmosphere(atmosphere, this._sky.sunDir.value, this.sun.color, fog, VIEW_SCALE[this._quality.viewDistance]);
    this.post.setShafts(atmosphere?.shafts ?? 0, this._sky.sunDir.value, this.sun.color);
  }

  /**
   * The fog's share (linear and haze) on a ray of `distance` metres from an
   * eye at `eyeY` to a point at `pointY`, as the look in force draws it: the
   * tier checks read a 60 m grunt's fog from here.
   */
  fogAt(distance: number, eyeY: number, pointY: number): number {
    const fog = this.scene.fog;
    return fog instanceof THREE.Fog ? fogAt(distance, eyeY, pointY, fog.near, fog.far) : 0;
  }

  /**
   * The level's surface meshes (`Level.surfaces`). Low keeps them in the flat
   * palette; the realistic tiers texture them and, given the level (its key,
   * arena flag and bounds) and a bake for it, light them with it.
   */
  setSurfaces(surfaces: readonly LevelSurface[],
    level: (Pick<Level, 'key' | 'arena' | 'bounds'> & Partial<Pick<Level, 'dressing' | 'movers' | 'displays'>>) | null = null): void {
    this.displays?.dispose();
    this.displays = level?.displays?.length ? installDisplays(this.scene, level.displays, level.key) : null;
    this._surfaces = surfaces;
    this._level = level;
    this._surfaceSets = setsFor(surfaces.flatMap(s => s.materials.filter(tag => tag !== null)));
    this._propRequest = null;
    this._dressed = false;
    this._applySurfaces();
  }

  /**
   * On the level's first realistic frame (as `_checkBake`, so Low never pays
   * for it): read its dressing, which makes its placement tables
   * (level/index.ts: 1-8 ms), and add the detail kit's texture sets (and the
   * drones') to the level's.
   */
  _dress(): void {
    if (this._dressed) return;
    this._dressed = true;
    const dressing = this._level?.dressing ?? null, movers = this._level?.movers ?? [];
    this._propRequest = dressing || movers.length > 0 ? { dressing, movers } : null;
    const sets = new Set([...this._surfaceSets, ...dressingSets(dressing, movers.length > 0)]);
    if (sets.size === this._surfaceSets.length) return;
    this._surfaceSets = TEXTURE_SETS.filter(set => sets.has(set));
    this._texturesAsked = false;
  }

  /**
   * Give every surface mesh the look in force. Low: its flat surface material
   * on the whole mesh, and every streamed texture is freed. Realistic: its
   * tags' PBR materials (materials.ts `realMat`), one per geometry group,
   * cached per tag and colour, wearing whatever they wore last if that is
   * still loaded (a set shared with the previous map, or the previous texture
   * size until the new one is in), else their stand-ins; flat-only groups are
   * hidden, the drones cast no shadow, and the shadow pass draws each run of
   * the visible ones as one (`_casters`). Downloads start with the next
   * realistic frame (`render`), uploads `UPLOAD_SETTLE_MS` later, and a set
   * that failed to load is tried again. A material swap, not a rebuild: the
   * merged geometry serves both looks.
   */
  _applySurfaces(): void {
    this._texturesAsked = this._bakeAsked = false;
    this._casters = [];
    if (this._quality.look !== 'realistic') {
      for (const surface of this._surfaces) {
        const { mesh, surf, moving, realOnly } = surface;
        shedColours(surface);
        // Realistic-only trim and backdrops (R6) are not drawn on the flat look.
        mesh.material = realOnly ? hiddenMat() : surface.glow ? glowMat(surf) : surfMat(surf);
        mesh.customDepthMaterial = undefined;
        if (moving) mesh.castShadow = true;
      }
      this._releaseTextures();
      return;
    }
    if (!this._uploadsWarm) warmCompressedUploads(this.three);
    this._uploadsWarm = true;
    this._uploadAt = performance.now() + UPLOAD_SETTLE_MS;
    // Until the first realistic frame checks it (`_checkBake`), a level with a bake in the manifest wears baked materials.
    const baked = this._bakeChecked === this._surfaces ? this._bake !== null : this._level !== null && bakeFor(this._level) !== null;
    // The shared white as long as the longest mesh wearing it, so one buffer serves them all.
    const longest = this._surfaces.reduce((n, s) => (s.colours ? n : Math.max(n, s.mesh.geometry.getAttribute('position').count)), 0);
    if (longest > (whiteColours?.count ?? 0)) whiteColours = new THREE.BufferAttribute(new Float32Array(3 * longest).fill(1), 3);
    for (const surface of this._surfaces) {
      const { mesh, surf, materials, static: fixed, moving } = surface;
      wearColours(surface);
      // 30-40 m up, a drone's shadow in the sharp cascades is a hard grey wedge on the ground by the
      // player, the drone itself a speck near the sun: it read as a stray plane in front of the gun.
      if (moving) mesh.castShadow = false;
      // A drone wearing the kit's model (render/props.ts) keeps its cone hidden.
      if (moving && this.props.wearsDrone(mesh)) {
        mesh.material = hiddenMat();
        continue;
      }
      const looks = materials.map(tag => {
        if (tag === null) return hiddenMat();
        const real = resolveMaterial(tag, surf);
        return realMat(real, setInfo(real.set), fixed && baked, surface.glow);
      });
      mesh.material = looks.length === 1 ? looks[0]! : looks;
      mesh.customDepthMaterial = levelDepthMat();
      const caster = looks.find(look => look.visible);
      if (looks.length > 1 && caster) this._casters.push({ mesh, material: [caster], groups: casterGroups(mesh.geometry.groups, looks) });
    }
    this._texturesWorn = false;
  }

  /** Free every streamed texture and bake, and put the stand-ins back on the materials that wore them. */
  _releaseTextures(): void {
    this._textures?.clear();
    this._dropFreedMaps();
    this._textures = null;
    this._ktx2?.dispose();
    this._ktx2 = null;
    this._texturesAsked = this._texturesWorn = false;
    this._bakes?.clear();
    this._wearBake(null);
    this._bakes = null;
    this._bakeKtx2?.dispose();
    this._bakeKtx2 = null;
    this._bakeAsked = false;
  }

  /**
   * Once per level, on its first realistic frame (so Low never pays for it):
   * does the level have a bake, and is its geometry the one that was baked?
   * The game hashes the static triangles (a few ms); a map edited without a
   * new bake keeps the sky probe (and the unit test fails), and its static
   * pieces go back to the unbaked materials. A match puts `uv1` on the
   * static meshes at once, so the first frame compiles the programs the bake
   * draws with: the session's checked layout (`_bakeLayouts`: a restart or a
   * return to the map), or zeros while `_layBake` lays the charts out again
   * in the upload slots, before the bake goes on (25-60 ms of script on a
   * desktop, once per bake a session: kept out of the match's first frames).
   */
  _checkBake(): void {
    if (this._bakeChecked === this._surfaces) return;
    this._bakeChecked = this._surfaces;
    this._bake = null;
    dropLayout(this._bakeLayout?.ticket ?? null);
    this._bakeLayout = null;
    const level = this._level, bake = level ? bakeFor(level) : null;
    if (!level || !bake) return;
    const triangles = bakedTriangles(this._surfaces);
    if (triangles.hash !== bake.info.hash) {
      this._bakeMismatch(bake.name);
      return;
    }
    let uvs = this._bakeLayouts.get(bake.name) ?? null;
    if (uvs && (uvs.length !== triangles.surfaces.length
      || !uvs.every((uv, i) => uv.length === 2 * triangles.surfaces[i]!.mesh.geometry.getAttribute('position').count))) uvs = null;
    if (!uvs) {
      uvs = triangles.surfaces.map(s => new Float32Array(2 * s.mesh.geometry.getAttribute('position').count));
      // The worker lays it out during the quiet start; the steps are the same layout on the main thread, if it is late.
      const ticket = postLayout(triangles, level.bounds, bake.info.density);
      this._bakeLayout = { triangles, steps: bakeLayoutSteps(this._surfaces, level.bounds, triangles, bake.info.density), uvs, ticket };
    }
    wearLightmapUVs(triangles.surfaces, uvs);
    this._bake = bake;
  }

  /**
   * The current level's lightmap layout (render/lightmap.ts) in an upload
   * slot: the worker's, once it has answered (the same bytes), else about
   * `budget` ms of its steps on the main thread (a map's whole layout is
   * 30-80 ms on a desktop): its charts, then the atlas, written into the
   * `uv1` zeros `_checkBake` put on. True once laid out (or nothing to lay out). A
   * layout that no longer matches its manifest (the map changed since its
   * bake, in a way the hash misses) takes the bake off: the level keeps the
   * probe.
   */
  _layBake(budget = LAYOUT_STEP_MS): boolean {
    const pending = this._bakeLayout, bake = this._bake;
    if (!pending || !bake) return true;
    let layout;
    if (pending.ticket?.done) layout = pending.ticket.layout;
    else {
      const until = performance.now() + budget;
      let next = pending.steps.next();
      while (!next.done && performance.now() < until) next = pending.steps.next();
      if (!next.done) return false;
      layout = laidOut(next.value);
      dropLayout(pending.ticket);
    }
    this._bakeLayout = null;
    if (!layout || layout.charts !== bake.info.charts || layout.rows !== bake.info.rows || layout.triangles !== bake.info.triangles) {
      // The zero `uv1` stays on: the unbaked materials never read it, and a removed attribute's buffer, drawn once
      // already, would outlive its geometry's disposal (as `shedColours` says).
      this._bakeMismatch(bake.name);
      return true;
    }
    layout.uvs.forEach((uv, i) => {
      pending.uvs[i]!.set(uv);
      pending.triangles.surfaces[i]!.mesh.geometry.getAttribute('uv1').needsUpdate = true;
    });
    this._bakeLayouts.set(bake.name, pending.uvs);
    return true;
  }

  /** A level whose geometry is not its bake's: warned, and lit by the probe with the unbaked materials. */
  _bakeMismatch(name: string): void {
    console.warn(`bake ${name}: the map changed since it was baked (npm run lightmaps); using the sky probe`);
    this._bake = null;
    this._applySurfaces();
  }

  /**
   * Put a bake on the level's baked materials and the probe grid's uniforms;
   * null takes it off (stand-ins, the probe's light). A new map's bake fades
   * in from the probe; another file of the bake on screen (a Textures change)
   * swaps in place, at full strength.
   */
  _wearBake(light: BakedLight | null): void {
    const lightmap = light?.lightmap ?? standInLightmap();
    fixUv(lightmap);
    for (const material of realMaterials()) if (material.userData.baked) material.lightMap = lightmap;
    GRID_UNIFORMS.probeGrid.value = light?.grid ?? standInGrid();
    if (light?.name !== this._bakeWorn) {
      BAKE_UNIFORMS.bakeMix.value = GRID_UNIFORMS.probeGridMix.value = 0;
      this._bakeFade = performance.now();
    }
    this._bakeWorn = light?.name ?? null;
    if (!light) return;
    const { info } = light;
    BAKE_UNIFORMS.bakeAo.value = light.ao ? 1 : 0;
    BAKE_UNIFORMS.bakeScale.value = light.ao ? info.aoScale : info.scale * Math.PI;
    GRID_UNIFORMS.probeGridMin.value.fromArray(info.grid.min);
    GRID_UNIFORMS.probeGridCells.value.fromArray(info.grid.cells);
    GRID_UNIFORMS.probeGridCell.value = info.grid.cell;
    GRID_UNIFORMS.probeGridScale.value = info.probeScale * Math.PI;
  }

  /**
   * Upload with `pump` in this frame's upload slot: once `_uploadAt` is past,
   * the first item at any size, then more (from this stream, or from a later
   * stream in the same frame) while the slot's items sum to `SLOT_BYTES` at
   * most (`pump(limit)` leaves a bigger one for a slot of its own) and it has
   * spent under `SLOT_PACK_MS`. The next slot is the slot's bytes at the
   * average rate (at least `UPLOAD_GAP_MS`) times the pace; an upload slower
   * than `UPLOAD_SLOW_MS` doubles the pace (`backOff`; not for the bake) and
   * closes the slot. The caller checks the match's quiet start.
   */
  _upload(pump: (limit: number) => number, backOff = true): void {
    let start: number, used: number;
    if (this._slotFrame === this._frame) {
      if (!this._slotOpen) return;
      start = this._slotStart;
      used = this._slotBytes;
    } else {
      start = performance.now();
      if (start < this._uploadAt) return;
      used = 0;
    }
    const before = used;
    let open = true;
    for (;;) {
      const t = performance.now();
      if (used > 0 && (used >= SLOT_BYTES || t - start >= SLOT_PACK_MS)) break;
      const bytes = pump(used > 0 ? SLOT_BYTES - used : Infinity);
      if (bytes <= 0) break;
      used += bytes;
      if (backOff && performance.now() - t > UPLOAD_SLOW_MS) {
        this._uploadPace = Math.min(4, this._uploadPace * 2);
        open = false;
        break;
      }
    }
    if (used === before) return;
    this._slotFrame = this._frame;
    this._slotStart = start;
    this._slotBytes = used;
    this._slotOpen = open;
    this._uploadAt = start + Math.max(UPLOAD_GAP_MS, used / UPLOAD_BYTES_PER_MS) * this._uploadPace;
  }

  /**
   * Realistic tiers: keep the level's bake streaming at the file the Textures
   * setting shows (the AO map on low, the 1K or 2K lightmap above), uploaded
   * in the texture streaming's time slots ahead of the textures (two pieces,
   * so the room's light settles first), then swap it onto the materials and
   * fade it in. A new map's request takes the old map's bake off at once.
   */
  _streamBake(): void {
    if (this._quality.look !== 'realistic') return;
    this._checkBake();
    const bake = this._bake;
    if (!this._bakes) {
      if (!bake) return;
      const load: LoadBake = url => (this._bakeKtx2 ??= lightmapLoader(this.three)).load(url);
      this._bakes = new BakeStreamer(load, fetchGrid, texture => this.three.initTexture(texture));
    }
    const bakes = this._bakes;
    if (!this._bakeAsked) {
      bakes.want(bake ? { ...bake, file: BAKE_FILE[this._quality.textures] } : null);
      if (bakes.current === null) this._wearBake(null);
      this._bakeAsked = true;
    }
    const now = performance.now();
    // The layout's steps come first in the slots, while the bake downloads; it goes on only once laid out.
    if (this._bakeLayout) {
      if (now < this._uploadAt || this._match.quiet(now)) return;
      // Script only (no upload): a slot's gap after it, and the pace the uploads keep is left as it is.
      this._layBake();
      this._uploadAt = performance.now() + UPLOAD_GAP_MS;
      return;
    }
    if (!bakes.ready) {
      if (!this._match.quiet(now)) this._upload(limit => bakes.pump(limit), false);
      return;
    }
    const light = bakes.take();
    if (light) this._wearBake(light);
    const t = bakes.current ? Math.min(1, (now - this._bakeFade) / BAKE_FADE_MS) : 0;
    BAKE_UNIFORMS.bakeMix.value = GRID_UNIFORMS.probeGridMix.value = t * t * (3 - 2 * t);
  }

  /** A realistic tier's level bake is still streaming (or not yet on the materials, or not yet checked). */
  get bakePending(): boolean {
    if (this._quality.look !== 'realistic') return false;
    if (this._bakeChecked !== this._surfaces) return this._level !== null && bakeFor(this._level) !== null;
    return this._bake !== null
      && (!this._bakeAsked || this._bakes === null || this._bakes.waiting || (this._bakes.current === null && !this._bakes.failed));
  }

  /** The level's bake is on the materials but still fading in from the probe (`BAKE_FADE_MS`): the look is not final yet. */
  get bakeFading(): boolean {
    return this._quality.look === 'realistic' && this._bakeWorn !== null && BAKE_UNIFORMS.bakeMix.value < 1;
  }

  /** The bake's texture objects alive and their GPU bytes, for the tier report. */
  get bakeStats(): { textures: number; residentBytes: number; file: string | null } {
    return { ...(this._bakes?.stats ?? { textures: 0, residentBytes: 0 }), file: this._bakes?.current?.file ?? null };
  }

  /** Any realistic material still wearing a freed texture goes back to its stand-in. */
  _dropFreedMaps(): void {
    for (const material of realMaterials()) {
      const set = material.userData.set as TextureSet, standIn = standInMaps(set, setInfo(set));
      if (material.map !== standIn.albedo && !(material.map && this._textures?.owns(material.map))) wearMaps(material, standIn);
    }
  }

  /**
   * Realistic tiers: keep the level's texture sets streaming at the size the
   * Textures setting asks for (a new map's request frees the previous map's
   * other sets at once), upload one map at a time, spaced out in time
   * (`UPLOAD_GAP_MS`), and once all are on the GPU put them on every level
   * material at once, then free the previous size. The frame never waits:
   * until then the level wears the stand-ins, or the previous size.
   */
  _streamTextures(): void {
    if (this._quality.look !== 'realistic' || this._surfaceSets.length === 0) return;
    if (!this._textures) {
      const ktx2 = (this._ktx2 ??= ktx2Loader(this.three));
      this._textures = new TextureStreamer(ktx2.load, texture => this.three.initTexture(texture));
    }
    const streamer = this._textures;
    if (!this._texturesAsked) {
      streamer.want(this._surfaceSets, TEXTURE_SIZE[this._quality.textures]);
      this._dropFreedMaps();
      this._texturesAsked = true;
      this._uploadPace = 1;
    }
    if (this._texturesWorn) return;
    if (!this._match.quiet(performance.now())) this._upload(limit => streamer.pump(limit));
    if (!streamer.ready) return;
    for (const material of realMaterials()) {
      const set = material.userData.set as TextureSet;
      wearMaps(material, streamer.maps(set) ?? standInMaps(set, setInfo(set)));
    }
    streamer.prune();
    this._dropFreedMaps();
    this._texturesWorn = true;
  }

  /**
   * Realistic tiers: keep the weapons streaming at the Textures size (from the
   * first realistic frame, so the menu never waits and Low never fetches), as
   * long as a view model wants them. They download at once and upload in the
   * level's slots, paced and backed off like its maps, once the level's bake
   * and texture sets are on (the level is what a map load or look change shows
   * first), never in a match's quiet start. Their programs compiled and were
   * drawn once when the glb landed (render/weapons.ts; at the menu, or past
   * the quiet start of a match begun before it landed), so the view models'
   * swap once all are in compiles nothing, in a match too.
   */
  _streamWeapons(): void {
    const size = weaponTextureSize(this._quality);
    if (size === null || !this.weapons.wanted) return;
    this.weapons.want(size);
    const now = performance.now();
    if (!this.weapons.pending || this.bakePending || this.texturesPending || this._match.quiet(now)) return;
    this._upload(limit => this.weapons.pump(limit));
  }

  /**
   * Realistic tiers: keep the operators streaming at the look's LOD and
   * Textures size (from the first realistic frame, once the characters'
   * template is prewarmed; Low never fetches), in
   * the level's upload slots once its bake and sets are on, never in a
   * match's quiet start. The glb's programs compile and it is drawn once
   * when it lands (render/operators.ts), so the figures' swap compiles nothing.
   */
  _streamOperators(): void {
    const want = operatorWant(this._quality);
    // Only for a game with characters to draw (boot prewarms their template): a bare renderer fetches none.
    if (want === null || this._prewarmed.size === 0) return;
    this.operators.want(want);
    const now = performance.now();
    if (!this.operators.pending || this.bakePending || this.texturesPending || this._match.quiet(now)) return;
    this._upload(limit => this.operators.pump(limit));
  }

  /**
   * Realistic tiers: keep the effect atlases streaming at the Textures size
   * (from the first realistic frame, while the effects listen; Low never fetches), uploaded in the
   * level's slots once its bake and sets are on, never in a match's quiet
   * start. Their programs were compiled and drawn at the menu (`_warmPrograms`).
   */
  _streamFx(): void {
    const size = fxTextureSize(this._quality);
    if (size === null || !this.fx.wanted) return;
    this.fx.want(size);
    const now = performance.now();
    if (!this.fx.pending || this.bakePending || this.texturesPending || this._match.quiet(now)) return;
    this._upload(limit => this.fx.pump(limit));
  }

  /**
   * Realistic tiers: keep the level's detail kit streaming (R6, render/props.ts):
   * the atlases download at once, the family glb once past a match's quiet
   * start (it parses on the main thread); the atlases upload in the
   * level's upload slots once its bake and sets are on (the props wear those
   * sets), and the dressing merges a few milliseconds a frame in between,
   * never in a match's quiet start. Its placements are written every frame
   * once the kit is in (no slot needed); its meshes are made in the slots.
   */
  _streamProps(): void {
    const size = propTextureSize(this._quality);
    if (size === null) return;
    this.props.want(this._propRequest, size);
    const now = performance.now();
    if (this._match.quiet(now)) return;
    this.props.fetch();
    if (this.props.pending && !this.bakePending && !this.texturesPending) this._upload(limit => this.props.pump(limit));
    // After the slot's pump and its timing: the dressing's placements need no slot (`PropAssets.premerge`).
    this.props.premerge();
  }

  /** A realistic tier's detail kit (or the current map's merge of it) is still streaming. */
  get propsPending(): boolean {
    return this.props.pending;
  }

  /**
   * The effect materials' shared uniforms for this frame (render/fx.ts
   * `FX_UNIFORMS`): the scene's depth and range for the soft particles, a
   * pixel's size for the tracers, the frame for the dithered smoke's noise, and the sky's and sun's light for the lit
   * sprites where the probe grid is not in.
   */
  _updateFx(): void {
    const u = FX_UNIFORMS, target = this.post.target;
    u.fxDepth.value = this.post.depthTexture;
    u.fxDepthSize.value.copy(this.post.softSize);
    u.fxNear.value = this.camera.near;
    u.fxFar.value = this.camera.far;
    u.fxPixel.value = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / Math.max(1, target.viewport.w);
    u.fxFrame.value = this._frame % 64;
    const ambient = u.fxAmbient.value;
    ambient.setRGB(0, 0, 0);
    if (this.probe.visible) {
      this.probe.sh.getIrradianceAt(_up, _irradiance).multiplyScalar(this.probe.intensity);
      ambient.setRGB(_irradiance.x, _irradiance.y, _irradiance.z);
    }
    if (this.hemi.intensity > 0) {
      ambient.r += (0.6 * this.hemi.color.r + 0.4 * this.hemi.groundColor.r) * this.hemi.intensity;
      ambient.g += (0.6 * this.hemi.color.g + 0.4 * this.hemi.groundColor.g) * this.hemi.intensity;
      ambient.b += (0.6 * this.hemi.color.b + 0.4 * this.hemi.groundColor.b) * this.hemi.intensity;
    }
    u.fxSun.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
  }

  /** Queue `root` for a held compile or warm-up draw; resolves once it is done, or dropped as freed. */
  _hold(list: Warmup[], root: THREE.Object3D, valid: () => boolean, inMatch = false, own?: OwnWarmup): Promise<void> {
    return new Promise<void>(done => { list.push({ root, done, valid, inMatch, drawn: false, own }); });
  }

  /**
   * Once per look, while no match is live: compile the programs of every
   * view model in the rig (the flat and the Blender guns alike, hidden or
   * not) and of the prewarmed roots, then draw the rig once where nobody sees
   * it, and on the realistic tiers the dome with a streamed sky (`_skyProbe`).
   * A match then starts without linking or first-drawing any of them. A look
   * put in force in a live match compiles the characters' programs only (the
   * prewarmed roots and the Blender props, `weapons.template`): the figures
   * wear copies of those materials, and without the templates holding the
   * programs the last figure's death would free them for the next wave to link.
   */
  _warmPrograms(): void {
    if (this._programsWarm) return;
    const live = this._match.live;
    if (live && this._charactersHeld) return;
    this._charactersHeld = true;
    const weapons = this.weapons.template, operators = this.operators.template;
    const characters = [...this._prewarmed].map(root => ({ root, valid: () => this._prewarmed.has(root) }));
    if (weapons) characters.push({ root: weapons, valid: () => this.weapons.holds(weapons) });
    if (operators) characters.push({ root: operators, valid: () => this.operators.holds(operators) });
    for (const { root, valid } of characters) {
      const compiled = this._hold(this._compiles, root, valid);
      if (!live) void compiled.then(() => this._hold(this._warmups, root, valid));
    }
    if (live) return;
    this._programsWarm = true;
    void this._hold(this._compiles, this.rig, () => true).then(() => this._hold(this._warmups, this.rig, () => true));
    void this._hold(this._warmups, SHADOW_PROBE, () => true);
    // The worn operators' skinned shadow program, which their glb's compile does not link (realistic tiers).
    if (operatorWant(this._quality) !== null) void this._hold(this._warmups, this._depthProbe ??= skinnedDepthProbe(), () => true);
    const probe = this._skyProbe;
    if (this._quality.look === 'realistic') void this._hold(this._compiles, probe, () => true).then(() => this._hold(this._warmups, probe, () => true));
    // The effects' programs (R5): tracers and flat decals on every look, the realistic sprites, decals, casings and flashes too.
    const fx = fxTemplate(this._quality.look, this._softFx);
    void this._hold(this._compiles, fx, () => true).then(() => this._hold(this._warmups, fx, () => true));
    // The soft particles' sprites (High, Ultra) in the soft layer's scene, and the light shafts' passes (Ultra),
    // which the sun out of view all through a load leaves undrawn: as their first frames draw them.
    const late = fxLateTemplate(this._quality.look, this._softFx);
    if (late) this._holdOwn(late, () => this._softFx, this._lateWarmup(late));
    if (this.post.config.shafts) {
      const post = this.post;
      this._holdOwn(post.scene, () => post.config.shafts, { compile: () => post.compileShafts(this.three), draw: () => post.warmShafts(this.three) });
    }
  }

  /** A held compile, then a held warm-up draw (at a menu), of work that compiles and draws itself (`Warmup.own`). */
  _holdOwn(root: THREE.Object3D, valid: () => boolean, own: OwnWarmup): void {
    void this._hold(this._compiles, root, valid, false, own).then(() => this._hold(this._warmups, root, valid, false, own));
  }

  /**
   * The soft sprites' template compiled and drawn as `post.drawSoft` draws
   * the pools: in `fxScene` (no lights) with the scene's fog, into the soft
   * layer, which every soft frame clears before it draws and nothing reads
   * on another frame. Only the template draws: the pools in the layer's
   * scene are hidden for it.
   */
  _lateWarmup(late: THREE.Group): OwnWarmup {
    const scene = this.fxScene;
    return {
      compile: () => {
        scene.fog = this.scene.fog;
        this.three.setRenderTarget(this.post._soft);
        try {
          return [...this.three.compile(late, this.camera, scene)];
        } finally {
          this.three.setRenderTarget(this.post.target);
        }
      },
      draw: () => {
        const shown = scene.children.filter(child => child.visible);
        for (const child of shown) child.visible = false;
        late.scale.setScalar(1e-5);
        late.position.copy(this.camera.position);
        scene.add(late);
        scene.fog = this.scene.fog;
        try {
          this.three.setRenderTarget(this.post._soft);
          this.three.render(scene, this.camera);
        } finally {
          scene.remove(late);
          late.scale.setScalar(1);
          late.position.set(0, 0, 0);
          for (const child of shown) child.visible = true;
        }
      },
    };
  }

  /**
   * The held compiles, outside a match's quiet start: for the post target
   * (linear output), as the world pass draws them, with the scene's lights
   * and fog. The programs link off the frame; `done` follows once they have.
   */
  _runCompiles(): void {
    if (this._compiles.length === 0 || this._match.quiet(performance.now())) return;
    const target = this.three.getRenderTarget();
    this.three.setRenderTarget(this.post.target);
    for (const { root, done, valid, own } of this._compiles.splice(0)) {
      if (!valid()) {
        done();
        continue;
      }
      // three's `compileAsync`, except that a material freed while its program links (Low, a lost
      // context) counts as done: three's own poll throws on it.
      const materials = own ? own.compile() : [...this.three.compile(root, this.camera, this.scene)];
      const linked = () => this._disposed || materials.every(material =>
        (this.three.properties.get(material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() !== false);
      const poll = () => { if (linked()) done(); else setTimeout(poll, 10); };
      poll();
    }
    this.three.setRenderTarget(target);
  }

  /**
   * The held warm-up draws, in one extra render of the scene with its lights,
   * into the frame's target, which the frame then clears. With no match live,
   * all of them, with the shadow maps; in a live match past its quiet start,
   * one `inMatch` root a frame (the weapons' template, when the glb lands
   * after Start), without them: the rig, whose every view model it shows,
   * and the shadow caster wait for a menu. A detached root joins the scene
   * below a pixel and never culled; the rig draws with every view model in it
   * shown. The next frame their callers hear of it (the weapons are announced
   * ready); a root freed meanwhile (Low, a lost context) is dropped, never
   * drawn, even once a new one is wanted.
   */
  _drawWarmups(): void {
    for (const warm of this._warmups.filter(w => w.drawn || !w.valid())) {
      this._warmups.splice(this._warmups.indexOf(warm), 1);
      warm.done();
    }
    const live = this._match.live;
    const list = live ? this._warmups.filter(w => w.inMatch).slice(0, 1) : this._warmups;
    if (list.length === 0 || this._match.quiet(performance.now())) return;
    const world = list.filter(w => !w.own);
    if (world.length > 0) this._drawWorldWarmups(world, live);
    // Then the ones that draw themselves, with no shadow work (their scenes have no lights): the frame's own
    // render still redraws the maps if this frame does.
    const own = list.filter(w => w.own);
    if (own.length > 0) {
      const shadows = this.three.shadowMap.needsUpdate;
      this.three.shadowMap.needsUpdate = false;
      try {
        for (const warm of own) {
          warm.own!.draw();
          warm.drawn = true;
        }
      } finally {
        this.three.shadowMap.needsUpdate = shadows;
      }
    }
  }

  /** `_drawWarmups`' roots that draw in the world pass, in one extra render of the scene. */
  _drawWorldWarmups(list: Warmup[], live: boolean): void {
    const shown: THREE.Object3D[] = [];
    for (const { root } of list) {
      if (root === this.rig) {
        root.traverse(node => { if (!node.visible) shown.push(node); });
        continue;
      }
      root.scale.setScalar(1e-5);
      root.position.copy(this.camera.position);
      root.traverse(node => { node.frustumCulled = false; });
      this.scene.add(root);
    }
    for (const node of shown) node.visible = true;
    // At a menu with the shadow maps, so the casters' depth programs link too; the frame then keeps these maps.
    if (!live) this.three.shadowMap.needsUpdate ||= this.sun.castShadow;
    this.three.setRenderTarget(this.post.target);
    this.three.render(this.scene, this.camera);
    for (const node of shown) node.visible = false;
    for (const warm of list) {
      warm.drawn = true;
      if (warm.root === this.rig) continue;
      this.scene.remove(warm.root);
      warm.root.scale.setScalar(1);
      warm.root.position.set(0, 0, 0);
      warm.root.traverse(node => { node.frustumCulled = true; });
    }
  }

  /** Boot, every frame: a match is live (being played, no menu over it). Its first seconds stay quiet (render/pacing.ts). */
  setLive(live: boolean): void {
    this._match.set(live, performance.now());
  }

  /**
   * Something is streaming in (a sky, the level's bake or sets, the weapons)
   * and the GPU has `MAX_FRAMES_IN_FLIGHT` frames queued: boot skips this
   * one, so the next upload waits behind no more (render/pacing.ts). With
   * nothing to upload no frame is skipped.
   */
  get gpuBehind(): boolean {
    return this.streaming && this._fences.behind(performance.now());
  }

  /** A realistic tier's sky, level bake or sets, or weapons are still to download, upload or put on. */
  get streaming(): boolean {
    return this.skyPending || this._skyLanding !== null || this.bakePending || this.texturesPending || this.weapons.pending || this.fx.pending
      || this.operators.pending || this.props.pending;
  }

  /**
   * Compile `root`'s programs (the characters' template) for every look put
   * in force, while no match is live, then draw it once where nobody sees
   * it, with the shadow maps, so no match links a program (its shadow
   * pass's too), uploads its geometry or pays a program's first draw in its
   * first frames.
   */
  prewarm(root: THREE.Object3D): void {
    this._prewarmed.add(root);
    this._programsWarm = false;
  }

  /** A realistic tier's operators (or another LOD or size of them) are still streaming. */
  get operatorsPending(): boolean {
    return this.operators.pending;
  }

  /** A realistic tier's weapons (or a new size of them) are still streaming. */
  get weaponsPending(): boolean {
    return this.weapons.pending;
  }

  /** A realistic tier's level textures are still streaming (or not yet on the materials). */
  get texturesPending(): boolean {
    return this._quality.look === 'realistic' && this._surfaceSets.length > 0 && !this._texturesWorn;
  }

  /** Streamed texture objects alive and their GPU bytes, for the tier report. */
  get textureStats(): { textures: number; residentBytes: number } {
    return { textures: this._textures?.textureCount ?? 0, residentBytes: this._textures?.residentBytes ?? 0 };
  }

  /** A realistic tier wants the current map's sky and does not have it yet. */
  get skyPending(): boolean {
    const key = this._mood.sky;
    return this._quality.look === 'realistic' && key !== undefined && this._skyAssets?.key !== key && !this._skyFailed.has(key);
  }

  /**
   * Stream the current map's sky, once. `render` asks, so nothing is fetched
   * until a realistic frame is actually drawn (boot builds the menu map before
   * it applies the saved preset). The frame never waits for it: the realistic
   * look runs on the mood's lights until it lands (`_landSky`), then
   * `_applyLook` swaps it in. Only the latest map's sky is kept.
   */
  _requestSky(): void {
    const key = this._mood.sky;
    if (!this.skyPending || key === undefined || this._skyLoading === key) return;
    this._skyLoading = key;
    // Compiled here, with the map's first frames, rather than in the frame the sky lands. Into
    // a (linear) target, as the PMREM draws: three keys programs on the output colour space.
    const target = this.three.getRenderTarget();
    this.three.setRenderTarget(this.post.target);
    this._generator().compileEquirectangularShader();
    this.three.setRenderTarget(target);
    loadSky(key).then(source => {
      this._skyLanding = { key, source, uploaded: false, env: null };
      // The frames put it on (`_landSky`); a disposed renderer has none, so it is freed here.
      if (this._disposed) this._landSky();
    }, (error: unknown) => {
      if (this._skyLoading === key) this._skyLoading = null;
      // Keep the gradient dome and the mood's lights; do not retry every frame.
      this._skyFailed.add(key);
      console.warn(`sky ${key}: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /**
   * Put the downloaded sky on, one step a frame in the upload slots (never in
   * a match's quiet start, render/pacing.ts), so no frame pays for all of it:
   * the background image's upload (8 MB), then the PMREM environment (the
   * HDR's upload and the prefilter's draws), then the look, uniform writes
   * only (the dome's `SKY_MAP` program was compiled and drawn at the menu,
   * `_skyProbe`). A sky for a map or a look no longer in force is dropped,
   * and the current map's fetched if still missing.
   */
  _landSky(): void {
    const landing = this._skyLanding;
    if (!landing) return;
    const { key, source } = landing;
    if (this._disposed || this._mood.sky !== key || this._quality.look !== 'realistic') {
      this._skyLanding = null;
      if (this._skyLoading === key) this._skyLoading = null;
      landing.env?.dispose();
      disposeSky(source);
      if (!this._disposed) this._requestSky();
      return;
    }
    const now = performance.now();
    if (now < this._uploadAt || this._match.quiet(now)) return;
    const pace = (image: { width: number; height: number }, texel: number) => {
      this._uploadAt = now + Math.max(UPLOAD_GAP_MS, image.width * image.height * texel / UPLOAD_BYTES_PER_MS) * this._uploadPace;
    };
    if (!landing.uploaded) {
      this.three.initTexture(source.background);
      landing.uploaded = true;
      pace(source.background.image as ImageBitmap, 4);
      return;
    }
    if (!landing.env) {
      landing.env = this._generator().fromEquirectangular(source.hdr);
      source.hdr.dispose();
      // Half-float RGBA.
      pace(source.hdr.image, 8);
      return;
    }
    this._skyLanding = null;
    if (this._skyLoading === key) this._skyLoading = null;
    disposeSky(this._skyAssets);
    this._skyAssets = { key, data: source.data, env: landing.env, background: source.background };
    this._applyLook();
  }

  _generator(): THREE.PMREMGenerator {
    return (this._pmrem ??= new THREE.PMREMGenerator(this.three));
  }

  _applyFog(): void {
    if (!(this.scene.fog instanceof THREE.Fog)) return;
    const view = VIEW_SCALE[this._quality.viewDistance];
    this.scene.fog.near = this._fogNear * view;
    this.scene.fog.far = this._fogFar * view;
  }

  dispose(): void {
    this.displays?.dispose();
    this.displays = null;
    this._disposed = true;
    usePropSource(null, this.weapons);
    useOperatorSource(null, this.operators);
    window.removeEventListener('resize', this._onResize);
    this.three.domElement.removeEventListener('webglcontextrestored', this._onContextRestored);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    const probe = this._skyProbe.material as THREE.ShaderMaterial;
    this._skyProbe.geometry.dispose();
    (probe.uniforms.skyMap!.value as THREE.Texture).dispose();
    probe.dispose();
    this.post.dispose();
    this._setBoxes(null, this.sun.shadow.mapSize.x);
    this.sun.shadow.map?.dispose();
    this._roomEnv.dispose();
    disposeSky(this._skyAssets);
    this._skyAssets = null;
    this._landSky();
    this.weapons.clear();
    this.operators.clear();
    if (this._depthProbe) disposeSkinnedDepthProbe(this._depthProbe);
    this._depthProbe = null;
    this.fx.clear();
    this.props.clear();
    this._setFxLights(0);
    this._releaseTextures();
    this._fences.clear();
    this._pmrem?.dispose();
    this._pmrem = null;
    this.scene.environment = null;
    this.probe.dispose();
    this.three.dispose();
    // Drop the WebGL context outright: browsers cap live contexts (~16), and a
    // StrictMode remount plus HMR burns through that cap fast.
    this.three.forceContextLoss?.();
  }

  render(time: number, fx: PostFX): void {
    this.sun.intensity = this.clearSun * (1 - 0.28 * this.cloudCover);
    // A map that is dark all day (`rim`) lights its figures' edges all day; a blackout or a storm does a little.
    setNightRim(Math.max(fx.dusk ?? 0, 0.8 * (fx.outage ?? 0), 0.5 * (fx.storm ?? 0), this._mood.realistic?.rim ?? 0), this.exposure);
    this.displays?.update(time, this._quality.look === 'realistic', this.relaySignal, this.outage);
    this._frame++;
    this._landSky();
    if (this._skyLoading === null && this.skyPending) this._requestSky();
    if (this._quality.look === 'realistic') this._dress();
    this._streamBake();
    this._streamTextures();
    this._streamFx();
    this._streamWeapons();
    this._streamOperators();
    this._streamProps();
    this._warmPrograms();
    this._runCompiles();
    // The shadow boxes only move on frames that redraw the maps, so a skipped
    // frame samples the old map with the matrix it was drawn with.
    const shadows = this.sun.castShadow && this._frame % this._shadowEvery === 0;
    if (shadows) {
      this.camera.getWorldPosition(_eye);
      if (this._boxes) this._aimBoxes(_eye, this.camera.getWorldDirection(_forward));
      else this._aimShadow(_eye);
    }
    this.three.shadowMap.needsUpdate = shadows;
    this.sky.position.copy(this.camera.position);
    this._drawWarmups();
    this._updateFx();
    // The operators follow their figures' pivots and clips, and figures out of view put theirs on. They read the
    // camera's matrices only: its children (the rig, every view model in it) wait for `render`'s scene walk, which
    // computes them again from the same inputs (three's Camera override keeps `matrixWorldInverse` in step).
    this.camera.updateWorldMatrix(false, false);
    this.operators.frame(this.camera);
    this.props.update(this.camera);
    this.three.setRenderTarget(this.post.target);
    // The scene target is cleared inside `render`, after the shadow maps (three's background step clears with
    // autoClear on), not before it: a clear and then a switch to the shadow targets would make a tiled GPU store
    // the cleared target and load it again. It clears as the explicit clear did: colour, depth and stencil, every
    // mask on, inside the target's scissor (three puts it back after the shadows). Its colour is the fog in the
    // target's linear space (the explicit clear took whatever the last render had set); the dome covers every
    // pixel, so it is never seen.
    this.three.autoClear = true;
    try {
      this.three.render(this.scene, this.camera);
    } finally {
      this.three.autoClear = false;
    }
    if (this._softFx && this.fxScene.children.some(child => child.visible)) {
      // Into their own layer, reading the depth the scene's render left (postfx.ts `drawSoft`).
      this.fxScene.fog = this.scene.fog;
      this.post.drawSoft(this.three, this.fxScene, this.camera);
    }
    this.post.draw(this.three, time, fx, this.camera);
    // Only the realistic look streams (`gpuBehind`), so only its frames put a fence (a sync object each).
    if (this._quality.look === 'realistic') this._fences.mark(performance.now());
  }
}

/** Duck-typed like the rest of three, so a mesh from any build still matches. */
function isMesh(node: THREE.Object3D): node is THREE.Mesh {
  return 'isMesh' in node && node.isMesh === true;
}
