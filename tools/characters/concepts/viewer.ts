import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { TYPES } from '../../../src/engine/enemies/types';
import { ClipLibrary, OperatorMotion } from '../../../src/engine/render/operator-motion';
import { Stride, strideRate } from '../../../src/engine/render/stride';
import { surface, concept } from './surfaces';

type Kind = 'grunt' | 'rusher' | 'heavy' | 'sniper' | 'bomber';
type Version = 'today' | 'a' | 'b' | 'c';
interface Info { title: string; style: string; about: string; rig: 'current' | 'new' }
type Sheet = Record<Kind, { name: string; does: string; today: string } & Record<'a' | 'b' | 'c', Info>>;
const { concepts, meta } = JSON.parse(document.getElementById('concepts')!.textContent!) as { concepts: Sheet; meta: Record<string, { triangles: number }> };
const KINDS = Object.keys(concepts) as Kind[], VERSIONS: Version[] = ['today', 'a', 'b', 'c'];

const bytes = (name: string): Uint8Array | null => {
  const node = document.querySelector(`[data-file="${name}"]`);
  return node ? Uint8Array.from(atob(node.textContent!), c => c.charCodeAt(0)) : null;
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = async (name: string): Promise<GLTF | null> => { const b = bytes(name); return b ? loader.parseAsync(b.buffer as ArrayBuffer, '') : null; };
async function picture(name: string, srgb: boolean): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await createImageBitmap(new Blob([bytes(name)! as BlobPart]), { colorSpaceConversion: 'none' }));
  texture.flipY = false; texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------- figures

/** What the hand holds, as the game lays it (render/operators.ts): the grip in the fist, the other hand's hold. */
const HOLDS = { rifle: [[0, -0.08, 0.07], [0, -0.01, 0.4]], shotgun: [[0, -0.08, -0.04], [0, -0.03, 0.32]], sniper: [[0, -0.07, -0.11], [0, -0.03, 0.34]], blade: [[0, 0.01, 0], [0, 0.01, 0]] } as const;
const FIST = new THREE.Vector3(0, -0.3, 0.02);
const PIVOTS = ['hips', 'torso', 'head', 'shoulderL', 'shoulderR', 'upperL', 'upperR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'];
/** Concepts that bring their own weapon, or have none to hold. */
const BARE = new Set(['grunt-c', 'rusher-c', 'sniper-c', 'bomber-a', 'bomber-b', 'bomber-c']);
const OWN_RIG: Record<string, 'crawler' | 'mine'> = { 'rusher-c': 'crawler', 'bomber-b': 'mine' };

const V = () => new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);

class Actor {
  readonly root = new THREE.Group();
  /** The height of its face, for the zoom. */
  readonly face: number;
  /** How far in front of its feet the face is, metres. */
  readonly ahead: number;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly rest = new Map<string, THREE.Vector3>();
  /** The game's pivots: posed procedurally, then the clips go on top (as render/operators.ts `sync`). */
  private readonly pivots: Record<string, THREE.Object3D> = {};
  private readonly motion: OperatorMotion;
  private readonly stride = new Stride();
  private readonly socket = new THREE.Group();
  private readonly glows: { material: THREE.MeshStandardMaterial; base: number }[] = [];
  private readonly humanoid: boolean;
  private phase = 0; private aim = 0; private go = 0; private swing = 0; private brace = 1;

  constructor(readonly kind: Kind, readonly id: string, model: THREE.Object3D, prop: THREE.Object3D | null) {
    const stats = TYPES[kind];
    this.humanoid = stats.kind === 'humanoid' && !OWN_RIG[id];
    this.motion = new OperatorMotion(stats.kind === 'humanoid' ? 'humanoid' : 'machine');
    this.root.add(model);
    this.root.scale.setScalar(stats.scale);
    model.traverse(node => {
      if ((node as THREE.Bone).isBone) {
        const name = node.name.replace(/^[^_]*__/, '');
        this.bones.set(name, node); this.rest.set(name, node.position.clone());
      }
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
        const material = mesh.material as THREE.MeshStandardMaterial;
        if (material.name === 'c-glow') { mesh.material = material.clone(); mesh.material.onBeforeCompile = material.onBeforeCompile; this.glows.push({ material: mesh.material as THREE.MeshStandardMaterial, base: 1 }); mesh.castShadow = false; }
      }
    });
    const at = this.id === 'rusher-c' ? 0.79 : this.id === 'bomber-c' ? 1.1 : stats.kind === 'blob' ? 0.82 : 1.67;
    this.face = at * stats.scale;
    this.ahead = (this.id === 'rusher-c' ? 0.5 : this.id === 'bomber-c' ? 0.05 : stats.kind === 'blob' ? 0.3 : 0.04) * stats.scale;
    for (const name of PIVOTS) { const p = this.pivots[name] = new THREE.Object3D(); if (this.rest.has(name)) p.position.copy(this.rest.get(name)!); }
    const fore = this.bones.get('foreR'), weapon = stats.weapon as keyof typeof HOLDS;
    if (prop && fore && !BARE.has(id) && HOLDS[weapon]) {
      const grip = new THREE.Vector3(...HOLDS[weapon][0]).multiplyScalar(0.8);
      this.socket.rotation.x = Math.PI / 2;
      this.socket.scale.setScalar(0.8);
      this.socket.position.copy(FIST).sub(grip.applyEuler(this.socket.rotation));
      this.socket.add(prop); fore.add(this.socket);
    }
  }

  /** One frame of `pose`. The numbers are the game's own (enemies/model.ts `animate`). */
  update(dt: number, time: number, pose: Pose): number {
    const stats = TYPES[this.kind], ease = 1 - Math.exp(-9 * dt);
    const attack = pose === 'attack';
    this.go += ((pose === 'walk' ? 1 : 0) - this.go) * ease;
    this.aim += ((attack ? 1 : 0) - this.aim) * ease;
    this.brace += ((pose === 'walk' ? 0 : 1) - this.brace) * ease;
    const speed = this.go * Math.min(stats.speed * 0.62, 4.6), w = Math.min(1, speed / 2.4);
    this.phase += (this.humanoid ? strideRate(speed, stats.scale) : speed * 2.2 + (speed > 0.4 ? 3 : 0)) * dt;
    for (const g of this.glows) g.material.emissiveIntensity = this.kind === 'bomber' && attack ? 0.7 + 1.6 * (0.5 + 0.5 * Math.sin(time * 22)) : 1;
    const rig = OWN_RIG[this.id];
    if (rig === 'crawler') this.crawl(time, w, attack);
    else if (rig === 'mine') this.scuttle(time, w, attack);
    else this.walk(dt, time, speed, w, attack);
    for (const side of ['L', 'R']) {
      const b = this.bones.get(`brace${side}`), lower = this.bones.get(`braceFoot${side}`), s = side === 'L' ? -1 : 1;
      if (b) b.rotation.set(1.9 * (1 - this.brace), 0, s * -0.3 * (1 - this.brace));
      if (lower) lower.rotation.set(-2.2 * (1 - this.brace), 0, 0);
    }
    return speed;
  }

  private walk(dt: number, time: number, speed: number, w: number, attack: boolean) {
    const p = this.pivots, stats = TYPES[this.kind], blob = stats.kind === 'blob', s = Math.sin(this.phase), c = Math.cos(this.phase);
    p.hips!.position.y = (blob ? 0.5 : 0.86) + Math.abs(c) * 0.07 * w;
    p.torso!.rotation.set(blob ? 0 : 0.085 * w + (1 - w) * 0.017 * Math.sin(time * 2.6), 0, blob ? 0 : c * w * 0.032);
    p.thighL!.rotation.set(0.9 * s * w, 0, 0); p.thighR!.rotation.set(-0.9 * s * w, 0, 0);
    p.shinL!.rotation.set(Math.max(0, c) * 1.1 * w, 0, 0); p.shinR!.rotation.set(Math.max(0, -c) * 1.1 * w, 0, 0);
    if (!blob) {
      const body = { pos: V(), vel: new THREE.Vector3(0, 0, speed), onGround: true };
      p.torso!.rotation.x += this.stride.pose(p as never, body as never, 0, this.phase, dt, undefined, false, false, stats.scale);
    }
    p.upperL!.rotation.set(-0.75 * s * w, 0, -0.08); p.upperR!.rotation.set(0.75 * s * w, 0, 0.08);
    p.foreL!.rotation.set(-0.2, 0, 0); p.foreR!.rotation.set(-0.2, 0, 0);
    p.head!.rotation.set(0, 0, s * 0.04 * w);
    let melee: number | null = null;
    if (blob) {
      p.upperL!.rotation.x = -0.45 + s * 0.35 * w; p.upperR!.rotation.x = -0.45 - s * 0.35 * w;
      if (attack) p.torso!.rotation.z = Math.sin(time * 40) * 0.08;
    } else if (stats.weapon === 'blade') {
      // The lunge, over and over: wind up, strike, a breath.
      this.swing = attack ? (this.swing + dt) % 1.5 : 0;
      const left = 0.55 - this.swing;
      if (attack && left > 0) {
        const wind = Math.min(1, (0.55 - left) / 0.37), strike = left <= 0.18 ? 1 - left / 0.18 : 0;
        p.upperR!.rotation.set(-2.2 * wind + 3.7 * strike, 0, 0.7 * wind * (1 - strike));
        p.foreR!.rotation.x = -1.2 * wind * (1 - strike);
        p.torso!.rotation.x += -0.25 * wind + 0.8 * strike; p.torso!.rotation.y = 0.5 * wind - 1.1 * strike;
        melee = 1 - left / 0.55;
      }
    } else {
      p.upperR!.rotation.x += (-1.35 - p.upperR!.rotation.x) * this.aim;
      p.upperL!.rotation.x += (-1.2 - p.upperL!.rotation.x) * this.aim;
      p.upperL!.rotation.y = 0.6 * this.aim; p.torso!.rotation.y = -0.35 * this.aim;
      p.head!.rotation.y = 0.35 * this.aim;
    }
    const carry = blob ? 'none' : stats.weapon === 'blade' ? 'blade' : 'long';
    this.motion.update(dt, { speed, phase: this.phase, lateral: 0, aim: blob ? 0 : this.aim, carry, onGround: true, crouch: false, flinch: 0, melee, swingL: this.stride.swingL, swingR: this.stride.swingR });
    const q = new THREE.Quaternion();
    for (const [name, bone] of this.bones) {
      const pivot = this.pivots[name];
      if (pivot) { bone.quaternion.copy(pivot.quaternion); if (name === 'hips') bone.position.copy(pivot.position); } else bone.quaternion.identity();
      bone.quaternion.multiply(this.motion.delta(clips, name, q));
      if (this.motion.grounded && (name === 'footL' || name === 'footR')) {
        const plant = 1 - (name === 'footL' ? this.motion.swingL : this.motion.swingR);
        const shin = bone.parent!, thigh = shin.parent!;
        bone.quaternion.slerp(q.multiplyQuaternions(thigh.quaternion, shin.quaternion).invert(), plant);
      }
    }
    if (carry === 'long' && this.aim > 0.02 && this.socket.parent) this.reach();
  }

  /** The left hand onto the gun: the game's two-bone reach (render/operators.ts `#reach`). */
  private reach() {
    const upper = this.bones.get('upperL')!, fore = this.bones.get('foreL')!, hold = HOLDS[TYPES[this.kind].weapon as keyof typeof HOLDS];
    this.root.updateMatrixWorld(true);
    const shoulder = upper.getWorldPosition(V()), k = this.root.scale.x, a = 0.3 * k, b = 0.29 * k, reach = (a + b) * 0.98;
    const grip = this.socket.localToWorld(new THREE.Vector3(...hold[0])), target = this.socket.localToWorld(new THREE.Vector3(...hold[1]));
    if (target.distanceTo(shoulder) > reach) {
      const along = V().subVectors(target, grip), from = V().subVectors(grip, shoulder);
      const qa = along.lengthSq(), qb = 2 * from.dot(along), qc = from.lengthSq() - reach * reach, disc = qb * qb - 4 * qa * qc;
      target.copy(grip).addScaledVector(along, disc < 0 ? 0 : THREE.MathUtils.clamp((-qb + Math.sqrt(disc)) / (2 * qa), 0, 1));
    }
    const to = V().subVectors(target, shoulder), d = THREE.MathUtils.clamp(to.length(), 1e-3, a + b - 1e-3);
    to.normalize();
    const pole = new THREE.Vector3(-0.5, -1, -0.2).normalize();
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    const elbow = shoulder.clone().addScaledVector(to, a * cos).addScaledVector(pole, a * sin), hand = shoulder.clone().addScaledVector(to, d);
    aimBone(upper, V().subVectors(elbow, shoulder).normalize(), this.aim);
    upper.updateMatrixWorld(true);
    aimBone(fore, V().subVectors(hand, fore.getWorldPosition(V())).normalize(), this.aim);
  }

  /** Four long limbs, diagonal pairs together; the attack rears up and slashes. */
  private crawl(time: number, w: number, attack: boolean) {
    const b = (n: string) => this.bones.get(n)!, s = Math.sin(this.phase), c = Math.cos(this.phase);
    this.swing = attack ? (this.swing + 1 / 60) % 1.5 : 0;
    const t = this.swing, wind = attack ? THREE.MathUtils.smoothstep(t, 0, 0.45) * (1 - THREE.MathUtils.smoothstep(t, 0.95, 1.4)) : 0;
    const strike = attack ? THREE.MathUtils.smoothstep(t, 0.45, 0.62) * (1 - THREE.MathUtils.smoothstep(t, 0.95, 1.4)) : 0;
    const breath = Math.sin(time * 2.1) * (1 - w);
    b('hips').position.y = this.rest.get('hips')!.y + 0.012 * breath + Math.abs(s) * 0.045 * w - 0.05 * wind;
    b('hips').rotation.set(-0.42 * wind, 0.10 * c * w, 0.05 * s * w);
    b('torso').rotation.set(-0.32 * wind + 0.3 * strike, -0.16 * c * w, -0.06 * s * w);
    b('head').rotation.set(0.35 * wind - 0.1 * strike + 0.03 * breath, 0.12 * Math.sin(time * 1.3) * (1 - w), 0.18 * Math.sin(time * 0.9));
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      const lift = Math.max(0, c * sign), back = Math.max(0, -c * sign);
      b(`upper${side}`).rotation.set(0.5 * s * sign * w - 1.5 * wind + 1.9 * strike, 0, 0);
      b(`fore${side}`).rotation.set(-0.55 * lift * w - 0.7 * wind * (1 - strike), 0, 0);
      b(`thigh${side}`).rotation.set(-0.5 * s * sign * w + 0.42 * wind, 0, 0);
      b(`shin${side}`).rotation.set(0.5 * back * w, 0, 0);
    }
  }

  /** Four legs in diagonal pairs under a hanging mine. */
  private scuttle(time: number, w: number, attack: boolean) {
    const b = (n: string) => this.bones.get(n)!, s = Math.sin(this.phase), c = Math.cos(this.phase);
    b('hips').position.y = this.rest.get('hips')!.y + Math.abs(s) * 0.03 * w + 0.006 * Math.sin(time * 2) - (attack ? 0.06 : 0);
    b('torso').rotation.set(0.05 * c * w, 0, attack ? Math.sin(time * 40) * 0.05 : 0.05 * s * w);
    for (const [name, sx, sz] of [['FL', -1, 1], ['FR', 1, 1], ['BL', -1, -1], ['BR', 1, -1]] as const) {
      const turn = (sx * sz > 0 ? 1 : -1), lift = Math.max(0, c * turn);
      b(`leg${name}`).rotation.set(0, 0.42 * s * turn * w * sx * -1, sx * (0.32 * lift * w - (attack ? 0.08 : 0)));
      b(`shank${name}`).rotation.set(0, 0, sx * -0.25 * lift * w);
    }
  }
}

function aimBone(bone: THREE.Object3D, dir: THREE.Vector3, weight: number) {
  const world = bone.getWorldQuaternion(new THREE.Quaternion()), was = bone.quaternion.clone();
  world.premultiply(new THREE.Quaternion().setFromUnitVectors(down.clone().applyQuaternion(world), dir));
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  bone.quaternion.copy(was.slerp(bone.quaternion, Math.min(1, weight)));
}

// ---------------------------------------------------------------- stage

type Pose = 'stand' | 'walk' | 'attack';
const state = { kind: 'grunt' as Kind, pose: 'stand' as Pose, light: 'day', look: 'full', range: 'near', yaw: 0.5, pitch: 0.12, zoom: 1, spin: true };
let clips: ClipLibrary;
const actors = new Map<string, Actor>();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 0.75, 0.1, 200);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xfff1dc, 3.4), rim = new THREE.DirectionalLight(0xbfd4ff, 1.2), sky = new THREE.HemisphereLight(0xcfe0f2, 0x6b6258, 0.9);
sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 3.2, bottom: -2.4, near: 1, far: 16 });
rim.position.set(4, 3, -5);
scene.add(sun, rim, sky);
const tile = document.createElement('canvas'); tile.width = tile.height = 256;
{ const g = tile.getContext('2d')!; g.fillStyle = '#8b9298'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#7a8188'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); }
const ground = new THREE.CanvasTexture(tile); ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.repeat.set(80, 80); ground.colorSpace = THREE.SRGBColorSpace; ground.anisotropy = 16;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const flat = new THREE.MeshBasicMaterial({ color: 0x0b0d0f });

function mood() {
  const night = state.light === 'night', shape = state.look === 'shape';
  const back = new THREE.Color(shape ? 0xc4cbd0 : night ? 0x10151c : 0x97a3ad);
  scene.background = back; scene.fog = new THREE.Fog(back, 14, state.range === 'far' ? 70 : 26);
  sun.intensity = night ? 0.28 : 3.4; sun.color.set(night ? 0x9fb8e6 : 0xfff1dc);
  sky.intensity = night ? 0.16 : 0.9; rim.intensity = night ? 0.9 : 1.2; scene.environmentIntensity = night ? 0.1 : 0.45;
  scene.overrideMaterial = null; floor.visible = !shape; renderer.toneMappingExposure = 1;
}

// ---------------------------------------------------------------- page

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const store = { get(): Record<string, string> { try { return JSON.parse(localStorage.getItem('enemy-picks') ?? '{}'); } catch { return {}; } }, set(v: Record<string, string>) { try { localStorage.setItem('enemy-picks', JSON.stringify(v)); } catch { /* A private window keeps them for this visit only. */ } } };
const picks = store.get();
const GROUPS: [keyof typeof state, [string, string][]][] = [
  ['pose', [['stand', 'Stand'], ['walk', 'Walk'], ['attack', 'Attack']]], ['light', [['day', 'Day'], ['night', 'Night']]],
  ['look', [['full', 'Full'], ['shape', 'Outline']]], ['range', [['near', 'Close'], ['far', '30 m away']]],
];
const views = new Map<Version, HTMLCanvasElement>();

function controls() {
  $('nav').innerHTML = ''; $('#tools').innerHTML = '';
  for (const kind of KINDS) {
    const b = document.createElement('button');
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(kind === state.kind));
    b.textContent = concepts[kind].name;
    if (picks[kind]) b.insertAdjacentHTML('beforeend', `<span class="tick">${picks[kind]!.toUpperCase()}</span>`);
    b.onclick = () => { state.kind = kind; state.zoom = 1; page(); };
    $('nav').append(b);
  }
  for (const [key, options] of GROUPS) {
    const g = document.createElement('div'); g.className = 'group'; g.setAttribute('role', 'group');
    for (const [value, label] of options) {
      const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', String(state[key] === value));
      b.onclick = () => { (state as Record<string, unknown>)[key] = value; mood(); controls(); };
      g.append(b);
    }
    $('#tools').append(g);
  }
  const spin = document.createElement('button'); spin.textContent = 'Turn slowly'; spin.setAttribute('aria-pressed', String(state.spin));
  spin.onclick = () => { state.spin = !state.spin; controls(); }; $('#tools').append(spin);
  const n = KINDS.filter(k => picks[k]).length;
  $('#count').textContent = `${n} of ${KINDS.length} picked`;
}

function page() {
  const sheet = concepts[state.kind];
  $('#name').textContent = sheet.name; $('#does').textContent = sheet.does;
  $('#cards').innerHTML = ''; views.clear();
  for (const v of VERSIONS) {
    const info = v === 'today' ? null : sheet[v], card = document.createElement('article');
    card.className = `card${picks[state.kind] === v ? ' picked' : ''}`;
    const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${sheet.name}: ${info?.title ?? 'today'}`);
    const body = document.createElement('div'); body.className = 'body';
    body.innerHTML = info
      ? `<span class="style">${v.toUpperCase()} · ${info.style}</span><h2>${info.title}</h2><p class="about">${info.about}</p>${info.rig === 'new' ? '<p class="note">Also needs its own animations, so it takes longer to add to the game.</p>' : ''}`
      : `<span class="style">In the game now</span><h2>Today</h2><p class="about">${sheet.today}</p>`;
    if (info) {
      const b = document.createElement('button'); b.className = 'pick'; b.textContent = picks[state.kind] === v ? 'Picked' : `Pick ${v.toUpperCase()}`;
      b.onclick = () => { if (picks[state.kind] === v) delete picks[state.kind]; else picks[state.kind] = v; store.set(picks); const y = scrollY; page(); scrollTo(0, y); };
      body.append(b);
    }
    card.append(canvas, body); $('#cards').append(card); views.set(v, canvas);
    let last: number | null = null, lastY = 0;
    canvas.onpointerdown = e => { last = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); state.spin = false; controls(); };
    canvas.onpointermove = e => { if (last === null) return; state.yaw -= (e.clientX - last) * 0.01; state.pitch = THREE.MathUtils.clamp(state.pitch + (e.clientY - lastY) * 0.005, -0.05, 1.1); last = e.clientX; lastY = e.clientY; };
    canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
    canvas.addEventListener('wheel', e => { e.preventDefault(); state.zoom = THREE.MathUtils.clamp(state.zoom * Math.exp(-e.deltaY * 0.0015), 0.7, 4); }, { passive: false });
  }
  controls();
}
$('#copy').onclick = async () => {
  const text = [...KINDS.map(k => `${concepts[k].name}: ${picks[k] ? `${picks[k]!.toUpperCase()} (${concepts[k][picks[k] as 'a'].title})` : 'not picked yet'}`), $<HTMLInputElement>('#note').value && `Notes: ${$<HTMLInputElement>('#note').value}`].filter(Boolean).join('\n');
  try { await navigator.clipboard.writeText(text); $('#copy').textContent = 'Copied'; } catch { prompt('Copy your picks:', text); }
  setTimeout(() => { $('#copy').textContent = 'Copy my picks'; }, 1600);
};

/** The tallest an enemy's four versions stand, in metres, and how wide; every card frames the same size. */
const frame: Record<Kind, [number, number]> = { grunt: [2.05, 0.95], rusher: [1.95, 0.9], heavy: [2.45, 1.15], sniper: [2.36, 1.0], bomber: [1.5, 0.68] };

function draw(v: Version) {
  const canvas = views.get(v)!, box = canvas.getBoundingClientRect();
  if (!box.width || box.bottom < 0 || box.top > innerHeight) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const [tall] = frame[state.kind], far = state.range === 'far';
  camera.aspect = w / h;
  // 30 m: as many pixels tall as in play (the game's 82° view on a 1080-line screen), times the zoom.
  const fit = far ? (30 * 2 * Math.tan(41 * Math.PI / 180)) * (box.height / 1080) : Math.max(tall * 1.16, tall * 0.86 / camera.aspect);
  const span = fit / state.zoom, dist = span / (2 * Math.tan(camera.fov * Math.PI / 360));
  // Zooming in closes on the face.
  const middle = tall * (far ? 0.45 : 0.485), face = far ? 0 : THREE.MathUtils.smoothstep(state.zoom, 1.05, 2.2);
  const y = middle + ((actors.get(`${state.kind}-${v}`)?.face ?? middle) - middle) * face;
  const ahead = (actors.get(`${state.kind}-${v}`)?.ahead ?? 0) * face;
  camera.position.set(Math.sin(state.yaw) * Math.cos(state.pitch) * dist, y + Math.sin(state.pitch) * dist, ahead + Math.cos(state.yaw) * Math.cos(state.pitch) * dist);
  camera.lookAt(0, y, ahead);
  camera.far = dist + 60; camera.near = far ? 1 : Math.max(0.05, dist - 6); camera.updateProjectionMatrix();
  if (scene.fog) { (scene.fog as THREE.Fog).near = dist + 5; (scene.fog as THREE.Fog).far = dist + 30; }
  for (const [id, a] of actors) {
    a.root.visible = id === `${state.kind}-${v}`;
  }
  const actor = actors.get(`${state.kind}-${v}`);
  const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  if (state.look === 'shape') actor?.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { swapped.push([m, m.material]); m.material = flat; } });
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
  renderer.render(scene, camera);
  for (const [m, material] of swapped) m.material = material;
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
}

let then = performance.now(), clock = 0;
function tick(dt: number) {
  clock += dt;
  if (state.spin) state.yaw += dt * 0.45;
  let pace = 0;
  for (const v of VERSIONS) pace = actors.get(`${state.kind}-${v}`)?.update(dt, clock, state.pose) ?? pace;
  ground.offset.y = (ground.offset.y + pace * dt) % 1;
  for (const v of VERSIONS) draw(v);
}

async function main() {
  const [today, props] = await Promise.all([load('today.glb'), load('props.glb')]);
  clips = new ClipLibrary(today!.animations, new Set());
  const sets = new Map<string, THREE.Material>();
  for (const set of ['operator', 'kit', 'machine', 'mp5', 'shotgun', 'sniper', 'sword']) sets.set(set, surface(await picture(`${set}-albedo.webp`, true), await picture(`${set}-normal.webp`, false), await picture(`${set}-orm.webp`, false), ['operator', 'kit', 'machine'].includes(set)));
  const dress = (o: THREE.Object3D) => { o.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh) m.material = sets.get((m.material as THREE.Material).name) ?? concept((m.material as THREE.Material).name); }); return o; };
  const prop = (kind: Kind) => { const o = props!.scene.getObjectByName(`prop__${TYPES[kind].weapon}`); if (!o) return null; const c = dress(clone(o)); c.traverse(n => { n.castShadow = true; }); return c; };
  for (const kind of KINDS) {
    const now = today!.scene.getObjectByName(kind);
    if (now) actors.set(`${kind}-today`, new Actor(kind, `${kind}-today`, dress(now), prop(kind)));
    for (const v of ['a', 'b', 'c']) {
      const made = await load(`${kind}-${v}.glb`);
      if (made) actors.set(`${kind}-${v}`, new Actor(kind, `${kind}-${v}`, dress(made.scene), prop(kind)));
    }
  }
  for (const a of actors.values()) scene.add(a.root);
  const asked = new URLSearchParams(location.hash.slice(1));
  for (const [k, v] of asked) if (k in state) (state as Record<string, unknown>)[k] = typeof (state as Record<string, unknown>)[k] === 'number' ? Number(v) : v === 'false' ? false : v;
  mood(); page();
  Object.assign(window, { viewer: { state, tick, mood, page, meta, actors } });
  if (asked.has('still')) { for (let i = 0; i < (Number(asked.get('still')) > 1 ? Number(asked.get('still')) : 40); i++) tick(1 / 60); document.body.dataset.ready = '1'; return; }
  renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - then) / 1000); then = t; tick(Math.max(0, dt)); });
  document.body.dataset.ready = '1';
}
main().catch(e => { document.querySelector('main')!.insertAdjacentHTML('afterbegin', `<p role="alert">The models could not be shown: ${String(e)}</p>`); throw e; });
