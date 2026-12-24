import { Color } from 'three';
import type { BufferAttribute } from 'three';
import type { Hero } from '../heroes';
import { HAND_PAINT, HAND_SPLIT } from './materials';
import { viewHandColors } from './tactical';

/** The flat hands' colours as authored, by their attribute. */
const authored = new WeakMap<BufferAttribute, Float32Array>();
const luma = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * The hands in first person, in the colours of the character the player looks like (null: as authored): the same glove
 * and sleeve, on the realistic guns by the hands' material (render/materials.ts `handsShader`), on the flat ones by
 * their vertex colours, which only the player's own view shows.
 */
export function paintHands(hero: Hero | null): void {
  HAND_PAINT.handPaint.value = hero ? 1 : 0;
  const glove = HAND_PAINT.handGlove.value.set(hero?.glove ?? 0), sleeve = HAND_PAINT.handSleeve.value.set(hero?.sleeve ?? 0), to = new Color();
  for (const colors of viewHandColors()) {
    const array = colors.array as Float32Array;
    let was = authored.get(colors);
    if (!was) authored.set(colors, was = array.slice());
    array.set(was);
    if (hero) for (let i = 0; i < array.length; i += 3) {
      const r = was[i]!, g = was[i + 1]!, b = was[i + 2]!, cloth = (b - r) / Math.max(b, 1e-3) >= (HAND_SPLIT.from + HAND_SPLIT.to) / 2;
      to.copy(cloth ? sleeve : glove).multiplyScalar(Math.min(luma(r, g, b) / (cloth ? 0.09 : 0.05), HAND_SPLIT.most)).toArray(array, i);
    }
    colors.needsUpdate = true;
  }
}
