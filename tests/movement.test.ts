import { afterEach, expect, test } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { Audio } from '@/engine/audio';
import { HudStore } from '@/engine/hud/store';
import { Input } from '@/engine/input';
import { World } from '@/engine/physics';
import { aimFov } from '@/engine/player/camera';
import { Player } from '@/engine/player/index';
import type { Ctx } from '@/engine/types';

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0)) cleanup(); });

/** A player on an endless floor, driven by real key events. */
function setup() {
  const scene = new Scene(), camera = new PerspectiveCamera(82, 16 / 9, 0.05, 400), rig = new Group();
  scene.add(camera); camera.add(rig);
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const input = new Input(canvas), noop = () => {}, world = new World();
  world.addBox(new Vector3(-400, -1, -400), new Vector3(400, 0, 400));
  world.finalize();
  const ctx = { scene, camera, renderer: { rig }, input, hud: new HudStore(), audio: new Audio(), world, enemies: null,
    level: { playerStart: new Vector3(), movers: [], rings: [] },
    effects: { shake: 0, strokeBurst: noop, tracer: noop }, game: { isOnline: () => false },
  } as unknown as Ctx;
  const p = ctx.player = new Player(ctx);
  let shift = false;
  const key = (code: string, down: boolean) => {
    if (code === 'ShiftLeft') shift = down;
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, shiftKey: shift }));
  };
  const speed = () => Math.hypot(p.body.vel.x, p.body.vel.z);
  const step = (frames = 1, each?: () => void) => {
    for (let i = 0; i < frames; i++) { input.update(1 / 60); p.update(1 / 60); each?.(); }
  };
  cleanups.push(() => { input.dispose(); canvas.remove(); p.disposeWeapons(); });
  p.reset(new Vector3());
  step(5);
  return { p, input, key, step, speed };
}
const sprint = (t: ReturnType<typeof setup>) => { t.key('ShiftLeft', true); t.key('KeyW', true); t.step(60); };

test('a tapped jump is a short hop, a held one clears the full height', () => {
  const apex = (frames: number) => {
    const t = setup();
    let top = 0;
    t.key('Space', true); t.step(frames, () => { top = Math.max(top, t.p.body.pos.y); });
    t.key('Space', false); t.step(90, () => { top = Math.max(top, t.p.body.pos.y); });
    expect(t.p.body.onGround).toBe(true);
    return top;
  };
  const tap = apex(3), half = apex(10), hold = apex(60);
  expect(tap).toBeGreaterThan(0.9);
  expect(tap).toBeLessThan(1.2);
  expect(half).toBeGreaterThan(tap + 0.2);
  expect(hold).toBeGreaterThan(1.65);
});

test('only a jump is cut short: a blast, or a dash on the way up, keeps its lift', () => {
  const rise = (jump: boolean) => {
    const t = setup();
    if (jump) { t.key('Space', true); t.step(1); t.key('Space', false); }
    t.p.body.vel.y = 0;
    t.p.knockback(new Vector3(0, 1, 0), 6);
    const from = t.p.body.pos.y;
    let top = 0;
    t.step(60, () => { top = Math.max(top, t.p.body.pos.y - from); });
    return top;
  };
  expect(rise(true)).toBeCloseTo(rise(false), 1);
});

test('crouch held in the air slides from the landing and never burns the dash', () => {
  const t = setup();
  sprint(t);
  t.key('Space', true); t.step(8);
  t.key('ControlLeft', true);
  let slid = false;
  t.step(60, () => { slid ||= t.p.sliding; expect(t.p.dashCd).toBeLessThanOrEqual(0); });
  expect(slid).toBe(true);
  // Standing still there is nothing to slide on: it is a crouch.
  const still = setup();
  still.key('Space', true); still.step(5); still.key('ControlLeft', true); still.step(60);
  expect([still.p.sliding, still.p.crouching]).toEqual([false, true]);
});

test('X and a second tap of Shift dash in the air; Shift held from the ground does not', () => {
  for (const code of ['KeyX', 'ShiftLeft']) {
    const t = setup();
    sprint(t);
    t.key('Space', true); t.step(8);
    expect(t.p.dashCd).toBeLessThanOrEqual(0);
    const before = t.speed();
    t.key(code, false); t.step(1); t.key(code, true); t.step(1);
    expect(t.speed(), code).toBeGreaterThan(before + 4);
  }
});

test('hopping with crouch held keeps its flow but never builds speed without end', () => {
  const t = setup();
  sprint(t);
  t.key('ControlLeft', true);
  let top = 0;
  const ends: number[] = [];
  // Jump again a few frames into every landing, the best a player could time it.
  for (let hop = 0; hop < 40; hop++) {
    t.key('Space', true);
    t.step(2, () => { top = Math.max(top, t.speed()); });
    for (let i = 0; i < 90 && !t.p.body.onGround; i++) t.step(1);
    t.key('Space', false);
    t.step(3, () => { top = Math.max(top, t.speed()); });
    ends.push(t.speed());
  }
  expect(top).toBeLessThan(13.7);
  expect(ends.at(-1)!).toBeLessThanOrEqual(ends[10]! + 0.1);
  // It is worth doing: no slower than a sprint.
  expect(ends.at(-1)!).toBeGreaterThan(10);
});

test('a key tapped between two frames still counts for one', () => {
  const t = setup();
  t.key('Space', true); t.key('Space', false);
  t.step(1);
  expect(t.p.body.onGround).toBe(false);
  t.input.update(1 / 60);
  expect(t.input.down('jump')).toBe(false);
});

test('only Ctrl held asks before the tab closes', () => {
  const { input } = setup();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ControlLeft', ctrlKey: true }));
  expect(input.ctrlHeld).toBe(true);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ControlLeft', ctrlKey: false }));
  expect(input.ctrlHeld).toBe(false);
});

test('the field of view is the player\'s own, and the motion setting stills what speed adds to it', () => {
  const t = setup();
  t.p.fov = 70;
  t.p.motion = 0;
  sprint(t); t.step(60);
  expect(Math.abs(t.p.ctx.camera.fov - 70)).toBeLessThan(0.1);
  t.p.motion = 1; t.step(60);
  expect(t.p.ctx.camera.fov).toBeGreaterThan(72);
  // A sight zooms as before, one that does not zoom keeps the player's view, and neither widens it.
  expect(aimFov({ fov: 70, weapon: { isGun: true, adsFov: 38 } as never })).toBe(38);
  expect(aimFov({ fov: 95, weapon: { isGun: true, adsFov: 82 } as never })).toBe(95);
  expect(aimFov({ fov: 95, weapon: { isGun: false, adsFov: 82 } as never })).toBe(95);
  expect(aimFov({ fov: 60, weapon: { isGun: true, adsFov: 68 } as never })).toBe(60);
});
