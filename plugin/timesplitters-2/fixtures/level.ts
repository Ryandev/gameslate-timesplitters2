/*
 * A hand-made Story level for tests: an .xbr whose sections are flat squares (two-triangle
 * strips) and a pad/data file of pathing nodes, laid out as the readers in map/pak.ts expect.
 */
import { concat, makePak } from './files.js';

export interface Square {
    /** [x0, z0, x1, z1] in metres */
    xz: readonly [number, number, number, number];
    y: number;
    /** an upright wall this high along the square's z0 side, in the same section */
    wall?: number;
}

const XBR_HEADER_BYTES = 32;
const MESH_INFO_BYTES = 144;
const SECTION_INDEX_STRIDE = 176;
const VERTEX_BYTES = 16;
/* the main mesh's vertex start and end, as mesh-info words */
const MAIN_MESH_START_WORD = 7;

/* The floor's strip; a wall goes on from it with two more vertices, up from its z0 side. */
function stripOf({ xz: [x0, z0, x1, z1], y, wall }: Square): Uint8Array {
    const floor = [
        [x0, y, z1],
        [x1, y, z1],
        [x0, y, z0],
        [x1, y, z0],
    ];
    const corners =
        wall === undefined ? floor : [...floor, [x0, y + wall, z0], [x1, y + wall, z0]];
    const b = new Uint8Array(corners.length * VERTEX_BYTES);
    const v = new DataView(b.buffer);
    corners.forEach(([x, up, z], i) => {
        v.setFloat32(i * VERTEX_BYTES, x ?? 0, true);
        v.setFloat32(i * VERTEX_BYTES + 4, up ?? 0, true);
        v.setFloat32(i * VERTEX_BYTES + 8, z ?? 0, true);
    });
    return b;
}

/** An .xbr with sections 1..n, one per entry; `null` is a section with no floor (an empty mesh). */
export function makeXbr(sections: ReadonlyArray<Square | null>): Uint8Array {
    const parts: Uint8Array[] = [new Uint8Array(XBR_HEADER_BYTES)];
    let at = XBR_HEADER_BYTES;
    const dataOffsets: number[] = [];
    for (const section of sections) {
        const info = new Uint8Array(MESH_INFO_BYTES);
        const doff = at + MESH_INFO_BYTES;
        dataOffsets.push(doff);
        if (section === null) {
            parts.push(info);
            at = doff;
            continue;
        }
        const strip = stripOf(section);
        const iv = new DataView(info.buffer);
        iv.setUint32(MAIN_MESH_START_WORD * 4, doff, true);
        iv.setUint32((MAIN_MESH_START_WORD + 1) * 4, doff + strip.length, true);
        /* the reader wants as many bytes again after the vertices (the game's normals) */
        parts.push(info, strip, new Uint8Array(strip.length));
        at = doff + 2 * strip.length;
    }
    const index = new Uint8Array((sections.length + 1) * SECTION_INDEX_STRIDE);
    const xv = new DataView(index.buffer);
    dataOffsets.forEach((doff, i) => xv.setUint32((i + 1) * SECTION_INDEX_STRIDE, doff, true));
    const xbr = concat([...parts, index]);
    new DataView(xbr.buffer).setUint32(4, at, true);
    return xbr;
}

/* the main table's node i has id FIRST_PAD_ID + i; the extra table's from 9001, as the game's */
export const FIRST_PAD_ID = 1000;
export const FIRST_EXTRA_PAD_ID = 9001;

type Node = readonly [number, number, number];

/** A link between two nodes by their ids; its flags are the game's (0x10000 open, 0x2 one-way). */
export interface Link {
    from: number;
    to: number;
    flags: number;
}

const LINK_BYTES = 20;

/** A pad/data file with these pathing nodes, these extra-table nodes, and these links. */
export function makePad(
    nodes: ReadonlyArray<Node>,
    extra: ReadonlyArray<Node> = [],
    links: ReadonlyArray<Link> = [],
): Uint8Array {
    const linksOff = 12 + nodes.length * 32;
    const extraOff = linksOff + links.length * LINK_BYTES;
    const b = new Uint8Array(extraOff + (extra.length > 0 ? 4 + extra.length * 32 : 0));
    const v = new DataView(b.buffer);
    v.setUint32(4, nodes.length, true);
    v.setUint32(8, links.length, true);
    links.forEach(({ from, to, flags }, i) => {
        v.setUint32(linksOff + i * LINK_BYTES, flags, true);
        v.setInt32(linksOff + i * LINK_BYTES + 4, from, true);
        v.setInt32(linksOff + i * LINK_BYTES + 8, to, true);
    });
    const put = (at: number, id: number, [x, y, z]: Node) => {
        v.setInt32(at, id, true);
        v.setFloat32(at + 12, x, true);
        v.setFloat32(at + 16, y, true);
        v.setFloat32(at + 20, z, true);
    };
    nodes.forEach((n, i) => put(12 + i * 32, FIRST_PAD_ID + i, n));
    if (extra.length > 0) v.setUint32(extraOff, extra.length, true);
    extra.forEach((n, i) => put(extraOff + 4 + i * 32, FIRST_EXTRA_PAD_ID + i, n));
    return b;
}

/** A Story level pak holding one level's geometry and pathing nodes. */
export function makeLevelPak(
    levelId: number,
    sections: ReadonlyArray<Square | null>,
    nodes: ReadonlyArray<Node>,
    extraNodes: ReadonlyArray<Node> = [],
    links: ReadonlyArray<Link> = [],
): Uint8Array {
    return makePak([
        [`bg/level${levelId}/level${levelId}.xbr`, makeXbr(sections)],
        [`pad/data/level${levelId}.raw`, makePad(nodes, extraNodes, links)],
    ]);
}
