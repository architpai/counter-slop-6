# Enemy redesign concepts

Candidate looks for the enemies, to compare with today's before any goes into the game. Nothing here is loaded by the
game and nothing in `public/` is written.

```sh
BLENDER=tools/blender/msi.sh npm run concepts                    # model everything in Blender (about three minutes), then the page
BLENDER=tools/blender/msi.sh npm run concepts -- --only heavy-a  # one version (or one enemy: heavy), then the page
npm run concepts -- --pack                                       # the page again, without Blender
node tools/characters/concepts/shots.mjs /tmp/shots grunt,heavy attack   # pictures, for checking
BLENDER=tools/blender/msi.sh npm run concepts -- --players       # the ten playable characters and their page (half a minute)
node tools/characters/concepts/serve.mjs                         # the game and both pages on http://localhost:4200
```

The result is `tools/characters/.build/concepts/enemy-concepts.html`, one self-contained page (it opens from disk). It
needs the maps of the last `npm run operators` and `npm run weapons` in their `.build` folders for today's models.

- `tools/blender/characters/concepts/`: the models. `kit.py` has the building blocks (`Model.put` a piece with a finish,
  a colour and the bones it rides); one file per enemy, versions `a`, `b` and `c`; `build.py` runs them side by side.
- `concepts.json`: names and descriptions. `viewer.ts` poses every figure with the game's own stride, clips and numbers;
  `surfaces.ts` dresses the finishes.
- `parts.py`: bodies, hands, legs and short forms shared by the second round (every enemy but the first five).
- `concepts.json` also says what was chosen (`picked`), which versions bring their own weapon or have none (`bare`), and
  which need a pose of their own (`pose`: crawler, mine, turret).
- Bones are named after the game's pivots, so most versions already move with its animation. A version's extra bones move by
  name in the viewer (`extras`: `spin*`, `turn*`, `flap*`, `sway*`, `jaw`, `lid`) and need the same in the game. `rig` in
  `concepts.json` is `new` where a version lacks pivots the game moves (checked against today's model bone by bone): it
  needs its own animation. `loose` marks the ones with only small extra parts to move.
- Every version needs new hit areas: shots are tested against the flat model (`public/models/tactical.glb`) on every tier.
  Several are far larger than today's (the tent, chair, fridge, slab, mushroom cap, wings, trolley and debug cage), so decide
  which parts count as a hit.
- They are 9,000 to 59,000 triangles, and today's operators are 9,000 to 26,000: a chosen one has to be trimmed, given a
  baked texture set and a Low-tier model before it ships.

## The playable characters

`player.py` has the ten, `people.py` their clothes and bands, `players.json` the words, `player-viewer.ts` the page
(`player-concepts.html`), `player-shots.mjs` pictures for checking them. They are main characters from the enemies' three
worlds (gamer, military, horror), each a rival to a picked enemy, and none shows a face. (A first ten, everyday people with
faces, was turned down: git history, commit b74d123.)

- Second round: the five the user picked (Respawned, Protagonist, Vanguard, Final Boss, Player One), each refined (`A`) and in
  three variations (`B`, `C`, `D`): `hero.py`, built with `forge.py` (clean two-sided cloth and plates, layered flames, `teamhot`
  for the brightest light), files `hero-<name><letter>.glb`. The page now shows these five beside their first versions.
- One skeleton (`humanoid_bones(1.0)`), one height and one hit area for all: today's flat player model. Armour, coat skirts,
  capes, horns and hats go past it (up to 14 cm at a coat's hem, 13 cm at the Final Boss's shoulder spikes) and are only drawn.
- `TEAM` pieces (finishes `team`, `teamlight`) are painted white and take the team's tone, as `player-mark` does in the game;
  `teamglow` is light in it (eyes, visors, flames, cracks). Each character has them on both arms, front and back.
- Capes, scarves, flames, fans and the skull's jaw ride extra bones (`sway*`, `spin*`, `jaw`), moved by name in the page.
- The user's eleven picks (`players.json` `picked`) are in the game: `npm run heroes` (../README.md) trims them, and
  `player-portraits.mjs` makes the menu's pictures of them from this page. Hands of their own are still to do: in first person
  they wear the player's glove and sleeve in their colours.

`serve.mjs` writes what gets picked on either page to `tools/characters/.build/concepts/picks.jsonl`.
