import { describe, expect, it } from 'vitest';
import type { Vec3 } from './pak.js';
import { groundLookup, groundOutline, sceneryGround, walkedPatches, wallsOnGround } from './surface.js';
import type { Segment, Triangle3 } from './surface.js';

const p = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** Level ground over x0..x1, z 0..4. */
const level = (x0: number, x1: number, y: number): Triangle3[] => [
    [p(x0, y, 0), p(x0, y, 4), p(x1, y, 0)],
    [p(x1, y, 0), p(x0, y, 4), p(x1, y, 4)],
];
const total = (lines: readonly Segment[]): number =>
    lines.reduce((sum, [[x0, z0], [x1, z1]]) => sum + Math.hypot(x1 - x0, z1 - z0), 0);

describe('groundLookup', () => {
    it('MAP-03: gives every height at a spot, a slope its own height there, and none off the ground', () => {
        const slope: Triangle3 = [p(0, 0, 0), p(0, 0, 4), p(8, 4, 0)];
        const at = groundLookup([...level(0, 8, -3), slope]);
        expect(at(2, 1).sort()).toEqual([-3, 1]);
        expect(at(9, 1)).toEqual([]);
    });
});

describe('groundOutline', () => {
    it('MAP-04: goes round the ground once, not along the edges its triangles share', () => {
        const lines = groundOutline([...level(0, 4, 0), ...level(4, 8, 0)]);
        expect(total(lines)).toBeCloseTo(24);
        expect(lines.flat().every(([x, z]) => x === 0 || x === 8 || z === 0 || z === 4)).toBe(true);
    });

    it('MAP-04: leaves out the edges that lie over other ground', () => {
        expect(total(groundOutline(level(0, 4, 9), groundLookup(level(0, 2, 0))))).toBeCloseTo(8);
        expect(groundOutline(level(1, 3, 9), groundLookup(level(0, 4, 0)))).toEqual([]);
    });
});

describe('sceneryGround', () => {
    const cliff = level(100, 110, 5);
    it('MAP-05: is a large patch with no pathing node on it, however near one hangs under or over it', () => {
        const room = level(0, 10, 0);
        expect(sceneryGround([...room, ...cliff], [p(1, 0.5, 1)], [])).toEqual(new Set(cliff));
        expect(sceneryGround(cliff, [p(101, 0, 1)], [])).toEqual(new Set(cliff));
        expect(sceneryGround(cliff, [p(101, 6, 1)], [])).toEqual(new Set());
    });

    it('MAP-05: is not a floor piece beside a node at its height that shares no corner with the ground there', () => {
        const piece = level(10, 20, 0).map(([a, b, c]): Triangle3 => [p(a.x, a.y, a.z + 1), p(b.x, b.y, b.z + 1), p(c.x, c.y, c.z + 1)]);
        const raised = piece.map(([a, b, c]): Triangle3 => [p(a.x, 2, a.z), p(b.x, 2, b.z), p(c.x, 2, c.z)]);
        expect(sceneryGround([...level(0, 10, 0), ...piece], [p(7, 0, 2)], [])).toEqual(new Set());
        expect(sceneryGround([...level(0, 10, 0), ...raised], [p(7, 0, 2)], [])).toEqual(new Set(raised));
        expect(sceneryGround([...level(0, 10, 0), ...piece], [p(3, 0, 2)], [])).toEqual(new Set(piece));
    });

    it('MAP-05: is not a small patch, nor ground that joins a patch with a node on it', () => {
        expect(sceneryGround(level(0, 2, 1), [], [])).toEqual(new Set());
        expect(sceneryGround([...cliff, ...level(110, 120, 5)], [p(101, 5, 1)], [])).toEqual(new Set());
    });
});

describe('sceneryGround under a pin', () => {
    it('MAP-11: is not the first ground a pin hangs over, but what lies under that is, or far below', () => {
        const [pad, below] = [level(0, 10, 0), level(0, 10, -3)];
        expect(sceneryGround([...pad, ...below], [], [p(1, 9, 1)])).toEqual(new Set(below));
        expect(sceneryGround(pad, [], [p(1, 13, 1)])).toEqual(new Set(pad));
        expect(sceneryGround(pad, [], [p(1, -1, 1)])).toEqual(new Set(pad));
    });
});

describe('walkedPatches', () => {
    it('MAP-10: is the patch a node stands on, whole, and not the one beside it', () => {
        const [street, pane] = [[...level(0, 10, 0), ...level(10, 20, 0)], level(21, 30, 0)];
        expect(walkedPatches([...street, ...pane], [p(1, 0.5, 1)])).toEqual(new Set(street));
        expect(walkedPatches(pane, [p(22, 5, 1)])).toEqual(new Set());
    });
});

describe('wallsOnGround', () => {
    const at = groundLookup(level(0, 4, 0));
    /* a wall along z = 1 from x 1 to 3, its front towards +z */
    const wall = (lo: number, hi: number): Triangle3[] => [
        [p(1, lo, 1), p(3, lo, 1), p(1, hi, 1)],
        [p(3, lo, 1), p(3, hi, 1), p(1, hi, 1)],
    ];
    const back = (ts: Triangle3[]): Triangle3[] => ts.map(([a, b, c]) => [b, a, c]);

    it('MAP-06: draws what stands at waist height over the ground, with the heights it spans', () => {
        const lines = wallsOnGround(wall(0, 2), at);
        /* its two triangles meet along the diagonal: each draws its own half */
        expect(total(lines.map(w => [w.from, w.to]))).toBeCloseTo(2);
        expect(lines.map(w => [w.bottom, w.top])).toEqual([[0, 2], [0, 2]]);
        expect(lines.every(w => w.from[1] === 1 && w.to[1] === 1)).toBe(true);
    });

    it.each([
        ['a kerb', wall(0, 0.5)],
        ['a lintel', wall(2, 3)],
        ['a wall over no ground', wall(0, 2).map((t): Triangle3 => [p(t[0].x + 9, t[0].y, 1), p(t[1].x + 9, t[1].y, 1), p(t[2].x + 9, t[2].y, 1)])],
        ['a wall whose front faces off the ground', back(wall(0, 2)).map((t): Triangle3 => [p(t[0].x, t[0].y, 0.1), p(t[1].x, t[1].y, 0.1), p(t[2].x, t[2].y, 0.1)])],
    ])('MAP-06: leaves out %s', (_, tris) => {
        expect(wallsOnGround(tris, at)).toEqual([]);
    });
});
