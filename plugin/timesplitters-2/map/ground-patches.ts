import type { Vec3 } from './pak.js';
import { CELL_M, MAX_STEP_M, cellOf, centreOf } from './walk-cells.js';
import type { GroundCell, Walls } from './walk-cells.js';

/*
 * The ground round a level's pathing nodes, cut into the patches its walk graphs (nav.ts) are
 * made of: which links run by or over each cell, and where the patches touch.
 */

/* A patch's heights: less than a storey, so the app can tell a ramp from the floor over it. */
const PATCH_HEIGHT_M = 1.5;
/* Ground this close to a link's line, and a step or less from it, is ground the link runs over. */
const LINE_REACH_M = 0.75;
/* A long border is crossed every so far along it, so nobody walks to its middle and back. */
const BORDER_M = 4;

/* One end's half of a way: the way's place in the level's ways, and which end. */
export interface Half {
    way: number;
    end: 0 | 1;
}

/* A stretch of ground: one node's, on one floor, at about one height, leading on by these halves. */
export interface Patch {
    node: number;
    halves: readonly Half[];
    layer: string;
    cells: GroundCell[];
}

/* A link between two nodes, and which ways it's walked. */
export interface Way {
    ends: readonly [number, number];
    forth: boolean;
    back: boolean;
}

/** The point part of the way from one to the other. */
export const between = (a: Vec3, b: Vec3, t: number): Vec3 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
});

/* Where a cell is by the straight line between two nodes, on the plan: how far along it (0 to 1) and
 * how far off it. */
function byLine(cell: GroundCell, a: Vec3, b: Vec3): { along: number; off: number } {
    const [x, z] = [centreOf(cell.ix) - a.x, centreOf(cell.iz) - a.z];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const length2 = dx * dx + dz * dz;
    const along = length2 === 0 ? 0 : Math.min(1, Math.max(0, (x * dx + z * dz) / length2));
    return { along, off: Math.hypot(x - along * dx, z - along * dz) };
}

/** Cells by the column they're in. */
export class Columns {
    private readonly byKey = new Map<string, GroundCell[]>();

    constructor(cells: readonly GroundCell[]) {
        for (const cell of cells) {
            const key = `${cell.ix},${cell.iz}`;
            const column = this.byKey.get(key);
            if (column) column.push(cell);
            else this.byKey.set(key, [cell]);
        }
    }

    at(ix: number, iz: number): readonly GroundCell[] {
        return this.byKey.get(`${ix},${iz}`) ?? [];
    }

    /** The cells a step from one, on its right and in front: each neighbouring pair once. */
    beside({ ix, iz, y }: GroundCell): GroundCell[] {
        return [...this.at(ix + 1, iz), ...this.at(ix, iz + 1)].filter(c => Math.abs(c.y - y) <= MAX_STEP_M);
    }

    /** The cells a step from one, all round. */
    stepsFrom(cell: GroundCell): GroundCell[] {
        const { ix, iz, y } = cell;
        const behind = [...this.at(ix - 1, iz), ...this.at(ix, iz - 1)];
        return [...this.beside(cell), ...behind.filter(c => Math.abs(c.y - y) <= MAX_STEP_M)];
    }

    /** What a node stands on: its column's cell nearest its height, else its own spot. */
    under(at: Vec3): Pick<GroundCell, 'section' | 'y'> {
        const column = [...this.at(cellOf(at.x), cellOf(at.z))];
        const [nearest] = column.sort((a, b) => Math.abs(a.y - at.y) - Math.abs(b.y - at.y));
        return nearest ?? { section: null, y: at.y };
    }

    /** The cells within reach of a point, across and up or down. */
    *round(at: Vec3): Generator<GroundCell> {
        const reach = Math.ceil(LINE_REACH_M / CELL_M);
        const [x, z] = [cellOf(at.x), cellOf(at.z)];
        for (let iz = z - reach; iz <= z + reach; iz++)
            for (let ix = x - reach; ix <= x + reach; ix++) {
                if (Math.hypot(centreOf(ix) - at.x, centreOf(iz) - at.z) > LINE_REACH_M) continue;
                for (const cell of this.at(ix, iz))
                    if (Math.abs(cell.y - at.y) <= MAX_STEP_M) yield cell;
            }
    }
}

/*
 * The ground a walker from one node to another treads, and that beside it: followed a step at a
 * time from the node, as stairs aren't at the height of a straight line between the two. It stops
 * where the ground does (a drop, a gap, a lift's shaft).
 */
function* groundAlong(columns: Columns, from: Vec3, to: Vec3, steps: number): Generator<GroundCell> {
    let { y } = columns.under(from);
    for (let i = 0; i <= steps; i++) {
        const { x, z } = between(from, to, i / steps);
        const { y: next } = columns.under({ x, y, z });
        if (Math.abs(next - y) > MAX_STEP_M) return;
        y = next;
        yield* columns.round({ x, y, z });
    }
}

/* The halves of the links that run over each cell. */
function linesOver(columns: Columns, ways: readonly Way[], nodes: readonly Vec3[]): Map<GroundCell, Half[]> {
    const over = new Map<GroundCell, Half[]>();
    ways.forEach(({ ends }, way) => {
        const [a, b] = ends.map(n => nodes[n]);
        if (!a || !b) return;
        const under = new Set<GroundCell>();
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / CELL_M));
        for (const [from, to] of [
            [a, b],
            [b, a],
        ] as const)
            for (const cell of groundAlong(columns, from, to, steps)) under.add(cell);
        for (const cell of under) {
            const half: Half = { way, end: byLine(cell, a, b).along < 0.5 ? 0 : 1 };
            over.set(cell, [...(over.get(cell) ?? []), half]);
        }
    });
    return over;
}

/* Cells as the pieces a player can walk without leaving them, a step at a time. */
function pieces(cells: readonly GroundCell[], columns: Columns): GroundCell[][] {
    const left = new Set(cells);
    const found: GroundCell[][] = [];
    for (const first of cells) {
        if (!left.delete(first)) continue;
        const piece = [first];
        for (const cell of piece)
            for (const next of columns.stepsFrom(cell)) if (left.delete(next)) piece.push(next);
        found.push(piece);
    }
    return found;
}

/* Cells as few groups as each is at about one height. */
function byHeight(cells: readonly GroundCell[]): GroundCell[][] {
    const groups: { from: number; cells: GroundCell[] }[] = [];
    for (const cell of [...cells].sort((a, b) => a.y - b.y)) {
        const group = groups.at(-1);
        if (group && cell.y - group.from <= PATCH_HEIGHT_M) group.cells.push(cell);
        else groups.push({ from: cell.y, cells: [cell] });
    }
    return groups.map(g => g.cells);
}

/** The ground as patches. */
export class Patches {
    private readonly byKey = new Map<string, Patch>();
    private readonly halvesAt = new Map<number, Half[]>();
    private readonly over: ReadonlyMap<GroundCell, readonly Half[]>;

    constructor(
        private readonly columns: Columns,
        private readonly nodes: readonly Vec3[],
        private readonly ways: readonly Way[],
    ) {
        this.over = linesOver(columns, ways, nodes);
        ways.forEach(({ ends: [a, b] }, way) => {
            this.halvesAt.set(a, [...(this.halvesAt.get(a) ?? []), { way, end: 0 }]);
            this.halvesAt.set(b, [...(this.halvesAt.get(b) ?? []), { way, end: 1 }]);
        });
    }

    add(layer: string, cell: GroundCell): void {
        const halves = this.halvesBy(cell);
        const key = [layer, cell.node, ...halves.map(h => `${h.way}/${h.end}`)].join(' ');
        const patch = this.byKey.get(key);
        if (patch) patch.cells.push(cell);
        else this.byKey.set(key, { node: cell.node, halves, layer, cells: [cell] });
    }

    all(): Patch[] {
        return [...this.byKey.values()].flatMap(({ cells, ...patch }) =>
            byHeight(cells)
                .flatMap(level => pieces(level, this.columns))
                .map(piece => ({ ...patch, cells: piece })),
        );
    }

    /* the way of its node a cell is nearest, and those that run over it */
    private halvesBy(cell: GroundCell): Half[] {
        let best: Half | undefined;
        let bestGap = Infinity;
        for (const half of this.halvesAt.get(cell.node) ?? []) {
            const [a, b] = (this.ways[half.way]?.ends ?? []).map(n => this.nodes[n]);
            const gap = a && b ? byLine(cell, a, b).off : Infinity;
            if (gap < bestGap) [best, bestGap] = [half, gap];
        }
        const over = this.over.get(cell) ?? [];
        const own = best && !over.some(h => h.way === best.way) ? [best] : [];
        return [...own, ...over].sort((a, b) => a.way - b.way);
    }
}

/** Where two patches meet, by their places in the list. */
export interface Touch {
    patches: readonly [number, number];
    at: Vec3;
}

/** Where patches of one node's ground on one floor touch: a step apart, with no wall between. */
export function touches(patches: readonly Patch[], columns: Columns, walls: Walls): Touch[] {
    const onLayer = new Map<string, Map<GroundCell, number>>();
    patches.forEach(({ layer, cells }, i) => {
        const patchOf = onLayer.get(layer) ?? new Map<GroundCell, number>();
        for (const cell of cells) patchOf.set(cell, i);
        onLayer.set(layer, patchOf);
    });
    const borders = new Map<string, { patches: readonly [number, number]; points: Vec3[] }>();
    patches.forEach((patch, i) => {
        for (const cell of patch.cells)
            for (const next of columns.beside(cell)) {
                const j = onLayer.get(patch.layer)?.get(next);
                if (j === undefined || j === i || next.node !== cell.node) continue;
                const [from, to] = [cell, next].map(c => ({ x: centreOf(c.ix), y: c.y, z: centreOf(c.iz) }));
                if (!from || !to || walls.between([from.x, from.z], [to.x, to.z], Math.max(from.y, to.y)))
                    continue;
                const at = between(from, to, 0.5);
                const pair = i < j ? ([i, j] as const) : ([j, i] as const);
                const key = [...pair, ...[at.x, at.z].map(v => Math.floor(v / BORDER_M))].join();
                const border = borders.get(key) ?? { patches: pair, points: [] };
                border.points.push(at);
                borders.set(key, border);
            }
    });
    return [...borders.values()].flatMap(({ patches: pair, points }) => {
        const at = midmost(points);
        return at ? [{ patches: pair, at }] : [];
    });
}

/* the point nearest the middle of them all */
function midmost(points: readonly Vec3[]): Vec3 | undefined {
    const mean = (axis: 'x' | 'z') => points.reduce((sum, p) => sum + p[axis], 0) / points.length;
    const [x, z] = [mean('x'), mean('z')];
    let best: Vec3 | undefined;
    let bestGap = Infinity;
    for (const p of points) {
        const gap = Math.hypot(p.x - x, p.z - z);
        if (gap < bestGap) [best, bestGap] = [p, gap];
    }
    return best;
}

/** The patches in stretches of touching ground, each a list of places in the list. */
export function stretches(patches: readonly Patch[], touching: readonly Touch[]): number[][] {
    const next = new Map<number, number[]>();
    for (const { patches: [a, b] } of touching) {
        next.set(a, [...(next.get(a) ?? []), b]);
        next.set(b, [...(next.get(b) ?? []), a]);
    }
    const seen = new Set<number>();
    return patches.flatMap((_, first) => {
        if (seen.has(first)) return [];
        seen.add(first);
        const stretch = [first];
        for (const i of stretch)
            for (const j of next.get(i) ?? []) {
                if (!seen.has(j)) stretch.push(j);
                seen.add(j);
            }
        return [stretch];
    });
}

/** Of some patches, by their places in the list, the one that comes nearest a point. */
export function nearestPatch(patches: readonly Patch[], among: readonly number[], at: Vec3): number | undefined {
    let best: number | undefined;
    let bestGap = Infinity;
    for (const i of among)
        for (const { ix, iz, y } of patches[i]?.cells ?? []) {
            const gap = Math.hypot(centreOf(ix) - at.x, y - at.y, centreOf(iz) - at.z);
            if (gap < bestGap) [best, bestGap] = [i, gap];
        }
    return best;
}
