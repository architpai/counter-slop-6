import { Group, type Object3D } from 'three';
import type { World } from '../physics';
import type { Target } from '../types';
import { clamp, damp } from '../util';
import type { HeroId } from '../heroes';
import { heroPart, loadHeroParts, tacticalPart } from './tactical';

interface Legs { hips: Object3D; thighL: Object3D; thighR: Object3D; shinL: Object3D; shinR: Object3D }
type Feet = Target['body'];
const length = 0.42; // Both segments in the shared humanoid rig.
const TAU = 2 * Math.PI;

/**
 * Metres one full stride (two steps) covers at `speed`, for a body of
 * `scale`: about 1.1 m at a stroll, 2.8 m at 5 m/s, 3.8 m at 8 m/s. Whoever
 * drives a figure turns its phase by `strideRate`, and `pose` plants each
 * foot for the share of the cycle that keeps it still on the ground.
 */
const strideLength = (speed: number, scale: number): number => scale * Math.max(0.35, (speed / scale) ** 0.64);
/** Radians of stride phase per second at `speed`. */
export const strideRate = (speed: number, scale = 1): number => TAU * speed / strideLength(speed, scale);

/** How far ahead of the hip a foot lands at a stroll and at a run, metres. */
const STEP_WALK = 0.29, STEP_RUN = 0.42;
/** The least and most of a stride a foot is down for: a sprint is mostly flight, a walk always has a foot down. */
const DUTY_MIN = 0.18, DUTY_MAX = 0.62;
/** Metres a second where a walk starts turning into a run. */
const WALK = 1.4;

/** One foot through its cycle: `u` 0 as it lands. How far ahead it is, in steps, and how high, 0..1. */
function foot(u: number, duty: number, out: { along: number; lift: number }): void {
  u -= Math.floor(u);
  // Down, it moves back exactly as fast as the body moves on.
  if (u < duty) { out.along = 1 - 2 * u / duty; out.lift = 0; return; }
  const s = (u - duty) / (1 - duty);
  out.along = -1 + 2 * s * s * (3 - 2 * s);
  // The heel comes up early in the swing, as a runner's does.
  out.lift = Math.sin(Math.PI * s ** 0.8);
}
const near = { along: 0, lift: 0 }, far = { along: 0, lift: 0 };

/** Solve the knee in the sagittal plane, then roll the whole leg towards its lateral foothold. */
function place(thigh: Object3D, shin: Object3D, drop: number, along: number, across: number) {
  const vertical = Math.hypot(drop, across);
  const bend = Math.acos(clamp(Math.hypot(vertical, along) / (2 * length), 0, 1));
  thigh.rotation.set(-Math.atan2(along, vertical) - bend, 0, Math.atan2(across, drop), 'ZXY');
  shin.rotation.x = 2 * bend;
}

/** Shared by the local legs, peers and nearby walking enemies. Keep contact history per body. */
export class Stride {
  private left = 0;
  private right = 0;
  private fall = 0;
  private compression = 0;
  private crouch = 0;
  private slide = 0;
  private sample = 0;
  private air = 0;
  private phase = NaN;
  /** How far into its swing each foot is: 0 planted, 1 at the top. */
  swingL = 0;
  swingR = 0;

  pose(p: Legs, body: Feet, yaw: number, phase: number, dt: number, world?: World,
    crouching = false, sliding = false, scale = 1) {
    const { pos, vel, onGround } = body;
    const speed = Math.hypot(vel.x, vel.z);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const forward = (vel.x * sin + vel.z * cos) / Math.max(speed, 0.01);
    const side = (vel.x * cos - vel.z * sin) / Math.max(speed, 0.01);
    this.crouch = damp(this.crouch, crouching ? 1 : 0, 16, dt);
    this.slide = damp(this.slide, sliding ? 1 : 0, 15, dt);
    if (onGround && this.air > 0) this.sample = 0;
    this.air = onGround ? 0 : damp(this.air, 1, 20, dt);
    if (!onGround) this.fall = Math.max(this.fall, -vel.y);
    else if (this.fall > 0) {
      this.compression = clamp((this.fall - 2) * 0.014, 0, 0.16);
      this.fall = 0;
    }
    this.compression *= Math.exp(-10 * dt);
    const pace = speed / scale, run = clamp((pace - WALK) / 3, 0, 1);
    // What the body covers in a stride at the turn its driver gave the phase this frame, in the figure's own metres.
    const turn = phase - this.phase;
    const cover = turn > 1e-6 && turn < Math.PI ? pace * dt * TAU / turn : strideLength(speed, scale) / scale;
    this.phase = phase;
    let step = (STEP_WALK + (STEP_RUN - STEP_WALK) * run) * (1 - 0.35 * this.crouch) * (1 - 0.35 * Math.abs(side));
    const duty = clamp(2 * step / Math.max(cover, 0.01), DUTY_MIN, DUTY_MAX);
    step = Math.min(step, duty * cover / 2);
    // A foot lands with the phase's sine at its peak (the owners' footsteps sound there).
    const u = (phase - Math.PI / 2) / TAU;
    foot(u, duty, near); foot(u + 0.5, duty, far);
    const still = (1 - this.slide) * (1 - this.air), moving = clamp(pace / 0.6, 0, 1) * still;
    this.swingL = near.lift * moving; this.swingR = far.lift * moving;
    step *= still;
    const height = (0.09 + 0.16 * run) * (1 - 0.4 * this.crouch);
    const liftL = this.swingL * height, liftR = this.swingR * height;
    // A strafe steps wide rather than crossing its feet: each foot's whole path moves out from the centre line.
    const wide = Math.max(0, step * Math.abs(side) - Math.abs(p.thighL.position.x) * 0.8);
    const lx = near.along * step * side - wide, rx = far.along * step * side + wide;
    const reach = this.slide * 0.57 - p.hips.position.z * (1 - this.slide) * 0.34;
    const lz = near.along * step * forward + reach + this.air * 0.22, rz = far.along * step * forward + reach * 0.8 - this.air * 0.17;
    this.sample -= dt;
    if (this.sample <= 0) {
      this.sample = 1 / 30;
      const ground = (dx: number, dz: number) => {
        if (!onGround || !world) return 0;
        const y = world.groundBelow(pos.x + (dx * cos + (dz + p.hips.position.z) * sin) * scale, pos.y + 0.44 * scale,
          pos.z + ((dz + p.hips.position.z) * cos - dx * sin) * scale, scale);
        const diff = (y - pos.y) / scale;
        return diff < -0.42 ? 0 : clamp(diff, -0.22, 0.38);
      };
      this.left = ground(p.thighL.position.x + lx, lz);
      this.right = ground(p.thighR.position.x + rx, rz);
    }
    const stance = 0.84 - 0.31 * this.crouch - 0.13 * this.slide - this.compression;
    const reachY = (x: number, z: number) => Math.sqrt(Math.max(0, (2 * length) ** 2 - x * x - z * z));
    // Lowest as a foot takes the weight in mid-stance, highest between steps; a runner sits lower and bobs more.
    const bob = -Math.cos(2 * TAU * (u - duty / 2)) * (0.012 + 0.018 * run);
    const hip = Math.max(0.29, Math.min(stance - moving * (0.04 + 0.04 * run - bob),
      this.left + reachY(lx, lz) + liftL, this.right + reachY(rx, rz) + liftR));
    p.hips.position.y = hip + 0.02;
    place(p.thighL, p.shinL, Math.max(0.13, hip - this.left - liftL - this.air * 0.31), lz, lx);
    place(p.thighR, p.shinR, Math.max(0.13, hip - this.right - liftR - this.air * 0.14), rz, rx);
    return this.compression;
  }
}

/** World-space legs share the player's authored meshes. No extra body collider or network state. */
export function firstPersonLegs() {
  const root = new Group(), hips = new Group();
  let stride = new Stride();
  root.name = 'First person legs';
  root.visible = false;
  root.add(hips);
  // The camera sits at the collision centre. Put the pelvis behind the eyes so
  // the tops of the thighs enter from the lower edge, clear of the reticle.
  hips.position.z = -0.48;
  const leg = (side: 'L' | 'R', x: number) => {
    const thigh = new Group(), shin = new Group();
    thigh.position.set(x, -0.02, 0);
    shin.position.y = -length;
    hips.add(thigh);
    thigh.add(shin);
    return { thigh, shin };
  };
  const l = leg('L', -0.17), r = leg('R', 0.17);
  const parts = { hips, thighL: l.thigh, shinL: l.shin, thighR: r.thigh, shinR: r.shin };
  const worn: Object3D[] = [];
  /** The legs of `hero`, or the plain operator's (null, and until the character's are in). */
  const dress = (hero: HeroId | null): boolean => {
    const made = ([['thighL', l.thigh], ['shinL', l.shin], ['thighR', r.thigh], ['shinR', r.shin]] as const)
      .map(([part, on]) => [hero ? heroPart(hero, part) : tacticalPart('player', part), on] as const);
    if (made.some(([surface]) => surface === null)) return false;
    for (const surface of worn.splice(0)) surface.removeFromParent();
    for (const [surface, on] of made) {
      surface!.traverse(node => { node.castShadow = false; node.raycast = () => {}; });
      on.add(surface!);
      worn.push(surface!);
    }
    return true;
  };
  dress(null);
  let wanted: HeroId | null = null;
  return {
    root,
    wear(hero: HeroId | null) {
      wanted = hero;
      if (dress(hero) || !hero) return;
      dress(null);
      loadHeroParts(hero).then(() => { if (wanted === hero) dress(hero); }, (error: unknown) => console.warn(`character ${hero}:`, error));
    },
    reset() { stride = new Stride(); root.visible = false; },
    update(body: Feet, yaw: number, phase: number, dt: number, world: World, crouch: boolean, slide: boolean) {
      root.position.copy(body.pos);
      root.rotation.y = yaw + Math.PI;
      stride.pose(parts, body, root.rotation.y, phase, dt, root.visible ? world : undefined, crouch, slide);
    },
  };
}
