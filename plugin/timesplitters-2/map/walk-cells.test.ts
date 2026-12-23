import { describe, expect, it } from 'vitest';
import type { Vec3 } from './pak.js';
import { CELL_M, groundCells } from './walk-cells.js';
import type { GroundCell, SectionGround, Triangle3d } from './walk-cells.js';

type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const floor = ([x0, z0, x1, z1]: Rect, y: number): Triangle3d[] => [
    [at(x0, y, z0), at(x1, y, z0), at(x0, y, z1)],
    [at(x1, y, z0), at(x1, y, z1), at(x0, y, z1)],
];
/* an upright wall along the line between two points, from one height to another */
const wall = ([x0, z0, x1, z1]: Rect, foot: number, top: number): Triangle3d[] => [
    [at(x0, foot, z0), at(x1, foot, z1), at(x0, top, z0)],
    [at(x1, foot, z1), at(x1, top, z1), at(x0, top, z0)],
];
const section = (floors: Triangle3d[], walls: Triangle3d[] = [], id = 1): SectionGround => ({
    section: id,
    floors,
    walls,
});

/* the node a spot's ground belongs to: undefined where there is none */
const nodeAt = (cells: readonly GroundCell[], x: number, z: number, y = 0): number | undefined =>
    cells.find(
        c => c.ix === Math.floor(x / CELL_M) && c.iz === Math.floor(z / CELL_M) && Math.abs(c.y - y) < 0.5,
    )?.node;

describe('groundCells', () => {
    it('MAP-02: gives each spot of floor to the node nearest it on foot', () => {
        const cells = groundCells([section(floor([0, 0, 20, 4], 0))], [at(2, 0, 2), at(18, 0, 2)]);
        expect(nodeAt(cells, 5.1, 1.1)).toBe(0);
        expect(nodeAt(cells, 14.1, 1.1)).toBe(1);
        expect(cells.find(c => c.ix === 10 && c.iz === 2)?.section).toBe(1);
    });

    it('MAP-02: walks round a wall, so ground beside it goes to the node on its own side', () => {
        const nodes = [at(1, 0, 2), at(9, 0, 2)];
        const ground = floor([0, 0, 10, 4], 0);
        /* node 0 is nearer x = 3 as the crow flies; a wall at x = 2 stands between them */
        const across = wall([2, -1, 2, 5], 0, 3);
        expect(nodeAt(groundCells([section(ground)], nodes), 3.1, 2.1)).toBe(0);
        expect(nodeAt(groundCells([section(ground, across)], nodes), 3.1, 2.1)).toBe(1);
        /* a slanted wall, whose box covers more than it does */
        const slanted = wall([1.5, -1, 2.5, 5], 0, 3);
        expect(nodeAt(groundCells([section(ground, slanted)], nodes), 3.1, 2.1)).toBe(1);
        /* a kerb or a lintel isn't in the way */
        expect(nodeAt(groundCells([section(ground, wall([2, -1, 2, 5], 0, 0.5))], nodes), 3.1, 2.1)).toBe(0);
        expect(nodeAt(groundCells([section(ground, wall([2, -1, 2, 5], 2, 3))], nodes), 3.1, 2.1)).toBe(0);
    });

    it('MAP-02: keeps floors over each other apart, and climbs a step but no ledge', () => {
        const stacked = groundCells(
            [section(floor([0, 0, 6, 4], 0)), section(floor([0, 0, 6, 4], 5), [], 2)],
            [at(3, 0, 2), at(3, 5, 2)],
        );
        expect(nodeAt(stacked, 1.1, 1.1, 0)).toBe(0);
        expect(nodeAt(stacked, 1.1, 1.1, 5)).toBe(1);
        const beside = (y: number) =>
            groundCells([section([...floor([0, 0, 4, 4], 0), ...floor([4, 0, 8, 4], y)])], [at(2, 0, 2)]);
        expect(nodeAt(beside(0.8), 6.1, 2.1, 0.8)).toBe(0);
        expect(nodeAt(beside(1.3), 6.1, 2.1, 1.3)).toBeUndefined();
    });

    it('MAP-02: walks up a slope, and stands a node on the nearest of two floors', () => {
        /* a ramp from 0 up to 4 over 8 m, onto a landing */
        const ramp: Triangle3d[] = [
            [at(4, 0, 0), at(12, 4, 0), at(4, 0, 4)],
            [at(12, 4, 0), at(12, 4, 4), at(4, 0, 4)],
        ];
        const cells = groundCells(
            [section([...floor([0, 0, 4, 4], 0), ...ramp, ...floor([12, 0, 16, 4], 4)])],
            [at(8, 2, 2)],
        );
        expect(nodeAt(cells, 6.1, 2.1, 1)).toBe(0);
        expect(nodeAt(cells, 14.1, 2.1, 4)).toBe(0);
        const over = groundCells(
            [section([...floor([0, 0, 4, 4], 0), ...floor([0, 0, 4, 4], 1.4)])],
            [at(2.1, 1, 2.1)],
        );
        expect(over.filter(c => c.ix === 1 && c.iz === 1).map(c => c.y)).toEqual([1.4]);
    });

    it('MAP-02: leaves out ground far from every node, and reaches a little past the floor by one', () => {
        const cells = groundCells([section(floor([0, 0, 40, 4], 0))], [at(1, 0, 2)]);
        expect(nodeAt(cells, 10.1, 2.1)).toBe(0);
        expect(nodeAt(cells, 15.1, 2.1)).toBeUndefined();
        expect(nodeAt(cells, 1.1, -0.9)).toBe(0);
        expect(nodeAt(cells, 1.1, -1.4)).toBeUndefined();
    });

    it('MAP-02: a node over no floor still has the ground it stands on', () => {
        const cells = groundCells([], [at(1.1, 7, 1.1)]);
        expect(nodeAt(cells, 1.1, 1.1, 7)).toBe(0);
    });
});
