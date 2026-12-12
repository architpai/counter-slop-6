import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DisplayPanel } from '../types';

const posters = {
  cyan: ['NIGHT', 'LINE', '01    SHIBUYA   /   LAST TRAIN', '#14faff'],
  magenta: ['SLOP', 'SODA', '06    SUGAR FREE   /   330 ML', '#ff3cbe'],
  violet: ['GHOST', 'FM', '88.6    AFTER DARK   /   LIVE', '#9964ff'],
  accent: ['SUN', 'RAMEN', '24H    CENTER GAI   /   2F', '#ffbf35'],
} as const;
const colours = Object.keys(posters) as DisplayPanel['colour'][];

/** Draw the four original shop posters once. The animation only changes shader uniforms. */
function artwork(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const c = canvas.getContext('2d')!;
  colours.forEach((colour, i) => {
    const [title, subtitle, footer, neon] = posters[colour];
    const ink = '#14102d', paper = '#fff9df';
    c.save();
    c.translate((i % 2) * 512, Math.floor(i / 2) * 256);
    c.beginPath(); c.rect(0, 0, 512, 256); c.clip();
    c.fillStyle = neon; c.fillRect(0, 0, 512, 256);
    c.fillStyle = ink;
    for (let j = 0; j < 13; j++) c.fillRect(0, j * 17, 8 + j, 6);
    const circle = (x: number, y: number, r: number, fill: string) => {
      c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
    };
    circle(407, 104, 114, ink);
    circle(407, 104, 97, neon);
    circle(407, 104, 90, ink);
    if (colour === 'magenta') {
      c.save(); c.translate(407, 106); c.rotate(0.32);
      c.fillStyle = paper; c.fillRect(-32, -71, 64, 142);
      c.fillStyle = neon; c.fillRect(-32, -58, 64, 114);
      circle(0, -4, 25, ink); circle(-6, -10, 10, paper);
      c.fillStyle = ink; c.fillRect(-21, 38, 42, 6); c.restore();
    } else if (colour === 'cyan') {
      circle(405, 94, 68, paper); circle(427, 72, 58, ink);
      c.fillStyle = neon;
      for (let j = 0; j < 5; j++) c.fillRect(312 + j * 10, 118 + j * 12, 186 - j * 18, 6);
    } else if (colour === 'violet') {
      for (let j = -7; j <= 7; j++) {
        const h = 8 + Math.abs(Math.cos(j * 0.8)) * (67 - Math.abs(j) * 7);
        c.fillStyle = j % 2 ? neon : paper; c.fillRect(403 + j * 10, 104 - h, 6, h * 2);
      }
    } else {
      circle(407, 117, 64, paper); c.fillStyle = ink; c.fillRect(337, 50, 140, 67);
      circle(407, 70, 38, neon); c.fillStyle = neon; c.fillRect(332, 115, 150, 8);
    }
    c.fillStyle = ink; c.font = '1000 83px Arial, sans-serif';
    c.fillText(title, 28, 94, 255); c.fillText(subtitle, 28, 178, 260);
    c.fillRect(0, 213, 512, 43);
    c.fillStyle = paper; c.font = 'bold 19px monospace'; c.fillText(footer, 25, 241);
    c.fillStyle = neon; for (let x = 399; x < 498; x += 10) c.fillRect(x, 223, 6, 21);
    c.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const shared = `
  uniform sampler2D art;
  uniform float clock, power, signal;
  varying vec2 coord;
  varying vec2 cell;
  varying vec3 worldPos;
  vec3 panel(vec2 origin, vec2 p) {
    vec3 colour = texture2D(art, origin + clamp(p, 0.006, 0.994) * 0.5).rgb;
    float glint = max(0., 1. - abs(p.x + p.y * .24 - fract(clock * .17 + origin.y) * 2. + .4) * 7.);
    float bars = 1. - smoothstep(.05, .07, abs(p.y - .084));
    float sweep = smoothstep(.35, .95, cos(22. * p.x - clock * 4.));
    colour *= 1. + .38 * glint + bars * sweep * .55;
    return mix(colour, vec3(1., .66, .03), signal * bars);
  }
`;
const vertexShader = `
  attribute vec2 tile;
  varying vec2 coord;
  varying vec2 cell;
  varying vec3 worldPos;
  void main() {
    coord = uv; cell = tile; worldPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

/** The crossing's two large panels share a plane. Reflect the view ray in wet asphalt
 * and intersect it with that plane. No second scene render or screen-space history. */
const reflectionShader = shared + `
  uniform vec4 leftPanel, rightPanel;
  uniform float wall;
  float grain(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise2d(vec2 p) {
    vec2 i = floor(p), f = smoothstep(vec2(0.), vec2(1.), fract(p));
    return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
  }
  void main() {
    vec3 ray = worldPos - cameraPosition;
    if (ray.z > -.01 || ray.y >= 0.) discard;
    vec2 road = worldPos.xz;
    float pool = noise2d(road * vec2(.56, 1.3));
    float ripple = noise2d(road * vec2(5., 39.)) - .5;
    vec2 hit = worldPos.xy + vec2(ray.x, -ray.y) * ((wall - worldPos.z) / ray.z);
    hit += vec2(ripple * .8, ripple * 4. + pool * 1.2);
    vec4 box = hit.x < 0. ? leftPanel : rightPanel;
    vec2 p = (hit - box.xy) / box.zw + .5;
    vec2 edge = abs(p - .5);
    float windowMask = 1. - smoothstep(.44, .65, max(edge.x, edge.y));
    float wet = smoothstep(.38, .66, pool + ripple * .24);
    float fade = smoothstep(0., .09, min(min(coord.x, 1.-coord.x), min(coord.y, 1.-coord.y)));
    vec3 colour = panel(hit.x < 0. ? vec2(0.,.5) : vec2(.5,.5), p);
    gl_FragColor = vec4(colour * power, windowMask * fade * (.028 + .24 * wet));
  }
`;

export function installDisplays(scene: THREE.Scene, panels: DisplayPanel[]) {
  const texture = artwork();
  const uniforms = { art: { value: texture }, clock: { value: 0 }, power: { value: 1 }, signal: { value: 0 } };
  const pieces = panels.map(p => {
    const g = new THREE.PlaneGeometry(p.width, p.height).rotateY(p.yaw).translate(p.x, p.y, p.z);
    // From across town only the poster's large circular emblem is legible.
    if (p.skyline) {
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.6 + uv.getX(i) * 0.398, 0.18 + uv.getY(i) * 0.81);
    }
    const index = colours.indexOf(p.colour);
    g.setAttribute('tile', new THREE.Float32BufferAttribute(Array(4).fill([index % 2 / 2, index < 2 ? 0.5 : 0]).flat(), 2));
    return g;
  });
  const geometry = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  const signs = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: shared + `
    void main() {
      gl_FragColor = vec4(panel(cell, coord) * power, 1.);
      #include <colorspace_fragment>
    }` }));
  scene.add(signs);
  const left = panels.find(p => p.reflection === 'left'), right = panels.find(p => p.reflection === 'right');
  const reflection = left && right ? wetCrossing(left, right, uniforms) : null;
  if (reflection) scene.add(reflection);
  return {
    update(time: number, realistic: boolean, signal: number) {
      uniforms.power.value = realistic ? 24 : 1;
      uniforms.clock.value = realistic ? time : 0;
      uniforms.signal.value = signal;
      if (reflection) reflection.visible = realistic;
    },
    dispose() {
      for (const mesh of [signs, reflection]) {
        if (!mesh) continue;
        mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose();
      }
      texture.dispose();
    },
  };
}

function wetCrossing(left: DisplayPanel, right: DisplayPanel, uniforms: Record<string, THREE.IUniform>) {
  const rect = (p: DisplayPanel) => new THREE.Vector4(p.x, p.y, p.width, p.height);
  const road = new THREE.PlaneGeometry(43, 28).rotateX(-Math.PI / 2).translate(0, 0.009, -1.5);
  return new THREE.Mesh(road, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, leftPanel: { value: rect(left) }, rightPanel: { value: rect(right) }, wall: { value: left.z } },
    vertexShader: vertexShader.replace('cell = tile;', 'cell = vec2(0.);'), fragmentShader: reflectionShader,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
}
