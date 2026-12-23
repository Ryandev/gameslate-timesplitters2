import type { FloorplanDrawing, LocationMapConfig, MapLayer } from '@gameslate/sdk';
import { pyRound } from '../py/py.js';
import { minBy } from '../py/py-math.js';
import { FLOOR_SPLITS } from '../stages.js';
import type { FloorSplit, PlacedPin } from '../stages.js';
import type { LevelGeometry, Room } from './geometry.js';
import { pickCalibrationLandmarks, pickupLandmarksForFloor, pinLandmarksForFloor } from './landmarks.js';
import type { PlacedPickup } from './pickups.js';
import { fitProjection, formatUv, VIEW_H, VIEW_W } from './projection.js';
import type { Projection } from './projection.js';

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
    rIds: readonly number[];
}

/** One floor: its sections outlined over the level's other sections, dimmed. */
export function floorDrawing({ proj, rooms, rIds }: DrawingInput): FloorplanDrawing {
    const ghostIds = [...rooms.keys()].filter(r => !rIds.includes(r)).sort(ascending);
    const ghosts = loopPaths(proj, rooms, ghostIds);
    const floor = loopPaths(proj, rooms, rIds);
    return {
        width: VIEW_W,
        height: VIEW_H,
        background: COLOURS.background,
        layers: [
            { stroke: COLOURS.grid, strokeWidth: 1, paths: [gridPath()] },
            { fill: COLOURS.ghostFill, paths: ghosts },
            { stroke: COLOURS.ghostStroke, strokeWidth: 1, strokeOpacity: 0.5, paths: ghosts },
            { fill: COLOURS.floorFill, paths: floor },
            { stroke: COLOURS.floorStroke, strokeWidth: 1.5, lineCap: 'round', paths: floor },
        ],
    };
}

/** A floor's drawing, by the id it is stored under (`maps/<id>.svg`). */
export interface FloorFloorplan {
    id: string;
    drawing: FloorplanDrawing;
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
        drawing: floorDrawing({ proj, rooms: geom.rooms, rIds }),
    }));
    return { floorplans, map: { viewBox: [VIEW_W, VIEW_H], hysteresisMs: HYSTERESIS_MS, layers } };
}
