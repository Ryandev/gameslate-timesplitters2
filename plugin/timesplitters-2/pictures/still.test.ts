import { describe, expect, it } from 'vitest';
import { board, makeModel } from '../fixtures/model.js';
import type { FixturePart, FixtureStrip } from '../fixtures/model.js';
import { readModel } from './model.js';
import { drawStill } from './still.js';
import type { View } from './still.js';
import type { Rgba } from './texture.js';

const plain = (...rgba: number[]): Rgba => ({ width: 1, height: 1, pixels: Uint8Array.from(rgba) });
/* green, its right half clear */
const HALF: Rgba = { width: 8, height: 8, pixels: Uint8Array.from({ length: 256 }, (_, i) => (((i >> 2) & 7) < 4 ? [0, 255, 0, 255] : [0, 255, 0, 0])[i & 3] ?? 0) };
const TEXTURES = [plain(255, 0, 0, 255), plain(0, 0, 255, 255), HALF, plain(255, 0, 0, 128), plain(0, 255, 0, 128), plain(100, 100, 100, 255)];
const [RED, BLUE, LEAF, GLASS, GREEN, GREY] = [0, 1, 2, 3, 4, 5];
const MOST = { width: 80, height: 60 };

function draw(parts: readonly FixturePart[], view: View = { turn: 0, above: 0 }) {
    const picture = drawStill(readModel(makeModel(TEXTURES.map((_, i) => i), parts)), id => TEXTURES[id] ?? HALF, { view, most: MOST });
    const at = (x: number, y: number) => {
        const p = (Math.floor(y * picture.height) * picture.width + Math.floor(x * picture.width)) * 4;
        return [...picture.pixels.subarray(p, p + 4)];
    };
    return { ...picture, at };
}
const solid = (...strips: FixtureStrip[]): FixturePart => ({ solid: { strips } });
const shown = (pixel: number[]) => pixel.map(v => v > 0);

describe('drawStill (PICTURES-01)', () => {
    it('fills the most a picture may be, by its width or its height, with nothing behind it', () => {
        const wide = draw([solid(board(RED, [0, 4, 0, 1, 0]))]);
        expect([wide.width, wide.height]).toEqual([80, 20]);
        const tall = draw([solid(board(RED, [0, 1, 0, 1, 0])), solid(board(RED, [0, 0.5, 1, 2, 0]))]);
        expect([tall.width, tall.height]).toEqual([30, 60]);
        expect(tall.at(0.25, 0.25)[3]).toBe(255);
        expect(tall.at(0.75, 0.25)).toEqual([0, 0, 0, 0]);
    });

    it('shows the nearer mesh, whichever comes first, and what is behind a texture’s clear part', () => {
        const [near, far] = [solid(board(RED, [0, 1, 0, 1, 1])), solid(board(BLUE, [0, 2, 0, 1, 0]))];
        for (const parts of [[near, far], [far, near]]) {
            const { at } = draw(parts);
            expect(shown(at(0.25, 0.5))).toEqual([true, false, false, true]);
            expect(shown(at(0.75, 0.5))).toEqual([false, false, true, true]);
        }
        const cut = draw([solid(board(LEAF, [0, 1, 0, 1, 1])), solid(board(BLUE, [0, 1, 0, 1, 0]))]);
        expect(shown(cut.at(0.25, 0.5))).toEqual([false, true, false, true]);
        expect(shown(cut.at(0.75, 0.5))).toEqual([false, false, true, true]);
    });

    it('lays what is see-through over what is behind it, farthest first, and none over what is in front', () => {
        const pane = (material: number, z: number): FixturePart => ({ clear: { strips: [board(material, [0, 1, 0, 1, z])] } });
        const over = draw([pane(GLASS, 1), solid(board(BLUE, [0, 0.5, 0, 1, 0]))]);
        const [r = 0, , b = 0, a] = over.at(0.25, 0.5);
        expect([r > 100, b > 100, a]).toEqual([true, true, 255]);
        expect(over.at(0.75, 0.5)[3]).toBe(128);
        for (const parts of [[pane(GLASS, 1), pane(GREEN, 0)], [pane(GREEN, 0), pane(GLASS, 1)]]) {
            const [red = 0, green = 0] = draw(parts).at(0.5, 0.5);
            expect(red).toBeGreaterThan(green);
        }
        expect(draw([pane(GLASS, 0), solid(board(BLUE, [0, 1, 0, 1, 1]))]).at(0.5, 0.5)[0]).toBe(0);
    });

    it('draws a detail on the very surface it lies on', () => {
        const on = draw([{ solid: { strips: [board(BLUE, [0, 1, 0, 1, 0])] }, detail: { strips: [board(GLASS, [0, 1, 0, 1, 0])] } }]);
        expect(on.at(0.5, 0.5)[0]).toBeGreaterThan(100);
    });

    it('lights what faces up more than what faces down, and takes a mesh’s own colours as its light', () => {
        const lit = (corner: { normal?: [number, number, number]; colour?: [number, number, number] }, light: 'normals' | 'colours') => {
            const { corners, ...rest } = board(GREY, [0, 1, 0, 1, 0]);
            return draw([{ solid: { light, strips: [{ ...rest, corners: corners.map(c => ({ ...c, ...corner })) }] } }]).at(0.5, 0.5);
        };
        expect(lit({ normal: [0, 1, 0] }, 'normals')[0]).toBeGreaterThan((lit({ normal: [0, -1, 0] }, 'normals')[0] ?? 0) + 40);
        const [red = 0, green = 0, blue = 0] = lit({ colour: [128, 64, 0] }, 'colours');
        expect(Math.abs(red - 2 * green)).toBeLessThanOrEqual(1);
        expect(blue).toBe(0);
    });

    it('is seen from where it is told, and refuses a model of nothing', () => {
        const turned = draw([solid(board(RED, [0, 1, 0, 1, 0]))], { turn: 60, above: 0 });
        expect(turned.width / turned.height).toBeCloseTo(0.5, 1);
        expect(() => draw([{}])).toThrow('a model with nothing to draw');
    });
});
