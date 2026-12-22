import { Group, type Object3D } from 'three';
import type { World } from '../physics';
import type { Target } from '../types';
import { clamp, damp } from '../util';
import { tacticalPart } from './tactical';

interface Legs { hips: Object3D; thighL: Object3D; thighR: Object3D; shinL: Object3D; shinR: Object3D }
type Feet = Target['body'];
const length = 0.42; // Both segments in the shared humanoid rig.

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

  pose(p: Legs, body: Feet, yaw: number, phase: number, dt: number, ground?: World,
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
    const stride = clamp(speed / 6, 0, 1) * (1 - this.slide) * (1 - this.air);
    const swing = Math.sin(phase) * stride * (0.31 - 0.15 * this.crouch);
    const lift = Math.cos(phase) * stride * 0.18;
    // Limit the crossing foot to the centre line during a strafe.
    const x = Math.min(swing * side, Math.abs(p.thighL.position.x) * 0.8);
    const z = swing * forward;
    const reach = this.slide * 0.57 - p.hips.position.z * (1 - this.slide) * 0.34;
    const lz = z + reach + this.air * 0.22, rz = -z + reach * 0.8 - this.air * 0.17;
    this.sample -= dt;
    if (this.sample <= 0) {
      this.sample = 1 / 30;
      const height = (dx: number, dz: number) => {
        if (!onGround || !ground) return 0;
        const y = ground.groundBelow(pos.x + (dx * cos + (dz + p.hips.position.z) * sin) * scale, pos.y + 0.44 * scale,
          pos.z + ((dz + p.hips.position.z) * cos - dx * sin) * scale, scale);
        const diff = (y - pos.y) / scale;
        return diff < -0.42 ? 0 : clamp(diff, -0.22, 0.38);
      };
      this.left = height(p.thighL.position.x + x, lz);
      this.right = height(p.thighR.position.x - x, rz);
    }
    const stance = 0.84 - 0.31 * this.crouch - 0.13 * this.slide - this.compression;
    const reachY = (z: number) => Math.sqrt(Math.max(0, (2 * length) ** 2 - x * x - z * z));
    const hip = Math.max(0.29, Math.min(stance - stride * 0.067,
      this.left + reachY(lz) + Math.max(0, lift), this.right + reachY(rz) + Math.max(0, -lift)));
    p.hips.position.y = hip + 0.02;
    place(p.thighL, p.shinL, Math.max(0.13, hip - this.left - Math.max(0, lift) - this.air * 0.31), lz, x);
    place(p.thighR, p.shinR, Math.max(0.13, hip - this.right - Math.max(0, -lift) - this.air * 0.14), rz, -x);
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
    thigh.add(tacticalPart('player', 'thigh' + side), shin);
    shin.add(tacticalPart('player', 'shin' + side));
    return { thigh, shin };
  };
  const l = leg('L', -0.17), r = leg('R', 0.17);
  const parts = { hips, thighL: l.thigh, shinL: l.shin, thighR: r.thigh, shinR: r.shin };
  root.traverse(node => { node.castShadow = false; node.raycast = () => {}; });
  return {
    root,
    reset() { stride = new Stride(); root.visible = false; },
    update(body: Feet, yaw: number, phase: number, dt: number, world: World, crouch: boolean, slide: boolean) {
      root.position.copy(body.pos);
      root.rotation.y = yaw + Math.PI;
      stride.pose(parts, body, root.rotation.y, phase, dt, root.visible ? world : undefined, crouch, slide);
    },
  };
}
