import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, RingGeometry, type Scene, type Vector3 } from 'three';

/** A ground ring and a rotating set of chevrons. Both use one geometry and one draw. */
export function beaconRing(scene: Scene) {
  const geometry = new RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2);
  const positions = Array.from(geometry.getAttribute('position').array);
  const indices = Array.from(geometry.index!.array);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4, x = Math.cos(a), z = Math.sin(a);
    const start = positions.length / 3;
    for (const [r, offset] of [[0.88, -0.065], [0.88, 0.065], [0.76, 0]] as const) {
      positions.push(r * x - offset * z, 0, r * z + offset * x);
    }
    indices.push(start, start + 1, start + 2);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.deleteAttribute('uv'); geometry.deleteAttribute('normal');
  const material = new MeshBasicMaterial({ side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true });
  const ring = new Mesh(geometry, material);
  ring.visible = false;
  scene.add(ring);
  return {
    draw(site: Vector3 | undefined, time: number, progress: number, exposure: number, radius = 2.5) {
      ring.visible = !!site;
      if (!site) return;
      ring.position.copy(site).y += 0.052;
      ring.scale.setScalar(radius);
      ring.rotation.y = time * (progress >= 1 ? 0.8 : 0.18);
      material.color.setHex(progress >= 1 ? 0x36ffbc : 0xffcf25).multiplyScalar(1 / exposure);
      material.opacity = 0.68 + 0.2 * Math.sin(time * 4);
    },
    dispose() { ring.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
