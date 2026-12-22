# Counter Slop 6

A tactical survival shooter, allegedly. Runs in the browser, no install.

**Play:** https://counter-slop-6.vercel.app

![Shibuya crossing on High](docs/screenshots/shibuya.webp)

![Downtown lift tower on High](docs/screenshots/downtown.webp)

![The House on High](docs/screenshots/house.webp)

![Mexico fruit market on High](docs/screenshots/mexico.webp)

![Main menu](docs/screenshots/menu.png)

## What it is

- Solo wave survival, online co-op survival for up to 4 players, or online deathmatch and team modes for up to 8 (peer-to-peer, no server).
- Four maps span the rooftops of **Downtown**, the rooms of **The House**, the plaza in **Mexico** and the crossing and station in **Shibuya**.
- R4-C, MP5, shotgun, sniper, pistol, LMG, combat knife. Grenades. Grapple, slide, wall jump and air dash.
- Enemies lead their shots, take cover between bursts, fan out and dodge grenades.
- Play with a mouse and keyboard, a controller or touch controls. Settings → Audio & motion saves your music, effects, ambience, camera motion and flash levels.
- Graphics presets (Settings → Graphics, auto-picked for your device): Low keeps the flat low-poly look for phones; Medium, High and Ultra go realistic (self-made Blender textures, baked light, haze, light shafts on Ultra), each setting adjustable under Advanced.

## What to look for

- Run through a window in The House or the Downtown stairwells. Enemies can break the glass too. The opening stays clear for everyone until the next run.
- On Medium or higher, rain falls around Shibuya’s covered walkways, leaves drift past the porch at The House, paper blows across Downtown and confetti floats through Mexico. Wind picks up on boss waves. Activate the relay in Mexico to see the fountain surge and turn green.
- On Medium or higher, look for tinted goggles, patches and knee pads on the [third-person player and enemy models](docs/screenshots/operators.webp). Watch their posture change as they move.
- Duck around a corner and nearby enemies will briefly search the last place they saw you. A companion who can still see you can pass along a fresh sighting. In co-op, enemies weigh visibility when choosing whom to follow.

## Survival and training

- Each five-wave cycle has three optional objectives. Hold the relay on wave 2, collect both supply caches on wave 3, then restore power or defend a generator on wave 4. Finishing an objective clears the event and turns the ring green. Jump from it for extra height until the wave ends.
- Step onto a striped lift to ride it up. Shutters open on approach and respond more slowly in lockdown. Sprint through wooden partitions and benches to clear a path for everyone. Damage persists until the run ends.
- At half health, a boss changes behavior and affects the map. A storm opens the shutters, a blackout calls the freight lift for 25 seconds before the power comes back, and a lockdown slows the doors. When the boss lineup repeats, the events rotate.
- In regular survival, enemies adapt to movement they saw in the previous wave. Watch the wave label for Split Squads, Wide Patrol or Close Pursuit. The director eases the pace when teammates go down. Daily runs skip these adjustments.
- Look down to see your stance change as you move, crouch and slide. Listen for nearby footsteps on different surfaces and the motors on lifts and shutters.
- After clearing waves 2 and 5 of each cycle, choose an upgrade for the rest of the run. Press 1, 2 or 3, use D-pad left, down or right, or tap a card. Skipping the break or letting time run out picks the first card. Each player chooses independently. Rare cards have one rank. Pair compatible upgrades to unlock Medic, Acrobat or Showtime.
- After a boss, press 4, use D-pad up or tap Extract within 12 seconds to bank 1,000 points per boss and 250 per objective. In co-op the host decides for the team. Continuing risks the bonus. Clearing a boss in regular survival unlocks the next wave as a starting point. Upgrades reset on a new run, including a checkpoint start.
- Choose Daily for a five-wave solo challenge. The map, events, enemy lineup and upgrade offers rotate at midnight UTC. Clear the boss to extract automatically. The top five scores are saved on this device.
- In Training, turn around at spawn and enter the ring to start a timed movement circuit. Follow the rings back to spawn to save your best time on this device.

Online rooms use protocol v5. Everyone should reload the game after updating.

## Controls

| Action | Keyboard / mouse | Controller |
| --- | --- | --- |
| Move / look / sprint | WASD / mouse / Shift | L stick / R stick / L3 |
| Fire / aim | LMB / RMB | R2 / L2 |
| Jump, wall jump | Space | ✕ / A |
| Slide, or hold in the air to slide on landing | C or Ctrl | ○ / B |
| Air dash | X, Alt or Shift again in the air | ○ / B in the air |
| Grapple | Q or E | L1 / LB |
| Katana slash | F | R1 / RB |
| Grenade (hold to throw further) | G | R3 or d-pad up |
| Reload / weapons | R / 1-6 or wheel | □ / △ |
| Scoreboard / pause | Tab / Esc | View / Menu |

## Run it locally

```sh
npm install
npm run dev        # http://localhost:3000
```

```sh
npm run typecheck && npm test   # tsc + vitest
npm run build                   # static export to out/
node tests/survival.check.mjs   # after building, check survival, touch controls and training
node tests/environment.check.mjs # after building, check glass, weather, restarts and map changes
npm run smoke                   # boots the engine in headless Chromium against a running dev server
```

Next.js, React, TypeScript, three.js, PeerJS. Design docs in [`docs/`](docs/ARCHITECTURE.md).
