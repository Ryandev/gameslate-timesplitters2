import type { MapLayer, NavArea, NavGraph, NavLink } from '@gameslate/sdk';
import { floorForY } from './landmarks.js';
import type { FloorBand } from './landmarks.js';
import type { PadGraph, Vec3 } from './pak.js';
import { CELL_M, cellOf, centreOf, groundCells } from './walk-cells.js';
import type { GroundCell, SectionGround } from './walk-cells.js';

/*
 * A Story level's walk graphs, one per floor, from the pathing nodes its characters walk by (the
 * pad file). A route runs along the game's own links, node to node: each node, and the middle of
 * each link, is a point of the graph (an area with no outline, which nobody stands in). The ground
 * is cut into patches, each the ground nearest one node on foot and, of that, nearest one of its
 * links, at about one height; from a patch the ways on are its link's middle and its node, so a
 * player between two nodes is led along the link they're on, and round the corner at its end.
 * Ground a link runs over leads on along that link too, whichever node it's nearest: a player
 * following a route is never turned back to go by another node.
 * Every door and lift counts as working: all ten levels' links are open as the pad file has them.
 */

type Xz = [number, number];

/* One end's half of a way: the way's place in the level's ways, and which end. */
interface Half {
    way: number;
    end: 0 | 1;
}

/* A stretch of ground: one node's, on one floor, at about one height, leading on by these halves. */
interface Patch {
    node: number;
    halves: readonly Half[];
    layer: string;
    cells: GroundCell[];
}

/* A link between two nodes, and which ways it's walked. */
interface Way {
    ends: readonly [number, number];
    forth: boolean;
    back: boolean;
}

export interface NavInput {
    pad: PadGraph;
    ground: readonly SectionGround[];
    /** the level's floors, each with its sections (rooms) */
    layers: readonly Pick<MapLayer, 'id' | 'rooms'>[];
    /** the heights that part the floors */
    bands: readonly FloorBand[];
    /** the level's pins, on the floor each is drawn on */
    pins: readonly PinSpot[];
}

/** Where a pin is, and the floor it's drawn on. */
export interface PinSpot {
    layer: string;
    world: readonly [number, number, number];
}

/*
 * A pin off the ground (on a craft's hull, up a wall, in an alcove) is reached from the nearest
 * ground this close: across, and up or down. One further off has no way to it that we know.
 */
const PIN_REACH_M = 3;
const PIN_HEIGHT_M = 8;

/* Ground this far above or below a pin is what it stands on. */
const PIN_STANDS_M = 1.5;
/* A patch's heights: less than a storey, so the app can tell a ramp from the floor over it. */
const PATCH_HEIGHT_M = 1.5;

const MM_PER_M = 1000;
const round3 = (v: number): number => Math.round(v * MM_PER_M) / MM_PER_M;
/* Ground this close to a link's line, and to its height there, is ground the link runs over. */
const LINE_REACH_M = 0.75;
const LINE_HEIGHT_M = 1.5;
/* What changing floors costs, or a route would flicker between two that overlap. */
const FLOOR_CHANGE_M = 0.5;

/* A row of cells side by side, grown down over the rows below with the same ends. */
interface Block {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
}

/** Cells as rectangles, each a closed outline; they never overlap, so even-odd holds. */
function outlines(cells: readonly GroundCell[]): number[][] {
    const seen = new Set<string>();
    const sorted = [...cells]
        .sort((a, b) => a.iz - b.iz || a.ix - b.ix)
        .filter(c => {
            const key = `${c.ix},${c.iz}`;
            return seen.has(key) ? false : seen.add(key);
        });
    const blocks: Block[] = [];
    const runs: Block[] = [];
    for (const { ix, iz } of sorted) {
        const run = runs.at(-1);
        if (run?.z0 === iz && run.x1 === ix) run.x1++;
        else runs.push({ x0: ix, x1: ix + 1, z0: iz, z1: iz + 1 });
    }
    for (const run of runs) {
        const above = blocks.find(b => b.z1 === run.z0 && b.x0 === run.x0 && b.x1 === run.x1);
        if (above) above.z1 = run.z1;
        else blocks.push(run);
    }
    return blocks.map(({ x0, x1, z0, z1 }) =>
        [x0, z0, x1, z0, x1, z1, x0, z1].map(v => v * CELL_M),
    );
}

/** The pad file's links as ways: two links between the same nodes, one each way, are one. */
function waysOf({ links }: PadGraph): Way[] {
    const ways = new Map<string, Way>();
    for (const { from, to, oneWay } of links) {
        const forward = from < to;
        const ends = forward ? ([from, to] as const) : ([to, from] as const);
        const way = ways.get(ends.join()) ?? { ends, forth: false, back: false };
        if (forward || !oneWay) way.forth = true;
        if (!forward || !oneWay) way.back = true;
        ways.set(ends.join(), way);
    }
    return [...ways.values()];
}

/* How far a cell is, on the plan, from the straight line between two nodes. */
function offLine(cell: GroundCell, a: Vec3, b: Vec3): number {
    const [x, z] = [centreOf(cell.ix) - a.x, centreOf(cell.iz) - a.z];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const length2 = dx * dx + dz * dz;
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, (x * dx + z * dz) / length2));
    return Math.hypot(x - t * dx, z - t * dz);
}

/** Cells by the column they're in. */
class Columns {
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
                    if (Math.abs(cell.y - at.y) <= LINE_HEIGHT_M) yield cell;
            }
    }
}

const between = (a: Vec3, b: Vec3, t: number): Vec3 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
});

/* The halves of the links that run over each cell. */
function linesOver(columns: Columns, ways: readonly Way[], nodes: readonly Vec3[]): Map<GroundCell, Half[]> {
    const over = new Map<GroundCell, Half[]>();
    ways.forEach(({ ends }, way) => {
        const [a, b] = ends.map(n => nodes[n]);
        if (!a || !b) return;
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / CELL_M));
        for (let i = 0; i <= steps; i++) {
            const end = i * 2 <= steps ? 0 : 1;
            for (const cell of columns.round(between(a, b, i / steps))) {
                const halves = over.get(cell) ?? [];
                if (!halves.some(h => h.way === way)) halves.push({ way, end });
                over.set(cell, halves);
            }
        }
    });
    return over;
}

/** The level's floors: which one a cell of ground is on. */
class Floors {
    private readonly ofSection: ReadonlyMap<number, string>;
    private readonly drawn: readonly FloorBand[];

    constructor({ layers, bands }: Pick<NavInput, 'layers' | 'bands'>) {
        this.ofSection = new Map(layers.flatMap(l => l.rooms.map((r): [number, string] => [r, l.id])));
        this.drawn = bands.filter(b => layers.some(l => l.id === b.slug));
    }

    /** The floor its section is drawn on, else the one its height is on. */
    of({ section, y }: Pick<GroundCell, 'section' | 'y'>): string {
        const drawnOn = section === null ? undefined : this.ofSection.get(section);
        return drawnOn ?? floorForY(this.drawn, y).slug;
    }

    /** That floor, and the one a pin at its height is on. */
    allOf(cell: GroundCell): Set<string> {
        return new Set([this.of(cell), floorForY(this.drawn, cell.y).slug]);
    }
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
class Patches {
    private readonly byKey = new Map<string, Patch>();
    private readonly halvesAt = new Map<number, Half[]>();
    private readonly over: ReadonlyMap<GroundCell, readonly Half[]>;

    constructor(
        columns: Columns,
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
            byHeight(cells).map(level => ({ ...patch, cells: level })),
        );
    }

    /* the way of its node a cell is nearest, and those that run over it */
    private halvesBy(cell: GroundCell): Half[] {
        let best: Half | undefined;
        let bestGap = Infinity;
        for (const half of this.halvesAt.get(cell.node) ?? []) {
            const [a, b] = (this.ways[half.way]?.ends ?? []).map(n => this.nodes[n]);
            const gap = a && b ? offLine(cell, a, b) : Infinity;
            if (gap < bestGap) [best, bestGap] = [half, gap];
        }
        const over = this.over.get(cell) ?? [];
        const own = best && !over.some(h => h.way === best.way) ? [best] : [];
        return [...own, ...over].sort((a, b) => a.way - b.way);
    }
}

/* The ground nearest a pin, if any is within reach of it. */
function groundBy(cells: readonly GroundCell[], [x, y, z]: PinSpot['world']): GroundCell | undefined {
    let best: GroundCell | undefined;
    let bestGap = Infinity;
    for (const cell of cells) {
        const across = Math.hypot(centreOf(cell.ix) - x, centreOf(cell.iz) - z);
        const up = Math.abs(cell.y - y);
        const gap = Math.hypot(across, up);
        if (across <= PIN_REACH_M && up <= PIN_HEIGHT_M && gap < bestGap) [best, bestGap] = [cell, gap];
    }
    return best;
}

/** The level's ground in patches, and a spot for each pin that stands on none on its own floor. */
function patchesOf({ pad, pins }: NavInput, ways: readonly Way[], ground: { cells: GroundCell[]; columns: Columns; floors: Floors }) {
    const { cells, columns, floors } = ground;
    const patches = new Patches(columns, pad.nodes, ways);
    for (const cell of cells) for (const layer of floors.allOf(cell)) patches.add(layer, cell);
    for (const { layer, world } of pins) {
        const [ix, iz] = [cellOf(world[0]), cellOf(world[2])];
        const stands = columns
            .at(ix, iz)
            .some(c => Math.abs(c.y - world[1]) <= PIN_STANDS_M && floors.allOf(c).has(layer));
        const near = stands ? undefined : groundBy(cells, world);
        if (near) patches.add(layer, { ix, iz, y: world[1], section: null, node: near.node });
    }
    return patches.all();
}

/* An area, by its floor and its place in that floor's graph. */
interface Place {
    layer: string;
    index: number;
}

/** The floors' graphs, built up an area and a link at a time. */
class Graphs {
    readonly byLayer: Record<string, NavGraph> = {};

    constructor(layers: NavInput['layers']) {
        for (const { id } of layers) this.byLayer[id] = { schemaVersion: 1, areas: [], links: [] };
    }

    area(layer: string, area: NavArea): Place {
        return { layer, index: this.of(layer).areas.push({ ...area, floor: round3(area.floor) }) - 1 };
    }

    /** A way from one area to another, crossed at a point. */
    link(from: Place, to: Place, way: { at: Vec3; kind: NavLink['kind'] }): void {
        const at: Xz = [round3(way.at.x), round3(way.at.z)];
        const floor =
            to.layer === from.layer
                ? {}
                : { toLayer: to.layer, dest: [round3(at[0] + FLOOR_CHANGE_M), at[1]] satisfies Xz };
        const { links } = this.of(from.layer);
        links.push({ from: from.index, to: to.index, a: at, b: at, kind: way.kind, ...floor });
    }

    private of(layer: string): NavGraph {
        const graph = this.byLayer[layer];
        if (!graph) throw new Error(`no floor ${layer}`);
        return graph;
    }
}

/*
 * How much longer the second half of a way is than on the plan, for the climb of all of it: the app
 * measures routes on the plan, and would ride a lift up and down again to save a step.
 */
function climbFactor(a: Vec3, b: Vec3): number {
    const plan = Math.hypot(b.x - a.x, b.z - a.z) / 2;
    const climb = Math.hypot(plan * 2, b.y - a.y) - plan * 2;
    return plan === 0 ? 1 : round3(1 + climb / plan);
}

const spotKey = (layer: string, ix: number, iz: number) => [layer, ix, iz].join(' ');

const meanHeight = (cells: readonly GroundCell[]): number =>
    cells.reduce((sum, c) => sum + c.y, 0) / cells.length;

/** The level's walk graph for each of its floors, by map layer id. */
export function levelNavGraphs(input: NavInput): Record<string, NavGraph> {
    const { pad, layers } = input;
    const ways = waysOf(pad);
    const floors = new Floors(input);
    const cells = groundCells(input.ground, pad.nodes);
    const columns = new Columns(cells);
    const graphs = new Graphs(layers);
    const stops = pad.nodes.map(at => ({
        at,
        place: graphs.area(floors.of(columns.under(at)), { floor: at.y, loops: [] }),
    }));
    const stopAt = (i: number) => {
        const stop = stops[i];
        if (!stop) throw new Error(`no pathing node ${i}`);
        return stop;
    };
    const middles = ways.map(({ ends: [a, b], forth, back }) => {
        const [from, to] = [stopAt(a), stopAt(b)];
        const at = between(from.at, to.at, 0.5);
        const kind = forth && back ? ('walk' as const) : ('drop' as const);
        const costFactor = climbFactor(from.at, to.at);
        const place = graphs.area(from.place.layer, { floor: at.y, loops: [], costFactor });
        for (const [open, start, end] of [
            [forth, from, to],
            [back, to, from],
        ] as const) {
            if (!open) continue;
            graphs.link(start.place, place, { at, kind });
            graphs.link(place, end.place, { at: end.at, kind });
        }
        return { at, kind, place, leaves: [forth, back], arrives: [back, forth] };
    });
    const pinSpots = new Set(
        input.pins.map(({ layer, world: [x, , z] }) => spotKey(layer, cellOf(x), cellOf(z))),
    );
    for (const patch of patchesOf(input, ways, { cells, columns, floors })) {
        const loops = outlines(patch.cells);
        const place = graphs.area(patch.layer, { floor: meanHeight(patch.cells), loops });
        const own = stopAt(patch.node);
        graphs.link(place, own.place, { at: own.at, kind: 'walk' });
        /*
         * Ways in, for a route that ends here. Where another node's link passes over, a way in would
         * also be a short cut between links that don't meet, so only ground with a pin has one.
         */
        const passed = patch.halves.some(h => ways[h.way]?.ends[h.end] !== patch.node);
        const pinned = patch.cells.some(c => pinSpots.has(spotKey(patch.layer, c.ix, c.iz)));
        if (!passed || pinned) graphs.link(own.place, place, { at: own.at, kind: 'walk' });
        for (const { way, end } of patch.halves) {
            const mid = middles[way];
            const node = ways[way]?.ends[end];
            if (!mid || node === undefined) continue;
            if (mid.leaves[end]) graphs.link(place, mid.place, mid);
            /* from two links' middles it would cut the corner between them */
            if (mid.arrives[end] && (passed ? pinned : patch.halves.length === 1))
                graphs.link(mid.place, place, mid);
            /* on to the end it's by, but never back up a drop */
            const stop = stopAt(node);
            if (mid.arrives[end] && node !== patch.node)
                graphs.link(place, stop.place, { at: stop.at, kind: 'walk' });
        }
    }
    return graphs.byLayer;
}
