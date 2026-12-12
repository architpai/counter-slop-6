# Map 4: SHIBUYA — layout

The design for the fourth map: Shibuya, Tokyo, today. One outdoor area (the scramble crossing and the streets
round it) and one indoor area (the station), with the real landmarks in their real order round the crossing,
built from boxes in the CounterSlop style. Distances are squeezed to fit the play space; nothing is invented
that the real place does not have.

Key `shibuya`, name **SHIBUYA**, blurb "the scramble crossing". The code is
`src/engine/level/shibuya.ts` (geometry and markers) and `shibuya-dressing.ts` (the realistic tiers' detail); the
spec is `docs/spec/levels.md` section 11.

The crossing signs share a poster texture. Medium, High and Ultra animate the panels and reflect the two main signs on wet asphalt. Low keeps the posters still. The yellow footer tracks relay progress on every preset.

![The crossing on High](screenshots/shibuya.webp)
![The 1O9 fork, QFRONT and the NE block's screen (Ultra)](shibuya/fork.webp)

## Size and limits

- Bounds **±60** (120 m side to side; Mexico is ±62). A player can walk on about 16,600 m² (Mexico 15,250, Downtown
  13,400), a third of it on the upper floors, and enemies start 62 m from the player start on average (Mexico 64).
  The first build was ±72 (21,700 m²) and played too big; this one keeps every landmark and the crossing's size and
  moves the rest closer.
- The limit is the haze: `ATMOSPHERE.start` must be at least the play space's width, and at the long view
  distance (×1.3) still under 200 m (tests/atmosphere.test.ts), so 150 m is the most a map can be.
- The player is reset when Y < −12 or |X|, |Z| > 95 (levels.md §8); enemies die below Y −6; the nav grid makes
  no nodes below Y −5. The river walk at Y −3 is inside all three.
- An invisible shell: walls at ±61.5 from the ground to Y 60, and a lid at Y 60 (no-nav, no-grapple), as Mexico's.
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
z -60 ┌──────────┬──────┬───┬──────────────┬─────┬───────────────┬────┬─────────┬─────────┐
      │ WN block │ CG-W │ C │ CG-E (h 10)  │  N  │ NE2 (h 9)     │    │  JR     │ E block │
      │ (h 13)   │ alley│ e ├── alley ─────┤ road├── alley ──────┤ ↑  │ viaduct │ (h 16)  │
      │          │ stair│ n │ QFRONT (h 18)│     │ NE block (14) │stair deck Y 7│         │
      │          │ →roof│ t │ café 2F Y 5  │     │ big screen    │    │ train   │         │
z -24 ├──────────┴──────┤ e │ big screen   │     │ roof deck     │    │         │         │
      │ Bunkamura-dori ═╧═╧══════════════╧═════╧═══════════════╡    │         │         │
z -16 ├────┐ ╭───╮       ╔════════════════════════════════╗    │    │ (piers) │         │
      │(14)│ │109│ W road║  SCRAMBLE CROSSING (44 × 32)    ║════╪════╪═ E road ═╪═ (end)  │
      │    │ ╰───╯ (h 24)║  bus, taxis, signals, barriers  ║    │    │ under   │         │
z   6 ├────┘ Dōgenzaka ══╚════════════════════════════════╝    │    │ tracks  │ Scramble│
z  12 ├───────────────┬──── Hachikō plaza: statue, kōban, trees ┤    │         │ Square  │
z  22 │ Mark City     │ STATION  G: concourse, gates, two exits │    │ JR plat-│ base    │
      │ 2F hall (h 16)│          2F: mural corridor (glass N)   │    │ form 2F │ (h 20)  │
      │               │          3F: Ginza Line platform + train┼────┼─────────┼─ viaduct│
z  44 ├───────────────┴──── street ── south exit ───────────────┤    │         │         │
z 47.5│ ~~~~ Shibuya Stream: river walk Y −3, terrace (opposite the exit), channel, waterfall ~~~ │
z  60 └── Inari bridge (Y 0) ───────────────────────────────────────────────────────────────┘
      x -60    -44   -32  -26                 -6  6           28  30  32       42  44        60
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
- **QFRONT** (X −26..−6, Z −36..−18, 18 m): the glass building on the crossing's north side. Ground-floor shop
  open to the crossing and to Center Gai; a stair inside goes up to the **café floor at Y 5**, whose open
  glazing looks over the crossing (the famous view). The giant video screen fills the facade above. The roof
  (Y 18) is reached by grapple only.
- An alley (Z −40..−36) joins Center Gai to the north road behind QFRONT.
- **NE block** (X 6..28, Z −40..−18, 14 m): a second screen; a steel switchback fire stair in the alley behind it
  climbs to a roof deck (Y 14) over the crossing.
- **Center Gai west block** (X −44..−32): an alley off Center Gai has a steel switchback stair to its roof (Y 11), which
  looks down on Center Gai and Bunkamura-dori.

### West: the 109 fork
- The **109 tower** (here "1O9"): a round silver tower at the fork where the west road splits into
  Bunkamura-dori (north of it) and Dōgenzaka (south). Its roof (Y 24) is the highest perch, by grapple.

### East: the JR tracks
- The **JR Yamanote Line** viaduct (X 32..42) runs north to south along the whole east side, its deck at Y 7, on
  piers you can walk between at street level. The east road passes under it.
- A green-banded silver **train** stands on the deck (two cars, open doors, seats inside). Platform walkways on
  both sides at Y 7; the train's roof (Y 10.6) by grapple.
- A stair at the north end climbs from the street to the deck. The deck meets the station's 2F.

### South: Hachikō plaza and Shibuya Stream
- **Hachikō plaza** (Z 12..22): paving, the **Hachikō statue** (a sitting Akita on a stone plinth), the **kōban**
  (police box), zelkova trees in planters, and the station's Hachikō exit.
- **Shibuya Stream** (Z 47.5..60): the river walk 3 m below the street, the Shibuya River in a shallow channel you
  can wade, a wide stepped terrace down from the street, a waterfall wall, restaurant arcades along the south.
  **Inari bridge** carries the street over it in the west, a dark underpass below; the JR viaduct crosses it
  high in the east, and a narrow stair under the viaduct joins the river walk to the east road.
- **Finding it**: the station's plaza exit (beside the Hachikō exit), the gap in the ticket gates and the south
  exit are in one line, and the terrace starts at the south exit's door, so the river shows straight through the
  station from the plaza. "SHIBUYA STREAM" signs hang over the plaza exit and the south exit, and a yellow tactile
  line runs between them.

## Indoor area: Shibuya Station

The station (X −26..30, Z 22..44, 20 m) has three floors and opens to every side.

| Floor | Y | What |
|---|---|---|
| Ground | 0 | Concourse: the Hachikō exit and the plaza exit (north), ticket gates across the middle, pillars, kiosks, an exit east under the tracks, an exit south straight onto the river terrace. Two stairs up, along the south wall. |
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

- **Player start**: (−4, 0.15, 19), the Hachikō plaza.
- **Enemy spawns** (solo waves): the street ends at the map edge (north road, Center Gai, Bunkamura-dori,
  Dōgenzaka, the east road), the JR deck's two ends, the river walk's two ends, Inari bridge's south end, the
  Ginza viaduct's tunnel mouth, inside Mark City and the station.
- **Sniper perches**: QFRONT roof, NE roof, the 109 roof, the mural corridor, the train roof, the Ginza viaduct.
- **Pickups**: spread across every layer: crossing, café, Center Gai, concourse, corridor, platform, river walk,
  JR deck.
- **Arena spawns** and **team spawns**: west team on Dōgenzaka and the 109 fork, east team under the tracks.
  Neutral point in the crossing.

## Look and mood

- **Dusk**: the sun has just set behind the station, to the west-south-west. An orange and pink afterglow there,
  a violet band opposite, a blue zenith; the screens, neon, signs, lettering, lamps and about two in five office
  windows lit. The realistic tiers' sky is Blender's physical sky drawn with the sun 1° under the horizon
  (tools/blender/sky.py `twilight`): no direct sun, the sky and the city's lights light everything, so the exposure
  is far down (−5.2), with a fill of 4 on what the probe grid lights (`realistic.fill`: the enemies, the props and
  the gun, whose reflections it lifts too). Low keeps a weak orange sun on the same bearing, 10° up, so the faces
  turned to the sunset still read, and a brighter violet hemisphere light; its glowing pieces are unlit.
- **Cyberpunk neon**, in three colours of its own (palette `magenta`, `cyan`, `violet`) with some amber:
  - tubes over the shop fronts of Center Gai (two rows) and its alleys, Bunkamura-dori, Dōgenzaka and the station's
    exits; strips under both edges of the JR deck and along its outer faces; the river arcade's canopy and a line
    along the water;
  - the blocks round the crossing outlined along their roofs and up their corners (QFRONT, the NE block, Center
    Gai's blocks, the WN block, the west block, Mark City, the east blocks, Scramble Square's base, the station);
  - the 1O9: rings round its foot and crown, upright strips down the face towards the crossing;
  - stacked vertical signs on the east road, Bunkamura-dori, the north road and Dōgenzaka; neon frames round every
    screen and billboard; the screens in magenta, cyan and violet;
  - the skyline's towers with neon up their corners and a giant ad on the face towards the map;
  - inside: a cyan line along the corridor's glazing, magenta along the mural wall's top, the Ginza platform's
    edge and back wall, Mark City's hall; the ceiling strips light the bake strongly (`BuildOpts.light` 220);
  - a magenta-violet haze (mood fog) and a grade that pushes magenta and cyan.
- **Street lamps**: Japanese street lamps along the north road, Bunkamura-dori, Dōgenzaka and the station's back
  street; bollard lights on the river walk.
- **They light the streets**: every glowing piece (`BuildOpts.glow`) is a light in the bake (render/lightmap.ts
  `glowEmitters`, tools/blender/bake_level.py `add_emitters`), so its colour lies on the walls and ground round it
  and in the probe grid that lights the enemies and the gun. Drawn: unlit on Low, emission on the realistic tiers
  (screens and signs 18, lamps 12, windows 5, tubes 40, street lamps 30), which the bloom picks up. In the bake a
  tube and a lamp's head shine far brighter than they are drawn (`BuildOpts.light`: 500 and 400), as they are
  small. The bake clips its brightest 1 % (the walls a hand from a tube), not 0.05 %, so the dark streets keep
  their precision.
- Palette: grey and white concrete and tile, silver glass, black asphalt with white paint, signal colours, the
  green JR band, the Ginza yellow, the crossing's screens in bright colours, warm white windows.
- Japanese street detail as level geometry, so every tier has it: vending machines, horizontal signals, tactile
  paving, utility poles and wires, vertical signs, the kōban's red lamp, platform screen doors on the Ginza line.
- Lettering in a 5 × 7 pixel font, built from boxes (LED-style): "1O9" down the tower's sign, "SHIBUYA" over the
  station, "HACHIKO" over the exit, "CENTER GAI" on the arch, "KOBAN" on the police box.
- Skyline beyond the edge: **Shibuya Scramble Square** over the station, Shibuya Stream's tower, Hikarie in the
  east, Cerulean Tower in the south-west.
- **Left out of the bake**: the skyline and the small detail (window bands, glass, signs, screens, lamps, wires, the
  mural, the Ginza arches) are a few merged meshes lit by the probe grid. As level geometry their hundreds of
  small faces, each a lightmap chart with its own padding, took a third of the atlas: the lightmap is 4.5 texels a
  metre (22 cm) with them out (Downtown 5.0, its arena 4.1, Mexico 5.3); at the first, bigger build it was 2.7 with
  them in.
- The realistic tiers' dressing uses the **Japan kit** (`tools/blender/props/japan.py`, family `japan`: the common
  pieces and Japan's own) and the shared grime atlas: mamachari in bays along the station's south wall, under the
  JR deck and by the kōban; A-frame shop boards, potted plants and Japan Post boxes on the pavements; noren and
  red lanterns at the two izakaya; FRP panel water tanks and TV aerials on the roofs; a kei truck under the deck;
  AC units, pipes, meters and vents up the alleys. Health pickups are onigiri.
- The pieces that stand where people walk (the bike bays, boards, plants, post boxes, roof tanks, the truck) are
  level geometry (level/shibuya.ts `stands`): a collider and a plain stand-in on Low (`flatOnly`), the kit piece on
  the realistic tiers in its place, so every tier collides alike.
- **Shop signs** from the signs atlas's Shibuya rows (`atlas.py`): RAMEN, KARAOKE, PACHINKO, IZAKAYA, SUSHI, DRUG
  SLOPPY, MANGA CAFE, FAMILY SLOP, GYUDON, GAME CENTER, the noren prints, a menu board, the JR name board (SHIBUYA,
  HARAJUKU, EBISU) and the ward's no-smoking and no-bicycle-parking notices. At blue hour the kit's signs glow with
  their own atlas (`mood.realistic.signGlow` 12; 0 on every other map).
- Music: a city-pop tune in D major at 144 BPM on the J-pop "royal road" and "Just the Two of Us" progressions
  (docs/spec/hud-audio-ui.md 12.5).

![The mural corridor](shibuya/corridor.webp)
![The Ginza Line platform](shibuya/platform.webp)
![Center Gai](shibuya/center-gai.webp)
![The river walk under Inari bridge](shibuya/river-walk.webp)

## Not yet (ideas for the next pass)

- Dōtonbori as map 5, reusing this map's street detail.

## Names

Brands become parodies in the game's voice, keeping the shape and the place: "1O9" for 109, the QFRONT screen
shows our own slop ads, the mural is our own. Public places keep their names: the crossing, Hachikō, Center
Gai, Dōgenzaka, Bunkamura-dori, the JR and Ginza lines, Shibuya Stream.
