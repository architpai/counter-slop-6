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
