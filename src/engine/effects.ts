import * as THREE from 'three';
import { choose, clamp, lerp, rand, TAU } from './util';
import { BLOOD, TONE, TONE_HEX, WHITE_HEX, SMOKE_HEX, unlitMat } from './render/index';
import { flatDecalMaterial, lowGlowMaterial, splatMaterial, tracerGeometry, tracerMaterial } from './render/fx';
import { impactFor, surfaceAt } from './render/impacts';
import { flushInstances, RealEffects, showFilled, trackDrawn } from './effects-real';
import type { RealContext, ShellKind, SmokeHandle } from './effects-real';
import type { SurfaceData } from './render/impacts';
import type { World } from './physics';
import type { BoxFilter, RayHit } from './types';

/** A raw particle request. Every field but `kind` and `pos` has a default. */
export interface ParticleSpec {
  kind: 'drop' | 'stroke' | 'emitter';
  pos: THREE.Vector3;
  vel?: THREE.Vector3;
  life?: number; size?: number; tone?: number;
  gravity?: number; drag?: number;
  collide?: 'none' | 'decal';
  stretch?: number; fixedLen?: number; axis?: THREE.Vector3;
  decalSize?: number; shrink?: boolean; grow?: number;
  rate?: number; emitDir?: THREE.Vector3;
  /** A drop drawn additively, fading out over its life (the flat grenade's fire). */
  glow?: boolean;
  /** Its colour, over `tone`'s. */
  hex?: number;
  /** Blood: it lands as a blood decal (`bloodDecal`), shaped by how it lands. */
  blood?: boolean;
}

/** A blood decal's shape: thrown along a direction, a round splash, or runs down a wall (decal atlas cells 13-15). */
export type BloodShape = 'spatter' | 'splat' | 'drip';
/** The gore setting (Settings): how much blood there is. 0 is none. */
export type Gore = 'off' | 'reduced' | 'full';
export const GORE_SCALE: Readonly<Record<Gore, number>> = { off: 0, reduced: 0.5, full: 1 };

/** A live particle: a spec with every default resolved. */
interface Particle {
  kind: 'drop' | 'stroke' | 'emitter';
  pos: THREE.Vector3;
  /** Null for emitters and fixed-length strokes, which never move. */
  vel: THREE.Vector3 | null;
  life: number; maxLife: number; size: number; tone: number;
  gravity: number; drag: number;
  collide: 'none' | 'decal';
  stretch: number; fixedLen: number; axis: THREE.Vector3 | null;
  decalSize: number; shrink: boolean; grow: number;
  rate: number; acc: number; emitDir: THREE.Vector3; hex: number; glow: boolean; blood: boolean;
}

/** One instanced-mesh ring buffer. `generations` stamps every reuse of a slot. */
interface Pool {
  mesh: THREE.InstancedMesh;
  capacity: number;
  /** Slots in use: the capacity scaled by the effects detail. */
  limit: number;
  next: number;
  generations: Uint32Array;
}

/** A tracer or beam: a glowing ribbon from `from` to `to` (render/fx.ts `tracerMaterial`). */
interface Tracer {
  from: THREE.Vector3;
  to: THREE.Vector3;
  width: number;
  /** Linear, HDR; `solid` is its share that covers rather than adds (the enemies' readable red). */
  color: THREE.Color;
  solid: number;
  life: number;
  maxLife: number;
  /** Born this frame: drawn at full strength before it starts to age. */
  fresh: boolean;
}

/** Tracers alive at once; they carry gameplay information, so the effects detail never thins them. */
const TRACERS = 256;
/** Gain of a tone's colour in a tracer or beam: over white, so the realistic tiers' bloom glows round it. */
const TRACER_GAIN = 1.8;
/** The player's bullets on the realistic tiers: a burning tracer's warm white. */
const BULLET_TRACER = new THREE.Color(1, 0.74, 0.46).multiplyScalar(3.2);
/** Spark streaks off metal on the flat look (V10). */
const SPARK_HEX = 0xffc860;
/** A flat grenade's fire blob at its birth, over its tone, where it faces the eye: a few overlapping ones run to a hot core. */
const GLOW_GAIN = 0.7;

/** A blood pool scaling up in place, dropped when its slot is reused. */
interface Growing {
  pool: Pool;
  index: number;
  generation: number;
  time: number; duration: number; size: number;
  pos: THREE.Vector3; quat: THREE.Quaternion; hex: number;
}

/** One rigid body owned by this module from `debris()` until it expires. */
interface Debris {
  mesh: THREE.Object3D;
  pos: THREE.Vector3; vel: THREE.Vector3; angVel: THREE.Vector3;
  scale: THREE.Vector3;
  life: number; radius: number; blood: boolean;
  bounces: number; atRest: boolean; trailT: number;
  /** Called once it is gone (a figure's lent part, render/figure.ts `lend`). */
  gone: (() => void) | undefined;
  pose?: (dt: number) => void;
}

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const previous = new THREE.Vector3();
const motion = new THREE.Vector3();
const drawAxis = new THREE.Vector3();
const surfaceNormal = new THREE.Vector3();
const tangent = new THREE.Vector3();
const bitangent = new THREE.Vector3();
const offset = new THREE.Vector3();
const probe = new THREE.Vector3();
/** A hit moved out to the overlay it shows (`bulletImpact`). */
const lifted = new THREE.Vector3();
const probeDir = new THREE.Vector3();
const inPlane = new THREE.Vector3();
const xAxis = new THREE.Vector3();
const localPosition = new THREE.Vector3();
const transform = new THREE.Object3D();
const basis = new THREE.Matrix4();
const spin = new THREE.Quaternion();
const color = new THREE.Color();
const seeThrough: BoxFilter = box => !!box.data?.noShoot;
const finiteVector = (v: THREE.Vector3 | null | undefined): v is THREE.Vector3 =>
  !!v?.isVector3 && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const finite = (n: number | undefined, fallback: number): number =>
  n !== undefined && Number.isFinite(n) ? n : fallback;
const toneId = (n: number | undefined): number =>
  n !== undefined && Number.isInteger(n) && n >= 0 && n < TONE_HEX.length ? n : TONE.HOSTILE;
// toneId already range-checks, so the fallback below is unreachable; it only
// satisfies the checked index access on TONE_HEX.
const toneHex = (n: number | undefined): number => TONE_HEX[toneId(n)] ?? TONE_HEX[TONE.HOSTILE];

function unit(v: THREE.Vector3): THREE.Vector3 {
  return v.lengthSq() > 1e-20 ? v.normalize() : v.copy(UP);
}

function randomVector(yMin = -1, yMax = 1, xz = 1): THREE.Vector3 {
  return new THREE.Vector3(rand(-xz, xz), rand(yMin, yMax), rand(-xz, xz));
}

/** `randomVector`'s draws, in its order, into the frame step's scratch: for a spec `particle` copies straight away. */
const stepVel = new THREE.Vector3();
function randomStepVector(): THREE.Vector3 {
  return stepVel.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
}

function makePool(scene: THREE.Scene, name: string, geometry: THREE.BufferGeometry, capacity: number,
  material: THREE.Material = unlitMat(WHITE_HEX)): Pool {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = `effects:${name}`;
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, color.setHex(TONE_HEX[TONE.HOSTILE]));
  mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
  trackDrawn(mesh);
  scene.add(mesh);
  return { mesh, capacity, limit: capacity, next: 0, generations: new Uint32Array(capacity) };
}

function blobGeometry(seed: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 20; i++) {
    const angle = i / 20 * TAU;
    const finger = (i + seed * 3) % 7 === 0 ? 1.35 : 1;
    const r = rand(0.42, 0.52) * finger;
    const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const shapes = [shape];
  for (let i = 0, n = 3 + seed % 3; i < n; i++) {
    const angle = rand(0, TAU), r = rand(0.6, 0.82), dot = new THREE.Shape();
    dot.absarc(Math.cos(angle) * r, Math.sin(angle) * r, rand(0.045, 0.095), 0, TAU, false);
    shapes.push(dot);
  }
  return new THREE.ShapeGeometry(shapes, 4);
}

function put(pool: Pool, index: number, matrix: THREE.Matrix4, hex: number, strength = 1): void {
  pool.mesh.setMatrixAt(index, matrix);
  pool.mesh.setColorAt(index, color.setHex(hex).multiplyScalar(strength));
  pool.mesh.instanceMatrix.needsUpdate = true;
  if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
}

function slot(pool: Pool): number {
  const index = pool.next;
  pool.next = (index + 1) % pool.limit;
  pool.mesh.count = Math.min(pool.limit, pool.mesh.count + 1);
  showFilled(pool.mesh);
  pool.generations[index] = (pool.generations[index] ?? 0) + 1;
  return index;
}

function face(normal: THREE.Vector3, streakDir: THREE.Vector3 | null): boolean {
  surfaceNormal.copy(normal);
  unit(surfaceNormal);
  if (finiteVector(streakDir)) {
    inPlane.copy(streakDir).addScaledVector(surfaceNormal, -streakDir.dot(surfaceNormal));
    if (inPlane.lengthSq() > 1e-10) {
      inPlane.normalize();
      xAxis.crossVectors(inPlane, surfaceNormal).normalize();
      basis.makeBasis(xAxis, inPlane, surfaceNormal);
      transform.quaternion.setFromRotationMatrix(basis);
      return true;
    }
  }
  transform.quaternion.setFromUnitVectors(FRONT, surfaceNormal);
  spin.setFromAxisAngle(FRONT, rand(0, TAU));
  transform.quaternion.multiply(spin);
  return false;
}

function surfaceBasis(normal: THREE.Vector3): void {
  surfaceNormal.copy(normal);
  unit(surfaceNormal);
  tangent.crossVectors(Math.abs(surfaceNormal.y) < 0.9 ? UP : FRONT, surfaceNormal).normalize();
  bitangent.crossVectors(surfaceNormal, tangent);
}

/**
 * All particles, decals, blood pools, rigid debris, tracers, explosions, and
 * the shared screen-shake accumulator. The instanced pools are owned here.
 */
export class Effects {
  scene: THREE.Scene;
  world: World;
  /** Public accumulator: recipes add to it, the player camera step decays it. */
  shake: number;
  /** The directional part of the shake: where jolts came from (weighted) and how hard. The camera consumes both. */
  shakeFrom: THREE.Vector3;
  shakePush: number;
  /** Share of cosmetic particles, decals and debris kept (the effects-detail setting). Tracers are exempt. */
  detail: number;
  /** The gore setting's share of blood (`GORE_SCALE`): 0 draws none. */
  gore = 1;
  _thin: number;
  _particles: Particle[];
  _growing: Growing[];
  _debris: Debris[];
  _bloodyGibs: number;
  _drops: Pool;
  _strokes: Pool;
  /** The flat grenade's additive fire blobs (`ParticleSpec.glow`). */
  _glows: Pool;
  _splats: Pool[];
  _holes: Pool;
  _pools: Pool[];
  /** Every tier's tracers and beams (V5): one instanced ribbon draw. */
  readonly _tracerMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  _tracers: Tracer[];
  /**
   * The realistic tiers' effects (effects-real.ts), while a realistic look is
   * in force and its atlases are in (`setRealistic`); null on Low, where every
   * recipe is the flat one.
   */
  _real: RealEffects | null;
  _realContext: RealContext | null;

  constructor(scene: THREE.Scene, world: World) {
    this.scene = scene;
    this.world = world;
    this.shake = 0;
    this.shakeFrom = new THREE.Vector3();
    this.shakePush = 0;
    this.detail = 1;
    this._thin = 0;
    this._particles = [];
    this._growing = [];
    this._debris = [];
    this._bloodyGibs = 0;
    this._drops = makePool(scene, 'drops', new THREE.IcosahedronGeometry(0.5, 1), 700);
    this._strokes = makePool(scene, 'strokes', new THREE.BoxGeometry(1, 1, 1), 600);
    // Rounder than the drops: the glow's falloff to its rim shows the facets of a coarser ball.
    this._glows = makePool(scene, 'glows', new THREE.IcosahedronGeometry(0.5, 2), 64, lowGlowMaterial());
    this._splats = Array.from({ length: 5 }, (_, i) => makePool(scene, `splats-${i}`, blobGeometry(i), 300, flatDecalMaterial()));
    this._holes = makePool(scene, 'holes', new THREE.CircleGeometry(0.5, 8), 260, flatDecalMaterial());
    this._pools = [this._drops, this._strokes, this._glows, ...this._splats, this._holes];
    this._tracerMesh = new THREE.Mesh(tracerGeometry(TRACERS), tracerMaterial());
    this._tracerMesh.name = 'effects:tracers';
    this._tracerMesh.frustumCulled = false;
    this._tracerMesh.visible = false;
    scene.add(this._tracerMesh);
    this._tracers = [];
    this._real = null;
    this._realContext = null;
  }

  /**
   * The realistic tiers' effects on (their atlases are in: render/fx.ts
   * `FxAssets`), or off (null: Low, or atlases not in yet). A change of soft
   * particles or lights builds them again; the flat pools stay throughout,
   * the splats lit on a realistic look and flat on Low, and the flat look's
   * hole discs go (the realistic holes are decals).
   */
  setRealistic(context: RealContext | null): void {
    if (!context && !this._realContext) return;
    const same = context && this._realContext && context.soft === this._realContext.soft
      && context.scene === this._realContext.scene && context.lights.length === this._realContext.lights.length;
    if (same) return;
    this._real?.dispose();
    this._real = context ? new RealEffects(context, this.world, this.detail) : null;
    this._realContext = context;
    for (const pool of this._splats) pool.mesh.material = context ? splatMaterial() : flatDecalMaterial();
    for (const pool of this._splats) pool.mesh.receiveShadow = context !== null;
    this._holes.mesh.count = this._holes.next = 0;
    for (const pool of this._pools) showFilled(pool.mesh);
  }

  /** Scale particle counts and decal/debris pool use; 1 is full detail. */
  setDetail(scale: number): void {
    this.detail = clamp(finite(scale, 1), 0.1, 1);
    for (const pool of this._pools) {
      pool.limit = Math.max(1, Math.floor(pool.capacity * this.detail));
      pool.mesh.count = Math.min(pool.mesh.count, pool.limit);
      showFilled(pool.mesh);
      pool.next %= pool.limit;
    }
    this._real?.setDetail(this.detail);
  }

  /** The realistic tiers' effects are on (their atlases are in). */
  get realistic(): boolean {
    return this._real !== null;
  }

  /** A jolt from `from`: the camera tips away from it. `shake` stays the noise accumulator. */
  push(from: THREE.Vector3, amount: number): void {
    if (!finiteVector(from) || !Number.isFinite(amount) || amount <= 0) return;
    this.shakeFrom.multiplyScalar(this.shakePush).addScaledVector(from, amount).divideScalar(this.shakePush + amount);
    this.shakePush += amount;
  }

  particle(p: ParticleSpec): void {
    if (!p || !['drop', 'stroke', 'emitter'].includes(p.kind) || !finiteVector(p.pos)) return;
    const life = finite(p.life, 1), size = Math.max(0, finite(p.size, 0.05));
    if (life <= 0 || size === 0) return;
    // Reduced detail keeps an even share of every burst. Tracers carry gameplay
    // information and emitters only spawn drops, which are thinned themselves.
    if (this.detail < 1 && p.kind !== 'emitter' && finite(p.fixedLen, 0) === 0) {
      this._thin += this.detail;
      if (this._thin < 1) return;
      this._thin -= 1;
    }
    this._particles.push({
      kind: p.kind, pos: p.pos.clone(), vel: finiteVector(p.vel) ? p.vel.clone()
        : p.kind === 'emitter' || finite(p.fixedLen, 0) > 0 ? null : new THREE.Vector3(),
      life, maxLife: life, size, tone: toneId(p.tone), gravity: finite(p.gravity, 20),
      drag: Math.max(0, finite(p.drag, 0)), collide: p.collide === 'decal' ? 'decal' : 'none',
      stretch: Math.max(0, finite(p.stretch, 0.03)), fixedLen: Math.max(0, finite(p.fixedLen, 0)),
      axis: finiteVector(p.axis) ? unit(p.axis.clone()) : null,
      decalSize: Math.max(0, finite(p.decalSize, 3)), shrink: p.shrink !== false,
      grow: Math.max(0, finite(p.grow, 0)), rate: Math.max(0, finite(p.rate, 0)), acc: 0,
      emitDir: finiteVector(p.emitDir) ? p.emitDir.clone() : UP.clone(), hex: p.hex !== undefined && Number.isFinite(p.hex) ? p.hex : toneHex(p.tone),
      glow: p.glow === true && p.kind === 'drop', blood: p.blood === true,
    });
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt < 0) return;
    this._drops.mesh.count = this._strokes.mesh.count = this._glows.mesh.count = 0;
    // New particles draw at birth but start their simulation on the following frame.
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) { this._particles.splice(i, 1); continue; }
      if (p.kind === 'emitter') {
        p.acc += dt * p.rate;
        while (p.acc >= 1) {
          p.acc--;
          this.particle({ kind: 'drop', pos: p.pos,
            vel: randomStepVector().multiplyScalar(1.2).addScaledVector(p.emitDir, rand(2, 5)),
            size: rand(0.02, 0.05), life: rand(1, 2), tone: p.tone, hex: p.hex, blood: p.blood,
            collide: 'decal', gravity: 22, decalSize: 6 });
        }
        continue;
      }
      if (p.vel) {
        previous.copy(p.pos);
        p.vel.y -= p.gravity * dt;
        if (p.drag > 0) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
        p.pos.addScaledVector(p.vel, dt);
        motion.subVectors(p.pos, previous);
        const moved = motion.length();
        if (p.collide === 'decal' && moved >= 1e-5) {
          motion.divideScalar(moved);
          const hit = this.world.raycast(previous, motion, moved + p.size * 0.5, seeThrough);
          if (hit) {
            if (p.blood) this._bloodLand(hit, p, motion);
            else this.splat(hit.point, hit.normal, p.tone, p.size * p.decalSize * 0.75, motion, p.size > 0.035 ? 2 : 1);
            this._particles.splice(i, 1);
            continue;
          }
        }
        if (p.pos.y < -10) { this._particles.splice(i, 1); continue; }
      }
    }
    for (let i = this._growing.length - 1; i >= 0; i--) {
      const g = this._growing[i];
      if (!g) continue;
      if (g.pool.generations[g.index] !== g.generation) { this._growing.splice(i, 1); continue; }
      g.time += dt;
      const f = Math.min(1, g.time / g.duration), e = 1 - (1 - f) ** 2;
      transform.position.copy(g.pos);
      transform.quaternion.copy(g.quat);
      transform.scale.set(g.size * e, g.size * e, 1);
      transform.updateMatrix();
      put(g.pool, g.index, transform.matrix, g.hex);
      if (f >= 1) this._growing.splice(i, 1);
    }
    for (let i = this._debris.length - 1; i >= 0; i--) this._stepDebris(i, dt);
    for (const p of this._particles) if (p.kind !== 'emitter') this._draw(p);
    for (const pool of this._pools) showFilled(pool.mesh);
    this._drawTracers(dt);
    this._real?.update(dt);
  }

  /** Age the tracers (a new one ages from the next frame) and write the live ones into the ribbon pool. */
  _drawTracers(dt: number): void {
    const geometry = this._tracerMesh.geometry;
    const start = geometry.getAttribute('iStart') as THREE.InstancedBufferAttribute;
    const end = geometry.getAttribute('iEnd') as THREE.InstancedBufferAttribute;
    const tint = geometry.getAttribute('iColor') as THREE.InstancedBufferAttribute;
    let n = 0;
    for (let i = this._tracers.length - 1; i >= 0; i--) {
      const t = this._tracers[i]!;
      if (t.fresh) t.fresh = false;
      else t.life -= dt;
      if (t.life <= 0) { this._tracers.splice(i, 1); continue; }
    }
    for (const t of this._tracers) {
      start.setXYZW(n, t.from.x, t.from.y, t.from.z, t.width);
      end.setXYZW(n, t.to.x, t.to.y, t.to.z, clamp(t.life / t.maxLife, 0, 1));
      tint.setXYZW(n, t.color.r, t.color.g, t.color.b, t.solid);
      n++;
    }
    geometry.instanceCount = n;
    this._tracerMesh.visible = n > 0;
    flushInstances(start, n * 4);
    flushInstances(end, n * 4);
    flushInstances(tint, n * 4);
  }

  _draw(p: Particle): void {
    const pool = p.glow ? this._glows : p.kind === 'drop' ? this._drops : this._strokes;
    if (pool.mesh.count >= pool.limit) return;
    const frac = clamp(p.life / p.maxLife, 0, 1);
    transform.position.copy(p.pos);
    if (p.kind === 'drop') {
      const f = p.grow > 0 ? lerp(1, p.grow, 1 - frac) : p.shrink ? 0.4 + 0.6 * frac : 1;
      transform.scale.setScalar(p.size * f);
      transform.quaternion.identity();
    } else {
      const speed = p.vel ? p.vel.length() : 0;
      let length;
      if (p.fixedLen > 0) { drawAxis.copy(p.axis || UP); length = p.fixedLen; }
      else if (p.vel && speed > 1e-10) {
        drawAxis.copy(p.vel).divideScalar(speed);
        length = clamp(speed * p.stretch, p.size * 2, 1.6);
      } else { drawAxis.copy(UP); length = p.size; }
      const width = p.size * (p.shrink ? 0.5 + 0.5 * frac : 1);
      transform.quaternion.setFromUnitVectors(UP, drawAxis);
      transform.scale.set(width, length, width);
    }
    transform.updateMatrix();
    // A glow fades out as its life runs down, fast at the end: additive, so it thins to nothing.
    put(pool, pool.mesh.count++, transform.matrix, p.hex, p.glow ? GLOW_GAIN * frac * frac : 1);
  }

  decal(point: THREE.Vector3, normal: THREE.Vector3, tone: number, size: number,
    kind: 'splat' | 'hole' = 'splat', streakDir: THREE.Vector3 | null = null, stretch = 1): void {
    this._markHex(point, normal, toneHex(tone), size, kind, streakDir, stretch);
  }

  _markHex(point: THREE.Vector3, normal: THREE.Vector3, hex: number, size: number,
    kind: 'splat' | 'hole' = 'splat', streakDir: THREE.Vector3 | null = null, stretch = 1): void {
    if (!finiteVector(point) || !finiteVector(normal) || !Number.isFinite(size) || size <= 0) return;
    const pool = kind === 'hole' ? this._holes : choose(this._splats);
    const index = slot(pool), streak = face(normal, streakDir);
    transform.position.copy(point).addScaledVector(surfaceNormal, rand(0.012, 0.03));
    transform.scale.set(streak ? size * rand(0.6, 0.85) : size,
      streak ? size * Math.max(0, finite(stretch, 1)) * rand(0.9, 1.5) : size * rand(0.7, 1.3), 1);
    transform.updateMatrix();
    put(pool, index, transform.matrix, hex);
  }

  _surfaceAt(point: THREE.Vector3, normal: THREE.Vector3, delta: THREE.Vector3): RayHit | null {
    probe.copy(point).add(delta).addScaledVector(normal, 0.35);
    probeDir.copy(normal).negate();
    let hit = this.world.raycast(probe, probeDir, 2.2, seeThrough);
    const length = delta.length();
    if (!hit && length > 0.0001) {
      probe.copy(point).add(delta).addScaledVector(normal, 0.05);
      probeDir.copy(delta).multiplyScalar(-1 / length);
      hit = this.world.raycast(probe, probeDir, length + 0.3, seeThrough);
    }
    return hit;
  }

  splat(point: THREE.Vector3, normal: THREE.Vector3, tone: number, size: number,
    streakDir: THREE.Vector3 | null = null, cluster = 3): void {
    this._splatHex(point, normal, toneHex(tone), size, streakDir, cluster);
  }

  _splatHex(point: THREE.Vector3, normal: THREE.Vector3, hex: number, size: number,
    streakDir: THREE.Vector3 | null = null, cluster = 3): void {
    if (!finiteVector(point) || !finiteVector(normal) || !Number.isFinite(size) || size <= 0) return;
    this._markHex(point, normal, hex, size * rand(0.55, 0.8), 'splat', streakDir);
    for (let i = 0; i < Math.max(0, finite(cluster, 3)); i++) {
      // decal changes the shared normal, so rebuild the original surface basis for each mark.
      surfaceBasis(normal);
      const a = rand(0, TAU), radius = size * rand(0.3, 1.15);
      offset.copy(tangent).multiplyScalar(Math.cos(a) * radius).addScaledVector(bitangent, Math.sin(a) * radius);
      if (finiteVector(streakDir)) offset.addScaledVector(streakDir, size * rand(0, 0.7));
      const hit = this._surfaceAt(point, surfaceNormal, offset);
      if (hit) this._markHex(hit.point, hit.normal, hex, size * rand(0.2, 0.5), 'splat', streakDir);
    }
    if (Math.abs(normal.y) < 0.55 && rand() < 0.75) {
      surfaceBasis(normal);
      offset.copy(DOWN).multiplyScalar(size * rand(0.5, 1.3));
      const hit = this._surfaceAt(point, surfaceNormal, offset);
      if (hit) this._markHex(hit.point, hit.normal, hex, size * rand(0.16, 0.3), 'splat', DOWN, rand(2.5, 5));
    }
  }

  /** The colour blood of `tone` takes: HOSTILE is blood (crimson on the realistic tiers, a deep red on Low); others keep theirs. */
  bloodHex(tone: number = TONE.HOSTILE): number {
    return toneId(tone) === TONE.HOSTILE ? (this._real ? BLOOD.fresh : BLOOD.low) : toneHex(tone);
  }

  /**
   * A blood mark of `shape` at `point`: the decal atlas's blood cells on the
   * realistic tiers (`along` points a spatter's throw), the flat discs on Low
   * (a spatter streaks along `along`, a drip runs down).
   */
  bloodDecal(point: THREE.Vector3, normal: THREE.Vector3, shape: BloodShape, size: number,
    along: THREE.Vector3 | null, hex: number): void {
    if (!finiteVector(point) || !finiteVector(normal) || !Number.isFinite(size) || size <= 0) return;
    if (this._real?.bloodDecal(point, normal, shape, size, along, hex)) return;
    if (shape === 'drip') this._markHex(point, normal, hex, size * 0.5, 'splat', DOWN, rand(2.5, 4));
    else this._splatHex(point, normal, hex, size, shape === 'spatter' ? along : null, shape === 'spatter' ? 4 : 3);
  }

  /** A blood drop landed: a spatter where it skids in at a slant, a round splash where it falls straight, a run on a wall. */
  _bloodLand(hit: RayHit, p: Particle, motion: THREE.Vector3): void {
    const size = p.size * p.decalSize * 0.7, slant = 1 - Math.abs(motion.dot(hit.normal));
    if (hit.normal.y < 0.5 && hit.normal.y > -0.5 && p.size > 0.03 && rand() < 0.45) {
      this.bloodDecal(hit.point, hit.normal, 'drip', size, null, p.hex);
    } else this.bloodDecal(hit.point, hit.normal, slant > 0.45 ? 'spatter' : 'splat', size, motion, p.hex);
  }

  bloodPool(pos: THREE.Vector3, size = 1.3, tone: number = TONE.HOSTILE): void {
    if (!finiteVector(pos) || !Number.isFinite(size) || size <= 0) return;
    // Blood pools follow the gore setting; a blast's scorch and coloured splats do not.
    const blood = toneId(tone) === TONE.HOSTILE;
    if (blood && this.gore <= 0) return;
    if (blood) size *= 0.6 + 0.4 * this.gore;
    probe.copy(pos).addScaledVector(UP, 0.5);
    const floor = this.world.raycast(probe, DOWN, 5, seeThrough);
    if (!floor) return;
    const hex = blood ? (this._real ? BLOOD.dry : BLOOD.low) : toneHex(tone);
    for (let i = 0; i < 3; i++) {
      let hit: RayHit | null = floor;
      if (i > 0) {
        surfaceBasis(floor.normal);
        const a = rand(0, TAU), r = size * rand(0.15, 0.5);
        offset.copy(tangent).multiplyScalar(Math.cos(a) * r).addScaledVector(bitangent, Math.sin(a) * r);
        hit = this._surfaceAt(floor.point, surfaceNormal, offset);
        if (!hit) continue;
      }
      // Only as wide as the flat ground under it: on a stair it shrinks to its step, not over the edge as a slab.
      const wanted = size * (i === 0 ? rand(0.75, 1) : rand(0.3, 0.6)), fits = this._flatRadius(hit, wanted / 2);
      if (fits < 0.12) continue;
      // The realistic tiers' pools: the decal atlas's round blood splat, grown in place.
      if (blood && this._real?.bloodPool(hit.point, hit.normal, fits * 2, rand(0.5, 1.1), BLOOD.fresh)) continue;
      const pool = choose(this._splats), index = slot(pool);
      face(hit.normal, null);
      transform.position.copy(hit.point).addScaledVector(surfaceNormal, rand(0.02, 0.04));
      const g = { pool, index, generation: pool.generations[index] ?? 0, time: 0, duration: rand(0.5, 1.1), size: fits * 2,
        pos: transform.position.clone(), quat: transform.quaternion.clone(), hex };
      this._growing.push(g);
      transform.scale.set(0, 0, 1);
      transform.updateMatrix();
      put(pool, index, transform.matrix, g.hex);
    }
  }

  /**
   * The largest radius, up to `radius`, at which the ground round `hit` is
   * flat: eight points on the rim find ground within 4 cm of its height. A
   * pool sized to it lies on its step instead of hanging off the edge.
   */
  _flatRadius(hit: RayHit, radius: number): number {
    if (hit.normal.y < 0.9) return radius;
    surfaceBasis(hit.normal);
    const t = tangent.clone(), b = bitangent.clone();
    for (let r = radius, tries = 0; tries < 5; tries++, r *= 0.65) {
      let flat = true;
      for (let k = 0; k < 8 && flat; k++) {
        const a = k / 8 * TAU;
        probe.copy(hit.point).addScaledVector(t, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r).addScaledVector(UP, 0.3);
        const ground = this.world.raycast(probe, DOWN, 0.4, seeThrough);
        flat = !!ground && Math.abs(ground.point.y - hit.point.y) < 0.04;
      }
      if (flat) return r;
    }
    return 0;
  }

  /**
   * Takes ownership of a caller-owned mesh: it is re-parented into the scene
   * with `scene.attach` semantics and removed here when it expires. The caller
   * must never remove or dispose it afterwards. `gone` is called once it is
   * removed, or at once when it is refused.
   */
  debris(mesh: THREE.Object3D, pos: THREE.Vector3, vel: THREE.Vector3, angVel: THREE.Vector3,
    o: { life?: number; radius?: number; blood?: boolean; gone?: () => void; pose?: (dt: number) => void } = {}): void {
    if (!mesh?.isObject3D || !finiteVector(pos) || !finiteVector(vel) || !finiteVector(angVel)
      || this._debris.some(d => d.mesh === mesh)) {
      o.gone?.();
      return;
    }
    if (this._debris.length >= Math.max(10, Math.round(70 * this.detail))) this._removeDebris(0);
    this.scene.attach(mesh);
    mesh.position.copy(this.scene.worldToLocal(localPosition.copy(pos)));
    mesh.traverse(child => { if ('isMesh' in child && child.isMesh) { child.castShadow = true; child.receiveShadow = false; } });
    const d = { mesh, pos: pos.clone(), vel: vel.clone(), angVel: angVel.clone(),
      scale: mesh.scale.clone(), life: finite(o.life, 10), radius: Math.max(0, finite(o.radius, 0.18)),
      blood: o.blood === true, bounces: 0, atRest: false, trailT: 0, gone: o.gone, pose: o.pose };
    this._debris.push(d);
    if (d.blood) this._bloodyGibs++;
  }

  _removeDebris(index: number): void {
    const [d] = this._debris.splice(index, 1);
    if (!d) return;
    d.mesh.removeFromParent();
    const geometries = new Set<THREE.BufferGeometry>();
    d.mesh.traverse(child => {
      const geometry = 'geometry' in child ? child.geometry : null;
      if (geometry instanceof THREE.BufferGeometry) geometries.add(geometry);
    });
    // Gibs are tactical parts: their geometry is shared with every live figure.
    for (const geometry of geometries) if (geometry.userData.shared !== true) geometry.dispose();
    if (d.blood) this._bloodyGibs--;
    d.gone?.();
  }

  _stepDebris(index: number, dt: number): void {
    const d = this._debris[index];
    if (!d) return;
    if (d.pose) {
      // Articulated bodies own their transforms, but share the lifetime and disposal budget.
      d.pose(dt);
      d.life -= dt;
      if (d.life <= 0) this._removeDebris(index);
      return;
    }
    if (!d.atRest) {
      previous.copy(d.pos);
      d.vel.y -= 20 * dt;
      d.pos.addScaledVector(d.vel, dt);
      motion.subVectors(d.pos, previous);
      const moved = motion.length();
      if (moved >= 1e-6) {
        motion.divideScalar(moved);
        const hit = this.world.raycast(previous, motion, moved + d.radius);
        if (hit) {
          d.pos.copy(hit.point).addScaledVector(hit.normal, d.radius);
          const vn = d.vel.dot(hit.normal);
          if (vn < 0) {
            d.vel.addScaledVector(hit.normal, -1.35 * vn).multiplyScalar(0.55);
            d.angVel.multiplyScalar(0.5);
          }
          d.bounces++;
          if (d.blood && this.gore > 0 && d.bounces <= 3) this.bloodDecal(hit.point, hit.normal, 'splat', rand(0.35, 0.75), null, this.bloodHex());
          if (d.vel.lengthSq() < 1 && hit.normal.y > 0.5) { d.atRest = true; d.vel.set(0, 0, 0); }
        }
      }
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;
      if (d.blood && this.gore > 0 && d.vel.lengthSq() > 3) {
        d.trailT += dt;
        while (d.trailT >= 0.05 / this.gore) {
          d.trailT -= 0.05 / this.gore;
          this.particle({ kind: 'drop', pos: d.pos, vel: randomStepVector().addScaledVector(d.vel, 0.3),
            size: rand(0.02, 0.045), life: 1.5, hex: this.bloodHex(), blood: true, collide: 'decal', gravity: 22, decalSize: 6 });
        }
      }
      if (d.pos.y < -8) d.life = 0;
      d.mesh.position.copy(this.scene.worldToLocal(localPosition.copy(d.pos)));
    }
    d.life -= dt;
    if (d.life <= 0) { this._removeDebris(index); return; }
    d.mesh.scale.copy(d.scale).multiplyScalar(d.life < 0.6 ? Math.max(0.001, d.life / 0.6) : 1);
  }

  clear(): void {
    this._particles.length = this._growing.length = 0;
    this.shakePush = 0;
    while (this._debris.length) this._removeDebris(this._debris.length - 1);
    for (const pool of this._pools) {
      pool.mesh.count = pool.next = 0;
      showFilled(pool.mesh);
      pool.generations.fill(0);
    }
    this._tracers.length = 0;
    this._drawTracers(0);
    this._real?.clear();
  }

  sparks(point: THREE.Vector3, normal: THREE.Vector3, tone: number = TONE.PRIMARY, n = 6, speed = 7): void {
    if (!finiteVector(normal)) return;
    for (let i = 0; i < finite(n, 6); i++) {
      const vel = unit(randomVector());
      if (vel.dot(normal) < 0) vel.negate();
      unit(vel.addScaledVector(normal, 0.6)).multiplyScalar(rand(0.4 * speed, speed));
      this.particle({ kind: 'stroke', pos: point, vel, tone, size: rand(0.012, 0.025),
        life: rand(0.15, 0.35), gravity: 14, stretch: 0.035 });
    }
  }

  strokeBurst(pos: THREE.Vector3, tone: number, n = 16, speed = 6,
    o: { life?: number; size?: number; gravity?: number; drag?: number; stretch?: number } = {}): void {
    for (let i = 0; i < finite(n, 16); i++) this.particle({ kind: 'stroke', pos, tone,
      vel: unit(randomVector()).multiplyScalar(rand(0.3 * speed, speed)),
      size: o.size ?? rand(0.02, 0.04), life: o.life ?? rand(0.25, 0.5),
      gravity: o.gravity ?? 0, stretch: o.stretch ?? 0.05, drag: o.drag ?? 3 });
  }

  /**
   * A tracer or beam from `from` to `to` (V5): a thin glowing ribbon that
   * fades over `life`, on every tier. The enemies' (the hostile tone) are a
   * quarter thinner and mostly solid, so their red reads on sand and sky
   * alike; the rest keep a solid core in their tone under the glow, so the
   * flat look's blue still reads on its pale floors. Never thinned by the
   * effects detail.
   */
  tracer(from: THREE.Vector3, to: THREE.Vector3, tone: number = TONE.PRIMARY, thick = 0.022, life = 0.06): void {
    const hostile = toneId(tone) === TONE.HOSTILE;
    this._tracer(from, to, hostile ? thick * 0.75 : thick, life, color.setHex(toneHex(tone)).multiplyScalar(hostile ? 1.25 : TRACER_GAIN), hostile ? 0.85 : 0.55);
  }

  /** A bullet's tracer: the player's tone on the flat look, a burning tracer's warm white on the realistic tiers. */
  bulletTracer(from: THREE.Vector3, to: THREE.Vector3, thick = 0.022, life = 0.05): void {
    if (this._real) this._tracer(from, to, thick * 0.8, life, BULLET_TRACER, 0);
    else this.tracer(from, to, TONE.PRIMARY, thick, life);
  }

  _tracer(from: THREE.Vector3, to: THREE.Vector3, width: number, life: number, tint: THREE.Color, solid: number): void {
    if (!finiteVector(from) || !finiteVector(to) || !Number.isFinite(width) || width <= 0 || !Number.isFinite(life) || life <= 0) return;
    if (from.distanceToSquared(to) < 0.05 * 0.05) return;
    // Oldest out: a tracer carries gameplay information, a stale one less than a new one.
    if (this._tracers.length >= TRACERS) this._tracers.shift();
    this._tracers.push({ from: from.clone(), to: to.clone(), width, color: tint.clone(), solid, life, maxLife: life, fresh: true });
  }

  /**
   * A bullet hitting the world (R5, V10). The collider's material tag
   * (level/build.ts writes it on every box) picks the recipe
   * (render/impacts.ts): sparks off metal, dust and chips off masonry,
   * splinters off wood, a puff off soil and sand, shards off glass, and the
   * family's own hole. The flat look keeps its discs and strokes, coloured by
   * the surface instead of one blue on everything. `from` is the shot's
   * direction, for the sparks' ricochet.
   */
  bulletImpact(point: THREE.Vector3, normal: THREE.Vector3, surface: SurfaceData | null = null, from: THREE.Vector3 | null = null): void {
    if (!finiteVector(point) || !finiteVector(normal)) return;
    // A piece with no collider laid over the one hit (a path on the lawn) is what the eye sees there: its recipe, on its face.
    const face = surfaceAt(surface, point, normal);
    if (face.lift > 0) point = lifted.copy(point).addScaledVector(normal, face.lift);
    const hit = impactFor(face.data);
    if (this._real) {
      this._real.impact(point, normal, hit, finiteVector(from) ? from : null);
      return;
    }
    if (hit.decal) this._decalHex(point, normal, hit.hole, rand(0.06, 0.1));
    if (hit.family === 'metal') {
      for (let i = 0; i < 5; i++) this._hexParticle(this._sparkSpec(point, normal, 7), SPARK_HEX);
      return;
    }
    for (let i = 0; i < (hit.family === 'soil' ? 4 : 2); i++) {
      this._hexParticle({ kind: 'drop', pos: point, vel: unit(randomVector(0.2, 1)).addScaledVector(normal, 1.2).multiplyScalar(rand(0.6, 1.4)),
        size: rand(0.04, 0.07), life: rand(0.35, 0.6), gravity: -1, drag: 3, grow: 2.4, shrink: false }, hit.dustColor);
    }
    const chips = hit.family === 'wood' ? 4 : hit.family === 'glass' ? 4 : 3;
    for (let i = 0; i < chips; i++) this._hexParticle(this._sparkSpec(point, normal, 5, 0.018), hit.family === 'glass' ? 0xe8f2f4 : hit.color);
  }

  /** One spark's spec: a stroke flying out of the surface, as `sparks` spawns them. */
  _sparkSpec(point: THREE.Vector3, normal: THREE.Vector3, speed: number, size = rand(0.012, 0.025)): ParticleSpec {
    const vel = unit(randomVector());
    if (vel.dot(normal) < 0) vel.negate();
    unit(vel.addScaledVector(normal, 0.6)).multiplyScalar(rand(0.4 * speed, speed));
    return { kind: 'stroke', pos: point, vel, size, life: rand(0.15, 0.35), gravity: 14, stretch: 0.035 };
  }

  /** A particle in any sRGB colour, not only a tone's. */
  _hexParticle(p: ParticleSpec, hex: number): void {
    const before = this._particles.length;
    this.particle(p);
    const last = this._particles[this._particles.length - 1];
    if (last && this._particles.length > before) last.hex = hex;
  }

  /** A hole disc in any colour (the flat look's bullet holes, V10). */
  _decalHex(point: THREE.Vector3, normal: THREE.Vector3, hex: number, size: number): void {
    const index = slot(this._holes);
    face(normal, null);
    transform.position.copy(point).addScaledVector(surfaceNormal, rand(0.012, 0.03));
    transform.scale.set(size, size * rand(0.7, 1.3), 1);
    transform.updateMatrix();
    put(this._holes, index, transform.matrix, hex);
  }

  /**
   * A muzzle flash out in the world (enemies, remote players): the realistic
   * tiers' side-on flipbook flash and pooled light, the flat look's strokes.
   */
  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, scale = 1): void {
    if (!finiteVector(pos) || !finiteVector(dir)) return;
    if (this._real) this._real.muzzleFlash(pos, dir, scale);
    else this.strokeBurst(pos, TONE.ACCENT, 4, 4, { life: 0.07, size: 0.03 });
  }

  /** An enemy's gun comes up to fire: a red glint at its muzzle, moving with it. Never thinned: it is a warning. */
  glint(pos: THREE.Vector3, vel: THREE.Vector3): void {
    if (!finiteVector(pos) || !finiteVector(vel)) return;
    if (this._real) this._real.glint(pos, vel);
    else {
      const detail = this.detail;
      this.detail = 1;
      this.particle({ kind: 'drop', pos, vel, life: 0.22, size: 0.11, hex: 0xff4a30, gravity: 0, glow: true });
      this.detail = detail;
    }
  }

  /** The player's own shot lights the scene for 50 ms (realistic tiers; Low has no dynamic lights). */
  muzzleLight(pos: THREE.Vector3, scale = 1): void {
    if (finiteVector(pos)) this._real?.muzzleLight(pos, scale);
  }

  /**
   * Powder smoke at a muzzle: the flat look's puff of drops per shot, as
   * before; on the realistic tiers a faint puff per shot and, once a burst
   * ends (`wisp`), a thin wisp rising off the barrel.
   */
  muzzleSmoke(pos: THREE.Vector3, dir: THREE.Vector3, wisp: boolean, amount = 1): void {
    if (!finiteVector(pos) || !finiteVector(dir)) return;
    if (this._real) this._real.muzzleSmoke(pos, dir, wisp, amount);
    else if (!wisp) this.smoke(pos, dir, amount);
  }

  /** A smoke grenade's cloud on the realistic tiers (hazards.ts); null on Low, which keeps its dithered sphere. */
  smokeCloud(pos: THREE.Vector3, radius: number, duration: number): SmokeHandle | null {
    return this._real && finiteVector(pos) ? this._real.smokeCloud(pos, radius, duration) : null;
  }

  /**
   * A wound: a short mist at the hit, a cone of fast drops thrown along the
   * shot that streak where they land, heavier drops that fall nearer, a little
   * spatter back towards the shooter, and, past a light hit, a spatter on
   * whatever stands up to 2.5 m behind along the shot. `amount` scales it (a
   * sniper's or a .50's hit is about 2, an MP5's under 1); `fan` (a sword's
   * cut) throws more of it sideways along the swing. The gore setting scales
   * all of it, and Off draws none.
   */
  blood(pos: THREE.Vector3, dir: THREE.Vector3, amount = 1, o: { tone?: number; fan?: boolean } = {}): void {
    if (!finiteVector(pos) || !finiteVector(dir) || !Number.isFinite(amount) || amount <= 0 || this.gore <= 0) return;
    const hex = this.bloodHex(o.tone), a = amount * this.gore;
    const forward = unit(previous.copy(dir));
    const spray = (n: number, fn: (i: number) => ParticleSpec) => { for (let i = 0; i < Math.round(n); i++) this.particle(fn(i)); };
    // The exit cone: fast, thin, stretched along their flight.
    spray(16 * a, () => ({ kind: 'stroke', pos, hex, blood: true,
      vel: randomVector(-0.35, 0.6).multiplyScalar(rand(0.6, 2.4)).addScaledVector(forward, rand(3, 9)),
      size: rand(0.01, 0.022), life: rand(0.8, 1.6), collide: 'decal', gravity: 18, stretch: 0.025, decalSize: rand(5, 8) }));
    // Heavier drops: slower, falling nearer, the floor's splashes.
    spray(7 * a, () => ({ kind: 'drop', pos, hex, blood: true,
      vel: randomVector(-0.2, 0.9).multiplyScalar(rand(0.6, 1.8)).addScaledVector(forward, rand(1.2, 4)),
      size: rand(0.022, 0.045), life: rand(1.2, 2.2), collide: 'decal', gravity: 20, decalSize: rand(5, 8) }));
    // Back spatter towards the shooter.
    spray(4 * a, () => ({ kind: 'drop', pos, hex, blood: true,
      vel: randomVector(-0.2, 0.7).multiplyScalar(rand(0.4, 1.4)).addScaledVector(forward, -rand(1, 3)),
      size: rand(0.01, 0.02), life: rand(0.5, 1), collide: 'decal', gravity: 16, decalSize: 4 }));
    // A sword's cut throws an arc of it sideways along the swing.
    if (o.fan) spray(12 * a, () => ({ kind: 'stroke', pos, hex, blood: true,
      vel: randomVector(-0.1, 0.9, 0.5).multiplyScalar(rand(0.5, 1.5)).addScaledVector(forward, rand(4, 10)),
      size: rand(0.012, 0.026), life: rand(0.8, 1.4), collide: 'decal', gravity: 16, stretch: 0.03, decalSize: rand(5, 8) }));
    // The mist: a soft red puff on the realistic tiers; on Low, fine drops that hang and fade.
    if (this._real) this._real.bloodMist(pos, forward, a, BLOOD.mist);
    else spray(6 * a, () => ({ kind: 'drop', pos, hex, vel: randomVector(-0.3, 0.8).multiplyScalar(rand(0.3, 1.2)).addScaledVector(forward, rand(0.5, 2)),
      size: rand(0.012, 0.025), life: rand(0.25, 0.5), gravity: 3, drag: 4 }));
    // The wall behind: a spatter thrown along the shot.
    if (a >= 0.45) {
      const hit = this.world.raycast(pos, forward, 2.5, seeThrough);
      if (hit) this.bloodDecal(hit.point, hit.normal, 'spatter', clamp(0.55 + 0.35 * amount, 0.55, 1.5) * rand(0.85, 1.15) * (0.7 + 0.3 * this.gore), forward, hex);
    }
  }

  drip(pos: THREE.Vector3, amount = 1): void {
    if (this.gore <= 0) return;
    this.particle({ kind: 'drop', pos, vel: randomVector(-0.4, 0.2, 0.3),
      size: rand(0.018, 0.03) + 0.02 * finite(amount, 1), life: rand(1, 1.8),
      hex: this.bloodHex(), blood: true, collide: 'decal', gravity: 20, decalSize: 5 });
  }

  fountain(pos: THREE.Vector3, dir: THREE.Vector3, dur = 0.8, tone: number = TONE.HOSTILE): void {
    const blood = toneId(tone) === TONE.HOSTILE;
    if (blood && this.gore <= 0) return;
    this.particle({ kind: 'emitter', pos, life: dur, emitDir: dir, rate: 40 * (blood ? this.gore : 1), tone, hex: this.bloodHex(tone), blood });
  }

  /** A spent casing: the realistic tiers' bouncing brass (or shotshell) of `kind`, the flat look's stroke. */
  shell(pos: THREE.Vector3, vel: THREE.Vector3, tone: number = TONE.ACCENT, size = 0.02, kind: ShellKind | null = null): void {
    if (this._real && kind && finiteVector(pos) && finiteVector(vel)) {
      this._real.shell(pos, vel, kind);
      return;
    }
    this.particle({ kind: 'stroke', pos, vel, tone, size, life: rand(0.9, 1.4),
      gravity: 22, stretch: 0.012, drag: 0.5, shrink: false });
  }

  _smokeParticle(p: ParticleSpec): void {
    this._hexParticle(p, SMOKE_HEX);
  }

  smoke(pos: THREE.Vector3, dir: THREE.Vector3, n = 3): void {
    if (!finiteVector(dir)) return;
    if (this._real && finiteVector(pos)) {
      this._real.smoke(pos, dir, n);
      return;
    }
    for (let i = 0; i < finite(n, 3); i++) this._smokeParticle({ kind: 'drop', pos,
      vel: randomVector(0.6, 1.4, 0.5).addScaledVector(dir, rand(0.6, 1.8)),
      size: rand(0.04, 0.07), life: rand(0.45, 0.8), tone: TONE.PRIMARY,
      gravity: -1.2, drag: 3, grow: 3.2, shrink: false });
  }

  /**
   * A small blast (bombers, grenade launchers, charges, bosses, piñatas). The
   * realistic tiers draw it as an explosion (effects-real.ts `blast`) that
   * leaves a scorch (`scorch`: a dark blast's by default; a sapper's charge
   * and a flyer's payload ask for one too), while a coloured one (a piñata's,
   * a boss's) keeps half its coloured drops and its splat instead; the flat
   * look keeps its drops, strokes and puffs.
   */
  explosion(pos: THREE.Vector3, radius = 4, tone: number = TONE.DARK, scorch = toneId(tone) === TONE.DARK): void {
    if (!finiteVector(pos)) return;
    if (this._real) {
      this._real.blast(pos, radius, scorch);
      if (!scorch) {
        for (let i = 0; i < 20; i++) this.particle({ kind: 'drop', pos, tone, vel: unit(randomVector(-0.2, 1)).multiplyScalar(rand(4, 14)),
          size: rand(0.03, 0.1), life: rand(1, 2), collide: 'decal', gravity: 20, decalSize: rand(3, 6) });
        this.bloodPool(pos, radius * 0.9, tone);
      }
      this.shake += 0.5;
      return;
    }
    for (let i = 0; i < 28; i++) this.particle({ kind: 'drop', pos, tone,
      vel: unit(randomVector(-0.2, 1)).multiplyScalar(rand(4, 14)),
      size: rand(0.03, 0.08), life: rand(1, 2), collide: 'decal', gravity: 20, decalSize: rand(3, 6) });
    // Sparks, short and thin, a few in a coloured blast's tone: 26 metre-long rods, two in three dark, fanned
    // across the view at point blank (the same crude look as the grenade's old slabs), and a dark one a
    // metre from the eye still lay across the lower frame; the chips are the dark drops.
    const streak = toneId(tone) === TONE.DARK ? TONE.ACCENT : tone;
    for (let i = 0; i < 14; i++) this.particle({ kind: 'stroke', pos, tone: i % 4 === 0 ? streak : TONE.ACCENT,
      vel: unit(randomVector(-0.3, 1)).multiplyScalar(rand(10, 20)),
      size: rand(0.02, 0.04), life: rand(0.2, 0.4), gravity: 6, stretch: 0.016 });
    // A few small, short puffs that stay low: opaque, they are what covers a grunt (at point blank, half the view).
    for (let i = 0; i < 5; i++) this._smokeParticle({ kind: 'drop', pos, tone: TONE.PRIMARY,
      vel: randomVector(0.3, 1).multiplyScalar(rand(1, 2.4)), size: rand(0.1, 0.18),
      life: rand(0.5, 0.85), gravity: -1, drag: 2.5, grow: 2.4, shrink: false });
    this.bloodPool(pos, radius * 0.9, tone);
    this.shake += 0.5;
  }

  /** The player's grenade: the realistic tiers' explosion with its scorch, the flat look's growing balls. */
  boom(pos: THREE.Vector3, radius = 5): void {
    if (!finiteVector(pos) || !Number.isFinite(radius) || radius <= 0) return;
    if (this._real) {
      this._real.blast(pos, radius, true);
      this.shake += 0.8;
      return;
    }
    const k = radius / 5;
    // The fire is additive and fades out as it swells (`glow`), so it hides nothing behind it and never fills
    // the view: opaque balls swelled to 10 m and filled half of it (readability guardrail), and, kept small,
    // still read as a flat orange blob. Point blank, the camera is inside the blobs, which draw no back faces.
    for (let i = 0; i < 3; i++) this.particle({ kind: 'drop', pos, tone: TONE.ACCENT, glow: true,
      vel: unit(randomVector(0.2, 1)).multiplyScalar(rand(0.3, 1.6)), size: rand(0.9, 1.2) * k,
      life: rand(0.25, 0.35), gravity: -2, drag: 3, grow: 2.2, shrink: false });
    for (let i = 0; i < 12; i++) this.particle({ kind: 'drop', pos, tone: TONE.ACCENT, glow: true,
      vel: unit(randomVector(-0.3, 1)).multiplyScalar(rand(2, 8)), size: rand(0.4, 0.8) * k,
      life: rand(0.25, 0.45), gravity: -3, drag: 4, grow: 2, shrink: false });
    // Sparks and small dark chips (drops): the slabs of debris (up to 20 cm thick and 1.6 m long) read as crude
    // planks, and a dark stroke still did near the eye.
    for (let i = 0; i < 28; i++) this.particle({ kind: 'stroke', pos, tone: TONE.ACCENT,
      vel: unit(randomVector(-0.15, 0.9)).multiplyScalar(rand(12, 28) * k), size: rand(0.03, 0.06) * k,
      life: rand(0.3, 0.5), gravity: 8, stretch: 0.022, drag: 2 });
    for (let i = 0; i < 14; i++) this.particle({ kind: 'drop', pos, tone: TONE.DARK,
      vel: unit(randomVector(0.2, 1)).multiplyScalar(rand(3, 10) * k), size: rand(0.04, 0.09),
      life: rand(0.8, 1.6), collide: 'decal', gravity: 16, decalSize: rand(3, 7) * k });
    // Opaque, so fewer and lower than they were (18 rising puffs up to 1.35 m hid the 30 and 60 m grunts for a second).
    for (let i = 0; i < 8; i++) this._smokeParticle({ kind: 'drop', pos, tone: TONE.DARK,
      vel: randomVector(0.5, 1.3).multiplyScalar(rand(1, 2.6)), size: rand(0.22, 0.38) * k,
      life: rand(0.6, 1), gravity: -1.2, drag: 2.4, grow: 2.6, shrink: false });
    this.bloodPool(pos, radius * 0.8, TONE.DARK);
    this.shake += 0.8;
  }
}
