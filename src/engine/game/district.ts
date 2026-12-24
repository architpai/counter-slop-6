import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TONE } from '../render/palette';
import { charMat } from '../render/materials';
import { clamp, smoothstep } from '../util';
import { Body, type World } from '../physics';
import type { Breakable, Ctx, Level, Target } from '../types';
import type { Survival } from './survival';

type Position = [x: number, y: number, z: number];
type Opening = [...Position, width: number, height: number, side?: boolean];
interface Layout {
  gates: Opening[];
  partition: Opening;
  bench: Position;
  lift: [...Position, stop: number];
}

// Mounted after nav generation. These short cuts can open without invalidating a path.
const layouts: Record<Exclude<Level['key'], 'training'>, Layout> = {
  house: {
    gates: [[-1.3, 0, 10.4, 2.34, 3.38], [7.67, 0, -7.8, 2.34, 3.38]],
    partition: [3.9, 0, 9.23, 2.08, 3.38, true], bench: [-6, 0, 13], lift: [4, 0, 16, 5.8],
  },
  arcade: {
    // The server farm's and the PC room's front doors; the lift stands by the loot shop's end of the square.
    gates: [[-20, 0, -27, 4, 3.4], [26, 0, -27, 4, 3.4]],
    partition: [-26, 0, 30, 4, 3.4], bench: [6, 0, 38], lift: [-14, 0, -30, 6],
  },
  outpost: {
    // Two of the motor pool's bays; the lift goes to the catwalk.
    gates: [[25, 0, 32.2, 6, 3.7], [41, 0, 32.2, 6, 3.7]],
    partition: [30.5, 0, 7.75, 3, 3.3], bench: [6, 0, 38], lift: [6.3, 0, -20, 5.5],
  },
  gravehollow: {
    // The way from the nave under the bell tower, and the cottage's door; the lift goes to the bridge from the church
    // to the manor. Not the great door: the bell tower's roost is reached through it (boss-perch.ts).
    gates: [[0, 0, -13.6, 3.2, 3.6], [24.5, 0, -28.2, 3, 3.3]],
    partition: [39.5, 0, 13.8, 3, 3.3], bench: [6, 0, 38], lift: [15, 0, 3, 6],
  },
  downtown: {
    gates: [[-25, 0, 11.5, 3, 3.2, true], [-34, 0, 20, 4, 3.2]],
    partition: [-29, 0, 20, 4, 3.2], bench: [5, 0, 29], lift: [8.7, 0, 2, 12.9],
  },
  shibuya: {
    gates: [[2, 0.15, 22.25, 8, 4.35]],
    partition: [-18, 0.15, 22.25, 4, 3.1], bench: [0, 0.15, 13], lift: [12, 0.15, 20, 8.2],
  },
  mexico: {
    gates: [[16.5, 0.15, 22, 2.53, 2.77]],
    partition: [0, 0.15, 22, 3.4, 2.35], bench: [-6, 0.15, 13], lift: [1, 0, 31.7, 11.2],
  },
};

type Part = [...Position, w: number, h: number, d: number, tint: number, roll?: number];
const steel = 0x223441, edge = 0x596978, yellow = 0xffbc34, mint = 0x56ffc1;

/** Batch each moving assembly, including its trim, into a single draw. */
function assembly(parts: Part[], material: THREE.Material) {
  const shade = new THREE.Color();
  const pieces = parts.map(([x,y,z,w,h,d,tint,roll]) => {
    const g = new THREE.BoxGeometry(w,h,d).rotateZ(roll ?? 0).translate(x,y,z);
    const n = g.getAttribute('normal'), colors = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      shade.setHex(tint).multiplyScalar(0.77 + 0.23 * n.getY(i) - 0.16 * n.getX(i)).toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(pieces, false)!, material);
  for (const part of pieces) part.dispose();
  return mesh;
}

function solid(world: World, [x,y,z,w,h,side]: Opening, thickness: number, tag: string) {
  const dx = (side ? thickness : w) / 2, dz = (side ? w : thickness) / 2;
  return world.addBox(new THREE.Vector3(x-dx,y,z-dz), new THREE.Vector3(x+dx,y+h,z+dz),
    { noNav: true, noGrapple: true, tag, material: tag === 'shutter' || tag === 'lift' ? 'painted-metal' : 'wood' });
}

const durability = { bench: 15, partition: 35 };

function furniture(level: Level, world: World, opening: Opening, kind: 'partition' | 'bench') {
  const [x,y,z,w,h,side] = opening;
  const group = new THREE.Group();
  group.name = kind;
  group.position.set(x,y,z);
  if (side) group.rotation.y = Math.PI / 2;
  const plank = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, roll = 0) => {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), charMat(color));
    piece.position.set(x,y,z);
    piece.rotation.z = roll;
    group.add(piece);
  };
  if (kind === 'bench') {
    for (const dx of [-0.95,0.95]) plank(dx,0.28,0,0.13,0.56,0.58,steel);
    for (const dz of [-0.23,0,0.23]) plank(0,0.57,dz,w,0.12,0.215,0xae6744);
    for (const dy of [0.76,1.01]) plank(0,dy,0.27,w,0.22,0.09,0xc68350);
  } else {
    for (let i=0; i<6; i++) plank(0,(i+0.5)*h/6,0,w,h/6-0.009,0.1,i%2 ? 0xaa7046 : 0xbe8556);
    for (const sign of [-1,1]) {
      plank(0,h/2,sign*0.08,Math.hypot(w,h)*0.92,0.2,0.06,yellow,sign*Math.atan2(h,w));
      plank(sign*(w/2-0.09),h/2,0,0.15,h,0.18,steel);
    }
  }
  const box = solid(world,opening,kind === 'bench' ? 0.66 : 0.2,kind);
  const prop: Breakable = { id: level.breakables.length, kind, group, hp: durability[kind],
    pos: new THREE.Vector3(x,y+h/2,z), alive: true, tone: TONE.ACCENT, box };
  box.data.breakable = prop;
  level.breakables.push(prop);
  return group;
}

export function installDistrict(scene: THREE.Scene, world: World, level: Level) {
  if (level.key === 'training' || level.arena) return null;
  const layout = layouts[level.key];
  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lamp = new THREE.MeshBasicMaterial();
  const root = new THREE.Group();
  root.name = 'District';
  scene.add(root);
  level.meshes.push(root);
  root.add(furniture(level,world,layout.partition,'partition'), furniture(level,world,[...layout.bench,2.5,1.12],'bench'));
  const gates = layout.gates.map(opening => {
    const [x,y,z,w,h,side] = opening;
    const box = solid(world,opening,0.14,'shutter');
    const wood = level.key === 'house';
    const parts: Part[] = [[0,h/2,0,w,h,0.1,wood ? 0x825137 : steel]];
    const rows = wood ? 5 : 14;
    for (let i=0;i<rows;i++) parts.push([0,h*(i+0.5)/rows,0,w-0.1,h/rows-0.038,0.14,wood ? 0xba8058 : edge]);
    parts.push([0,0.09,0,w,0.18,0.18,steel]);
    for (let i=0;i<Math.floor(w/0.32);i++) parts.push([0.16+i*0.32-w/2,0.1,0,0.11,0.16,0.191,yellow,-0.5]);
    const panel = assembly(parts,paint);
    panel.name = 'Shutter';
    const light = new THREE.Mesh(new THREE.BoxGeometry(w,0.085,0.32),lamp);
    light.position.set(x,y+h-0.045,z);
    panel.position.set(x,y,z);
    if (side) panel.rotation.y = light.rotation.y = Math.PI / 2;
    root.add(panel,light);
    return { opening, box, panel, amount: 0, wait: 0 };
  });

  const [x,y,z,stop] = layout.lift;
  const deck = solid(world,[x,y,z,2.7,0.22],2.7,'lift');
  const parts: Part[] = [[0,-0.14,0,2.7,0.28,2.7,steel],[0,-0.027,0,2.63,0.055,2.63,edge]];
  for (const s of [-1,1]) {
    parts.push([s*1.28,-0.055,0,0.1,0.121,2.65,yellow],[0,-0.055,s*1.28,2.7,0.12,0.1,yellow]);
    for (let i=0;i<3;i++) parts.push([s*0.32,0.008,0.42-i*0.43,0.78,0.01,0.16,mint,0]);
  }
  const lift = assembly(parts,paint);
  lift.name = 'Freight lift';
  root.add(lift);
  const rails: Part[] = [];
  for (const s of [-1,1]) {
    rails.push([s*1.41,(stop-y)/2,0,0.13,stop-y,0.21,steel],[s*1.41,stop-y,0,0.2,0.15,0.27,yellow]);
    for (let i=1; i<stop-y; i++) rails.push([s*1.41,i,0,0.14,0.1,0.24,mint]);
  }
  const frame = assembly(rails,paint);
  frame.position.set(x,y,z);
  root.add(frame);
  const supply = assembly([[0,0,0,0.8,0.52,0.52,steel],[0,0.24,0,0.86,0.1,0.56,yellow],
    [0,0,0,0.38,0.1,0.55,mint],[0,0,0,0.1,0.36,0.55,mint]],paint);
  const generator = assembly([[0,0.43,0,1.1,0.86,0.74,steel],[0,0.88,0,1.16,0.1,0.8,yellow],
    ...Array.from({length:5},(_,i): Part => [0,0.18+i*0.12,0,0.87,0.048,0.76,edge]),
    [-0.4,1.08,0,0.14,0.32,0.14,mint],[0.4,1.08,0,0.14,0.32,0.14,mint]],paint);
  supply.name = 'Supply cache'; generator.name = 'Generator';
  supply.visible = generator.visible = false;
  root.add(supply,generator);
  world.finalize();
  const bodies: Target['body'][] = [];
  function reset() {
    for (const gate of gates) {
      gate.amount = gate.wait = 0;
      gate.box.min.y = gate.panel.position.y = gate.opening[1];
      gate.panel.scale.y = 1;
    }
    lift.position.set(x,y+0.22,z);
    deck.max.y = y+0.22; deck.min.y = y-0.06;
    supply.visible = generator.visible = false;
    for (const prop of level.breakables) {
      if (prop.kind === 'bench' || prop.kind === 'partition') prop.hp = durability[prop.kind];
    }
  }
  reset();

  return {
    reset,
    update(ctx: Ctx, run: Survival, dt: number) {
      const mirror = ctx.net.active && !ctx.net.isHost;
      bodies.length = 0;
      if (ctx.player?.alive) bodies.push(ctx.player.body);
      if (!mirror) {
        for (const player of ctx.remotes.values()) if (player.alive) bodies.push(player.body);
        for (const e of ctx.enemies?.list ?? []) if (e.alive) bodies.push(e.body);
      }
      for (const [i, gate] of gates.entries()) {
        const [a,b,c,w,h,side] = gate.opening;
        const near = (range: number) => bodies.some(({ pos, height, halfW }) =>
          pos.y < b+h && pos.y+height > b && Math.abs(pos.x-a) < halfW+(side ? range : w/2) &&
          Math.abs(pos.z-c) < halfW+(side ? w/2 : range));
        const lock = run.event === 'lockdown';
        if (!mirror) {
          if ((run.phase === 2 && run.event === 'storm') || near(lock ? 0.8 : 3.2)) gate.wait = 1.25;
          else gate.wait = Math.max(0,gate.wait-dt);
          if (gate.wait > 0) run.doors |= 1 << i;
          else run.doors &= ~(1 << i);
        }
        // A delayed host packet cannot close a panel through a player.
        const open = !!(run.doors & (1 << i)) || near(0.3);
        if (open && gate.amount === 0) ctx.audio.machinery(gate.panel.position, false);
        gate.amount = clamp(gate.amount + dt * (open ? lock ? 0.65 : 3.5 : -1.4),0,1);
        gate.box.min.y = gate.panel.position.y = b + gate.amount * (h-0.09);
        gate.panel.scale.y = (b+h-gate.panel.position.y)/h;
      }

      // Only Y changes. The world's spatial hash indexes X/Z, so no rebuild per frame.
      const over = ({pos,halfW}: Target['body']) => Math.abs(pos.x-x) < 1.35+halfW && Math.abs(pos.z-z) < 1.35+halfW;
      const riding = (b: Target['body']) => over(b) && Math.abs(b.pos.y-deck.max.y) < 0.065 && b.vel.y <= 0;
      // Only the host dispatches a lift, on boarding or at the start of a boss blackout.
      const moving = run.liftTime > 0 || (!mirror && bodies.some(riding));
      const t = moving ? Math.min(14, run.liftTime + dt) : 0;
      const target = y + 0.22 + (stop-y-0.22) * (smoothstep(1,6,t)-smoothstep(9,14,t));
      const dy = clamp(target-deck.max.y,-dt*4,dt*4);
      const blocked = bodies.some(b => over(b) && !riding(b) && (dy < 0
        ? b.pos.y < deck.min.y && b.pos.y + b.height > deck.min.y + dy
        : b.pos.y >= deck.max.y && b.pos.y < deck.max.y + dy));
      if (!blocked) {
        if ((run.liftTime < 1 && t >= 1) || (run.liftTime < 6 && t >= 6)) ctx.audio.machinery(lift.position, true);
        run.liftTime = t >= 14 ? 0 : t;
        for (const b of bodies) if (riding(b) && (b === ctx.player?.body || b instanceof Body)) b.pos.y += dy;
        deck.max.y += dy; deck.min.y += dy; lift.position.y = deck.max.y;
      }
      const site = level.pickups[run.site];
      supply.visible = !!site && run.objective === 'supply' && run.progress < 1;
      generator.visible = !!site && run.objective !== 'supply' && run.objective !== 'relay';
      if (site && supply.visible) {
        supply.position.copy(site).y += 1.28 + 0.09*Math.sin(run.clock*3);
        supply.rotation.y = run.clock;
      }
      if (site && generator.visible) generator.position.copy(site);
    },
    light(exposure: number, alarm: boolean, time: number) {
      paint.color.setScalar(0.89/exposure);
      lamp.color.setHex(alarm ? 0xff4936 : mint).multiplyScalar((alarm ? 2.7+Math.sin(time*4) : 1.4)/exposure);
    },
    dispose() { paint.dispose(); lamp.dispose(); },
  };
}
