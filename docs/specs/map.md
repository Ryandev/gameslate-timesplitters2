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
- **MAP-08** Every Story floor has a picture painted from the level's own ground, textures and light on
  the player's PC, in its outline's frame: the Map opens on it (Render), with Outline and Hybrid
  beside it (the core's MAP-211, MAP-212). It is painted where the outline has ground and nowhere
  else, and no line is painted into it. _(the lead's brief, 2026-12-27)_
- **MAP-09** Where several heights lie over each other, the picture shows the one people walk on: the
  ground nearest that floor's own pathing nodes, not the roof, snow or hill over it. Where two are
  walked on, such as a gallery over a hall, it shows the upper. A detail lies over its floor, and
  ground under the floor's own height gets darker with depth. _(the lead's brief, 2026-12-27)_
- **MAP-10** All the ground of a level is on its map: every part of a section that has several (Space
  Station's outer ring), and a see-through floor the level's people walk on (NeoTokyo's wet streets),
  but no window. _(the lead's brief, 2026-12-27: the player stands on painted ground on every level)_
- **MAP-11** A pin stands on ground its floor shows: what it hangs over is never scenery (Planet X's
  Large UFO), and one in a pit is on the floor of the arena round it (the Machinist). One of Robot
  Factory's Energy Nodes hangs over a gap with no ground. An objective's or exit's pin stands on its own
  ground in the picture, even under a floor that is walked on. _(the lead's brief, 2026-12-27)_
- **MAP-12** The map ends 16 m from the nearest pathing node or pin, seen from above, on every level:
  slopes and cliffs that run on further are cut there, in the outline and the picture alike, and the
  frame closes in on what's left. No node or pin loses its ground, and a player's note, kept by its
  place in the level, stays on its spot. _(the lead's brief, 2026-12-27)_
- A device that can't shade draws the flat map of before: the floor's sections over the level's
  others, dimmed.
