import { expect, test } from 'vitest';
import { Group, Vector3 } from 'three';
import { Body, World } from '@/engine/physics';
import { Stride, firstPersonLegs } from '@/engine/render/stride';

function walker() {
  const hips = new Group(), thighL = new Group(), thighR = new Group(), shinL = new Group(), shinR = new Group();
  hips.add(thighL, thighR);
  thighL.add(shinL); thighR.add(shinR);
  thighL.position.set(-0.13, -0.02, 0);
  thighR.position.set(0.13, -0.02, 0);
  shinL.position.y = shinR.position.y = -0.42;
  const body = new Body(new Vector3(), 0.35, 1.75);
  body.onGround = true;
  const stride = new Stride();
  const parts = { hips, thighL, thighR, shinL, shinR };
  const feet = () => [shinL, shinR].map(s => s.localToWorld(new Vector3(0, -0.42, 0)));
  return { body, stride, parts, feet };
}

test('each leg finds its own step, including a lower step, and ignores a drop beyond reach', () => {
  const { stride, parts, body, feet } = walker();
  const world = new World();
  world.addBox(new Vector3(-1,-1,-1), new Vector3(0,0.21,1));
  world.addBox(new Vector3(0,-1,-1), new Vector3(1,-0.16,1));
  world.finalize();
  stride.pose(parts, body, 0, 0, 0.1, world);
  expect(feet()[0]!.y).toBeCloseTo(0.21);
  expect(feet()[1]!.y).toBeCloseTo(-0.16);
  stride.pose(parts, body, Math.PI, 0, 0.1, world);
  expect(feet()[0]!.y).toBeCloseTo(-0.16);
  body.pos.set(5,0,5);
  stride.pose(parts, body, 0, 0, 0.1, world);
  for (const foot of feet()) expect(foot.y).toBeCloseTo(0);
});

test('landing compresses the stance briefly, sliding extends both legs', () => {
  const { stride, parts, body, feet } = walker();
  body.onGround = false;
  body.vel.y = -12;
  stride.pose(parts, body, 0, 0, 0.1);
  body.onGround = true;
  body.vel.y = 0;
  expect(stride.pose(parts, body, 0, 0, 1/60)).toBeGreaterThan(0.1);
  expect(parts.hips.position.y).toBeLessThan(0.76);
  for (const foot of feet()) expect(foot.y).toBeCloseTo(0);
  stride.pose(parts, body, 0, 0, 0.8);
  expect(parts.hips.position.y).toBeCloseTo(0.86);
  stride.pose(parts, body, 0, 0, 0.6, undefined, true, true);
  for (const foot of feet()) expect(foot.z).toBeGreaterThan(0.45);
});

test('the local body faces the view and has no shadow or hit geometry', () => {
  const legs = firstPersonLegs(), { body } = walker();
  expect(legs.root.visible).toBe(false);
  legs.root.visible = true;
  body.pos.set(3,1,5);
  legs.update(body, Math.PI / 2, 0, 0.1, new World(), false, false);
  expect(legs.root.position.equals(body.pos)).toBe(true);
  expect(legs.root.getWorldDirection(new Vector3()).x).toBeCloseTo(-1);
  legs.root.traverse(o => expect(o.castShadow).toBe(false));
  legs.reset();
  expect(legs.root.visible).toBe(false);
});
