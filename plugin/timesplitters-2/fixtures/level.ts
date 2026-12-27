/*
 * A hand-made Story level for tests: an .xbr whose sections are flat squares (two-triangle
 * strips) and a pad/data file of pathing nodes, laid out as the readers in map/pak.ts expect.
 */
import { concat, makePak } from './files.js';

export interface Square {
    /** [x0, z0, x1, z1] in metres */
    xz: readonly [number, number, number, number];
    y: number;
    /** a ceiling: its strip is wound the other way */
    faces?: 'down';
    /** in the section's see-through mesh */
    clear?: true;
}

const XBR_HEADER_BYTES = 32;
const PART_RECORD_BYTES = 156;
/* the mesh info's place in a part's record */
const MESH_INFO_AT = 12;
const SECTION_INDEX_STRIDE = 176;
const VERTEX_BYTES = 16;
const VERTEX_WINDING_OFFSET = 12;
const VERTEX_NO_TRIANGLE = 0x80;
/* each mesh's vertex start and end, as mesh-info words */
const MAIN_MESH_START_WORD = 7;
const CLEAR_MESH_START_WORD = 17;

/** A strip by its corners, in metres; `flipped` winds its first triangle the other way. */
export interface Strip {
    corners: ReadonlyArray<readonly [number, number, number]>;
    flipped?: boolean;
}

type Shape = Square | Strip;
type Part = Shape | readonly Shape[];
/** a section of one part, or of several */
export type Section = Part | { parts: readonly Part[] } | null;

function stripOf(shape: Shape): Uint8Array {
    if ('corners' in shape) return stripBytes(shape);
    const { xz: [x0, z0, x1, z1], y, faces } = shape;
    /* these corners face down as they are, up when the strip is flipped */
    return stripBytes({
        corners: [
            [x0, y, z0],
            [x1, y, z0],
            [x0, y, z1],
            [x1, y, z1],
        ],
        flipped: faces !== 'down',
    });
}

function stripBytes({ corners, flipped = false }: Strip): Uint8Array {
    const b = new Uint8Array(corners.length * VERTEX_BYTES);
    const v = new DataView(b.buffer);
    corners.forEach((corner, i) => {
        corner.forEach((n, axis) => v.setFloat32(i * VERTEX_BYTES + axis * 4, n, true));
        b[i * VERTEX_BYTES + VERTEX_WINDING_OFFSET] = flipped ? 1 : 0;
        /* a strip's first two vertices make no triangle */
        b[i * VERTEX_BYTES + VERTEX_WINDING_OFFSET + 1] = i < 2 ? VERTEX_NO_TRIANGLE : 0;
    });
    return b;
}

/** An .xbr with sections 1..n, one per entry, each a shape or several; `null` is a section with no
 * floor (an empty mesh). */
export function makeXbr(sections: ReadonlyArray<Section>): Uint8Array {
    const parts: Uint8Array[] = [new Uint8Array(XBR_HEADER_BYTES)];
    let at = XBR_HEADER_BYTES;
    const dataOffsets: number[] = [];
    const add = (bytes: Uint8Array): number => {
        parts.push(bytes);
        at += bytes.length;
        return at - bytes.length;
    };
    for (const section of sections) {
        const records = (section === null ? [[]] : 'parts' in section ? section.parts : [section]).map(part => {
            const record = new Uint8Array(PART_RECORD_BYTES);
            const rv = new DataView(record.buffer);
            for (const word of [MAIN_MESH_START_WORD, CLEAR_MESH_START_WORD]) {
                const shapes = [part].flat().filter(s => ('clear' in s) === (word === CLEAR_MESH_START_WORD));
                if (shapes.length === 0) continue;
                const strip = concat(shapes.map(stripOf));
                const from = add(strip);
                /* the reader wants as many bytes again after the vertices (the game's normals) */
                add(new Uint8Array(strip.length));
                rv.setUint32(MESH_INFO_AT + word * 4, from, true);
                rv.setUint32(MESH_INFO_AT + (word + 1) * 4, from + strip.length, true);
            }
            return record;
        });
        for (const record of records) add(record);
        const count = new Uint8Array(4);
        new DataView(count.buffer).setUint32(0, records.length, true);
        dataOffsets.push(add(count));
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

/** A pad/data file with these pathing nodes, no links, and these extra-table nodes. */
export function makePad(nodes: ReadonlyArray<Node>, extra: ReadonlyArray<Node> = []): Uint8Array {
    const extraOff = 12 + nodes.length * 32;
    const b = new Uint8Array(extraOff + (extra.length > 0 ? 4 + extra.length * 32 : 0));
    const v = new DataView(b.buffer);
    v.setUint32(4, nodes.length, true);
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
    sections: ReadonlyArray<Section>,
    nodes: ReadonlyArray<Node>,
    extraNodes: ReadonlyArray<Node> = [],
): Uint8Array {
    return makePak([
        [`bg/level${levelId}/level${levelId}.xbr`, makeXbr(sections)],
        [`pad/data/level${levelId}.raw`, makePad(nodes, extraNodes)],
    ]);
}
