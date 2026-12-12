import * as THREE from 'three';
import type { Breakable } from '../types';

/** A pane is a grid of irregular triangles. While intact their colours line up.
 * One timestamp per instance releases them into ballistic motion on the GPU. */
export function installWindows(scene: THREE.Scene, panes: Breakable[]) {
  const positions: number[] = [], centres: number[] = [];
  const corner = (i: number, j: number) => [
    i / 8 - 0.5 + (i === 0 || i === 8 ? 0 : 0.04 * Math.sin(i * 34 + j * 73)),
    j / 5 - 0.5 + (j === 0 || j === 5 ? 0 : 0.065 * Math.sin(i * 73 - j * 12)), 0,
  ];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) {
    const a = corner(i,j), b = corner(i+1,j), c = corner(i+1,j+1), d = corner(i,j+1);
    for (const tri of [[a,b,c], [a,c,d]]) {
      const centre = new THREE.Vector3();
      for (const p of tri) centre.add(new THREE.Vector3().fromArray(p));
      centre.multiplyScalar(1 / 3);
      for (const p of tri) { positions.push(...p); centres.push(centre.x, centre.y); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const broken = new THREE.InstancedBufferAttribute(new Float32Array(panes.length).fill(-1), 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('centre', new THREE.Float32BufferAttribute(centres, 2));
  geometry.setAttribute('broken', broken);
  const uniforms = { clock: { value: 0 }, gain: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute vec2 centre;
      attribute float broken;
      uniform float clock;
      varying vec2 paneUV;
      varying float edge, age;
      void main() {
        age = broken < 0. ? -1. : clock - broken;
        if (broken > 1e9 || age > .74) { gl_Position = vec4(2.,2.,2.,1.); return; }
        paneUV = position.xy + .5;
        vec3 p = position;
        float seed = fract(sin(dot(centre,vec2(73.2, 12.4))) * 358.2);
        float t = max(age,0.);
        float angle = (seed - .5) * 21. * t;
        p.xz = vec2(centre.x, 0.) + (p.x - centre.x) * vec2(cos(angle),sin(angle));
        vec3 world = (instanceMatrix * vec4(p,1.)).xyz;
        world += mat3(instanceMatrix) * vec3(centre.x,0.,seed * 2. - 1.) * t;
        world.y += t * (seed * 3. - 10. * t);
        edge = 1. - abs(dot(normalize(instanceMatrix[2].xyz), normalize(cameraPosition - world)));
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      uniform float gain;
      varying vec2 paneUV;
      varying float edge, age;
      void main() {
        vec2 d = abs(paneUV - .5);
        float rim = smoothstep(.48, .499, max(d.x, d.y));
        float line = paneUV.x - .38 * paneUV.y + edge * .32;
        float shine = 1. - smoothstep(.025, .06, abs(line - .24));
        shine += 1. - smoothstep(.003,.012,abs(line-.33));
        float alpha = .13 + .27 * edge + .26 * shine + .4 * rim;
        if (age >= 0.) alpha = (.48 + .38 * edge) * (1. - smoothstep(.24,.72,age));
        gl_FragColor = vec4(vec3(.39,.76,1.) * gain * (.7 + rim + shine * .5), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, panes.length);
  mesh.name = 'Window glass';
  const transform = new THREE.Object3D();
  panes.forEach((pane, i) => {
    const size = new THREE.Vector3().subVectors(pane.box.max, pane.box.min);
    transform.position.copy(pane.pos);
    transform.rotation.y = size.x < size.z ? Math.PI / 2 : 0;
    transform.scale.set(Math.max(size.x, size.z), size.y, 1);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
  });
  scene.add(mesh);
  return {
    update(time: number, exposure: number, live: boolean) {
      uniforms.clock.value = time;
      uniforms.gain.value = 1 / exposure;
      for (let i = 0; i < panes.length; i++) {
        const pane = panes[i]!;
        if (pane.alive === (broken.getX(i) < 0)) continue;
        broken.setX(i, pane.alive ? -1 : live && !pane.group.userData.quiet ? time : 1e10);
        broken.needsUpdate = true;
      }
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}
