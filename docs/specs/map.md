# The map

What the Story maps pin, built on the player's PC from their own exe and level paks.

- **MAP-01** Each Story map pins the level's weapon, ammo and armour pickups where the game puts
  them, named for what they give ("Tommy Gun", "Sniper Rifle ammo", "Armour"), in the Weapons, Ammo
  and Armour categories, and each only on the difficulties the game places it on; pickups for two
  players only are left off. _(the README's "pickups have no pins" gap; the lead's brief,
  2026-12-23)_

- **MAP-02** A route on a Story map (a pin's Route, "Route all", a waypoint) follows the ways the
  game's own characters walk, up and down the level's floors, and not a straight line through its
  walls: each floor has a walk graph, from the level pak's pathing nodes and the open links
  between them. A link the game walks one way only (a drop) is never routed back up, but for a
  ledge low enough to climb. A player who follows a route is led on, not
  back and forth (but for a step on some stairs). Every door
  and lift counts as working, and a pin no way leads to still gets a straight line. _(the README's
  "no wayfinding routes" gap; the lead's brief, 2026-12-23)_
