# Map 4: SHIBUYA — layout

The design for the fourth map: Shibuya, Tokyo, today. One outdoor area (the scramble crossing and the streets
round it) and one indoor area (the station), with the real landmarks in their real order round the crossing,
built from boxes in the CounterSlop style. Distances are squeezed to fit the play space; nothing is invented
that the real place does not have.

Key `shibuya`, name **SHIBUYA**, blurb "scramble crossing · station · river walk". The code is
`src/engine/level/shibuya.ts` (geometry and markers) and `shibuya-dressing.ts` (the realistic tiers' detail); the
spec is `docs/spec/levels.md` section 11.

![The crossing from over the Hachikō plaza (Ultra)](shibuya/crossing.webp)
![The 1O9 fork, QFRONT and the NE block's screen (Ultra)](shibuya/fork.webp)

## Size and limits

- Bounds **±72** (144 m side to side; Mexico is ±62, so 1.35× the floor area, before the three indoor floors).
  The limit is the haze: `ATMOSPHERE.start` must be at least the play space's width, and at the long view
  distance (×1.3) still under 200 m (tests/atmosphere.test.ts), so 150 m is the most a map can be.
- The player is reset when Y < −12 or |X|, |Z| > 95 (levels.md §8); enemies die below Y −6; the nav grid makes
  no nodes below Y −5. The river walk at Y −3 is inside all three.
- An invisible shell: walls at ±73 from the ground to Y 60, and a lid at Y 60 (no-nav, no-grapple), as Mexico's.
- Every collider is an axis-aligned box. Round and angled shapes (the 109 tower, the station's arched roof, the
  diagonal zebra stripes) are visual shells over boxes.

North is −Z. The player starts on the Hachikō plaza, facing north at the crossing.

## Heights (the layers)

| Layer | Y | Where |
|---|---|---|
| River walk | −3 (channel bed −3.5) | Shibuya Stream, the south band |
| Street | 0 (pavements 0.15) | crossing, streets, plaza, under the tracks |
| Café floor | 5 | QFRONT 2F |
| 2F | 7 | station 2F (the mural corridor and the JR concourse), the JR platform and train |
| 3F | 13.5 | the Ginza Line platform and its viaduct |
| Roofs | 11 (Center Gai block), 14 (NE block), 18 (QFRONT), 24 (109) | stairs or grapple |

## Top-down plan (not to scale)

```
z -72 ┌────────────┬──────┬───┬────────────────┬─────┬─────────────────┬──────────┬─────────┐
      │ WN block   │ CG-W │ C │ CG-E block     │  N  │ NE2 block       │  JR      │ E block │
      │ (h 13)     │ (11) │ e │ (h 10)         │ road│ (h 9)    ↑stair │ viaduct  │ (edge)  │
      │            │ alley│ n ├── alley ───────┤     ├── alley ────────┤ deck Y 7 │         │
      │            │ stair│ t │ QFRONT (h 18)  │     │ NE block (h 14) │ train on │         │
      │            │ →roof│ e │ café 2F Y 5    │     │ big screen      │ the deck │         │
z -24 ├────────────┴──────┤ r │ big screen     │     │ roof deck       │          │         │
      │ Bunkamura-dori ═══╧═══╧════════════════╧═════╧═════════════════╡          │         │
z -16 ├──────┐  ╭───╮        ╔═══════════════════════════════════╗    │ (piers)  │         │
      │ (h14)│  │109│  W road ║      SCRAMBLE CROSSING (44 × 32)   ║════╪═ E road ═╪═ (end)  │
      │      │  ╰───╯ (h 24)  ║  bus, taxis, signals, barriers     ║    │ under    │         │
z   6 ├──────┘  Dogenzaka ═══ ╚═══════════════════════════════════╝    │ tracks   │         │
z  14 ├───────────────┬──────── Hachikō plaza: statue, kōban, trees ───┤          │         │
z  26 │ Mark City     │ STATION  G: concourse, gates, Hachikō exit     │ JR plat- │         │
      │ 2F hall       │          2F: mural corridor (windows north)    │ form 2F  │         │
      │ (h 16)        │          3F: Ginza Line platform + train ──────┼──────────┼─ viaduct│
z  50 ├───────────────┴────────── street (Y 0) ──────────────────────────┤          │         │
z  56 │ ~~~~~ Shibuya Stream: river walk Y −3, stepped terrace, channel, waterfall wall ~~~~~ │
z  72 └── Inari bridge (Y 0, west) ───────────────────────────────────────────────────────────┘
      x -72          -30         -6  6                         34  36       46        72
```

## Outdoor area

### The scramble crossing (centre)
- Asphalt square X −22..22, Z −18..14 (Y 0): white zebra bands along each side and the two diagonals.
- Cover: a city bus stopped across the middle, two taxis, a delivery van, yellow-and-black crowd barriers.
- Japanese signals: horizontal three-lamp heads on poles at each corner, pedestrian signals with the walking man.
- The kerbed pavements round it are 0.15 high, with yellow tactile paving strips.

### North row: Center Gai, QFRONT, the NE block
- **Center Gai** (X −32..−26): a 6 m shopping street running north from the crossing's north-west corner. A gate
  arch over its mouth, vertical shop signs, utility poles with tangled wires, vending machines.
- **QFRONT** (X −26..−6, Z −40..−18, 18 m): the glass building on the crossing's north side. Ground-floor shop
  open to the crossing and to Center Gai; a stair inside goes up to the **café floor at Y 5**, whose open
  glazing looks over the crossing (the famous view). The giant video screen fills the facade above. The roof
  (Y 18) is reached by grapple only.
- An alley (Z −44..−40) joins Center Gai to the north road behind QFRONT.
- **NE block** (X 6..32, Z −44..−18, 14 m): a second screen; a steel switchback fire stair in the alley behind it
  climbs to a roof deck (Y 14) over the crossing.
- **Center Gai west block** (X −46..−32): an alley off Center Gai has a steel switchback stair to its roof (Y 11), which
  looks down on Center Gai and Bunkamura-dori.

### West: the 109 fork
- The **109 tower** (here "1O9"): a round silver tower at the fork where the west road splits into
  Bunkamura-dori (north of it) and Dōgenzaka (south). Its roof (Y 24) is the highest perch, by grapple.

### East: the JR tracks
- The **JR Yamanote Line** viaduct (X 36..46) runs north to south along the whole east side, its deck at Y 7, on
  piers you can walk between at street level. The east road passes under it.
- A green-banded silver **train** stands on the deck (two cars, open doors, seats inside). Platform walkways on
  both sides at Y 7; the train's roof (Y 10.6) by grapple.
- A stair at the north end climbs from the street to the deck. The deck meets the station's 2F.

### South: Hachikō plaza and Shibuya Stream
- **Hachikō plaza** (Z 14..26): paving, the **Hachikō statue** (a sitting Akita on a stone plinth), the **kōban**
  (police box), zelkova trees in planters, and the station's Hachikō exit.
- **Shibuya Stream** (Z 56..72): the river walk 3 m below the street, the Shibuya River in a shallow channel you
  can wade, a wide stepped terrace down from the street, a waterfall wall, restaurant arcades along the south.
  **Inari bridge** carries the street over it in the west, a dark underpass below; the JR viaduct crosses it
  high in the east.

## Indoor area: Shibuya Station

The station (X −30..34, Z 26..50, 20 m) has three floors and opens to every side.

| Floor | Y | What |
|---|---|---|
| Ground | 0 | Concourse: the Hachikō exit (north), ticket gates across the middle, pillars, kiosks, an exit east under the tracks, an exit south to the street over the river walk. Two stairs up. |
| 2F | 7 | **The mural corridor** along the north side: a 6 m high hall whose glass wall looks down on the plaza and the crossing; on its inner wall a long mural in the spirit of Okamoto's *Myth of Tomorrow* (our own painting, not a copy). It continues west into **Mark City**'s 2F hall, which has a stair down to Dōgenzaka. Behind the mural, the JR concourse joins the JR platform. One stair up. |
| 3F | 13.5 | **The Ginza Line platform** under the M-shaped arched roof, with a lemon-yellow train. Its track runs east out of the station on a **viaduct over the JR tracks** to a tunnel mouth at the map edge. |

## Routes (how the fight flows)

1. **Across the crossing**: short, open, dangerous; the bus and taxis are the only cover.
2. **Center Gai → alley → north road**: close quarters behind QFRONT, round the crossing's north side.
3. **Through the station**: Hachikō exit → concourse → stairs → 2F corridor (overwatch on the plaza) → JR platform.
4. **Under the tracks**: the street under the viaduct, between the piers, east of everything.
5. **The river walk**: below the street, from Inari bridge in the west to the JR viaduct in the east; the terrace
   and the station's south exit join it to the street.
6. **High**: the JR deck and train (Y 7), the Ginza viaduct (Y 13.5), the roofs by stair (Center Gai block, NE
   block) or grapple (QFRONT, 109, the train).

## Markers

- **Player start**: (−4, 0.15, 20), the Hachikō plaza.
- **Enemy spawns** (solo waves): the street ends at the map edge (north road, Center Gai, Bunkamura-dori,
  Dōgenzaka, the east road), the JR deck's two ends, the river walk's two ends, Inari bridge's south end, the
  Ginza viaduct's tunnel mouth, inside Mark City and the station.
- **Sniper perches**: QFRONT roof, NE roof, the 109 roof, the mural corridor, the train roof, the Ginza viaduct.
- **Pickups**: spread across every layer: crossing, café, Center Gai, concourse, corridor, platform, river walk,
  JR deck.
- **Arena spawns** and **team spawns**: west team on Dōgenzaka and the 109 fork, east team under the tracks.
  Neutral point in the crossing.

## Look and mood

- A clear winter afternoon: the sun low in the south-west (about 32° up), cool blue shade in the streets, warm
  light on the north row's facades and screens. (The sky pipeline makes clear daylight at 30–55° of sun; dusk
  with neon would need a new time of day, which is a later step.)
- Palette: grey and white concrete and tile, silver glass, black asphalt with white paint, signal colours, the
  green JR band, the Ginza yellow, the crossing's screens in bright colours.
- Japanese street detail as level geometry, so every tier has it: vending machines, horizontal signals, tactile
  paving, utility poles and wires, vertical signs, the kōban's red lamp, platform screen doors on the Ginza line.
- Lettering in a 5 × 7 pixel font, built from boxes (LED-style): "1O9" down the tower's sign, "SHIBUYA" over the
  station, "HACHIKO" over the exit, "CENTER GAI" on the arch, "KOBAN" on the police box.
- Skyline beyond the edge: **Shibuya Scramble Square** over the station, Shibuya Stream's tower, Hikarie in the
  east, Cerulean Tower in the south-west.
- **Left out of the bake**: the skyline and the small detail (window bands, glass, signs, screens, lamps, wires, the
  mural, the Ginza arches) are a few merged meshes lit by the probe grid. As level geometry their hundreds of
  small faces, each a lightmap chart with its own padding, took a third of the atlas: the lightmap is 4.0 texels a
  metre (25 cm) with them out, 2.7 with them in (Downtown 5.0, its arena 4.1, Mexico 5.3).
- The realistic tiers' dressing uses the Downtown kit (AC units, pipes, meters, vents, bins, roof plant, lights
  under the JR deck) and the shared grime atlas. Health pickups are onigiri.

![The mural corridor](shibuya/corridor.webp)
![The Ginza Line platform](shibuya/platform.webp)
![Center Gai](shibuya/center-gai.webp)
![The river walk under Inari bridge](shibuya/river-walk.webp)

## Not yet (ideas for the next pass)

- Dusk with lit screens and neon: needs a new time of day (sky, bake) and an emissive material for the screens.
- Shibuya's own music (it plays the Downtown tune), and a Japan prop kit (bicycles, cones, signboards) in Blender.
- Sign text in the realistic tiers' atlas (shop names), beyond the pixel-font lettering.
- Dōtonbori as map 5, reusing this map's street detail.

## Names

Brands become parodies in the game's voice, keeping the shape and the place: "1O9" for 109, the QFRONT screen
shows our own slop ads, the mural is our own. Public places keep their names: the crossing, Hachikō, Center
Gai, Dōgenzaka, Bunkamura-dori, the JR and Ginza lines, Shibuya Stream.
