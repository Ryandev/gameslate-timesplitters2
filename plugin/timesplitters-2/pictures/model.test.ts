import { describe, expect, it } from 'vitest';
import { board, makeModel } from '../fixtures/model.js';
import { readModel } from './model.js';

const ONE = board(0, [0, 1, 0, 1, 0]);

describe('readModel (PICTURES-01)', () => {
    it("reads each mesh's triangles, each in its own strip's texture", () => {
        const second = { ...board(1, [2, 3, 0, 1, 5]), list: [4, 5, 6] };
        const meshes = readModel(makeModel([700, 41], [{ solid: { strips: [ONE, second] } }]));
        expect(meshes.map(m => m.kind)).toEqual(['solid']);
        expect(meshes[0]?.triangles.map(t => t.texture)).toEqual([700, 700, 41]);
        expect(meshes[0]?.triangles[2]?.corners.map(c => c.position)).toEqual([[2, 0, 5], [3, 0, 5], [2, 1, 5]]);
        expect(meshes[0]?.triangles[2]?.corners.map(c => c.uv)).toEqual([[0, 1], [1, 1], [0, 0]]);
    });

    it('reads every part, and its details and see-through meshes apart from its solid one', () => {
        const strips = [ONE];
        const meshes = readModel(makeModel([1], [{ solid: { strips }, clear: { strips } }, {}, { detail: { strips } }]));
        expect(meshes.map(m => m.kind)).toEqual(['solid', 'clear', 'detail']);
    });

    it('takes a strip drawn with the one before as drawn there, and never draws a marker', () => {
        const joined = { material: 0, corners: board(0, [5, 6, 0, 1, 0]).corners };
        const first = { ...ONE, list: [0, 1, 2, 4, 5, 6] };
        const marker = { material: 0xffff, corners: ONE.corners, list: [8, 9, 10] };
        const [mesh] = readModel(makeModel([3], [{ solid: { strips: [first, joined, marker] } }]));
        expect(mesh?.triangles.map(t => t.corners[0].position[0])).toEqual([0, 5]);
    });

    it('reads its light as normals, or as colours whose middle value is the texture as it is', () => {
        const lit = { material: 0, corners: ONE.corners.map(c => ({ ...c, normal: [0, 1, 0], colour: [128, 64, 0] }) as const), list: [0, 1, 2] };
        const corner = (light: 'normals' | 'colours') => readModel(makeModel([1], [{ solid: { strips: [lit], light } }]))[0]?.triangles[0]?.corners[0];
        expect(corner('normals')).toMatchObject({ normal: [0, 1, 0], colour: [1, 1, 1] });
        expect(corner('colours')).toMatchObject({ normal: null, colour: [1, 0.5, 0] });
    });

    it('refuses a list of part of a triangle, a corner or a material the model has not, and parts past its start', () => {
        const of = (strip: Partial<typeof ONE>) => () => readModel(makeModel([1], [{ solid: { strips: [{ ...ONE, ...strip }] } }]));
        expect(of({ list: [0, 1] })).toThrow("a list of 2 corners isn't whole triangles");
        expect(of({ list: [0, 1, 4] })).toThrow('a triangle past the 4 corners');
        expect(of({ material: 1 })).toThrow('a strip of material 1 of 1');
        const many = makeModel([1], [{}]);
        const view = new DataView(many.buffer);
        view.setUint32(view.getUint32(4, true), 99, true);
        expect(() => readModel(many)).toThrow("99 parts don't fit before the footer");
    });
});
