import { maxBy, minBy, pyMax, pyMin } from '../py/py-math.js';
import type { Vec3 } from './pak.js';
import type { Point } from './loops.js';

/*
 * A level's surfaces seen from above, from the game's own triangles: which ground lies at a spot,
 * the ground's outline, and the walls that stand on it. Metres throughout.
 */

export type Triangle3 = readonly [Vec3, Vec3, Vec3];
export type Segment = readonly [Point, Point];

/** A stretch of wall seen from above, with the heights its triangle spans. */
export interface Wall {
    from: Point;
    to: Point;
    bottom: number;
    top: number;
}

/** The heights of the ground at a spot, in no order; none where there is no ground. */
export type HeightsAt = (x: number, z: number) => number[];

interface Hit {
    triangle: Triangle3;
    y: number;
}

/* the lookup's squares: a few triangles in each */
const BUCKET_M = 2;
/* edges and walls are looked at in stretches of about this */
const STEP_M = 0.5;
/* a crack narrower than this between two pieces of ground is no edge */
const PAST_EDGE_M = 0.15;
/* where a wall is asked for its ground: this far in front of it */
const IN_FRONT_M = 0.3;
/* a wall is what blocks the player at this height over the ground, not a kerb or a lintel */
const WAIST_M = 1;
/* what a pin hangs over, at most: a ship over its pad */
const UNDER_PIN_M = 12;
/* and how far it sinks in its ground */
const SUNK_M = 0.5;
/* corners this close are one: the sections of a level meet to the centimetre */
const SAME_CORNER_M = 0.02;
/* how far a pathing node hangs over its ground, or sinks in it, at most */
const NODE_OVER_GROUND_M = 2.5;
const MIN_SCENERY_M2 = 25;
/* ground beside a node, at its height, is ground too: a floor piece may meet its neighbour with no
 * shared corner. Looked for in a ring at each of these distances. */
const BESIDE_NODE_M = [1, 2, 3, 4];
const RING_SPOTS = 16;
const BESIDE_NODE_HEIGHT_M = 1.5;

/* A triangle's height at a spot seen from above, or null when the spot is off it. */
function heightOn([a, b, c]: Triangle3, x: number, z: number): number | null {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (area === 0) return null;
    const wb = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
    const wc = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
    return wb >= 0 && wc >= 0 && wb + wc <= 1 ? a.y + wb * (b.y - a.y) + wc * (c.y - a.y) : null;
}

/* A lookup of the triangles at a spot, each with its height there. */
function triangleLookup(ground: readonly Triangle3[]): (x: number, z: number) => Hit[] {
    const columns = new Map<number, Map<number, Triangle3[]>>();
    const at = (n: number): number => Math.floor(n / BUCKET_M);
    for (const t of ground) {
        const [xs, zs] = [t.map(p => p.x), t.map(p => p.z)];
        for (let i = at(pyMin(xs)); i <= at(pyMax(xs)); i++) {
            const column = columns.get(i) ?? new Map<number, Triangle3[]>();
            columns.set(i, column);
            for (let j = at(pyMin(zs)); j <= at(pyMax(zs)); j++) {
                const list = column.get(j);
                if (list) list.push(t);
                else column.set(j, [t]);
            }
        }
    }
    return (x, z) =>
        (columns.get(at(x))?.get(at(z)) ?? []).flatMap(triangle => {
            const y = heightOn(triangle, x, z);
            return y === null ? [] : [{ triangle, y }];
        });
}

/** A lookup of the ground's heights by spot. */
export function groundLookup(ground: readonly Triangle3[]): HeightsAt {
    const hitsAt = triangleLookup(ground);
    return (x, z) => hitsAt(x, z).map(h => h.y);
}

const areaOf = ([a, b, c]: Triangle3): number =>
    0.5 * Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));

/* The ground's triangles in patches: those joined by a shared corner. */
function patches(ground: readonly Triangle3[]): Triangle3[][] {
    const parent = ground.map((_, i) => i);
    const root = (i: number): number => {
        let r = i;
        for (let up = parent[r] ?? r; up !== r; up = parent[r] ?? r) {
            parent[r] = parent[up] ?? up;
            r = up;
        }
        return r;
    };
    const byCorner = new Map<string, number>();
    ground.forEach((t, i) => {
        for (const p of t) {
            const key = [p.x, p.y, p.z].map(n => Math.round(n / SAME_CORNER_M)).join();
            const other = byCorner.get(key);
            if (other === undefined) byCorner.set(key, i);
            else parent[root(i)] = root(other);
        }
    });
    const out = new Map<number, Triangle3[]>();
    ground.forEach((t, i) => {
        const patch = out.get(root(i));
        if (patch) patch.push(t);
        else out.set(root(i), [t]);
    });
    return [...out.values()];
}

const standingOn = (hitsAt: (x: number, z: number) => Hit[], nodes: readonly Vec3[]): Set<Triangle3> =>
    new Set(nodes.flatMap(n => hitsAt(n.x, n.z).filter(h => Math.abs(n.y - h.y) <= NODE_OVER_GROUND_M).map(h => h.triangle)));

/* The triangles a pathing node stands on, or that lie beside it at its height. */
function groundByNodes(ground: readonly Triangle3[], nodes: readonly Vec3[]): Set<Triangle3> {
    const hitsAt = triangleLookup(ground);
    const ring = BESIDE_NODE_M.flatMap(r =>
        Array.from({ length: RING_SPOTS }, (_, i) => (i * 2 * Math.PI) / RING_SPOTS).map(
            turn => [r * Math.cos(turn), r * Math.sin(turn)] as const,
        ),
    );
    const near = (n: Vec3, dx: number, dz: number, height: number): Triangle3[] =>
        hitsAt(n.x + dx, n.z + dz).filter(h => Math.abs(n.y - h.y) <= height).map(h => h.triangle);
    return new Set(
        nodes.flatMap(n => [
            ...near(n, 0, 0, NODE_OVER_GROUND_M),
            ...ring.flatMap(([dx, dz]) => near(n, dx, dz, BESIDE_NODE_HEIGHT_M)),
        ]),
    );
}

/* The first ground under each pin. */
function groundUnder(ground: readonly Triangle3[], pins: readonly Vec3[]): Triangle3[] {
    const hitsAt = triangleLookup(ground);
    return pins.flatMap(p => {
        const under = hitsAt(p.x, p.z).filter(h => h.y <= p.y && h.y >= p.y - UNDER_PIN_M);
        return under.length === 0 ? [] : [maxBy(under, h => h.y).triangle];
    });
}

/** The height of the ground a node or a pin is at: its own where there is none. */
export function groundBelow(ground: readonly Triangle3[]): { node: (n: Vec3) => number; pin: (p: Vec3) => number } {
    const heightsAt = groundLookup(ground);
    const nearest = (ys: readonly number[], y: number): number => (ys.length === 0 ? y : minBy(ys, h => Math.abs(h - y)));
    return {
        node: n => nearest(heightsAt(n.x, n.z).filter(y => Math.abs(y - n.y) <= NODE_OVER_GROUND_M), n.y),
        pin: p => nearest(heightsAt(p.x, p.z).filter(y => y <= p.y + SUNK_M && y >= p.y - UNDER_PIN_M), p.y),
    };
}

/**
 * The ground scenery is made of: large patches with no pathing node on them or beside them, such as
 * the cliffs round a canyon, and no pin over them. A small one stays, so a crate in a room is no hole in its floor.
 */
export function sceneryGround(ground: readonly Triangle3[], nodes: readonly Vec3[], pins: readonly Vec3[]): Set<Triangle3> {
    const reached = new Set([...groundByNodes(ground, nodes), ...groundUnder(ground, pins)]);
    return new Set(
        patches(ground)
            .filter(patch => !patch.some(t => reached.has(t)))
            .filter(patch => patch.reduce((sum, t) => sum + areaOf(t), 0) > MIN_SCENERY_M2)
            .flat(),
    );
}

/** The ground of the patches a pathing node stands on: a see-through floor, never the window beside it. */
export function walkedPatches(ground: readonly Triangle3[], nodes: readonly Vec3[]): Set<Triangle3> {
    const stoodOn = standingOn(triangleLookup(ground), nodes);
    return new Set(patches(ground).filter(patch => patch.some(t => stoodOn.has(t))).flat());
}

/* The stretches of a line whose middles pass a test, neighbours joined. */
function stretches([x0, z0]: Point, [x1, z1]: Point, passes: (x: number, z: number) => boolean): Segment[] {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STEP_M));
    const at = (k: number): Point => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
    const out: Segment[] = [];
    let start: number | null = null;
    for (let i = 0; i <= n; i++) {
        const [x, z] = at(i + 0.5);
        if (i < n && passes(x, z)) start ??= i;
        else if (start !== null) {
            out.push([at(start), at(i)]);
            start = null;
        }
    }
    return out;
}

/** The edges of the ground with no ground just past them, at any height; those over `under` are left out. */
export function groundOutline(ground: readonly Triangle3[], under: HeightsAt = () => []): Segment[] {
    const heightsAt = groundLookup(ground);
    return ground.flatMap(([a, b, c]) => {
        const area = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
        const sides = [[a, b], [b, c], [c, a]] as const;
        return sides.flatMap(([p, q]) => {
            const length = Math.hypot(q.x - p.x, q.z - p.z);
            if (length === 0 || area === 0) return [];
            const past = (Math.sign(area) * PAST_EDGE_M) / length;
            const [nx, nz] = [(q.z - p.z) * past, (p.x - q.x) * past];
            return stretches(
                [p.x, p.z],
                [q.x, q.z],
                (x, z) => heightsAt(x + nx, z + nz).length === 0 && under(x, z).length === 0,
            );
        });
    });
}

/* The heights an upright triangle covers at a share of the way along its line, from its corners as (share, height). */
function spanAt(corners: ReadonlyArray<readonly [number, number]>, share: number): [number, number] {
    const ys = corners.flatMap(([s0, y0], i) => {
        const [s1, y1] = corners[(i + 1) % corners.length] ?? [s0, y0];
        if (s0 === s1 || share < Math.min(s0, s1) || share > Math.max(s0, s1)) return [];
        return [y0 + ((y1 - y0) * (share - s0)) / (s1 - s0)];
    });
    return [pyMin(ys), pyMax(ys)];
}

/** The stretches of upright triangles that stand at waist height over the ground they face. */
export function wallsOnGround(uprights: readonly Triangle3[], heightsAt: HeightsAt): Wall[] {
    return uprights.flatMap(t => {
        const [a, b, c] = t;
        const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
        const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        const across = Math.hypot(nx, nz);
        if (across === 0) return [];
        const [frontX, frontZ] = [nx / across, nz / across];
        /* along the wall: the front turned a quarter */
        const along = (p: Vec3): number => p.x * frontZ - p.z * frontX;
        const sorted = [...t].sort((p, q) => along(p) - along(q));
        const [first, , last] = sorted;
        if (first === undefined || last === undefined) throw new Error('unreachable');
        const length = along(last) - along(first);
        if (length === 0) return [];
        const corners = t.map(p => [(along(p) - along(first)) / length, p.y] as const);
        const ys = t.map(p => p.y);
        const stands = (x: number, z: number): boolean => {
            const share = (x * frontZ - z * frontX - along(first)) / length;
            const [lo, hi] = spanAt(corners, share);
            return heightsAt(x + frontX * IN_FRONT_M, z + frontZ * IN_FRONT_M).some(
                y => lo <= y + WAIST_M && y + WAIST_M <= hi,
            );
        };
        return stretches([first.x, first.z], [last.x, last.z], stands).map(
            ([from, to]): Wall => ({ from, to, bottom: pyMin(ys), top: pyMax(ys) }),
        );
    });
}
