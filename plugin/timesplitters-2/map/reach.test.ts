import { expect, it } from 'vitest';
import { groundInReach, walkedGround } from './reach.js';
import type { Spot } from './reach.js';
import { groundLookup } from './surface.js';
import type { Triangle3 } from './surface.js';

const square = (x0: number, z0: number, x1: number, z1: number, y: number): Triangle3[] => {
    const [a, b, c, d] = [{ x: x0, y, z: z0 }, { x: x0, y, z: z1 }, { x: x1, y, z: z0 }, { x: x1, y, z: z1 }];
    return [[a, b, c], [c, b, d]];
};
const spot = (x: number, y: number, z: number): Spot => ({ x, y, z, at: y });
const turn = ([a, b, c]: Triangle3) => (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);

it('MAP-12: cuts ground off at one distance from where anyone walks, even within one triangle', () => {
    const kept = groundInReach(square(-100, -100, 100, 100, 3), [spot(0, 3, 0), spot(20, 3, 0)]);
    const heightsAt = groundLookup(kept);
    for (const [x, z] of [[0, 0], [15, 0], [35, 0], [-15, 0], [0, 15]] as const) expect(heightsAt(x, z)[0], `${x}, ${z}`).toBeCloseTo(3);
    for (const [x, z] of [[-17, 0], [37, 0], [0, 17], [90, 90]] as const) expect(heightsAt(x, z), `${x}, ${z}`).toEqual([]);
    /* still facing up */
    expect(kept.every(t => turn(t) > 0)).toBe(true);
});

it('MAP-12: leaves ground within the distance as it is, and drops what is wholly past it', () => {
    const near = square(-5, -5, 5, 5, 0);
    expect(groundInReach([...near, ...square(60, 0, 70, 10, 0)], [spot(0, 0, 0)])).toEqual(near);
});

const FLOOR = { id: 'main', from: -2, to: 10 };
const offAt = (y: number, spots: Spot[]): number => Math.min(...walkedGround(square(-2, -2, 2, 2, y), spots, FLOOR).off);

it('MAP-09: takes the floor over the roof on it, and a floor of its own over another\'s', () => {
    const inside = [spot(0, 0, 0)];
    expect(offAt(0, inside)).toBeLessThan(offAt(3, inside));
    /* walked on both: neither is nearer, so the higher shows */
    expect(offAt(3, [...inside, spot(0, 3, 0)])).toBe(offAt(0, inside));
    /* another floor's */
    expect(offAt(-20, [spot(0, -20, 0)])).toBeGreaterThan(offAt(0, inside));
    expect(offAt(-20, [{ ...spot(0, -20, 0), floor: 'main' }])).toBe(offAt(0, inside));
});

it('MAP-11: takes the ground a pin stands on over a walked floor above it', () => {
    const both = [spot(0, 0, 0), spot(0, 3, 0)];
    expect(offAt(0, [...both, { ...spot(0, 0, 0), pin: true }])).toBeLessThan(offAt(3, both));
});
