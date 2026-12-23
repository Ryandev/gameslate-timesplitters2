import { num, pyRound } from '../py/py.js';
import { pyMax, pyMin } from '../py/py-math.js';
import { extractLoopsFromTris } from './loops.js';
import type { Point, Triangle2d } from './loops.js';
import { readPadNodes, readXbrSections } from './pak.js';
import type { P8ck, Vec3, XbrVertex } from './pak.js';
import type { SectionGround, Triangle3d } from './walk-cells.js';

/** One rendered section; numbers are already rounded to cm like the original's floats. */
export interface Room {
    loops: Point[][];
    medY: number;
    minY: number;
    maxY: number;
    cx: number;
    cz: number;
}

export interface LevelGeometry {
    bounds: readonly [number, number, number, number];
    rooms: Map<number, Room>;
    allRooms: number[];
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

function insideEnvelope(env: Envelope, a: Vec3, b: Vec3, c: Vec3): boolean {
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

function isFloor(p0: Vec3, p1: Vec3, p2: Vec3): boolean {
    const [ux, uy, uz] = [p1.x - p0.x, p1.y - p0.y, p1.z - p0.z];
    const [vx, vy, vz] = [p2.x - p0.x, p2.y - p0.y, p2.z - p0.z];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const ln = Math.sqrt(nx * nx + ny * ny + nz * nz);
    return ln > MIN_NORMAL_LENGTH && Math.abs(ny / ln) >= MIN_FLOOR_NORMAL_Y;
}

/* A mesh's strips as triangles, those inside the level's walkable box. */
function* stripTriangles(meshes: readonly XbrVertex[][], env: Envelope): Generator<Triangle3d> {
    for (const verts of meshes) {
        for (let k = 2; k < verts.length; k++) {
            const [p0, p1, p2] = [verts[k - 2], verts[k - 1], verts[k]];
            if (p0 === undefined || p1 === undefined || p2 === undefined)
                throw new Error('unreachable');
            if ((p2.flags & VERTEX_NO_TRI_FLAG) !== 0) continue;
            if (insideEnvelope(env, p0, p1, p2)) yield [p0, p1, p2];
        }
    }
}

interface FloorTris {
    tris: Triangle2d[];
    ys: number[];
}

function collectFloorTris(meshes: readonly XbrVertex[][], env: Envelope): FloorTris {
    const out: FloorTris = { tris: [], ys: [] };
    for (const [p0, p1, p2] of stripTriangles(meshes, env)) {
        if (!isFloor(p0, p1, p2)) continue;
        out.tris.push([
            [p0.x, p0.z],
            [p1.x, p1.z],
            [p2.x, p2.z],
        ]);
        out.ys.push(p0.y, p1.y, p2.y);
    }
    return out;
}

const round2 = (x: number): number => num(pyRound(x, 2));

function roomFromLoops(loops: Point[][], ys: number[]): Room {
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
    };
}

/** The pak paths of a Story level's geometry and pathing nodes. */
export const levelFiles = (levelId: number): { xbr: string; pad: string } => ({
    xbr: `bg/level${levelId}/level${levelId}.xbr`,
    pad: `pad/data/level${levelId}.raw`,
});

/** Floor outlines per section of one Story level, read from the player's pak. */
export function extractStoryLevelGeometry(pak: P8ck, levelId: number): LevelGeometry {
    const files = levelFiles(levelId);
    const xbr = pak.read(files.xbr);
    const env = padEnvelope(readPadNodes(pak.read(files.pad)));

    const rooms = new Map<number, Room>();
    const allRooms: number[] = [];
    const allX: number[] = [];
    const allZ: number[] = [];
    for (const section of readXbrSections(xbr)) {
        allRooms.push(section.id);
        const { tris, ys } = collectFloorTris(section.meshes, env);
        const loops = extractLoopsFromTris(tris);
        if (loops.length === 0 || ys.length === 0) continue;
        const room = roomFromLoops(loops, ys);
        for (const lp of loops) for (const [x] of lp) allX.push(x);
        for (const lp of loops) for (const [, z] of lp) allZ.push(z);
        rooms.set(section.id, room);
    }
    return { bounds: [pyMin(allX), pyMax(allX), pyMin(allZ), pyMax(allZ)], rooms, allRooms };
}

/** Each section's floors and walls, for finding what ground a pathing node's walk reaches. */
export function extractStoryLevelGround(pak: P8ck, levelId: number): SectionGround[] {
    const files = levelFiles(levelId);
    const env = padEnvelope(readPadNodes(pak.read(files.pad)));
    return readXbrSections(pak.read(files.xbr)).map(({ id, meshes }) => {
        const tris = [...stripTriangles(meshes, env)];
        return {
            section: id,
            floors: tris.filter(([a, b, c]) => isFloor(a, b, c)),
            walls: tris.filter(([a, b, c]) => !isFloor(a, b, c)),
        };
    });
}
