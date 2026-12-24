# Character model files (V12, R7)

Two sets of characters: the flat look's `public/models/tactical.glb` (below; every tier's hit areas,
and Low's look) and the realistic tiers' operators, `public/models/operators.glb` and
`operators-lod1.glb` with their maps, made by `npm run operators` from the Blender scripts in
`tools/blender/characters/` (README there).

## The enemies (the redesign)

Each enemy is the version picked in `concepts/concepts.json` (`picked`), sculpted by `tools/blender/characters/concepts/`.

```sh
BLENDER=tools/blender/msi.sh npm run concepts   # build the designs into .build/concepts (git-ignored; about three minutes)
npm run operators -- --models                   # trim them and write all three glbs and both manifests (half a minute)
node tools/characters/hits.mjs before.glb       # how much a shot can hit, against another tactical.glb (SHEET=x.png draws it)
node tests/cast.shots.mjs http://localhost:4200/ /tmp/cast attack   # every enemy in the game: stand, walk, attack or back
```

`cast.mjs` does the work: it trims each design (`BUDGET` in operators.mjs), folds its baked occlusion into its vertex
colours, unwraps it onto the shared `finish` detail maps (grain only, one tile per finish, so all enemies share one material
and 1.1 MB of maps at 2K), and splits Low's model over the game's pivots.

- **What a shot can hit** is decided there too (`BODY`, `KIND`, `STRUCK`): the body, armour and headgear count; a tent, a cape,
  the chair, debug boxes and lightning are only drawn (`-trim-` meshes, render/tactical.ts `hitRaycast`). Both the juggernaut's
  stub of a head and the mouth in its belly are headshots; so are the sentry's webcam, sign and ring light.
- `lift` in `KIND` lightens the dark parts of a design that was lost against dark backgrounds (the medic, the recruit).
- Extra bones move by name in the game as in the viewer (`sway*`, `spin*`, `jaw`: render/operators.ts `sway`).
- A design whose pivots differ from its body kind's says so in render/figure.ts `RIGS`.
- `tactical.glb` is held to 2 MB by its test and is within a few kilobytes of it: a new design needs a smaller `BUDGET`.

## The flat models (V12)

(The enemies' part of this file is made as above now; what follows holds for the player's.)

`public/models/tactical.glb` holds the player and all 22 enemies (see `assets/models/README.md` for the
models themselves). Blender's export of it is 10.4 MB and 238k triangles; the game ships it optimised
to about 1.1 MB and 115k triangles. Nothing is downloaded or hand-edited: `tools/characters/build.mjs`
rebuilds the file from the export.

## The playable characters

`src/engine/heroes.ts` lists them (id, name, line, which design, the colours of their hands). Looks only: the player's own flat
model stays underneath as what a shot meets, so all are hit the same (`tests/heroes.test.ts` casts the same shots at each).

```sh
BLENDER=tools/blender/msi.sh npm run concepts -- --players --only hero   # the designs (concepts/README.md), if .build/ is empty
npm run heroes                                                           # trim them all, seconds; `-- markvii` for one
node tools/characters/concepts/player-portraits.mjs                      # the menu's pictures
```

- Each has files of its own, fetched only for the characters in a match: `public/models/heroes/<id>.glb` (High, Ultra),
  `<id>-lod1.glb` (Medium), `<id>-low.glb` (Low, the stand-in while the others load, the legs in first person). They wear the
  enemies' `finish` maps, so no texture is added. `hero-assets.json` records sizes and triangles.
- What takes the team's colour keeps its shade in the vertex colour: `_FX` -0.1 to -0.4 on the detailed ones
  (render/materials.ts `operatorShader`), the material's name on the flat ones (render/tactical.ts `TEAM_FINISH`).
- Thin layers cross when trimmed: `CAPE`, `SINK` and `MORE` in heroes.mjs keep them apart.
- The menu shows the chosen one as its detailed model, to turn and zoom: `src/engine/render/stage.ts` (its own canvas, light
  and material, freed with the page), with `public/models/heroes/stage.glb` (the plain operator, the gun, the idle clip) that
  `npm run heroes` cuts from the shipped glbs: run it after `npm run operators` or `npm run weapons`. The portraits stay as the
  small faces and the stand-in while it loads.
- The choice is saved (`cs6_hero`) and told to the others with `look` (to the host) and `looks` (from it); an unknown id is
  the plain operator.
- To add one: a design in `hero.py`, a line in `heroes.ts`, then the two commands above.
- Checks: `tests/heroes.test.ts`, `tests/online-heroes.check.mjs` (three real players), `tests/heroes.shots.mjs` (pictures),
  `tests/character-stage.check.mjs` (the menu's model: mouse, wheel, keys, touch, and its GPU context given back).

## Rebuild

```sh
blender -b --python assets/models/build_tactical.py   # the raw export, into public/models/tactical.glb
npm run characters                                    # optimise it in place
npm run characters -- --in raw.glb                    # or from a raw export elsewhere
npm run characters -- --dry                           # report only
```

A file the script wrote carries `asset.extras.characters` and is not optimised twice. The script needs
the dev dependencies `@gltf-transform/*` and `meshoptimizer`, and no Blender. It:

1. drops `TEXCOORD_0` (the characters wear flat PBR colours, no texture) and the 132 triangles with no
   area (under 1e-10 m², in the goggles' and the view tab's thin plates);
2. simplifies every mesh with meshoptimizer to 2 mm of geometric error, below a pixel at the closest
   the game frames a figure (the model check's portrait), and the detail no figure shows at play
   distance (antenna tips, cheek vents, curled fingers, teeth) to 4 mm, their outlines kept. The mask
   shell goes from 4,140 to about 630 triangles, under the 4 mm its paint sits above it, so no brow or
   tear sinks into it (a 420-triangle shell covered the brows). Its open edges (the outline and the eye
   holes) are locked and its shading weighs ten times a plain smooth part's: at 520 triangles without
   them the chin's edge came out notched in two lobes, the eye holes lost their ovals and the inner
   faces showed creases. Flat-shaded parts are simplified on their positions
   and get their face normals back; smooth ones keep their own normals (weighed in, so a kept vertex's
   normal suits the larger faces) and their seams;
3. welds, shares identical meshes (the L/R copies and the parts every kind wears), and writes
   quantised, meshopt-compressed geometry (`KHR_mesh_quantization`, `EXT_meshopt_compression`);
4. writes `src/engine/render/character-assets.json`: the file's size and SHA-256, and its triangles
   per kind, which `tests/characters.test.ts` holds the file to (2 MB at most).

## At load

`src/engine/render/tactical.ts` merges each part (`<kind>__<part>-surface`, the tree of material batches
the exporter writes) into one mesh per rigid pivot: every material's colour, roughness, metalness and
glow move into vertex attributes and one material draws them all (`characterMat`). The nodes the game
moves while it plays (the carrier's payload, the aimbot's vent, the moderator's ring, the ragequit's
cleaver) stay nodes of their own. A humanoid is 11 meshes and its prop, and only its body, head and
legs cast shadows.
