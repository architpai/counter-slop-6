// What both concept viewers use: the files packed in the page, the way a hand holds a gun, and pointing a bone.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const bytes = (name: string): Uint8Array | null => {
  const node = document.querySelector(`[data-file="${name}"]`);
  return node ? Uint8Array.from(atob(node.textContent!), c => c.charCodeAt(0)) : null;
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const load = async (name: string): Promise<GLTF | null> => { const b = bytes(name); return b ? loader.parseAsync(b.buffer as ArrayBuffer, '') : null; };
export async function picture(name: string, srgb: boolean): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await createImageBitmap(new Blob([bytes(name)! as BlobPart]), { colorSpaceConversion: 'none' }));
  texture.flipY = false; texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

/** What the hand holds, as the game lays it (render/operators.ts): the grip in the fist, the other hand's hold. */
export const HOLDS = { r4c: [[0, -0.08, 0.01], [0, -0.02, 0.42]], rifle: [[0, -0.08, 0.07], [0, -0.01, 0.4]], shotgun: [[0, -0.08, -0.04], [0, -0.03, 0.32]], sniper: [[0, -0.07, -0.11], [0, -0.03, 0.34]], pistol: [[0, -0.07, 0.08], [-0.04, -0.09, 0.07]], blade: [[0, 0.01, 0], [0, 0.01, 0]] } as const;
export const FIST = new THREE.Vector3(0, -0.3, 0.02);

export const V = () => new THREE.Vector3();
export const down = new THREE.Vector3(0, -1, 0);

export function aimBone(bone: THREE.Object3D, dir: THREE.Vector3, weight: number) {
  const world = bone.getWorldQuaternion(new THREE.Quaternion()), was = bone.quaternion.clone();
  world.premultiply(new THREE.Quaternion().setFromUnitVectors(down.clone().applyQuaternion(world), dir));
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  bone.quaternion.copy(was.slerp(bone.quaternion, Math.min(1, weight)));
}

/** The left hand onto the gun: the game's two-bone reach (render/operators.ts `#reach`). */
export function reach(root: THREE.Object3D, upper: THREE.Object3D, fore: THREE.Object3D, socket: THREE.Object3D, hold: readonly (readonly number[])[], weight: number) {
  root.updateMatrixWorld(true);
  const shoulder = upper.getWorldPosition(V()), k = root.scale.x, a = 0.3 * k, b = 0.29 * k, far = (a + b) * 0.98;
  const grip = socket.localToWorld(new THREE.Vector3(...hold[0]! as [number, number, number])), target = socket.localToWorld(new THREE.Vector3(...hold[1]! as [number, number, number]));
  if (target.distanceTo(shoulder) > far) {
    const along = V().subVectors(target, grip), from = V().subVectors(grip, shoulder);
    const qa = along.lengthSq(), qb = 2 * from.dot(along), qc = from.lengthSq() - far * far, disc = qb * qb - 4 * qa * qc;
    target.copy(grip).addScaledVector(along, disc < 0 ? 0 : THREE.MathUtils.clamp((-qb + Math.sqrt(disc)) / (2 * qa), 0, 1));
  }
  const to = V().subVectors(target, shoulder), d = THREE.MathUtils.clamp(to.length(), 1e-3, a + b - 1e-3);
  to.normalize();
  const pole = new THREE.Vector3(-0.5, -1, -0.2).normalize();
  pole.addScaledVector(to, -pole.dot(to)).normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const elbow = shoulder.clone().addScaledVector(to, a * cos).addScaledVector(pole, a * sin), hand = shoulder.clone().addScaledVector(to, d);
  aimBone(upper, V().subVectors(elbow, shoulder).normalize(), weight);
  upper.updateMatrixWorld(true);
  aimBone(fore, V().subVectors(hand, fore.getWorldPosition(V())).normalize(), weight);
}
