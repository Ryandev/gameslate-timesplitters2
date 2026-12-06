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
    icons: glyphs
  missions:
    main: true
    side: false
    collectibles: false
  reference: []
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
- **Map Assets**: built on the player's PC by the asset extractor (`assets.ts`; the cog's build button, or `gameslate extract-assets timesplitters-2`) from their own files: the Story level paks (P8CK `l_<level>_ST.pak`) give one schematic floorplan per floor and the location's layers, rooms, affine and calibration points for each of the 10 Story missions (`siberia`, `chicago`, `notre_dame`, `planet_x`, `neotokyo`, `wild_west`, `atom_smasher`, `aztec_ruins`, `robot_factory`, `space_station`); `TimeSplitters2.exe` (the TS2 Redux build `8a9aa6d9…`, in Homefront's `Bin64`) gives the objective and exit pins' positions, read from each level's setup in the exe. Choose the Homefront folder holding the extracted paks (its `Bin64` is read too), or the paks and the exe as files.
- **Registry (committed)**: location names, objective ids numbered "Objective 1…" with their difficulty rules, pin ids and labels (naming the exe's setup entries they stand on, never positions), item names, chips and our own hints (`tools/registry.ts`, `yarn registry:build`). The local maps merge over it.

## Map

- **Geometry & Camera**: Multi-floor schematic vector floorplans (`1` to `3` vertical layers per Story level) with pan/zoom and two-finger 2D rotation.
- **Live Entities**: Player position (in metres), heading, and room/section ID, plus up to active enemies and Story Mode friendly characters/hostages (`chrPoolPtr`) as live map markers.
- **Pins**: Story objectives, gadgets, exits, and custom player notes.

## Vitals, Inventory, Missions & Reference

- **Vitals**: Health and armour meters, plus Easy / Normal / Hard difficulty.
- **Inventory**: Story gadgets (`ElectroTool`, `Digital Camera`, `Temporal Uplink`) and equipped weapon state.
- **Missions & AI**: Live primary/secondary/bonus Story objective completion and numeric progress counters (e.g. cameras destroyed, hostages rescued, consoles activated), plus gadget AI chips and curated hints.

## Known Gaps

- Arcade League and Challenge maps outside the 10 Story missions do not have floorplans.
- **Map: partial.** The Story level paks ship only inside Homefront's encrypted `gamehf2/lsao_cached.pak`, so the extractor works only for players who have extracted the `l_<level>_ST.pak` files from it themselves (e.g. with the third-party hf2decrypt); everyone else gets no map. A decrypt step in the extractor would need the cipher and key Homefront's CryEngine uses for that pak, from a source whose licence allows using them (or a clean-room spec), and then a reader that finds the `l_<level>_ST.pak` entries inside `lsao_cached.pak` and decrypts and unpacks only those, by range, in the sandbox. hf2decrypt's code is not ported.
- Objective labels show as "Objective 1…": the Story paks hold no objective text. The game's labels sit in `TimeSplitters2.exe`'s string table (`.data`, pointers from file offset `0x24e1f70` in the `8a9aa6d9…` build), not yet mapped to objective ids.
- GameCube/PS2/Xbox emulator builds are not supported (native Win64 port only).

## Verification

- Verified live on ChimeraOS under Proton (`Homefront2_Release.exe` / TS2 Redux) and in `yarn ui:demo`.
