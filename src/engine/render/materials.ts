import * as THREE from 'three';
import { FOG_UNIFORMS } from './atmosphere';
import { patchBladeBlood } from './blade-blood';
import { OPTIC_COLOR, SURF, TONE, TONE_HEX, TOON_STEPS } from './palette';
import type { SurfKey } from './palette';
import type { MaterialTag, RealMaterial, SetInfo, TextureSet } from './surfaces';
import type { SetMaps } from './textures';

const surfaces = new Map<SurfKey, THREE.MeshLambertMaterial>();
const characters = new Map<number, THREE.MeshToonMaterial>();
const unlit = new Map<number, THREE.MeshBasicMaterial>();
const glows = new Map<SurfKey, THREE.MeshBasicMaterial>();
const labels = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
const posts = new WeakMap<PostUniforms, THREE.ShaderMaterial>();
const gradient = new THREE.DataTexture(new Uint8Array(TOON_STEPS), 3, 1, THREE.RedFormat);
gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
gradient.generateMipmaps = false;
gradient.needsUpdate = true;

export type PostUniforms = Record<string, THREE.IUniform>;

export function surfMat(key: SurfKey): THREE.MeshLambertMaterial {
  if (!Object.hasOwn(SURF, key)) key = 'block';
  let material = surfaces.get(key);
  if (material === undefined) surfaces.set(key, material = new THREE.MeshLambertMaterial({ color: SURF[key], flatShading: true }));
  return material;
}

/** A glowing level piece on the flat look (`BuildOpts.glow`): its surface colour, unlit. */
export function glowMat(key: SurfKey): THREE.MeshBasicMaterial {
  if (!Object.hasOwn(SURF, key)) key = 'block';
  let material = glows.get(key);
  if (material === undefined) glows.set(key, material = new THREE.MeshBasicMaterial({ color: SURF[key] }));
  return material;
}

export function charMat(color: number): THREE.MeshToonMaterial {
  let material = characters.get(color);
  if (material === undefined) characters.set(color, material = gridLit(new THREE.MeshToonMaterial({ color, gradientMap: gradient })));
  return material;
}

/** A flat character material of its own, not the shared cache's (the flat sword's blade, which draws blood in it). */
export function bladeMaterial(color: number): THREE.MeshToonMaterial {
  return gridLit(new THREE.MeshToonMaterial({ color, gradientMap: gradient }));
}

export function toneMat(tone: number): THREE.MeshToonMaterial {
  return charMat(TONE_HEX[tone] ?? TONE_HEX[TONE.PRIMARY]);
}

export function unlitMat(color: number): THREE.MeshBasicMaterial {
  let material = unlit.get(color);
  if (material === undefined) unlit.set(color, material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  return material;
}

/** The sky dome's uniforms; `setMood` writes them, nothing is rebuilt. */
export type SkyUniforms = {
  horizon: THREE.IUniform<THREE.Color>;
  zenith: THREE.IUniform<THREE.Color>;
  sunDir: THREE.IUniform<THREE.Vector3>;
  sunColor: THREE.IUniform<THREE.Color>;
  /** 0 hides the disc and glow, 1 shows them. */
  sunDisc: THREE.IUniform<number>;
  /** Realistic tiers: the map's Blender sky, an sRGB equirect, and the radiance its white stands for. */
  skyMap: THREE.IUniform<THREE.Texture | null>;
  skyScale: THREE.IUniform<number>;
  /** Realistic tiers: the sky's brightness and saturation above the horizon haze (1 is physical). */
  skyGain: THREE.IUniform<number>;
  skySaturation: THREE.IUniform<number>;
} & typeof FOG_UNIFORMS;

/**
 * Unlit, inside-out, never fogged: the sky dome. The horizon-to-zenith gradient
 * and the sun disc are both per pixel, so a mood change is a uniform write.
 * With `SKY_MAP` defined (realistic tiers, once the map's sky has streamed in)
 * the gradient becomes the Blender sky image in three's equirect layout, and
 * the sun is a bright disc only: the image already holds its glow. The image
 * fades into `horizon` (the fog colour) over the lowest 10 degrees, so the sky
 * meets the fogged ground without a seam and wears the mood's haze there,
 * with the haze's glow towards the sun (R8, render/atmosphere.ts) as the fog has it.
 */
export function skyMat(uniforms: SkyUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 horizon, zenith, sunDir, sunColor;
      uniform float sunDisc;
      #ifdef SKY_MAP
      uniform sampler2D skyMap;
      uniform float skyScale, skyGain, skySaturation;
      uniform vec4 fogAerial, fogSun;
      uniform vec3 fogGlow;
      #endif
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        // A disc of about 2.5 degrees with a soft rim, a tight glow and a wide haze.
        // Its HDR core is rolled off to white by the composite's tone mapping.
        float d = max(dot(dir, sunDir), 0.0);
        float disc = smoothstep(0.99905, 0.99935, d);
        #ifdef SKY_MAP
        // A sun of about 1.2 degrees, bright enough to bloom; the image holds the halo.
        vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 sky = texture2D(skyMap, uv).rgb * skyScale;
        // Physical sky radiance tone-maps to a dull slate; a photo of a clear day shows a
        // deeper, brighter blue overhead. That lift grows over the lowest 25 degrees.
        float up = smoothstep(0.0, 0.42, dir.y);
        sky = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), sky, mix(1.0, skySaturation, up)) * mix(1.0, skyGain, up);
        vec3 haze = horizon;
        if (fogAerial.x > 0.0) haze += fogGlow * pow(max(dot(dir, fogSun.xyz), 0.0), fogSun.w);
        vec3 col = mix(haze, max(sky, 0.0), smoothstep(0.0, 0.17, dir.y));
        col += sunColor * sunDisc * smoothstep(0.99992, 0.99996, d) * 40.0;
        #else
        vec3 col = mix(horizon, zenith, pow(max(dir.y, 0.0), 0.6));
        col += sunColor * sunDisc * (disc * 3.0 + pow(d, 400.0) * 0.8 + pow(d, 24.0) * 0.18 + pow(d, 4.0) * 0.05);
        #endif
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

const reals = new Map<string, THREE.MeshStandardMaterial>();
const LUMA_GLSL = 'vec3( 0.2126, 0.7152, 0.0722 )';

/**
 * Baked lighting's shared uniforms (R3), one object for every baked level
 * material, so the renderer's swap and fade are single writes. `bakeMix` fades
 * the bake in over the sky probe (0 while the stand-in is on); `bakeAo` picks
 * Medium's AO map (the probe times the stored ratio) over a lightmap (the
 * stored light itself); `bakeScale` undoes the file's scaling and turns a
 * white surface's radiance into three's irradiance (x pi). `bakeFloor` keeps
 * about that share of the open sky's light on the level, however little the
 * bake saw (a soft floor: the fourth root of the sum of fourth powers, so the
 * bake's gradients survive and open ground gains about 3 %). A room lit only
 * through its door is near black in a physical bake at outdoor exposure, and
 * play needs its walls, dark brick included (Downtown's building B); with it,
 * rooms read two to three stops under the street.
 */
export const BAKE_UNIFORMS = {
  bakeMix: { value: 0 },
  bakeAo: { value: 0 },
  bakeScale: { value: 1 },
  bakeFloor: { value: 0.6 },
};

/**
 * The probe grid's shared uniforms (R3): enemies, the view model and loose
 * props take their ambient light from the map's baked ambient cubes, so they
 * darken indoors and in deep shade. `probeGridMix` fades it in (0 on Low and
 * until a grid is in, where the patched shader runs its old path unchanged);
 * `probeGridFloor` keeps at least that share of the open sky's light on them,
 * so an enemy in the darkest room still reads (VISUALS.md, readability), and
 * `probeGridSunFloor` that share of the sun on the view model indoors, so the
 * gun stays a gun and not a silhouette. The Blender view model (V18) keeps
 * only `probeGridViewFloor` of the open sky's light, so it darkens further
 * indoors while the darkest room's gun stays readable.
 */
/** The probe grid's floors (above), before a map's `realistic.fill` (render/index.ts `_applyLook`). */
export const GRID_FLOOR = 0.75, GRID_VIEW_FLOOR = 0.6;
export const GRID_UNIFORMS = {
  probeGrid: { value: null as THREE.Data3DTexture | null },
  probeGridMix: { value: 0 },
  probeGridMin: { value: new THREE.Vector3() },
  probeGridCells: { value: new THREE.Vector3(1, 1, 1) },
  probeGridCell: { value: 1 },
  probeGridScale: { value: 1 },
  probeGridFloor: { value: GRID_FLOOR },
  probeGridSunFloor: { value: 0.3 },
  probeGridViewFloor: { value: GRID_VIEW_FLOOR },
  /** The map's fill (`realistic.fill`) on the view model's reflections too: a metal gun takes most of its light there. */
  probeGridViewFill: { value: 1 },
};

let standInLight: THREE.DataTexture | undefined;
/** The 1 x 1 lightmap every baked material wears until its map's bake is in (`bakeMix` is 0 then). */
export function standInLightmap(): THREE.DataTexture {
  if (standInLight === undefined) {
    standInLight = pixel(1, 1, 1, THREE.NoColorSpace);
    standInLight.channel = 1;
    fixUv(standInLight);
  }
  return standInLight;
}

let standInCubes: THREE.Data3DTexture | undefined;
/** A one-cell probe grid (six faces), bound until a map's grid is in, so the sampler is never empty. */
export function standInGrid(): THREE.Data3DTexture {
  if (standInCubes === undefined) {
    standInCubes = new THREE.Data3DTexture(new Uint8Array(6 * 4).fill(255), 1, 1, 6);
    standInCubes.needsUpdate = true;
  }
  return standInCubes;
}
GRID_UNIFORMS.probeGrid.value = standInGrid();

/** The probe grid lookup: the ambient cube at a world point, trilinear, seen by a world normal. */
export const GRID_GLSL = `
uniform sampler3D probeGrid;
uniform vec3 probeGridMin, probeGridCells;
uniform float probeGridCell, probeGridScale, probeGridMix, probeGridFloor, probeGridSunFloor, probeGridViewFloor, probeGridViewFill;
varying vec3 vGridPos;
vec4 gridFace( vec3 f, float face ) {
	return texture( probeGrid, vec3( f.x / probeGridCells.x, f.z / probeGridCells.z, ( face * probeGridCells.y + f.y ) / ( 6.0 * probeGridCells.y ) ) );
}
// The ambient cube's light for normal n in rgb, and in a the cell's share of sun.
vec4 gridIrradiance( vec3 p, vec3 n ) {
	vec3 f = clamp( ( p - probeGridMin ) / probeGridCell, vec3( 0.5 ), probeGridCells - 0.5 );
	vec3 n2 = n * n;
	vec4 light = n2.x * gridFace( f, n.x >= 0.0 ? 0.0 : 1.0 ) + n2.y * gridFace( f, n.y >= 0.0 ? 2.0 : 3.0 )
		+ n2.z * gridFace( f, n.z >= 0.0 ? 4.0 : 5.0 );
	return vec4( probeGridScale * light.rgb, light.a );
}`;

/**
 * After the probe (and hemisphere) light is in \`irradiance\`: swap in the
 * grid's, and dim the environment's diffuse and reflections by the same share
 * of the open sky. A mesh that receives no shadows (the view model) also
 * loses the sun where the grid's cells cannot see it, so the gun is not
 * sunlit indoors (V18). Skipped outright while \`probeGridMix\` is 0.
 */
const GRID_APPLY = `
#if defined( RE_IndirectDiffuse )
if ( probeGridMix > 0.0 ) {
	vec4 gridCube = gridIrradiance( vGridPos, inverseTransformDirection( geometryNormal, viewMatrix ) );
	vec3 gridLight = gridCube.rgb;
	if ( ! receiveShadow ) {
		float gridSun = mix( 1.0, max( gridCube.a, probeGridSunFloor ), probeGridMix );
		reflectedLight.directDiffuse *= gridSun;
		reflectedLight.directSpecular *= gridSun;
	}
	float open = max( dot( irradiance, ${LUMA_GLSL} ), 1e-4 );
	#ifdef GRID_VIEW_MODEL
	gridLight = max( gridLight, irradiance * probeGridViewFloor );
	#else
	gridLight = max( gridLight, irradiance * probeGridFloor );
	#endif
	float gridShade = mix( 1.0, clamp( dot( gridLight, ${LUMA_GLSL} ) / open, 0.0, 1.0 ), probeGridMix );
	irradiance = mix( irradiance, gridLight, probeGridMix );
	#if defined( STANDARD )
	iblIrradiance *= gridShade;
	radiance *= gridShade;
	#ifdef GRID_VIEW_MODEL
	radiance *= probeGridViewFill;
	#endif
	#endif
}
#endif`;

/** Add the probe grid to a lit shader (Lambert, Toon or Standard); an instanced one (R5's decals and shells) too. */
export function withGrid(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, GRID_UNIFORMS);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGridPos;')
    .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_INSTANCING
vGridPos = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
#else
vGridPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
#endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${GRID_GLSL}`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${GRID_APPLY}`);
}

const gridded = new WeakSet<THREE.Material>();
function gridKey(this: THREE.Material): string {
  return `probe-grid${ormKey(this)}${aoKey()}`;
}
/** `gridLit`'s hook: the probe grid, and the Blender weapons' packed ORM map read once (`packedOrm`). */
function gridShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  withGrid(shader);
  packedOrm(this, shader);
  noAoAlpha(shader);
}
/**
 * Light a moving thing's material from the probe grid (R3): the view model
 * and figures (\`charMat\`); the characters' own materials below add it too. One patch for
 * every look: on Low \`probeGridMix\` is 0 and the shader takes its old path.
 * \`viewModel\` (the Blender weapons, R4) takes the view model's lower floor.
 */
export function gridLit<T extends THREE.Material>(material: T, viewModel = false): T {
  if (gridded.has(material)) return material;
  gridded.add(material);
  if (viewModel) material.defines = { ...material.defines, GRID_VIEW_MODEL: '' };
  material.onBeforeCompile = gridShader;
  material.customProgramCacheKey = gridKey;
  return material;
}
/**
 * A figure's hit tint (V15): light added to its surfaces as emission while a
 * hit flashes, so the lit kit keeps its shading and brightens towards the
 * tone instead of turning into a flat unlit shape. One per figure, shared by
 * the materials it owns (`ownMaterial`); black is no tint.
 */
export type HitTint = THREE.IUniform<THREE.Color>;
/** What a figure's own copy of a material binds: its tint, and on the character material the player's mark colour. */
interface Owned {
  tint: HitTint;
  mark: THREE.IUniform<THREE.Color>;
}
const NO_TINT: HitTint = { value: new THREE.Color(0, 0, 0) };
/** player-mark in tactical.glb: the remote players' parts that wear their team tone (`ownMaterial`). */
const MARK = new THREE.Color(0.075, 0.24, 0.65);
const owned = new WeakMap<THREE.Material, Owned>();
/**
 * What a figure's copy of a material reads from the original (`twinMaterial`): the maps, and the occlusion
 * strength the operators' set materials take from the AO setting (render/operators.ts `occlusion`).
 */
const SHARED_SLOTS = ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'aoMapIntensity'] as const;
const baseOwned = (): Owned => ({ tint: NO_TINT, mark: { value: MARK } });
/** An emission at `vPbr.z` of this much of the surface's colour is the GLB's brightest glow (the bomber's arming light, at 2). */
export const CHARACTER_GLOW = 4;

function tintShader(shader: THREE.WebGLProgramParametersWithUniforms, own: Owned): void {
  shader.uniforms.hitTint = own.tint;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 hitTint;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hitTint;');
}

/**
 * The characters' material (V12): every part of `tactical.glb` wears flat
 * PBR factors (colour, roughness, metalness, a glow), so tactical.ts moves
 * them into vertex attributes (`color`, and `pbr`: roughness, metalness,
 * glow over `CHARACTER_GLOW`, and 1 on the player's mark, or a half where
 * the mark only colours what is there: the playable characters') and a pivot's
 * parts draw as one mesh with this one program. Lit by the probe grid like
 * any moving thing, and tinted by its figure's hit (`ownMaterial`).
 */
/**
 * The figures' night light: a thin lit edge, as from a moon or a street lamp
 * behind them, so an enemy in the dark reads by its outline. Black by day.
 * `Renderer.render` sets it each frame; every figure's program shares it.
 */
export const NIGHT_RIM = { value: new THREE.Color(0, 0, 0) };
/** Its colour (warm, for the night's blue grade to turn neutral), and its strength at full night over the exposure. */
const RIM_COLOR = new THREE.Color(1, 0.8, 0.72), RIM_GAIN = 0.55;
export function setNightRim(night: number, exposure: number): void {
  NIGHT_RIM.value.copy(RIM_COLOR).multiplyScalar(RIM_GAIN * night / exposure);
}
/**
 * Strongest where the body turns away from the viewer, less from below, and a
 * little everywhere, so a figure far off lifts as a whole. The smooth normal,
 * not the kit's normal map: every fold and strap lit up made it a skeleton.
 */
const RIM_EMIT = 'totalEmissiveRadiance += nightRim * ( 0.06 + 0.94 * pow( 1.0 - saturate( dot( nonPerturbedNormal, normalize( vViewPosition ) ) ), 3.0 ) ) * ( 0.7 + 0.3 * nonPerturbedNormal.y );';

function characterShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  const own = owned.get(this) ?? baseOwned();
  withGrid(shader);
  tintShader(shader, own);
  shader.uniforms.markColor = own.mark;
  shader.uniforms.nightRim = NIGHT_RIM;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = pbr;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 markColor, nightRim;\nvarying vec4 vPbr;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vPbr.w > 0.75 ? markColor : vPbr.w > 0.25 ? diffuseColor.rgb * markColor : diffuseColor.rgb;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPbr.x;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vPbr.y;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vPbr.z * ${CHARACTER_GLOW.toFixed(1)};\n${RIM_EMIT}`);
  noAoAlpha(shader);
}
const characterKey = (): string => `character${aoKey()}`;

let character: THREE.MeshStandardMaterial | undefined;
/** The characters' shared material (see `characterShader`); figures that flash wear their own copy (`ownMaterial`). */
export function characterMat(): THREE.MeshStandardMaterial {
  if (character === undefined) {
    // Double-sided, as the GLB's parts are (thin plates and open shells).
    character = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
    character.name = 'character';
    character.onBeforeCompile = characterShader;
    character.customProgramCacheKey = characterKey;
  }
  return character;
}

/** The probe grid and a hit tint: the enemy weapon props' materials (`propMat`, `weaponPropMaterial`). */
function propShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  withGrid(shader);
  tintShader(shader, owned.get(this) ?? baseOwned());
  packedOrm(this, shader);
  noAoAlpha(shader);
}
function propKey(this: THREE.Material): string {
  return `prop${ormKey(this)}${aoKey()}`;
}

let prop: THREE.MeshToonMaterial | undefined;
/**
 * The flat look's weapon props (figure.ts): the toon shading of `charMat`,
 * with each part's colour in a vertex colour, so a prop is one draw.
 */
export function propMat(): THREE.MeshToonMaterial {
  if (prop === undefined) {
    prop = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
    prop.name = 'prop';
    prop.onBeforeCompile = propShader;
    prop.customProgramCacheKey = propKey;
  }
  return prop;
}

/**
 * A copy of a character, operator or prop material that shares the
 * original's program (the patch and its key are the same) and reads its
 * maps and occlusion strength from it (`SHARED_SLOTS`): a realistic set
 * swaps its maps there (render/weapons.ts `#wear`, render/operators.ts) and
 * frees the old ones. The original must stay alive, as it holds the program
 * between figures (render/tactical.ts keeps them). Unbound (`ownMaterial`
 * binds one), it draws as the original does: no tint, the default mark.
 */
export function twinMaterial<T extends THREE.Material>(material: T): T {
  const copy = material.clone() as T;
  copy.onBeforeCompile = material.onBeforeCompile;
  copy.customProgramCacheKey = material.customProgramCacheKey;
  for (const slot of SHARED_SLOTS) {
    if (slot in material) Object.defineProperty(copy, slot, { get: () => (material as Record<string, unknown>)[slot], set: () => {}, configurable: true });
  }
  return copy;
}

/**
 * A figure's own copy of a character or prop material (`twinMaterial`),
 * bound to its `tint` (and `mark`, the player's colour, on the character
 * material). The owner frees it.
 */
export function ownMaterial<T extends THREE.Material>(material: T, tint: HitTint, mark?: number): T {
  const copy = twinMaterial(material);
  owned.set(copy, { tint, mark: { value: mark === undefined ? MARK : new THREE.Color(mark) } });
  return copy;
}

const shared = new WeakMap<THREE.Material, THREE.Material>();
/**
 * The one unbound twin (`twinMaterial`) of a character or prop material that
 * every enemy figure wears while its tint is off (render/figure.ts): its
 * uniforms are an untinted copy's, so the figures draw one after another
 * with no material switch. Made as the first figure's copies were (three
 * draws opaque meshes by material id: it keeps their place after the
 * level's), and freed with the original.
 */
export function sharedMaterial<T extends THREE.Material>(material: T): T {
  let twin = shared.get(material);
  if (!twin) {
    const made = twin = quietly(() => twinMaterial(material));
    shared.set(material, made);
    material.addEventListener('dispose', () => made.dispose());
  }
  return twin as T;
}

let uuidState = 0x2f6b9d31;
/** mulberry32: the uuids of what `quietly` makes. */
function uuidRandom(): number {
  let t = uuidState = (uuidState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/**
 * Make three objects without drawing from `Math.random` (three's uuids do).
 * The figures' shared twins and their gibs' copies are made in the middle
 * of a step (a spawn, a torn-off limb): the step's own random draws, which
 * the simulation runs on, must stay the ones it had without them.
 */
export function quietly<T>(make: () => T): T {
  const random = Math.random;
  Math.random = uuidRandom;
  try {
    return make();
  } finally {
    Math.random = random;
  }
}

/**
 * The realistic operators' material (R7, render/operators.ts): PBR with a
 * texture set's neutral maps (fabric, folds, wear, grime) multiplied by the
 * vertex colour, which carries each kind's kit colours. The `fx` attribute is
 * a glow's strength (0..1, of `CHARACTER_GLOW`), or on the player's team
 * colour -1 (its mark: armbands, helmet band) or -0.6 (its carrier, lightened
 * by `TEAM_TINT`), which take the figure's mark colour instead of its
 * vertex colour.
 * Lit by the probe grid and tinted by its figure's hit (`ownMaterial`), like
 * the flat look's characters; skinned, so the pivots drive it.
 */
function operatorShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  const own = owned.get(this) ?? baseOwned();
  withGrid(shader);
  tintShader(shader, own);
  shader.uniforms.markColor = own.mark;
  shader.uniforms.nightRim = NIGHT_RIM;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float fx;\nvarying float vFx;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 markColor, nightRim;\nvarying float vFx;')
    .replace('#include <color_fragment>', `#include <color_fragment>
if ( vFx < -0.5 ) diffuseColor.rgb *= ( markColor + ( 1.0 - markColor ) * ( vFx > -0.8 ? ${TEAM_TINT.toFixed(2)} : 0.0 ) * vec3( 0.3, 1.0, 0.3 ) ) / max( vColor.rgb, vec3( 1e-3 ) );
else if ( vFx < -0.05 ) diffuseColor.rgb *= vFx < -0.25 ? vec3( 0.08 ) : markColor + ( 1.0 - markColor ) * ( vFx < -0.15 ? 0.2 : 0.0 ) * vec3( 0.3, 1.0, 0.3 );`)
    // A faint glow (the mask's glaze, under half strength) is strongest where the surface faces the viewer and fades
    // towards its outline, so the moulded brow, nose and cheeks keep their form under it; a lamp glows evenly.
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float glaze = vFx < 0.5 ? mix( ${GLAZE_RIM.toFixed(2)}, 1.0, pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 2.0 ) ) : 1.0;
totalEmissiveRadiance += diffuseColor.rgb * max( vFx, 0.0 ) * glaze * ${CHARACTER_GLOW.toFixed(1)};
if ( vFx < -0.25 && vFx > -0.5 ) {
  float facing = saturate( dot( normal, normalize( vViewPosition ) ) );
  totalEmissiveRadiance += vColor.rgb * ${TEAM_LIGHT.toFixed(2)} * ( vFx < -0.35 ? pow( markColor, vec3( 1.1 ) ) * 3.4 + 0.75 * facing * facing : pow( markColor, vec3( 1.35 ) ) * 1.9 );
}
${RIM_EMIT}`)
    // The readability fill: more of the ambient light, most in a room (where the probe grid's light, before its
    // floor, is a small share of the open sky's, and ambient is all a figure gets), least in the open, so the kit
    // keeps its value against sunlit ground and its bounce and still reads indoors.
    .replace('#include <lights_fragment_begin>', 'float roomOpen = 1.0;\n#include <lights_fragment_begin>')
    .replace('vec3 gridLight = gridCube.rgb;', `vec3 gridLight = gridCube.rgb;
roomOpen = mix( 1.0, clamp( dot( gridCube.rgb, ${LUMA_GLSL} ) / max( dot( irradiance, ${LUMA_GLSL} ), 1e-4 ), 0.0, 1.0 ), probeGridMix );`)
    .replace('#include <lights_fragment_end>', `float fill = mix( ${OPERATOR_LIGHT.room.toFixed(2)}, ${OPERATOR_LIGHT.open.toFixed(2)}, smoothstep( ${OPERATOR_LIGHT.shut.toFixed(2)}, ${OPERATOR_LIGHT.clear.toFixed(2)}, roomOpen ) );
irradiance *= fill;
iblIrradiance *= fill;
reflectedLight.directDiffuse *= ${OPERATOR_LIGHT.key.toFixed(2)};
#include <lights_fragment_end>`);
  packedOrm(this, shader);
  noAoAlpha(shader);
}
function operatorKey(this: THREE.Material): string {
  return `operator${ormKey(this)}${aoKey()}`;
}
/**
 * How far the remote player's team carrier is lightened from its team's tone (`operatorShader`): a saturated
 * blue or red reads dark (their luma is low) and sank into dark floors. It is lightened mostly through green,
 * the channel that carries luma, so blue goes to sky blue and red to coral, each still clearly its team's; lifted
 * evenly towards white, red went to a grey pink.
 */
const TEAM_TINT = 0.5;
/** The team-coloured light on the playable characters (`operatorShader`: fx -0.3, and -0.4 at its hottest), over the viewer's they were picked in. */
const TEAM_LIGHT = 1;
/** The mask glaze's share at the mask's outline (`operatorShader`), 1 where it faces the viewer. */
const GLAZE_RIM = 0.3;
/**
 * The operators' light over the flat characters' (`operatorShader`): their readability. `key` scales
 * the direct light's diffuse, `open` and `room` the ambient in the open and in a room. Balanced with
 * the kit's albedo (tools/blender/characters/roster.py) against fe14d35's flat look view by view
 * (tests/tiers.shots.mjs, tests/indoor.shots.mjs): a chest facing the sun read darker than the flat
 * look's (House, Training) and one turned from it, lit by the sky and the bounce, lighter (Mexico,
 * House's shade), so more of the sun and less ambient in the open; indoors ambient is all a figure
 * gets. The room's fill fades to the open's as the probe grid's light (before its floor,
 * `probeGridFloor`) goes from `shut` to `clear` of the open sky's, so a street between walls stays
 * outdoors.
 */
export const OPERATOR_LIGHT = { key: 1.3, open: 0.9, room: 2.0, shut: 0.3, clear: 0.7 } as const;

/**
 * The operators' baked occlusion strength (render/operators.ts `occlusion`): half where GTAO (the AO
 * setting) darkens the folds and pouches again, since indoors, where ambient light is all a figure
 * gets, the two together took its chest under the readability floor; more where it is off (Medium),
 * where the kit read lighter than on the tiers above (whole, it read darker).
 */
export const OPERATOR_AO = { withGtao: 0.5, alone: 0.6 } as const;

/** A realistic operator set's material (`operatorShader`), on stand-in maps until the set's are in (render/operators.ts). */
export function operatorMaterial(set: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, aoMapIntensity: OPERATOR_AO.withGtao });
  material.name = set;
  material.onBeforeCompile = operatorShader;
  material.customProgramCacheKey = operatorKey;
  wearMaps(material, weaponStandIns());
  return material;
}

/** A character, operator or prop material, which a figure copies to tint (`ownMaterial`). */
export function tintable(material: THREE.Material): boolean {
  return material.onBeforeCompile === characterShader || material.onBeforeCompile === propShader || material.onBeforeCompile === operatorShader;
}

/** A tint that is off. */
export function hitTint(): HitTint {
  return { value: new THREE.Color(0, 0, 0) };
}
const standIns = new Map<TextureSet, SetMaps>();
let flatNormal: THREE.DataTexture | undefined;

/** A 1 × 1 map of one colour (0..1 per channel, already in the texture's own encoding). */
function pixel(r: number, g: number, b: number, colorSpace: THREE.ColorSpace): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b].map(v => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255)).concat(255)), 1, 1);
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A set's stand-in maps: one texel each of its mean albedo, a flat normal and
 * its mean occlusion, roughness and metalness. A material wears these until
 * its streamed maps arrive, so the untextured map already shows the right
 * colour and sheen, and swapping in the real maps compiles nothing (a map
 * present or absent is part of the shader program; which texture is not).
 */
export function standInMaps(set: TextureSet, info: SetInfo): SetMaps {
  let maps = standIns.get(set);
  if (maps === undefined) {
    const albedo = new THREE.Color().setRGB(...info.albedo, THREE.LinearSRGBColorSpace).convertLinearToSRGB();
    flatNormal ??= pixel(0.5, 0.5, 1, THREE.NoColorSpace);
    standIns.set(set, maps = {
      albedo: pixel(albedo.r, albedo.g, albedo.b, THREE.SRGBColorSpace),
      normal: flatNormal,
      orm: pixel(info.ao, info.roughness, info.metal, THREE.NoColorSpace),
    });
  }
  return maps;
}

/**
 * Put a set's maps on a realistic material: albedo, normal, and ORM as occlusion, roughness and metalness. The
 * only writer of those three slots on the patched materials below, so they always hold one texture (`packedOrm`),
 * and it fixes their uv transforms (`fixUv`). Should new maps ever change the material's program key part
 * (`ormKey`), the material is marked for a new program; with today's maps it never is.
 */
export function wearMaps(material: THREE.MeshStandardMaterial, maps: SetMaps): void {
  const worn = material.map !== null, key = ormKey(material);
  fixUv(maps.albedo);
  fixUv(maps.normal);
  fixUv(maps.orm);
  material.map = maps.albedo;
  material.normalMap = maps.normal;
  material.aoMap = material.roughnessMap = material.metalnessMap = maps.orm;
  if (worn && ormKey(material) !== key) material.needsUpdate = true;
}

/**
 * The packed ORM map read once: with `ORM_PACKED` defined, three's metalness and occlusion chunks reuse the
 * roughness chunk's texel (`texelRoughness`, in scope for the rest of `main`) instead of fetching the same
 * texture twice more. One texture in all three slots means one channel, one uv transform (each slot's transform
 * uniform is that texture's matrix) and one sampler, so the three uvs and texels are the same values: every pixel
 * is as before. Without the define the chunks are three's, word for word.
 */
const ORM_METALNESS = THREE.ShaderChunk.metalnessmap_fragment.replace('vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );',
  '#ifdef ORM_PACKED\n\tvec4 texelMetalness = texelRoughness;\n\t#else\n\tvec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );\n\t#endif');
const ORM_AO = THREE.ShaderChunk.aomap_fragment.replace('float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;',
  '#ifdef ORM_PACKED\n\tfloat ambientOcclusion = ( texelRoughness.r - 1.0 ) * aoMapIntensity + 1.0;\n\t#else\n\tfloat ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;\n\t#endif');
if (ORM_METALNESS === THREE.ShaderChunk.metalnessmap_fragment || ORM_AO === THREE.ShaderChunk.aomap_fragment
  || !THREE.ShaderChunk.roughnessmap_fragment.includes('vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );')) {
  throw new Error('three changed its ORM chunks: update render/materials.ts');
}
THREE.ShaderChunk.metalnessmap_fragment = ORM_METALNESS;
THREE.ShaderChunk.aomap_fragment = ORM_AO;

/**
 * Fewer uv varyings on the packed programs (`packedOrm`). With `ORM_PACKED` (defined in both stages) the fragment
 * never reads `vAoMapUv` or `vMetalnessMapUv`, so neither is declared or written. With `UV_SHARED` too (`uvShared`:
 * the albedo, normal and ORM maps on one uv channel with bit-equal transforms) the vertex shader would compute
 * `vNormalMapUv` and `vRoughnessMapUv` by `vMapUv`'s expression on the same values, so the fragment reads `vMapUv`
 * in their place (names mapped by the preprocessor: normal map, tangent frame, roughness texel). Every value read is
 * as before. Without the defines the preprocessed chunks are three's, word for word.
 */
function guardLine(chunk: string, line: string, define: string): string {
  const out = chunk.replace(line, `#ifndef ${define}\n\t${line}\n\t#endif`);
  if (out === chunk) throw new Error('three changed its uv chunks: update render/materials.ts');
  return out;
}
const UV_GUARDS = [['vAoMapUv', 'ORM_PACKED'], ['vMetalnessMapUv', 'ORM_PACKED'], ['vNormalMapUv', 'UV_SHARED'], ['vRoughnessMapUv', 'UV_SHARED']] as const;
const UV_WRITES = { vAoMapUv: 'aoMap', vMetalnessMapUv: 'metalnessMap', vNormalMapUv: 'normalMap', vRoughnessMapUv: 'roughnessMap' } as const;
let uvParsVertex = THREE.ShaderChunk.uv_pars_vertex, uvVertex = THREE.ShaderChunk.uv_vertex, uvParsFragment = THREE.ShaderChunk.uv_pars_fragment;
for (const [varying, define] of UV_GUARDS) {
  const map = UV_WRITES[varying];
  uvParsVertex = guardLine(uvParsVertex, `varying vec2 ${varying};`, define);
  uvVertex = guardLine(uvVertex, `${varying} = ( ${map}Transform * vec3( ${map.toUpperCase()}_UV, 1 ) ).xy;`, define);
  uvParsFragment = guardLine(uvParsFragment, `varying vec2 ${varying};`, define);
}
THREE.ShaderChunk.uv_pars_vertex = uvParsVertex;
THREE.ShaderChunk.uv_vertex = uvVertex;
THREE.ShaderChunk.uv_pars_fragment = `${uvParsFragment}
#ifdef UV_SHARED
	#define vNormalMapUv vMapUv
	#define vRoughnessMapUv vMapUv
#endif
`;

/**
 * Textures whose uv transform is fixed (`fixUv`): built from three's defaults (no offset, rotation or centre,
 * repeat 1) by three's own `updateMatrix`, then left as it is, so three stops recomputing it (a cosine and a sine
 * per map, per material switch) and uploads the same bits it computed before.
 */
const fixedUv = new WeakSet<THREE.Texture>();
/**
 * Fix a texture's uv transform (`fixedUv`) if it is three's default and nothing set it otherwise. Nothing in the
 * game writes a texture's offset, repeat, rotation or centre: the maps that pass here (sets, stand-ins, bakes)
 * keep the defaults for good.
 */
export function fixUv(texture: THREE.Texture): void {
  if (fixedUv.has(texture) || !texture.matrixAutoUpdate) return;
  const { offset, repeat, center } = texture;
  if (!Object.is(offset.x, 0) || !Object.is(offset.y, 0) || repeat.x !== 1 || repeat.y !== 1
    || !Object.is(texture.rotation, 0) || !Object.is(center.x, 0) || !Object.is(center.y, 0)) return;
  texture.updateMatrix();
  texture.matrixAutoUpdate = false;
  fixedUv.add(texture);
}

/** One texture fills a material's occlusion, roughness and metalness slots (`wearMaps`): its ORM map can be read once. */
function ormPacked(material: THREE.Material): boolean {
  const { aoMap, roughnessMap, metalnessMap } = material as THREE.MeshStandardMaterial;
  return !!aoMap && aoMap === roughnessMap && aoMap === metalnessMap;
}
/**
 * A packed material's albedo, normal and ORM maps share one uv (`UV_SHARED` above): one channel and fixed,
 * bit-equal transforms (`fixUv`), so the three transform uniforms hold the same bits for as long as the maps do.
 */
function uvShared(material: THREE.Material): boolean {
  const { map, normalMap, roughnessMap } = material as THREE.MeshStandardMaterial;
  if (!map || !normalMap || !roughnessMap || !ormPacked(material)) return false;
  const maps = [map, normalMap, roughnessMap];
  if (!maps.every(texture => fixedUv.has(texture) && texture.channel === map.channel)) return false;
  return maps.every(texture => texture.matrix.elements.every((value, i) => Object.is(value, map.matrix.elements[i])));
}
/**
 * Read a material's ORM texture once (above), from its own hook: only when one texture fills all three slots
 * (`ormPacked`), and drop the uv varyings the program then never reads (`UV_SHARED` when `uvShared`). three's
 * program key holds which slots are filled but not with what, so the hooks' keys add `ormKey`: a material with
 * three different textures never takes a packed program, which would read the roughness map for all three, nor
 * one with different transforms a shared-uv one. Both read the same tests, so the defines and the key always agree.
 * `wearMaps` is the only writer of the slots on these materials and keeps them packed and fixed, so a key never
 * changes under a program (and if one did, `wearMaps` marks the material for a new one).
 */
function packedOrm(material: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  if (!ormPacked(material)) return;
  const defines = uvShared(material) ? '#define ORM_PACKED\n#define UV_SHARED\n' : '#define ORM_PACKED\n';
  shader.vertexShader = `${defines}${shader.vertexShader}`;
  shader.fragmentShader = `${defines}${shader.fragmentShader}`;
}
/** The program key's part for `packedOrm`: `|orm` on a packed material (`|orm|uv` with a shared uv), else nothing. */
function ormKey(material: THREE.Material): string {
  return ormPacked(material) ? uvShared(material) ? '|orm|uv' : '|orm' : '';
}

/**
 * The scene alpha GTAO reads (render/postfx.ts `OPAQUE_CHUNK`): written while the AO setting is on, which
 * `Renderer.applyQuality` sets (`setAoAlpha`). With AO off nothing reads the scene's alpha, so the patched lit
 * materials' programs leave its computation out (`NO_AO_ALPHA`, in their keys through `aoKey`); every other lit
 * material keeps it.
 */
let aoAlpha = true;
/** Turn the scene-alpha write on or off for the next compiles; true when it changed (the materials need new programs). */
export function setAoAlpha(on: boolean): boolean {
  if (on === aoAlpha) return false;
  aoAlpha = on;
  return true;
}
function noAoAlpha(shader: THREE.WebGLProgramParametersWithUniforms): void {
  if (!aoAlpha) shader.fragmentShader = `#define NO_AO_ALPHA\n${shader.fragmentShader}`;
}
/** The program key's part for `noAoAlpha`. */
function aoKey(): string {
  return aoAlpha ? '' : '|no-ao-alpha';
}

/** Every realistic level material made so far (they are cached like the flat ones). */
export function realMaterials(): IterableIterator<THREE.MeshStandardMaterial> {
  return reals.values();
}

/**
 * Macro variation's strength per set: none on glass and water, whose look is
 * their reflection; more on the big open grounds (lawn, sand, concrete yards),
 * where a repeat would show most.
 */
const MACRO: Partial<Record<TextureSet, number>> = { glass: 0, water: 0, grass: 0.16, sand: 0.14, concrete: 0.12 };
const MACRO_DEFAULT = 0.09;

/**
 * Baked light's lift in shade, per set (R3), on the static level only. Sand
 * in shade lit by a blue sky alone came out a dull grey-brown about two stops
 * under the sunlit sand; the eye reads a desert's shade as warm, light sand.
 * The lift fades out where the sun lights the face, so sunlit sand, and every
 * other surface, keep the bake's light as it is.
 */
const SHADE_LIFT: Partial<Record<TextureSet, readonly [number, number, number]>> = { sand: [3.2, 2.8, 2.1] };

/**
 * The level's shader patch, the same function on every level material so they
 * share one program per kind (baked, or not).
 *
 * Anti-tiling (R2): two octaves of world-space value noise, a few metres
 * across, scale each texel's albedo by ±`macro` and its roughness by ±1.5 ×
 * `macro`. A plaza, a road or a lawn then drifts in tone over tens of metres,
 * so the eye stops finding the texture's repeat.
 *
 * Sky light: the level takes its diffuse sky fill from the light probe alone,
 * as the flat look's Lambert does, and only the specular part of the sky's
 * PMREM (`scene.environment`). Taking the PMREM's diffuse as well would light
 * shade twice, lifting and greying it; the double fill is kept for the GLB
 * characters (render/index.ts, `REAL_ENV_INTENSITY`).
 *
 * Baked lighting (R3), on the static level of a map with a bake: the
 * lightmap's light replaces the probe's (so shade is lit once, by the sky and
 * the bounce the bake saw), or on Medium the AO map scales the probe's; the
 * sky's reflections dim by the same share of the open sky's light, so glass
 * and metal indoors stop mirroring the sky. Faces with no texels (`uv1` below
 * 0: backdrop and hidden faces) keep the probe. Loose pieces (Mexico's props,
 * the drones) take the probe grid instead, like the characters.
 */
function macroVariation(this: THREE.MeshStandardMaterial, shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.uniforms.macro = this.userData.macro as THREE.IUniform<number>;
  // The probe grid's `vGridPos` (`withGrid`, after `project_vertex`) is this one's expression on the same
  // `transformed` when nothing moves the vertex between `begin_vertex` and there, and no instance matrix joins it:
  // then the noise reads it, one varying fewer, the same values.
  const gridPos = !this.userData.baked && !this.userData.far && !shader.instancing && !shader.batching && !shader.skinning
    && !shader.morphTargets && !shader.displacementMap;
  if (!gridPos) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMacroPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  }
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
${gridPos ? '#define vMacroPos vGridPos' : 'varying vec3 vMacroPos;'}
uniform float macro;
float macroHash( vec3 p ) {
	p = fract( p * 0.3183099 + 0.1 ) * 17.0;
	return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float macroNoise( vec3 x ) {
	vec3 i = floor( x ), f = fract( x );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( macroHash( i ), macroHash( i + vec3( 1, 0, 0 ) ), f.x ),
		mix( macroHash( i + vec3( 0, 1, 0 ) ), macroHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( macroHash( i + vec3( 0, 0, 1 ) ), macroHash( i + vec3( 1, 0, 1 ) ), f.x ),
		mix( macroHash( i + vec3( 0, 1, 1 ) ), macroHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
float macroTone = macroNoise( vMacroPos * 0.16 ) * 0.65 + macroNoise( vMacroPos * 0.57 + 7.3 ) * 0.35;
float macroSheen = macroNoise( vMacroPos * 0.41 + 3.1 );
diffuseColor.rgb *= 1.0 + macro * ( macroTone * 2.0 - 1.0 );`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp( roughnessFactor * ( 1.0 + 1.5 * macro * ( macroSheen * 2.0 - 1.0 ) ), 0.03, 1.0 );`);
  if (this.userData.baked) {
    Object.assign(shader.uniforms, BAKE_UNIFORMS);
    shader.uniforms.shadeLift = this.userData.shadeLift as THREE.IUniform<THREE.Vector3>;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float bakeMix, bakeAo, bakeScale, bakeFloor;\nuniform vec3 shadeLift;')
      // In place of three's chunk, which would add the lightmap to the probe.
      .replace('#include <lights_fragment_maps>', `
float bakedShade = 1.0;
#if defined( RE_IndirectDiffuse )
	vec3 bakedTexel = texture2D( lightMap, vLightMapUv ).rgb;
	vec3 baked = bakeAo > 0.5 ? irradiance * bakedTexel.r * bakeScale : bakedTexel * bakeScale;
	vec3 bakedFloor = irradiance * bakeFloor;
	baked = sqrt( sqrt( baked * baked * baked * baked + bakedFloor * bakedFloor * bakedFloor * bakedFloor ) );
	float bakedSun = dot( reflectedLight.directDiffuse, ${LUMA_GLSL} );
	bakedSun /= max( bakedSun + dot( baked * BRDF_Lambert( material.diffuseColor ), ${LUMA_GLSL} ), 1e-6 );
	baked *= mix( shadeLift, vec3( 1.0 ), smoothstep( 0.15, 0.6, bakedSun ) );
	float bakedOn = bakeMix * step( 0.0, vLightMapUv.x );
	bakedShade = mix( 1.0, clamp( dot( baked, ${LUMA_GLSL} ) / max( dot( irradiance, ${LUMA_GLSL} ), 1e-4 ), 0.0, 1.0 ), bakedOn );
	irradiance = mix( irradiance, baked, bakedOn );
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * bakedShade;
#endif
iblIrradiance = vec3( 0.0 );`);
  } else {
    // Backdrops beyond the play space keep the sky probe: the grid would lend them its edge cells' light.
    if (!this.userData.far) withGrid(shader);
    // three's chunk without the PMREM's diffuse, which the next line threw away.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', `${lightsMapsNoIbl()}\niblIrradiance = vec3( 0.0 );`);
  }
  packedOrm(this, shader);
  noAoAlpha(shader);
}
function macroKey(this: THREE.Material): string {
  return `${this.userData.baked ? 'level-pbr-baked' : this.userData.far ? 'level-pbr-far' : 'level-pbr'}${ormKey(this)}${aoKey()}`;
}
/** three's `lights_fragment_maps` without the environment's irradiance (`iblIrradiance`), for `macroVariation`'s unbaked kinds. */
function lightsMapsNoIbl(): string {
  const chunk = THREE.ShaderChunk.lights_fragment_maps, out = chunk.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');
  if (out === chunk) throw new Error('three changed lights_fragment_maps: update render/materials.ts');
  return out;
}

/**
 * Tags laid over another piece's faces. House's door and window trim shares
 * its reveal faces with the wall it frames (level/house.ts `wall`); once the
 * trim is light painted wood on textured plaster, that tie flickers. Pulled a
 * hair towards the eye, the trim wins it. Low keeps its geometry and Lambert
 * as they were.
 */
const OVERLAY_TAGS: ReadonlySet<MaterialTag> = new Set(['painted-wood']);

/**
 * A realistic level material (R2): PBR with a texture set, tinted so the set's
 * mean albedo lands on the tag's colour. It starts on the set's stand-in maps;
 * the renderer swaps the streamed ones in. Cached per (tag, colour) key, and
 * per kind: `baked` for the static level of a map with a bake (it wears a
 * lightmap, the stand-in until the bake is in, and reads `uv1`), else lit by
 * the probe grid. `glow` (`BuildOpts.glow`) adds the tag's colour as emission at
 * that strength: neon, screens and lit windows, which the bloom picks up.
 */
export function realMat(real: RealMaterial, info: SetInfo, baked = false, glow = 0): THREE.MeshStandardMaterial {
  const key = `${real.key}${baked ? '|baked' : ''}${glow ? `|glow${glow}` : ''}`;
  let material = reals.get(key);
  if (material === undefined) {
    const color = new THREE.Color(real.color);
    color.setRGB(color.r / info.albedo[0], color.g / info.albedo[1], color.b / info.albedo[2], THREE.LinearSRGBColorSpace);
    // Vertex colours carry the level's per-building tint (level/build.ts `BuildOpts.tint`), white by default.
    material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 1, flatShading: true, vertexColors: true });
    if (OVERLAY_TAGS.has(real.tag)) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    material.userData.set = real.set;
    material.userData.macro = { value: MACRO[real.set] ?? MACRO_DEFAULT };
    material.userData.baked = baked;
    material.userData.shadeLift = { value: new THREE.Vector3(...(SHADE_LIFT[real.set] ?? [1, 1, 1])) };
    if (baked) material.lightMap = standInLightmap();
    if (glow) Object.assign(material, { emissive: new THREE.Color(real.color), emissiveIntensity: glow });
    material.onBeforeCompile = macroVariation;
    material.customProgramCacheKey = macroKey;
    wearMaps(material, standInMaps(real.set, info));
    reals.set(key, material);
  }
  return material;
}

/**
 * The detail kit's material for one texture set (R6, render/props.ts): the
 * level's PBR patch (macro variation, the probe grid, no diffuse from the
 * sky's PMREM), smooth-shaded for the kit's bevels, and white over the set's
 * mean albedo, so each vertex's colour (a part's paint, times its
 * placement's tint) is the albedo it averages to. Lit by the probe grid, like
 * the loose pieces; `far` (backdrops: the skyline, the mesas, the treeline)
 * by the sky probe alone. Kept with the level's materials, so the level's
 * texture streaming puts each set's maps on it.
 */
export function kitMat(set: TextureSet, info: SetInfo, far = false): THREE.MeshStandardMaterial {
  const key = `kit:${set}${far ? '|far' : ''}`;
  let material = reals.get(key);
  if (material === undefined) {
    const color = new THREE.Color().setRGB(1 / info.albedo[0], 1 / info.albedo[1], 1 / info.albedo[2], THREE.LinearSRGBColorSpace);
    material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 1, vertexColors: true });
    material.name = key;
    material.userData.set = set;
    material.userData.macro = { value: MACRO[set] ?? MACRO_DEFAULT };
    material.userData.baked = false;
    material.userData.far = far;
    // Only the backdrops wear it, and they receive no shadow (render/props.ts): their lighting skips the cascades.
    if (far) material.defines = { ...material.defines, BACKDROP: '' };
    material.onBeforeCompile = macroVariation;
    material.customProgramCacheKey = macroKey;
    wearMaps(material, standInMaps(set, info));
    reals.set(key, material);
  }
  return material;
}

let signs: THREE.MeshStandardMaterial | undefined;
/**
 * The signs and posters (R6): the kit's `signs` atlas (render/props.ts puts
 * it on, a grey texel until then), matte paint, lit by the probe grid. The
 * atlas is its emission map too, at the map's `signGlow` (0 but at Shibuya's
 * blue hour, render/index.ts `_applyLook`): lit shop signs.
 */
export function signsMat(): THREE.MeshStandardMaterial {
  if (signs === undefined) {
    const map = pixel(0.7, 0.7, 0.7, THREE.SRGBColorSpace);
    signs = gridLit(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0 }));
    signs.name = 'signs';
  }
  return signs;
}

let grime: THREE.ShaderMaterial | undefined;
/**
 * The grime decals (V16, render/props.ts): the `grime` atlas multiplied over
 * whatever lies under them, so a stain darkens a face in its own light (sun,
 * shade or bake alike) and needs no lighting of its own. Each quad's
 * `strength` blends from white towards the cell; the fog takes it back to
 * white, so a far stain fades with the face. Drawn after the opaque level,
 * pulled towards the eye so it wins the depth tie; the scene's alpha (the
 * lit share GTAO reads) is left as it is.
 */
export function grimeMat(): THREE.ShaderMaterial {
  return grime ??= new THREE.ShaderMaterial({
    name: 'grime',
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: pixel(1, 1, 1, THREE.SRGBColorSpace) } }]),
    fog: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      attribute float strength;
      varying vec2 vUv;
      varying float vStrength;
      void main() {
        vUv = uv;
        vStrength = strength;
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D map;
      varying vec2 vUv;
      varying float vStrength;
      void main() {
        vec3 multiplier = mix( vec3( 1.0 ), texture2D( map, vUv ).rgb, vStrength );
        #ifdef USE_FOG
        multiplier = mix( multiplier, vec3( 1.0 ), fogAmount() );
        #endif
        gl_FragColor = vec4( multiplier, 1.0 );
      }
    `,
  });
}

/**
 * The Blender weapons' glass, holographic window and reticle (R4). Lenses are
 * dark glass whose coating tints what they mirror green-gold (the domed
 * lenses catch the sky across them); the holo's window lets most light
 * through; reticles are unlit, like the flat look's.
 */
const WEAPON_GLASS = { color: 0x05080a, roughness: 0.04, metalness: 0, ior: 1.75, specularIntensity: 1, specularColor: 0xb8e0a0, envMapIntensity: 2.2 };
const HOLO_GLASS = { color: 0x9fbac4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false };
const OPTIC_TINT: Readonly<Record<string, string>> = {
  'optic-acog-body': OPTIC_COLOR.acogBody, 'optic-acog-rim': OPTIC_COLOR.acogRim,
  'optic-holo-body': OPTIC_COLOR.holoBody, 'optic-holo-base': OPTIC_COLOR.holoBase,
};

let weaponStandIn: SetMaps | undefined;
/**
 * The maps a weapon material wears until its set's are in: one texel each.
 * With every map already present, the programs are final from the start, so
 * they compile and draw once while the glb alone is in (render/weapons.ts)
 * and the streamed maps then swap in without a compile. Never seen: the view
 * models wait for the real maps.
 */
function weaponStandIns(): SetMaps {
  flatNormal ??= pixel(0.5, 0.5, 1, THREE.NoColorSpace);
  return weaponStandIn ??= { albedo: pixel(0.5, 0.5, 0.5, THREE.SRGBColorSpace), normal: flatNormal, orm: pixel(1, 0.6, 0, THREE.NoColorSpace) };
}

/**
 * A material for one glTF material name of `weapons.glb` (R4; render/weapons.ts
 * owns and frees it). A texture set's name, or an optic shell (`optic-acog-body`,
 * `optic-acog-rim`, `optic-holo-body`, `optic-holo-base`: the optics set tinted
 * with its `OPTIC_COLOR`, so the model matches the aiming overlay), is PBR
 * lit by the probe grid, and wears stand-in maps (`weaponStandIns`) until its
 * set's are in (`wearMaps`). `lens`, `holo-glass` and `reticle` need no maps.
 * `set` is the texture set it wears, null for none.
 */
export function weaponMaterial(name: string): { material: THREE.Material; set: string | null } {
  if (name === 'lens') return { material: gridLit(new THREE.MeshPhysicalMaterial(WEAPON_GLASS), true), set: null };
  if (name === 'holo-glass') return { material: new THREE.MeshStandardMaterial(HOLO_GLASS), set: null };
  if (name === 'reticle') return { material: new THREE.MeshBasicMaterial({ color: OPTIC_COLOR.reticle }), set: null };
  const tint = OPTIC_TINT[name];
  const material = gridLit(new THREE.MeshStandardMaterial({ color: tint ?? 0xffffff, roughness: 1, metalness: 1 }), true);
  material.name = name;
  wearMaps(material, weaponStandIns());
  // The sword's blade, guard and grip draw its blood in this material (weapons/models.ts `makeRealSwordModel`):
  // patched from the start, so the template's compile links that program, not the sword's first draw in a match.
  if (name === 'sword') patchBladeBlood(material, true);
  if (name === 'hands') {
    material.onBeforeCompile = handsShader;
    material.customProgramCacheKey = handsKey;
  }
  return { material, set: tint !== undefined ? 'optics' : name };
}

/** The first-person hands' colours on the realistic tiers (render/hands.ts): `handPaint` 0 leaves the maps as they are. */
export const HAND_PAINT = { handPaint: { value: 0 }, handGlove: { value: new THREE.Color() }, handSleeve: { value: new THREE.Color() } };
/** A sleeve is the bluer cloth, a glove the grey: the share of blue over red that tells them apart, and each one's mean light (linear luma). */
export const HAND_SPLIT = { from: 0.35, to: 0.5, glove: 0.034, sleeve: 0.052, most: 1.7 } as const;
function handsShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  gridShader.call(this, shader);
  Object.assign(shader.uniforms, HAND_PAINT);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float handPaint;\nuniform vec3 handGlove, handSleeve;')
    // The map's own folds and wear stay, as shades of the character's colour.
    .replace('#include <map_fragment>', `#include <map_fragment>
if ( handPaint > 0.0 ) {
  float sleeve = smoothstep( ${HAND_SPLIT.from.toFixed(2)}, ${HAND_SPLIT.to.toFixed(2)}, ( diffuseColor.b - diffuseColor.r ) / max( diffuseColor.b, 1e-3 ) );
  diffuseColor.rgb = mix( handGlove, handSleeve, sleeve ) * min( dot( diffuseColor.rgb, ${LUMA_GLSL} ) / mix( ${HAND_SPLIT.glove.toFixed(3)}, ${HAND_SPLIT.sleeve.toFixed(3)}, sleeve ), ${HAND_SPLIT.most.toFixed(1)} );
}`);
}
function handsKey(this: THREE.Material): string {
  return `hands|${gridKey.call(this)}`;
}

/** The share of a weapon set's metalness an enemy's prop keeps (`weaponPropMaterial`). */
export const PROP_METALNESS = 0.4;
/**
 * A weapon set on an enemy's gun (render/weapons.ts, the realistic tiers'
 * props): PBR with the set's maps (stand-ins until they are in, as
 * `weaponMaterial`), lit by the probe grid as the characters are (not the
 * view model's floor), and tinted with its figure's hit. Its metal is
 * `PROP_METALNESS` of the maps': a gun hanging at an enemy's side mirrors
 * the ground and the horizon, not the sky the view model's faces catch, so
 * at full metal the steel reads black; the rest of its albedo takes the sun.
 */
export function weaponPropMaterial(set: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: PROP_METALNESS });
  material.name = `${set}-prop`;
  material.onBeforeCompile = propShader;
  material.customProgramCacheKey = propKey;
  wearMaps(material, weaponStandIns());
  return material;
}

let levelDepth: THREE.MeshDepthMaterial | undefined;
let levelDepthSkinned: THREE.MeshDepthMaterial | undefined;
function levelDepthShader(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '');
}
const levelDepthKey = (): string => 'level-depth';
const makeLevelDepth = (): THREE.MeshDepthMaterial => {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = levelDepthShader;
  material.customProgramCacheKey = levelDepthKey;
  return material;
};
/**
 * The shadow pass of the textured level and of the realistic operators
 * (render/operators.ts). three's shared depth material takes each caster's
 * `map` and keeps the last one: once the streamed maps are freed, the next
 * caster without a map binds a freed albedo, and three uploads it again, for
 * good. This one is as three's (RGBA-packed depth) but never samples a map
 * (neither has cut-outs), so no streamed texture reaches the shadow pass.
 */
export function levelDepthMat(): THREE.MeshDepthMaterial {
  return levelDepth ??= makeLevelDepth();
}

/**
 * `levelDepthMat`'s twin for skinned casters (the realistic operators' bodies): the same material, patch and key,
 * so the same program. three binds a mesh's depth material as it is, and one material drawn skinned, then not,
 * looks its program up again (parameters, key and uniforms) at every switch between them in a shadow pass.
 */
export function levelDepthSkinnedMat(): THREE.MeshDepthMaterial {
  return levelDepthSkinned ??= makeLevelDepth();
}

/**
 * A new material as `levelDepthMat` (the same patch and key, so the same programs), for a probe that links one of
 * its programs ahead of its casters (render/operators.ts `skinnedDepthProbe`). Make it under `quietly`.
 */
export function levelDepthTwin(): THREE.MeshDepthMaterial {
  return makeLevelDepth();
}

/**
 * A realistic level mesh's groups as the shadow pass draws them
 * (render/index.ts, `_casters`). Every level material casts alike (opaque,
 * front side, through `levelDepthMat`), so each run of visible groups is one
 * draw on material 0, and a hidden (flat-only) group ends a run: a mesh of
 * ten tags costs one draw per shadow cascade, not ten.
 */
export function casterGroups(groups: readonly THREE.GeometryGroup[], looks: readonly THREE.Material[]): THREE.GeometryGroup[] {
  const runs: THREE.GeometryGroup[] = [];
  for (const { start, count, materialIndex = 0 } of groups) {
    if (!looks[materialIndex]?.visible) continue;
    const last = runs.at(-1);
    if (last && last.start + last.count === start) last.count += count;
    else runs.push({ start, count, materialIndex: 0 });
  }
  return runs;
}

let hidden: THREE.MeshBasicMaterial | undefined;
/** Not drawn and casts no shadow: a flat-only group of a level mesh on the realistic tiers. */
export function hiddenMat(): THREE.MeshBasicMaterial {
  return hidden ??= new THREE.MeshBasicMaterial({ visible: false });
}

let clouds: THREE.MeshLambertMaterial | undefined;
/** Flat-shaded cloud puffs. Unfogged like the dome they sit against; the emissive keeps undersides light. */
export function cloudMat(): THREE.MeshLambertMaterial {
  return clouds ??= new THREE.MeshLambertMaterial({
    color: SURF.cloud, emissive: SURF.cloud, emissiveIntensity: 0.4, flatShading: true, fog: false,
  });
}

// Private factories keep every material constructor in this module.
export function makePostMaterial(uniforms: PostUniforms, vertexShader: string, fragmentShader: string): THREE.ShaderMaterial {
  let material = posts.get(uniforms);
  if (material === undefined) posts.set(uniforms, material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthWrite: false, depthTest: false,
  }));
  return material;
}

export function makeLabelMaterial(texture: THREE.Texture): THREE.MeshBasicMaterial {
  let material = labels.get(texture);
  if (material === undefined) {
    material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
    material.addEventListener('dispose', () => labels.delete(texture));
    labels.set(texture, material);
  }
  return material;
}
