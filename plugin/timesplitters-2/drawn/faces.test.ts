import { expect, it } from 'vitest';
import { levelSurfaces, PER_CORNER } from './faces.js';

const RECORD = 156;
const [STRIPS, LISTS, PLACES, UVS, COLOURS, DATA_END] = [16, 40, 60, 160, 240, 300];

/* one part: a strip of one triangle over x 0..4 at height `y`, its corners by `order` */
function part(at: number, y: number, order: readonly number[], view: DataView): void {
    const record = at + DATA_END;
    view.setUint32(record + 0x14, at + STRIPS, true);
    view.setUint32(record + 0x90, at + LISTS, true);
    for (const [k, from] of [PLACES, UVS, COLOURS].entries()) view.setUint32(record + 0x24 + 4 + k * 4, at + from, true);
    /* a strip of the first material, then the end's mark */
    view.setUint16(at + STRIPS + STRIPS_BYTES + 8, 0xffff, true);
    view.setUint32(at + LISTS, at, true);
    view.setUint32(at + LISTS + 4, 3, true);
    order.forEach((corner, i) => view.setUint16(at + i * 2, corner, true));
    [[0, 0], [0, 4], [4, 0]].forEach(([x, z], i) => {
        view.setFloat32(at + PLACES + i * 16, x!, true);
        view.setFloat32(at + PLACES + i * 16 + 4, y, true);
        view.setFloat32(at + PLACES + i * 16 + 8, z!, true);
        view.setUint32(at + COLOURS + i * 4, 0x7f808080, true);
    });
}
const STRIPS_BYTES = 10;

it('MAP-10: paints the faces that face up, from every part of a section', () => {
    const bytes = new Uint8Array(4096);
    const view = new DataView(bytes.buffer);
    /* the records of a section's parts lie one after another, so each part's data comes before them all */
    const [first, second, down] = [64, 500, 1000];
    part(first, 1, [0, 1, 2], view);
    part(second, 7, [0, 1, 2], view);
    part(down, 9, [0, 2, 1], view);
    const data = 2000 + 3 * RECORD;
    [first, second, down].forEach((at, i) => bytes.copyWithin(2000 + i * RECORD, at + DATA_END, at + DATA_END + RECORD));
    view.setUint32(data, 3, true);
    const materials = data + 16;
    view.setUint32(materials, 42, true);
    const index = materials + 32;
    view.setUint32(0, materials, true);
    view.setUint32(4, index, true);
    view.setUint32(index + 176, data, true);
    const found = levelSurfaces(bytes.subarray(0, index + 2 * 176));
    expect(found.map(s => [s.corners[1], s.corners.length, s.texture, s.order])).toEqual([
        [1, 3 * PER_CORNER, 42, 0],
        [7, 3 * PER_CORNER, 42, 0],
    ]);
});
