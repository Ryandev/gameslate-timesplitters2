import type { MapLayer, NavArea, NavGraph, NavLink } from '@gameslate/sdk';
import { floorForY } from './landmarks.js';
import type { FloorBand } from './landmarks.js';
import { Columns, Patches, between, nearestPatch, stretches, touches } from './ground-patches.js';
import type { Half, Patch, Touch, Way } from './ground-patches.js';
import type { PadGraph, Vec3 } from './pak.js';
import { CELL_M, Walls, cellOf, centreOf, groundCells } from './walk-cells.js';
import type { GroundCell, SectionGround } from './walk-cells.js';

/*
 * A Story level's walk graphs, one per floor, from the pathing nodes its characters walk by (the
 * pad file). A route runs along the game's own links, node to node: each node, and the middle of
 * each link, is a point of the graph (an area with no outline, which nobody stands in). The ground
 * is cut into patches, each the ground nearest one node on foot and, of that, nearest one of its
 * links, at about one height; from a patch the ways on are its link's middle and its node, so a
 * player between two nodes is led along the link they're on, and round the corner at its end.
 * Ground a link runs over leads on along that link too, whichever node it's nearest, and a node's
 * patches lead to each other where they touch, so a player on the way to a pin isn't turned back
 * to start again from the node.
 * Every door and lift counts as working: all ten levels' links are open as the pad file has them.
 */

type Xz = [number, number];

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

const MM_PER_M = 1000;
const round3 = (v: number): number => Math.round(v * MM_PER_M) / MM_PER_M;
/* What changing floors costs, or a route would flicker between two that overlap. */
const FLOOR_CHANGE_M = 0.5;
/* What leaving a link for the ground costs, more than any way round, and the short step it's
 * charged on (the app charges for distance alone). */
const ENTRY_COST_M = 1000;
const GATE_M = 0.01;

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

/**
 * The level's ground in patches and where they touch, with a patch of its own for each pin that
 * stands on none on its own floor, come to from the ground nearest it.
 */
function patchesOf(
    { pad, pins, ground }: NavInput,
    ways: readonly Way[],
    { cells, columns, floors }: { cells: GroundCell[]; columns: Columns; floors: Floors },
): { patches: Patch[]; touching: Touch[] } {
    const cut = new Patches(columns, pad.nodes, ways);
    for (const cell of cells) for (const layer of floors.allOf(cell)) cut.add(layer, cell);
    const patches = cut.all();
    const touching = touches(patches, columns, new Walls(ground));
    for (const { layer, world } of pins) {
        const [ix, iz] = [cellOf(world[0]), cellOf(world[2])];
        const stands = columns
            .at(ix, iz)
            .some(c => Math.abs(c.y - world[1]) <= PIN_STANDS_M && floors.allOf(c).has(layer));
        const near = stands ? undefined : groundBy(cells, world);
        if (!near) continue;
        const on = [layer, floors.of(near)].map(l => patches.findIndex(p => p.layer === l && p.cells.includes(near)));
        const from = on.find(i => i >= 0);
        const at = { x: centreOf(near.ix), y: near.y, z: centreOf(near.iz) };
        if (from !== undefined) touching.push({ patches: [from, patches.length], at });
        const spot = { ix, iz, y: world[1], section: null, node: near.node };
        patches.push({ node: near.node, halves: [], layer, cells: [spot] });
    }
    return { patches, touching };
}

/* An area, by its floor and its place in that floor's graph. */
interface Place {
    layer: string;
    index: number;
}

/** The floors' graphs, built up an area and a link at a time. */
class Graphs {
    readonly byLayer: Record<string, NavGraph> = {};
    /** each hub's gate onto the ground, by the hub's floor and index */
    private readonly gates = new Map<string, Place>();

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

    /**
     * A way off a link onto the ground, for a route that ends there. It costs more than any way
     * round by the links, so no route cuts across the ground from one link to another: what the
     * player would be told next would change as they crossed it.
     */
    enter(hub: { at: Vec3; place: Place }, ground: Place, kind: NavLink['kind']): void {
        const key = `${hub.place.layer} ${hub.place.index}`;
        const gate =
            this.gates.get(key) ??
            this.area(hub.place.layer, { floor: hub.at.y, loops: [], costFactor: ENTRY_COST_M / GATE_M });
        if (!this.gates.has(key)) {
            this.gates.set(key, gate);
            this.link(hub.place, gate, { at: hub.at, kind: 'walk' });
        }
        this.link(gate, ground, { at: { ...hub.at, x: hub.at.x + GATE_M }, kind });
    }

    private of(layer: string): NavGraph {
        const graph = this.byLayer[layer];
        if (!graph) throw new Error(`no floor ${layer}`);
        return graph;
    }
}

/*
 * How much longer the second half of a way is than on the plan, for the climb of all of it: the app
 * measures routes on the plan, and would ride a lift up and down again to save a step. (A way straight
 * up has no length on the plan to make longer, so it stays free.)
 */
function climbFactor(a: Vec3, b: Vec3): number {
    const plan = Math.hypot(b.x - a.x, b.z - a.z) / 2;
    const climb = Math.hypot(plan * 2, b.y - a.y) - plan * 2;
    return plan === 0 ? 1 : round3(1 + climb / plan);
}

const meanHeight = (cells: readonly GroundCell[]): number =>
    cells.reduce((sum, c) => sum + c.y, 0) / cells.length;

/* The patches of each node's own ground that each of its links runs by or over. */
function alongHalves(patches: readonly Patch[], ways: readonly Way[]): [Half, number[]][] {
    const along = new Map<string, [Half, number[]]>();
    patches.forEach(({ node, halves }, i) => {
        for (const half of halves) {
            if (ways[half.way]?.ends[half.end] !== node) continue;
            const key = `${half.way}/${half.end}`;
            const found = along.get(key) ?? [half, []];
            found[1].push(i);
            along.set(key, found);
        }
    });
    return [...along.values()];
}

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
    const { patches, touching } = patchesOf(input, ways, { cells, columns, floors });
    const places = patches.map(({ layer, cells: on }) =>
        graphs.area(layer, { floor: meanHeight(on), loops: outlines(on) }),
    );
    for (const { patches: pair, at } of touching) {
        const [a, b] = pair.map(i => places[i]);
        if (!a || !b) continue;
        graphs.link(a, b, { at, kind: 'walk' });
        graphs.link(b, a, { at, kind: 'walk' });
    }
    patches.forEach((patch, i) => {
        const place = places[i];
        if (!place) return;
        const own = stopAt(patch.node);
        graphs.link(place, own.place, { at: own.at, kind: 'walk' });
        for (const { way, end } of patch.halves) {
            const mid = middles[way];
            const node = ways[way]?.ends[end];
            if (!mid || node === undefined) continue;
            if (mid.leaves[end]) graphs.link(place, mid.place, mid);
            /* on to the end it's by, but never back up a drop */
            const stop = stopAt(node);
            if (mid.arrives[end] && node !== patch.node)
                graphs.link(place, stop.place, { at: stop.at, kind: 'walk' });
        }
    });
    /* The ground is come onto where it's nearest its node, or the middle of the node's link. */
    const enter = (hub: { at: Vec3; place: Place }, among: readonly number[], kind: NavLink['kind']) => {
        const place = places[nearestPatch(patches, among, hub.at) ?? -1];
        if (place) graphs.enter(hub, place, kind);
    };
    for (const stretch of stretches(patches, touching)) {
        const node = patches[stretch[0] ?? -1]?.node;
        if (node !== undefined) enter(stopAt(node), stretch, 'walk');
    }
    for (const [half, along] of alongHalves(patches, ways)) {
        const mid = middles[half.way];
        if (mid?.arrives[half.end]) enter(mid, along, mid.kind);
    }
    return graphs.byLayer;
}
