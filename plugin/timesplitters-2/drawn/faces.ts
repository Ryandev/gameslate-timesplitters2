import type { P8ck } from '../map/pak.js';

/*
 * A level's faces as the game draws them, for the painter. A section of a level file is laid out as a
 * part of a model is (pictures/model.ts), its record ending where the section's data starts. Read
 * here into flat lists: model.ts makes an object a corner, too slow in the sandbox for a whole level.
 */
export interface Surface {
    /** x, y, z, red, green, blue, share, u, v: PER_CORNER numbers a corner, three corners a triangle */
    readonly corners: Float32Array;
    readonly texture: number;
    /** the picture's edge goes on past it instead of repeating */
    readonly clampU: boolean;
    readonly clampV: boolean;
    /** 0 solid, 1 a detail laid over it, 2 see-through */
    readonly order: number;
}
export const PER_CORNER = 9;

const SECTION_STRIDE = 176;
const RECORD_BYTES = 156;
const STRIPS_AT = 0x14;
const OFFSETS_AT = 0x24;
const OFFSETS_STRIDE = 20;
const LISTS_AT = 0x90;
const STRIP_BYTES = 10;
const LIST_BYTES = 8;
const ENDING = 0xffff;
const MATERIAL_BYTES = 16;
const MESHES = 3;
/* a corner's light: this draws the texture as it is, twice this twice as bright */
const LIGHT_ONE = 128;
/* a corner's share of what's under it that it hides */
const WHOLE = 127;
/* the light's square root: these levels are lit for a dark room, and raising the finished picture
 * instead shows bands where its darkest levels lie far apart */
const LIGHT_BEND = 0.5;
/* and what a corner with no light at all still shows: the picture is of ground only, so nothing black is a gap */
const LEAST_LIGHT = 0.12;

/** The faces of a level that face up. */
export function levelSurfaces(xbr: Uint8Array): Surface[] {
    const view = new DataView(xbr.buffer, xbr.byteOffset, xbr.byteLength);
    const materials = view.getUint32(0, true);
    const index = view.getUint32(4, true);
    const out: Surface[] = [];
    for (let at = index + SECTION_STRIDE; at + SECTION_STRIDE <= view.byteLength; at += SECTION_STRIDE) {
        const data = view.getUint32(at, true);
        if (data < RECORD_BYTES || data > view.byteLength) continue;
        for (let mesh = 0; mesh < MESHES; mesh++) meshSurfaces(view, data - RECORD_BYTES, mesh, materials, out);
    }
    return out;
}

function meshSurfaces(view: DataView, record: number, mesh: number, materials: number, out: Surface[]): void {
    const strips = view.getUint32(record + STRIPS_AT + mesh * 4, true);
    const lists = view.getUint32(record + LISTS_AT + mesh * 4, true);
    if (strips === 0 || lists === 0) return;
    for (let n = 0; view.getUint16(strips + n * STRIP_BYTES + 8, true) !== ENDING; n++) {
        const material = view.getUint16(strips + n * STRIP_BYTES, true);
        const from = view.getUint32(lists + n * LIST_BYTES, true);
        if (material === ENDING || from === 0) continue;
        const corners = facingUp(view, record + OFFSETS_AT + mesh * OFFSETS_STRIDE, from, view.getUint32(lists + n * LIST_BYTES + 4, true));
        if (corners.length === 0) continue;
        const m = materials + material * MATERIAL_BYTES;
        out.push({
            corners,
            texture: view.getUint32(m, true),
            clampU: view.getUint32(m + 4, true) !== 0,
            clampV: view.getUint32(m + 8, true) !== 0,
            order: mesh,
        });
    }
}

/* a list's triangles that face up, lit */
function facingUp(view: DataView, offsets: number, from: number, count: number): Float32Array {
    const places = view.getUint32(offsets + 4, true);
    const uvs = view.getUint32(offsets + 8, true);
    const colours = view.getUint32(offsets + 12, true);
    const kept: number[] = [];
    const put = (corner: number): void => {
        const p = places + corner * 16;
        const c = colours + corner * 4;
        const t = uvs + corner * 12;
        const [r, g, b] = [view.getUint8(c), view.getUint8(c + 1), view.getUint8(c + 2)];
        const light = Math.max(1, 0.3 * r + 0.59 * g + 0.11 * b) / LIGHT_ONE;
        const by = light ** LIGHT_BEND / light / LIGHT_ONE;
        kept.push(view.getFloat32(p, true), view.getFloat32(p + 4, true), view.getFloat32(p + 8, true));
        kept.push(LEAST_LIGHT + r * by, LEAST_LIGHT + g * by, LEAST_LIGHT + b * by, view.getUint8(c + 3) / WHOLE);
        kept.push(view.getFloat32(t, true), view.getFloat32(t + 4, true));
    };
    for (let i = 0; i < count; i += 3) {
        const [a, b, c] = [view.getUint16(from + i * 2, true), view.getUint16(from + i * 2 + 2, true), view.getUint16(from + i * 2 + 4, true)];
        const [pa, pb, pc] = [places + a * 16, places + b * 16, places + c * 16];
        const [ax, az] = [view.getFloat32(pa, true), view.getFloat32(pa + 8, true)];
        const [bx, bz] = [view.getFloat32(pb, true) - ax, view.getFloat32(pb + 8, true) - az];
        const [cx, cz] = [view.getFloat32(pc, true) - ax, view.getFloat32(pc + 8, true) - az];
        /* the height of its normal */
        if (bz * cx - bx * cz <= 0) continue;
        put(a);
        put(b);
        put(c);
    }
    return Float32Array.from(kept);
}

/** The textures of the level's own pak, by number. */
export const textureFile = (pak: P8ck, id: number): Uint8Array => pak.read(`textures/${String(id).padStart(4, '0')}.xbt`);
