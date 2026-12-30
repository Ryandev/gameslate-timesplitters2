/*
 * A texture as the Story paks hold it (`textures/<n>.xbt`): a 128-byte header (its width and
 * height, how many smaller copies follow, its format), then the picture and its smaller copies.
 * Written from the formats' published descriptions; no game data is here.
 */
import { guard } from '@mabelguide/sdk';

export interface Rgba {
    readonly width: number;
    readonly height: number;
    /** width × height × 4 bytes, row by row */
    readonly pixels: Uint8Array;
}

const HEADER_BYTES = 128;
const FORMAT_AT = 20;
const DXT1 = 0;
const DXT5 = 1;
const BGRA = 2;
const BLOCK = 4;

type Colour = readonly [number, number, number];

/* a 5:6:5 colour to 8 bits a channel */
const rgb565 = (c: number): Colour => [((c >> 11) * 255) / 31, (((c >> 5) & 63) * 255) / 63, ((c & 31) * 255) / 31];

const mix = (p: Colour, q: Colour, share: number): Colour => [
    p[0] + (q[0] - p[0]) * share,
    p[1] + (q[1] - p[1]) * share,
    p[2] + (q[2] - p[2]) * share,
];

/* a block's sixteen colours; a DXT1 block whose first end isn't the larger has three, and a clear one */
function paintColours(view: DataView, at: number, mayClear: boolean, put: (p: number, colour: Colour, clear: boolean) => void): void {
    const [e0, e1] = [view.getUint16(at, true), view.getUint16(at + 2, true)];
    const [c0, c1] = [rgb565(e0), rgb565(e1)];
    const three = mayClear && e0 <= e1;
    const colours: Colour[] = three ? [c0, c1, mix(c0, c1, 1 / 2), [0, 0, 0]] : [c0, c1, mix(c0, c1, 1 / 3), mix(c0, c1, 2 / 3)];
    const picks = view.getUint32(at + 4, true);
    for (let p = 0; p < BLOCK * BLOCK; p++) {
        const pick = (picks >>> (2 * p)) & 3;
        put(p, colours[pick] ?? c0, three && pick === 3);
    }
}

/* a DXT5 block's sixteen alphas: steps between its two ends, picked three bits a pixel */
function blockAlphas(view: DataView, at: number): number[] {
    const [a0, a1] = [view.getUint8(at), view.getUint8(at + 1)];
    const steps = a0 > a1 ? 7 : 5;
    const alphas = [a0, a1];
    for (let i = 1; i < steps; i++) alphas.push(((steps - i) * a0 + i * a1) / steps);
    if (a0 <= a1) alphas.push(0, 255);
    /* two halves of 24 bits, so a shift stays within 32 */
    const half = (from: number) => view.getUint8(from) | (view.getUint8(from + 1) << 8) | (view.getUint8(from + 2) << 16);
    const [low, high] = [half(at + 2), half(at + 5)];
    return Array.from({ length: 16 }, (_, p) => alphas[((p < 8 ? low : high) >> (3 * (p % 8))) & 7] ?? 0);
}

function readBlocks(view: DataView, width: number, height: number, format: number): Uint8Array {
    const pixels = new Uint8Array(width * height * 4);
    const blockBytes = format === DXT1 ? 8 : 16;
    for (let n = 0; n < (width / BLOCK) * (height / BLOCK); n++) {
        const at = HEADER_BYTES + n * blockBytes;
        const [left, top] = [(n % (width / BLOCK)) * BLOCK, Math.floor(n / (width / BLOCK)) * BLOCK];
        const alphas = format === DXT1 ? null : blockAlphas(view, at);
        paintColours(view, at + blockBytes - 8, format === DXT1, (p, colour, clear) => {
            const out = ((top + (p >> 2)) * width + left + (p & 3)) * 4;
            for (let k = 0; k < 3; k++) pixels[out + k] = Math.round(colour[k] ?? 0);
            pixels[out + 3] = alphas ? Math.round(alphas[p] ?? 0) : clear ? 0 : 255;
        });
    }
    return pixels;
}

/** A texture's full-size picture; throws on a format the paks weren't seen to use. */
export function readTexture(bytes: Uint8Array, name: string): Rgba {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [width, height, format] = [view.getUint32(0, true), view.getUint32(4, true), view.getUint32(FORMAT_AT, true)];
    guard(format === DXT1 || format === DXT5 || format === BGRA, `${name}: a texture of format ${format}`);
    guard(width > 0 && height > 0 && width % BLOCK === 0 && height % BLOCK === 0, `${name}: ${width} x ${height} isn't whole 4 x 4 blocks`);
    if (format !== BGRA) return { width, height, pixels: readBlocks(view, width, height, format) };
    const pixels = bytes.slice(HEADER_BYTES, HEADER_BYTES + width * height * 4);
    guard(pixels.length === width * height * 4, `${name}: shorter than its ${width} x ${height}`);
    for (let at = 0; at < pixels.length; at += 4) [pixels[at], pixels[at + 2]] = [pixels[at + 2] ?? 0, pixels[at] ?? 0];
    return { width, height, pixels };
}
