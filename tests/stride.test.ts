import { expect, test } from 'vitest';
import { Group, Vector3 } from 'three';
import { Body, World } from '@/engine/physics';
import { Stride, firstPersonLegs, strideRate } from '@/engine/render/stride';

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

test('a planted foot stays where it landed, walking, running, strafing and backing off, at any size', () => {
  for (const [speed, heading, scale] of [[1.2, 0, 1], [2.6, 0, 1], [5.2, 0, 1], [7.6, 0, 0.95], [10, 0, 1], [2.6, Math.PI / 2, 1], [2.6, -Math.PI / 2, 1], [3, Math.PI, 1], [3.2, 0, 2.7]] as const) {
    const { stride, parts, body, feet } = walker(), dt = 1 / 120, was = [new Vector3(), new Vector3()];
    let phase = 0, slip = 0, planted = 0, steps = 0, high = 0, low = 9;
    const down = [true, true];
    body.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
    for (let i = 0; i < 480; i++) {
      phase += strideRate(speed, scale) * dt;
      body.pos.addScaledVector(body.vel, dt);
      stride.pose(parts, body, 0, phase, dt, undefined, false, false, scale);
      const now = feet().map(f => f.multiplyScalar(scale).add(body.pos));
      const swings = [stride.swingL, stride.swingR];
      now.forEach((foot, k) => {
        const flat = swings[k] === 0;
        if (i > 60 && flat && down[k]) { slip += Math.hypot(foot.x - was[k]!.x, foot.z - was[k]!.z); planted++; }
        if (flat && !down[k]) steps++;
        down[k] = flat;
        was[k] = foot;
      });
      if (i > 60) { high = Math.max(high, parts.hips.position.y); low = Math.min(low, parts.hips.position.y); }
    }
    const what = `${speed} m/s at ${heading.toFixed(1)}, size ${scale}`;
    expect(planted, what).toBeGreaterThan(20);
    expect(slip / (planted * dt * speed), what).toBeLessThan(0.08);
    // A stroll's pace to a sprint's: no scuttling (steps a second), and the hips never pogo.
    expect(steps / 4, what).toBeGreaterThan(1);
    expect(steps / 4, what).toBeLessThan(5);
    expect(high - low, what).toBeLessThan(0.09);
  }
});
