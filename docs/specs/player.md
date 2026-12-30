# The player

Unread is not empty: what the game didn't let us read is left out, and the app says "Not tracked".

- **PLAYER-01** What the player holds and their weapon in hand are read in a level, paused and in a
  scripted sequence, and left out in the front end, with no local player, while a level loads,
  in a cutscene level, and when the character or its owned weapons weren't read: never an empty
  list. _(found in review, 2026-12-06: the source sent an empty inventory in those states)_
- **PLAYER-02** A character that was read and carries nothing holds nothing: an empty list, as read.
  _(2026-12-06, the other side of PLAYER-01)_
- **PLAYER-03** The health and shield bars are shown in a level and left out in the front end, with
  no local player, while a level loads, in a cutscene level, and when they weren't read: never
  100% or 0% by default. A bar that wasn't read is left out on its own. _(found in review,
  2026-12-06: health was sent as full in the front end, and 100%/0% before the player was read)_
- **PLAYER-04** A bar or an objective's count past what normal play allows (a cheat, a modded game)
  is shown as the game holds it, never cut to full: health at 250%, 7 of 4 targets, completed or
  not, and a target past any level's (3 of 100). A target of 0 or below, which no count can be
  of, leaves that objective's count out too. A count below 0, which no count can be, leaves that objective's count out and keeps the
  rest, completed or not (its status still says done; the target is never put in its place); a bar whose float isn't a number (NaN, Infinity)
  is left out on its own. _(the maintainer, 2026-12-17: "If someone has hacked the game, we
  should be as authentic to the game memory data as we can")_
- **PLAYER-05** A count we work out rather than read whole from the game (destroyed targets counted
  by their health, two flags, a total less what's left, or a target we set) that falls short of
  its target on an objective the game marks complete is left out, the status still saying done;
  the game's own count and target are shown as held (PLAYER-04), short or not. Never the target
  put in its place. _(review note on PLAYER-04, mabelguide-timesplitters2#1, 2026-12-23: a
  destroyed entity freed from its array could show "complete, 3/5")_
