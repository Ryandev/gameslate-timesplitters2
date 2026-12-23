import { describe, expect, it } from 'vitest';
import { stripTriangles } from './geometry.js';
import type { XbrVertex } from './pak.js';

const NO_TRIANGLE = 0x80;
/** A strip along +x, its vertices at z 0 and 1 by turns. */
const strip = (x: number, count: number, flipped: boolean): XbrVertex[] =>
    Array.from({ length: count }, (_, i) => ({ x: x + i, y: 0, z: i % 2, flags: i < 2 ? NO_TRIANGLE : 0, flipped }));
/** Which way each triangle's front faces. */
const facing = (verts: XbrVertex[]): string[] =>
    stripTriangles(verts).map(([a, b, c]) => ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0 ? 'up' : 'down'));

describe('stripTriangles', () => {
    it('MAP-05: faces a whole strip one way, each strip by its own winding, however many triangles the last had', () => {
        expect(facing(strip(0, 5, false))).toEqual(['up', 'up', 'up']);
        expect(facing([...strip(0, 3, false), ...strip(9, 4, false), ...strip(20, 4, true)])).toEqual(['up', 'up', 'up', 'down', 'down']);
    });
});
