import type { Vec3 } from './pak.js';

/*
 * The ground around a level's pathing nodes: the level's floor triangles as a grid of half-metre
 * cells (one column may hold several floors), each given to the pathing node a walk reaches it
 * from first, going round walls and up only what a character can climb. nav.ts turns each node's
 * cells into the area a player near that node stands in.
 */

export type Triangle3d = readonly [Vec3, Vec3, Vec3];

/** One section's triangles, by what they are to a walker. */
export interface SectionGround {
    section: number;
    floors: readonly Triangle3d[];
    walls: readonly Triangle3d[];
}

/** A cell of ground: which column it's in, its height, and the node it belongs to. */
export interface GroundCell {
    ix: number;
    iz: number;
    y: number;
    /** the section whose floor it is, or lies at the edge of; null under a node over no floor */
    section: number | null;
    /** the pathing node reached first from here */
    node: number;
}

export const CELL_M = 0.5;
/* Two floors nearer than this in one column are one (strips of two sections meeting). */
const SAME_FLOOR_M = 0.4;
/* The most one cell may rise to the next: stairs and the steepest slope drawn as floor. */
export const MAX_STEP_M = 1;
/* Walls count where they cross a walker's chest, so kerbs and lintels don't. */
const CHEST_M = 1;
/* A node may hang this far over (or under) the floor it stands on. */
const NODE_REACH_M = 1.5;
/* Ground added past the drawn floors' edges: a player hugs walls and stands on ledges. */
const EDGE_CELLS = 2;
/* Ground further than this from every node on foot is left out: no route is drawn from it. */
const REACH_M = 12;
/* A straight step's and a diagonal's cost, in tenths of a cell. */
const STRAIGHT = 10;
const DIAGONAL = 14;
const REACH_COST = (REACH_M / CELL_M) * STRAIGHT;

const NEIGHBOURS: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

interface Cell {
    ix: number;
    iz: number;
    y: number;
    section: number | null;
    node: number | null;
    cost: number;
}

/* A column's key: levels are a few hundred metres across, far inside this many cells. */
const KEY_SPAN = 0x10000;
const columnKey = (ix: number, iz: number): number => (iz + KEY_SPAN / 2) * KEY_SPAN + ix + KEY_SPAN / 2;
/** The column a coordinate falls in. */
export const cellOf = (v: number): number => Math.floor(v / CELL_M);
/** The middle of a column. */
export const centreOf = (i: number): number => (i + 0.5) * CELL_M;

/* The height of a triangle's plane over (x, z), or null outside it. */
function heightAt([a, b, c]: Triangle3d, x: number, z: number): number | null {
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (d === 0) return null;
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d;
    const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d;
    const w = 1 - u - v;
    return u < 0 || v < 0 || w < 0 ? null : u * a.y + v * b.y + w * c.y;
}

/* How far outside a triangle's plan a column's middle may lie and the triangle still touch it. */
const COLUMN_REACH_M = CELL_M * Math.SQRT1_2;

/* A triangle's plan across the line square to one of its sides: where it starts and ends. */
interface Span {
    nx: number;
    nz: number;
    from: number;
    to: number;
}

function spansOf(tri: Triangle3d): Span[] {
    const [a, b, c] = tri;
    return (
        [
            [a, b],
            [b, c],
            [c, a],
        ] as const
    ).flatMap(([p, q]) => {
        const length = Math.hypot(q.x - p.x, q.z - p.z);
        if (length === 0) return [];
        const [nx, nz] = [(q.z - p.z) / length, (p.x - q.x) / length];
        const [ta, tb, tc] = [a.x * nx + a.z * nz, b.x * nx + b.z * nz, c.x * nx + c.z * nz];
        const [from, to] = [Math.min(ta, tb, tc), Math.max(ta, tb, tc)];
        return [{ nx, nz, from: from - COLUMN_REACH_M, to: to + COLUMN_REACH_M }];
    });
}

/* Runs `visit` for every column a triangle's plan touches (a long slanted wall's box holds many
 * it doesn't). */
function overColumns(tri: Triangle3d, visit: (ix: number, iz: number) => void): void {
    const [a, b, c] = tri;
    const [x0, x1] = [cellOf(Math.min(a.x, b.x, c.x)), cellOf(Math.max(a.x, b.x, c.x))];
    const [z0, z1] = [cellOf(Math.min(a.z, b.z, c.z)), cellOf(Math.max(a.z, b.z, c.z))];
    const spans = x1 > x0 && z1 > z0 ? spansOf(tri) : [];
    for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
            const [x, z] = [centreOf(ix), centreOf(iz)];
            const touches = spans.every(({ nx, nz, from, to }) => {
                const at = x * nx + z * nz;
                return at >= from && at <= to;
            });
            if (touches) visit(ix, iz);
        }
    }
}

type Point = readonly [number, number];

/* Where a triangle meets the level plane at height h, or null when it doesn't. */
function sliceAt(tri: Triangle3d, h: number): readonly [Point, Point] | null {
    const cuts: Point[] = [];
    const [a, b, c] = tri;
    for (const [p, q] of [
        [a, b],
        [b, c],
        [c, a],
    ] as const) {
        if (p.y > h === q.y > h) continue;
        const t = (h - p.y) / (q.y - p.y);
        cuts.push([p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t]);
    }
    const [from, to] = cuts;
    return from && to ? [from, to] : null;
}

const side = ([ax, az]: Point, [bx, bz]: Point, [px, pz]: Point): number =>
    (bx - ax) * (pz - az) - (bz - az) * (px - ax);

const cross = (a: Point, b: Point, c: Point, d: Point): boolean =>
    side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;

/* A wall triangle and the heights it stands between. */
interface Wall {
    tri: Triangle3d;
    top: number;
    foot: number;
}

/** The level's walls, by the columns they stand in. */
export class Walls {
    private readonly columns = new Map<number, Wall[]>();

    constructor(ground: readonly SectionGround[]) {
        for (const tri of ground.flatMap(g => g.walls)) {
            const [a, b, c] = tri;
            const wall = { tri, top: Math.max(a.y, b.y, c.y), foot: Math.min(a.y, b.y, c.y) };
            overColumns(tri, (ix, iz) => {
                const key = columnKey(ix, iz);
                const column = this.columns.get(key);
                if (column) column.push(wall);
                else this.columns.set(key, [wall]);
            });
        }
    }

    /** Whether a wall stands between two neighbouring points at chest height over `y`. */
    between(a: Point, b: Point, y: number): boolean {
        const chest = y + CHEST_M;
        const [x0, x1] = [cellOf(Math.min(a[0], b[0])), cellOf(Math.max(a[0], b[0]))];
        const [z0, z1] = [cellOf(Math.min(a[1], b[1])), cellOf(Math.max(a[1], b[1]))];
        for (let iz = z0; iz <= z1; iz++) {
            for (let ix = x0; ix <= x1; ix++) {
                for (const { tri, top, foot } of this.columns.get(columnKey(ix, iz)) ?? []) {
                    if (foot > chest || top <= chest) continue;
                    const cut = sliceAt(tri, chest);
                    if (cut && cross(a, b, cut[0], cut[1])) return true;
                }
            }
        }
        return false;
    }
}

/** The level's ground cells by column. */
class Ground {
    private readonly columns = new Map<number, Cell[]>();
    readonly cells: Cell[] = [];

    /** The cell of a column nearest a height, within reach of it. */
    near(ix: number, iz: number, y: number, reach: number): Cell | undefined {
        let best: Cell | undefined;
        for (const cell of this.columns.get(columnKey(ix, iz)) ?? []) {
            const gap = Math.abs(cell.y - y);
            if (gap <= reach && (best === undefined || gap < Math.abs(best.y - y))) best = cell;
        }
        return best;
    }

    /** The column's cell at this height, made when there is none. */
    at(ix: number, iz: number, y: number, section: number | null): Cell {
        const there = this.near(ix, iz, y, SAME_FLOOR_M);
        if (there) return there;
        const cell: Cell = { ix, iz, y, section, node: null, cost: Infinity };
        const key = columnKey(ix, iz);
        const column = this.columns.get(key);
        if (column) column.push(cell);
        else this.columns.set(key, [cell]);
        this.cells.push(cell);
        return cell;
    }
}

function layFloors(ground: Ground, sections: readonly SectionGround[]): void {
    for (const { section, floors } of sections) {
        for (const tri of floors) {
            overColumns(tri, (ix, iz) => {
                const y = heightAt(tri, centreOf(ix), centreOf(iz));
                if (y !== null) ground.at(ix, iz, y, section);
            });
        }
    }
}

/* Every cell a node's walk reaches, nearest node first (Dial's buckets: the costs are small ints). */
function spread(ground: Ground, walls: Walls, nodes: readonly Vec3[]): void {
    const buckets: Cell[][] = [];
    const claim = (cell: Cell, node: number, cost: number): void => {
        if (cost >= cell.cost) return;
        cell.node = node;
        cell.cost = cost;
        (buckets[cost] ??= []).push(cell);
    };
    nodes.forEach((n, i) => {
        const [ix, iz] = [cellOf(n.x), cellOf(n.z)];
        claim(ground.near(ix, iz, n.y, NODE_REACH_M) ?? ground.at(ix, iz, n.y, null), i, 0);
    });
    for (let cost = 0; cost < buckets.length; cost++) {
        for (const cell of buckets[cost] ?? []) {
            if (cell.cost !== cost || cell.node === null) continue;
            for (const [dx, dz] of NEIGHBOURS) {
                const next = ground.near(cell.ix + dx, cell.iz + dz, cell.y, MAX_STEP_M);
                const reached = cost + (dx !== 0 && dz !== 0 ? DIAGONAL : STRAIGHT);
                if (!next || reached >= next.cost || reached > REACH_COST) continue;
                const from: Point = [centreOf(cell.ix), centreOf(cell.iz)];
                const to: Point = [centreOf(next.ix), centreOf(next.iz)];
                if (walls.between(from, to, Math.max(cell.y, next.y))) continue;
                claim(next, cell.node, reached);
            }
        }
    }
}

/* Ground past the edges of what was reached, where the column has none at that height. */
function widen(ground: Ground): void {
    let edge = ground.cells.filter(c => c.node !== null);
    for (let i = 0; i < EDGE_CELLS; i++) {
        const added: Cell[] = [];
        for (const cell of edge) {
            for (const [dx, dz] of NEIGHBOURS) {
                const [ix, iz] = [cell.ix + dx, cell.iz + dz];
                const there = ground.near(ix, iz, cell.y, MAX_STEP_M);
                if (there && there.node !== null) continue;
                const next = there ?? ground.at(ix, iz, cell.y, cell.section);
                next.node = cell.node;
                added.push(next);
            }
        }
        edge = added;
    }
}

/** The level's ground, each cell with the index of the node it belongs to; unreached floor left out. */
export function groundCells(sections: readonly SectionGround[], nodes: readonly Vec3[]): GroundCell[] {
    const ground = new Ground();
    layFloors(ground, sections);
    spread(ground, new Walls(sections), nodes);
    widen(ground);
    return ground.cells.flatMap(({ ix, iz, y, section, node }) =>
        node === null ? [] : [{ ix, iz, y, section, node }],
    );
}
