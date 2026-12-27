import { expect, it } from 'vitest';
import type { Triangle3 } from '../map/surface.js';
import type { Spot } from '../map/reach.js';
import type { Surface } from './faces.js';
import { paintFloor } from './painter.js';
import { Textures } from './textures.js';

/* a 4 x 4 uncompressed texture of one colour, as the paks hold one */
function plainTexture([r, g, b, a]: readonly number[]): Uint8Array {
    const bytes = new Uint8Array(128 + 64);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 4, true);
    view.setUint32(4, 4, true);
    view.setUint32(20, 2, true);
    for (let o = 128; o < bytes.length; o += 4) bytes.set([b!, g!, r!, a!], o);
    return bytes;
}

type Corner = readonly [number, number, number];
const square = (x0: number, x1: number, y: number): Corner[][] => [
    [[x0, y, 0], [x0, y, 10], [x1, y, 0]],
    [[x1, y, 0], [x0, y, 10], [x1, y, 10]],
];
const ground = (corners: Corner[][]): Triangle3[] => corners.map(([a, b, c]) => [a!, b!, c!].map(([x, y, z]) => ({ x, y, z })) as unknown as Triangle3);
const face = (corners: Corner[][], texture: number, order = 0, share = 1): Surface => ({
    corners: Float32Array.from(corners.flat().flatMap(([x, y, z]) => [x, y, z, 1, 1, 1, share, x / 10, z / 10])),
    texture,
    clampU: false,
    clampV: false,
    order,
});

const RED = [120, 0, 0, 255];
const BLUE = [0, 0, 120, 255];
const textures = () => new Textures(id => plainTexture(id === 0 ? RED : BLUE));
const frame = { proj: { scale: 1, tx: 5, ty: 5 }, size: 1, width: 40, height: 20 };
const paint = (list: Triangle3[], from: number, faces: Surface[], spots: Spot[] = []) => {
    const { pixels, stats, groundAt } = paintFloor(frame, { id: 'main', ground: list, from, to: 10, spots }, faces, textures());
    return { stats, groundAt, at: (x: number, y: number) => [...pixels.subarray((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)] };
};

it('MAP-08: paints a face where the outline has its ground, and nothing past it', () => {
    const { at, stats } = paint(ground([...square(0, 10, 0), ...square(20, 30, 0)]), 0, [face(square(0, 30, 0), 0)]);
    const [r, g, b, a] = at(10, 10);
    expect(r).toBeGreaterThan(100);
    expect([g, b, a]).toEqual([0, 0, 255]);
    /* between its two pieces */
    expect(at(20, 10)).toEqual([0, 0, 0, 0]);
    expect(stats.painted).toBe(stats.ground);
});

it('MAP-09: cuts a roof away and lays a detail over its floor', () => {
    const roofed = paint(ground(square(0, 10, 0)), 0, [face(square(0, 10, 0), 0), face(square(0, 10, 4), 1)]);
    expect(roofed.at(10, 10)[2]).toBe(0);
    const rug = paint(ground(square(0, 10, 0)), 0, [face(square(0, 10, 0), 0), face(square(0, 10, 0), 1, 1)]);
    expect(rug.at(10, 10)[0]).toBe(0);
    expect(rug.at(10, 10)[2]).toBeGreaterThan(100);
});

it('MAP-09: paints the floor people walk on, not the roof or hill over it, whichever comes first', () => {
    const [floor, roof] = [square(0, 10, 0), square(0, 10, 4)];
    const faces = [face(floor, 0), face(roof, 1)];
    const inside: Spot[] = [{ x: 5, y: 0, z: 5, at: 1 }];
    for (const both of [[...floor, ...roof], [...roof, ...floor]]) {
        const { at, groundAt } = paint(ground(both), 0, faces, inside);
        expect(at(10, 10)[0]).toBeGreaterThan(100);
        expect(at(10, 10)[2]).toBe(0);
        expect(groundAt(5, 5)).toBeCloseTo(0);
        /* a bridge: walked on over a path that is */
        const bridge = paint(ground(both), 0, faces, [...inside, { x: 5, y: 4, z: 5, at: 5 }]);
        expect(bridge.at(10, 10)[2]).toBeGreaterThan(100);
        expect(bridge.groundAt(5, 5)).toBeCloseTo(4);
    }
    expect(paint(ground(floor), 0, faces, inside).groundAt(12, 5)).toBeNull();
});

it('MAP-09: draws ground under the floor darker, and ground no face lies on plain', () => {
    const { at } = paint(ground([...square(0, 10, 0), ...square(10, 20, -20), ...square(20, 30, 0)]), 0, [
        face([...square(0, 10, 0), ...square(10, 20, -20)], 0),
    ]);
    expect(at(20, 10)[0]).toBeLessThan((at(10, 10)[0] ?? 0) / 2);
    const [r, g, b, a] = at(30, 10);
    expect(r === g && g === b && a === 255).toBe(true);
});
