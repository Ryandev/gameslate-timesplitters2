import type { Vec3 } from './pak.js';
import type { Triangle3 } from './surface.js';

/*
 * What of a level's ground its map shows, by where people walk: its cliffs and slopes join the ground
 * the player is on and run on far past it, and its roofs and hills lie over the rooms they walk in.
 * Distances are metres seen from above.
 */

/** A place someone stands: a pathing node's, or a pin's. */
export interface Spot extends Vec3 {
    /** the height that puts it on a floor of the map; `y` is its ground's */
    readonly at: number;
    /** the floor it's on, where its height would put it on another */
    readonly floor?: string;
    /** a pin's: what the player looks for there */
    readonly pin?: true;
}

/** The part of the level's heights a floor of the map is. */
export interface FloorSpan {
    readonly id: string;
    readonly from: number;
    readonly to: number;
}

/* the furthest ground from any of them that is still on the map */
const REACH_M = 16;
/* spots further than this from a place aren't looked at */
const LOOK_M = 24;
const CELL_M = 8;
/* a triangle is looked at in pieces of about this size */
const PIECE_M = 4;

/* The spots near a place, all of those within LOOK_M among them. */
function spotsNear(spots: readonly Spot[]): (x: number, z: number) => readonly Spot[] {
    const cells = new Map<number, Map<number, readonly Spot[]>>();
    const within = LOOK_M + CELL_M;
    return (x, z) => {
        const [i, j] = [Math.floor(x / CELL_M), Math.floor(z / CELL_M)];
        const column = cells.get(i) ?? new Map<number, readonly Spot[]>();
        cells.set(i, column);
        const known = column.get(j);
        if (known) return known;
        const [cx, cz] = [(i + 0.5) * CELL_M, (j + 0.5) * CELL_M];
        const near = spots.filter(s => Math.hypot(s.x - cx, s.z - cz) <= within);
        column.set(j, near);
        return near;
    };
}

const between = (p: Vec3, q: Vec3, share: number): Vec3 => ({
    x: p.x + (q.x - p.x) * share,
    y: p.y + (q.y - p.y) * share,
    z: p.z + (q.z - p.z) * share,
});
const apart = (p: Vec3, q: Vec3): number => Math.hypot(q.x - p.x, q.z - p.z);

/* a triangle in two across its longest side, or null when it's small already */
function halves([a, b, c]: Triangle3): [Triangle3, Triangle3] | null {
    const [ab, bc, ca] = [apart(a, b), apart(b, c), apart(c, a)];
    const longest = Math.max(ab, bc, ca);
    if (longest <= PIECE_M) return null;
    const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
    const half = between(p, q, 0.5);
    return [[p, half, r], [half, q, r]];
}

/** How far past the reach a place is, negative within it. */
type Past = (p: Vec3) => number;

/* the part of a small triangle within the reach, wound as it was */
function cut(corners: Triangle3, past: Past, out: Triangle3[]): void {
    const kept: Vec3[] = [];
    corners.forEach((p, i) => {
        const q = corners[(i + 1) % 3] ?? p;
        const [from, to] = [past(p), past(q)];
        if (from <= 0) kept.push(p);
        if (from <= 0 !== to <= 0) kept.push(between(p, q, from / (from - to)));
    });
    const [first, ...rest] = kept;
    rest.slice(1).forEach((r, i) => {
        const q = rest[i];
        if (first && q) out.push([first, q, r]);
    });
}

function keepWithin(t: Triangle3, past: Past, out: Triangle3[]): void {
    const [a, b, c] = t;
    const middle = { x: (a.x + b.x + c.x) / 3, y: 0, z: (a.z + b.z + c.z) / 3 };
    const size = Math.max(apart(a, middle), apart(b, middle), apart(c, middle));
    const off = past(middle);
    if (off + size <= 0) out.push(t);
    else if (off - size < 0) {
        const parts = halves(t);
        if (parts) for (const part of parts) keepWithin(part, past, out);
        else cut(t, past, out);
    }
}

/** The ground within reach of the spots, its far triangles cut. */
export function groundInReach(ground: readonly Triangle3[], spots: readonly Spot[]): Triangle3[] {
    const near = spotsNear(spots);
    const past: Past = p => {
        let least = LOOK_M;
        for (const s of near(p.x, p.z)) least = Math.min(least, Math.hypot(s.x - p.x, s.z - p.z));
        return least - REACH_M;
    };
    const out: Triangle3[] = [];
    for (const t of ground) keepWithin(t, past, out);
    return out;
}

/* ground this near a spot is walked on, whichever of two floors is nearer */
const WALKED_M = 5;
/* but a pin this near its ground is on it, whatever is walked on over it */
const PINNED_M = 1;
/* a height off the spot's counts for more than a distance: a roof is a few metres over its floor */
const HEIGHT_COUNTS = 3;
const SAME_HEIGHT_M = 0.5;
/* another floor's spots count as further off, so a floor's own ground goes over what's under it */
const OTHER_FLOOR_M = 8;
const UNWALKED_M = 16;

/** Ground in pieces, and how far each of a piece's corners is from being walked on, three a piece. */
export interface Walked {
    readonly pieces: Triangle3[];
    readonly off: number[];
}

/** A floor's ground by how near it is to where people walk on that floor: of two heights at one place, the nearer is the floor. */
export function walkedGround(ground: readonly Triangle3[], spots: readonly Spot[], { id, from, to }: FloorSpan): Walked {
    const near = spotsNear(spots);
    const own = (s: Spot): boolean => (s.floor === undefined ? s.at >= from && s.at < to : s.floor === id);
    const offOf = (p: Vec3): number => {
        let least = UNWALKED_M;
        for (const s of near(p.x, p.z)) {
            const rise = Math.max(0, Math.abs(s.y - p.y) - SAME_HEIGHT_M) * HEIGHT_COUNTS;
            if (rise >= least) continue;
            const off = Math.max(s.pin ? PINNED_M : WALKED_M, Math.hypot(s.x - p.x, s.z - p.z) + rise) + (own(s) ? 0 : OTHER_FLOOR_M);
            if (off < least) least = off;
        }
        return least;
    };
    const out: Walked = { pieces: [], off: [] };
    const add = (t: Triangle3): void => {
        const parts = halves(t);
        if (parts) for (const part of parts) add(part);
        else {
            out.pieces.push(t);
            out.off.push(offOf(t[0]), offOf(t[1]), offOf(t[2]));
        }
    };
    for (const t of ground) add(t);
    return out;
}
