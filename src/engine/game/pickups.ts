import * as THREE from 'three';
import { rand, choose } from '../util';
import { surfMat, unlitMat, TONE, TONE_HEX } from '../render/index';
import type { Ctx, Pickup } from '../types';

export interface PickupsApi {
  items: Pickup[];
  spawn(kind: string, pos: THREE.Vector3, id?: number): Pickup | null;
  remove(id: number): boolean;
  update(dt: number): void;
  arenaUpdate(dt: number): void;
  clear(): void;
}

/** A pickup's model: an ammo can, a med cross, and what heals on the maps that have their own (a pixel heart, a bottle, a taco, an onigiri). */
function pickupModel(kind: 'ammo' | 'health', levelKey: string): THREE.Group {
  const mesh = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): void => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z); mesh.add(part);
  };
  if (kind === 'ammo') {
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.5, 8), surfMat('metal'));
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 8), surfMat('dark'), 0, 0.285);
    add(new THREE.BoxGeometry(0.24, 0.2, 0.03), unlitMat(TONE_HEX[TONE.PRIMARY]), 0, 0, 0.22);
  } else if (levelKey === 'arcade') {
    // A heart of seven-by-six pixels.
    const mat = unlitMat(TONE_HEX[TONE.HEAL]);
    for (const [y, from, to] of [[2, -2, -1], [2, 1, 2], [1, -3, 3], [0, -3, 3], [-1, -2, 2], [-2, -1, 1], [-3, 0, 0]] as const) add(new THREE.BoxGeometry((to - from + 1) * 0.1, 0.1, 0.16), mat, (from + to) * 0.05, y * 0.1 + 0.05);
  } else if (levelKey === 'gravehollow') {
    // A corked bottle of something that glows.
    add(new THREE.SphereGeometry(0.27, 12, 8), unlitMat(TONE_HEX[TONE.HEAL]), 0, -0.08);
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 8), unlitMat(TONE_HEX[TONE.HEAL]), 0, 0.24);
    add(new THREE.CylinderGeometry(0.095, 0.08, 0.1, 8), surfMat('wood'), 0, 0.38);
  } else if (levelKey === 'mexico') {
    const shell = new THREE.CylinderGeometry(0.42, 0.42, 0.2, 8, 1, false, 0, Math.PI);
    shell.rotateX(Math.PI / 2);
    add(shell, surfMat('accent'));
    add(new THREE.BoxGeometry(0.65, 0.12, 0.16), surfMat('foliage'), 0, 0.08);
    add(new THREE.BoxGeometry(0.55, 0.08, 0.19), surfMat('hot'), 0, 0.13);
  } else if (levelKey === 'shibuya') {
    // A rice triangle (a three-sided prism, point up) in its band of nori.
    add(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 3).rotateX(Math.PI / 2).rotateZ(Math.PI), surfMat('cloud'));
    add(new THREE.BoxGeometry(0.28, 0.26, 0.21), surfMat('dark'), 0, -0.12);
  } else {
    const mat = unlitMat(TONE_HEX[TONE.HEAL]);
    add(new THREE.BoxGeometry(0.6, 0.2, 0.2), mat);
    add(new THREE.BoxGeometry(0.2, 0.6, 0.2), mat);
  }
  return mesh;
}

export function createPickups(ctx: Ctx): PickupsApi {
  const items: Pickup[] = [];
  let nextId = 1, arenaClock = 0;
  // A wave's first drops link no programs: every pickup's (the ammo can, the med cross, the heart, the bottle) compile at the menu.
  ctx.renderer.prewarm?.(new THREE.Group().add(pickupModel('ammo', 'downtown'), pickupModel('health', 'downtown'), pickupModel('health', 'arcade'), pickupModel('health', 'gravehollow')));
  function spawn(kind: string, pos: THREE.Vector3, id?: number): Pickup | null {
    if (!['ammo', 'health'].includes(kind) || (id != null && items.some(p => p.id === id))) return null;
    const pickupKind = kind === 'health' ? 'health' : 'ammo';
    const mesh = pickupModel(pickupKind, ctx.level.key);
    mesh.position.copy(pos); mesh.position.y += 0.6;
    const p: Pickup = { id: id ?? nextId++, kind: pickupKind, mesh, baseY: mesh.position.y, phase: rand(0, 6), life: 45 };
    nextId = Math.max(nextId, p.id + 1);
    items.push(p); ctx.scene.add(mesh);
    if (ctx.net.active && ctx.net.isHost && id == null) ctx.net.broadcast('pickup', { id: p.id, kind: pickupKind, pos: pos.toArray() });
    return p;
  }
  function remove(id: number): boolean {
    const i = items.findIndex(p => p.id === id);
    if (i < 0) return false;
    const [p] = items.splice(i, 1); if (p === undefined) return false;
    p.mesh.removeFromParent();
    p.mesh.traverse(o => {
      if ('geometry' in o && o.geometry instanceof THREE.BufferGeometry) o.geometry.dispose();
    });
    return true;
  }
  function collect(p: Pickup): void {
    const player = ctx.player;
    if (player === null) return;
    if (p.kind === 'ammo') {
      player.addAmmoAll(0.4); player.grenades = Math.min(player.maxGrenades, player.grenades + 1);
      ctx.hud.kill('+AMMO · +GRENADE');
    } else {
      const gained = Math.ceil(player.heal(35));
      const food = ({ arcade: '1UP · ', gravehollow: 'POTION · ', outpost: 'RATIONS · ', mexico: 'TACO · ', shibuya: 'ONIGIRI · ' } as Record<string, string | undefined>)[ctx.level.key] ?? '';
      ctx.hud.kill(`${food}+${gained} HP`);
    }
    ctx.audio.pickup(); ctx.effects.strokeBurst(p.mesh.position, p.kind === 'ammo' ? TONE.PRIMARY : TONE.HEAL, 12, 4, { life: 0.3 });
  }
  function update(dt: number): void {
    const player = ctx.player;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i]; if (p === undefined) continue;
      p.phase += dt;
      p.mesh.position.y = p.baseY + 0.12 * Math.sin(2.5 * p.phase); p.mesh.rotation.y += 1.8 * dt;
      if (player !== null && player.alive && (p.kind !== 'health' || player.hp < player.maxHp) && p.mesh.position.distanceTo(player.center) < 1.5) {
        collect(p); remove(p.id);
        if (ctx.net.active) ctx.net.send(ctx.net.isHost ? 'taken' : 'take', { id: p.id });
      } else if (!ctx.net.active || ctx.net.isHost) {
        p.life -= dt;
        if (p.life <= 0) { remove(p.id); if (ctx.net.active) ctx.net.broadcast('taken', { id: p.id }); }
      }
    }
  }
  function arenaUpdate(dt: number): void {
    if (!ctx.net.isHost || !ctx.net.active || !ctx.game.playing()) return;
    arenaClock -= dt;
    if (arenaClock <= 0 && items.length < 10 && ctx.level.pickups.length) {
      arenaClock = 7; spawn('ammo', choose(ctx.level.pickups));
    }
  }
  function clear(): void {
    while (items.length > 0) {
      const last = items.at(-1); if (last === undefined) break;
      remove(last.id);
    }
    arenaClock = 0;
  }
  return { items, spawn, remove, update, arenaUpdate, clear };
}
