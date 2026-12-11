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
