import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { HeroId } from '../heroes';
import { CHARACTER_GLOW } from './materials';
import { ClipLibrary, OperatorMotion, STILL } from './operator-motion';
import { FIST, OPERATOR_PROP_SCALE, PROP_HOLDS, heroGlb, operatorMapUrl, sway } from './operators';
import { TONE, TONE_HEX } from './palette';
import { ktx2Loader } from './textures';

/**
 * The menu's 3D look at a character (components/hud/CharacterStage.tsx): the model High and Ultra draw, standing with a
 * gun, to turn and zoom. It has a canvas and a renderer of its own, made when the page opens and freed when it closes;
 * the game behind it is not touched. Its light is a studio's, not the map's, so its material is its own too.
 */
export const STAGE_GLB = '/models/heroes/stage.glb';
export const STAGE_ZOOM = [0.7, 5] as const;
const REST = { yaw: 0.42, pitch: 0.05, zoom: 1 }, FOV = 24;
/** The lowest and highest look, radians: from the floor, and well over the head. */
const PITCH = [-0.04, 1.2] as const;

const clamp = THREE.MathUtils.clamp;
const up = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion();

/** 1 while only what glows is drawn (`Glow`). */
const lightsOnly = { value: 0 };

/**
 * The glow the game's bloom gives eyes, flames and visors (render/postfx.ts): the lights alone, small and blurred, added
 * over the picture. Added with no alpha, it also shines past the figure's edge onto the page behind the canvas.
 */
class Glow {
  readonly #targets = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true }));
  readonly #blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, step: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 step; varying vec2 vUv;
void main() { vec3 sum = vec3( 0.0 ); float total = 0.0; for ( int i = -9; i <= 9; i++ ) { float w = exp( - float( i * i ) / 26.0 ); sum += w * texture2D( map, vUv + step * float( i ) ).rgb; total += w; } gl_FragColor = vec4( sum / total, 0.0 ); }` });
  readonly #add = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { map: { value: null } },
    vertexShader: this.#blur.vertexShader, fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { vec3 light = texture2D( map, vUv ).rgb * 0.5; gl_FragColor = vec4( light / ( 1.0 + light ), 0.0 ); }' });
  readonly #quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#blur);
  readonly #screen = new THREE.Scene().add(this.#quad);
  readonly #camera = new THREE.Camera();

  constructor() { this.#quad.frustumCulled = false; }

  size(width: number, height: number): void {
    for (const target of this.#targets) target.setSize(Math.max(1, Math.round(width / 3)), Math.max(1, Math.round(height / 3)));
  }

  draw(three: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, floor: THREE.Object3D): void {
    const [lights, across, both] = this.#targets as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget], { map, step } = this.#blur.uniforms;
    lightsOnly.value = 1; floor.visible = false; three.shadowMap.autoUpdate = false;
    three.setRenderTarget(lights); three.render(scene, camera);
    lightsOnly.value = 0; floor.visible = true; three.shadowMap.autoUpdate = true;
    this.#quad.material = this.#blur;
    // A share of the height, so it looks the same at any size.
    const reach = lights.height * 0.0036;
    map!.value = lights.texture; (step!.value as THREE.Vector2).set(reach / lights.width, 0);
    three.setRenderTarget(across); three.render(this.#screen, this.#camera);
    map!.value = across.texture; (step!.value as THREE.Vector2).set(0, reach / lights.height);
    three.setRenderTarget(both); three.render(this.#screen, this.#camera);
    three.setRenderTarget(null);
    this.#quad.material = this.#add; this.#add.uniforms.map!.value = both.texture;
    three.autoClear = false; three.render(this.#screen, this.#camera); three.autoClear = true;
  }

  dispose(): void {
    for (const target of this.#targets) target.dispose();
    this.#blur.dispose(); this.#add.dispose(); this.#quad.geometry.dispose();
  }
}

/** The set's maps times the vertex colours, the team's parts in its colour and light, as render/materials.ts `operatorShader` has them. */
function material(set: string, painted: boolean, metalness: number): THREE.MeshStandardMaterial {
  const made = new THREE.MeshStandardMaterial({ vertexColors: painted, roughness: 1, metalness, aoMapIntensity: 0.6 });
  made.name = set;
  made.onBeforeCompile = shader => {
    shader.uniforms.lightsOnly = lightsOnly;
    if (!painted) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lightsOnly;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif ( lightsOnly > 0.5 ) gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );');
      return;
    }
    shader.uniforms.markColor = { value: new THREE.Color(TONE_HEX[TONE.PRIMARY]) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx;\nvarying float vFx;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 markColor;\nuniform float lightsOnly;\nvarying float vFx;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif ( lightsOnly > 0.5 ) gl_FragColor = vec4( vFx >= 0.5 || ( vFx < -0.25 && vFx > -0.5 ) ? totalEmissiveRadiance : vec3( 0.0 ), 1.0 );')
      .replace('#include <color_fragment>', `#include <color_fragment>
if ( vFx < -0.5 ) diffuseColor.rgb *= ( markColor + ( 1.0 - markColor ) * ( vFx > -0.8 ? 0.5 : 0.0 ) * vec3( 0.3, 1.0, 0.3 ) ) / max( vColor.rgb, vec3( 1e-3 ) );
else if ( vFx < -0.05 ) diffuseColor.rgb *= vFx < -0.25 ? vec3( 0.08 ) : markColor + ( 1.0 - markColor ) * ( vFx < -0.15 ? 0.2 : 0.0 ) * vec3( 0.3, 1.0, 0.3 );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float facing = saturate( dot( normal, normalize( vViewPosition ) ) );
totalEmissiveRadiance += diffuseColor.rgb * max( vFx, 0.0 ) * ( vFx < 0.5 ? mix( 0.3, 1.0, facing * facing ) : 1.0 ) * ${CHARACTER_GLOW.toFixed(1)};
if ( vFx < -0.25 && vFx > -0.5 ) totalEmissiveRadiance += vColor.rgb * ( vFx < -0.35 ? pow( markColor, vec3( 1.1 ) ) * 3.4 + 0.75 * facing * facing : pow( markColor, vec3( 1.35 ) ) * 1.9 );`);
  };
  made.customProgramCacheKey = () => `stage ${painted}`;
  return made;
}

interface Model { root: THREE.Object3D; bones: { bone: THREE.Bone; name: string }[]; height: number }

export class CharacterStage {
  readonly canvas = document.createElement('canvas');
  readonly #host: HTMLElement;
  readonly #three: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);
  readonly #maps: ReturnType<typeof ktx2Loader>;
  readonly #sun = new THREE.DirectionalLight(0xfff1dc, 3);
  readonly #environment: THREE.WebGLRenderTarget;
  readonly #glow = new Glow();
  readonly #floor = new THREE.Mesh(new THREE.CircleGeometry(1.7, 48), new THREE.ShadowMaterial({ opacity: 0.4 }));
  readonly #materials = new Map<string, Promise<THREE.MeshStandardMaterial>>();
  readonly #models = new Map<string, Promise<Model>>();
  readonly #textures: THREE.Texture[] = [];
  readonly #motion = new OperatorMotion('humanoid');
  readonly #off = new AbortController();
  readonly #resized: ResizeObserver;
  readonly #pointers = new Map<number, { x: number; y: number }>();
  #common: Promise<{ operator: THREE.Object3D; gun: THREE.Object3D; clips: ClipLibrary }> | null = null;
  #clips: ClipLibrary | null = null;
  #shown: Model | null = null;
  #asked = '';
  #gone = false;
  #then = 0;
  /** Where the look is and where it is going: it eases there. */
  readonly #at = { ...REST, height: 0 };
  readonly #to = { ...REST, height: 0 };
  /** Turns by itself until someone takes hold of it. */
  #turning = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Throws where WebGL is not to be had: the caller keeps the picture. `lost` is called if the GPU takes it back, `moved` once somebody turns or zooms. */
  constructor(host: HTMLElement, lost: () => void, readonly moved: () => void) {
    this.#host = host;
    this.#three = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.#three.toneMapping = THREE.ACESFilmicToneMapping;
    this.#three.shadowMap.enabled = true;
    this.#three.shadowMap.type = THREE.PCFSoftShadowMap;
    this.#maps = ktx2Loader(this.#three);
    const pmrem = new THREE.PMREMGenerator(this.#three), room = new RoomEnvironment();
    this.#environment = pmrem.fromScene(room, 0.04);
    pmrem.dispose(); room.dispose();
    this.#scene.environment = this.#environment.texture;
    this.#scene.environmentIntensity = 0.5;
    const rim = new THREE.DirectionalLight(0xbfd4ff, 1.8), sun = this.#sun;
    sun.position.set(-3, 6, 5); rim.position.set(4, 3, -5);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01; sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 2.4, bottom: -1.6, near: 1, far: 16 });
    const floor = this.#floor;
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    this.#scene.add(sun, rim, new THREE.HemisphereLight(0xcfe0f2, 0x6b6258, 0.8), floor);
    host.append(this.canvas);
    this.#listen(host, lost);
    this.#resized = new ResizeObserver(() => this.#fit());
    this.#resized.observe(host);
    this.#fit();
    this.#three.setAnimationLoop(now => this.#frame(now));
  }

  /** Put `hero` (null: the plain operator) on the stage; true once they stand there, false if another was asked for meanwhile. */
  async show(hero: HeroId | null): Promise<boolean> {
    const id = this.#asked = hero ?? 'player';
    let loading = this.#models.get(id);
    if (!loading) {
      this.#models.set(id, loading = this.#load(hero));
      loading.catch(() => this.#models.delete(id));
    }
    const model = await loading;
    if (this.#gone || this.#asked !== id) return false;
    if (this.#shown !== model) {
      if (this.#shown) this.#scene.remove(this.#shown.root);
      this.#shown = model;
      this.#scene.add(model.root);
      this.#pose(0);
      this.#draw();
    }
    return true;
  }

  /** Turn by `yaw` and `pitch`, radians. */
  turn(yaw: number, pitch = 0): void {
    this.#held();
    this.#to.yaw += yaw;
    this.#to.pitch = clamp(this.#to.pitch + pitch, ...PITCH);
  }

  /** Closer (over 1) or further, towards the height `at` on the canvas: 1 its top, -1 its bottom. */
  zoom(by: number, at = 0): void {
    this.#held();
    const was = this.#to.zoom, now = this.#to.zoom = clamp(was * by, ...STAGE_ZOOM);
    this.#to.height += at * this.#span() / 2 * (1 / was - 1 / now);
    // Zoomed out it is centred again; zoomed in it stays on the body.
    const room = this.#span() / 2 * Math.max(0, 1 - 1 / now);
    this.#to.height = clamp(this.#to.height, -room, room);
  }

  #held(): void {
    this.#turning = false;
    this.moved();
  }

  reset(): void {
    // The short way round.
    this.#at.yaw = THREE.MathUtils.euclideanModulo(this.#at.yaw - REST.yaw + Math.PI, 2 * Math.PI) - Math.PI + REST.yaw;
    this.#turning = false;
    Object.assign(this.#to, REST, { height: 0 });
  }

  /** What is on show and from where, for checks. */
  get view(): Readonly<{ yaw: number; pitch: number; zoom: number; height: number }> { return this.#to; }

  dispose(): void {
    if (this.#gone) return;
    this.#gone = true;
    this.#three.setAnimationLoop(null);
    this.#off.abort();
    this.#resized.disconnect();
    for (const loading of this.#models.values()) loading.then(({ root }) => free(root), () => {});
    this.#common?.then(({ operator, gun }) => { free(operator); free(gun); }, () => {});
    for (const loading of this.#materials.values()) loading.then(made => made.dispose(), () => {});
    for (const texture of this.#textures) texture.dispose();
    this.#scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (node.material as THREE.Material).dispose(); } });
    this.#sun.shadow.dispose();
    this.#glow.dispose();
    this.#environment.dispose();
    this.#maps.dispose();
    this.#three.dispose();
    // The browser allows few contexts, and frees a dropped one when it likes: give it back now.
    this.#three.forceContextLoss();
    this.canvas.remove();
  }

  // ---- loading

  #material(set: string): Promise<THREE.MeshStandardMaterial> {
    let loading = this.#materials.get(set);
    if (!loading) {
      const gun = set === 'r4c';
      const url = (map: 'albedo' | 'normal' | 'orm') => gun ? `/weapons/512/r4c-${map}.ktx2` : operatorMapUrl(set as 'operator' | 'finish', 1024, map);
      this.#materials.set(set, loading = Promise.all((['albedo', 'normal', 'orm'] as const).map(map => this.#maps.load(url(map), 8).then(texture => {
        if (this.#gone) texture.dispose(); else this.#textures.push(texture);
        return texture;
      }))).then(([albedo, normal, orm]) => {
        const made = material(set, !gun, gun ? 0.4 : 1);
        made.map = albedo!; made.normalMap = normal!;
        made.aoMap = made.roughnessMap = made.metalnessMap = orm!;
        return made;
      }));
      loading.catch(() => this.#materials.delete(set));
    }
    return loading;
  }

  async #file(url: string): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
    const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    const meshes: THREE.Mesh[] = [];
    scene.traverse(node => { if (node instanceof THREE.Mesh) meshes.push(node); });
    await Promise.all(meshes.map(async mesh => {
      const plain = mesh.material as THREE.Material, fx = mesh.geometry.getAttribute('_fx');
      if (fx) { mesh.geometry.deleteAttribute('_fx'); mesh.geometry.setAttribute('fx', fx); }
      mesh.material = await this.#material(plain.name.replace(/-prop$/, ''));
      plain.dispose();
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }));
    return { scene, animations };
  }

  async #load(hero: HeroId | null): Promise<Model> {
    this.#common ??= this.#file(STAGE_GLB).then(({ scene, animations }) => {
      const operator = scene.getObjectByName('player'), gun = scene.getObjectByName('prop__r4c');
      if (!operator || !gun) throw new Error('stage.glb: the operator or the gun is missing');
      return { operator, gun, clips: new ClipLibrary(animations, new Set(['humanoid.idle'])) };
    });
    this.#common.catch(() => { this.#common = null; });
    const [{ operator, gun, clips }, own] = await Promise.all([this.#common, hero ? this.#file(heroGlb(hero, 0)) : null]);
    this.#clips = clips;
    const root = own?.scene ?? operator, bones: Model['bones'] = [];
    root.traverse(node => { if (node instanceof THREE.Bone) bones.push({ bone: node, name: node.name.replace(/^[^_]*__/, '') }); });
    // The gun in the fist, as others hold it (render/operators.ts `#holdProp`), muzzle down.
    const socket = new THREE.Group(), hold = PROP_HOLDS.r4c!, held = gun.clone();
    held.position.set(0, 0, 0); held.quaternion.identity();
    socket.quaternion.setFromAxisAngle(up, Math.PI / 2);
    socket.scale.setScalar(OPERATOR_PROP_SCALE);
    socket.position.copy(FIST).sub(new THREE.Vector3(...hold.grip).multiplyScalar(OPERATOR_PROP_SCALE).applyQuaternion(socket.quaternion));
    socket.add(held);
    bones.find(({ name }) => name === 'foreR')?.bone.add(socket);
    root.updateMatrixWorld(true);
    let height = 1.9;
    root.traverse(node => { if (node instanceof THREE.SkinnedMesh) { node.computeBoundingBox(); height = Math.max(height, node.boundingBox!.clone().applyMatrix4(node.matrixWorld).max.y); } });
    return { root, bones, height: Math.min(height, 2.3) };
  }

  // ---- drawing

  /** Metres the canvas shows from top to bottom at no zoom: everyone's height, and room at the sides on a narrow one. */
  #span(): number { return Math.max((this.#shown?.height ?? 1.9) * 1.2, 0.95 / this.#camera.aspect); }

  #fit(): void {
    const box = this.#host.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    this.#three.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.#three.setSize(Math.round(box.width), Math.round(box.height), false);
    this.#glow.size(this.canvas.width, this.canvas.height);
    this.#camera.aspect = box.width / box.height;
  }

  #frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.#then) / 1000));
    this.#then = now;
    if (!this.#shown) return;
    if (this.#turning) this.#to.yaw += dt * 0.35;
    const ease = 1 - Math.exp(-14 * dt);
    for (const key of ['yaw', 'pitch', 'zoom', 'height'] as const) this.#at[key] += (this.#to[key] - this.#at[key]) * ease;
    this.#pose(dt);
    this.#draw();
  }

  #draw(): void {
    this.#three.render(this.#scene, this.#camera);
    this.#glow.draw(this.#three, this.#scene, this.#camera, this.#floor);
  }

  #pose(dt: number): void {
    const { bones, height } = this.#shown!, motion = this.#motion, clips = this.#clips!;
    motion.update(dt, { ...STILL, still: false, carry: 'long' });
    bones.forEach(({ bone, name }, i) => {
      if (sway(bone, name, motion, i)) return;
      const side = name.endsWith('L') ? -1 : 1;
      if (name.startsWith('upper')) bone.rotation.set(0, 0, side * 0.08);
      else if (name.startsWith('fore')) bone.rotation.set(-0.2, 0, 0);
      else bone.quaternion.identity();
      bone.quaternion.multiply(motion.delta(clips, name, q));
    });
    const { yaw, pitch, zoom } = this.#at, span = this.#span(), camera = this.#camera;
    const away = span / zoom / (2 * Math.tan(FOV * Math.PI / 360));
    // A little low on the canvas would hide the feet behind the name: a little high.
    const y = height * 0.5 - span * 0.03 + this.#at.height;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * away, Math.max(0.03, y + Math.sin(pitch) * away), Math.cos(yaw) * Math.cos(pitch) * away);
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
  }

  // ---- hands on

  #listen(host: HTMLElement, lost: () => void): void {
    const { signal } = this.#off, pointers = this.#pointers;
    const height = (y: number) => { const box = host.getBoundingClientRect(); return 1 - 2 * (y - box.top) / box.height; };
    host.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if ((event.target as Element).closest('button')) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      host.setPointerCapture(event.pointerId);
      this.#turning = false;
      host.dataset.held = '';
    }, { signal });
    host.addEventListener('pointermove', event => {
      const was = pointers.get(event.pointerId);
      if (!was) return;
      const now = { x: event.clientX, y: event.clientY };
      if (pointers.size > 1) {
        const other = [...pointers].find(([id]) => id !== event.pointerId)![1];
        const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
        if (before > 1) this.zoom(after / before, height((now.y + other.y) / 2));
      } else {
        // Across the canvas is half a turn, whatever its size.
        const box = host.getBoundingClientRect(), scale = Math.PI / Math.max(box.width, 260);
        this.turn((was.x - now.x) * scale, (now.y - was.y) * scale);
      }
      pointers.set(event.pointerId, now);
    }, { signal });
    const release = (event: PointerEvent): void => { pointers.delete(event.pointerId); if (!pointers.size) delete host.dataset.held; };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) host.addEventListener(type, release, { signal });
    host.addEventListener('wheel', event => {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 200 : 1;
      this.zoom(Math.exp(-clamp(event.deltaY * lines, -150, 150) * (event.ctrlKey ? 0.01 : 0.0022)), height(event.clientY));
    }, { signal, passive: false });
    // A pad's right stick and triggers (engine/pad-menu.ts).
    host.addEventListener('stagelook', event => {
      const { yaw, pitch, zoom } = (event as CustomEvent<{ yaw: number; pitch: number; zoom: number }>).detail;
      if (yaw || pitch) this.turn(yaw, pitch);
      if (zoom !== 1) this.zoom(zoom);
    }, { signal });
    host.addEventListener('dblclick', () => this.reset(), { signal });
    host.addEventListener('keydown', event => {
      const keys: Record<string, () => void> = {
        ArrowLeft: () => this.turn(-0.25), ArrowRight: () => this.turn(0.25), ArrowUp: () => this.turn(0, 0.12), ArrowDown: () => this.turn(0, -0.12),
        '+': () => this.zoom(1.25), '=': () => this.zoom(1.25), '-': () => this.zoom(0.8), '0': () => this.reset(),
      };
      if (event.target !== host || !Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      keys[event.key]!();
    }, { signal });
    this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); if (!this.#gone) lost(); }, { signal });
  }
}

function free(root: THREE.Object3D): void {
  root.traverse(node => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
    if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
  });
}
