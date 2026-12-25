import { expect, it } from 'vitest';
import { readTexture } from '../pictures/texture.js';
import { readHalved } from './textures.js';

/* an 8 x 8 texture and its 4 x 4 half, every block of other bytes than the last */
function texture(format: 0 | 1): Uint8Array {
    const block = format === 0 ? 8 : 16;
    const bytes = Uint8Array.from({ length: 128 + 5 * block }, (_, i) => (i * 73 + (i >> 3) * 29) & 255);
    const view = new DataView(bytes.buffer);
    for (const [at, value] of [[0, 8], [4, 8], [16, 1], [20, format]] as const) view.setUint32(at, value, true);
    return bytes;
}

it.each([0, 1] as const)('reads format %i as the pictures do, and its half straight from the file', format => {
    const bytes = texture(format);
    const slow = readTexture(bytes, 't').pixels;
    const quick = readHalved(bytes, 't', 0).pixels;
    /* the two may round a mixed colour differently, by one */
    expect(Math.max(...quick.map((v, i) => Math.abs(v - slow[i]!)))).toBeLessThanOrEqual(1);
    const block = format === 0 ? 8 : 16;
    const half = new Uint8Array(128 + block);
    half.set(bytes.subarray(0, 128));
    half.set(bytes.subarray(128 + 4 * block), 128);
    new DataView(half.buffer).setUint32(0, 4, true);
    new DataView(half.buffer).setUint32(4, 4, true);
    expect(readHalved(bytes, 't', 1)).toEqual({ ...readHalved(half, 't', 0), width: 4, height: 4 });
    expect(() => readHalved(bytes.subarray(0, 130), 't', 0)).toThrow('shorter');
});
