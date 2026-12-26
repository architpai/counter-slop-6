// The playable characters to choose from, beside today's player, moving as players.ts moves a remote player.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ClipLibrary, OperatorMotion } from '../../../src/engine/render/operator-motion';
import { TONE, TONE_HEX } from '../../../src/engine/render/palette';
import { Stride, strideRate } from '../../../src/engine/render/stride';
import { TEAM, surface, concept } from './surfaces';
import { FIST, HOLDS, V, load, picture, reach } from './shared';

interface Version { title: string; line: string; about: string }
interface Hero { name: string; world: string; rival: string; versions: Record<string, Version> }
const { concepts, meta } = JSON.parse(document.getElementById('concepts')!.textContent!) as { concepts: Record<string, Hero>; meta: Record<string, { triangles: number }> };
/** Every model on the page by its file: a hero's first version (`player-`), then the second round (`hero-`, a letter each). */
const HEROES = Object.entries(concepts), ALL = HEROES.flatMap(([id, hero]) => [`player-${id}`, ...Object.keys(hero.versions).map(v => `hero-${id}${v}`)]);
const titleOf = (file: string) => { const id = file.slice(5, -1); return `${concepts[id]!.name} ${file.at(-1)} (${concepts[id]!.versions[file.at(-1)!]!.title})`; };

type Pose = 'stand' | 'run' | 'aim' | 'crouch' | 'slide' | 'sword';
type Gun = 'r4c' | 'pistol' | 'blade';
const state = { pose: 'stand' as Pose, gun: 'r4c' as Gun, light: 'day', team: 'blue', look: 'full', range: 'body', yaw: 0.45, pitch: 0.08, zoom: 1, spin: false };

// ---------------------------------------------------------------- figures

const PIVOTS = ['hips', 'torso', 'head', 'shoulderL', 'shoulderR', 'upperL', 'upperR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'];
let clips: ClipLibrary, props: GLTF;
const sets = new Map<string, THREE.Material>();
const dress = (o: THREE.Object3D) => { o.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh) { const name = (m.material as THREE.Material).name; m.material = sets.get(name) ?? concept(name); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); return o; };

class Figure {
  readonly root = new THREE.Group();
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly pivots: Record<string, THREE.Object3D> = {};
  private readonly motion = new OperatorMotion('humanoid');
  private readonly stride = new Stride();
  private readonly socket = new THREE.Group();
  private readonly guns = new Map<Gun, THREE.Object3D>();
  private phase = 0; private walk = 0; private swing = 0;

  constructor(model: THREE.Object3D) {
    this.root.add(model);
    model.traverse(n => { if ((n as THREE.Bone).isBone) this.bones.set(n.name.replace(/^[^_]*__/, ''), n); });
    for (const name of PIVOTS) { const p = this.pivots[name] = new THREE.Object3D(), b = this.bones.get(name); if (b) p.position.copy(b.position); }
    for (const gun of ['r4c', 'pistol', 'blade'] as const) {
      const source = props.scene.getObjectByName(`prop__${gun}`);
      if (source) { const o = dress(clone(source)); this.guns.set(gun, o); this.socket.add(o); }
    }
    this.socket.rotation.x = Math.PI / 2; this.socket.scale.setScalar(0.8);
    this.bones.get('foreR')!.add(this.socket);
  }

  /** The bones a character adds, moved by what they are called, as the enemies' are (viewer.ts `extras`). */
  private loose(name: string, b: THREE.Object3D, time: number, w: number, i: number): boolean {
    if (name === 'swayC') b.rotation.set(0.05 + 0.04 * Math.sin(time * 1.7) + 0.55 * w + 0.08 * w * Math.sin(this.phase * 2), 0, 0.04 * Math.sin(time * 1.3) * (1 + w));
    else if (name === 'swayF') { b.rotation.set(-0.25 * w, 0, 0.12 * Math.sin(time * 7)); b.scale.set(1, 1 + 0.18 * Math.sin(time * 11) + 0.1 * Math.sin(time * 17), 1); }
    else if (name.startsWith('sway')) b.rotation.set(0.10 * Math.sin(time * 2.1 + i) + 0.45 * w, 0.14 * Math.sin(time * 1.6 + i), 0.08 * Math.sin(time * 1.5 + i * 2.3));
    else if (name.startsWith('spin')) b.rotation[name.at(4)!.toLowerCase() as 'x' | 'y' | 'z'] = time * 6 * (name.endsWith('B') ? -1 : 1);
    else if (name === 'jaw') b.rotation.x = 0.05 + 0.05 * Math.sin(time * 1.7);
    else return false;
    return true;
  }

  /** players.ts `_pose`, on the same inputs a remote player sends. */
  update(dt: number, time: number): number {
    const pose = state.pose, gun: Gun = pose === 'sword' ? 'blade' : state.gun, blade = gun === 'blade';
    for (const [name, o] of this.guns) o.visible = name === gun;
    const grip = new THREE.Vector3(...HOLDS[gun][0]).multiplyScalar(0.8);
    this.socket.position.copy(FIST).sub(grip.applyEuler(this.socket.rotation));
    const crouching = pose === 'crouch', sliding = pose === 'slide';
    const speed = pose === 'run' ? 6.2 : sliding ? 7 : crouching && Math.sin(time * 0.7) > 0 ? 1.8 : 0;
    const damp = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-k * dt));
    this.walk = damp(this.walk, Math.min(1, speed / 4), 10);
    this.phase += dt * strideRate(speed);
    const p = this.pivots, s = Math.sin(this.phase), c = Math.cos(this.phase), w = this.walk;
    const landing = this.stride.pose(p as never, { pos: V(), vel: new THREE.Vector3(0, 0, speed), onGround: true } as never, 0, this.phase, dt, undefined, crouching, sliding);
    // Standing shows the character: the gun down at the side, as nobody in a match stands but as a menu would.
    const aim = blade || pose === 'stand' ? 0 : pose === 'aim' ? 1 : speed > 6.5 ? 0.8 : 0.95, look = pose === 'aim' ? 0.55 * Math.sin(time * 0.8) : 0;
    this.swing = pose === 'sword' ? (this.swing + dt) % 1.4 : 0;
    const swing = blade && this.swing > 1 ? (this.swing - 1) / 0.4 : null;
    if (swing !== null) {
      p.upperR!.rotation.set(-1.5, 0, -1.2 + 2.2 * swing); p.foreR!.rotation.x = -0.3 - 0.4 * Math.sin(swing * Math.PI);
      p.upperL!.rotation.set(-1.2, 0, -0.6 + 1.4 * swing); p.foreL!.rotation.x = -0.6;
    } else if (blade) {
      p.upperR!.rotation.set(-0.9 - s * 0.6 * w, 0, -0.3); p.foreR!.rotation.x = -1;
      p.upperL!.rotation.set(s * 0.8 * w, 0, 0); p.foreL!.rotation.x = -0.5;
    } else if (pose === 'stand') {
      p.upperR!.rotation.set(0, 0, 0.08); p.foreR!.rotation.x = -0.2; p.upperL!.rotation.set(0, 0, -0.08); p.foreL!.rotation.x = -0.2;
    } else {
      p.upperR!.rotation.set((-1.35 - look * 0.85) * aim - s * 0.6 * w * (1 - aim), 0, -0.2 * (1 - aim)); p.foreR!.rotation.x = -0.2;
      p.upperL!.rotation.set((-1.25 - look * 0.85) * aim + s * 0.6 * w * (1 - aim), 0.55 * aim, 0); p.foreL!.rotation.x = -0.45;
    }
    p.torso!.rotation.set(0.13 * w + (sliding ? -0.45 : 0) + (crouching ? 0.25 : 0) + Math.sin(time * 2.4) * (1 - w) * 0.015 + landing, -0.3 * aim + s * 0.07 * w, c * 0.028 * w);
    p.head!.rotation.x = -look * 0.7;
    this.motion.update(dt, { speed, phase: this.phase, lateral: 0, aim, carry: blade ? 'blade' : gun === 'pistol' ? 'pistol' : 'long', onGround: true, crouch: crouching || sliding, flinch: 0, melee: swing, swingL: this.stride.swingL, swingR: this.stride.swingR });
    const q = new THREE.Quaternion();
    let i = 0;
    for (const [name, bone] of this.bones) {
      i++;
      if (!p[name] && this.loose(name, bone, time, w, i)) continue;
      const pivot = p[name];
      if (pivot) { bone.quaternion.copy(pivot.quaternion); if (name === 'hips') bone.position.copy(pivot.position); } else bone.quaternion.identity();
      bone.quaternion.multiply(this.motion.delta(clips, name, q));
      if (this.motion.grounded && (name === 'footL' || name === 'footR')) {
        const plant = 1 - (name === 'footL' ? this.motion.swingL : this.motion.swingR), shin = bone.parent!, thigh = shin.parent!;
        bone.quaternion.slerp(q.multiplyQuaternions(thigh.quaternion, shin.quaternion).invert(), plant);
      }
    }
    if (!blade && aim > 0.02) reach(this.root, this.bones.get('upperL')!, this.bones.get('foreL')!, this.socket, HOLDS[gun], aim);
    return speed;
  }
}

// ---------------------------------------------------------------- stage

const figures = new Map<string, Figure>();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 0.75, 0.1, 200);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xfff1dc, 3.4), rim = new THREE.DirectionalLight(0xbfd4ff, 1.2), sky = new THREE.HemisphereLight(0xcfe0f2, 0x6b6258, 0.9);
sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.008; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 2.2, bottom: -1.5, near: 1, far: 16 });
rim.position.set(4, 3, -5); scene.add(sun, rim, sky);
const tile = document.createElement('canvas'); tile.width = tile.height = 256;
{ const g = tile.getContext('2d')!; g.fillStyle = '#8b9298'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#7a8188'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); }
const ground = new THREE.CanvasTexture(tile); ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.repeat.set(80, 80); ground.colorSpace = THREE.SRGBColorSpace; ground.anisotropy = 16;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const flat = new THREE.MeshBasicMaterial({ color: 0x0b0d0f });

// The glow the game's own bloom gives a light (render/postfx.ts), so eyes and flames look as they will in play: the lights
// alone are drawn and blurred, then laid over the picture (white armour in the sun must not glow).
const target = () => new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 });
const lights = new EffectComposer(renderer, target()), composer = new EffectComposer(renderer, target());
lights.renderToScreen = false; lights.addPass(new RenderPass(scene, camera)); lights.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, glow: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'uniform sampler2D tDiffuse, glow; varying vec2 vUv; void main() { gl_FragColor = texture2D( tDiffuse, vUv ) + 0.5 * vec4( texture2D( glow, vUv ).rgb, 0.0 ); }' })));
composer.addPass(new OutputPass());
const dark = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }), black = new THREE.Color(0x000000);
function drawGlowing(figure: THREE.Object3D) {
  const hidden: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], back = scene.background, fog = scene.fog;
  for (const root of [figure, floor]) root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !/^c-(team)?(glow|hot)$/.test((m.material as THREE.Material).name)) { hidden.push([m, m.material]); m.material = dark; } });
  scene.background = black; scene.fog = null; renderer.shadowMap.autoUpdate = false;
  lights.render();
  scene.background = back; scene.fog = fog; renderer.shadowMap.autoUpdate = true;
  for (const [m, material] of hidden) m.material = material;
  (composer.passes[1] as ShaderPass).uniforms.glow!.value = lights.readBuffer.texture;
  composer.render();
}

function mood() {
  const night = state.light === 'night', shape = state.look === 'shape', back = new THREE.Color(shape ? 0xc4cbd0 : night ? 0x10151c : 0x97a3ad);
  scene.background = back; scene.fog = new THREE.Fog(back, 14, 26);
  sun.intensity = night ? 0.28 : 3.4; sun.color.set(night ? 0x9fb8e6 : 0xfff1dc);
  sky.intensity = night ? 0.16 : 0.9; rim.intensity = night ? 0.9 : 1.2; scene.environmentIntensity = night ? 0.1 : 0.45;
  floor.visible = !shape;
  // Exactly the two tones a remote player is given (players.ts `setTeam`).
  TEAM.value.set(TONE_HEX[state.team === 'red' ? TONE.HOSTILE : TONE.PRIMARY]!);
}

// ---------------------------------------------------------------- page

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const KEY = 'player-picks-3';
const picks = new Set<string>((() => { try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]).filter(n => ALL.includes(n)); } catch { return []; } })());
/** The picks, kept in this browser and sent to the server this page came from (serve.mjs), so nobody has to paste them. */
function save(changed = true) {
  if (changed) try { localStorage.setItem(KEY, JSON.stringify([...picks])); } catch { /* A private window keeps them for this visit only. */ }
  if (location.protocol.startsWith('http')) void fetch('/concept-picks', { method: 'POST', body: JSON.stringify({ page: 'players', from: location.origin, picks: [...picks], note: $<HTMLInputElement>('#note').value }) }).catch(() => { /* Copying still works. */ });
}
const GROUPS: [keyof typeof state, [string, string][]][] = [
  ['range', [['body', 'Whole body'], ['face', 'Face'], ['far', '30 m away']]],
  ['pose', [['stand', 'Stand'], ['run', 'Run'], ['aim', 'Aim'], ['crouch', 'Crouch'], ['slide', 'Slide'], ['sword', 'Sword']]],
  ['gun', [['r4c', 'Rifle'], ['pistol', 'Pistol']]], ['team', [['blue', 'Blue team'], ['red', 'Red team']]],
  ['light', [['day', 'Day'], ['night', 'Night']]], ['look', [['full', 'Full'], ['shape', 'Outline']]],
];
const views = new Map<string, HTMLCanvasElement>(), footer = $('footer');

function controls() {
  $('#tools').innerHTML = '';
  for (const [key, options] of GROUPS) {
    const g = document.createElement('div'); g.className = 'group'; g.setAttribute('role', 'group');
    for (const [value, label] of options) {
      const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', String(state[key] === value));
      b.onclick = () => { (state as Record<string, unknown>)[key] = value; if (key === 'range') state.zoom = 1; mood(); controls(); };
      g.append(b);
    }
    $('#tools').append(g);
  }
  const spin = document.createElement('button'); spin.textContent = 'Turn slowly'; spin.setAttribute('aria-pressed', String(state.spin));
  spin.onclick = () => { state.spin = !state.spin; controls(); }; $('#tools').append(spin);
  $('#count').textContent = picks.size ? `${picks.size} picked` : 'None picked yet';
}

function page() {
  for (const [id, hero] of HEROES) {
    const section = document.createElement('section'), row = document.createElement('div');
    section.innerHTML = `<h2>${hero.name}</h2><p class="note">${hero.world} · rival of ${hero.rival}</p>`; row.className = 'cards'; section.append(row); $('#heroes').append(section);
    card(row, `player-${id}`, null);
    for (const [v, info] of Object.entries(hero.versions)) card(row, `hero-${id}${v}`, { ...info, letter: v, hero: hero.name });
  }
  controls();
}
function card(row: HTMLElement, name: string, info: (Version & { letter: string; hero: string }) | null) {
    const card = document.createElement('article'), canvas = document.createElement('canvas'), body = document.createElement('div');
    card.className = info ? 'card' : 'card before'; body.className = 'body';
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', info ? `${info.hero}: ${info.title}` : 'What you picked');
    body.innerHTML = info ? `<h3><span>${info.letter}</span> ${info.title}</h3><p class="line">“${info.line}”</p><p class="about">${info.about}</p>` : '<h3>What you picked</h3><p class="about">The first version, to compare with.</p>';
    if (info) {
      const b = document.createElement('button'); b.className = 'pick';
      const mark = () => { const on = picks.has(name); card.classList.toggle('picked', on); b.textContent = on ? 'Picked' : `Pick ${info.letter}`; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${on ? 'Picked' : 'Pick'}: ${info.hero} ${info.letter}`); };
      b.onclick = () => { if (!picks.delete(name)) picks.add(name); mark(); controls(); save(); };
      mark(); body.append(b);
    }
    card.append(canvas, body); row.append(card); views.set(name, canvas);
    let last: number | null = null, lastY = 0;
    canvas.onpointerdown = e => { last = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); if (state.spin) { state.spin = false; controls(); } };
    canvas.onpointermove = e => { if (last === null) return; state.yaw -= (e.clientX - last) * 0.01; state.pitch = THREE.MathUtils.clamp(state.pitch + (e.clientY - lastY) * 0.005, -0.3, 1.1); last = e.clientX; lastY = e.clientY; };
    canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
    canvas.addEventListener('wheel', e => { e.preventDefault(); state.zoom = THREE.MathUtils.clamp(state.zoom * Math.exp(-e.deltaY * 0.0015), 0.7, 5); }, { passive: false });
}
$('#note').onchange = () => save();
$('#copy').onclick = async () => {
  const note = $<HTMLInputElement>('#note').value, text = `Playable characters: ${[...picks].map(titleOf).join(', ') || 'none picked yet'}${note ? `\nNotes: ${note}` : ''}`;
  try { await navigator.clipboard.writeText(text); $('#copy').textContent = 'Copied'; } catch { prompt('Copy your picks:', text); }
  setTimeout(() => { $('#copy').textContent = 'Copy my picks'; }, 1600);
};

const TALL = 2.08, FACE = 1.71;
function draw(name: string) {
  const canvas = views.get(name)!, box = canvas.getBoundingClientRect(), figure = figures.get(name);
  if (!figure || !box.width) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  camera.aspect = w / h;
  const far = state.range === 'far', near = state.range === 'face';
  // 30 m: as many pixels tall as in play (the game's 82° view on a 1080-line screen), times the zoom.
  const fit = far ? 30 * 2 * Math.tan(41 * Math.PI / 180) * (box.height / 1080) : near ? 0.66 : TALL * 1.14;
  const span = fit / state.zoom, dist = span / (2 * Math.tan(camera.fov * Math.PI / 360));
  const close = near ? 1 : far ? 0 : THREE.MathUtils.smoothstep(state.zoom, 1.05, 2.4);
  const low = state.pose === 'crouch' ? 0.42 : state.pose === 'slide' ? 0.62 : 0, y = THREE.MathUtils.lerp(TALL * 0.49, FACE - low, close), ahead = near || close ? (state.pose === 'slide' ? -0.35 : 0) * close : 0;
  camera.position.set(Math.sin(state.yaw) * Math.cos(state.pitch) * dist, Math.max(0.04, y + Math.sin(state.pitch) * dist), ahead + Math.cos(state.yaw) * Math.cos(state.pitch) * dist);
  camera.lookAt(0, y, ahead);
  camera.far = dist + 60; camera.near = far ? 1 : Math.max(0.05, dist - 6); camera.updateProjectionMatrix();
  Object.assign(scene.fog as THREE.Fog, { near: dist + 6, far: dist + 34 });
  for (const [id, f] of figures) f.root.visible = id === name;
  const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  if (state.look === 'shape') figure.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { swapped.push([m, m.material]); m.material = flat; } });
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); composer.setSize(w, h); lights.setSize(w, h); }
  if (state.look === 'shape' || far) renderer.render(scene, camera); else drawGlowing(figure.root);
  for (const [m, material] of swapped) m.material = material;
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
}

let then = performance.now(), clock = 0;
function tick(dt: number) {
  clock += dt;
  if (state.spin) state.yaw += dt * 0.45;
  let speed = 0;
  for (const [name, f] of figures) if (shown(name) || dt < 0.001) speed = f.update(dt, clock);
  ground.offset.y = (ground.offset.y + speed * dt) % 1;
  // Ten figures or more on screen are too many for some machines every frame: as many cards a frame as keep it smooth, in turn.
  const seen = ALL.filter(shown);
  for (let i = 0; i < Math.min(budget, seen.length); i++) draw(seen[turn++ % seen.length]!);
}
const shown = (name: string) => { const box = views.get(name)?.getBoundingClientRect(); return !!box && figures.has(name) && box.width > 0 && box.bottom > 0 && box.top < innerHeight - footer.offsetHeight; };
let budget = ALL.length, turn = 0, slow = 0;
/** Fewer cards a frame after a few slow ones, more again after a long smooth run. */
function pace(ms: number) {
  slow = ms > 22 ? Math.max(0, slow) + 1 : Math.min(0, slow) - 1;
  if (slow >= 3 && budget > 2) { budget = Math.max(2, Math.floor(budget * 0.7)); slow = 0; } else if (slow <= -90 && budget < ALL.length) { budget++; slow = 0; }
}

async function main() {
  mood(); page();
  const asked = new URLSearchParams(location.hash.slice(1));
  for (const [k, v] of asked) if (k in state) (state as Record<string, unknown>)[k] = typeof (state as Record<string, unknown>)[k] === 'number' ? Number(v) : v === 'false' ? false : v === 'true' ? true : v;
  mood(); controls(); save(false);
  const [today, guns] = await Promise.all([load('today.glb'), load('props.glb')]) as [GLTF, GLTF];
  props = guns; clips = new ClipLibrary(today.animations, new Set());
  for (const set of ['operator', 'kit', 'r4c', 'pistol', 'sword']) sets.set(set, surface(await picture(`${set}-albedo.webp`, true), await picture(`${set}-normal.webp`, false), await picture(`${set}-orm.webp`, false), ['operator', 'kit'].includes(set)));
  await Promise.all(ALL.map(async name => {
    const model = (await load(`${name}.glb`))?.scene;
    if (!model) return;
    const figure = new Figure(dress(model)); figures.set(name, figure); scene.add(figure.root);
  }));
  // Not on the page: for its picture in the game's menu (player-portraits.mjs).
  const plain = today.scene.getObjectByName('player');
  if (plain) { const figure = new Figure(dress(plain)); figures.set('operator', figure); scene.add(figure.root); }
  Object.assign(window, { viewer: { state, tick, mood, controls, meta, figures, views, scene, floor, draw } });
  const still = Number(asked.get('still') ?? 0);
  if (still) { for (let i = 0; i < Math.max(40, still); i++) tick(1 / 60); }
  else renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - then) / 1000); pace(t - then); then = t; tick(Math.max(0, dt)); });
  document.body.dataset.ready = '1';
}
main().catch(e => { document.querySelector('main')!.insertAdjacentHTML('afterbegin', `<p role="alert">The characters could not be shown: ${String(e)}</p>`); throw e; });
