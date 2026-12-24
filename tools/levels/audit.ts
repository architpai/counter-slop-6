// Is a map sound to play? Walks its nav grid from the player's start and says what an enemy or a player on foot cannot get to.
//   node --no-warnings --experimental-transform-types --import ./tools/lightmaps/register.mjs tools/levels/audit.ts arcade [...]
// tests/worlds.test.ts holds the same rules; this prints the places, to fix a map by. `shot` views come from tests/worlds.shots.mjs.
import * as THREE from 'three';
import { buildLevel } from '../../src/engine/level/index';
import { NavGrid, BOSS_CLEARANCE, BOSS_HEADROOM } from '../../src/engine/nav';
import { Body, World } from '../../src/engine/physics';

const stub = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) });
(globalThis as Record<string, unknown>).document ??= { createElement: stub };

for (const arg of process.argv.slice(2)) {
  const [key, variant] = arg.split('-'), world = new World(), level = buildLevel(new THREE.Scene(), world, key, { arena: variant === 'arena' });
  const nav = new NavGrid(world, level.bounds, 1); nav.build();
  const boss = new NavGrid(world, level.bounds, 1, BOSS_CLEARANCE, BOSS_HEADROOM); boss.build();
  /** A link a body walks: no step of it higher than half a metre (a flight's steps add up to more over a metre). */
  const steps = (grid: NavGrid, from: number, l: { to: number; dy: number }): boolean => {
    if (l.dy <= 0.55) return true;
    const a = grid.nodes[from]!, b = grid.nodes[l.to]!;
    let y = a.y;
    for (let i = 1; i <= 10; i++) { const t = i / 10, next = world.groundBelow(a.x + (b.x - a.x) * t, b.y + 0.4, a.z + (b.z - a.z) * t, 9); if (next - y > 0.5) return false; y = next; }
    return true;
  };
  const reach = (grid: NavGrid, up: number, back = false): Set<number> => {
    const from = grid.nearest(level.playerStart, 3, 3), into = new Map<number, number[]>();
    if (back) for (const n of grid.nodes) for (const l of n.links) if (up > 1 || steps(grid, n.id, l)) (into.get(l.to) ?? into.set(l.to, []).get(l.to)!).push(n.id);
    const seen = new Set([from]), open = [from];
    while (open.length) { const id = open.pop()!; for (const to of back ? into.get(id) ?? [] : grid.nodes[id]!.links.filter(l => up > 1 || steps(grid, id, l)).map(l => l.to)) if (!seen.has(to)) { seen.add(to); open.push(to); } }
    return seen;
  };
  const walk = reach(nav, 0), jump = reach(nav, 1.35), home = reach(nav, 0, true), big = reach(boss, 0);
  const at = (p: THREE.Vector3) => p.toArray().map(v => +v.toFixed(1)).join(',');
  const problems: string[] = [];
  const lists: [string, THREE.Vector3[]][] = [['spawn', level.spawns], ['sniper', level.snipers], ['pickup', level.pickups], ['arena', level.arenaSpawns], ...level.teamSpawns.map((t, i): [string, THREE.Vector3[]] => [`team${i}`, t])];
  for (const [kind, points] of lists) for (const p of points) {
    const body = new Body(p.clone().setY(p.y + 0.02), 0.35, 1.75), n = nav.nearest(p, 2, 0.6), node = nav.nodes[n];
    if (world.overlapsBody(body)) problems.push(`${kind} ${at(p)} is inside something`);
    const drop = p.y - world.groundBelow(p.x, p.y + 0.3, p.z, 6);
    if (Math.abs(drop) > 0.35) problems.push(`${kind} ${at(p)} stands ${drop.toFixed(2)} m off its floor`);
    if (!node || Math.abs(node.y - p.y) > 0.6) problems.push(`${kind} ${at(p)} has no nav by it`);
    else if (!walk.has(n)) problems.push(`${kind} ${at(p)} ${jump.has(n) ? 'needs a jump' : 'CANNOT be walked to'}`);
  }
  const stuck = [...jump].filter(id => !home.has(id));
  const seen = level.spawns.filter(p => world.lineOfSight(level.playerStart.clone().setY(level.playerStart.y + 1.6), p.clone().setY(p.y + 1.4)));
  const floors = new Map<number, [number, number]>();
  for (const n of nav.nodes) { const y = Math.round(n.y), f = floors.get(y) ?? [0, 0]; f[0]++; if (walk.has(n.id)) f[1]++; floors.set(y, f); }
  let triangles = 0; for (const s of level.surfaces) triangles += (s.mesh.geometry.index?.count ?? s.mesh.geometry.getAttribute('position').count) / 3;
  console.log(`${arg}: ${world.boxes.length} colliders, ${level.surfaces.length} surfaces, ${Math.round(triangles)} triangles, ${nav.nodes.length} nodes; walkable by height ${[...floors].sort((a, b) => a[0] - b[0]).filter(([, f]) => f[0] > 8).map(([y, f]) => `${y}m ${f[1]}/${f[0]}`).join(' ')}`);
  console.log(`  boss reaches ${big.size}/${boss.nodes.length}; ${stuck.length} places with no way back${stuck.length ? ` (e.g. ${stuck.slice(0, 6).map(i => at(new THREE.Vector3(nav.nodes[i]!.x, nav.nodes[i]!.y, nav.nodes[i]!.z))).join(' | ')})` : ''}; spawns in view of the start: ${seen.map(at).join(' | ') || 'none'}; rings ${level.rings.length}, pads ${level.pads?.length ?? 0}, rifts ${level.rifts?.length ?? 0}`);
  for (const p of problems) console.log(`  ${p}`);
}
