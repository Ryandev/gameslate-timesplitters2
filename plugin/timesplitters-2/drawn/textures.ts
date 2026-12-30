import { guard } from '@mabelguide/sdk';

/*
 * A texture (`textures/<n>.xbt`, the layout in pictures/texture.ts) read only in the smaller size it's
 * shown at: the paks hold each halved down to a pixel, and a map shows most at an eighth of their size.
 */
export interface Texels {
    readonly width: number;
    readonly height: number;
    /** RGBA */
    readonly pixels: Uint8Array;
}

const HEADER_BYTES = 128;
const HALVINGS_AT = 16;
const FORMAT_AT = 20;
const DXT1 = 0;
const DXT5 = 1;
const BGRA = 2;

const blocks = (side: number): number => Math.max(1, Math.ceil(side / 4));
const bytesOf = (format: number, w: number, h: number): number => (format === BGRA ? w * h * 4 : blocks(w) * blocks(h) * (format === DXT1 ? 8 : 16));

/** A texture halved `halvings` times, or as far as its file goes. */
export function readHalved(bytes: Uint8Array, name: string, halvings: number): Texels {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let [width, height] = [view.getUint32(0, true), view.getUint32(4, true)];
    const format = view.getUint32(FORMAT_AT, true);
    guard(format === DXT1 || format === DXT5 || format === BGRA, `${name}: a texture of format ${format}`);
    let at = HEADER_BYTES;
    for (let n = Math.min(halvings, view.getUint32(HALVINGS_AT, true)); n > 0; n--) {
        at += bytesOf(format, width, height);
        width = Math.max(1, width >> 1);
        height = Math.max(1, height >> 1);
    }
    guard(at + bytesOf(format, width, height) <= bytes.length, `${name}: shorter than its ${width} x ${height}`);
    const pixels = new Uint8Array(width * height * 4);
    if (format === BGRA) {
        for (let o = 0; o < pixels.length; o += 4) {
            pixels[o] = bytes[at + o + 2] ?? 0;
            pixels[o + 1] = bytes[at + o + 1] ?? 0;
            pixels[o + 2] = bytes[at + o] ?? 0;
            pixels[o + 3] = bytes[at + o + 3] ?? 0;
        }
    } else unpackBlocks(view, at, format === DXT5, { width, height, pixels });
    return { width, height, pixels };
}

/* the block's four colours, red, green, blue and solid each */
const palette = new Uint8Array(16);
const alphas = new Uint8Array(16);

function readPalette(view: DataView, at: number, mayClear: boolean): void {
    const [e0, e1] = [view.getUint16(at, true), view.getUint16(at + 2, true)];
    const three = mayClear && e0 <= e1;
    for (let k = 0; k < 3; k++) {
        const [shift, most] = k === 0 ? [11, 31] : k === 1 ? [5, 63] : [0, 31];
        const [a, b] = [(((e0 >> shift) & most) * 255) / most, (((e1 >> shift) & most) * 255) / most];
        palette[k] = a;
        palette[4 + k] = b;
        palette[8 + k] = three ? (a + b) / 2 : (2 * a + b) / 3;
        palette[12 + k] = three ? 0 : (a + 2 * b) / 3;
    }
    palette[3] = palette[7] = palette[11] = 255;
    palette[15] = three ? 0 : 255;
}

function readAlphas(view: DataView, at: number): void {
    const [a0, a1] = [view.getUint8(at), view.getUint8(at + 1)];
    const steps = a0 > a1 ? 7 : 5;
    const of = (pick: number): number => {
        if (pick < 2) return pick ? a1 : a0;
        if (pick <= steps) return ((steps + 1 - pick) * a0 + (pick - 1) * a1) / steps;
        return pick === 6 ? 0 : 255;
    };
    for (let half = 0; half < 2; half++) {
        const from = at + 2 + half * 3;
        const picks = view.getUint8(from) | (view.getUint8(from + 1) << 8) | (view.getUint8(from + 2) << 16);
        for (let p = 0; p < 8; p++) alphas[half * 8 + p] = of((picks >> (3 * p)) & 7);
    }
}

function unpackBlocks(view: DataView, from: number, withAlpha: boolean, { width, height, pixels }: Texels): void {
    let at = from;
    for (let top = 0; top < height; top += 4) {
        for (let left = 0; left < width; left += 4) {
            if (withAlpha) {
                readAlphas(view, at);
                at += 8;
            }
            readPalette(view, at, !withAlpha);
            const picks = view.getUint32(at + 4, true);
            at += 8;
            for (let p = 0; p < 16; p++) {
                const [x, y] = [left + (p & 3), top + (p >> 2)];
                if (x >= width || y >= height) continue;
                const [o, c] = [(y * width + x) * 4, ((picks >>> (2 * p)) & 3) * 4];
                pixels[o] = palette[c] ?? 0;
                pixels[o + 1] = palette[c + 1] ?? 0;
                pixels[o + 2] = palette[c + 2] ?? 0;
                pixels[o + 3] = withAlpha ? (alphas[p] ?? 0) : (palette[c + 3] ?? 0);
            }
        }
    }
}

/** A level's textures, each size read once. */
export class Textures {
    private readonly files = new Map<number, Uint8Array>();
    private readonly sizes = new Map<string, Texels>();
    constructor(private readonly read: (id: number) => Uint8Array) {}

    private file(id: number): Uint8Array {
        const known = this.files.get(id);
        if (known) return known;
        const bytes = this.read(id);
        this.files.set(id, bytes);
        return bytes;
    }

    /** How many texels the texture holds at its full size. */
    texels(id: number): number {
        const bytes = this.file(id);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return view.getUint32(0, true) * view.getUint32(4, true);
    }

    at(id: number, halvings: number): Texels {
        const key = `${id}/${halvings}`;
        const known = this.sizes.get(key);
        if (known) return known;
        const size = readHalved(this.file(id), `texture ${id}`, halvings);
        this.sizes.set(key, size);
        return size;
    }
}
