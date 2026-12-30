import type { AssetOutput } from '@mabelguide/sdk';
import { levelGround } from '../map/floorplan.js';
import { extractStoryLevelGeometry, levelFiles } from '../map/geometry.js';
import type { P8ck } from '../map/pak.js';
import type { PlacedPin } from '../stages.js';
import { VIEW_H, VIEW_W } from '../map/projection.js';
import { levelSurfaces, textureFile } from './faces.js';
import { paintFloor } from './painter.js';
import type { Picture } from './painter.js';
import { Textures } from './textures.js';

/** Pixels a drawing unit: an iPad's own, with the whole map across it. */
const SIZE = 2;

/** Each floor of a Story level painted from above, under the id of the outline it stands beside. */
export function paintLevel(pak: P8ck, levelId: number, pins: readonly PlacedPin[]): Array<{ id: string; picture: Picture }> {
    const geom = extractStoryLevelGeometry(pak, levelId, pins);
    const { proj, floors } = levelGround(levelId, geom);
    const surfaces = levelSurfaces(pak.read(levelFiles(levelId).xbr));
    const textures = new Textures(id => textureFile(pak, id));
    const frame = { proj, size: SIZE, width: VIEW_W * SIZE, height: VIEW_H * SIZE };
    return floors.map(floor => ({ id: floor.id, picture: paintFloor(frame, { ...floor, spots: geom.spots }, surfaces, textures) }));
}

/** A Story level's pictures, a floor each: the app's Render, beside the Outline. */
export const buildDrawn = (pak: P8ck, levelId: number, pins: readonly PlacedPin[]): AssetOutput[] =>
    paintLevel(pak, levelId, pins).map(({ id, picture: { width, height, pixels } }) => ({
        kind: 'image',
        purpose: 'map',
        id,
        encoding: { format: 'webp', quality: 85 },
        width,
        height,
        pixels,
    }));
