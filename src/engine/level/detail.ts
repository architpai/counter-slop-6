import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LevelBuilder, BuildOpts } from './build';

export type Look = BuildOpts & { unbaked?: true };

/**
 * The builder as the map sees it: a piece whose look is `unbaked` goes to the detail meshes instead of the merged,
 * baked level. Every primitive (box, wall, sphere, cylinder) draws through `mesh`, so only `mesh` is wrapped.
 */
export function unbakedDetail(b: LevelBuilder, realOnly = false): { builder: LevelBuilder; flush(): void } {
  const groups = new Map<string, { opts: BuildOpts; parts: THREE.BufferGeometry[] }>();
  const builder = new Proxy(b, {
    get(target, prop, receiver) {
      if (prop !== 'mesh') return Reflect.get(target, prop, receiver);
      return (geometry: THREE.BufferGeometry, pos: THREE.Vector3 | [number, number, number], opts: Look = {}): THREE.Mesh => {
        if (!opts.unbaked) return target.mesh(geometry, pos, opts);
        const { unbaked: _, rotation, ...look } = opts;
        const moved = new THREE.Object3D();
        if (Array.isArray(pos)) moved.position.fromArray(pos);
        else moved.position.copy(pos);
        if (rotation) moved.rotation.copy(rotation);
        moved.updateMatrix();
        geometry.applyMatrix4(moved.matrix);
        const key = JSON.stringify([look.mat, look.surface, look.tone, look.material, look.tint, look.glow, look.light]);
        let group = groups.get(key);
        if (!group) groups.set(key, group = { opts: look, parts: [] });
        group.parts.push(geometry);
        return new THREE.Mesh(geometry);
      };
    },
  });
  return {
    builder,
    flush() {
      for (const { opts, parts } of groups.values()) {
        // Keep the trim indexed for the same surface layout as the baked dressing.
        if (realOnly) for (const g of parts) {
          if (!g.index) g.setIndex([...Array(g.getAttribute('position').count).keys()]);
        }
        const counts = parts.map(g => (g.index?.count ?? g.getAttribute('position').count) / 3);
        const geometry = mergeGeometries(realOnly ? parts : parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
        for (const part of parts) part.dispose();
        if (!geometry) throw new Error('Level detail could not be merged.');
        geometry.userData = { parts: counts };
        const batch = b.mesh(geometry, [0, 0, 0], { ...opts, noCollide: true, separate: true, probeLit: true, realOnly });
        batch.castShadow = false;
      }
    },
  };
}
