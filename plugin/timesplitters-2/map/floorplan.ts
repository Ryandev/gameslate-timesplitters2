import { encodeHeights } from '@mabelguide/sdk';
import type { FloorplanDrawingOutput, FloorplanLayer, LocationMapConfig, MapLayer } from '@mabelguide/sdk';
import { pyRound } from '../py/py.js';
import { minBy } from '../py/py-math.js';
import { FLOOR_SPLITS } from '../stages.js';
import type { FloorSplit, PlacedPin } from '../stages.js';
import type { LevelGeometry, Room } from './geometry.js';
import { pickCalibrationLandmarks, pickupLandmarksForFloor, pinLandmarksForFloor } from './landmarks.js';
import type { PlacedPickup } from './pickups.js';
import type { FloorSpan } from './reach.js';
import { fitProjection, formatUv, toU, toV, VIEW_H, VIEW_W } from './projection.js';
import type { Projection } from './projection.js';
import { groundLookup, groundOutline, wallsOnGround } from './surface.js';
import type { Segment, Triangle3 } from './surface.js';

interface Cluster {
    split: FloorSplit;
    rIds: number[];
    yRange: [number, number];
}

const GRID_START_PX = 50;
const GRID_STEP_PX = 75;
/* Floors overlap by 2 m so the client's Y hysteresis has room to work. */
const Y_RANGE_PAD_M = 2.0;
const HEADING_OFFSET_DEG = 180;
const HYSTERESIS_MS = 500;
/*
 * The height difference where the shaded ground's grey stops changing: a flight of stairs (about
 * 3 m) is then half the way from the mid grey to the lightest.
 */
const HEIGHTS_REACH_M = 20;

const COLOURS = {
    background: '#090d16',
    grid: '#131c2e',
    /*
     * Other floors' sections were a group at 50% opacity, filled #0e1624. A drawing has no fill
     * opacity, so this is that fill blended half-and-half over the background (the grid no longer
     * shows through them).
     */
    ghostFill: '#0c121d',
    ghostStroke: '#1c2a42',
    floorFill: '#13263e',
    floorStroke: '#38bdf8',
    /* under the shaded ground, whose darkest grey it keeps apart from the page */
    shadedEdge: '#6e7586',
    /* a floor above, where nothing lies under it */
    aboveEdge: '#3a4354',
};

const ascending = (a: number, b: number): number => a - b;

function getSplits(levelId: number): readonly FloorSplit[] {
    const splits = FLOOR_SPLITS.get(levelId);
    if (splits === undefined) throw new Error(`No FLOOR_SPLITS for level ${levelId}`);
    return splits;
}

function clusterRooms(splits: readonly FloorSplit[], geom: LevelGeometry): Cluster[] {
    const clusters: Cluster[] = [];
    const assigned = new Set<number>();
    for (const split of splits) {
        const rIds = [...geom.rooms]
            .filter(([, room]) => split.yLo <= room.medY && room.medY < split.yHi)
            .map(([r]) => r)
            .sort(ascending);
        if (rIds.length === 0) continue;
        for (const r of rIds) assigned.add(r);
        const yRange: [number, number] = [
            pyRound(split.yLo - Y_RANGE_PAD_M, 1).value,
            pyRound(split.yHi + Y_RANGE_PAD_M, 1).value,
        ];
        clusters.push({ split, rIds, yRange });
    }
    /* Undrawn sections join the floor nearest Y = 0, so a roomId lookup always hits a layer. */
    const unassigned = [...new Set(geom.allRooms)].filter(r => !assigned.has(r)).sort(ascending);
    if (unassigned.length > 0 && clusters.length > 0) {
        const main = minBy(clusters, c => Math.abs(0.0 - 0.5 * (c.yRange[0] + c.yRange[1])));
        main.rIds = [...main.rIds, ...unassigned].sort(ascending);
    }
    return clusters;
}

/* One closed path per outline loop, in SVG pixels at 0.1 px. */
function loopPaths(proj: Projection, rooms: Map<number, Room>, ids: readonly number[]): string[] {
    return ids.flatMap(r =>
        (rooms.get(r)?.loops ?? []).map(
            loop => `M${loop.map(([x, z]) => formatUv(proj, x, z)).join('L')}Z`,
        ),
    );
}

function gridPath(): string {
    let d = '';
    for (let g = GRID_START_PX; g < VIEW_W; g += GRID_STEP_PX) d += `M${g},0L${g},${VIEW_H}`;
    for (let g = GRID_START_PX; g < VIEW_H; g += GRID_STEP_PX) d += `M0,${g}L${VIEW_W},${g}`;
    return d;
}

interface DrawingInput {
    proj: Projection;
    rooms: Map<number, Room>;
    /** the floor's own sections */
    rIds: readonly number[];
    /** the height where the next floor up starts */
    yHi: number;
}

const linePaths = (proj: Projection, lines: readonly Segment[]): string[] =>
    lines.length === 0
        ? []
        : [lines.map(l => `M${l.map(([x, z]) => formatUv(proj, x, z)).join('L')}`).join('')];

/* The layers an app that shades by height draws from the drawing's heights instead. */
const asGround = (layers: readonly FloorplanLayer[]): FloorplanLayer[] => layers.map(l => ({ ...l, ground: true }));

interface FloorGround {
    /** all the ground the floor shows: its sections' whole, and of the others what lies under the next floor up */
    ground: Triangle3[];
    /** the ground it doesn't show */
    above: Triangle3[];
}

function floorGround(rooms: Map<number, Room>, rIds: readonly number[], yHi: number): FloorGround {
    const out: FloorGround = { ground: [], above: [] };
    for (const [r, room] of rooms) {
        const own = rIds.includes(r);
        for (const t of room.ground) {
            (own || t.some(p => p.y < yHi) ? out.ground : out.above).push(t);
        }
    }
    return out;
}

/** The ground of each of a level's floors, by the floor's id, and the frame its drawing has: what the map's pictures are painted on. */
export function levelGround(levelId: number, geom: LevelGeometry): { proj: Projection; floors: Array<FloorSpan & { ground: Triangle3[] }> } {
    const floors = clusterRooms(getSplits(levelId), geom).map(({ split, rIds }) => ({
        id: split.slug,
        ground: floorGround(geom.rooms, rIds, split.yHi).ground,
        from: split.yLo,
        to: split.yHi,
    }));
    return { proj: fitProjection(geom.bounds), floors };
}

/**
 * One floor. The app shades its ground, and the floors' below, by height relative to the player
 * (the core's MAP-65 to MAP-92); a floor above is only an outline, so it never hides them. An app
 * or device that can't shade draws the floor's sections over the level's others, dimmed.
 */
export function floorDrawing({ proj, rooms, rIds, yHi }: DrawingInput): FloorplanDrawingOutput {
    const ghostIds = [...rooms.keys()].filter(r => !rIds.includes(r)).sort(ascending);
    const ghosts = loopPaths(proj, rooms, ghostIds);
    const floor = loopPaths(proj, rooms, rIds);

    const { ground, above } = floorGround(rooms, rIds, yHi);
    const heightsAt = groundLookup(ground);
    const walls = wallsOnGround([...rooms.values()].flatMap(room => room.uprights), heightsAt);
    return {
        width: VIEW_W,
        height: VIEW_H,
        background: COLOURS.background,
        layers: [
            { stroke: COLOURS.grid, strokeWidth: 1, paths: [gridPath()] },
            { stroke: COLOURS.aboveEdge, strokeWidth: 1, paths: linePaths(proj, groundOutline(above, heightsAt)) },
            { stroke: COLOURS.shadedEdge, strokeWidth: 2, lineCap: 'round', paths: linePaths(proj, groundOutline(ground)) },
            ...asGround([
                { fill: COLOURS.ghostFill, paths: ghosts },
                { stroke: COLOURS.ghostStroke, strokeWidth: 1, strokeOpacity: 0.5, paths: ghosts },
                { fill: COLOURS.floorFill, paths: floor },
                { stroke: COLOURS.floorStroke, strokeWidth: 1.5, lineCap: 'round', paths: floor },
            ]),
        ],
        heights: {
            data: encodeHeights({
                triangles: ground.map(t => t.flatMap(p => [toU(proj, p.x), toV(proj, p.z), p.y])),
                walls: walls.map(({ from, to, bottom, top }) => [
                    toU(proj, from[0]),
                    toV(proj, from[1]),
                    toU(proj, to[0]),
                    toV(proj, to[1]),
                    bottom,
                    top,
                ]),
            }),
            reach: HEIGHTS_REACH_M,
        },
    };
}

/** A floor's drawing, by the id it is stored under (`maps/<id>.svg`). */
export interface FloorFloorplan {
    id: string;
    drawing: FloorplanDrawingOutput;
}

export interface LevelMap {
    floorplans: FloorFloorplan[];
    map: LocationMapConfig;
}

/**
 * One schematic drawing per floor of a Story level, and the location's map config naming them,
 * with each pin and pickup on the floor its height falls in.
 */
export function levelMap(
    levelId: number,
    geom: LevelGeometry,
    pins: readonly PlacedPin[],
    pickups: readonly PlacedPickup[],
): LevelMap {
    const proj = fitProjection(geom.bounds);
    const affine: MapLayer['affine'] = [proj.scale, 0.0, proj.tx, 0.0, proj.scale, proj.ty];
    const splits = getSplits(levelId);
    const clusters = clusterRooms(splits, geom);
    const layers = clusters.map(
        ({ split, rIds, yRange }, i): MapLayer => ({
            id: split.slug,
            name: split.name,
            priority: i + 1,
            rooms: rIds,
            yRange,
            svg: `maps/${split.slug}.svg`,
            affine,
            headingOffsetDeg: HEADING_OFFSET_DEG,
            headingSign: -1,
            landmarks: [
                ...pickCalibrationLandmarks(proj, geom.rooms, rIds),
                ...pinLandmarksForFloor(proj, pins, splits, split.slug),
                ...pickupLandmarksForFloor(proj, pickups, splits, split.slug),
            ],
        }),
    );
    const floorplans = clusters.map(({ split, rIds }) => ({
        id: split.slug,
        drawing: floorDrawing({ proj, rooms: geom.rooms, rIds, yHi: split.yHi }),
    }));
    return { floorplans, map: { viewBox: [VIEW_W, VIEW_H], hysteresisMs: HYSTERESIS_MS, layers } };
}
