/* Hand-made models and textures laid out as the Story paks' own (pictures/model.ts, texture.ts). */
import type { MeshKind } from '../pictures/model.js';
import { concat } from './files.js';

export interface FixtureCorner {
    at: readonly [number, number, number];
    uv?: readonly [number, number];
    normal?: readonly [number, number, number];
    colour?: readonly [number, number, number];
}

export interface FixtureStrip {
    /** which of the model's textures; 0xffff: none, a marker */
    material: number;
    corners: readonly FixtureCorner[];
    /** its triangles' corners, numbered over the whole mesh; none: drawn with the strip before */
    list?: readonly number[];
}

export interface FixtureMesh {
    strips: readonly FixtureStrip[];
    /** its light: normals, or colours */
    light?: 'normals' | 'colours';
}

export type FixturePart = Partial<Record<MeshKind, FixtureMesh>>;

const KINDS = ['solid', 'detail', 'clear'] as const;
const PART_BYTES = 156;

function bytesOf(size: number, write: (v: DataView) => void): Uint8Array {
    const out = new Uint8Array(size);
    write(new DataView(out.buffer));
    return out;
}

const floats = (rows: ReadonlyArray<readonly number[]>): Uint8Array =>
    bytesOf(rows.flat().length * 4, v => rows.flat().forEach((x, i) => v.setFloat32(i * 4, x, true)));

const shorts = (values: readonly number[]): Uint8Array =>
    /* padded to whole words */
    bytesOf(Math.ceil(values.length / 2) * 4, v => values.forEach((x, i) => v.setUint16(i * 2, x, true)));

/** A model file of these parts, over these texture numbers. */
export function makeModel(textures: readonly number[], parts: readonly FixturePart[]): Uint8Array {
    const chunks: Uint8Array[] = [];
    let size = 8;
    const put = (bytes: Uint8Array): number => {
        const at = size;
        chunks.push(bytes);
        size += bytes.length;
        return at;
    };
    const materialsAt = put(
        bytesOf((textures.length + 1) * 16, v => [...textures, 0xffffffff].forEach((id, i) => v.setUint32(i * 16, id, true))),
    );
    const records = parts.map(part =>
        bytesOf(PART_BYTES, record =>
            KINDS.forEach((kind, which) => {
                const mesh = part[kind];
                if (!mesh) return;
                const corners = mesh.strips.flatMap(s => s.corners);
                let first = 0;
                const strips = mesh.strips.flatMap(({ material, corners: own }, i) => {
                    const row = [material, i, first, own.length, 2];
                    first += own.length;
                    return row;
                });
                record.setUint32(0x14 + which * 4, put(shorts([...strips, 0, 0, 0, 0, 0xffff])), true);
                const offsets = 0x24 + which * 20;
                record.setUint32(offsets + 4, put(floats(corners.map(c => [...c.at, 1]))), true);
                record.setUint32(offsets + 8, put(floats(corners.map(c => [...(c.uv ?? [0, 0]), 1]))), true);
                if (mesh.light === 'colours')
                    record.setUint32(offsets + 12, put(Uint8Array.from(corners.flatMap(c => [...(c.colour ?? [128, 128, 128]), 128]))), true);
                else record.setUint32(offsets + 16, put(floats(corners.map(c => [...(c.normal ?? [0, 0, 1]), 1]))), true);
                const lists = mesh.strips.map(({ list }) => (list ? { at: put(shorts(list)), count: list.length } : { at: 0, count: 0 }));
                record.setUint32(0x90 + which * 4, put(bytesOf(lists.length * 8, v => lists.forEach(({ at, count }, i) => {
                    v.setUint32(i * 8, at, true);
                    v.setUint32(i * 8 + 4, count, true);
                }))), true);
            }),
        ),
    );
    for (const record of records) put(record);
    const footerAt = put(bytesOf(48, v => v.setUint32(0, parts.length, true)));
    return concat([bytesOf(8, v => {
        v.setUint32(0, materialsAt, true);
        v.setUint32(4, footerAt, true);
    }), ...chunks]);
}

/** An upright rectangle facing the viewer, its texture across it once. */
export function board(material: number, [x0, x1, y0, y1, z]: readonly [number, number, number, number, number]): FixtureStrip {
    const corner = (x: number, y: number, u: number, v: number): FixtureCorner => ({ at: [x, y, z], uv: [u, v] });
    return { material, corners: [corner(x0, y0, 0, 1), corner(x1, y0, 1, 1), corner(x0, y1, 0, 0), corner(x1, y1, 1, 0)], list: [0, 1, 2, 2, 1, 3] };
}

/** A texture file: its header, then `data` in the format (0 DXT1, 1 DXT5, 2 blue-green-red-alpha). */
export function makeTexture(width: number, height: number, format: number, data: readonly number[]): Uint8Array {
    const header = bytesOf(128, v => [width, height, width, height, 0, format, 0xffffffff].forEach((x, i) => v.setUint32(i * 4, x, true)));
    return concat([header, Uint8Array.from(data)]);
}

/** A 4 x 4 texture of one colour. */
export const plainTexture = (r: number, g: number, b: number, a = 255): Uint8Array =>
    makeTexture(4, 4, 2, Array.from({ length: 16 }, () => [b, g, r, a]).flat());
