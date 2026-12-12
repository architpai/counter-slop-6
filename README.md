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

- On waves 2 and 4 of each five-wave cycle, look for a yellow relay. Stay in the ring for two seconds for 500 base points. Jump from the green ring for extra height until the wave ends. In co-op, one player can activate it for the team.
- After clearing waves 2 and 5 of each cycle, choose an upgrade for the rest of the run. Press 1, 2 or 3, use D-pad left, down or right, or tap a card. Skipping the break or letting time run out picks the first card. Each player chooses independently.
- Clearing a boss unlocks the next wave as a starting point. Upgrades reset on a new run, including a checkpoint start.
- In Training, turn around at spawn and enter the ring to start a timed movement circuit. Follow the rings back to spawn to save your best time on this device.

Online rooms use protocol v4. Everyone should reload the game after updating.

## Controls

| Action | Keyboard / mouse | Controller |
| --- | --- | --- |
| Move / look / sprint | WASD / mouse / Shift | L stick / R stick / L3 |
| Fire / aim | LMB / RMB | R2 / L2 |
| Jump, wall jump | Space | ✕ / A |
| Slide / air dash | C or Ctrl | ○ / B |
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
