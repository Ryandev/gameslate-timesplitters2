import { navGraphProblems } from '@gameslate/sdk';
import type { NavGraph } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import type { PadLink, Vec3 } from './pak.js';
import { levelNavGraphs } from './nav.js';
import { centreOf, groundCells } from './walk-cells.js';
import type { PinSpot } from './nav.js';
import type { SectionGround, Triangle3d } from './walk-cells.js';

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const square = (x0: number, x1: number, y: number): Triangle3d[] => [
    [at(x0, y, 0), at(x1, y, 0), at(x0, y, 4)],
    [at(x1, y, 0), at(x1, y, 4), at(x0, y, 4)],
];
const BANDS = [
    { slug: 'upper', yLo: 3, yHi: 20 },
    { slug: 'lower', yLo: -5, yHi: 3 },
];
const both = (from: number, to: number): PadLink => ({ from, to, oneWay: false });

function graphsOf(ground: SectionGround[], nodes: Vec3[], links: PadLink[], pins: PinSpot[] = []): Record<string, NavGraph> {
    const graphs = levelNavGraphs({
        pad: { nodes, links },
        ground,
        layers: [
            { id: 'upper', rooms: [2] },
            { id: 'lower', rooms: [1] },
        ],
        bands: BANDS,
        pins,
    });
    expect(navGraphProblems(graphs)).toEqual([]);
    return graphs;
}

type Spot = readonly [layer: string, x: number, y: number, z: number];
type Graphs = Record<string, NavGraph>;

/* whether a point is in an area, by the even-odd rule over all its outlines, as the app asks */
function holds(loops: readonly (readonly number[])[], x: number, z: number): boolean {
    const round = loops.filter(l => {
        const xs = l.filter((_, i) => i % 2 === 0);
        const zs = l.filter((_, i) => i % 2 === 1);
        return x >= Math.min(...xs) && x < Math.max(...xs) && z >= Math.min(...zs) && z < Math.max(...zs);
    });
    return round.length % 2 === 1;
}

/* the area a spot is in: of those over each other, the one whose floor is nearest, as the app asks */
function areaAt(graphs: Graphs, [layer, x, y, z]: Spot): number | undefined {
    const areas = graphs[layer]?.areas ?? [];
    return areas
        .flatMap((a, i) => (holds(a.loops, x, z) ? [{ i, gap: Math.abs(a.floor - y) }] : []))
        .sort((a, b) => a.gap - b.gap)[0]?.i;
}

/* a way with one more crossing: one on the spot of the last is the same place */
const then = (way: readonly string[], next: string): string[] => {
    const last = way.at(-1);
    return last !== undefined && next.startsWith(last) ? [...way.slice(0, -1), next] : [...way, next];
};

/* where the shortest way between two spots crosses, floor by floor; undefined when there is none */
function wayBetween(graphs: Graphs, from: Spot, to: Spot): string[] | undefined {
    const [start, goal] = [areaAt(graphs, from), areaAt(graphs, to)];
    if (start === undefined || goal === undefined) return undefined;
    const open = [{ layer: from[0], area: start, x: from[1], z: from[3], cost: 0, way: [] as string[] }];
    const done = new Map<string, number>();
    let best: { cost: number; way: string[] } | undefined;
    for (let at = open.shift(); at; at = open.shift()) {
        const { layer, area, x, z, cost, way } = at;
        const key = [layer, area, x, z].join();
        if (cost >= (done.get(key) ?? Infinity)) continue;
        done.set(key, cost);
        const total = cost + Math.hypot(to[1] - x, to[3] - z);
        if (layer === to[0] && area === goal && total < (best?.cost ?? Infinity)) best = { cost: total, way };
        for (const l of graphs[layer]?.links.filter(k => k.from === area) ?? []) {
            const [lx, lz] = l.dest ?? l.a;
            const on = l.toLayer ?? layer;
            /* to 5 cm: a gate onto the ground is a centimetre from its link's end */
            const spot = l.a.map(v => Math.round(v * 20) / 20).join();
            const said = l.toLayer ? `${spot} to ${on}` : spot;
            /* walking an area costs its factor, as in the app */
            const walk = Math.hypot(l.a[0] - x, l.a[1] - z) * (graphs[layer]?.areas[area]?.costFactor ?? 1);
            const hop = Math.hypot(lx - l.a[0], lz - l.a[1]);
            open.push({ layer: on, area: l.to, x: lx, z: lz, cost: cost + walk + hop, way: then(way, said) });
        }
    }
    return best?.way;
}

/*
 * How much longer than the first route a walk is that asks the way again each metre, as the app
 * does; Infinity when it never gets there.
 */
function follow(graphs: Graphs, from: Spot, to: Spot, heightAt: (x: number) => number = () => 0): number {
    const [layer] = from;
    let at = from;
    const first = Math.hypot(to[1] - from[1], to[3] - from[3]);
    for (let walked = 0; walked < 100; walked++) {
        const way = wayBetween(graphs, at, to)?.map(s => s.split(',').map(Number));
        if (!way) return Infinity;
        const next = [...way, [to[1], to[3]]].find(([x = NaN, z = NaN]) => Math.hypot(x - at[1], z - at[3]) > 0.05);
        const [x = to[1], z = to[3]] = next ?? [];
        const gap = Math.hypot(x - at[1], z - at[3]);
        if (Math.hypot(to[1] - at[1], to[3] - at[3]) <= 1) return walked / first;
        const step = Math.min(1, gap) / gap;
        const nx = at[1] + (x - at[1]) * step;
        at = [layer, nx, heightAt(nx), at[3] + (z - at[3]) * step];
    }
    return Infinity;
}

describe('levelNavGraphs', () => {
    const lower: SectionGround = { section: 1, floors: square(0, 10, 0), walls: [] };
    const rect = (x0: number, z0: number, x1: number, z1: number, y = 0): Triangle3d[] => [
        [at(x0, y, z0), at(x1, y, z0), at(x0, y, z1)],
        [at(x1, y, z0), at(x1, y, z1), at(x0, y, z1)],
    ];

    it('MAP-02: a route runs along the link between two nodes, both ways', () => {
        const graphs = graphsOf([lower], [at(1, 0, 2), at(9, 0, 2)], [both(0, 1)]);
        expect(wayBetween(graphs, ['lower', 3.1, 0, 1.1], ['lower', 7.1, 0, 1.1])).toEqual(['5,2']);
        expect(wayBetween(graphs, ['lower', 7.1, 0, 1.1], ['lower', 3.1, 0, 1.1])).toEqual(['5,2']);
        expect(graphs['lower']?.links.every(l => l.kind === 'walk')).toBe(true);
    });

    it('MAP-02: a player short of a corner is led round it over the ground, not across it', () => {
        /* an L: along the bottom, then up its right side */
        const ground = { section: 1, floors: [...rect(0, 0, 10, 4), ...rect(8, 4, 10, 12)], walls: [] };
        const nodes = [at(1, 0, 2), at(9, 0, 2), at(9, 0, 10)];
        const graphs = graphsOf([ground], nodes, [both(0, 1), both(1, 2)]);
        /* past the middle of the first link; a step off the ground would end the walk */
        expect(follow(graphs, ['lower', 6.1, 0, 2.1], ['lower', 9.1, 0, 10.1])).toBeLessThan(1.3);
        /* once round it, straight on */
        expect(wayBetween(graphs, ['lower', 9.1, 0, 4.1], ['lower', 9.1, 0, 10.1])).toEqual(['9,6']);
    });

    describe("where a link passes over another node's ground", () => {
        const ground = { section: 1, floors: rect(0, 0, 18, 12), walls: [] };
        /* a link along the bottom, and one up from beside its middle that doesn't meet it */
        const nodes = [at(1, 0, 2), at(17, 0, 2), at(9, 0, 3), at(9, 0, 11)];
        const links = [both(0, 1), both(2, 3)];
        const [left, right, top]: Spot[] = [
            ['lower', 1.1, 0, 1.1],
            ['lower', 17.1, 0, 1.1],
            ['lower', 9.1, 0, 11.1],
        ];

        it('MAP-02: a player following it is led on along it, not back to the other node', () => {
            const graphs = graphsOf([ground], nodes, links);
            expect(wayBetween(graphs, ['lower', 8.1, 0, 2.1], right!)).toEqual(['9,2']);
            expect(follow(graphs, ['lower', 10.1, 0, 2.1], right!)).toBeLessThan(1.2);
        });

        it('MAP-02: no route passing through turns from one link to the other there', () => {
            const graphs = graphsOf([ground], nodes, [...links, both(1, 3)]);
            /* by the links, though the ground lies open between them */
            expect(wayBetween(graphs, left!, ['lower', 9.1, 0, 5.1])).toEqual(['9,2', '17,2', '13,6.5', '9,11', '9,7']);
        });

        it('MAP-02: a waypoint there is reached from either, over the ground', () => {
            const graphs = graphsOf([ground], nodes, [...links, both(1, 3)]);
            const here: Spot = ['lower', 8.1, 0, 2.1];
            for (const from of [left!, right!, top!, ['lower', 9.1, 0, 4.1] satisfies Spot])
                expect(follow(graphs, from, here), from.join()).toBeLessThan(2);
        });

        it('MAP-02: a drop passing over it leads on down, never back to its top', () => {
            const floors = [...rect(0, 0, 5, 12, 2), ...rect(5, 0, 18, 12)];
            const [, ...others] = nodes;
            const drop = [{ from: 0, to: 1, oneWay: true }];
            const graphs = graphsOf([{ ...ground, floors }], [at(1, 2, 2), ...others], drop);
            expect(wayBetween(graphs, ['lower', 7.1, 0, 2.1], right!)).toEqual(['9,2']);
            expect(wayBetween(graphs, ['lower', 7.1, 0, 2.1], ['lower', 1.1, 2, 2.1])).toBeUndefined();
        });

        it('MAP-02: a bridge high over it leads nowhere from under it', () => {
            const bridge = { section: 1, floors: rect(0, 1, 18, 3, 5), walls: [] };
            const high = [at(1, 5, 2), at(17, 5, 2), at(9, 0, 3), at(9, 0, 11)];
            const graphs = graphsOf([ground, bridge], high, links);
            expect(wayBetween(graphs, ['lower', 8.1, 5, 2.1], ['lower', 17.1, 5, 2.1])).toEqual(['9,2']);
            expect(wayBetween(graphs, ['lower', 8.1, 0, 2.1], ['lower', 17.1, 5, 2.1])).toBeUndefined();
        });
    });

    it('MAP-02: ground beside a drop leads down it, never back up', () => {
        const ground = { section: 1, floors: [...rect(0, 0, 5, 4, 1), ...rect(5, 0, 10, 4, 0)], walls: [] };
        const graphs = graphsOf([ground], [at(1, 1, 2), at(9, 0, 2)], [{ from: 0, to: 1, oneWay: true }]);
        expect(wayBetween(graphs, ['lower', 6.1, 0, 2.1], ['lower', 1.1, 1, 2.1])).toBeUndefined();
        expect(wayBetween(graphs, ['lower', 4.1, 1, 2.1], ['lower', 9.1, 0, 2.1])).toEqual(['5,2']);
    });

    describe('on the last leg to a pin, asking the way again each metre', () => {
        it('MAP-02: leads on past a link that crosses between the node and the pin', () => {
            const ground = { section: 1, floors: rect(0, 0, 18, 12), walls: [] };
            const nodes = [at(9, 0, 1), at(1, 0, 6), at(17, 0, 6)];
            const graphs = graphsOf([ground], nodes, [both(1, 2)]);
            expect(follow(graphs, ['lower', 9.1, 0, 1.1], ['lower', 9.1, 0, 9.1])).toBeLessThan(1.5);
        });

        it('MAP-02: crosses from one part of a wide ramp to the next where the player is', () => {
            const wide: Triangle3d[] = [
                [at(4, 0, 0), at(10, 3, 0), at(4, 0, 16)],
                [at(10, 3, 0), at(10, 3, 16), at(4, 0, 16)],
            ];
            const ground = { section: 1, floors: [...rect(0, 0, 4, 16), ...wide], walls: [] };
            const graphs = graphsOf([ground], [at(3, 0, 8)], []);
            const heightAt = (x: number) => Math.max(0, (x - 4) / 2);
            const [from, to]: Spot[] = [
                ['lower', 5.1, 0.55, 2.1],
                ['lower', 9.1, 2.55, 2.1],
            ];
            expect(follow(graphs, from!, to!, heightAt)).toBeLessThan(2);
        });

        it('MAP-02: leads on up a ramp whose one node is at its foot', () => {
            const ramp: Triangle3d[] = [
                [at(4, 0, 0), at(16, 6, 0), at(4, 0, 4)],
                [at(16, 6, 0), at(16, 6, 4), at(4, 0, 4)],
            ];
            const ground = { section: 1, floors: [...rect(0, 0, 4, 4), ...ramp], walls: [] };
            const graphs = levelNavGraphs({
                pad: { nodes: [at(2, 0, 2)], links: [] },
                ground: [ground],
                layers: [{ id: 'lower', rooms: [1] }],
                bands: [{ slug: 'lower', yLo: -5, yHi: 20 }],
                pins: [],
            });
            const heightAt = (x: number) => Math.max(0, (x - 4) / 2);
            expect(follow(graphs, ['lower', 2.1, 0, 2.1], ['lower', 15.1, 5.55, 2.1], heightAt)).toBeLessThan(1.5);
        });
    });

    it('MAP-02: a link up stairs at one end leads on along the flat, over another node\'s ground', () => {
        /* flat for 12, then 4 up in 4: far from a straight line between the two nodes */
        const stairs: Triangle3d[] = [
            [at(12, 0, 0), at(16, 4, 0), at(12, 0, 4)],
            [at(16, 4, 0), at(16, 4, 4), at(12, 0, 4)],
        ];
        const floors = [...rect(0, 0, 12, 4), ...stairs, ...rect(16, 0, 20, 4, 4)];
        const graphs = levelNavGraphs({
            pad: { nodes: [at(1, 0, 2), at(19, 4, 2), at(11, 0, 3)], links: [both(0, 1)] },
            ground: [{ section: 1, floors, walls: [] }],
            layers: [{ id: 'lower', rooms: [1] }],
            bands: [{ slug: 'lower', yLo: -5, yHi: 20 }],
            pins: [],
        });
        const heightAt = (x: number) => Math.min(4, Math.max(0, x - 12));
        const [foot, top]: Spot[] = [
            ['lower', 1.1, 0, 2.1],
            ['lower', 19.1, 4, 2.1],
        ];
        expect(follow(graphs, foot!, top!, heightAt)).toBeLessThan(1.2);
        expect(follow(graphs, top!, foot!, heightAt)).toBeLessThan(1.2);
    });

    it('MAP-02: ground on either side of a wall leads across it only where they touch', () => {
        /* a ramp beside a ledge, a wall between them all along */
        const ramp: Triangle3d[] = [
            [at(0, 0, 0), at(10, 2, 0), at(0, 0, 4)],
            [at(10, 2, 0), at(10, 2, 4), at(0, 0, 4)],
        ];
        const wall: Triangle3d[] = [
            [at(0, -1, 4), at(13, -1, 4), at(0, 6, 4)],
            [at(13, -1, 4), at(13, 6, 4), at(0, 6, 4)],
        ];
        const floors = [...rect(-4, 0, 0, 8), ...ramp, ...rect(0, 4, 10, 8, 1)];
        const graphs = graphsOf([{ section: 1, floors, walls: wall }], [at(-2, 0, 2)], []);
        const crossings = (graphs['lower']?.links ?? []).map(l => l.a).filter(([x]) => x > -1);
        expect(crossings.length).toBeGreaterThan(0);
        /* (past x = 10 is the rim of both, beyond the ground's end) */
        expect(crossings.filter(([x, z]) => x < 10 && z >= 4)).toEqual([]);
    });

    it('MAP-02: a climb costs its height too, so no route rides a lift up and down to save a step', () => {
        /* 3 across and 4 up: 5 to walk, all the extra on the second half's 1.5 */
        const graphs = graphsOf([lower], [at(1, 0, 2), at(4, 4, 2)], [both(0, 1)]);
        expect(graphs['lower']?.areas.map(a => a.costFactor)).toContain(2.333);
    });

    it('MAP-02: a one-way link is a drop, with no way back, whichever way it is written', () => {
        for (const [from, to] of [
            [1, 0],
            [0, 1],
        ] as const) {
            const graphs = graphsOf([lower], [at(1, 0, 2), at(9, 0, 2)], [{ from, to, oneWay: true }]);
            const spots: Spot[] = [
                ['lower', 1.1, 0, 2.1],
                ['lower', 8.9, 0, 2.1],
            ];
            const [top, foot] = [spots[from]!, spots[to]!];
            expect(wayBetween(graphs, top, foot)).toEqual(['5,2']);
            expect(wayBetween(graphs, foot, top)).toBeUndefined();
            expect(graphs['lower']?.links.some(l => l.kind === 'drop')).toBe(true);
        }
        /* one each way is a way there and back */
        const graphs = graphsOf(
            [lower],
            [at(1, 0, 2), at(9, 0, 2)],
            [
                { from: 0, to: 1, oneWay: true },
                { from: 1, to: 0, oneWay: true },
            ],
        );
        expect(wayBetween(graphs, ['lower', 8.9, 0, 2.1], ['lower', 1.1, 0, 2.1])).toEqual(['5,2']);
    });

    it('MAP-02: a link between floors leads to the other floor', () => {
        const graphs = graphsOf(
            [lower, { section: 2, floors: square(20, 30, 5), walls: [] }],
            [at(5, 0, 2), at(25, 5, 2)],
            [both(0, 1)],
        );
        const [down, up]: Spot[] = [
            ['lower', 5.1, 0, 2.1],
            ['upper', 25.1, 5, 2.1],
        ];
        expect(wayBetween(graphs, down!, up!)).toEqual(['15,2 to upper']);
        /* its middle is on the floor of the first node, so the rest of the way is down there */
        expect(wayBetween(graphs, up!, down!)).toEqual(['15,2 to lower', '15,2']);
    });

    it('MAP-02: ground whose section is drawn on another floor than its height says is on both', () => {
        /* section 2 is drawn upstairs; this much of it lies at the lower floor's height, where a pin
         * on it is placed */
        const graphs = graphsOf([{ section: 2, floors: square(0, 10, 0), walls: [] }], [at(5, 0, 2)], []);
        const spot = (layer: string, x = 7.1): Spot => [layer, x, 0, 2.1];
        expect(wayBetween(graphs, spot('upper'), spot('lower'))).toEqual(['5,2 to lower']);
        /* a step apart, so a route on one floor never hops to the other and back for nothing */
        expect(graphs['upper']?.links.find(l => l.toLayer)?.dest).toEqual([5.51, 2]);
        /* the edge past the drawn floor, which a player hugs, goes with it */
        expect(areaAt(graphs, spot('upper', 10.6))).toBeDefined();
    });

    it("MAP-02: a ramp under another storey is its own node's ground all the way up", () => {
        const ramp: Triangle3d[] = [
            [at(10, 0, 0), at(18, 4, 0), at(10, 0, 4)],
            [at(18, 4, 0), at(18, 4, 4), at(10, 0, 4)],
        ];
        const ground = { section: 1, floors: [...rect(0, 0, 10, 4), ...ramp, ...rect(10, 0, 18, 4, 7)], walls: [] };
        const graphs = graphsOf([ground], [at(8, 0, 2), at(14, 7, 2)], []);
        /* the ramp's top is nearer the storey over it than its own node's height */
        expect(wayBetween(graphs, ['lower', 17.6, 3.8, 2.1], ['lower', 1.1, 0, 2.1])).toBeDefined();
        expect(wayBetween(graphs, ['lower', 17.6, 3.8, 2.1], ['lower', 14.1, 7, 2.1])).toBeUndefined();
    });

    it('MAP-02: the areas cover exactly the ground: a bent floor, a gap, and two heights in one place', () => {
        /* a U: two arms of different widths (4 and 3) joined along the bottom; and a landing 2.8 up
         * over the bottom, reached by stairs off to the side, all one node's */
        const floors = [
            ...rect(0, 0, 4, 6),
            ...rect(9, 0, 12, 6),
            ...rect(0, 6, 12, 10),
            ...rect(12, 6, 13, 10, 0.95),
            ...rect(12, 10, 13, 12, 1.9),
            ...rect(8, 6, 12, 12, 2.8),
        ];
        const ground: SectionGround = { section: 1, floors, walls: [] };
        const nodes = [at(6.1, 0, 8.1)];
        const graphs = graphsOf([ground], nodes, []);
        const cells = groundCells([ground], nodes);
        const columns = new Set(cells.map(c => `${c.ix},${c.iz}`));
        expect(columns.size).toBeLessThan(cells.length);
        const wrong: string[] = [];
        for (const { ix, iz, y } of cells) {
            const area = areaAt(graphs, ['lower', centreOf(ix), y, centreOf(iz)]);
            const floor = graphs['lower']?.areas[area ?? -1]?.floor ?? NaN;
            if (!(Math.abs(floor - y) < 1.5)) wrong.push(`${ix},${iz},${y}`);
        }
        for (let ix = -8; ix < 40; ix++)
            for (let iz = -8; iz < 40; iz++)
                if (!columns.has(`${ix},${iz}`) && areaAt(graphs, ['lower', centreOf(ix), 0, centreOf(iz)]) !== undefined)
                    wrong.push(`${ix},${iz}`);
        expect(wrong).toEqual([]);
        /* the gap between the arms is in no area */
        expect(areaAt(graphs, ['lower', 6.6, 0, 2.1])).toBeUndefined();
    });

    it('MAP-02: a band no floor is drawn for gives its ground to the drawn floors', () => {
        const graphs = levelNavGraphs({
            pad: { nodes: [at(5, 0, 2)], links: [] },
            ground: [{ section: 9, floors: square(0, 10, 0), walls: [] }],
            layers: [{ id: 'upper', rooms: [1] }],
            bands: BANDS,
            pins: [],
        });
        expect(Object.keys(graphs)).toEqual(['upper']);
        expect(areaAt(graphs, ['upper', 5.1, 0, 2.1])).toBeDefined();
    });

    it('MAP-02: two nodes on one spot share its ground', () => {
        const graphs = graphsOf([lower], [at(1, 0, 2), at(1.1, 0, 2.1), at(9, 0, 2)], [both(1, 2)]);
        expect(areaAt(graphs, ['lower', 1.1, 0, 2.1])).toBeDefined();
    });

    it('MAP-02: a pin off the ground is reached from the nearest ground close by, on its own floor', () => {
        const nodes = [at(1, 0, 2), at(9, 0, 2)];
        const spots = {
            /* over the lower floor's ground, but drawn on the upper floor */
            over: ['upper', 8.1, 4, 2.1],
            /* past the floor's edge, on the same ground */
            beside: ['lower', 12.6, 1, 2.1],
            /* a hull over the ground of its own floor: too high to stand on it */
            hull: ['lower', 8.1, 2.5, 2.1],
            far: ['lower', 14.6, 0, 2.1],
            high: ['upper', 1.1, 9, 2.1],
        } satisfies Record<string, Spot>;
        const pins = Object.values(spots).map(([layer, x, y, z]): PinSpot => ({ layer, world: [x, y, z] }));
        const graphs = graphsOf([lower], nodes, [], pins);
        const from: Spot = ['lower', 9.6, 0, 1.1];
        expect(wayBetween(graphs, from, spots.over)).toEqual(['8.25,2.25 to upper']);
        /* led on to from the ground's edge, not back to a node */
        expect(wayBetween(graphs, ['lower', 10.1, 0, 2.1], spots.beside)).toHaveLength(1);
        expect(wayBetween(graphs, ['lower', 10.1, 0, 2.1], spots.beside)).not.toContain('9,2');
        expect(follow(graphs, from, spots.hull)).toBeLessThan(1.3);
        expect(areaAt(graphs, spots.far)).toBeUndefined();
        expect(areaAt(graphs, spots.high)).toBeUndefined();
    });
});
