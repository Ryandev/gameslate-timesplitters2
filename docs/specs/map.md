# The map

What the Story maps pin, built on the player's PC from their own exe and level paks.

- **MAP-01** Each Story map pins the level's weapon, ammo and armour pickups where the game puts
  them, named for what they give ("Tommy Gun", "Sniper Rifle ammo", "Armour"), in the Weapons, Ammo
  and Armour categories, and each only on the difficulties the game places it on; pickups for two
  players only are left off. _(the README's "pickups have no pins" gap; the lead's brief,
  2026-12-23)_
- **MAP-03** Every Story floor hands the app its ground's own triangles with their heights, so the
  ground is shaded relative to the player (the core's MAP-65 to MAP-92): the floor's sections, and
  all other ground under the height where the next floor up starts. _(the maintainer's pick of
  look, core #291, 2026-12-23)_
- **MAP-04** Ground from the next floor up is only a thin outline, where nothing lies under it, so it
  never hides the player; a quiet outline of the triangles' own edges lies under the shaded ground.
- **MAP-05** Ceilings and scenery (a patch over 25 square metres with no pathing node on it, or within
  4 m of it at its height) are
  left out of the shaded ground.
- **MAP-06** The shaded map draws as walls the upright surfaces that stand at waist height over the
  ground they face: no kerbs, steps or lintels.
- **MAP-07** A build of the maps starts with the Story mission being played, then the others.
  _(the maintainer, 2026-12-24; the core's MAP-51)_
- A device that can't shade draws the flat map of before: the floor's sections over the level's
  others, dimmed.
