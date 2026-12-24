import { expect, test, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { buildLevel, disposeLevel } from '@/engine/level';
import { Body, World } from '@/engine/physics';
import { createBreakables, crossesPane, placeWindows, restoreWindows } from '@/engine/game/breakables';
import { installWindows } from '@/engine/render/windows';
import { installWeather, rainCeiling } from '@/engine/render/weather';
import type { Ctx } from '@/engine/types';

test('temporary windows respond to crossings once and restore the original open passage', () => {
  for (const key of ['house', 'downtown']) {
    const scene = new Scene(), world = new World(), level = buildLevel(scene, world, key);
    const before = world.boxes.length;
    const panes = placeWindows(level, world);
    expect(panes.length).toBe(key === 'house' ? 16 : 6);
    const glass = installWindows(scene, panes), pane = panes[0]!;
    const glassMesh = scene.getObjectByName('Window glass') as import('three').InstancedMesh;
    const body = new Body(pane.pos.clone(), 0.35, 1.75);
    const axis = key === 'house' ? 'z' : 'x';
    body.pos[axis] += 0.52;
    body.vel[axis] = 9;
    expect(crossesPane(body, pane, 0.025)).toBe(false);
    body.vel[axis] *= -1;
    expect(crossesPane(body, pane, 0.025)).toBe(true);
    const audio = { glass: vi.fn() }, net = { active: true, broadcast: vi.fn() };
    const props = createBreakables({ world, audio, net } as unknown as Ctx, {} as never);
    props.breakProp(pane); props.breakProp(pane);
    expect(crossesPane(body, pane, 0.025)).toBe(false);
    expect(audio.glass).toHaveBeenCalledTimes(1);
    expect(net.broadcast).toHaveBeenCalledExactlyOnceWith('brk', { id: pane.id });
    for (const p of panes) props.breakProp(p, null, false, true);
    expect(world.boxes.length).toBe(before);
    glass.update(2, 1, true);
    restoreWindows(panes, world);
    restoreWindows(panes, world);
    glass.update(0, 1, true);
    expect(world.boxes).toHaveLength(before + panes.length);
    expect(world.boxes.includes(pane.box)).toBe(true);
    expect(pane.box.data.breakable).toBe(pane);
    expect(pane.alive && pane.hp === 1).toBe(true);
    expect(glassMesh.geometry.getAttribute('broken').getX(0)).toBe(-1);
    glass.dispose();
    expect(scene.getObjectByName('Window glass')).toBeUndefined();
    disposeLevel(scene,level);
  }
});

test('weather respects shelter and skips the invisible ceiling, Low and Training', () => {
  const scene = new Scene(), world = new World();
  const level = buildLevel(scene, world, 'house');
  const roof = rainCeiling(world, level.bounds);
  expect(roof(0,0)).toBeGreaterThan(8);
  expect(roof(0,21)).toBeLessThan(1);
  const weather = installWeather(scene, world, level)!;
  expect(weather.update(13,1,true,2,0)).toBeGreaterThan(0.5);
  expect(weather.update(13,1,true,2,1)).toBe(0);
  expect(weather.update(13,1,false,2,0)).toBe(0);
  expect(scene.getObjectByName('Local weather')?.visible).toBe(false);
  weather.dispose();
  expect(scene.getObjectByName('Local weather')).toBeUndefined();
  expect(installWeather(scene, world, { ...level, key: 'training' })).toBeNull();
  disposeLevel(scene,level);
});

test('each survival map has usable lift stops, responsive shutters and breakable furniture', async () => {
  const { installDistrict } = await import('@/engine/game/district');
  const { Survival } = await import('@/engine/game/survival');
  for (const key of ['house', 'downtown', 'shibuya', 'mexico', 'arcade', 'outpost', 'gravehollow']) {
    const scene = new Scene(), world = new World(), level = buildLevel(scene, world, key);
    placeWindows(level, world);
    const district = installDistrict(scene, world, level)!;
    const deck = world.boxes.find(b => b.data.tag === 'lift')!;
    const gate = world.boxes.find(b => b.data.tag === 'shutter')!;
    const lift = scene.getObjectByName('Freight lift')!;
    const body = new Body(new Vector3(100,0,100), 0.35, 1.75);
    const ctx = { audio: { machinery: vi.fn() }, player: { body, alive: true }, remotes: new Map(), net: { active: false } } as unknown as Ctx;
    const run = new Survival({ ctx } as never);
    const step = (frames: number) => {
      for (let i=0; i<frames; i++) {
        run.clock += 0.05;
        district.update(ctx,run,0.05);
      }
    };
    const bottom = deck.max.y, closed = gate.min.y;
    step(90);
    expect(deck.max.y).toBe(bottom);
    body.pos.copy(lift.position);
    step(127);
    expect(deck.max.y).toBeGreaterThan(bottom + 5);
    expect(body.pos.y).toBeCloseTo(deck.max.y);
    expect(world.overlapsBody(body), key).toBe(false);
    body.pos.y = bottom - 0.22;
    step(160);
    expect(deck.min.y).toBeGreaterThanOrEqual(body.pos.y + body.height);
    body.pos.copy(gate.min).lerp(gate.max, 0.5).y = closed;
    run.event = 'lockdown';
    step(7);
    expect(gate.min.y).toBeLessThan(closed + body.height);
    step(40);
    expect(gate.min.y).toBeGreaterThan(closed + body.height);
    expect(deck.max.y).toBeCloseTo(bottom);
    body.pos.set(100,0,100);
    step(45);
    expect(gate.min.y).toBe(closed);
    run.phase = 2;
    run.event = 'storm';
    step(8);
    expect(gate.min.y).toBeGreaterThan(closed + body.height);
    expect(run.doors).toBeGreaterThan(0);
    run.phase = 0;
    run.event = 'clear';
    step(45);
    expect(gate.min.y).toBe(closed);
    body.pos.copy(gate.min).lerp(gate.max, 0.5).y = closed;
    step(7);
    expect(gate.min.y).toBeGreaterThan(closed + body.height);
    const props = createBreakables({ world } as Ctx, {} as never);
    for (const kind of ['bench', 'partition']) {
      const prop = level.breakables.find(b => b.kind === kind)!;
      expect(level.breakables[prop.id]).toBe(prop);
      props.breakProp(prop, null, false, true);
      step(1);
      expect(world.boxes.includes(prop.box)).toBe(false);
      expect(prop.group.parent).toBeNull();
    }
    district.dispose(); disposeLevel(scene,level);
    expect(scene.getObjectByName('District')).toBeUndefined();
  }
});
