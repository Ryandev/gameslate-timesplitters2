import { num, pyRound } from '../py/py.js';
import { pyMax, pyMin } from '../py/py-math.js';
import { extractLoopsFromTris } from './loops.js';
import type { Point, Triangle2d } from './loops.js';
import { readPadNodes, readXbrSections } from './pak.js';
import type { P8ck, Vec3, XbrVertex } from './pak.js';
import { groundInReach } from './reach.js';
import type { Spot } from './reach.js';
import { groundBelow, sceneryGround, walkedPatches } from './surface.js';
import type { Triangle3 } from './surface.js';

/** One rendered section; numbers are already rounded to cm like the original's floats. */
export interface Room {
    loops: Point[][];
    medY: number;
    minY: number;
    maxY: number;
    cx: number;
    cz: number;
    /** the section's triangles that face up, ceilings and scenery left out, and
     * those of its see-through ones that are walked on: what the map shades */
    ground: Triangle3[];
    /** its upright triangles, each wound with its front showing */
    uprights: Triangle3[];
}

export interface LevelGeometry {
    bounds: readonly [number, number, number, number];
    rooms: Map<number, Room>;
    allRooms: number[];
    /** where the level's people walk and its pins are, each at its ground's height */
    spots: Spot[];
}

/** What a pin is to a level's ground: where it stands. */
interface Placed {
    readonly world: readonly [number, number, number];
    readonly floor?: string;
}

interface Envelope {
    lo: Vec3;
    hi: Vec3;
}

/* Margins around the pathing nodes: walkable geometry outside is skybox scenery. */
const PAD_MARGIN_XZ_M = 24.0;
const PAD_MARGIN_BELOW_M = 18.0;
const PAD_MARGIN_ABOVE_M = 22.0;
const VERTEX_NO_TRI_FLAG = 0x80;
const MIN_FLOOR_NORMAL_Y = 0.48;
const MAX_UPRIGHT_NORMAL_Y = 0.35;
const MIN_NORMAL_LENGTH = 1e-4;

function padEnvelope(nodes: readonly Vec3[]): Envelope {
    const xs = nodes.map(n => n.x);
    const ys = nodes.map(n => n.y);
    const zs = nodes.map(n => n.z);
    return {
        lo: {
            x: pyMin(xs) - PAD_MARGIN_XZ_M,
            y: pyMin(ys) - PAD_MARGIN_BELOW_M,
            z: pyMin(zs) - PAD_MARGIN_XZ_M,
        },
        hi: {
            x: pyMax(xs) + PAD_MARGIN_XZ_M,
            y: pyMax(ys) + PAD_MARGIN_ABOVE_M,
            z: pyMax(zs) + PAD_MARGIN_XZ_M,
        },
    };
}

function insideEnvelope(env: Envelope, [a, b, c]: Triangle3): boolean {
    const cx = (a.x + b.x + c.x) / 3.0;
    const cy = (a.y + b.y + c.y) / 3.0;
    const cz = (a.z + b.z + c.z) / 3.0;
    return (
        env.lo.x <= cx &&
        cx <= env.hi.x &&
        env.lo.y <= cy &&
        cy <= env.hi.y &&
        env.lo.z <= cz &&
        cz <= env.hi.z
    );
}

/* How level a triangle lies: 1 facing straight up, -1 straight down, 0 upright; null for a sliver. */
function upness([p0, p1, p2]: Triangle3): number | null {
    const [ux, uy, uz] = [p1.x - p0.x, p1.y - p0.y, p1.z - p0.z];
    const [vx, vy, vz] = [p2.x - p0.x, p2.y - p0.y, p2.z - p0.z];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const ln = Math.sqrt(nx * nx + ny * ny + nz * nz);
    return ln > MIN_NORMAL_LENGTH ? ny / ln : null;
}

/** A mesh's strips as triangles, each wound with its front showing. */
export function stripTriangles(verts: readonly XbrVertex[]): Triangle3[] {
    const out: Triangle3[] = [];
    let inStrip = 0;
    for (let k = 2; k < verts.length; k++) {
        const [p0, p1, p2] = [verts[k - 2], verts[k - 1], verts[k]];
        if (p0 === undefined || p1 === undefined || p2 === undefined) throw new Error('unreachable');
        if ((p2.flags & VERTEX_NO_TRI_FLAG) !== 0) {
            inStrip = 0;
            continue;
        }
        const swapped = (inStrip % 2 === 1) !== p2.flipped;
        out.push(swapped ? [p1, p0, p2] : [p0, p1, p2]);
        inStrip += 1;
    }
    return out;
}

interface SectionTris {
    /** floors and ceilings alike, for the outlines */
    level: Triangle2d[];
    ys: number[];
    ground: Triangle3[];
    uprights: Triangle3[];
}

function sortTriangles(meshes: readonly XbrVertex[][], env: Envelope): SectionTris {
    const out: SectionTris = { level: [], ys: [], ground: [], uprights: [] };
    for (const t of meshes.flatMap(stripTriangles)) {
        const up = upness(t);
        if (up === null || !insideEnvelope(env, t)) continue;
        if (Math.abs(up) <= MAX_UPRIGHT_NORMAL_Y) out.uprights.push(t);
        if (up >= MIN_FLOOR_NORMAL_Y) out.ground.push(t);
        if (Math.abs(up) < MIN_FLOOR_NORMAL_Y) continue;
        const [p0, p1, p2] = t;
        out.level.push([
            [p0.x, p0.z],
            [p1.x, p1.z],
            [p2.x, p2.z],
        ]);
        out.ys.push(p0.y, p1.y, p2.y);
    }
    return out;
}

const round2 = (x: number): number => num(pyRound(x, 2));

function roomFromLoops(loops: Point[][], { ys, ground, uprights }: SectionTris): Room {
    const sorted = [...ys].sort((a, b) => a - b);
    const rxs = loops.flatMap(lp => lp.map(([x]) => x));
    const rzs = loops.flatMap(lp => lp.map(([, z]) => z));
    return {
        loops,
        medY: round2(sorted[Math.floor(sorted.length / 2)] ?? NaN),
        minY: round2(sorted[0] ?? NaN),
        maxY: round2(sorted[sorted.length - 1] ?? NaN),
        cx: round2(0.5 * (pyMin(rxs) + pyMax(rxs))),
        cz: round2(0.5 * (pyMin(rzs) + pyMax(rzs))),
        ground,
        uprights,
    };
}

/** The pak paths of a Story level's geometry and pathing nodes. */
export const levelFiles = (levelId: number): { xbr: string; pad: string } => ({
    xbr: `bg/level${levelId}/level${levelId}.xbr`,
    pad: `pad/data/level${levelId}.raw`,
});

/** Floor outlines per section of one Story level, read from the player's pak; `pins` are what stands on its map, whose ground is never scenery. */
export function extractStoryLevelGeometry(pak: P8ck, levelId: number, pins: readonly Placed[]): LevelGeometry {
    const files = levelFiles(levelId);
    const xbr = pak.read(files.xbr);
    const nodes = readPadNodes(pak.read(files.pad));
    const env = padEnvelope(nodes);

    const rooms = new Map<number, Room>();
    const clearGround = new Map<number, Triangle3[]>();
    const allRooms: number[] = [];
    for (const section of readXbrSections(xbr)) {
        allRooms.push(section.id);
        const tris = sortTriangles(section.meshes, env);
        const loops = extractLoopsFromTris(tris.level);
        if (loops.length === 0 || tris.ys.length === 0) continue;
        const room = roomFromLoops(loops, tris);
        rooms.set(section.id, room);
        clearGround.set(section.id, sortTriangles(section.clear, env).ground);
    }
    /* over the whole level: a patch of ground runs on through its sections */
    const pinned = pins.map(({ world: [x, y, z] }) => ({ x, y, z }));
    const scenery = sceneryGround([...rooms.values()].flatMap(r => r.ground), nodes, pinned);
    /* a window or a light shaft is see-through too: only what a node stands on is ground */
    const walked = walkedPatches([...clearGround.values()].flat(), nodes);
    for (const [id, room] of rooms)
        room.ground = [...room.ground.filter(t => !scenery.has(t)), ...(clearGround.get(id) ?? []).filter(t => walked.has(t))];
    const below = groundBelow([...rooms.values()].flatMap(r => r.ground));
    const spots = [
        ...nodes.map((n): Spot => ({ x: n.x, z: n.z, y: below.node(n), at: n.y })),
        ...pins.map(({ world: [x, y, z], floor }): Spot => ({ x, z, y: below.pin({ x, y, z }), at: y, pin: true, ...(floor === undefined ? {} : { floor }) })),
    ];
    for (const room of rooms.values()) room.ground = groundInReach(room.ground, spots);
    const corners = [...rooms.values()].flatMap(r => r.ground.flat());
    const [xs, zs] = [corners.map(p => p.x), corners.map(p => p.z)];
    return { bounds: [pyMin(xs), pyMax(xs), pyMin(zs), pyMax(zs)], rooms, allRooms, spots };
}
