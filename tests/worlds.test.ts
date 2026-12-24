import { expect, test } from 'vitest';
import { Scene, Vector3 } from 'three';
import { buildLevel, disposeLevel, LEVELS, SHELVED, validKey } from '@/engine/level';
import { Body, World } from '@/engine/physics';
import { NavGrid } from '@/engine/nav';
import { bakeFor, bakedTriangles } from '@/engine/render/lightmap';
import type { Level, LevelKey } from '@/engine/types';
import { fights } from '../tools/levels/coplanar';

const WORLDS = ['arcade', 'outpost', 'gravehollow'] as const;
function build(key: LevelKey, check: (level: Level, world: World, nav: NavGrid) => void, arena = false): void {
  const scene = new Scene(), world = new World(), level = buildLevel(scene, world, key, { arena });
  try { const nav = new NavGrid(world, level.bounds); nav.build(); check(level, world, nav); } finally { disposeLevel(scene, level); world.clear(); }
}
const show = (p: Vector3): string => p.toArray().map(v => +v.toFixed(1)).join(', ');

test('the picker has Downtown first and the three worlds; the old maps are kept off it', () => {
  expect(LEVELS.map(level => level.key)).toEqual(['downtown', ...WORLDS]);
  for (const { key } of SHELVED) expect(validKey(key), 'a stored pick of it opens Downtown').toBe('downtown');
});

/** Everything the walk from the player's start gets to, and everything that can walk back there. */
function reach(level: Level, world: World, nav: NavGrid): { out: Set<number>; home: Set<number> } {
  const start = nav.nearest(level.playerStart, 3, 3), back = new Map<number, number[]>();
  // A link is a walk if the feet never step up more than a stair; a drop is one too, one way.
  const walks = (from: number, to: number, dy: number): boolean => {
    if (dy <= 0.55) return true;
    const a = nav.nodes[from]!, b = nav.nodes[to]!;
    let y = a.y;
    for (let i = 1; i <= 10; i++) { const t = i / 10, next = world.groundBelow(a.x + (b.x - a.x) * t, b.y + 0.4, a.z + (b.z - a.z) * t, 9); if (next - y > 0.5) return false; y = next; }
    return true;
  };
  const links = nav.nodes.map(node => node.links.filter(l => walks(node.id, l.to, l.dy)).map(l => l.to));
  links.forEach((to, id) => { for (const t of to) (back.get(t) ?? back.set(t, []).get(t)!).push(id); });
  const flood = (next: (id: number) => number[]): Set<number> => { const seen = new Set([start]), open = [start]; while (open.length) for (const to of next(open.pop()!)) if (!seen.has(to)) { seen.add(to); open.push(to); } return seen; };
  return { out: flood(id => links[id]!), home: flood(id => back.get(id) ?? []) };
}

for (const key of WORLDS) test(`${key}: enemies start, snipe and find loot where they can walk, and nowhere traps anyone`, () => build(key, (level, world, nav) => {
  const { out, home } = reach(level, world, nav);
  for (const [kind, points] of [['spawn', level.spawns], ['sniper', level.snipers], ['pickup', level.pickups], ['arena', level.arenaSpawns], ...level.teamSpawns.map((t, i) => [`team ${i}`, t] as const)] as const) {
    expect(points.length, `${kind} places`).toBeGreaterThan(kind === 'sniper' ? 2 : 4);
    for (const p of points) {
      expect(world.overlapsBody(new Body(p.clone().setY(p.y + 0.02), 0.35, 1.75)), `${kind} ${show(p)} stands clear`).toBe(false);
      expect(Math.abs(p.y - world.groundBelow(p.x, p.y + 0.3, p.z, 6)), `${kind} ${show(p)} stands on a floor`).toBeLessThan(0.35);
      expect(out.has(nav.nearest(p, 2, 0.6)), `${kind} ${show(p)} can be walked to`).toBe(true);
    }
  }
  const stuck = [...out].filter(id => !home.has(id)).map(id => nav.nodes[id]!);
  expect(stuck.map(n => show(new Vector3(n.x, n.y, n.z)))).toEqual([]);
  // A fight on more than one floor: a good share of the walkable ground is off it.
  expect([...out].filter(id => nav.nodes[id]!.y > 2.5).length / out.size).toBeGreaterThan(0.2);
}));

for (const key of WORLDS) test(`${key}: online it is the same map, lit by the same bake`, () => {
  const kept: unknown[] = [];
  for (const arena of [false, true]) build(key, (level, world, nav) => {
    const bake = bakeFor(level);
    expect(bake?.info.map).toBe(key);
    expect(bakedTriangles(level.surfaces).hash, `arena ${arena}`).toBe(bake!.info.hash);
    kept.push(JSON.stringify([level.bounds, nav.nodes.length, world.boxes.map(b => [b.min, b.max]), level.teamSpawns, level.arenaSpawns]));
  }, arena);
  expect(kept[1]).toBe(kept[0]);
});

test('bounce pads throw a player to somewhere they can stand', () => build('arcade', (level, world) => {
  expect(level.pads!.length).toBeGreaterThan(4);
  for (const pad of level.pads!) {
    const body = new Body(pad.pos.clone().setY(pad.pos.y + 0.3), 0.35, 1.75);
    // As game/rifts.ts throws a player who only steps on it.
    body.vel.copy(pad.velocity);
    let top = body.pos.y;
    for (let i = 0; i < 600 && (i < 5 || !body.onGround); i++) { body.vel.y -= 26 / 60; world.moveBody(body, 1 / 60); top = Math.max(top, body.pos.y); }
    expect(top - pad.pos.y, `${show(pad.pos)} lifts`).toBeGreaterThan(3);
    expect(body.onGround && !world.overlapsBody(body), `${show(pad.pos)} lands`).toBe(true);
  }
}));

test('Downtown’s rifts come in pairs, clear at both ends, on foot from the start', () => { for (const arena of [false, true]) build('downtown', (level, world, nav) => {
  expect(level.rifts).toHaveLength(3);
  const { out } = reach(level, world, nav);
  for (const rift of level.rifts!) for (const [end, yaw] of [[rift.a, rift.yawA], [rift.b, rift.yawB]] as const) {
    // Where rifts.ts lets a player out.
    const at = new Vector3(end.x - Math.sin(yaw) * 0.95, end.y + 0.03, end.z - Math.cos(yaw) * 0.95);
    expect(world.overlapsBody(new Body(at, 0.35, 1.75)), `${show(at)} is clear`).toBe(false);
    expect(out.has(nav.nearest(at, 2, 1)), `${show(at)} can be walked to`).toBe(true);
  }
}, arena); });

// Two surfaces in one plane flicker as the view moves. The maps part them as they are built (level/planes.ts); this looks at
// the triangles that come out, with a finder of its own. `npm run zfight -- downtown` says where and which lines drew them.
for (const [key, arena] of [...[...LEVELS, ...SHELVED].map(level => [level.key, false] as const), ['downtown', true] as const, ['training', false] as const]) {
  test(`${key}${arena ? ' arena' : ''}: no two surfaces share a plane where they can be seen`, () => build(key, (level, world) => {
    for (const look of ['low', 'real'] as const) expect(fights(level, world, look).map(f => `${f.a} | ${f.b} at ${show(new Vector3(...f.at as [number, number, number]))}`), look).toEqual([]);
  }, arena));
}
