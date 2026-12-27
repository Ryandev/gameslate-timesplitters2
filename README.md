# gameslate-timesplitters2

A [GameSlate](https://www.npmjs.com/package/@gameslate/sdk) plugin for TimeSplitters 2: the native
Win64 port inside *Homefront: The Revolution* (TS2 Redux, under Proton), read live by PE build id.
The game's folder `plugin/timesplitters-2/` carries its `README.md` with YAML frontmatter validated
against `GameSupportSchema`.

```bash
yarn install
yarn run check   # typecheck, tests (in the core's own sandbox), build, validate, support
yarn check-and-commit -m "type(scope): description" <path>...   # the check, then a commit of only those paths, on exit 0
```

Built against `@gameslate/sdk` ^0.4.5. The agent skills in `.claude/skills/` are the how-to,
and `.claude/rules/` the rules they cite.

## Support Matrix

<!-- gameslate:support-table:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [TimeSplitters 2](plugin/timesplitters-2/README.md) | `8a9aa6d9…` (live) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, objectives, notes | items (partial)+gear+game icons; missions (main) | ref (3), chips, hints, wayfind UI |

<!-- gameslate:support-table:end -->

## Map Data and Registry

The Story maps are built on the player's PC, never committed: the asset extractor
(`plugin/assets.ts`, run by the cog's build button or `gameslate extract-assets timesplitters-2`)
reads the player's own Story level paks (P8CK `l_<level>_ST.pak`, which Homefront keeps encrypted
inside `gamehf2/lsao_cached.pak`) and writes, into local-assets:

- `maps/<floor>.svg`: schematic floor outlines per portal section, traced from each level's `.xbr`
  geometry and bounded by its pathing nodes;
- `manifest.json`: per Story mission, its floors' rooms, affine, calibration points and pins,
  merged over the committed registry entry. The pins' positions come from the player's
  `TimeSplitters2.exe` (TS2 Redux build `8a9aa6d9…`, in Homefront's `Bin64`): each committed pin
  names the setup entries it stands on, never a position.
- each Story mission's objectives with the game's own labels, read from the same exe's text
  table, over the registry's numbered ones. The exe alone (no paks) gives these too.

A build starts with the mission being played: each part names it in `locations`, which the core
orders by (sdk 0.23.0).

Only players who have extracted the Story paks from `lsao_cached.pak` get a map (the map is
`partial`; see the game's README).

`plugin/registry/games/timesplitters-2/` is committed and holds only what we produced: location
names, objective ids with their difficulty rules (labelled "Objective 1…", since the labels are
the game's text), item names, chips (`tools/data/`) and our hint prose (`tools/data/hints.ts`).
`yarn registry:build` rewrites it; `tools/registry-data.test.ts` fails if it drifts.

`plugin/timesplitters-2/assets.paks.test.ts` runs the extractor over real paks and the exe when
`TS2_PAKS_DIR` and `TS2_EXE` are set (in the environment or `.env.local`, see
`.env.local.example`), and `map/pins.exe.test.ts` reads the pins from the exe when `TS2_EXE` is;
both skip otherwise.

Code ported from another project is named in `THIRD_PARTY_NOTICES.md` (CPython's `math.hypot`, which the map builder follows).

## Tests against your own files

Tests that need the game's files (the paks, the exe, the objective labels) run only when their
variable is set, and the normal check skips them. `.env.local.example` lists every variable the
repo reads: copy it to `.env.local` (git-ignored) and fill in your paths.

## Verify routes

`verify/` holds routes that run the game to a known moment and check what GameSlate reports
(`gameslate-plugin verify verify/<route>.json`); `verify/README.md` describes the files. There are
none yet.

## Release

Bump the version in `package.json` and `plugin/manifest.json`, then push a `vX.Y.Z` tag. The release
workflow runs the whole check, then uploads `timesplitters-2-X.Y.Z.zip`, its `.sha256` and
`manifest.json`. Players add the plugin in GameSlate's settings (the cog, "Add plugin") with
`https://github.com/<owner>/gameslate-timesplitters2/releases/latest/download/manifest.json`, and
GameSlate checks that URL for updates.

## Disclaimer

GameSlate is an unofficial, free, open source project. It is not made, endorsed or sponsored by, or
affiliated with, any game's publisher or developer, or any console maker. Game and console names
are trademarks of their owners and are used only to say what GameSlate works with. This repository
contains no games, ROMs, or artwork or audio copied from them: maps and pictures are built on your
own PC from your own copy of the game.

If you hold rights in something you think this repository contains, please
[open an issue](https://github.com/Ryandev/gameslate-timesplitters2/issues/new) saying what and where, and
it will be looked at promptly.
