/*
 * A hand-made Story level for tests: an .xbr whose sections are flat squares (two-triangle
 * strips) and a pad/data file of pathing nodes, laid out as the readers in map/pak.ts expect.
 */
import { concat, makePak } from './files.js';

export interface Square {
    /** [x0, z0, x1, z1] in metres */
    xz: readonly [number, number, number, number];
    y: number;
}

const XBR_HEADER_BYTES = 32;
const MESH_INFO_BYTES = 144;
const SECTION_INDEX_STRIDE = 176;
const VERTEX_BYTES = 16;
/* the main mesh's vertex start and end, as mesh-info words */
const MAIN_MESH_START_WORD = 7;

function stripOf({ xz: [x0, z0, x1, z1], y }: Square): Uint8Array {
    const corners = [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
    ];
    const b = new Uint8Array(corners.length * VERTEX_BYTES);
    const v = new DataView(b.buffer);
    corners.forEach(([x, z], i) => {
        v.setFloat32(i * VERTEX_BYTES, x ?? 0, true);
        v.setFloat32(i * VERTEX_BYTES + 4, y, true);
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

/** A pad/data file with these pathing nodes and no links. */
export function makePad(nodes: ReadonlyArray<readonly [number, number, number]>): Uint8Array {
    const b = new Uint8Array(12 + nodes.length * 32);
    const v = new DataView(b.buffer);
    v.setUint32(4, nodes.length, true);
    nodes.forEach(([x, y, z], i) => {
        v.setFloat32(12 + i * 32 + 12, x, true);
        v.setFloat32(12 + i * 32 + 16, y, true);
        v.setFloat32(12 + i * 32 + 20, z, true);
    });
    return b;
}

/** A Story level pak holding one level's geometry and pathing nodes. */
export function makeLevelPak(
    levelId: number,
    sections: ReadonlyArray<Square | null>,
    nodes: ReadonlyArray<readonly [number, number, number]>,
): Uint8Array {
    return makePak([
        [`bg/level${levelId}/level${levelId}.xbr`, makeXbr(sections)],
        [`pad/data/level${levelId}.raw`, makePad(nodes)],
    ]);
}
