/*
 * A character's or weapon's model as the Story paks hold it (`ob/chrs/*.xbr`, `ob/guns/*.xbr`):
 * its materials, then its parts, each with up to three meshes (solid, details laid over them, and
 * see-through). The layout was read off the player's own files, against the level files' (pak.ts);
 * no game data is here.
 *
 *   +0x00  offset of the materials: 16 bytes each, the texture's number first, -1 ending them
 *   +0x04  offset of the footer: how many parts there are; their records end where it starts
 *   a part's record (156 bytes)
 *     +0x14  each mesh's strips: [material, strip, first corner, corners, 2] of u16, 0xffff ending
 *     +0x24  each mesh's five offsets, 20 bytes a mesh: header, places, pictures' places, colours,
 *            normals
 *     +0x90  each mesh's lists, one a strip: where its corners are (0 when it's drawn with the
 *            strip before), then how many (three a triangle)
 */
import { guard } from '@mabelguide/sdk';

const MATERIAL_BYTES = 16;
const NO_MATERIAL = 0xffffffff;
const PART_BYTES = 156;
const STRIPS_AT = 0x14;
const OFFSETS_AT = 0x24;
const OFFSETS_STRIDE = 20;
const LISTS_AT = 0x90;
const LIST_BYTES = 8;
const STRIP_BYTES = 10;
/* a strip of no material: a marker the game hangs things on (a gun's muzzle), never drawn */
const UNDRAWN = 0xffff;
const STRIPS_END = 0xffff;
const STRIP_END_MARK_AT = 8;
const PLACE_BYTES = 16;
const UV_BYTES = 12;
const COLOUR_BYTES = 4;
const NORMAL_BYTES = 16;
/* a colour's middle value draws its texture as it is, as the console's modulation does */
const COLOUR_ONE = 128;

export type Vec3 = readonly [number, number, number];
export const MESH_KINDS = ['solid', 'detail', 'clear'] as const;
export type MeshKind = (typeof MESH_KINDS)[number];

export interface Vertex {
    readonly position: Vec3;
    /** null in a mesh that carries its light as colours */
    readonly normal: Vec3 | null;
    /** its light: 1 is its texture's own colour */
    readonly colour: Vec3;
    readonly uv: readonly [number, number];
}

export interface Triangle {
    /** the number of its texture, `textures/<nnnn>.xbt` */
    readonly texture: number;
    readonly corners: readonly [Vertex, Vertex, Vertex];
}

export interface Mesh {
    readonly kind: MeshKind;
    readonly triangles: readonly Triangle[];
}

function readTextures(view: DataView): number[] {
    const textures: number[] = [];
    for (let at = view.getUint32(0, true); ; at += MATERIAL_BYTES) {
        const id = view.getUint32(at, true);
        if (id === NO_MATERIAL) return textures;
        textures.push(id);
    }
}

interface Strip {
    readonly texture: number | null;
    /** the corner after its last */
    readonly end: number;
}

function readStrips(view: DataView, from: number, textures: readonly number[]): Strip[] {
    const strips: Strip[] = [];
    for (let at = from; view.getUint16(at + STRIP_END_MARK_AT, true) !== STRIPS_END; at += STRIP_BYTES) {
        const material = view.getUint16(at, true);
        const texture = material === UNDRAWN ? null : textures[material];
        guard(texture !== undefined, `a strip of material ${material} of ${textures.length}`);
        strips.push({ texture, end: view.getUint16(at + 4, true) + view.getUint16(at + 6, true) });
    }
    return strips;
}

const readVec3 = (view: DataView, at: number): Vec3 => [
    view.getFloat32(at, true),
    view.getFloat32(at + 4, true),
    view.getFloat32(at + 8, true),
];

const readColour = (view: DataView, at: number): Vec3 => [
    view.getUint8(at) / COLOUR_ONE,
    view.getUint8(at + 1) / COLOUR_ONE,
    view.getUint8(at + 2) / COLOUR_ONE,
];

function readVertices(view: DataView, offsetsAt: number, count: number): Vertex[] {
    const [places, uvs, colours, normals] = [4, 8, 12, 16].map(at => view.getUint32(offsetsAt + at, true));
    guard(places !== undefined && uvs !== undefined && places > 0 && uvs > 0, 'a mesh with no corners');
    return Array.from({ length: count }, (_, i) => ({
        position: readVec3(view, places + i * PLACE_BYTES),
        uv: [view.getFloat32(uvs + i * UV_BYTES, true), view.getFloat32(uvs + i * UV_BYTES + 4, true)],
        colour: colours ? readColour(view, colours + i * COLOUR_BYTES) : [1, 1, 1],
        normal: normals ? readVec3(view, normals + i * NORMAL_BYTES) : null,
    }));
}

/* a strip's triangles, its list's corners three by three; a strip drawn with the one before has none */
function readTriangles(view: DataView, listAt: number, texture: number, vertices: readonly Vertex[]): Triangle[] {
    const [from, count] = [view.getUint32(listAt, true), view.getUint32(listAt + 4, true)];
    if (from === 0) return [];
    guard(count % 3 === 0, `a list of ${count} corners isn't whole triangles`);
    return Array.from({ length: count / 3 }, (_, i) => {
        const [a, b, c] = [0, 2, 4].map(at => vertices[view.getUint16(from + i * 6 + at, true)]);
        guard(a !== undefined && b !== undefined && c !== undefined, `a triangle past the ${vertices.length} corners`);
        return { texture, corners: [a, b, c] };
    });
}

interface MeshPlace {
    readonly record: number;
    readonly which: number;
    readonly kind: MeshKind;
}

function readMesh(view: DataView, { record, which, kind }: MeshPlace, textures: readonly number[]): Mesh | null {
    const stripsAt = view.getUint32(record + STRIPS_AT + which * 4, true);
    const listsAt = view.getUint32(record + LISTS_AT + which * 4, true);
    if (stripsAt === 0 || listsAt === 0) return null;
    const strips = readStrips(view, stripsAt, textures);
    const count = strips.reduce((most, s) => Math.max(most, s.end), 0);
    const vertices = readVertices(view, record + OFFSETS_AT + which * OFFSETS_STRIDE, count);
    const triangles = strips.flatMap(({ texture }, n) =>
        texture === null ? [] : readTriangles(view, listsAt + n * LIST_BYTES, texture, vertices),
    );
    return { kind, triangles };
}

/** A model's meshes, part by part; its corners already stand where they belong. */
export function readModel(bytes: Uint8Array): Mesh[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const footer = view.getUint32(4, true);
    const parts = view.getUint32(footer, true);
    guard(parts * PART_BYTES < footer, `${parts} parts don't fit before the footer`);
    const textures = readTextures(view);
    return Array.from({ length: parts }, (_, i) => footer - (parts - i) * PART_BYTES).flatMap(record =>
        MESH_KINDS.flatMap((kind, which) => readMesh(view, { record, which, kind }, textures) ?? []),
    );
}
