# Moonshot: "The Slop Learns"

The vision and overall spec for what CounterSlop could become. This is a direction document, not a schedule:
the work is split into phases, and each phase ends with a gate it must pass before the next one starts.

## Vision

CounterSlop becomes the first browser shooter where **the enemy is a real learning system that the whole player
base fights together**. The world, art and maps stay handmade (every asset made in Blender by us, as today). The
enemies are small neural networks trained on how players actually play, then retrained every week. Players beat a
tactic, and the next week the Slop has learned to counter it. The satire writes itself: a human strike team against
a machine that generates endless slop.

**The world is handmade; only the enemies are learned.** No AI art, AI text or AI voices anywhere in the game. That
rule is part of the brand.

Around that core, four things only a browser game can do well:

1. **Every match, map and death is a link.** Click a link and you are playing in seconds, with no install.
2. **Players break walls, cut through them and climb everything.** Soft walls you breach with charges or cut open
   with the katana. With grapple and wall jump, that makes a vertical breach shooter that plays like no game it was
   inspired by.
3. **Players build maps in the browser, and the Slop playtests them.** A cloud farm bakes the lighting with Cycles.
   Learned bots play each map overnight and send back heatmaps and a balance report.
4. **Authoritative servers, rollback-grade netcode and replays** for public and ranked play. Private co-op stays
   peer-to-peer and free.

There is also a strategic reason. Today the core loop is a clean-room rebuild of another game's gameplay. This plan
is what turns CounterSlop into its own game.

## Starting point

| Area | Today | What blocks the moonshot |
|---|---|---|
| Simulation | `boot.ts` steps the game with a variable `dt` capped at 0.05. `Math.random` is unseeded (`util.ts`). Most sim files import `three`. | It is not deterministic and cannot run headless. That blocks replays, servers and ML training. |
| Netcode | PeerJS. The host owns the enemies. Damage is reported by the victim and clamped. | Fine with friends, not safe for ranked play. |
| AI | Utility AI with cover, shot lead and dodge, plus the endless archetypes, each with a telegraph (Breacher 0.65 s, Parry Main 1.1 s). | Good hand-written behaviour. It becomes the fallback and the reference to beat. |
| Rendering | WebGL with Low/Medium/High/Ultra tiers, baked lightmaps, KTX2 and an SSIM-gated perf loop. | Baked light cannot handle destruction. |
| Specs | Normative prose specs in `docs/spec/`. | **The hidden asset.** A spec-first codebase can be re-implemented cleanly in another language, as it already was once. |

## Pillars

### 1. Deterministic core

Everything else depends on this pillar.

- Rewrite the simulation (movement, physics, nav, weapons, enemies, game rules) as a **Rust core**. Compile it to
  WASM for the browser and to native code for servers and training. Write it from `docs/spec/`, the way the first
  build was written.
- Fixed 60 Hz tick, a seeded PRNG, and our own trig and sqrt functions, so Chrome, Safari, Firefox and native Linux
  produce **bit-identical** state hashes. WASM floats are IEEE-deterministic. JS `Math.sin` is not.
- TypeScript keeps render, audio, UI and input. three.js reads snapshots and never owns game state.
- What this gives us:
  - **A replay is an input log**, a few KB per match.
  - Killcams and spectating come almost for free.
  - The server runs the same code as the client.
  - Training runs headless, thousands of times faster than real time.

### 2. The Slop: learned enemies

- **Policy:** each archetype (rusher, Breacher, Rubberbander, flyer, boss phases) gets a small network. It sees the
  world through the player's own senses: raycasts, nav-graph tokens, sound events and squad state. Inference runs in
  WASM SIMD or WebGPU. The Low tier and weak devices keep the utility AI.
- **Training:** start with behaviour cloning from opt-in human input traces, so enemies wall-jump and grapple the
  way people do. Then add PPO self-play in a league with "exploiter" agents, so the Slop does not fall into one
  cheap strategy.
- **Fun beats winning.** Two rules keep the AI readable and fair:
  - **The specs become hard action masks.** A Breacher cannot charge without its 0.65 s warning. A Parry Main must
    show its guard. The telegraphs we already wrote are the fairness contract.
  - The reward follows a **target tension curve** (deaths per wave, near misses, time under fire), not win rate. A
    learned Director sets wave pacing from live stress signals.
- **Live loop:** each week the global model retrains on the past week's matches. An automated eval suite runs
  before every release: zero telegraph violations, the tension curve inside its band, and perf inside budget. Then
  the new model ships.
- **Patch notes are written in-world as the Slop's evolution log**, for example: "The Slop learned to bait katana
  parries with half-second fake bursts." Players will make videos about countering it. That is the marketing.
- **End of a season:** the finale boss is a policy trained against the whole player base's recorded tactics.

### 3. Destruction and verticality

This is the gameplay that makes the game ours.

- **Soft walls and floors** are pre-fractured in the Blender pipeline (Voronoi fracture in `tools/blender/`, still
  self-made). At runtime a wall swaps to its pieces, debris runs as GPU compute, and the nav mesh patches itself.
  Destruction is a deterministic sim event, so it costs almost nothing on the wire.
- **Katana cuts:** the sword already cuts bullets. Now it cuts a doorway: hold slash to draw a line, and the wall
  splits along it. With grapple and wall jump, maps become full 3D puzzles. Breaching from the roof down is the
  signature move.
- **Light that survives destruction:**
  - Ultra moves to the three.js `WebGPURenderer` (TSL) with **probe-based dynamic GI (DDGI)**, clustered lights, GPU
    culling and compute particles for blood, dust and smoke volumes.
  - Medium and High keep the baked lightmaps and patch broken areas with probes.
  - Low keeps the flat low-poly look.
  - Every feature is gated by quality tier.

### 4. Forge: maps from the browser

- An in-browser editor built on the existing box-and-dressing level format, a prop library from our own Blender
  kit, and nav generated automatically.
- **Cloud bake farm:** generalise `tools/blender/msi.sh` into a GPU job queue that runs the Cycles lightmap bake,
  encodes KTX2 and pushes to the CDN. A map becomes a URL.
- **Slop playtest:** hundreds of bot matches overnight produce kill heatmaps, unreachable spots, spawn-trap
  detection and a sightline report. No other UGC shooter has this, and it runs on pillar 2.
- The best community maps rotate into the official pool every season.

### 5. Every moment is a link

- From a cold link to the first frame in under 3 s, and into a match in under 15 s. Low-tier assets stream first and
  the higher tiers upgrade in the background.
- **Clips:** "save the last 30 s" stores the input log. The clip page re-simulates it in the browser at any quality,
  with a free cinematic camera, and exports MP4 on the client with WebCodecs. One click goes from a clip to "play
  this map" or "fight this week's Slop".
- **Servers:** authoritative servers in several regions. Client prediction and reconciliation, hitbox rewind for
  lag compensation, WebTransport datagrams with a WebSocket fallback. Server authority plus replay review is most of
  the anti-cheat.

## Flagship modes

- **Outbreak (PvE, global):** a season-long co-op campaign on a world map of districts. Every squad's result moves
  the front line. The Slop retrains on its losses. All players fight the same evolving enemy.
- **Breach (PvPvE, ranked):** two squads plus the Slop in the middle, on destructible vertical maps. The Slop
  punishes whichever team is louder. This mode is original and uses all five pillars.
- **Wave survival** stays as the solo and practice mode, now with learned enemies.

## Phases

Each phase ends with a **gate**: a measurable bar. If a phase misses its gate, we cut scope or change direction
rather than drift into the next phase.

### Phase 1: Foundation

- Rust sim core written from the specs, with parity tests against the current TS game (the same scripted scenario
  gives the same outcomes).
- Seeded RNG, fixed tick, replays in solo.
- Opt-in telemetry pipeline (consent screen, anonymised input traces).
- WebGPU renderer spike behind a flag.
- Headless trainer harness on GPU machines.

**Gate:** thousands of replays give bit-identical hashes on Chrome, Firefox, Safari and native. Headless speed is
thousands of times faster than real time.

### Phase 2: Servers and the first learned enemy

- Authoritative servers with prediction and lag compensation. P2P stays for private co-op.
- The first learned archetype is the **Rubberbander**, because learning shows most in mobility. Behaviour cloning,
  then PPO, shipped as a blind A/B test against the utility AI.

**Gate:** a clear majority of blind playtesters prefer the learned enemy. Zero telegraph violations. Fewer
hit-registration complaints than today.

**This is the most important gate.** If learned enemies are not more fun, change direction to a learned Director
with hand-written AI, and keep everything else.

### Phase 3: Destruction and WebGPU

- Fracture pipeline in Blender, soft walls, katana cuts, nav patching, DDGI on Ultra.
- One new map designed around vertical breaching.
- Extend the perf loop: SSIM gates per tier, plus frame-time budgets with destruction active.

**Gate:**
- Ultra holds 60 fps at 1440p on RTX 3060-class hardware.
- High holds 60 fps on an M1 MacBook Air.
- Low holds 60 fps on a mid-range Android phone.

### Phase 4: Forge and clips

- Editor, cloud bake queue, bot playtest reports, map links.
- Replay viewer, clip export with WebCodecs, killcams, spectating.
- Every archetype and boss moves to a learned policy.

**Gate:** a player who is not a developer builds a map and gets a baked, bot-tested, shareable link in under 30
minutes.

### Phase 5: Season 0 (closed beta)

- Outbreak world map, the weekly retrain, eval and ship loop, Breach ranked beta, Slop evolution logs.

**Gate:** the loop from retraining to a live model runs with no manual steps. Players come back after a week, and a
real share of new sessions arrive through shared links.

### Phase 6: Launch

- Season 1 and a creator program, with community maps in rotation.
- Steam wrapper (the same WASM and WebGPU build in a Tauri shell).
- Launch event, **"Humanity vs the Model"**: top squads stream live against the season-finale policy, which was
  trained on everyone.

**Gate:** players are still playing a month later, cheat reports are rare in ranked play, and a cold link reaches a
match in under 15 s for most players.

## Risks

| Risk | Answer |
|---|---|
| Learned AI is unfair, unreadable or not fun | Action masks enforce the telegraph specs. The reward is a tension curve, not win rate. The utility AI stays as the fallback. The Phase 2 gate decides. |
| Floats drift across browsers | Game logic runs only in WASM, with our own math library and hash checks in CI on every platform. |
| Server costs | Only public and ranked matches use servers. Private co-op stays P2P. |
| Safari's WebGPU gaps | The WebGL2 path stays for Low and Medium. The tiers already handle this. |
| ML clashes with the anti-slop brand | The rule is public: ML for behaviour only, never for content. Say it on the menu poster. |
| Privacy | Opt-in traces, anonymised, input only, with a published retention window. |
| Name and lineage | "Counter Slop 6" parodies two trademarked franchises, and the current loop comes from a rebuild. Before Steam or paid marketing, get a trademark review and plan for a possible rename. The original modes above put the game clear of its lineage. |

## First spikes

These three spikes answer the riskiest questions cheaply, before Phase 1 starts in full:

1. **Determinism probe:** replace `rand` and `choose` in `util.ts` and the other `Math.random` calls with one
   seeded PRNG. Record the inputs of one wave, replay them, and compare state hashes on Chrome, Safari and Firefox.
2. **Headless sim:** run one solo wave in Node on a fixed 60 Hz tick, with three.js used only for math (no
   renderer). Measure the speed-up over real time. This decides whether to port the TS sim first or go straight to
   Rust.
3. **Tiny Slop:** train one behaviour-cloning policy for the Rubberbander on the MSI's GPU from a few hours of
   recorded play. Watch it in Training mode next to the utility version. If it already feels more alive, the
   moonshot is real.

## Open decisions (★ = recommended)

1. Learned AI scope: **a) ★ enemies plus Director**, b) Director only, c) none, focus on destruction and Forge.
2. Sim rewrite: **a) ★ Rust/WASM from the specs**, b) make the TS sim deterministic and keep it.
3. Flagship competitive mode: **a) ★ PvPvE Breach**, b) pure PvP attack/defend, c) PvE only.
