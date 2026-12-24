import { afterEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { buildLevel, disposeLevel } from '@/engine/level';
import { World } from '@/engine/physics';
import { Renderer, SLOT_BYTES, UPLOAD_GAP_MS, UPLOAD_SETTLE_MS } from '@/engine/render/index';
import { casterGroups, hiddenMat, realMat, realMaterials, standInMaps, surfMat, glowMat } from '@/engine/render/materials';
import { MATERIAL_COLOR, SURF } from '@/engine/render/palette';
import { PRESET_VALUES } from '@/engine/render/quality';
import {
  DEFAULT_MATERIAL, MATERIAL_SET, MATERIAL_TAGS, TEXTURE_MAPS, TEXTURE_SETS, TEXTURE_SIZE, downloadBytes, parseTextureSets,
  planarUVs, resolveMaterial, setInfo, setsFor, textureUrl,
} from '@/engine/render/surfaces';
import { TextureStreamer, textureBytes } from '@/engine/render/textures';
import type { SurfKey } from '@/engine/render/palette';
import type { Level } from '@/engine/types';

const MAPS = [['downtown', false], ['downtown', true], ['arcade', false], ['outpost', false], ['gravehollow', false], ['house', false], ['mexico', false], ['training', false]] as const;
const cleanup: (() => void)[] = [];
afterEach(() => { for (const done of cleanup.splice(0)) done(); });

function build(key: string, arena = false): Level {
  const scene = new THREE.Scene(), world = new World();
  const level = buildLevel(scene, world, key, { arena });
  cleanup.push(() => disposeLevel(scene, level));
  scene.updateMatrixWorld(true);
  return level;
}

/** The material tags a level's surfaces are drawn in on the realistic tiers. */
const tagsOf = (level: Level) => level.surfaces.flatMap(s => s.materials.filter(tag => tag !== null));
/** A mesh's materials, one per group (or one for the whole mesh). */
const looksOf = (mesh: THREE.Mesh) => [mesh.material].flat();

async function sha(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/**
 * Low's geometry per flat colour (and shadow flags), before R2: triangle count and a hash of the
 * sorted world-space triangles. Merging per (surface, tag) instead of per surface, and the
 * per-face UVs, must leave every colour's triangles exactly as they were. Downtown's two were taken again with the glitch, and
 * the three worlds' when they were made: from there on they hold what Low draws.
 * Taken again when the maps began to part their coplanar faces (level/planes.ts): every count stayed, some corners went in 12 mm.
 */
const LOW_BEFORE_R2: Record<string, Record<string, string>> = {
  downtown: {
    "263640|falsetrue": "6148:d9ea462a4ab672bb",
    "263640|truetrue": "1168:e761cef997bc33a9",
    "343a63|falsetrue": "300:3c7169e23f89f39d",
    "3e5262|falsetrue": "16:232658975fd7e5d1",
    "405562|falsetrue": "2004:198428cfefbccaae",
    "405562|truetrue": "168:438ee7d87b03e7d5",
    "40b7b7|falsetrue": "12:21128f105115be8f",
    "4f8766|falsetrue": "396:959c4ecb6e1f5344",
    "4f8766|truetrue": "48:feca48125386832c",
    "52606a|truetrue": "648:7a7ef687f9f9e95b",
    "6a4fa0|falsetrue": "84:5f23685fdcc3ce54",
    "6a4fa0|truetrue": "1584:a586d858886aed8e",
    "7c8557|falsetrue": "416:6163fc03c5734b6f",
    "7c8557|truetrue": "900:120d8a2d8289f21b",
    "868c92|falsetrue": "326:8a6a50ff7a8d62e0",
    "868c92|truetrue": "540:c0c29bb82f0aad48",
    "86ff4a|falsetrue": "248:cb4e14cd7b150983",
    "96a9b4|falsetrue": "264:2189cbab36caf1fd",
    "96a9b4|truetrue": "1144:1565b28201d5a30c",
    "9b5cff|falsetrue": "224:b0cc29798c6fb6d4",
    "9f7858|falsetrue": "156:9c7d039af4034bc9",
    "9f7858|truetrue": "216:75394fa22d5fb2c3",
    "a887b7|truetrue": "2392:7db4e733ef0fd938",
    "b0222e|falsetrue": "864:2ed04cd989d4ffc2",
    "b0222e|truetrue": "12:760ac7909e6871a7",
    "b5b7ad|truetrue": "228:613e4a55461e3c0d",
    "b7a279|falsetrue": "3904:c2752af83956664c",
    "b8c6cc|falsetrue": "4784:9e3588d4c0f621ee",
    "b8c6cc|truetrue": "6608:2d81a3e1cc09234b",
    "c87651|falsetrue": "1440:3af987a5bb2c3a19",
    "c87651|truetrue": "48:f14764ea5de12e01",
    "c96557|falsetrue": "276:78de847a29149473",
    "e1d8c3|truetrue": "1080:9477fd2229739156",
    "e5e4d9|truetrue": "66:f6cdcbcc63a8ac75",
    "e6dcc0|falsetrue": "1536:718005e48bcf3516",
    "e6dcc0|truetrue": "1980:6fd91abb5e1a8819",
    "e7b34f|falsetrue": "1844:be1b37303fc27fe1",
    "e7b34f|truetrue": "708:01846bc0ce2fed88",
    "fbfaf5|falsefalse": "3360:1dcdf3c574f31886",
    "fbfaf5|falsetrue": "1440:b5a800c00335d88a",
    "fbfaf5|truetrue": "192:979267e2e875d94b",
    "ff3cc8|falsetrue": "32:990e657e2c7b5e72",
  },
  'downtown-arena': {
    "263640|falsetrue": "4828:db0a1af8da8530ec",
    "263640|truetrue": "1332:00636415c85f82f3",
    "343a63|falsetrue": "196:0172e0e5e172f6ca",
    "3e5262|falsetrue": "16:232658975fd7e5d1",
    "405562|falsetrue": "1716:558ee4f81dfe14a0",
    "40b7b7|falsetrue": "12:21128f105115be8f",
    "4f8766|falsetrue": "188:795ba51456347008",
    "4f8766|truetrue": "12:b2c70826c66dfa15",
    "52606a|truetrue": "648:51c198c3428219de",
    "6a4fa0|falsetrue": "84:5f23685fdcc3ce54",
    "6a4fa0|truetrue": "1308:659d4353b4f7d87d",
    "7c8557|falsetrue": "236:58b3525e953fc33c",
    "7c8557|truetrue": "972:d1a409965b166ffb",
    "868c92|falsetrue": "150:15413f8b10805cc7",
    "868c92|truetrue": "612:a9cc6e69972db1a5",
    "86ff4a|falsetrue": "32:00a51f937912fe77",
    "96a9b4|falsetrue": "88:cc6d2cf7f652fd79",
    "96a9b4|truetrue": "300:117ff020ebdd1d1e",
    "9b5cff|falsetrue": "56:4ce664cc8d4ec4ae",
    "9f7858|falsetrue": "156:451701b2d44a95c3",
    "9f7858|truetrue": "48:e38b4e70fe78daaf",
    "a887b7|truetrue": "2348:6dd376e5c59b3d0f",
    "b0222e|falsetrue": "576:91335bf6f23887d4",
    "b0222e|truetrue": "12:760ac7909e6871a7",
    "b5b7ad|truetrue": "228:175e15aa658e8bd2",
    "b7a279|falsetrue": "3904:6d272422bcd7bc67",
    "b8c6cc|falsetrue": "4784:15eabb40220d786c",
    "b8c6cc|truetrue": "4472:bf9418e8b96fc2b7",
    "c87651|falsetrue": "864:c6e8f5a1164a78e3",
    "c87651|truetrue": "48:f14764ea5de12e01",
    "c96557|falsetrue": "176:cf680c518cbef5b3",
    "c96557|truetrue": "48:32d5193f61cc2e9a",
    "e1d8c3|truetrue": "1296:4e831de41f62023b",
    "e5e4d9|truetrue": "12744:652d8a10b678c5e8",
    "e6dcc0|falsetrue": "576:3e241cb108d3ab20",
    "e6dcc0|truetrue": "1980:6fd91abb5e1a8819",
    "e7b34f|falsetrue": "1172:7e053d72e76013ed",
    "e7b34f|truetrue": "3384:c6efd2da8f322219",
    "fbfaf5|falsefalse": "3360:1dcdf3c574f31886",
    "fbfaf5|falsetrue": "1224:b83b3515b4fda745",
    "fbfaf5|truetrue": "128:c9dcd8b0eecdc2bb",
    "ff3cc8|falsetrue": "32:0ae1ec9a20f1ae4a",
  },
  arcade: {
    "263640|falsetrue": "1516:d47d07279999f6cf",
    "263640|truetrue": "80:9f3f58b9c7c2b62a",
    "343a63|falsetrue": "2148:f3367bb7e8a563a7",
    "343a63|truetrue": "840:f635e465b5ba5a36",
    "405562|truetrue": "564:6622f523fd9c1535",
    "40b7b7|falsetrue": "144:6aa317b6b3d9cec6",
    "4f8766|truetrue": "480:2b5cd6f7b7a55967",
    "6a4fa0|falsetrue": "312:790fc61cd7a9bde6",
    "6a4fa0|truetrue": "1524:cc52c6e91abde03f",
    "86ff4a|falsetrue": "1444:f2aa689387153c72",
    "86ff4a|truetrue": "24:030db251d9db2cca",
    "96a9b4|truetrue": "3048:53c7ed2fa8361263",
    "9b5cff|truetrue": "144:2ed78dd61b375d16",
    "9f7858|falsetrue": "264:88525bc1a175c365",
    "9f7858|truetrue": "164:ec861906e23862a6",
    "a887b7|falsetrue": "36:ac652c0ac9760da0",
    "a887b7|truetrue": "12:f184178670d08a32",
    "b8c6cc|falsetrue": "432:2b092c67516fdad0",
    "b8c6cc|truetrue": "6420:0fa7ffb0f9f87039",
    "c87651|falsetrue": "270:182d086d41179bfd",
    "c87651|truetrue": "288:74f66d48b3122a94",
    "c96557|falsetrue": "1184:f9711844ba9f5b4b",
    "c96557|truetrue": "288:9398dcb6cff8460e",
    "e7b34f|falsetrue": "928:53bd27cc151510a0",
    "e7b34f|truetrue": "1872:7baf1248e5d7dea2",
    "fbfaf5|falsetrue": "2814:0ce8958200dc1f97",
    "ff3cc8|falsetrue": "544:2279e5fd5dc2d8a0",
    "ff3cc8|truetrue": "642:ea71295a7acca2d0",
  },
  outpost: {
    "263640|falsetrue": "10276:9df51b628bc7393e",
    "263640|truetrue": "200:573f97220cc4808a",
    "2ee6ff|falsetrue": "32:526cde225f312414",
    "40b7b7|truetrue": "24:5dacaf999f155180",
    "4f8766|falsetrue": "156:cf0d3f88082ae1ec",
    "52606a|truetrue": "12:b2f9ed2cc7eaa62f",
    "7c8557|falsetrue": "956:e002be903998ec06",
    "7c8557|truetrue": "1554:2f8b63bbf2f5b25c",
    "96a9b4|falsetrue": "1200:26529032c23f8eb6",
    "96a9b4|truetrue": "948:86393cf3283b3628",
    "9f7858|falsetrue": "2328:64f2392bf344969c",
    "9f7858|truetrue": "948:2f2efe72aea35b6f",
    "b5b7ad|truetrue": "12:f188c52e2f3c43c4",
    "b7a279|falsetrue": "12996:eca46a5b74ee3918",
    "b7a279|truetrue": "48:62e15e2484f0eaee",
    "b8c6cc|falsetrue": "47538:5b49c3b2572c751b",
    "b8c6cc|truetrue": "6444:b689c78b9774f2d3",
    "be845d|falsetrue": "324:7e5a2787ee3d8560",
    "be845d|truetrue": "108:d44c302e061128bb",
    "c87651|truetrue": "24:eb95ef42a4baa07b",
    "c96557|falsetrue": "296:7874d1236f69fd17",
    "dbc59c|falsetrue": "12:4e05db75687ad378",
    "dbc59c|truetrue": "12:f184178670d08a32",
    "e1d8c3|truetrue": "312:3c9809091f01fef3",
    "e7b34f|falsetrue": "720:364f41ddfdc6b3fb",
    "e7b34f|truetrue": "1368:9b516436dd346814",
    "fbfaf5|falsetrue": "1968:645853d54d7947ba",
    "fbfaf5|truetrue": "256:77d93408a2482aff",
  },
  gravehollow: {
    "263640|falsetrue": "50434:44bec780e4db83d9",
    "263640|truetrue": "5268:64cf8f734cc82ade",
    "343a63|falsetrue": "592:69d22396b93acd7c",
    "3e5262|falsetrue": "24:9f1e3e9b158a6512",
    "3e5262|truetrue": "116:0f1de38736646631",
    "405562|falsetrue": "3072:f295cb61b0ea25f5",
    "4f8766|falsetrue": "312:f7a9ebc34a0f9b81",
    "4f8766|truetrue": "48:77a1c1537f09eeb9",
    "6a4fa0|truetrue": "3136:c9d67e97cc8e1b78",
    "868c92|falsetrue": "1128:c2f1e026212be17d",
    "868c92|truetrue": "2440:8358ddaa8b1f1920",
    "96a9b4|falsetrue": "852:10a76582d164871d",
    "96a9b4|truetrue": "408:138d571bfa16c91e",
    "9f7858|falsetrue": "764:eec22c252503ed66",
    "9f7858|truetrue": "2616:7a4cf1432afaf954",
    "a887b7|truetrue": "828:a7233a500c118170",
    "b0222e|falsetrue": "576:cb7abdccc7c6322c",
    "b0222e|truetrue": "42:6e7d3a62cb8db673",
    "c87651|falsetrue": "3744:e3aa7ff6b7755682",
    "c87651|truetrue": "48:bb9de6a0787ecbda",
    "e6dcc0|falsetrue": "4388:da04942e8c7db7fb",
    "e6dcc0|truetrue": "2772:b0df215f14e64369",
    "e7b34f|falsetrue": "232:1681f81336ba8b1f",
    "e7b34f|truetrue": "1344:a95ced5b51706675",
  },
  house: {
    "263640|truetrue": "816:b0f6f5ba98ee4b75",
    "3e5262|truetrue": "204:4e7f70e98c5953bc",
    "405562|truetrue": "24:cef0e352d3f19520",
    "40b7b7|truetrue": "12:4845aa50ff57ded4",
    "4f8766|truetrue": "1248:83c5a0cdbad4c6e8",
    "52606a|truetrue": "456:1d2aad3004d92d46",
    "829b65|truetrue": "120:2468435a0fb37d6e",
    "96a9b4|truetrue": "228:ec66a52944df9b7f",
    "9f7858|truetrue": "2164:ddd641fa49b3ff99",
    "a887b7|truetrue": "24:1ccbd8d5a60287b7",
    "b5b7ad|truetrue": "156:02fa008701e39c96",
    "b8c6cc|truetrue": "392:528e0970efe02ffc",
    "c96557|truetrue": "104:996a1806ac12fbc5",
    "d9dcd5|truetrue": "2316:c7827a594fc61431",
    "e5e4d9|truetrue": "12:311bcc52c807d89c",
    "e7b34f|truetrue": "804:5f927c1f1bfddce3",
    "f0e6d2|truetrue": "1888:2473d2ff2a2c9b42",
    "fbfaf5|falsefalse": "1600:2f11939230f59ea8",
  },
  mexico: {
    "263640|truetrue": "5656:74e488d4eb2e116c",
    "40b7b7|truetrue": "272:ea045cd2c1de73a3",
    "4f8766|truetrue": "2684:6ca2e4c2e05cf1b1",
    "9f7858|truetrue": "912:3c1fe97d0e701ae9",
    "a887b7|truetrue": "2480:ee54a72c5abb475a",
    "be845d|truetrue": "1184:046d8aabd9104c49",
    "c87651|truetrue": "1276:576ac68e8a33f448",
    "d9dcd5|truetrue": "24:d82a41a4d6fda213",
    "dbc59c|truetrue": "324:12e885c38797dac7",
    "e1d8c3|truetrue": "3828:21d2db3775023aed",
    "e5bd92|truetrue": "72:7922e2604ce53df5",
    "e5e4d9|truetrue": "114:357a2739310f12e2",
    "e7b34f|truetrue": "5520:3375275e652c628f",
    "f0e6d2|truetrue": "392:2153c8628558336d",
  },
  training: {
    "263640|truetrue": "12:bcaccd974ac03ece",
    "96a9b4|truetrue": "180:562477ea56e0e124",
    "b8c6cc|truetrue": "396:a0d895119cafb212",
    "e1d8c3|truetrue": "12:6c2a3af72f244800",
    "e5e4d9|truetrue": "48:830614be849c8ee4",
    "e7b34f|truetrue": "264:9a035e341033005e",
  },
};

test('Low draws every map exactly as before the material tags', async () => {
  for (const [key, arena] of MAPS) {
    const level = build(key, arena);
    const tris = new Map<string, string[]>();
    const p = new THREE.Vector3(), r = (v: number) => (Math.round(v * 1e4) / 1e4).toFixed(4);
    // Mexico's breakable parts are read where they stand in their props (hidden): the batches Low draws them from
    // (V19) hold the same triangles in float32 world space, which the next test checks against them.
    for (const root of level.meshes) root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.name === 'breakables' || !(mesh.material instanceof THREE.MeshLambertMaterial)) return;
      const id = `${mesh.material.color.getHexString()}|${mesh.castShadow}${mesh.receiveShadow}`;
      let list = tris.get(id);
      if (!list) tris.set(id, list = []);
      const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
      const n = index ? index.count : position.count;
      for (let i = 0; i < n; i += 3) {
        const corners: string[] = [];
        for (let j = 0; j < 3; j++) {
          p.fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(mesh.matrixWorld);
          corners.push(`${r(p.x)},${r(p.y)},${r(p.z)}`);
        }
        list.push(corners.join('|'));
      }
    });
    const actual: Record<string, string> = {};
    for (const [id, list] of [...tris].sort()) actual[id] = `${list.length}:${await sha(list.sort().join('\n'))}`;
    expect(actual, `${key}${arena ? ' arena' : ''}`).toEqual(LOW_BEFORE_R2[`${key}${arena ? '-arena' : ''}`]);
    // Built in the flat palette: each surface mesh wears its key's shared Lambert; realistic-only trim (R6) is hidden.
    for (const { mesh, surf, realOnly, glow } of level.surfaces) expect(mesh.material).toBe(realOnly ? hiddenMat() : glow ? glowMat(surf) : surfMat(surf));
  }
});

test('every tag the maps use resolves to a texture set, a colour and a stand-in', () => {
  const used = new Set<string>();
  for (const [key, arena] of MAPS) {
    const level = build(key, arena);
    expect(level.surfaces.length, key).toBeGreaterThan(0);
    for (const { mesh, surf, materials } of level.surfaces) for (const material of materials) {
      if (material === null) continue;
      expect(MATERIAL_TAGS).toContain(material);
      expect(Object.hasOwn(SURF, surf)).toBe(true);
      used.add(material);
      const real = resolveMaterial(material, surf);
      expect(real.set).toBe(MATERIAL_SET[material]);
      expect(real.color).toBe(MATERIAL_COLOR[material] ?? SURF[surf]);
      const info = setInfo(real.set);
      // The texture tints to the tag's colour: the stand-in (the set's mean) times the material colour.
      const mat = realMat(real, info), standIn = standInMaps(real.set, info);
      expect(mat.map).toBeInstanceOf(THREE.Texture);
      const target = new THREE.Color(real.color);
      expect(mat.color.r * info.albedo[0]).toBeCloseTo(target.r, 5);
      expect(mat.color.b * info.albedo[2]).toBeCloseTo(target.b, 5);
      expect(standIn.albedo.image.width).toBe(1);
      // Every piece has a UV set in its material's tile.
      expect(mesh.geometry.getAttribute('uv')?.count).toBe(mesh.geometry.getAttribute('position').count);
    }
  }
  // Every tag, set and default is used or reachable; the palette and the manifest cover all of them.
  for (const tag of MATERIAL_TAGS) expect(Object.hasOwn(MATERIAL_COLOR, tag), tag).toBe(true);
  for (const set of TEXTURE_SETS) expect(setInfo(set).tile).toBeGreaterThan(0);
  for (const set of TEXTURE_SETS) expect(Object.values(MATERIAL_SET)).toContain(set);
  for (const key of Object.keys(SURF) as SurfKey[]) expect(MATERIAL_TAGS).toContain(DEFAULT_MATERIAL[key]);
  expect([...used].sort()).toEqual([...MATERIAL_TAGS].sort());
  // Trim wins the reveal faces it shares with its wall on the realistic tiers (a polygon offset,
  // no geometry change); nothing else is offset.
  const trim = realMat(resolveMaterial('painted-wood', 'siding'), setInfo('paint'));
  expect([trim.polygonOffset, trim.polygonOffsetFactor, trim.polygonOffsetUnits]).toEqual([true, -1, -1]);
  expect(realMat(resolveMaterial('plaster', 'plaster'), setInfo('plaster')).polygonOffset).toBe(false);
  // Tags with their own colour share one material across surfaces; painted ones split by colour.
  expect(resolveMaterial('brick', 'blockAlt').key).toBe(resolveMaterial('brick', 'wood').key);
  expect(resolveMaterial('painted-metal', 'hot').key).not.toBe(resolveMaterial('painted-metal', 'accent').key);
  expect(() => parseTextureSets({ sets: { x: { tile: 1 } } })).toThrow();
});

test('planar UVs: metres over the tile, v up walls, no stretch on slopes, seamless across boxes', () => {
  const uvs = (geometry: THREE.BufferGeometry, tile: number) => {
    const flat = geometry.toNonIndexed();
    planarUVs(flat, tile);
    return { flat, uv: flat.getAttribute('uv'), pos: flat.getAttribute('position') };
  };
  // A 2 m box at (10, 1, 4) with a 0.5 m tile: every face maps its own two axes, one tile per 0.5 m.
  const { uv, pos } = uvs(new THREE.BoxGeometry(2, 2, 2).translate(10, 1, 4), 0.5);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, i), b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(p.subVectors(a, b)).normalize();
    for (let k = 0; k < 3; k++) {
      p.fromBufferAttribute(pos, i + k);
      const u = uv.getX(i + k), v = uv.getY(i + k);
      if (Math.abs(n.y) > 0.9) {
        expect(u).toBeCloseTo(p.x / 0.5, 5);
        expect(v).toBeCloseTo(-n.y * p.z / 0.5, 5);
      } else {
        // Walls: v is height, u runs along the wall.
        expect(v).toBeCloseTo(p.y / 0.5, 5);
        expect(u).toBeCloseTo(Math.abs(n.x) > 0.9 ? -n.x * p.z / 0.5 : n.z * p.x / 0.5, 5);
      }
    }
  }
  // A roof pitched 30 degrees: distances in UV times the tile equal distances on the face.
  const roof = uvs(new THREE.BoxGeometry(6, 0.2, 4).rotateX(Math.PI / 6), 2);
  for (let i = 0; i < roof.pos.count; i += 3) {
    for (const [j, k] of [[0, 1], [1, 2], [2, 0]] as const) {
      const d = new THREE.Vector3().fromBufferAttribute(roof.pos, i + j).distanceTo(new THREE.Vector3().fromBufferAttribute(roof.pos, i + k));
      const du = Math.hypot(roof.uv.getX(i + j) - roof.uv.getX(i + k), roof.uv.getY(i + j) - roof.uv.getY(i + k));
      expect(du * 2).toBeCloseTo(d, 4);
    }
  }
  // Two boxes side by side share one texture across the joint: same UV at the same point.
  const left = uvs(new THREE.BoxGeometry(1, 1, 1).translate(-0.5, 0, 0), 1), right = uvs(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0), 1);
  const topAt = (g: ReturnType<typeof uvs>, x: number, z: number) => {
    for (let i = 0; i < g.pos.count; i++) {
      // Top faces only: all three corners of the triangle at y = 0.5.
      const first = i - (i % 3);
      if (![0, 1, 2].every(k => Math.abs(g.pos.getY(first + k) - 0.5) < 1e-6)) continue;
      if (Math.abs(g.pos.getX(i) - x) < 1e-6 && Math.abs(g.pos.getZ(i) - z) < 1e-6) return [g.uv.getX(i), g.uv.getY(i)];
    }
    return null;
  };
  expect(topAt(left, 0, 0.5)).toEqual(topAt(right, 0, 0.5));
  // A box keeps its index (its faces share no vertices) and gets the same coordinates as split up.
  const indexed = new THREE.BoxGeometry(2, 2, 2).translate(10, 1, 4);
  expect(planarUVs(indexed, 0.5)).toBe(true);
  expect(indexed.index).not.toBeNull();
  const split = indexed.toNonIndexed(), splitUv = uvs(indexed, 0.5).uv, uv2 = indexed.getAttribute('uv');
  for (let i = 0; i < split.getAttribute('position').count; i++) {
    const vertex = indexed.index!.getX(i);
    expect(uv2.getX(vertex)).toBeCloseTo(splitUv.getX(i), 5);
    expect(uv2.getY(vertex)).toBeCloseTo(splitUv.getY(i), 5);
  }
  // A smooth sphere shares vertices across facets: nothing is written, the caller splits it.
  const sphere = new THREE.SphereGeometry(1, 8, 6), own = sphere.getAttribute('uv');
  expect(planarUVs(sphere, 1)).toBe(false);
  expect(sphere.getAttribute('uv')).toBe(own);
});

test('Low draws one merged mesh per surface key; the realistic tiers draw one group per tag and hide flat-only joints', () => {
  const level = build('mexico');
  // Merged meshes carry one group per tag (a loose primitive keeps its own groups, if any, and one tag);
  // realistic-only trim (R6) merges the same way into meshes of its own, and so do the breakable props (V19).
  for (const realOnly of [false, true]) {
    const merged = level.surfaces.filter(s => s.static && s.mesh.geometry.groups.length === s.materials.length && !!s.realOnly === realOnly);
    expect(merged.length).toBe(new Set(merged.map(s => s.surf)).size);
  }
  const batches = level.surfaces.filter(s => s.mesh.name === 'breakables');
  expect(batches.length).toBe(new Set(batches.map(s => s.surf)).size);
  for (const { mesh, materials } of batches) expect(mesh.geometry.groups.length).toBe(materials.length);
  const merged = level.surfaces.filter(s => s.static && s.mesh.geometry.groups.length === s.materials.length && !s.realOnly);
  expect(merged.length).toBeLessThan(20);
  for (const { mesh, materials } of merged) {
    // Every triangle is in exactly one group, in order, and the geometry is indexed.
    const groups = mesh.geometry.groups;
    groups.forEach((g, i) => expect(g.materialIndex).toBe(i));
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(mesh.geometry.index!.count);
    expect(new Set(materials).size).toBe(materials.length);
  }
  // The plaza's sand joints are flat-only.
  expect(level.surfaces.find(s => s.surf === 'sand')?.materials).toContain(null);
});

test('the shadow pass draws each run of visible groups once, skipping the hidden ones', () => {
  const a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial(), hidden = hiddenMat();
  const groups = ([[0, 6, 0], [6, 3, 1], [9, 12, 2], [21, 3, 0]] as const).map(([start, count, materialIndex]) => ({ start, count, materialIndex }));
  expect(casterGroups(groups, [a, b, hidden])).toEqual([{ start: 0, count: 9, materialIndex: 0 }, { start: 21, count: 3, materialIndex: 0 }]);
  expect(casterGroups(groups, [a, b, a])).toEqual([{ start: 0, count: 24, materialIndex: 0 }]);
  expect(casterGroups(groups, [hidden, hidden, hidden])).toEqual([]);
});

test('the drones cast no shadow on the realistic tiers, and do again on Low', () => {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const renderer = new Renderer(canvas);
  cleanup.push(() => { renderer.dispose(); canvas.remove(); });
  const level = build('downtown');
  // `moving` is also what the glitch hangs in the air (`unbakedDetail`): never baked.
  const own = new Set(level.movers.map(m => m.mesh)), drones = level.surfaces.filter(s => own.has(s.mesh)), rest = level.surfaces.filter(s => !s.moving);
  expect(drones).toHaveLength(level.movers.length);
  renderer.setSurfaces(level.surfaces);
  const casting = (list: typeof drones) => list.map(s => s.mesh.castShadow);
  const before = casting(rest);
  for (const [preset, cast] of [['medium', false], ['low', true], ['ultra', false], ['low', true]] as const) {
    renderer.applyQuality(PRESET_VALUES[preset]);
    expect(casting(drones), preset).toEqual(drones.map(() => cast));
    expect(casting(rest), preset).toEqual(before);
  }
});

test('each tier streams its own size, and every file is where the URL says, within the per-map budget', async () => {
  expect(TEXTURE_SIZE[PRESET_VALUES.medium.textures]).toBe(512);
  expect(TEXTURE_SIZE[PRESET_VALUES.high.textures]).toBe(1024);
  expect(TEXTURE_SIZE[PRESET_VALUES.ultra.textures]).toBe(2048);
  expect(textureUrl('brick', 1024, 'normal')).toBe('/textures/1024/brick-normal.ktx2');
  // docs/VISUALS.md R2: per-map download at most 8 MB on Medium, 20 on High, 45 on Ultra.
  const budget = { 512: 8e6, 1024: 20e6, 2048: 45e6 } as const;
  for (const [key, arena] of MAPS) {
    const sets = setsFor(tagsOf(build(key, arena)));
    for (const size of [512, 1024, 2048] as const) expect(downloadBytes(sets, size), `${key} ${size}`).toBeLessThanOrEqual(budget[size]);
  }
  // The manifest's sizes are the files' sizes (so the budget above is real), for every set and size.
  for (const set of TEXTURE_SETS) {
    for (const size of [512, 1024, 2048] as const) {
      const lengths = await Promise.all(TEXTURE_MAPS.map(async map => {
        const response = await fetch(textureUrl(set, size, map));
        expect(response.ok, textureUrl(set, size, map)).toBe(true);
        return (await response.arrayBuffer()).byteLength;
      }));
      expect(lengths, `${set} ${size}`).toEqual(setInfo(set).bytes[`${size}`]);
    }
  }
});

/** A loader that makes compressed textures (one 1 KB mip) on demand and counts what is alive. */
function fakeLoader() {
  const alive = new Set<THREE.Texture>();
  const pending: (() => void)[] = [];
  const load = (url: string) => new Promise<THREE.Texture>(resolve => {
    pending.push(() => {
      const mip = { data: new Uint8Array(1024), width: 32, height: 32 } as unknown as ImageData;
      const texture = new THREE.CompressedTexture([mip], 32, 32, THREE.RGBA_S3TC_DXT1_Format);
      texture.name = url;
      alive.add(texture);
      texture.addEventListener('dispose', () => alive.delete(texture));
      resolve(texture);
    });
  });
  const flush = async () => { while (pending.length) pending.shift()!(); await new Promise(r => setTimeout(r, 0)); };
  return { load, alive, flush };
}

test('streaming: nothing reaches the GPU before pump, sets swap together, and nothing leaks', async () => {
  const { load, alive, flush } = fakeLoader();
  const upload = vi.fn();
  const streamer = new TextureStreamer(load, upload);
  streamer.want(['brick', 'asphalt'], 512);
  expect(streamer.ready).toBe(false);
  await flush();
  expect(upload).not.toHaveBeenCalled();
  expect(streamer.maps('brick')).toBeNull();
  // One map per pump; once on the GPU its CPU copy is gone, and its size is still counted.
  expect(streamer.pump()).toBe(1024);
  expect(upload).toHaveBeenCalledTimes(1);
  const first = upload.mock.calls[0]![0] as THREE.CompressedTexture;
  expect(first.mipmaps).toEqual([]);
  expect(first.image.width).toBe(32);
  expect(streamer.residentBytes).toBe(1024);
  while (!streamer.ready) streamer.pump();
  expect(upload).toHaveBeenCalledTimes(6);
  expect(streamer.residentBytes).toBe(6 * 1024);
  expect(streamer.pump()).toBe(0);
  expect(streamer.maps('brick')?.albedo.name).toBe('/textures/512/brick-albedo.ktx2');
  // Only wanted sets are handed out, even while an unwanted one is still alive.
  expect(streamer.maps('sand')).toBeNull();
  // A bigger size: the 512 set stays alive (still on screen) until the 1024 one is in and pruned.
  streamer.want(['brick', 'asphalt'], 1024);
  expect(streamer.ready).toBe(false);
  expect(alive.size).toBe(6);
  await flush();
  while (!streamer.ready) streamer.pump();
  expect(streamer.ready).toBe(true);
  expect(alive.size).toBe(12);
  streamer.prune();
  expect(alive.size).toBe(6);
  expect([...alive].every(t => t.name.includes('/1024/'))).toBe(true);
  // Another map sharing one set: the shared set is not fetched again, and the other one is
  // freed at once, not when the new map's sets are in (no material of the new map wears it).
  streamer.want(['brick', 'sand'], 1024);
  expect([...alive].map(t => t.name).sort()).toEqual(TEXTURE_MAPS.map(m => `/textures/1024/brick-${m}.ktx2`).sort());
  await flush();
  while (!streamer.ready) streamer.pump();
  streamer.prune();
  expect([...alive].map(t => t.name).sort()).toEqual(TEXTURE_MAPS.flatMap(m => ['brick', 'sand'].map(s => `/textures/1024/${s}-${m}.ktx2`)).sort());
  // A download that lands after its set was dropped is freed on arrival.
  streamer.want(['grass'], 1024);
  streamer.clear();
  await flush();
  expect(alive.size).toBe(0);
  expect(streamer.textureCount).toBe(0);
  // A failed set counts as done, so the others still swap in.
  let offline = true;
  const failing = new TextureStreamer(url => (offline && url.includes('sand') ? Promise.reject(new Error('404')) : load(url)), upload);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  failing.want(['sand', 'brick'], 512);
  await flush();
  while (!failing.ready) failing.pump();
  expect(failing.ready).toBe(true);
  expect(failing.maps('sand')).toBeNull();
  // Asked again (the next level load), a failed set is fetched again; the warning is not repeated.
  failing.want(['sand', 'brick'], 512);
  await flush();
  expect(failing.ready).toBe(true);
  expect(warn).toHaveBeenCalledTimes(1);
  offline = false;
  failing.want(['sand', 'brick'], 512);
  expect(failing.ready).toBe(false);
  await flush();
  while (!failing.ready) failing.pump();
  expect(failing.maps('sand')?.albedo.name).toBe('/textures/512/sand-albedo.ktx2');
  failing.clear();
  expect(alive.size).toBe(0);
});

test('the renderer textures the level on realistic tiers, frees it all on Low, and between maps', async () => {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const renderer = new Renderer(canvas);
  cleanup.push(() => { renderer.dispose(); canvas.remove(); });
  const fx = { hurt: 0, flash: 0, slow: 0, lowHp: 0 };
  const training = build('training');
  renderer.setSurfaces(training.surfaces);
  renderer.applyQuality(PRESET_VALUES.low);
  renderer.render(0, fx);
  expect(renderer.texturesPending).toBe(false);
  expect(renderer.textureStats.textures).toBe(0);
  for (const { mesh, surf } of training.surfaces) expect(mesh.material).toBe(surfMat(surf));

  renderer.applyQuality(PRESET_VALUES.medium);
  for (const { mesh } of training.surfaces) for (const look of looksOf(mesh)) expect(look).toBeInstanceOf(THREE.MeshStandardMaterial);
  expect(renderer.texturesPending).toBe(true);
  const settle = async () => {
    for (let i = 0; i < 3000 && renderer.texturesPending; i++) { renderer.render(0, fx); await new Promise(r => setTimeout(r, 2)); }
    expect(renderer.texturesPending).toBe(false);
  };
  await settle();
  const sets = setsFor(tagsOf(training));
  expect(renderer.textureStats.textures).toBe(3 * sets.length);
  for (const { mesh } of training.surfaces) {
    for (const material of looksOf(mesh) as THREE.MeshStandardMaterial[]) {
      expect(material.map).toBeInstanceOf(THREE.CompressedTexture);
      expect(material.map!.image.width).toBe(512);
      // On the GPU only: the streamer freed the mip data after the upload.
      expect((material.map as THREE.CompressedTexture).mipmaps).toEqual([]);
    }
    // The shadow pass never samples a streamed map (materials.ts `levelDepthMat`).
    expect(mesh.customDepthMaterial).toBeDefined();
  }

  // Low -> realistic -> Low leaves nothing behind on the GPU: no freed map comes back
  // through three's shared shadow material (three frames draw the shadow map at least once).
  // Only the level's surfaces, so the last shadow caster is always a textured one.
  const casters = training.surfaces.map(s => s.mesh).filter(mesh => training.meshes.includes(mesh));
  renderer.scene.add(...casters);
  renderer.camera.position.set(0, 12, 30);
  renderer.camera.lookAt(0, 0, 0);
  const frames = () => { for (let i = 0; i < 3; i++) renderer.render(0, fx); return renderer.three.info.memory.textures; };
  const trip = async () => {
    renderer.applyQuality(PRESET_VALUES.medium);
    await settle();
    frames();
    renderer.applyQuality(PRESET_VALUES.low);
    return frames();
  };
  // The 1 x 1 stand-ins stay for good: they are first drawn, and uploaded, while the second trip streams.
  await trip();
  const before = await trip();
  for (let i = 0; i < 2; i++) expect(await trip(), `trip ${i}`).toBe(before);
  renderer.scene.remove(...casters);
  renderer.applyQuality(PRESET_VALUES.medium);
  await settle();

  // Another map: only its own sets stay; the training-only ones are freed with the first frame
  // (not once the house's sets are in), and no material keeps one.
  const house = build('house');
  renderer.setSurfaces(house.surfaces);
  renderer.render(0, fx);
  const houseSets = setsFor(tagsOf(house));
  const owned = (t: THREE.Texture | null) => t !== null && renderer._textures!.owns(t);
  const wornOrStandIn = () => {
    for (const material of realMaterials()) {
      const set = material.userData.set as (typeof TEXTURE_SETS)[number];
      expect(owned(material.map) || material.map === standInMaps(set, setInfo(set)).albedo).toBe(true);
    }
  };
  expect(renderer.textureStats.textures).toBe(3 * sets.filter(set => houseSets.includes(set)).length);
  wornOrStandIn();
  await settle();
  expect(renderer.textureStats.textures).toBe(3 * houseSets.length);
  wornOrStandIn();

  // Every shadow light draws a multi-tag mesh once per run of visible groups (materials.ts
  // `casterGroups`), not once per group; the main pass still draws a group per tag, and the
  // mesh keeps its own materials and groups.
  const merged = house.surfaces.map(s => s.mesh).filter(mesh => Array.isArray(mesh.material));
  const draws = merged.map(mesh => {
    const count = { mesh, material: mesh.material, groups: mesh.geometry.groups, shadow: 0, main: 0 };
    mesh.frustumCulled = false;
    mesh.onBeforeShadow = () => { count.shadow++; };
    mesh.onBeforeRender = () => { count.main++; };
    return count;
  });
  renderer.scene.add(...merged);
  renderer._frame = renderer._shadowEvery - 1;
  renderer.render(0, fx);
  const lights = [renderer.sun, ...renderer.cascades].filter(light => light.castShadow).length;
  expect(lights).toBeGreaterThan(0);
  let saved = 0;
  for (const { mesh, material, groups, shadow, main } of draws) {
    const looks = looksOf(mesh), runs = casterGroups(groups, looks).length;
    expect(shadow).toBe(lights * runs);
    expect(main).toBeGreaterThanOrEqual(groups.filter(g => looks[g.materialIndex!]!.visible).length);
    expect(mesh.material).toBe(material);
    expect(mesh.geometry.groups).toBe(groups);
    saved += groups.length - runs;
    mesh.onBeforeShadow = mesh.onBeforeRender = () => {};
    mesh.frustumCulled = true;
  }
  expect(saved).toBeGreaterThan(merged.length);
  renderer.scene.remove(...merged);

  // A bigger texture size swaps once the new size is in, then frees the old one. The maps go up
  // in slots spaced in time whatever the frame rate: the first after the settle, the rest at least
  // `UPLOAD_GAP_MS` apart (render/index.ts); a slot holding several maps sums to `SLOT_BYTES` at most.
  const uploads: { at: number; frame: number; bytes: number }[] = [], initTexture = renderer.three.initTexture.bind(renderer.three);
  renderer.three.initTexture = texture => { uploads.push({ at: performance.now(), frame: renderer._frame, bytes: textureBytes(texture) }); initTexture(texture); };
  const asked = performance.now();
  renderer.applyQuality({ ...PRESET_VALUES.medium, textures: 'medium' });
  await settle();
  renderer.three.initTexture = initTexture;
  expect(uploads.length).toBeGreaterThan(0);
  expect(uploads[0]!.at - asked).toBeGreaterThanOrEqual(UPLOAD_SETTLE_MS);
  const slots: (typeof uploads)[] = [];
  for (const upload of uploads) {
    if (slots.at(-1)?.[0]!.frame === upload.frame) slots.at(-1)!.push(upload);
    else slots.push([upload]);
  }
  for (let i = 1; i < slots.length; i++) expect(slots[i]![0]!.at - slots[i - 1]![0]!.at).toBeGreaterThanOrEqual(UPLOAD_GAP_MS);
  for (const slot of slots) if (slot.length > 1) expect(slot.reduce((n, upload) => n + upload.bytes, 0)).toBeLessThanOrEqual(SLOT_BYTES);
  expect(renderer.textureStats.textures).toBe(3 * houseSets.length);
  expect((looksOf(house.surfaces[0]!.mesh)[0] as THREE.MeshStandardMaterial).map!.image.width).toBe(1024);

  // Low: the flat palette again, and every streamed texture gone.
  renderer.applyQuality(PRESET_VALUES.low);
  for (const { mesh, surf, realOnly } of house.surfaces) expect(mesh.material).toBe(realOnly ? hiddenMat() : surfMat(surf));
  expect(renderer.textureStats.textures).toBe(0);
  expect(renderer._textures).toBeNull();
  for (const material of realMaterials()) {
    const set = material.userData.set as (typeof TEXTURE_SETS)[number];
    expect(material.map).toBe(standInMaps(set, setInfo(set)).albedo);
  }

// About 22-33 s alone: the uploads are paced in wall-clock time, and the full suite's parallel files
// slow each render, which took it past 60 s (at phase 4's commit too), and to 117 s at 4d01b4c.
}, 240_000);
