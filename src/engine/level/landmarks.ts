import * as THREE from 'three';
import type { DisplayPanel } from '../types';
import type { LevelBuilder } from './build';
import { unbakedDetail, type Look } from './detail';
import { HOUSES } from './mexico-dressing';

const iron: Look = { mat: 'dark', material: 'painted-metal', unbaked: true, noCollide: true };
const trim: Look = { ...iron, mat: 'block', material: 'painted-wood' };
const brass: Look = { ...iron, mat: 'accent' };
const light: Look = { ...brass, glow: 4, light: 0 };
const wood: Look = { ...trim, mat: 'wood', material: 'wood' };
const red: Look = { ...trim, mat: 'roof', tint: 0xe65941 };
const teal: Look = { ...trim, mat: 'water', tint: 0x3e918f };
const plant: Look = { ...iron, mat: 'foliage', material: 'foliage' };
const half = Math.PI / 2;

function sign(b: LevelBuilder, colour: DisplayPanel['colour'], x: number, y: number, z: number, width: number, height: number, yaw = 0) {
  (b.level.displays ??= []).push({ colour, x, y, z, width, height, yaw });
}

/** Merge the new small pieces by finish, like Shibuya. None occupy a lightmap chart. */
export function addLandmarks(level: LevelBuilder) {
  const key = level.level.key;
  if (key === 'training' || key === 'shibuya') return;
  const detail = unbakedDetail(level, true);
  if (key === 'house') home(detail.builder);
  else if (key === 'downtown') district(detail.builder);
  else mercado(detail.builder);
  detail.flush();
}

function district(b: LevelBuilder) {
  if (!b.level.arena) {
    // Lift numbers and diagonal bands on the tower columns.
    for (const x of [-3.3, 3.3]) {
      b.box(x, 12.3, 7.09, 5.48, 2.99, 0.18, iron);
      sign(b, x < 0 ? 'cyan' : 'magenta', x, 13.8, 7.2, 5.25, 2.74);
    }
    for (const x of [-6.6, 0, 6.6]) for (const y of [4, 8]) {
      for (let i = 0; i < 3; i++) {
        const stripe = new THREE.BoxGeometry(0.81, 0.14, 0.04).rotateZ(0.5);
        b.mesh(stripe, [x, y + 1.18 + 0.38 * i, 7.03], brass);
      }
    }
    for (let i = 0; i <= 6; i++) {
      b.box(6.73 + 1.97 * i, 24.36, 5.5, 0.1, 0.68, 0.11, iron);
      b.mesh(new THREE.BoxGeometry(2.05, 0.08, 0.1).rotateZ(i % 2 ? -0.31 : 0.31), [5.74 + i * 1.97, 24.68, 5.5], brass);
    }
    b.box(12.25, 24.28, 5.5, 14.5, 0.12, 0.36, brass);
    for (const y of [0, 2.6]) {
      for (const x of [-15.1, -14.48, -13.52, -12.9]) {
        b.box(x, y + 0.06, 37.17, 0.075, 2.46, 0.09, iron);
        b.box(x, y + 0.94, 37.25, 0.24, 0.09, 0.07, trim);
      }
      sign(b, 'violet', -14, y + 1.58, 37.23, 1.92, 0.89);
      sign(b, 'violet', -12.71, y + 1.6, 34, 3.8, 1.18, half);
    }
    sign(b, 'violet', 14, 1.42, 37.28, 4.8, 1.65);
    // A cab with a split windshield, mirrors, grille and marker lamps.
    b.box(20.3, 1.93, 41.43, 2.8, 1.16, 0.1, iron);
    b.box(20.2, 1.94, 41.5, 0.12, 1.16, 0.06, trim);
    for (const z of [39.28, 40.72]) {
      b.box(18.44, 1.9, z, 0.16, 1.22, 1.27, iron);
      b.box(18.39, 1, z, 0.14, 0.27, 0.5, light);
    }
    for (let i = 0; i < 4; i++) b.box(18.44, 0.84 + i * 0.17, 40, 0.15, 0.085, 0.86, iron);
    sign(b, 'magenta', 26, 2.17, 41.43, 5.7, 2.65);
  }
  // A continuous row of shop windows facing the overpass.
  for (const [x, h] of [[-30,7], [-8,11], [16,7]] as const) {
    for (let y = 1.3; y < h - 1; y += 3.4) for (let i = -2; i <= 2; i++) {
      const at = x + i * 2.58;
      b.box(at, y, -39.96, 1.88, 1.56, 0.1, iron);
      b.box(at, y - 0.1, -39.91, 2.12, 0.13, 0.14, trim);
      b.box(at, y, -39.89, 0.065, 1.56, 0.07, trim);
      b.box(at, y + 1.11, -39.89, 1.88, 0.07, 0.07, trim);
    }
  }
  for (const x of [-17, 17]) {
    b.box(x, 6.44, -25.48, 5.24, 1.4, 0.08, iron);
    sign(b, 'accent', x, 7.14, -25.42, 5.1, 1.32);
  }
}

function home(b: LevelBuilder) {
  // Louvred shutters, window boxes and gathered side curtains. Clear openings stay open.
  for (const x of [-9.1, 8.45]) for (const y of [1.3, 5.98]) {
    for (const s of [-1,1]) {
      b.box(x + s * 2.5, y - 0.13, 10.65, 0.79, 2.08, 0.13, teal);
      for (let i = 0; i < 10; i++) b.box(x + s * 2.5, y + 0.035 + i * 0.18, 10.74, 0.67, 0.055, 0.09, iron);
      for (let i = 0; i < 6; i++) b.box(x + s * (1.97 + i * 0.09), y - 0.53, 10.06 + i % 2 * 0.06,
        0.105, 2.57, 0.09, { ...trim, material: 'fabric', tint: i % 2 ? 0xe9d5bb : 0xb59681 });
    }
    b.box(x, y - 0.33, 10.8, 4.2, 0.3, 0.52, wood);
    for (let i = 0; i < 16; i++) {
      const dx = x + (i - 7.5) * 0.24;
      b.mesh(new THREE.IcosahedronGeometry(0.17), [dx, y - 0.02, 10.86], plant);
      b.mesh(new THREE.IcosahedronGeometry(0.085), [dx, y + 0.1 * Math.cos(i), 10.98], i % 3 ? red : brass);
    }
  }
  // Porch pendants and trim under the balcony.
  for (const x of [-3.2, 0, 3.2]) {
    b.box(x, 3.81, 12.4, 0.045, 0.48, 0.045, iron);
    b.box(x, 3.58, 12.4, 0.4, 0.27, 0.4, light);
    for (const y of [3.52, 3.85]) b.box(x, y, 12.4, 0.5, 0.06, 0.5, iron);
  }
  for (let i = -12; i <= 12; i++) b.box(i * 0.315, 4.7, 14.01, 0.056, 1.2, 0.05, trim);
  // The living room TV, books and a framed sunset opposite the entrance.
  sign(b, 'cyan', -9.1, 1.37, 2.023, 1.94, 1.06);
  sign(b, 'magenta', 0.48, 2.32, 1.51, 2.16, 1.48);
  b.box(0.48, 1.52, 1.48, 2.28, 1.6, 0.05, wood);
  for (let i = 0; i < 3; i++) b.box(-9.46, 0.59 + i * 0.037, 5.66, 0.54, 0.037, 0.37, [red, trim, teal][i]);
  for (let i = 0; i < 5; i++) {
    b.box(12.16, i * 0.54, 2.86, 0.25, 0.046, 2.02, wood);
    for (let j = 0; j < 11; j++) b.box(12.13, i * 0.54 + 0.05, 2.1 + j * 0.146, 0.23, 0.27 + 0.15 * Math.abs(Math.sin(i + j)), 0.13, [red, trim, teal, brass][(j + i) % 4]);
  }
  for (const x of [-9.8,-8.35]) {
    b.box(x, 5.46, 7.39, 1.12, 0.12, 0.55, trim);
    b.box(x, 1.14, 8.45, 1.35, 0.15, 0.45, { ...teal, material: 'fabric' });
  }
  b.box(-9.1, 1.16, 8.56, 3.86, 0.08, 0.3, wood);
  b.box(-9.1, 5.46, 6.17, 2.64, 0.085, 1.65, { ...teal, material: 'fabric' });
}

function mercado(b: LevelBuilder) {
  for (const [x, z, w, depth, h, side] of HOUSES) {
    const front = x + side * (w / 2 + 0.13);
    // Recessed shutters and a scalloped striped canopy facing the square.
    for (const s of [-1,1]) {
      const window = z + s * depth * 0.32;
      for (const dz of [-0.73, 0.73]) b.box(front, 1.52, window + dz, 0.11, 1.25, 0.32, teal);
      for (const dy of [1.57,2.12,2.68]) b.box(front, dy, window, 0.09, 0.05, 1.17, trim);
    }
    for (let i = -4; i <= 4; i++) {
      const colour = i % 2 ? trim : z < 0 ? red : teal;
      b.box(front + side * 0.58, 3.56, z + i * 0.42, 1.52, 0.09, 0.422, colour);
      b.box(front + side * 1.29, 3.36, z + i * 0.42, 0.09, 0.24, 0.422, colour);
    }
    if (h > 5.7) sign(b, z < 0 ? 'violet' : 'accent', front, h - 1.18, z, 5.55, 1.64, side * half);
  }
  for (const x of [-20,-13,13,20]) {
    const fruit = Math.abs(x) === 13 ? red : brass;
    for (const bin of [-1,0,1]) {
      const dx = x + bin * 1.25;
      b.box(dx, 0.89, 22, 1.17, 0.056, 1.66, wood);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
        const pos: [number, number, number] = [dx + (i - 1.5) * 0.26, 0.91 + 0.009 * Math.sin(i + j), 21.38 + j * 0.29];
        b.mesh(new THREE.IcosahedronGeometry(0.142).scale(1, 0.76, 1), pos, bin ? fruit : plant);
      }
    }
    for (let i = 0; i < 12; i++) b.box(x + (i - 5.5) * 0.425, 2.64, 20.52, 0.427, 0.28, 0.08, i % 2 ? trim : fruit);
    sign(b, Math.abs(x) === 13 ? 'cyan' : 'magenta', x, 2.48, 20.43, 2.55, 0.76, Math.PI);
  }
  for (let i = 0; i < 52; i++) {
    const a = i * Math.PI / 26;
    b.mesh(new THREE.BoxGeometry(0.503, 0.09, 0.24).rotateY(a), [4.18 * Math.sin(a), 1.108, 4.18 * Math.cos(a)], i % 2 ? teal : trim);
  }
}
