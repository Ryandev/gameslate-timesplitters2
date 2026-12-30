import type { Condition, MapLandmark } from '@mabelguide/sdk';
import { num, pyRound } from '../py/py.js';
import { maxBy, minBy } from '../py/py-math.js';
import type { PlacedPin } from '../stages.js';
import { PIN_CATEGORIES } from '../pin-categories.js';
import type { PickupKind, PlacedPickup } from './pickups.js';
import type { Room } from './geometry.js';
import { inBounds, toU, toV } from './projection.js';
import type { Projection } from './projection.js';

interface Candidate {
    x: number;
    y: number;
    z: number;
    label: string;
}

type Triple = readonly [Candidate, Candidate, Candidate];

/* A calibration triangle smaller than this (px²) is too thin to solve the affine reliably. */
const MIN_TRIANGLE_AREA_PX2 = 400.0;
/* Below this spread on x (px), the extremes are taken along z instead. */
const MIN_SPREAD_PX = 20.0;
const PIN_MARGIN_PX = 20.0;

const round2 = (x: number): number => num(pyRound(x, 2));
const worldOf = (x: number, y: number, z: number): [number, number, number] => [
    round2(x),
    round2(y),
    round2(z),
];

/* The two extreme candidates plus the one spanning the largest triangle with them. */
function bestTriple(proj: Projection, cands: readonly Candidate[]): { tri?: Triple; area: number } {
    if (cands.length < 3) return { area: 0.0 };
    let c0 = minBy(cands, p => p.x);
    let c1 = maxBy(cands, p => p.x);
    if (Math.abs(proj.scale * (c1.x - c0.x)) < MIN_SPREAD_PX) {
        c0 = minBy(cands, p => p.z);
        c1 = maxBy(cands, p => p.z);
    }
    const [u0, v0, u1, v1] = [toU(proj, c0.x), toV(proj, c0.z), toU(proj, c1.x), toV(proj, c1.z)];
    let best: Candidate | undefined;
    let bestArea = -1.0;
    for (const c of cands) {
        const [uc, vc] = [toU(proj, c.x), toV(proj, c.z)];
        const area = 0.5 * Math.abs((u1 - u0) * (vc - v0) - (uc - u0) * (v1 - v0));
        if (area > bestArea) {
            bestArea = area;
            best = c;
        }
    }
    return best ? { tri: [c0, c1, best], area: bestArea } : { area: bestArea };
}

function pushLoopVertices(proj: Projection, id: number, room: Room, pts: Candidate[]): void {
    for (const loop of room.loops) {
        for (const [x, z] of loop) {
            if (inBounds(proj, x, z)) pts.push({ x, y: room.medY, z, label: `Sector S${id}` });
        }
    }
}

function findCalibrationTriple(
    proj: Projection,
    rooms: Map<number, Room>,
    rIds: readonly number[],
): Triple {
    const pts: Candidate[] = [];
    for (const r of rIds) {
        const room = rooms.get(r);
        if (room && inBounds(proj, room.cx, room.cz)) {
            pts.push({ x: room.cx, y: room.medY, z: room.cz, label: `Section S${r}` });
        }
    }
    let { tri, area } = bestTriple(proj, pts);
    if (tri === undefined || area < MIN_TRIANGLE_AREA_PX2) {
        for (const r of rIds) {
            const room = rooms.get(r);
            if (room) pushLoopVertices(proj, r, room, pts);
        }
        ({ tri, area } = bestTriple(proj, pts));
    }
    if (tri === undefined) {
        for (const [r, room] of rooms) pushLoopVertices(proj, r, room, pts);
        ({ tri } = bestTriple(proj, pts));
    }
    if (tri === undefined) throw new Error('No calibration landmarks in bounds');
    return tri;
}

/** Three spread-out section points the client uses to calibrate the floorplan affine. */
export function pickCalibrationLandmarks(
    proj: Projection,
    rooms: Map<number, Room>,
    rIds: readonly number[],
): MapLandmark[] {
    return findCalibrationTriple(proj, rooms, rIds).map((p, i): MapLandmark => ({
        id: `ref_${i}`,
        label: p.label,
        world: worldOf(p.x, p.y, p.z),
        kind: 'calibration',
        spoilerFree: false,
    }));
}

export interface FloorBand {
    slug: string;
    yLo: number;
    yHi: number;
}

/* The band containing y, else the nearest band edge; ties go to the first band. */
function floorForY(bands: readonly FloorBand[], y: number): FloorBand {
    return minBy(bands, b =>
        b.yLo <= y && y < b.yHi ? 0.0 : Math.min(Math.abs(y - b.yLo), Math.abs(y - b.yHi)),
    );
}

/* A pin placed only on some difficulties is hidden on the others. */
const hiddenUnlessOn = (difficulties: readonly string[]): Condition => ({
    not: { any: difficulties.map(difficulty => ({ difficulty })) },
});

/** Story pins that fall on this floor and inside the drawable area. */
export function pinLandmarksForFloor(
    proj: Projection,
    pins: readonly PlacedPin[],
    bands: readonly FloorBand[],
    slug: string,
): MapLandmark[] {
    const out: MapLandmark[] = [];
    for (const pin of pins) {
        const [wx, wy, wz] = pin.world;
        if (!inBounds(proj, wx, wz, PIN_MARGIN_PX)) continue;
        if ((pin.floor ?? floorForY(bands, wy).slug) !== slug) continue;
        out.push({
            id: pin.id,
            label: pin.label,
            world: worldOf(wx, wy, wz),
            kind: pin.kind,
            requiresObjective: pin.requiresObjective,
            spoilerFree: false,
            ...(pin.difficulties ? { hiddenWhen: hiddenUnlessOn(pin.difficulties) } : {}),
        });
    }
    return out;
}

function pickupCategory(kind: PickupKind): { category: string } {
    switch (kind) {
        case 'weapon':
            return { category: PIN_CATEGORIES.weapons };
        case 'ammo':
            return { category: PIN_CATEGORIES.ammo };
        case 'armour':
            return { category: PIN_CATEGORIES.armour };
    }
}

/** Weapon, ammo and armour pickups that fall on this floor and inside the drawable area. */
export function pickupLandmarksForFloor(
    proj: Projection,
    pickups: readonly PlacedPickup[],
    bands: readonly FloorBand[],
    slug: string,
): MapLandmark[] {
    return pickups
        .filter(({ world: [wx, wy, wz] }) => inBounds(proj, wx, wz, PIN_MARGIN_PX) && floorForY(bands, wy).slug === slug)
        .map(p => ({
            id: p.id,
            label: p.label,
            world: worldOf(p.world[0], p.world[1], p.world[2]),
            kind: 'poi',
            ...pickupCategory(p.kind),
            spoilerFree: true,
            ...(p.difficulties ? { hiddenWhen: hiddenUnlessOn(p.difficulties) } : {}),
        }));
}
