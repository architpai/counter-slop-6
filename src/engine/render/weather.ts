import * as THREE from 'three';
import type { World } from '../physics';
import type { Level } from '../types';

/** A conservative skyline at half-metre resolution. Rain stops on roofs, balconies
 * and elevated streets. Skip the invisible box over the playable space. */
export function rainCeiling(world: World, bounds: Level['bounds']) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const width = Math.ceil((maxX - minX) * 2), depth = Math.ceil((maxZ - minZ) * 2);
  const roof = new Float32Array(width * depth);
  for (const { min, max, data } of world.boxes) {
    if ((data.noGrapple && data.noNav) || data.breakable || max.y <= 0) continue;
    const x0 = Math.max(0, Math.floor((min.x - minX) * 2)), x1 = Math.min(width, Math.ceil((max.x - minX) * 2));
    const z0 = Math.max(0, Math.floor((min.z - minZ) * 2)), z1 = Math.min(depth, Math.ceil((max.z - minZ) * 2));
    for (let z = z0; z < z1; z++) for (let i = z * width + x0; i < z * width + x1; i++) {
      if (roof[i]! < max.y) roof[i] = max.y;
    }
  }
  return (x: number, z: number) => roof[Math.floor((z - minZ) * 2) * width + Math.floor((x - minX) * 2)] ?? 0;
}

const colours = {
  shibuya: [0xb8e8ff, 0xc9ceff, 0xf2dcff],
  // Loose pixels; blown dust; embers and ash.
  arcade: [0xff3cc8, 0x2ee6ff, 0xffd21f],
  outpost: [0xd9b98a, 0xb99b6b, 0xe6d3ac],
  gravehollow: [0x9fb8a8, 0x86ff4a, 0x6f7f8c],
  downtown: [0xf7ecd7, 0xcdcabe, 0x91aec0],
  mexico: [0xff4576, 0xffbc12, 0x16c6ab],
  house: [0xbd6427, 0xf6af23, 0xa4942e],
};

/** One draw for the district. The winds pick up in waves, with a stronger gust
 * at the start of a boss wave. Cosmetic randomness never consumes gameplay rolls. */
export function installWeather(scene: THREE.Scene, world: World, level: Level) {
  const key = level.key;
  if (key === 'training') return null;
  const rain = key === 'shibuya', roof = rainCeiling(world, level.bounds);
  const { minX, maxX, minZ, maxZ } = level.bounds;
  let seed = 7163;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const spray = key === 'mexico' ? 384 : 0;
  const count = rain ? 20000 : key === 'downtown' ? 540 : 1450;
  const origins = new Float32Array(count * 4), tints = new Float32Array(count * 3);
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    if (i < spray) {
      // Eight streams from the fountain lip, widening into individual drops.
      const a = (i % 8) * Math.PI / 4 + (random() - 0.5) * 0.036;
      origins.set([Math.cos(a), -1, Math.sin(a), random()], 4 * i);
      tints.set([0.4, 0.8, 1], 3 * i);
      continue;
    }
    const x = minX + random() * (maxX - minX), z = minZ + random() * (maxZ - minZ);
    origins.set([x, roof(x, z), z, random()], 4 * i);
    tint.setHex(colours[key][i % 3]!).toArray(tints, 3 * i);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(origins, 4));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(tints, 3));
  geometry.instanceCount = count;
  const uniforms = { clock: { value: 0 }, gain: { value: 1 }, signal: { value: 0 }, gust: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    defines: rain ? { RAIN: 1 } : key === 'house' ? { LEAF: 1 } : {},
    vertexShader: `
      attribute vec4 origin;
      attribute vec3 tint;
      uniform float clock, gust, signal;
      varying vec3 hue;
      varying vec2 coord;
      varying float fade;
      void main() {
        float seed = origin.w, a = seed * 217.;
        hue = tint;
        coord = position.xy;
        if (origin.y < 0.) {
          float t = fract(clock * .83 + seed);
          float height = 4.12 + (2.4 + signal * 3.5) * t * (1. - t) - 2.9 * t * t;
          vec4 jet = viewMatrix * vec4(origin.x * (2.33 + 2.38 * t), height, origin.z * (2.33 + 2.38 * t), 1.);
          jet.xy += position.xy * vec2(.06,.08 + .13 * t);
          hue = mix(hue, vec3(.25,1.,.65), signal);
          coord.y += 2.;
          fade = .72 * (1. - smoothstep(.88,1.,t));
          gl_Position = projectionMatrix * jet;
          return;
        }
        float d = length(cameraPosition.xz - origin.xz);
        fade = smoothstep(.6, 3., d) * (1. - smoothstep(19., 40., d));
        if (fade <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec3 p = origin.xyz;
        #ifdef RAIN
          float h = 1. - fract(seed + clock * (.57 + .17 * seed));
          p.y += .17 + 28. * h;
          fade *= (.17 + .16 * gust) * (1. - smoothstep(.86,1.,h));
          vec4 view = viewMatrix * vec4(p, 1.);
          view.xy += vec2(position.x * (.012 + d * .0008) + position.y * .07 * gust, position.y * .34);
        #else
          float h = 1. - fract(seed + clock * (.067 + .04 * seed));
          float spin = a + clock * (2. + seed * 3.);
          p.y += h * 11. + .12;
          p.xz += vec2(sin(a + clock * .7), cos(spin * .3)) * (.34 + gust) * h;
          fade *= .9 * smoothstep(0.,.13,h) * (1. - smoothstep(.74,1.,h));
          vec4 view = viewMatrix * vec4(p, 1.);
          vec2 paper = position.xy * vec2(.055 + .064 * sin(spin), .13 + .06 * seed);
          view.xy += mat2(cos(spin),sin(spin),-sin(spin),cos(spin)) * paper;
        #endif
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float gain;
      varying vec3 hue;
      varying vec2 coord;
      varying float fade;
      void main() {
        if (coord.y > 1.) {
          float drop = length(coord - vec2(0.,2.));
          gl_FragColor = vec4(hue * gain * (1.7 - drop), fade * (1. - smoothstep(.24, .5, drop)));
          return;
        }
        #ifdef LEAF
          if (length(coord) > .5) discard;
        #endif
        gl_FragColor = vec4(hue * gain, fade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Local weather';
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    update(time: number, exposure: number, realistic: boolean, wave: number, signal: number, storm = 0) {
      mesh.visible = realistic;
      uniforms.clock.value = time;
      uniforms.gain.value = (rain ? 1.6 : 0.76) / exposure;
      uniforms.signal.value = signal;
      const gust = wave > 0 && wave % 5 === 0 ? 1 : 0.45 + 0.4 * Math.sin(time * 0.38);
      uniforms.gust.value = gust + storm * 1.7;
      // Passing cloud shadows, restoring full sun while the relay is charged.
      const clouds = THREE.MathUtils.smoothstep(Math.sin(time * 0.21 - 1.2), 0.1, 0.94);
      return realistic ? clouds * (1 - signal) : 0;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
