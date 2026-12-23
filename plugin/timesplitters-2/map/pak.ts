/* Binary readers for TS2 Story paks: the P8CK archive, pad/data pathing nodes, .xbr sections. */
import { Bytes, type InputFile } from '@gameslate/sdk';

const P8CK_MAGIC = 'P8CK';
const HEADER_BYTES = 16;
const DIR_ENTRY_BYTES = 12;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const magicOf = (b: Uint8Array): string => new Bytes(b).toString('latin1', 0, 4);

/* name.decode("ascii", "ignore").lower(): non-ASCII bytes vanish rather than fail. */
function asciiIgnoreLower(bytes: Uint8Array): string {
    let s = '';
    for (const b of bytes) if (b < 0x80) s += String.fromCharCode(b);
    return s.toLowerCase();
}

/** Where one file of a P8CK archive sits in it. */
export interface PakEntry {
    offset: number;
    length: number;
}

/** A P8CK archive read by range: its directory, then only the files asked for. */
export interface P8ck {
    files: ReadonlyMap<string, PakEntry>;
    read(name: string): Uint8Array;
}

/** Whether a file starts with the P8CK magic (four bytes read). */
export function isP8ck(file: InputFile): boolean {
    return file.size >= HEADER_BYTES && magicOf(file.read(0, 4)) === P8CK_MAGIC;
}

/*
 * The directory of a P8CK archive, by lower-cased path; a later duplicate name wins. The names
 * and the directory sit after the data, so this reads from the first of them to the end of the
 * file and none of the data.
 */
export function openP8ck(file: InputFile): P8ck {
    if (file.size < HEADER_BYTES) throw new Error(`${file.name} is too short for a P8CK pak`);
    const headerBytes = file.read(0, HEADER_BYTES);
    if (magicOf(headerBytes) !== P8CK_MAGIC) {
        throw new Error(
            `Unexpected pak magic in ${file.name}: ${JSON.stringify(magicOf(headerBytes))}`,
        );
    }
    const header = viewOf(headerBytes);
    const dirOff = header.getUint32(4, true);
    const count = header.getUint32(8, true);
    const strOff = header.getUint32(12, true);
    if (dirOff + count * DIR_ENTRY_BYTES > file.size || strOff > file.size) {
        throw new Error(`${file.name}: its P8CK directory runs past the end of the file`);
    }
    const tableStart = Math.min(dirOff, strOff);
    const table = file.read(tableStart, file.size - tableStart);
    const tv = viewOf(table);
    const files = new Map<string, PakEntry>();
    for (let i = 0; i < count; i++) {
        const base = dirOff - tableStart + i * DIR_ENTRY_BYTES;
        const nameOff = strOff - tableStart + tv.getUint32(base, true);
        const length = tv.getUint32(base + 4, true);
        const offset = tv.getUint32(base + 8, true);
        const nul = table.indexOf(0, nameOff);
        /* bytes.find returns -1 when there is no NUL, which Python slices as "up to the last byte". */
        const end = nul === -1 ? table.length - 1 : nul;
        files.set(asciiIgnoreLower(table.subarray(nameOff, end)), { offset, length });
    }
    return {
        files,
        read(name) {
            const entry = files.get(name);
            if (entry === undefined) throw new Error(`Missing ${name} in ${file.name}`);
            if (entry.offset + entry.length > file.size) {
                throw new Error(`${file.name}: ${name} runs past the end of the file`);
            }
            return file.read(entry.offset, entry.length);
        },
    };
}

export interface Vec3 {
    x: number;
    y: number;
    z: number;
}

const PAD_HEADER_BYTES = 12;
const PAD_NODE_BYTES = 32;
const PAD_LINK_BYTES = 20;
const PAD_NODE_POS_OFFSET = 12;

function readPadNode(pad: DataView, off: number): Vec3 {
    /* Full "<IIIfffII" record read, so a truncated node fails like struct.unpack_from. */
    pad.getUint32(off + PAD_NODE_BYTES - 4, true);
    const p = off + PAD_NODE_POS_OFFSET;
    return {
        x: pad.getFloat32(p, true),
        y: pad.getFloat32(p + 4, true),
        z: pad.getFloat32(p + 8, true),
    };
}

/** Pathing node positions: the main node table, then the optional extra table after the links. */
export function readPadNodes(bytes: Uint8Array): Vec3[] {
    const pad = viewOf(bytes);
    const nNodes = pad.getUint32(4, true);
    const nLinks = pad.getUint32(8, true);
    const nodes: Vec3[] = [];
    for (let i = 0; i < nNodes; i++)
        nodes.push(readPadNode(pad, PAD_HEADER_BYTES + i * PAD_NODE_BYTES));
    const extraOff = PAD_HEADER_BYTES + nNodes * PAD_NODE_BYTES + nLinks * PAD_LINK_BYTES;
    const nExtra = extraOff + 4 <= pad.byteLength ? pad.getUint32(extraOff, true) : 0;
    for (let i = 0; i < nExtra; i++)
        nodes.push(readPadNode(pad, extraOff + 4 + i * PAD_NODE_BYTES));
    return nodes;
}

/*
 * Pathing nodes by their own id (+0), as the game finds a setup entry's pad: a binary search on
 * that id over the main table (0x1411d2804), or over the extra table from 9001 up (0x1411d0258).
 */
export function readPadRecords(bytes: Uint8Array): Map<number, Vec3> {
    const pad = viewOf(bytes);
    const nNodes = pad.getUint32(4, true);
    const nLinks = pad.getUint32(8, true);
    const extraOff = PAD_HEADER_BYTES + nNodes * PAD_NODE_BYTES + nLinks * PAD_LINK_BYTES;
    const nExtra = extraOff + 4 <= pad.byteLength ? pad.getUint32(extraOff, true) : 0;
    const offsets = [
        ...Array.from({ length: nNodes }, (_, i) => PAD_HEADER_BYTES + i * PAD_NODE_BYTES),
        ...Array.from({ length: nExtra }, (_, i) => extraOff + 4 + i * PAD_NODE_BYTES),
    ];
    const records = new Map<number, Vec3>();
    for (const off of offsets) {
        const id = pad.getInt32(off, true);
        if (records.has(id)) throw new Error(`pad ${id} is in the pad file twice`);
        records.set(id, readPadNode(pad, off));
    }
    return records;
}

/** A way between two pathing nodes, by their place in `PadGraph.nodes`. */
export interface PadLink {
    from: number;
    to: number;
    /** only walked from `from` to `to`: a drop */
    oneWay: boolean;
}

/** The pathing nodes a level's characters walk by, and the ways between them. */
export interface PadGraph {
    nodes: Vec3[];
    links: PadLink[];
}

/*
 * A link's flags word (+0), as the game's walk from a node to its neighbours tests it: 0x10000 is
 * a link that may be walked (0x1411d3016; scripts clear and set it, 0x1411d0434 and 0x1411d0420),
 * and 0x2 one walked only from the node at +4 to the node at +8 (0x1411d3043).
 */
const LINK_OPEN = 0x10000;
const LINK_ONE_WAY = 0x2;

/** The main node table and its links; the extra table's nodes (props' and pickups') have none. */
export function readPadGraph(bytes: Uint8Array): PadGraph {
    const pad = viewOf(bytes);
    const nNodes = pad.getUint32(4, true);
    const nLinks = pad.getUint32(8, true);
    const nodes: Vec3[] = [];
    const indexOf = new Map<number, number>();
    for (let i = 0; i < nNodes; i++) {
        const off = PAD_HEADER_BYTES + i * PAD_NODE_BYTES;
        indexOf.set(pad.getInt32(off, true), nodes.push(readPadNode(pad, off)) - 1);
    }
    const nodeOf = (id: number): number => {
        const index = indexOf.get(id);
        if (index === undefined) throw new Error(`a pathing link names node ${id}, which isn't there`);
        return index;
    };
    const links: PadLink[] = [];
    for (let i = 0; i < nLinks; i++) {
        const off = PAD_HEADER_BYTES + nNodes * PAD_NODE_BYTES + i * PAD_LINK_BYTES;
        const flags = pad.getUint32(off, true);
        if ((flags & LINK_OPEN) === 0) continue;
        links.push({
            from: nodeOf(pad.getInt32(off + 4, true)),
            to: nodeOf(pad.getInt32(off + 8, true)),
            oneWay: (flags & LINK_ONE_WAY) !== 0,
        });
    }
    return { nodes, links };
}

export interface XbrVertex extends Vec3 {
    flags: number;
}

const SECTION_INDEX_STRIDE = 176;
const MESH_INFO_BACK_BYTES = 144;
const MESH_INFO_WORDS = 24;
/* Mesh-info word index of each mesh's descriptor: MainMesh, then SecondaryMesh. */
const MESH_BASES = [6, 11] as const;
const VERTEX_BYTES = 16;
const VERTEX_FLAGS_OFFSET = 13;

/** Section ids 1..n-1 that have data, each with its strip vertex lists (one per valid mesh). */
export interface XbrSection {
    id: number;
    meshes: XbrVertex[][];
}

function readMeshVertices(xbr: DataView, vOff: number, nOff: number): XbrVertex[] | undefined {
    if (!(vOff > 0 && nOff > vOff && nOff <= xbr.byteLength)) return undefined;
    const nv = Math.floor((nOff - vOff) / VERTEX_BYTES);
    if (nv < 3 || nOff + nv * VERTEX_BYTES > xbr.byteLength) return undefined;
    const verts: XbrVertex[] = [];
    for (let k = 0; k < nv; k++) {
        const o = vOff + k * VERTEX_BYTES;
        verts.push({
            x: xbr.getFloat32(o, true),
            y: xbr.getFloat32(o + 4, true),
            z: xbr.getFloat32(o + 8, true),
            flags: xbr.getUint8(o + VERTEX_FLAGS_OFFSET),
        });
    }
    return verts;
}

function readSectionMeshes(xbr: DataView, doff: number): XbrVertex[][] {
    const infoOff = doff - MESH_INFO_BACK_BYTES;
    /* "<24I" mesh info is read whole, as in the original. */
    xbr.getUint32(infoOff + (MESH_INFO_WORDS - 1) * 4, true);
    const word = (i: number): number => xbr.getUint32(infoOff + i * 4, true);
    const meshes: XbrVertex[][] = [];
    for (const base of MESH_BASES) {
        const verts = readMeshVertices(xbr, word(base + 1), word(base + 2));
        if (verts) meshes.push(verts);
    }
    return meshes;
}

export function readXbrSections(bytes: Uint8Array): XbrSection[] {
    const xbr = viewOf(bytes);
    /* The "<8I" header is read whole, so a short file fails like struct.unpack_from. */
    xbr.getUint32(7 * 4, true);
    const idxOff = xbr.getUint32(4, true);
    const nSec = Math.floor((xbr.byteLength - idxOff) / SECTION_INDEX_STRIDE);
    const sections: XbrSection[] = [];
    for (let s = 1; s < nSec; s++) {
        const doff = xbr.getUint32(idxOff + s * SECTION_INDEX_STRIDE, true);
        if (doff === 0 || doff < MESH_INFO_BACK_BYTES || doff > xbr.byteLength) continue;
        sections.push({ id: s, meshes: readSectionMeshes(xbr, doff) });
    }
    return sections;
}
