# Acceptance criteria

What GameSlate promises for TimeSplitters 2, as criteria with ids, each held by a test that names
it (`it('PLAYER-01: …')`, or the id in a comment beside the check). `plugin/spec-trace.test.ts` (the
core's, unchanged) fails on a criterion no test names, an id no file defines, or one defined
twice. The app's shared behaviour is the core's (`gameslate/docs/specs/`); only what's particular
to TimeSplitters 2 is here.

## The rules

- **A request or report becomes a criterion first,** then a failing test, then the fix.
- **One checkable promise per criterion,** in plain words: what the player sees or can do, not how
  the code does it. Then who asked and when.
- **A criterion is a line of its own** in an area file here: `- **AREA-NN** the promise (who,
  when)`. The prefix is capital letters only: the trace reads no `TS2-01`, and finds no criteria
  in a file that uses one.
- **Name it on the test of the promise itself.** The trace sees only the id, so a criterion for
  "the coin on the Coins counter" is held by a test of which picture each counter shows (the sdk's
  `iconUse`), not by one that the coin decodes. Prove it by breaking the promise (drop the
  counter's icon), not the code under it. Why: in gameslate-n64 six icon criteria were named on
  decoder tests, so a counter could lose its picture with every criterion still held
  (2026-12-11).
- **A criterion changes only when the one who asked changes it.** Replace its text and say when;
  retire an id by deleting it with its tests, never by reusing it.

## Areas

| File | Covers |
|---|---|
| `player.md` | What the player holds, and their health and shield |
| `people.md` | Who is on the Map: their names, friends and enemies, health and bosses |
| `missions.md` | The Story objectives' labels in Missions |
| `map.md` | What the Story maps pin |
| `manual.md` | Ref read like the game's manual |
| `pictures.md` | The Inventory's and Ref's pictures |
| `pads.md` | How to Play: which of the pad's buttons each row is for |
| `files.md` | What the plugin asks to read on the PC |
