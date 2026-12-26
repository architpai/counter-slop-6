# The worlds

Something broke the walls between worlds, and everything landed Downtown. That is the whole story, and what the maps, the
menus and the characters are made from.

| Map | Style | File | What it is for |
| --- | --- | --- | --- |
| Downtown | all of them | `level/downtown.ts` + `downtown-glitch.ts` | The default. The layout is the old one, collider for collider; only what it looks like is new. |
| Continue City | gamer | `level/arcade.ts` | Going up fast: seven bounce pads, roofs joined by walks, a giant cabinet in the middle. |
| Fort Crossfire | military | `level/outpost.ts` | Long views and cover: trenches, a wreck to cross, a hangar and one catwalk over it all. |
| Grave Hollow | horror | `level/gravehollow.ts` | Close rooms joined high up: church, manor and tombs, with galleries and bridges between. |

House, Mexico and Shibuya are off the picker (`SHELVED` in `level/index.ts`). They still build, bake and pass their tests.
A stored pick of one opens Downtown. To bring one back, move its row to `LEVELS`.

## Parts

- `level/kits.ts`: the landmarks, by style (cabinets and question blocks; sandbags, tanks and razor wire; graves, dead trees
  and pumpkins) and the glitch itself (`shards`, `riftGate`). They are pictures: no colliders. `setPower` sets how bright a map's
  lights are, 1 for the night maps and a small share by day.
- `level/parts.ts`: floors, walls with openings, rails and markers for the three worlds.
- `level/planes.ts`: where two faces that look different end in one plane (a wall's top level with its roof), they would flicker
  (z-fighting), so the smaller goes 12 mm into its own piece as the map is built. Drawn faces only: colliders never move.
- `glitchDowntown` gives the west side to the gamer world, the east to the army and the north to the dead. It adds nothing that
  can be stood on or shot. `tests/level-visuals.test.ts` holds a hash of the colliders for solo and for the arena.
- Rifts and pads (`Level.rifts`, `Level.pads`, run by `game/rifts.ts`) move players only. Enemies walk.

## Making or changing a map

1. Change the builder, then `npm run -s audit -- arcade`. It walks the map from the player's start and lists every marker an
   enemy cannot walk to, everything that traps, and the spawns in plain view.
2. `npx vitest run tests/worlds.test.ts tests/boss-perches.test.ts tests/team-world.test.ts`: the same rules, plus the roof boss's
   route with the shutters down and the team bases.
3. `BLENDER=tools/blender/msi.sh npm run lightmaps -- --quick arcade` while it is moving, without `--quick` once it is not.
   Any change to static geometry or its colours needs a new bake; `tests/lightmaps.test.ts` says so.
4. `node tests/worlds.shots.mjs URL OUT arcade` for pictures. With `CS6_PREVIEW=1 CS6_VIEWS=card` it also takes the menu's picture
   (`public/maps/<map>.webp`, 1920 x 1080).
5. `npm run -s zfight -- arcade` lists surfaces that would flicker and the lines that drew them, and `node tests/zfight.check.mjs URL OUT`
   finds what flickers in the drawn picture, props and signs included.

Stairs run 0.45 m a step and the nav grid is 1 m, so a flight can miss the grid at either end. A floor's opening must start where
the top step ends, or enemies stop there.

## Light

A run has an evening, and a boss can cut the power. Both are kept weak on purpose, and `mood.night` (Continue City, Grave Hollow)
weakens them to a fifth, because those worlds are dark already. `node tests/worlds.readability.mjs URL` measures how far every enemy
stands from what is behind it, by day, at midnight and in a blackout. Run it after any change to a map's light or an enemy's colours.

## Abilities

`engine/abilities.ts` has the names, the words and the cooldowns; `game/abilities.ts` does them. One key casts. Online every
machine runs every cast, and these rules decide who does what:

- The caster's machine alone deals the damage, with a cap for each on other players (`ABILITY_PVP`).
- The machine that moves the enemies (solo, or the co-op host) holds and drags them.
- Each machine moves its own player, if the caster is their opponent.
- Shots ask `GameHooks.barrier` what stops them: the Paladin's dome stops everyone's, the King's guards only their opponents'.
- A cast from another player is checked: their own character, near them, and not sooner than most of its cooldown.

Changing character in a run or a match starts the new one on its cooldown, so there is nothing to gain by it.
`node tests/abilities.check.mjs URL solo|versus|coop` plays all eleven.

## Grapples

Every character's grapple has its own looks (`src/engine/render/grapples.ts`) and sounds (`src/engine/audio.grapples.ts`);
the operator wears the Field Grapnel. Reach, speed, breath and cooldown are the same for all (`player/grapple.ts`).

- To other players a line is never thinner than the plain rope was (`SEEN`), and they hear none of them, as before.
- In one's own view the line is small at the hand and full size 7 m out, so it stays off the aim;
  a first-person spectator sees a teammate's the same way.
- Every piece is drawn near whoever looks (`NEAR`), and one in four, longer, past that.
- The state sent between players did not change: `RemotePlayer` tells a hook that holds from one in flight by whether it moves.
- A new look needs an entry in `LOOKS` and one in `GRAPPLE_SOUNDS`; a new kind of material also goes in `grappleTemplate`,
  so the menu links it.
- Checks: `tests/grapples.test.ts`, `node tests/grapples.check.mjs URL` (a live match), `node tests/grapples.shots.mjs URL OUT` (pictures).

## Menus

`components/hud/Backdrop.tsx` draws the chosen world behind the menu with the other three showing through tears. The colours come
from `[data-world]` in `globals.css`: `--signal` and `--alarm` for the menu, `--rift-a` and `--rift-b` for the tears. The view
model says which world (`ScreenView.world`). The glitch keeps still with reduced motion, or with Flashes or Camera motion
under half.
