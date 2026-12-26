import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { Director } from '@/engine/enemies/director';
import type { EnemyRecord } from '@/engine/enemies';
import type { Target } from '@/engine/types';
import { Body } from '@/engine/physics';

function player(speed = 0, onGround = true) {
  const body = new Body(new Vector3(), 0.35, 1.75);
  body.onGround = onGround;
  body.vel.x = speed;
  return { body, alive: true } as unknown as Target;
}

function watcher(target: Target, distance = 6) {
  return { body: { pos: new Vector3(distance, 0, 0) }, alive: true, state: 'hunt',
    target, hasLOS: true, role: 'runner' } as EnemyRecord;
}

test('only sustained, visible movement changes the next formation, then memory expires', () => {
  const director = new Director();
  const p = player(), e = watcher(p);
  const watch = () => { for (let i = 0; i < 30; i++) director.sample(0.2, [e], [p], 1); };
  director.begin(1, false);
  e.hasLOS = false;
  watch();
  expect(director.begin(2, false)).toBe('');
  e.hasLOS = true;
  watch();
  expect(director.begin(3, false)).toBe('SPLIT SQUADS');
  p.body.onGround = false;
  watch();
  expect(director.begin(4, false)).toBe('WIDE PATROL');
  p.body.onGround = true;
  p.body.vel.x = 8;
  watch();
  expect(director.begin(5, false)).toBe('');
  watch();
  expect(director.begin(6, false)).toBe('CLOSE PURSUIT');
  expect(director.begin(7, false)).toBe('');
  watch();
  expect(director.begin(3, true)).toBe('');
  expect(director.interval(false, false, false)).toBe(1);
});

test('one team member surrounded by enemies does not outweigh another player in the movement history', () => {
  const d = new Director(), a = player(), b = player(9);
  const group = [watcher(a), watcher(a), watcher(a), watcher(a), watcher(b)];
  d.begin(2, false);
  for (let i = 0; i < 30; i++) d.sample(0.2, group, [a, b], 1);
  expect(d.begin(3, false)).toBe('');
  b.alive = false;
  for (let i = 0; i < 15; i++) d.sample(0.2, [], [a, b], 1);
  expect(d.interval(false, false, false)).toBeGreaterThan(1.3);
  expect(d.interval(false, false, true)).toBe(1);
  expect(d.interval(true, true, false)).toBe(1.25);
  expect(d.interval(true, false, false)).toBe(0.7);
  b.alive = true;
  for (let i = 0; i < 45; i++) d.sample(0.2, [], [a, b], 1);
  expect(d.interval(false, false, false)).toBeCloseTo(0.9);
});

test('one nearby runner responds to a generator once per wave, for at most six seconds', () => {
  const d = new Director(), p = player(), site = new Vector3();
  d.begin(4, false);
  const group = [watcher(p, 40), watcher(p), watcher(p), watcher(p), watcher(p)];
  for (const e of group) e.role = d.assign('grunt');
  const sample = () => d.sample(0.2, group, [p], 1, site);
  sample();
  expect(group.map(e => d.destination(e))).toEqual([null, null, null, site, null]);
  for (let i = 0; i < 32; i++) sample();
  expect(d.destination(group[3]!)).toBeNull();
  d.sample(0.2, group, [p], 1);
  sample();
  expect(d.destination(group[3]!)).toBeNull();
  d.begin(9, false);
  sample();
  expect(d.destination(group[3]!)).toBe(site);
});
