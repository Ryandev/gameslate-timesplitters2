---
gameId: timesplitters-2
title: TimeSplitters 2
builds:
  - id: 8a9aa6d976cb69489e87c4330cf86369
    label: TS2 Redux / Homefront The Revolution Win64
    verification: live_played
map:
  status: partial
  assetSource: local_files
  geometry: vector_surfaces
  layers: multi_floor
  controls:
    panZoom: true
    rotate2d: true
    tilt3d: false
  player:
    position: true
    heading: true
    roomOrFloor: true
  actors:
    enemies: dots
    npcs: dots
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: true
    pointsOfInterest: false
    autoHideCollected: false
    customNotes: true
    wayfinding: false
panels:
  vitals: [health, armor]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: false
    collectibles: false
  reference: [backstory, people, how_to_play]
  timelines: false
  ai:
    stateFacts: false
    chips: true
    curatedHints: true
    wayfindNudges: true
---

# TimeSplitters 2

## Builds & Asset Extraction

- **Supported Build (`8a9aa6d9…`)**: TimeSplitters 2 native Win64 port inside *Homefront: The Revolution* (with TS2 Redux under Proton), matched by PE build ID and read at verified RVAs (`plugin/timesplitters-2/offsets.ts`).
- **Map Assets**: built on the player's PC by the asset extractor (`assets.ts`; the cog's build button, or `gameslate extract-assets timesplitters-2`) from their own files: the Story level paks (P8CK `l_<level>_ST.pak`) give one schematic floorplan per floor and the location's layers, rooms, affine and calibration points for each of the 10 Story missions (`siberia`, `chicago`, `notre_dame`, `planet_x`, `neotokyo`, `wild_west`, `atom_smasher`, `aztec_ruins`, `robot_factory`, `space_station`); `TimeSplitters2.exe` (the TS2 Redux build `8a9aa6d9…`, in Homefront's `Bin64`) gives the objective and exit pins' positions and every Story objective's own label, read from each level's setup and the exe's text table (`objective-labels.ts`). The exe alone, with no paks, still gives all 10 missions their objectives' labels (no map). Choose the Homefront folder (its `Bin64` is read too), or the paks and the exe as files.
- **Pictures** (PICTURES-01 to PICTURES-03, `pictures/`): after the maps, the same paks' models give the Inventory's and Ref's pictures. The paks hold no flat icon or portrait, so each is a still of the model itself (`ob/guns/*_promo.xbr`, `ob/chrs/*.xbr`), in its own textures, on a clear background. Like the maps, they need the exe among the files.
- **Registry (committed)**: location names, objective ids numbered "Objective 1…" (until the player builds, when the exe's labels replace them) with their difficulty rules, pin ids and labels (naming the exe's setup entries they stand on, never positions), item names, chips and our own hints (`tools/registry.ts`, `yarn registry:build`). The local maps merge over it.

## Map

- **Geometry & Camera**: Multi-floor schematic vector floorplans (`1` to `3` vertical layers per Story level) with pan/zoom and two-finger 2D rotation.
- **Painted from the game's own ground** (MAP-08 to MAP-12, `drawn/`): the Map opens on a picture of each Story floor (Render), seen from straight above, from the level's own faces, textures and baked light in the player's paks; Outline and Hybrid are beside it. Where several heights lie over each other it shows the one people walk on, by the level's pathing nodes, not the roof, snow or hill over it; where two are walked on (a gallery over a hall, a building's upper storey) it shows the upper, except at an objective's or exit's pin, which stands on its own ground. The map ends 16 m from the nearest node or pin, so far slopes and cliffs don't push the level into a corner. Ground under the floor's own height gets darker with depth, and the levels' dark light is raised by one curve a floor. The picture is painted only where the Outline has ground. Pictures are built after the maps; maps built by 0.4.12 or earlier have none, and also lack Space Station's outer ring and NeoTokyo's streets: build again from the cog.
- **Shaded by height** (MAP-03 to MAP-06): ground at the player's height is always the same mid grey, higher ground lighter and lower ground darker, shifting as they climb or drop; the grey stops changing 20 m away, so a flight of stairs (about 3 m) is half of the way. The build hands the app the level's own triangles that face up (`map/surface.ts`), with the walls that stand on them. A floor shows all the ground under the next floor up; ground above that is a thin outline. Large patches of ground with no pathing node on them or beside them (cliffs, far terrain) and ceilings are left out. A device that can't shade shows the flat floorplan. Maps built by 0.4.8 or earlier must be rebuilt from the cog.
- **Live Entities**: Player position (in metres), heading, and room/section ID, plus the active enemies and Story Mode's friendly characters and hostages (`chrPoolPtr`) as live map markers, each under the game's own name for them, but for four with a stand-in name, who are "Enemy" (PEOPLE-01, PEOPLE-02).
- **Enemies' health** (PEOPLE-03, PEOPLE-04, `enemy-health.ts`): each enemy's health out of 100, their own full health, from the two amounts in their entity (`health` and `maxHealth`, `offsets.ts`), read with their position. In Story the one an objective names to defeat (Big Tony, the Portal Daemon, Jacque de la Morte, NeoTokyo's gang leader, the Colonel, Khallos) is marked as the boss from their first hurt.
- **Pins**: Story objectives, exits, custom player notes, and each level's weapon, ammo and armour pickups (Weapons, Ammo and Armour in Map Options), each shown only on the difficulties the game places it on (`map/pickups.ts`: the setup's pickup list in the exe, placed by the level's pad file).

## Vitals, Inventory, Missions & Reference

- **Vitals**: Health and armour meters, plus Easy / Normal / Hard difficulty.
- **Inventory**: Story gadgets (`ElectroTool`, `Digital Camera`, `Temporal Uplink`) and equipped weapon state, each with its picture once built.
- **The manual (Ref, MANUAL-01 to MANUAL-05)**: Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`), all shown from the start: Backstory (who you play, the Time Crystals and why they matter), Characters (Sergeant Cortez, Corporal Hart, the TimeSplitters) and How to Play (the PlayStation 2 pad's Classic layout; picking a mission and its difficulty; objectives, the crystal and the portal; the checkpoint; armour, health and ammo; gadgets; the profile). In our own words, every fact from two agreeing sources of the four read. Each of the Characters has a picture once built; the TimeSplitters' is a Reaper Splitter, the kind most eras hold.
- **Missions & AI**: Each Story objective under the game's own label once the player builds with their exe ("Objective 1…" before), live primary/secondary/bonus Story objective completion and numeric progress counters (e.g. cameras destroyed, hostages rescued, consoles activated), plus gadget AI chips and curated hints.

## Limitations

- **Not tracked:** in the front end, while a level loads, in a cutscene level, and before the player's character is read, the inventory and the weapon in hand read "Not tracked" (`heldItems`, `decode.ts`), and so do the health and shield bars until the player's entity and character are read (`statsFor`, `decode.ts`).
- **Not shown:** the map is partial. The Story level paks ship only inside Homefront's encrypted `gamehf2/lsao_cached.pak`, so the extractor works only for players who have extracted the `l_<level>_ST.pak` files from it themselves (e.g. with the third-party hf2decrypt); everyone else gets no map. A decrypt step in the extractor would need the cipher and key Homefront's CryEngine uses for that pak, from a source whose licence allows using them (or a clean-room spec), and then a reader that finds the `l_<level>_ST.pak` entries inside `lsao_cached.pak` and decrypts and unpacks only those, by range, in the sandbox. hf2decrypt's code is not ported.
- **Not shown:** Arcade League and Challenge maps outside the 10 Story missions have no floorplans.
- **Not shown:** objective labels show as "Objective 1…" until the player builds from the cog with their `TimeSplitters2.exe` among the files (the game's text is never committed); then Missions shows the game's own labels. Maps built by 0.4.6 or earlier carry no labels: build again. A build keeps the difficulties each objective applies on as they were when it was built: after an update that changes them, build again.
- **Not shown:** enemies have no pins (only live dots), and the Planet X pickups whose kind isn't known have none. Mission items (the disk, the club card, the crystals) show as their objectives' pins.
- **Not shown:** the Inventory's and Ref's pictures until the player builds from the cog with their Story paks, which have to be extracted first (see the map's line above); everyone else sees names. A build made by 0.4.10 or earlier has none: build again.
- **Not shown:** pictures of the Rocket Launcher, the Proximity Mine, the Brick and Unarmed: no Story pak holds a model of them, so they stay names. Two of a gun show one. The character select's own portraits aren't in the Story paks either, so Ref draws the models.
- **Not shown:** ammo isn't read: the only counters are health and armour, and the inventory is partial (the Story gadgets and the weapons carried).
- **Not shown:** the map has no wayfinding routes and shows no other players; the AI gets no summary of the live state (front matter: `wayfinding: false`, `rivalsOrPlayers: none`, `stateFacts: false`).
- **Not shown:** Ref has no Story So Far: the pack reads no save (which missions are beaten), only the mission being played, and a part gated on that would close again in the menu. Nothing in Ref tells more than the opening, and the people Cortez becomes in each era aren't named. A gate that stays open would need a read of which missions the profile has beaten, which no offset in `offsets.ts` maps yet: the game's end-of-mission code shows where the profile keeps it (gameslate-timesplitters2#2), and a PC run must confirm the read before it ships.
- **Not shown:** a health bar for the gunship or the Machinist (neither is a character, which is all the enemies are read from; the Machinist's parts show as dots with no bar), and a boss mark for Aztec Ruins' last three golems (they are the same character as the ones before them). An enemy's armour isn't in their bar.
- **Can be wrong:** scenery that joins the ground the player walks on, such as Wild West's cliffs, is drawn as ground up to 16 m from where people walk, and floor further than that from any pathing node is left out. The painted maps are one still picture a floor, so where a floor of the map holds two storeys that are both walked on, the lower one is hidden in the picture: parts of most maps, above all Siberia's dam towers, Notre Dame's nave, Chicago's and Space Station's upper floors and Wild West's buildings. Pickups in those rooms are drawn over the storey above. The Outline shows the player's own height there. A roof over a room with few nodes can show in part. Doors, lifts and other objects aren't in a level's geometry, so neither they nor ground they make is drawn: the painted maps have no crates, cars or pews. They haven't been compared with the running game's screen. The shading takes the player's position as their feet; whether the game keeps their feet or their eyes there hasn't been checked on a screen.
- **Can be wrong:** a section is put on a floor by the middle height of its floors and ceilings together, so a tall hall can count as the floor above (Notre Dame's nave).
- **Can be wrong:** How to Play gives the PlayStation 2 pad's Classic layout, from the console sources; no source gives the Win64 port's own buttons, and they weren't checked on the PC.
- **Not supported:** GameCube, PS2 and Xbox builds in an emulator (only the native Win64 port).

## Verification

- Verified live on ChimeraOS under Proton (`Homefront2_Release.exe` / TS2 Redux) and in `yarn ui:demo`.
- Enemies' health (PEOPLE-03, 2026-12-25), from the disassembled `TimeSplitters2.exe`, not yet in play: the spawn code works out a character's health and writes it to both `maxHealth` (`0x1410951b6`) and `health` (`0x1410951be`) of their entity; the game's own bars divide the one by the other (`0x14113842b`). No run has watched an enemy's bar fall, nor a boss marked.
- The characters' names and who a Story level places (PEOPLE-01, PEOPLE-04): checked against the exe's own records (`characters.exe.test.ts`, `enemy-health.exe.test.ts`).
- Painted maps (MAP-08 to MAP-12, 2026-12-27): all 22 floors built from the ten Story paks and looked at in the app at phone and iPad size; `assets.paks.test.ts` checks that each pin and more than 95% of each floor's pathing nodes have painted ground, at the height they stand at or at another that is walked on over it. Not seen beside the running game.
- Pictures: on 2026-12-24 all 35 items' and 3 characters' pictures, built in the core's sandbox from the ten Story paks, were looked at beside their names. Which model is which gun is checked against the exe's weapon table (`pictures/subjects.exe.test.ts`); the Digital Camera's was told by eye, as that table gives it a stand-in. They weren't compared with the running game's screen.
