# Verify routes

`gameslate-plugin verify verify/<route>.json` runs the game to a known moment and checks what a
local GameSlate daemon reports against the file. The `verify-gameslate-plugin` skill
(`.claude/skills/`) is the how-to; this folder holds what its routes need. Screenshots a run
writes here (`*.png`) are game-derived and git-ignored. There are no routes yet.

| File | What it is | Run with |
|---|---|---|
| `<route>.json` | A route: the game's launch command, steps to the moment, then `expect` (phase, location, counters, ranges). Machine paths are `${NAME}`s, never written in: `tools/verify-specs.test.ts` parses every spec with them set and fails when one runs without them, or names a variable `.env.local.example` doesn't list. | `gameslate-plugin verify verify/<route>.json` |

Set the variables in `.env.local` and export them before a run:
`set -a && . ./.env.local && set +a`. TimeSplitters 2 here is the native Win64 port (TS2 Redux,
inside Homefront, under Proton), so the emulator-only parts of the core's driving commands (TAS
replays, pokes, the RetroArch pad config) don't apply.
