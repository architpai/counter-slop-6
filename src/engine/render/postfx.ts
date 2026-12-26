import * as THREE from 'three';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GRADE, SURF, TONE, TONE_HEX } from './palette';
import { makePostMaterial } from './materials';
import type { Look } from './quality';
import type { Grade } from '../types';

/** The four feedback intensities of §3.6, rebuilt by `boot` every frame. */
export interface PostFX {
  hurt: number;
  flash: number;
  slow: number;
  lowHp: number;
  dusk?: number; outage?: number; storm?: number;
  /** The brightness setting as a gamma offset: 0 leaves the picture alone, below 0 lifts the dark. */
  gamma?: number;
}

/** What the pass chain runs; `Renderer.applyQuality` builds it from the quality values. */
export interface PostConfig {
  look: Look;
  /** MSAA samples on the scene target: 0, 2 or 4. */
  samples: number;
  fxaa: boolean;
  smaa: boolean;
  /** GTAO resolution as a share of the scene target: 0 (off), 0.5 or 1. */
  ao: number;
  /**
   * Soft particles (R5): keep the scene's depth texture without AO (AO needs
   * it anyway), for the particles' layer to read (`drawSoft`), and composite
   * that layer over the scene in the bloom and tone passes.
   */
  depth: boolean;
  bloom: boolean;
  /**
   * Light shafts (R8, Graphics → Light shafts): rays from the sun through
   * the sky's gaps, read from the scene's depth texture (kept for them as
   * for AO); with bloom on, the lens dirt the bloom lights as well.
   */
  shafts: boolean;
}

/**
 * The slice of the depth range the weapon rig draws into while the depth
 * texture is read (AO). The world keeps [0, 1]; nothing in it comes closer
 * than 8 cm, which is where world depth reaches this value, so the rig always
 * wins the depth test and every pass can tell rig pixels apart.
 */
export const RIG_DEPTH = 0.01;
/** GTAO: occluders within this many metres darken a point. */
const AO_RADIUS = 1.1;
/** GTAO darkens by at most this share of the ambient light, so enemies in a corner still read. */
const AO_STRENGTH = 0.8;
/** Bloom: exposed brightness where the glow starts, the soft knee below it, and the mix. */
const BLOOM_THRESHOLD = 1.1;
const BLOOM_KNEE = 0.5;
const BLOOM_STRENGTH = 0.05;
/** Half, quarter … 1/32 resolution. */
const BLOOM_LEVELS = 5;
/**
 * The soft particles' layer is drawn at half the scene target's size from
 * this many rows up (a high-DPI frame: still a texel per CSS pixel), at its
 * full size below. Smoke and fire are soft; the layer's clear and reads cost
 * a quarter as much.
 */
const SOFT_HALF_FROM = 1400;
/** Contrast-adaptive sharpen after SMAA: 0 none, 1 the most CAS gives. */
const SHARPEN = 0.35;
/** Light shafts' targets against the scene target, per axis: a quarter (soft rays need no more). */
const SHAFT_SCALE = 0.25;
/**
 * Radius of the sky round the sun that sends shafts, in screen heights (a
 * Gaussian's): the disc and its bright halo only. A wider patch lays an even
 * veil over the frame instead of rays, since every pixel's taps then find
 * open sky.
 */
const SHAFT_RADIUS = 0.1;
/**
 * How far the rays reach from the sun on the screen, in screen heights (a
 * Gaussian's radius): the blur averages every pixel's line to the sun, so
 * without it a pixel across the frame still takes the open sky by the sun.
 */
const SHAFT_REACH = 0.4;
/**
 * A ray's share over a surface, against over open sky: a ray is the air lit
 * in front of whatever is behind it, and reads best against dark steel or a
 * canopy, but at full strength it lifted their darks the most (after AgX).
 */
const SHAFT_ON_SOLID = 0.6;
/** Taps per blur pass, and each tap's weight against the one before on the first (long) pass. */
const SHAFT_TAPS = 16;
const SHAFT_DECAY = 0.92;
/**
 * A map's `shafts` strength times this, times the sun's colour (its
 * irradiance over its peak), is the light a ray adds, in scene units (a white
 * ground in full sun is 1).
 */
const SHAFT_GAIN = 0.3;
/**
 * The lens dirt's gain over the wide bloom (its 1/8 resolution level and
 * below): specks a bright source lights nearby, the sun most. Subtle; the
 * texture peaks at 1.
 */
const DIRT_STRENGTH = 0.7;

/**
 * AO darkens ambient light only. Every opaque lit material writes the share of
 * its light that is not direct (sun) light into alpha, which nothing else reads
 * in the scene target (opaque materials draw without blending), and the AO
 * lookup scales its darkening by it: a sunlit wall or grunt keeps its
 * brightness, a corner in shade darkens fully. Unlit and transparent materials
 * keep their own alpha, so AO applies to them as before. With AO off nothing
 * reads it: the patched lit materials then define `NO_AO_ALPHA` (in their
 * program keys; render/materials.ts `setAoAlpha`) and skip the write.
 */
const OPAQUE_CHUNK = THREE.ShaderChunk.opaque_fragment;
if (!OPAQUE_CHUNK.includes('gl_FragColor = vec4( outgoingLight, diffuseColor.a );')) throw new Error('three changed opaque_fragment: update render/postfx.ts');
THREE.ShaderChunk.opaque_fragment = OPAQUE_CHUNK + /* glsl */`
#if defined( OPAQUE ) && ! defined( PREMULTIPLIED_ALPHA ) && ! defined( NO_AO_ALPHA ) && ( defined( LAMBERT ) || defined( PHONG ) || defined( STANDARD ) || defined( TOON ) )
	gl_FragColor.a = 1.0 - clamp( dot( reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3( 0.2126, 0.7152, 0.0722 ) )
		/ max( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-6 ), 0.0, 1.0 );
#endif
`;

/**
 * The soft particles' layer over the scene colour (`Composite.drawSoft`): a
 * premultiplied colour and coverage, laid over as blending would have.
 */
const SOFT_GLSL = `
  uniform sampler2D soft;
  uniform float softOn;
  vec3 withSoft(vec3 col, vec2 uv) {
    if (softOn < 0.5) return col;
    vec4 s = texture2D(soft, uv);
    return col * (1.0 - s.a) + s.rgb;
  }
`;

/** Shared by every pass: one triangle over the whole target (or its viewport). */
const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position, 1.0);
  }
`;

/**
 * Dynamic resolution draws into the lower-left corner of each target (its
 * viewport) instead of resizing it. A pass reads its source at
 * `vUv * uvScale`, the share of the source that holds this frame, and clamps
 * its taps to `uvMax`, the centre of the last texel drawn, so what a larger
 * frame left beyond the edge never bleeds in. At full scale this is exactly
 * the sampler's own clamp to edge.
 */
const REGION_GLSL = `
  uniform vec2 uvScale, uvMax;
`;

/** Classic single-pass FXAA (Lottes' "FXAA 2" shape): one edge direction, two blends. */
const fxaa = (luma: string): string => `
  float lumaOf(vec3 c) { return ${luma}; }
  vec3 fxaa(vec2 uv) {
    vec3 nw = tap(uv + vec2(-1.0, -1.0) * texel), ne = tap(uv + vec2(1.0, -1.0) * texel);
    vec3 sw = tap(uv + vec2(-1.0, 1.0) * texel), se = tap(uv + vec2(1.0, 1.0) * texel);
    vec3 m = tap(uv);
    float lNW = lumaOf(nw), lNE = lumaOf(ne), lSW = lumaOf(sw), lSE = lumaOf(se), lM = lumaOf(m);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * texel;
    vec3 a = 0.5 * (tap(uv - dir / 6.0) + tap(uv + dir / 6.0));
    vec3 b = a * 0.5 + 0.25 * (tap(uv - dir * 0.5) + tap(uv + dir * 0.5));
    float lB = lumaOf(b);
    return lB < lMin || lB > lMax ? a : b;
  }
`;

/**
 * Per-mood grade on the tone-mapped image (see the Low shader for why it works
 * this way). With S_CURVE (the realistic look) contrast bends through 0.5
 * instead of scaling about it, so black stays black and a dark channel is not
 * cut to 0: that cut turned dark paint in blue shade flat navy.
 */
const GRADE_GLSL = `
  uniform vec3 lift, gain;
  uniform float saturation, contrast;
  vec3 grade(vec3 col) {
    col *= gain;
    vec3 p = sqrt(max(col, 0.0));
    p += lift * (1.0 - p);
    #ifdef S_CURVE
    p = clamp(p, 0.0, 1.0);
    p = mix(0.5 * pow(2.0 * p, vec3(contrast)), 1.0 - 0.5 * pow(2.0 - 2.0 * p, vec3(contrast)), step(0.5, p));
    #else
    p = max((p - 0.5) * contrast + 0.5, 0.0);
    #endif
    col = p * p;
    return clamp(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, saturation), 0.0, 1.0);
  }
`;

/** Gameplay feedback (§3.6), exactly as specified, on linear colour. Always the last step. */
const FEEDBACK_GLSL = `
  uniform float time, aspect, hurtIn, lowHp, flash, slow, dusk, outage, storm, gamma;
  uniform vec3 hostile, background;
  vec3 feedback(vec3 col, vec2 uv) {
    float vig = smoothstep(0.32, 0.9, length((uv - 0.5) * vec2(aspect, 1.0)));
    // Apply the time of day before feedback so damage and accessibility cues keep their contrast.
    vec3 twilight = mix(vec3(1.), vec3(.35,.49,.77), dusk);
    twilight += vec3(.13,.035,0.) * (4. * dusk * (1. - dusk));
    col *= twilight * mix(vec3(1.), vec3(.52,.68,.83), storm);
    // A power cut is cool and even. Red at the edges always means damage, so no event may use it.
    col *= mix(vec3(1.), vec3(.68,.77,.92), outage);
    if (gamma != 0.0) col = pow(max(col, 0.0), vec3(1.0 + gamma));
    float hurt = clamp(hurtIn + lowHp * (0.35 + 0.25 * sin(6.0 * time)), 0.0, 1.0);
    col = mix(col, hostile * 0.9, hurt * vig);
    col = mix(col, background, flash);
    float lum = dot(col, vec3(0.3, 0.5, 0.2));
    return mix(col, lum * vec3(0.8, 0.86, 1.0), slow * 0.55);
  }
`;

/**
 * AO lookup for the look passes. At half resolution the four nearest AO texels
 * are weighted by how close their depth is to this pixel's, so the dark of a
 * wall foot does not bleed onto the enemy standing in front of it.
 */
const AO_LOOKUP_GLSL = `
  uniform sampler2D depth, ao;
  /** The AO target's size, and its last texel drawn this frame. */
  uniform vec2 aoSize, aoLast;
  uniform float cameraNear, cameraFar;
  /** One AO texel's (weight, visibility): bilinear weight times depth agreement. */
  vec2 aoTap(vec2 cell, float z, float bilinear) {
    vec2 s = texture2D(ao, (min(cell, aoLast) + 0.5) / aoSize).rg;
    return vec2(bilinear * max(1e-3, 1.0 - abs(s.g - z) / (0.1 * z)), s.r);
  }
  // ambient: the scene's alpha, the share of this pixel's light that AO may darken.
  float occlusion(vec2 uv, float ambient) {
    float d = texture2D(depth, min(uv, uvMax)).x;
    if (d < ${RIG_DEPTH.toFixed(4)} || d >= 1.0) return 1.0;
    float z = -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
    vec2 st = uv * aoSize - 0.5, base = floor(st), f = st - base;
    vec2 a = aoTap(base, z, (1.0 - f.x) * (1.0 - f.y)), b = aoTap(base + vec2(1.0, 0.0), z, f.x * (1.0 - f.y));
    vec2 c = aoTap(base + vec2(0.0, 1.0), z, (1.0 - f.x) * f.y), e = aoTap(base + vec2(1.0, 1.0), z, f.x * f.y);
    float sum = a.x * a.y + b.x * b.y + c.x * c.y + e.x * e.y, weight = a.x + b.x + c.x + e.x;
    return mix(1.0, sum / max(weight, 1e-6), ${AO_STRENGTH.toFixed(2)} * clamp(ambient, 0.0, 1.0));
  }
`;

/** The feedback intensities `draw` copies into the uniforms each frame (`hurt` into `hurtIn`). */
const FX_KEYS = ['hurt', 'lowHp', 'flash', 'slow', 'dusk', 'outage', 'storm', 'gamma'] as const;

type U<T> = THREE.IUniform<T>;
/** Feedback uniforms, one set shared by the Low composite and the realistic final pass. */
type FeedbackUniforms = {
  dusk: U<number>; outage: U<number>; storm: U<number>; gamma: U<number>;
  time: U<number>; aspect: U<number>; hurtIn: U<number>; lowHp: U<number>; flash: U<number>; slow: U<number>;
  hostile: U<THREE.Color>; background: U<THREE.Color>;
};
type GradeUniforms = { lift: U<THREE.Vector3>; gain: U<THREE.Vector3>; saturation: U<number>; contrast: U<number> };
type AoLookupUniforms = {
  depth: U<THREE.Texture | null>; ao: U<THREE.Texture | null>; aoSize: U<THREE.Vector2>; aoLast: U<THREE.Vector2>;
  cameraNear: U<number>; cameraFar: U<number>;
};
type BloomUniforms = { bloom: U<THREE.Texture | null>; bloomStrength: U<number>; bloomMax: U<THREE.Vector2> };
/** The drawn share of a pass's source (see REGION_GLSL). */
type RegionUniforms = { uvScale: U<THREE.Vector2>; uvMax: U<THREE.Vector2> };

/**
 * The shader's uniform table. A type alias, not an interface, so it keeps the
 * implicit index signature `makePostMaterial` needs.
 */
type CompositeUniforms = FeedbackUniforms & GradeUniforms & AoLookupUniforms & BloomUniforms & RegionUniforms & {
  image: U<THREE.Texture>;
  /** One target texel in UV, for FXAA. */
  texel: U<THREE.Vector2>;
};
/** The soft particles' layer (premultiplied) and whether this frame drew one. */
type SoftUniforms = { soft: U<THREE.Texture>; softOn: U<number> };
type ToneUniforms = GradeUniforms & AoLookupUniforms & BloomUniforms & RegionUniforms & SoftUniforms & ShaftUniforms & {
  image: U<THREE.Texture>;
  exposure: U<number>;
};
type FinalUniforms = FeedbackUniforms & { image: U<THREE.Texture | null>; texel: U<THREE.Vector2> };
type GtaoUniforms = RegionUniforms & {
  depth: U<THREE.Texture | null>; aoSize: U<THREE.Vector2>; texel: U<THREE.Vector2>; projXY: U<THREE.Vector2>;
  cameraNear: U<number>; cameraFar: U<number>; radiusScale: U<number>; radiusMax: U<number>;
};
type BlurUniforms = RegionUniforms & { image: U<THREE.Texture | null>; texel: U<THREE.Vector2> };
/** The shafts' mask (from the scene's depth) and radial blur passes; `sunUv` is the sun on the screen. */
type ShaftMaskUniforms = RegionUniforms & {
  depth: U<THREE.Texture | null>; texel: U<THREE.Vector2>; sunUv: U<THREE.Vector2>; aspect: U<number>;
};
type ShaftBlurUniforms = RegionUniforms & {
  image: U<THREE.Texture | null>; sunUv: U<THREE.Vector2>; span: U<number>; decay: U<number>; reach: U<number>; aspect: U<number>;
};
/** The shafts and lens dirt as the tone pass adds them. */
type ShaftUniforms = {
  shafts: U<THREE.Texture>; shaftMax: U<THREE.Vector2>; shaftColor: U<THREE.Color>;
  dirt: U<THREE.Texture | null>; dirtBloom: U<THREE.Texture>; dirtMax: U<THREE.Vector2>;
};
type BloomPassUniforms = RegionUniforms & { image: U<THREE.Texture | null>; texel: U<THREE.Vector2> };

const regionUniforms = (): RegionUniforms => ({ uvScale: { value: new THREE.Vector2(1, 1) }, uvMax: { value: new THREE.Vector2(1, 1) } });
const ldrTarget = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(2, 2, {
  type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
});
const floatTarget = (format: THREE.PixelFormat, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(2, 2, {
    format, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    minFilter: filter, magFilter: filter, colorSpace: THREE.LinearSRGBColorSpace,
  });

/**
 * The frame after the scene pass (§3.6).
 *
 * Low (the flat look) is one pass, as before: FXAA, the soft-shoulder tone map,
 * the grade and the feedback, straight to the canvas. The realistic look is a
 * chain: GTAO from the depth buffer, the soft particles' layer laid over the
 * scene (`drawSoft`), threshold bloom at half resolution, AgX
 * tone mapping with the per-map exposure and grade, SMAA, a light
 * contrast-adaptive sharpen, then the feedback last. Each stage switches on
 * with its quality setting, and AO, bloom and SMAA work on either look.
 *
 * Every target is allocated at the render-scaled size and follows `resize`
 * (a window, pixel-ratio or render-scale change) only. Dynamic resolution
 * draws the scene, AO and bloom into a smaller viewport of the same targets
 * (`setScale`: uniform and viewport writes), and the tone pass scales the frame
 * back up, so SMAA, the sharpen and the feedback run at the full size. A
 * frame allocates nothing; a pass that switches off frees its targets, and
 * `dispose` frees them all.
 */
export class Composite {
  readonly target: THREE.WebGLRenderTarget;
  readonly uniforms: CompositeUniforms;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly triangle: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The config in force; read by the renderer and the tests. */
  config: PostConfig = { look: 'lowpoly', samples: 4, fxaa: false, smaa: false, ao: 0, depth: false, bloom: false, shafts: false };
  readonly _low: THREE.ShaderMaterial;
  readonly _tone: THREE.ShaderMaterial;
  readonly _final: THREE.ShaderMaterial;
  readonly _gtao: THREE.ShaderMaterial;
  readonly _blur: THREE.ShaderMaterial;
  readonly _prefilter: THREE.ShaderMaterial;
  readonly _down: THREE.ShaderMaterial;
  readonly _up: THREE.ShaderMaterial;
  readonly _toneUniforms: ToneUniforms;
  readonly _finalUniforms: FinalUniforms;
  readonly _gtaoUniforms: GtaoUniforms;
  readonly _blurUniforms: BlurUniforms;
  readonly _prefilterUniforms: BloomPassUniforms & SoftUniforms & { exposure: U<number> };
  readonly _downUniforms: BloomPassUniforms;
  readonly _upUniforms: BloomPassUniforms;
  readonly _shaftMask: THREE.ShaderMaterial;
  readonly _shaftBlur: THREE.ShaderMaterial;
  readonly _shaftMaskUniforms: ShaftMaskUniforms;
  readonly _shaftBlurUniforms: ShaftBlurUniforms;
  /**
   * The passes that write every pixel of their viewport with blending off; `_pass` clears their target first
   * (colour only), so a tiled GPU starts it without loading the old frame. The clear covers the whole target (no
   * scissor on these): under dynamic resolution the texels it adds beyond the viewport are ones every reader
   * already clamps away (uvMax, aoLast, bloomMax, shaftMax). Not the additive bloom upsample.
   */
  readonly _fills: ReadonlySet<THREE.ShaderMaterial>;
  /**
   * Light shafts (R8): the mask, then the blur's ping-pong; `[0]` holds the rays the tone pass adds. Allocated while
   * shafts are on. Two channels: every pass writes and reads red (rays) and green (open sky) only.
   */
  readonly _shafts = [floatTarget(THREE.RGFormat, THREE.LinearFilter), floatTarget(THREE.RGFormat, THREE.LinearFilter)] as const;
  /** The map's shaft strength (`Atmosphere.shafts`), where the sun is (world, towards it) and its hue, from the renderer. */
  _shaftStrength = 0;
  readonly _sunDir = new THREE.Vector3(0, 1, 0);
  readonly _sunColor = new THREE.Color(1, 1, 1);
  readonly _sunView = new THREE.Vector3();
  /** The lens dirt (R8): made once while shafts and bloom are on (`lensDirt`), freed with them. */
  _dirt: THREE.DataTexture | null = null;
  /** Raw GTAO, then its denoised copy; r is visibility, g the view depth in metres. */
  readonly _aoRaw = floatTarget(THREE.RGFormat, THREE.NearestFilter);
  readonly _aoBlur = floatTarget(THREE.RGFormat, THREE.NearestFilter);
  readonly _bloom: THREE.WebGLRenderTarget[] = Array.from({ length: BLOOM_LEVELS }, () => floatTarget(THREE.RGBAFormat, THREE.LinearFilter));
  /**
   * The soft particles' layer (R5), premultiplied, at the scene target's size
   * and drawn share; allocated while soft particles are on (`depth`).
   */
  readonly _soft = floatTarget(THREE.RGBAFormat, THREE.LinearFilter);
  /** The layer's size against the scene target's (`SOFT_HALF_FROM`). */
  _softScale = 1;
  readonly _softSizeOut = new THREE.Vector2();
  readonly _softUniforms: SoftUniforms = { soft: { value: this._soft.texture }, softOn: { value: 0 } };
  /** Tone-mapped, sRGB-encoded frames for SMAA and the final pass. */
  readonly _ldr = ldrTarget();
  readonly _ldr2 = ldrTarget();
  _smaa: SMAAPass | null = null;
  _depth: THREE.DepthTexture | null = null;
  /** Allocated size of the scene target. */
  _width = 2;
  _height = 2;
  /** Dynamic resolution's share of it, per axis. */
  _scale = 1;
  _exposure = 1;
  /** The drawn share of the scene target, for the passes that read it. */
  readonly _sceneRegion = regionUniforms();
  readonly _clear = new THREE.Color();
  /**
   * With `_oneRender` (High and Ultra: render/index.ts `_fightCpu`, set at each quality change and read at each
   * `draw`), the chain runs inside one `render` of `scene` (`_afterChain`, its `onAfterRender` for that render only),
   * each pass a `renderBufferDirect` there: the draw a render of the lone triangle made, without that render's list,
   * sort, light and shadow steps. Set by `draw` for that render (`_chainCamera`) and while its passes run
   * (`_inChain`); `_pass` outside it (the perf harness's calibration pass) renders as before. For the outer render
   * the triangle wears `_final` switched off (`visible`): not drawn, but its geometry is still uploaded. Not a
   * material of its own: three's constructor draws a uuid from Math.random, which would shift every random draw after
   * it (the perf harness seeds it at boot). Off (Low, Medium, custom values), each pass renders itself, as before.
   */
  _oneRender = false;
  _chainCamera: THREE.PerspectiveCamera | null = null;
  _chainStrength = 0;
  _inChain = false;
  readonly _afterChain = (renderer: THREE.WebGLRenderer): void => {
    const camera = this._chainCamera;
    if (camera === null) return;
    this._chainCamera = null;
    this._final.visible = true;
    this._inChain = true;
    try {
      this._chain(renderer, camera, this._chainStrength);
    } finally {
      this._inChain = false;
    }
  };

  constructor() {
    this.target = new THREE.WebGLRenderTarget(2, 2, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: true, stencilBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
      // The canvas `antialias` flag does nothing for an offscreen target; MSAA has to live here.
      samples: 4,
    });
    const feedback: FeedbackUniforms = {
      dusk: { value: 0 }, outage: { value: 0 }, storm: { value: 0 }, gamma: { value: 0 },
      time: { value: 0 }, aspect: { value: 1 },
      hurtIn: { value: 0 }, lowHp: { value: 0 }, flash: { value: 0 }, slow: { value: 0 },
      hostile: { value: new THREE.Color(TONE_HEX[TONE.HOSTILE]) },
      background: { value: new THREE.Color(SURF.sky) },
    };
    const grade: GradeUniforms = {
      lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, saturation: { value: 1 }, contrast: { value: 1 },
    };
    const aoLookup: AoLookupUniforms = {
      depth: { value: null }, ao: { value: this._aoBlur.texture }, aoSize: { value: new THREE.Vector2(1, 1) },
      aoLast: { value: new THREE.Vector2() }, cameraNear: { value: 0.1 }, cameraFar: { value: 100 },
    };
    const bloom: BloomUniforms = { bloom: { value: this._bloom[0]!.texture }, bloomStrength: { value: BLOOM_STRENGTH },
      bloomMax: { value: new THREE.Vector2(1, 1) } };
    const region = this._sceneRegion;
    this.uniforms = { ...feedback, ...grade, ...aoLookup, ...bloom, ...region,
      image: { value: this.target.texture }, texel: { value: new THREE.Vector2(0.5, 0.5) } };
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this._low = makePostMaterial(this.uniforms, VERTEX, `
      #include <packing>
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      ${GRADE_GLSL}
      ${FEEDBACK_GLSL}
      ${REGION_GLSL}

      vec3 tap(vec2 uv) { return texture2D(image, min(uv, uvMax)).rgb; }

      #ifdef FXAA
      ${fxaa('sqrt(dot(min(c, 1.0), vec3(0.299, 0.587, 0.114)))')}
      #endif
      #ifdef AO
      ${AO_LOOKUP_GLSL}
      #endif
      #ifdef BLOOM
      uniform sampler2D bloom;
      uniform float bloomStrength;
      uniform vec2 bloomMax;
      #endif

      // Tone mapping: identity up to the knee, then a soft roll-off to white, so
      // the flat palette keeps its values and only over-lit faces are compressed.
      vec3 shoulder(vec3 c) {
        const float knee = 0.8;
        return min(c, knee) + (1.0 - knee) * (1.0 - exp(-max(c - knee, 0.0) / (1.0 - knee)));
      }

      void main() {
        vec2 uv = vUv * uvScale;
        #ifdef FXAA
        vec3 col = fxaa(uv);
        #else
        vec3 col = tap(uv);
        #endif
        #ifdef AO
        col *= occlusion(uv, texture2D(image, min(uv, uvMax)).a);
        #endif
        #ifdef BLOOM
        col += texture2D(bloom, min(uv, bloomMax)).rgb * bloomStrength;
        #endif
        // Per-mood grade on the tone-mapped image: gain in linear light, then
        // lift and contrast in a perceptual (square-root) space. Lift there
        // tints the shadows but leaves black black, so dark kit (the guns, the
        // slate roofs) keeps its hue from map to map. Saturation last.
        col = grade(shoulder(col));
        // Gameplay feedback (§3.6) stays last and unchanged.
        gl_FragColor = vec4(feedback(col, vUv), 1.0);
        #ifdef LDR_OUT
        // SMAA follows and wants sRGB values; it writes them to the canvas as they are.
        gl_FragColor.rgb = sRGBTransferOETF(gl_FragColor).rgb;
        #else
        #include <colorspace_fragment>
        #endif
      }
    `);

    this._toneUniforms = { ...grade, ...aoLookup, ...bloom, ...region, ...this._softUniforms, image: { value: this.target.texture }, exposure: { value: 1 },
      shafts: { value: this._shafts[0]!.texture }, shaftMax: { value: new THREE.Vector2(1, 1) }, shaftColor: { value: new THREE.Color(0, 0, 0) },
      dirt: { value: null }, dirtBloom: { value: this._bloom[2]!.texture }, dirtMax: { value: new THREE.Vector2(1, 1) } };
    this._tone = makePostMaterial(this._toneUniforms, VERTEX, `
      #include <packing>
      uniform sampler2D image;
      uniform float exposure;
      varying vec2 vUv;
      #define S_CURVE
      ${GRADE_GLSL}
      ${REGION_GLSL}
      #ifdef AO
      ${AO_LOOKUP_GLSL}
      #endif
      #ifdef BLOOM
      uniform sampler2D bloom;
      uniform float bloomStrength;
      uniform vec2 bloomMax;
      #endif
      #ifdef SOFT
      ${SOFT_GLSL}
      #endif
      #ifdef SHAFTS
      uniform sampler2D shafts;
      uniform vec2 shaftMax;
      uniform vec3 shaftColor;
      #endif
      #if defined( DIRT ) && defined( BLOOM )
      uniform sampler2D dirt, dirtBloom;
      uniform vec2 dirtMax;
      #endif

      // AgX (Troy Sobotka's, in the common minimal fit): a log encoding over
      // 16.5 stops, a sigmoid, and back. Bright colours desaturate towards white
      // instead of skewing hue, so a sunlit orange wall stays orange.
      vec3 agx(vec3 c) {
        const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
        const mat3 fromRec2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
        const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
          vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
        const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
          vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
        const float minEv = -12.47393, maxEv = 4.026069;
        c = inset * (toRec2020 * c);
        c = clamp((log2(max(c, 1e-10)) - minEv) / (maxEv - minEv), 0.0, 1.0);
        vec3 x2 = c * c, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        // A mild "punchy" look, as Blender's: a touch more contrast before the outset.
        c = pow(max(c, 0.0), vec3(1.12));
        c = fromRec2020 * pow(max(outset * c, 0.0), vec3(2.2));
        // Dark, strongly coloured light (sky-blue shade on blue paint) leaves the sRGB gamut
        // here. Cutting each channel at 0 skews the hue towards flat navy or black; instead
        // move towards grey at the same luminance until the smallest channel is 8 % of it.
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), m = min(c.r, min(c.g, c.b));
        if (l > 0.0 && m < 0.08 * l) c = l + (c - l) * (0.92 * l / (l - m));
        return clamp(c, 0.0, 1.0);
      }

      // Draws the whole LDR target: at a reduced dynamic scale, this is where the frame scales back up.
      void main() {
        vec2 uv = min(vUv * uvScale, uvMax);
        vec4 scene = texture2D(image, uv);
        vec3 col = scene.rgb;
        #ifdef AO
        col *= occlusion(uv, scene.a);
        #endif
        #ifdef SOFT
        col = withSoft(col, uv);
        #endif
        #ifdef BLOOM
        col += texture2D(bloom, min(uv, bloomMax)).rgb * bloomStrength;
        #ifdef DIRT
        // Lens dirt (R8): specks the wide glow round a bright source lights, the sun above all.
        col += texture2D(dirtBloom, min(uv, dirtMax)).rgb * texture2D(dirt, vUv).r * ${DIRT_STRENGTH.toFixed(2)};
        #endif
        #endif
        #ifdef SHAFTS
        col += texture2D(shafts, min(uv, shaftMax)).r * shaftColor;
        #endif
        col = grade(agx(col * exposure));
        // sRGB out for SMAA and the sharpen, with half a level of dither against banding in the sky.
        vec3 s = sRGBTransferOETF(vec4(col, 1.0)).rgb;
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(s + (noise - 0.5) / 255.0, 1.0);
      }
    `);

    this._finalUniforms = { ...feedback, image: { value: this._ldr.texture }, texel: { value: new THREE.Vector2(0.5, 0.5) } };
    this._final = makePostMaterial(this._finalUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      ${FEEDBACK_GLSL}
      vec3 tap(vec2 uv) { return texture2D(image, uv).rgb; }
      #ifdef FXAA
      ${fxaa('dot(c, vec3(0.299, 0.587, 0.114))')}
      #endif

      // AMD's contrast-adaptive sharpening, the one-pass cross form: sharpen
      // less where the neighbourhood is already contrasty. The result stays
      // inside its neighbours' range, so a hard edge (a shadow's texel steps)
      // gets no bright or dark halo.
      vec3 sharpen(vec2 uv) {
        vec3 a = tap(uv + vec2(0.0, texel.y)), b = tap(uv - vec2(texel.x, 0.0)), c = tap(uv);
        vec3 d = tap(uv + vec2(texel.x, 0.0)), e = tap(uv - vec2(0.0, texel.y));
        vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
        vec3 amp = sqrt(clamp(min(lo, 2.0 - hi) / max(hi, 1e-4), 0.0, 1.0));
        vec3 w = -amp * mix(0.125, 0.2, ${SHARPEN.toFixed(2)});
        return clamp((c + w * (a + b + d + e)) / (1.0 + 4.0 * w), lo, hi);
      }

      void main() {
        #ifdef FXAA
        vec3 col = fxaa(vUv);
        #else
        vec3 col = sharpen(vUv);
        #endif
        col = sRGBTransferEOTF(vec4(col, 1.0)).rgb;
        gl_FragColor = vec4(feedback(col, vUv), 1.0);
        #include <colorspace_fragment>
      }
    `);

    // It reads the scene's depth, so it shares the scene's region.
    this._gtaoUniforms = {
      ...region, depth: { value: null }, aoSize: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2(1, 1) },
      projXY: { value: new THREE.Vector2(1, 1) }, cameraNear: { value: 0.1 }, cameraFar: { value: 100 },
      radiusScale: { value: 1 }, radiusMax: { value: 1 },
    };
    this._gtao = makePostMaterial(this._gtaoUniforms, VERTEX, `
      #include <packing>
      uniform sampler2D depth;
      uniform vec2 aoSize, texel, projXY;
      uniform float cameraNear, cameraFar, radiusScale, radiusMax;
      ${REGION_GLSL}
      #define SLICES 2
      #define STEPS 4
      const float PI = 3.141592653589793, HALF_PI = 1.5707963267948966;
      const float RADIUS = ${AO_RADIUS.toFixed(2)};
      const float RIG = ${RIG_DEPTH.toFixed(4)};

      // A depth-texture UV to view space; the drawn region spans the whole screen.
      vec3 viewAt(vec2 uv, float d) {
        float z = perspectiveDepthToViewZ(d, cameraNear, cameraFar);
        return vec3((uv / uvScale * 2.0 - 1.0) * projXY * -z, z);
      }
      vec3 viewPos(vec2 uv) { return viewAt(uv, texture2D(depth, min(uv, uvMax)).x); }
      // Sample the depth at a texel centre, and place the point there: a UV on a texel edge
      // (every half-resolution pixel centre is one) picks either side and bands flat ground.
      vec2 centre(vec2 uv) { return min((floor(uv / texel) + 0.5) * texel, uvMax); }
      float fastAcos(float x) {
        float r = (-0.156583 * abs(x) + HALF_PI) * sqrt(1.0 - abs(x));
        return x >= 0.0 ? r : PI - r;
      }
      // A 4 x 4 ordered pattern: the blur pass averages exactly one period of it.
      float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

      // Ground-truth AO (Jimenez et al. 2016, after Intel's XeGTAO): per slice,
      // find the highest horizon on each side within RADIUS and integrate the
      // cosine-weighted visible arc around the (depth-derived) normal.
      void main() {
        // This AO pixel's own depth texel, found in whole numbers (half resolution: 2i).
        vec2 uv = (floor(floor(gl_FragCoord.xy) / (texel * aoSize) + 0.5) + 0.5) * texel;
        float d = texture2D(depth, uv).x;
        vec3 P = viewAt(uv, d);
        if (d < RIG || d >= 1.0) { gl_FragColor = vec4(1.0, -P.z, 0.0, 1.0); return; }
        // The normal from the flatter neighbour on each axis, so silhouettes do not bend it.
        vec3 l = P - viewPos(uv - vec2(texel.x, 0.0)), r = viewPos(uv + vec2(texel.x, 0.0)) - P;
        vec3 b = P - viewPos(uv - vec2(0.0, texel.y)), t = viewPos(uv + vec2(0.0, texel.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        vec3 V = normalize(-P);
        // The radius in AO pixels; a few pixels means too far away to matter.
        float pixels = min(RADIUS * radiusScale / -P.z, radiusMax);
        if (pixels < 2.0) { gl_FragColor = vec4(1.0, -P.z, 0.0, 1.0); return; }
        float falloffMul = -1.0 / (0.615 * RADIUS), falloffAdd = (1.0 - 0.615) / 0.615 + 1.0;
        vec2 cell = floor(gl_FragCoord.xy);
        float sliceNoise = bayer4(cell), stepNoise = bayer4(cell.yx + vec2(1.0, 2.0));
        float visibility = 0.0;
        for (int s = 0; s < SLICES; s++) {
          float phi = (float(s) + sliceNoise) * PI / float(SLICES);
          vec2 omega = vec2(cos(phi), sin(phi));
          vec3 dir = vec3(omega, 0.0);
          vec3 ortho = dir - dot(dir, V) * V;
          vec3 axis = normalize(cross(ortho, V));
          vec3 projN = N - axis * dot(N, axis);
          float projLen = length(projN);
          float cosN = clamp(dot(projN, V) / max(projLen, 1e-4), 0.0, 1.0);
          float n = sign(dot(ortho, projN)) * fastAcos(cosN);
          float low0 = cos(n + HALF_PI), low1 = cos(n - HALF_PI);
          float h0c = low0, h1c = low1;
          for (int j = 0; j < STEPS; j++) {
            float f = (float(j) + stepNoise) / float(STEPS);
            vec2 offset = omega * max(f * f * pixels, float(j) + 1.0) / aoSize;
            vec2 uv0 = centre(uv + offset), uv1 = centre(uv - offset);
            float d0 = texture2D(depth, uv0).x, d1 = texture2D(depth, uv1).x;
            vec3 s0 = viewAt(uv0, d0) - P, s1 = viewAt(uv1, d1) - P;
            float len0 = length(s0), len1 = length(s1);
            // The gun occludes nothing, and neither does the sky.
            float w0 = d0 < RIG || d0 >= 1.0 ? 0.0 : clamp(len0 * falloffMul + falloffAdd, 0.0, 1.0);
            float w1 = d1 < RIG || d1 >= 1.0 ? 0.0 : clamp(len1 * falloffMul + falloffAdd, 0.0, 1.0);
            h0c = max(h0c, mix(low0, dot(s0 / len0, V), w0));
            h1c = max(h1c, mix(low1, dot(s1 / len1, V), w1));
          }
          float h0 = n + clamp(-fastAcos(h1c) - n, -HALF_PI, HALF_PI);
          float h1 = n + clamp(fastAcos(h0c) - n, -HALF_PI, HALF_PI);
          float sinN = sin(n);
          visibility += projLen * ((cosN + 2.0 * h0 * sinN - cos(2.0 * h0 - n)) + (cosN + 2.0 * h1 * sinN - cos(2.0 * h1 - n))) * 0.25;
        }
        // Squared, as XeGTAO's final power does: contact shadows read, open ground stays clear.
        float ao = clamp(visibility / float(SLICES), 0.0, 1.0);
        gl_FragColor = vec4(ao * ao, -P.z, 0.0, 1.0);
      }
    `);

    this._blurUniforms = { image: { value: this._aoRaw.texture }, texel: { value: new THREE.Vector2(1, 1) }, ...regionUniforms() };
    this._blur = makePostMaterial(this._blurUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      ${REGION_GLSL}
      // One period of the 4 x 4 noise, weighted by depth so edges stay sharp.
      void main() {
        vec2 uv = vUv * uvScale;
        vec2 centre = texture2D(image, uv).rg;
        float sum = 0.0, weight = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
          vec2 s = texture2D(image, min(uv + vec2(float(x), float(y)) * texel, uvMax)).rg;
          float w = max(0.0, 1.0 - abs(s.g - centre.g) / (0.05 * centre.g + 0.02));
          sum += s.r * w;
          weight += w;
        }
        gl_FragColor = vec4(weight > 0.0 ? sum / weight : centre.r, centre.g, 0.0, 1.0);
      }
    `);

    this._prefilterUniforms = { ...region, ...this._softUniforms, image: { value: this.target.texture }, texel: { value: new THREE.Vector2(1, 1) }, exposure: { value: 1 } };
    this._prefilter = makePostMaterial(this._prefilterUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 texel;
      uniform float exposure;
      varying vec2 vUv;
      ${REGION_GLSL}
      #ifdef SOFT
      ${SOFT_GLSL}
      vec3 tap(vec2 uv) { uv = min(uv, uvMax); return withSoft(texture2D(image, uv).rgb, uv); }
      #else
      vec3 tap(vec2 uv) { return texture2D(image, min(uv, uvMax)).rgb; }
      #endif
      // A 4 x 4 box down to half resolution, then a soft threshold on the exposed brightness.
      void main() {
        vec2 uv = vUv * uvScale;
        vec3 c = 0.25 * (tap(uv + vec2(-1.0, -1.0) * texel) + tap(uv + vec2(1.0, -1.0) * texel)
          + tap(uv + vec2(-1.0, 1.0) * texel) + tap(uv + vec2(1.0, 1.0) * texel));
        float bright = max(c.r, max(c.g, c.b)) * exposure;
        float soft = clamp(bright - ${(BLOOM_THRESHOLD - BLOOM_KNEE).toFixed(3)}, 0.0, ${(2 * BLOOM_KNEE).toFixed(3)});
        soft = soft * soft / ${(4 * BLOOM_KNEE + 1e-4).toFixed(4)};
        float keep = max(soft, bright - ${BLOOM_THRESHOLD.toFixed(3)}) / max(bright, 1e-4);
        // Capped, so one sun-disc pixel cannot flood the screen.
        gl_FragColor = vec4(min(c * keep, vec3(32.0)), 1.0);
      }
    `);
    this._downUniforms = { image: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, ...regionUniforms() };
    this._down = makePostMaterial(this._downUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      ${REGION_GLSL}
      vec3 tap(vec2 uv) { return texture2D(image, min(uv, uvMax)).rgb; }
      // Dual-filter downsample: the centre and four bilinear diagonals of the source.
      void main() {
        vec2 uv = vUv * uvScale;
        vec3 c = tap(uv) * 4.0 + tap(uv - texel) + tap(uv + texel)
          + tap(uv + vec2(texel.x, -texel.y)) + tap(uv - vec2(texel.x, -texel.y));
        gl_FragColor = vec4(c / 8.0, 1.0);
      }
    `);
    this._upUniforms = { image: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, ...regionUniforms() };
    this._up = makePostMaterial(this._upUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      ${REGION_GLSL}
      vec3 tap(vec2 uv) { return texture2D(image, min(uv, uvMax)).rgb; }
      // Dual-filter upsample (a tent), added onto the level above.
      void main() {
        vec2 uv = vUv * uvScale, h = texel * 0.5;
        vec3 c = tap(uv + vec2(-2.0 * h.x, 0.0)) + tap(uv + vec2(2.0 * h.x, 0.0))
          + tap(uv + vec2(0.0, -2.0 * h.y)) + tap(uv + vec2(0.0, 2.0 * h.y))
          + 2.0 * (tap(uv + vec2(-h.x, h.y)) + tap(uv + vec2(h.x, h.y)) + tap(uv + vec2(h.x, -h.y)) + tap(uv + vec2(-h.x, -h.y)));
        gl_FragColor = vec4(c / 12.0, 1.0);
      }
    `);
    this._up.blending = THREE.AdditiveBlending;

    // Light shafts (R8), at a quarter of the scene's size: the open sky round the sun, where the depth says sky
    // (the rig and every surface block it), then blurred along the rays towards the sun in two passes, a long one
    // and a short one that fills in between its taps (SHAFT_TAPS squared taps along each ray). The last pass
    // fades them with the distance from the sun on the screen and over surfaces (SHAFT_REACH, SHAFT_ON_SOLID).
    // Red is the rays, which the tone pass colours with the sun; green the texel's own open sky, carried through.
    this._shaftMaskUniforms = { ...region, depth: { value: null },
      texel: { value: new THREE.Vector2(1, 1) }, sunUv: { value: new THREE.Vector2(0.5, 0.5) }, aspect: { value: 1 } };
    this._shaftMask = makePostMaterial(this._shaftMaskUniforms, VERTEX, `
      uniform sampler2D depth;
      uniform vec2 texel, sunUv;
      uniform float aspect;
      varying vec2 vUv;
      ${REGION_GLSL}
      float sky(vec2 uv) { return step(1.0, texture2D(depth, min(uv, uvMax)).x); }
      void main() {
        vec2 uv = vUv * uvScale;
        // Four depth taps over this texel's footprint (four by four scene pixels): its share of open sky.
        float open = 0.25 * (sky(uv + vec2(-1.5, -1.5) * texel) + sky(uv + vec2(1.5, -1.5) * texel)
          + sky(uv + vec2(-1.5, 1.5) * texel) + sky(uv + vec2(1.5, 1.5) * texel));
        vec2 d = (vUv - sunUv) * vec2(aspect, 1.0);
        gl_FragColor = vec4(open * exp(-dot(d, d) / ${(SHAFT_RADIUS * SHAFT_RADIUS).toFixed(4)}), open, 0.0, 1.0);
      }
    `);
    this._shaftBlurUniforms = { ...regionUniforms(), image: { value: null }, sunUv: { value: new THREE.Vector2(0.5, 0.5) },
      span: { value: 1 }, decay: { value: SHAFT_DECAY }, reach: { value: 0 }, aspect: this._shaftMaskUniforms.aspect };
    this._shaftBlur = makePostMaterial(this._shaftBlurUniforms, VERTEX, `
      uniform sampler2D image;
      uniform vec2 sunUv;
      uniform float span, decay, reach, aspect;
      varying vec2 vUv;
      ${REGION_GLSL}
      // Taps from this texel towards the sun over span of the way, each weighted decay times the last; the
      // first is the texel itself, whose open sky passes through. With a reach (the last pass), the fades.
      void main() {
        vec2 step = (sunUv - vUv) * span / ${SHAFT_TAPS.toFixed(1)};
        float sum = 0.0, w = 1.0, total = 0.0;
        for (int i = 0; i < ${SHAFT_TAPS}; i++) {
          sum += texture2D(image, min((vUv + step * float(i)) * uvScale, uvMax)).r * w;
          total += w;
          w *= decay;
        }
        float open = texture2D(image, min(vUv * uvScale, uvMax)).g, rays = sum / total;
        if (reach > 0.0) {
          vec2 d = (vUv - sunUv) * vec2(aspect, 1.0);
          rays *= exp(-dot(d, d) / (reach * reach)) * mix(${SHAFT_ON_SOLID.toFixed(2)}, 1.0, open);
        }
        gl_FragColor = vec4(rays, open, 0.0, 1.0);
      }
    `);

    // Named for the three inspector and the pass-chain test.
    const names: [THREE.ShaderMaterial, string][] = [[this._low, 'composite'], [this._tone, 'agx'], [this._final, 'final'],
      [this._gtao, 'gtao'], [this._blur, 'ao-blur'], [this._prefilter, 'bloom-prefilter'], [this._down, 'bloom-down'], [this._up, 'bloom-up'],
      [this._shaftMask, 'shaft-mask'], [this._shaftBlur, 'shaft-blur']];
    for (const [material, name] of names) material.name = `post:${name}`;
    this._fills = new Set([this._low, this._tone, this._gtao, this._blur, this._prefilter, this._down, this._shaftMask, this._shaftBlur]);
    this.triangle = new THREE.Mesh(geometry, this._low);
    this.triangle.frustumCulled = false;
    this.scene.add(this.triangle);
    // Nothing here moves and VERTEX ignores the matrices: the triangle and the camera keep their identity
    // matrices, so no pass recomputes them.
    this.scene.matrixWorldAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    this.triangle.matrixAutoUpdate = false;
    this.setGrade(GRADE.neutral);
  }

  dispose(): void {
    this.target.dispose();
    this._depth?.dispose();
    for (const target of [this._aoRaw, this._aoBlur, this._soft, this._ldr, this._ldr2, ...this._bloom, ...this._shafts]) target.dispose();
    this._dirt?.dispose();
    this._dirt = null;
    this._smaa?.dispose();
    this._smaa = null;
    this.triangle.geometry.dispose();
    for (const material of [this._low, this._tone, this._final, this._gtao, this._blur, this._prefilter, this._down, this._up, this._shaftMask,
      this._shaftBlur]) material.dispose();
  }

  /**
   * The render-scaled size: a no-op at the same size, while a new size
   * reallocates the targets on their next use. Dynamic resolution does not
   * come here (see `setScale`).
   */
  resize(width: number, height: number, aspect: number): void {
    this._width = width;
    this._height = height;
    this.target.setSize(width, height);
    this._softScale = height >= SOFT_HALF_FROM ? 0.5 : 1;
    this._soft.setSize(Math.max(1, Math.round(width * this._softScale)), Math.max(1, Math.round(height * this._softScale)));
    this.uniforms.aspect.value = aspect;
    this.uniforms.texel.value.set(1 / width, 1 / height);
    this._finalUniforms.texel.value.set(1 / width, 1 / height);
    this._gtaoUniforms.texel.value.set(1 / width, 1 / height);
    this._ldr.setSize(width, height);
    this._ldr2.setSize(width, height);
    this._smaa?.setSize(width, height);
    this._sizeAo();
    for (let i = 0, w = width, h = height; i < BLOOM_LEVELS; i++) {
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
      this._bloom[i]!.setSize(w, h);
    }
    for (const target of this._shafts) target.setSize(Math.max(1, Math.round(width * SHAFT_SCALE)), Math.max(1, Math.round(height * SHAFT_SCALE)));
    this._shaftMaskUniforms.aspect.value = aspect;
    this._applyScale();
  }

  _sizeAo(): void {
    const scale = this.config.ao > 0 ? this.config.ao : 0.5;
    const width = Math.max(1, Math.round(this._width * scale)), height = Math.max(1, Math.round(this._height * scale));
    this._aoRaw.setSize(width, height);
    this._aoBlur.setSize(width, height);
    this._gtaoUniforms.aoSize.value.set(width, height);
    this._blurUniforms.texel.value.set(1 / width, 1 / height);
    // Shared by the Low composite and the tone pass.
    this.uniforms.aoSize.value.set(width, height);
  }

  /**
   * Dynamic resolution: draw the scene, AO and bloom into `scale` of each
   * target per axis. Viewport and uniform writes only, so a step costs nothing.
   */
  setScale(scale: number): void {
    this._scale = scale;
    this._applyScale();
  }

  /** Point every viewport and region uniform at the drawn share of its target. */
  _applyScale(): void {
    const scaled = this._scale < 1;
    const width = scaled ? Math.max(2, Math.floor(this._width * this._scale)) : this._width;
    const height = scaled ? Math.max(2, Math.floor(this._height * this._scale)) : this._height;
    setRegion(this._sceneRegion, width, height, this.target);
    this.target.viewport.set(0, 0, width, height);
    // The scissor keeps the scene pass's clear inside the drawn corner.
    this.target.scissor.set(0, 0, width, height);
    this.target.scissorTest = scaled;
    const softWidth = Math.min(this._soft.width, Math.max(1, Math.round(width * this._softScale)));
    const softHeight = Math.min(this._soft.height, Math.max(1, Math.round(height * this._softScale)));
    this._soft.viewport.set(0, 0, softWidth, softHeight);
    this._soft.scissor.set(0, 0, softWidth, softHeight);
    this._soft.scissorTest = scaled;
    const ao = this.config.ao > 0 ? this.config.ao : 0.5;
    const aoWidth = Math.min(this._aoRaw.width, Math.max(1, Math.round(width * ao)));
    const aoHeight = Math.min(this._aoRaw.height, Math.max(1, Math.round(height * ao)));
    this._aoRaw.viewport.set(0, 0, aoWidth, aoHeight);
    this._aoBlur.viewport.set(0, 0, aoWidth, aoHeight);
    setRegion(this._blurUniforms, aoWidth, aoHeight, this._aoRaw);
    this.uniforms.aoLast.value.set(aoWidth - 1, aoHeight - 1);
    this._gtaoUniforms.radiusMax.value = 0.12 * aoHeight;
    for (let i = 0, w = width, h = height; i < BLOOM_LEVELS; i++) {
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
      this._bloom[i]!.viewport.set(0, 0, w, h);
    }
    const first = this._bloom[0]!, drawn = first.viewport;
    this.uniforms.bloomMax.value.set((drawn.z - 0.5) / first.width, (drawn.w - 0.5) / first.height);
    const wide = this._bloom[2]!;
    this._toneUniforms.dirtMax.value.set((wide.viewport.z - 0.5) / wide.width, (wide.viewport.w - 0.5) / wide.height);
    const shaftWidth = Math.min(this._shafts[0].width, Math.max(1, Math.round(width * SHAFT_SCALE)));
    const shaftHeight = Math.min(this._shafts[0].height, Math.max(1, Math.round(height * SHAFT_SCALE)));
    for (const target of this._shafts) target.viewport.set(0, 0, shaftWidth, shaftHeight);
    setRegion(this._shaftBlurUniforms, shaftWidth, shaftHeight, this._shafts[0]);
    this._toneUniforms.shaftMax.value.copy(this._shaftBlurUniforms.uvMax.value);
  }

  /**
   * Switch passes on and off. Only what changed is rebuilt: MSAA samples or the
   * depth texture rebuild the scene target on its next use, a define change
   * recompiles one material once, and the targets of a pass that switched off
   * are freed (they reallocate if it comes back). Called on quality changes,
   * never per frame.
   */
  configure(config: PostConfig): void {
    const before = this.config;
    this.config = { ...config };
    const depth = config.ao > 0 || config.depth || config.shafts, ao = config.ao > 0;
    if (this.target.samples !== config.samples || (this.target.depthTexture !== null) !== depth) {
      this.target.samples = config.samples;
      if (depth && !this._depth) {
        this._depth = new THREE.DepthTexture(this._width, this._height);
        // 32-bit float depth: 24-bit steps show up as AO bands on flat ground at a distance.
        this._depth.type = THREE.FloatType;
      }
      // With the depth texture still attached, disposing the target frees it too.
      this.target.dispose();
      if (!depth) this._depth = null;
      this.target.depthTexture = this._depth;
    }
    // The MSAA resolve copies depth only for the depth texture: without one (Medium) nothing reads the resolved
    // depth, and three reads this flag at every resolve.
    this.target.resolveDepthBuffer = depth;
    this.uniforms.depth.value = this._gtaoUniforms.depth.value = this._shaftMaskUniforms.depth.value = this._depth;
    if (before.ao !== config.ao) {
      this._sizeAo();
      this._applyScale();
    }
    if (config.smaa && !this._smaa) {
      this._smaa = new SMAAPass(this._width, this._height);
      // Its edge pass discards non-edges, so stale edges must be cleared each frame (see `draw`).
      this._smaa.clear = true;
      // Edges are 0 or 1 in red and green, as the reference keeps them (RG8); three gives them RGBA16F. Set
      // before the target's first use, and `setSize` keeps the texture's format.
      const edges = this._smaa.edgesRT.texture;
      edges.format = THREE.RGFormat;
      edges.type = THREE.UnsignedByteType;
      // Before the first compile: every fetch at level 0 (`levelZero`), and no depth state. None of SMAA's targets
      // has a depth buffer (edges, weights, `_ldr2`, the canvas: `depth: false`), so the test always passed; off,
      // three no longer toggles the depth state against the other post passes (all off) every frame.
      const smaa = this._smaa;
      for (const [material, fetches] of [[smaa.materialEdges, 7], [smaa.materialWeights, 10], [smaa.materialBlend, 6]] as const) {
        material.fragmentShader = levelZero(material.fragmentShader, fetches);
        material.depthTest = material.depthWrite = false;
      }
    }
    if (!config.smaa && this._smaa) {
      this._smaa.dispose();
      this._smaa = null;
    }
    const realistic = config.look === 'realistic';
    if (!ao) for (const target of [this._aoRaw, this._aoBlur]) target.dispose();
    if (!config.bloom) for (const target of this._bloom) target.dispose();
    if (!config.depth) this._soft.dispose();
    if (!config.shafts) for (const target of this._shafts) target.dispose();
    const dirt = config.shafts && config.bloom && realistic;
    if (dirt && !this._dirt) this._dirt = lensDirt();
    if (!dirt && this._dirt) {
      this._dirt.dispose();
      this._dirt = null;
    }
    this._toneUniforms.dirt.value = this._dirt;
    // `_ldr` feeds SMAA on the flat look and the final pass on the realistic one; `_ldr2` is SMAA's output there.
    if (!realistic && !config.smaa) this._ldr.dispose();
    if (!realistic || !config.smaa) this._ldr2.dispose();
    setDefines(this._low, { FXAA: config.fxaa, AO: ao, BLOOM: config.bloom, LDR_OUT: config.smaa });
    setDefines(this._tone, { AO: ao, BLOOM: config.bloom, SOFT: config.depth, SHAFTS: config.shafts, DIRT: dirt });
    setDefines(this._prefilter, { SOFT: config.depth });
    setDefines(this._final, { FXAA: config.fxaa });
    // The Low composite and the realistic final pass both draw the feedback; only one runs.
    this._prefilterUniforms.exposure.value = realistic ? this._exposure : 1;
  }

  /** The soft particles' layer: its size, for their depth lookup (`gl_FragCoord` over it is the depth texture's UV). */
  get softSize(): THREE.Vector2 {
    return this._softSizeOut.set(this._soft.width, this._soft.height);
  }

  /** The scene's depth texture, while AO or the soft particles keep one (`PostConfig.depth`). */
  get depthTexture(): THREE.DepthTexture | null {
    return this._depth;
  }

  setGrade(grade: Grade): void {
    const u = this.uniforms;
    u.lift.value.fromArray(grade.lift);
    u.gain.value.fromArray(grade.gain);
    u.saturation.value = grade.saturation;
    u.contrast.value = grade.contrast;
  }

  /**
   * Light shafts' strength on this map (`Atmosphere.shafts`, 0 for none) and
   * the direction towards the sun, world space; drawn only while the config
   * has them on, the look is realistic and the sun is near enough the view.
   */
  setShafts(strength: number, sunDir: THREE.Vector3, sunColor: THREE.Color): void {
    this._shaftStrength = strength;
    this._sunDir.copy(sunDir).normalize();
    this._sunColor.copy(sunColor).multiplyScalar(1 / Math.max(sunColor.r, sunColor.g, sunColor.b, 1e-6));
  }

  /**
   * How much of the map's shafts this view shows: where the sun lands on the
   * screen (0-1 UV, into the mask and blur uniforms), fading as it leaves the
   * frame by half a screen and to nothing behind the eye.
   */
  _aimShafts(camera: THREE.PerspectiveCamera): number {
    const view = this._sunView.copy(this._sunDir).transformDirection(camera.matrixWorldInverse);
    if (view.z > -0.05) return 0;
    const p = camera.projectionMatrix.elements, w = -view.z;
    const x = (p[0]! * view.x + p[8]! * view.z) / w * 0.5 + 0.5, y = (p[5]! * view.y + p[9]! * view.z) / w * 0.5 + 0.5;
    this._shaftMaskUniforms.sunUv.value.set(x, y);
    this._shaftBlurUniforms.sunUv.value.set(x, y);
    const outside = Math.max(0, -x, x - 1, -y, y - 1);
    const t = Math.min(1, outside / 0.5), facing = Math.min(1, (w - 0.05) / 0.2);
    return (1 - t * t * (3 - 2 * t)) * facing;
  }

  /**
   * The light shafts' programs, compiled as `_pass` draws them (the
   * triangle in this pass scene: no lights, no fog, into a target), for the
   * renderer to link at a menu (render/index.ts `_warmPrograms`): the sun
   * may be out of view all through a load, so a match's first look at it
   * would link them. Returns the materials, as `three.compile` does.
   */
  compileShafts(renderer: THREE.WebGLRenderer): THREE.Material[] {
    const triangle = this.triangle, material = triangle.material, materials: THREE.Material[] = [];
    try {
      for (const pass of [this._shaftMask, this._shaftBlur]) {
        triangle.material = pass;
        materials.push(...renderer.compile(this.scene, this.camera));
      }
    } finally {
      triangle.material = material;
    }
    return materials;
  }

  /**
   * The shafts' passes drawn once where nothing reads them (the blur's spare
   * target, which every shaft frame clears and writes before it reads it),
   * so a match's first shaft frame pays no program's first draw either.
   */
  warmShafts(renderer: THREE.WebGLRenderer): void {
    const [rays, spare] = this._shafts, blur = this._shaftBlurUniforms, image = blur.image.value, material = this.triangle.material;
    try {
      this._pass(renderer, this._shaftMask, spare);
      blur.image.value = rays.texture;
      this._pass(renderer, this._shaftBlur, spare);
    } finally {
      blur.image.value = image;
      this.triangle.material = material;
    }
  }

  /** The realistic look's exposure (a linear multiplier); Low has none. */
  setExposure(exposure: number): void {
    this._exposure = exposure;
    this._toneUniforms.exposure.value = exposure;
    if (this.config.look === 'realistic') this._prefilterUniforms.exposure.value = exposure;
  }

  /**
   * The soft particles (R5): `scene` drawn into their own single-sampled layer
   * (at half size on a high-DPI frame: `SOFT_HALF_FROM`), which the bloom and
   * tone passes lay over the scene (this frame only). They
   * test no depth buffer: each fades out behind the scene's depth texture
   * itself (render/fx.ts `SOFT`). A second draw into the multisampled scene
   * target cost about 1 ms at Ultra even for one puff: it reloads the MSAA
   * samples and resolves the whole frame again.
   */
  drawSoft(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this._clear);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this._soft);
    renderer.clear(true, false, false);
    renderer.render(scene, camera);
    renderer.setClearColor(this._clear, alpha);
    this._softUniforms.softOn.value = 1;
  }

  _pass(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.triangle.material = material;
    renderer.setRenderTarget(target);
    // The canvas (null) is cleared in `draw`.
    if (target !== null && this._fills.has(material)) renderer.clear(true, false, false);
    if (!this._inChain) {
      renderer.render(this.scene, this.camera);
      return;
    }
    // What that render did around its one draw (the chain's materials are visible, opaque and single-sided; the
    // triangle's and the camera's matrices stay identity; no pass target has MSAA or mipmaps to resolve): its
    // background step set the clear colour in the target's colour space (the same on every linear target, so only
    // the canvas sets it), and its scene step left depth and colour writes on (the next frame's shadow clears
    // need the depth mask).
    if (target === null) renderer.setClearColor(renderer.getClearColor(this._clear), renderer.getClearAlpha());
    const triangle = this.triangle, state = renderer.state;
    renderer.renderBufferDirect(this.camera, this.scene, triangle.geometry, material, triangle, null);
    state.buffers.depth.setTest(true);
    state.buffers.depth.setMask(true);
    state.buffers.color.setMask(true);
    state.setPolygonOffset(false);
  }

  draw(renderer: THREE.WebGLRenderer, time: number, fx: PostFX, camera: THREE.PerspectiveCamera): void {
    const config = this.config, smaa = config.smaa ? this._smaa : null;
    this.uniforms.time.value = time;
    for (const key of FX_KEYS) this.uniforms[key === 'hurt' ? 'hurtIn' : key].value = fx[key] ?? 0;
    const strength = config.shafts && config.look === 'realistic' && this._shaftStrength > 0 ? this._shaftStrength * this._aimShafts(camera) : 0;
    this._toneUniforms.shaftColor.value.copy(this._sunColor).multiplyScalar(strength * SHAFT_GAIN);
    // The first pass's target, bound before the outer render: that render then resolves nothing (the MSAA scene
    // target is still bound after the scene pass) and sets the clear colour as the pass's own render did. Without
    // `_oneRender` (Low, Medium), Low's lone pass to the canvas, and a renderer that clears in every render
    // (autoClear), each pass renders itself as before. The hook is on the scene for the one render only.
    const first = config.ao > 0 ? this._aoRaw : config.bloom ? this._bloom[0]! : strength > 0 ? this._shafts[0]
      : config.look === 'realistic' || smaa ? this._ldr : null;
    if (!this._oneRender || first === null || renderer.autoClear) this._chain(renderer, camera, strength);
    else {
      const scene = this.scene, after = scene.onAfterRender;
      renderer.setRenderTarget(first);
      this.triangle.material = this._final;
      this._final.visible = false;
      this._chainCamera = camera;
      this._chainStrength = strength;
      scene.onAfterRender = this._afterChain;
      try {
        renderer.render(scene, this.camera);
      } finally {
        scene.onAfterRender = after;
        this._chainCamera = null;
        this._final.visible = true;
      }
    }
    this._softUniforms.softOn.value = 0;
  }

  /** The passes `draw` runs: inside its one render (`_inChain`), or each in a render of its own. */
  _chain(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, strength: number): void {
    const config = this.config;
    if (config.ao > 0) {
      const g = this._gtaoUniforms, projection = camera.projectionMatrix.elements;
      g.cameraNear.value = this.uniforms.cameraNear.value = camera.near;
      g.cameraFar.value = this.uniforms.cameraFar.value = camera.far;
      g.projXY.value.set(1 / projection[0]!, 1 / projection[5]!);
      // AO pixels per metre at 1 m: half the drawn AO height times the projection's y scale.
      g.radiusScale.value = 0.5 * this._aoRaw.viewport.w * projection[5]!;
      this._pass(renderer, this._gtao, this._aoRaw);
      this._pass(renderer, this._blur, this._aoBlur);
    }
    if (config.bloom) {
      const source = this.target;
      this._prefilterUniforms.texel.value.set(1 / source.width, 1 / source.height);
      this._pass(renderer, this._prefilter, this._bloom[0]!);
      for (let i = 1; i < BLOOM_LEVELS; i++) {
        const from = this._bloom[i - 1]!;
        this._downUniforms.image.value = from.texture;
        this._downUniforms.texel.value.set(1 / from.width, 1 / from.height);
        setRegion(this._downUniforms, from.viewport.z, from.viewport.w, from);
        this._pass(renderer, this._down, this._bloom[i]!);
      }
      for (let i = BLOOM_LEVELS - 1; i > 0; i--) {
        const from = this._bloom[i]!;
        this._upUniforms.image.value = from.texture;
        this._upUniforms.texel.value.set(1 / from.width, 1 / from.height);
        setRegion(this._upUniforms, from.viewport.z, from.viewport.w, from);
        this._pass(renderer, this._up, this._bloom[i - 1]!);
      }
    }
    if (strength > 0) {
      const [rays, spare] = this._shafts, source = this.target;
      this._shaftMaskUniforms.texel.value.set(1 / source.width, 1 / source.height);
      this._pass(renderer, this._shaftMask, rays);
      const blur = this._shaftBlurUniforms;
      blur.image.value = rays.texture;
      blur.span.value = 1;
      blur.decay.value = SHAFT_DECAY;
      blur.reach.value = 0;
      this._pass(renderer, this._shaftBlur, spare);
      blur.image.value = spare.texture;
      blur.span.value = 1 / SHAFT_TAPS;
      blur.decay.value = 1;
      blur.reach.value = SHAFT_REACH;
      this._pass(renderer, this._shaftBlur, rays);
    }
    const smaa = config.smaa ? this._smaa : null;
    if (config.look === 'realistic') {
      this._pass(renderer, this._tone, this._ldr);
      if (smaa) this._antialias(renderer, smaa, this._ldr2);
      this._finalUniforms.image.value = smaa ? this._ldr2.texture : this._ldr.texture;
      renderer.setRenderTarget(null);
      renderer.clear();
      this._pass(renderer, this._final, null);
    } else if (smaa) {
      this._pass(renderer, this._low, this._ldr);
      renderer.setRenderTarget(null);
      renderer.clear();
      this._antialias(renderer, smaa, null);
    } else {
      renderer.setRenderTarget(null);
      renderer.clear();
      this._pass(renderer, this._low, null);
    }
  }

  /** SMAA from `_ldr` into `target` (null: the canvas). Its passes clear to transparent black. */
  _antialias(renderer: THREE.WebGLRenderer, smaa: SMAAPass, target: THREE.WebGLRenderTarget | null): void {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this._clear);
    renderer.setClearColor(0x000000, 0);
    smaa.renderToScreen = target === null;
    smaa.render(renderer, target as THREE.WebGLRenderTarget, this._ldr, 0, false);
    renderer.setClearColor(this._clear, alpha);
  }
}

/** Point a pass at the lower-left `width` × `height` texels of `source` (see REGION_GLSL). */
function setRegion(region: RegionUniforms, width: number, height: number, source: THREE.WebGLRenderTarget): void {
  region.uvScale.value.set(width / source.width, height / source.height);
  region.uvMax.value.set((width - 0.5) / source.width, (height - 0.5) / source.height);
}

/**
 * three r170's SMAA shaders fetch with `texture2D(t, uv, 0.0)` (a bias, a WebGL1 leftover: `texture` after three's
 * GLSL 3 defines) or with an implicit LOD, also inside the search loops (divergent, with `break`) and after the edge
 * pass's `discard`. None of the textures they read has mipmaps, and each has min filter == mag filter and anisotropy
 * 1 (edges and weights targets: linear; the area texture: linear; the search texture: nearest; `_ldr`: linear), so
 * every one of those fetches reads level 0 with the same filter whatever LOD it gets: `textureLod(t, uv, 0.0)` (GLSL
 * ES 3.00, which three compiles every ShaderMaterial as) returns the same values without derivatives. Only the fetch
 * calls change, no arithmetic. `fetches` is how many the shader has; a three update that changes them throws here.
 */
function levelZero(source: string, fetches: number): string {
  const call = /\btexture2D\s*\(/g;
  let out = '', from = 0, count = 0;
  for (let match = call.exec(source); match !== null; match = call.exec(source)) {
    // The call's arguments, split at its own top-level commas.
    const args: string[] = [];
    let depth = 0, start = call.lastIndex, end = start;
    for (; end < source.length; end++) {
      const c = source[end];
      if (c === '(') depth++;
      else if (c === ')' && depth-- === 0) break;
      else if (c === ',' && depth === 0) {
        args.push(source.slice(start, end).trim());
        start = end + 1;
      }
    }
    args.push(source.slice(start, end).trim());
    if (end >= source.length || !(args.length === 2 || (args.length === 3 && args[2] === '0.0'))) {
      throw new Error('three changed its SMAA shaders: update levelZero in render/postfx.ts');
    }
    out += `${source.slice(from, match.index)}textureLod( ${args[0]}, ${args[1]}, 0.0 )`;
    from = call.lastIndex = end + 1;
    count++;
  }
  out += source.slice(from);
  // Every fetch counted, and no other texture call left (one three adds, or an unconverted form).
  if (count !== fetches || /\btexture\w*\s*\(/.test(out.replace(/\btextureLod\( /g, ''))) {
    throw new Error('three changed its SMAA shaders: update levelZero in render/postfx.ts');
  }
  return out;
}

/** Set or clear boolean defines; recompiles only when one actually changes. */
function setDefines(material: THREE.ShaderMaterial, flags: Record<string, boolean>): void {
  let changed = false;
  for (const [name, on] of Object.entries(flags)) {
    if ((name in material.defines) === on) continue;
    if (on) material.defines[name] = '';
    else delete material.defines[name];
    changed = true;
  }
  if (changed) material.needsUpdate = true;
}

/**
 * The lens dirt (R8): a greyscale film of smudges, dust specks with a
 * brighter rim, and a few wiper streaks, drawn once from a fixed seed
 * (no image file; nothing downloaded). Peaks at 1.
 */
export function lensDirt(width = 320, height = 180): THREE.DataTexture {
  const film = new Float32Array(width * height);
  let seed = 0x5eed;
  const random = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const splat = (cx: number, cy: number, rx: number, ry: number, angle: number, amount: number, rim: number): void => {
    const reach = 2.5 * Math.max(rx, ry), c = Math.cos(angle), s = Math.sin(angle);
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(height, Math.ceil(cy + reach)); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(width, Math.ceil(cx + reach)); x++) {
        const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry, d2 = u * u + v * v;
        film[y * width + x]! += amount * (Math.exp(-d2) + rim * Math.exp(-8 * (Math.sqrt(d2) - 1) ** 2));
      }
    }
  };
  // Broad, faint smudges; then dust specks, the larger ones ringed; then a few long, thin streaks.
  for (let i = 0; i < 14; i++) splat(random() * width, random() * height, 18 + random() * 30, 12 + random() * 24, random() * Math.PI, 0.12 + 0.12 * random(), 0);
  for (let i = 0; i < 110; i++) {
    const r = 1.2 + random() ** 3 * 9;
    splat(random() * width, random() * height, r, r * (0.8 + 0.4 * random()), random() * Math.PI, 0.25 + 0.6 * random(), r > 5 ? 0.5 : 0);
  }
  for (let i = 0; i < 5; i++) splat(random() * width, random() * height, 40 + random() * 60, 1.5 + random() * 2, random() * Math.PI, 0.15 + 0.1 * random(), 0);
  const peak = film.reduce((m, v) => Math.max(m, v), 1e-6);
  const texture = new THREE.DataTexture(Uint8Array.from(film, v => Math.round(255 * Math.min(1, v / peak))), width, height, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  texture.name = 'lens-dirt';
  return texture;
}
