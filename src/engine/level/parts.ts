import type { BuildOpts, Gap, LevelBuilder, MarkerKind } from './build';
import { minus } from './shibuya';

/** What the three worlds' maps are put together from: rooms, floors with stairwells, and lists of places. */
export type Point = readonly [number, number, number];
export type Rect = readonly [x1: number, z1: number, x2: number, z2: number];

export function markers(b: LevelBuilder, kind: MarkerKind, points: readonly Point[]): void {
  for (const point of points) b.marker(kind, ...point);
}

/** A floor over `rect`, its top at `top`, less the stairwells. */
export function floor(b: LevelBuilder, rect: Rect, top: number, thickness: number, opts: BuildOpts, holes: readonly Rect[] = []): void {
  for (const r of minus(rect, holes)) b.slab(r[0], r[1], r[2], r[3], top, thickness, opts);
}

/** Four walls of `t` just inside `rect`; the openings are along x for `n` and `s`, along z for `w` and `e`. */
export function walls(b: LevelBuilder, [x1, z1, x2, z2]: Rect, base: number, height: number, t: number, opts: BuildOpts,
  gaps: { n?: Gap[]; s?: Gap[]; w?: Gap[]; e?: Gap[] } = {}): void {
  b.wall('x', x1, x2, z1 + t / 2, base, height, t, gaps.n ?? [], opts);
  b.wall('x', x1, x2, z2 - t / 2, base, height, t, gaps.s ?? [], opts);
  b.wall('z', z1 + t, z2 - t, x1 + t / 2, base, height, t, gaps.w ?? [], opts);
  b.wall('z', z1 + t, z2 - t, x2 - t / 2, base, height, t, gaps.e ?? [], opts);
}

/** Rails, each `[x1, z1, x2, z2]`, on a floor at `y`. */
export function rails(b: LevelBuilder, y: number, segments: readonly Rect[], opts?: BuildOpts): void {
  for (const segment of segments) b.rail(...segment, y, opts);
}
