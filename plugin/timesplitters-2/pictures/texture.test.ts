import { describe, expect, it } from 'vitest';
import { makeTexture } from '../fixtures/model.js';
import { readTexture } from './texture.js';
import type { Rgba } from './texture.js';

const pixel = ({ width, pixels }: Rgba, x: number, y: number) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
const le16 = (v: number) => [v & 255, v >> 8];
const [RED, BLUE] = [0xf800, 0x001f];
/* the first row picks 0, 1, 2, 3 and the rest 0 */
const PICKS = [0b11100100, 0, 0, 0];

describe('readTexture (PICTURES-01)', () => {
    it('reads DXT1: four colours, or three and a clear one where the first end is not the larger', () => {
        const row = (c0: number, c1: number) => {
            const t = readTexture(makeTexture(4, 4, 0, [...le16(c0), ...le16(c1), ...PICKS]), 't');
            return [0, 1, 2, 3].map(x => pixel(t, x, 0));
        };
        expect(row(RED, BLUE)).toEqual([[255, 0, 0, 255], [0, 0, 255, 255], [170, 0, 85, 255], [85, 0, 170, 255]]);
        expect(row(BLUE, RED)).toEqual([[0, 0, 255, 255], [255, 0, 0, 255], [128, 0, 128, 255], [0, 0, 0, 0]]);
    });

    it('reads DXT5: alphas in steps between two ends, either side of the block, its colours always four', () => {
        /* alpha picks: 0, 1, 2 and 7 on the first row, 1 on the ninth pixel */
        const low = 0 | (1 << 3) | (2 << 6) | (7 << 9);
        const block = (a0: number, a1: number) => [a0, a1, low & 255, low >> 8, 0, 1, 0, 0, ...le16(BLUE), ...le16(RED), ...PICKS];
        const eight = readTexture(makeTexture(4, 4, 1, block(210, 0)), 't');
        expect([0, 1, 2, 3].map(x => pixel(eight, x, 0)[3])).toEqual([210, 0, 180, 30]);
        expect(pixel(eight, 0, 2)[3]).toBe(0);
        expect(pixel(eight, 3, 0).slice(0, 3)).toEqual([170, 0, 85]);
        const six = readTexture(makeTexture(4, 4, 1, block(0, 200)), 't');
        expect([0, 1, 2, 3].map(x => pixel(six, x, 0)[3])).toEqual([0, 200, 40, 255]);
    });

    it('lays blocks out row by row, and reads a plain picture as blue, green, red, alpha', () => {
        const solid = (c: number) => [...le16(c), ...le16(0), 0, 0, 0, 0];
        const t = readTexture(makeTexture(8, 8, 0, [RED, BLUE, BLUE, RED].flatMap(solid)), 't');
        expect([pixel(t, 3, 3), pixel(t, 4, 0), pixel(t, 0, 4), pixel(t, 7, 7)].map(p => p[0])).toEqual([255, 0, 0, 255]);
        const plain = readTexture(makeTexture(4, 4, 2, Array.from({ length: 64 }, (_, i) => i)), 't');
        expect(pixel(plain, 1, 0)).toEqual([6, 5, 4, 7]);
    });

    it('refuses another format, a size of part blocks and a file short of its picture', () => {
        expect(() => readTexture(makeTexture(4, 4, 7, []), 'a.xbt')).toThrow('a.xbt: a texture of format 7');
        expect(() => readTexture(makeTexture(6, 4, 0, []), 'a.xbt')).toThrow("a.xbt: 6 x 4 isn't whole 4 x 4 blocks");
        expect(() => readTexture(makeTexture(4, 4, 2, [1, 2]), 'a.xbt')).toThrow('a.xbt: shorter than its 4 x 4');
        expect(() => readTexture(makeTexture(4, 4, 0, [1, 2]), 'a.xbt')).toThrow();
    });
});
