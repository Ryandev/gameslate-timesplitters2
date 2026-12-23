import { describe, expect, it } from 'vitest';
import { bytesInput } from '../fixtures/files.js';
import { makeLevelPak } from '../fixtures/level.js';
import { extractStoryLevelGround } from './geometry.js';
import { openP8ck } from './pak.js';
import type { Triangle3d } from './walk-cells.js';

const LEVEL = 35;

/* the heights a set of triangles spans, and how many there are */
const heights = (tris: readonly Triangle3d[]) => {
    const ys = tris.flat().map(v => v.y);
    return { count: tris.length, from: Math.min(...ys), to: Math.max(...ys) };
};

describe('extractStoryLevelGround', () => {
    it("MAP-02: gives each section's floors and its walls apart, under the section's own number", () => {
        const pak = openP8ck(
            bytesInput(
                'l.pak',
                makeLevelPak(
                    LEVEL,
                    [null, { xz: [0, 0, 8, 8], y: 1, wall: 3 }, { xz: [8, 0, 16, 8], y: 2 }],
                    [
                        [1, 1, 1],
                        [15, 2, 7],
                    ],
                ),
            ),
        );
        if (!pak) throw new Error('not a pak');
        const [empty, walled, open, ...rest] = extractStoryLevelGround(pak, LEVEL);
        expect(rest).toEqual([]);
        expect(empty).toEqual({ section: 1, floors: [], walls: [] });
        expect(walled?.section).toBe(2);
        expect(heights(walled?.floors ?? [])).toEqual({ count: 2, from: 1, to: 1 });
        expect(heights(walled?.walls ?? [])).toEqual({ count: 2, from: 1, to: 4 });
        expect(open?.section).toBe(3);
        expect(heights(open?.floors ?? [])).toEqual({ count: 2, from: 2, to: 2 });
        expect(open?.walls).toEqual([]);
    });
});
