/*
 * Rasters over only the pixels that count: everything the painter keeps is in the ground's own box,
 * and every pass after the rasters walks a list of the pixels that hold something. Copied from
 * mabelguide-dreamcast's sonic-adventure/tools/drawn/raster.ts, as two plugin repos share no code but
 * the sdk.
 */

/** The part of a picture that is worked on: pixels `x0` to `x0 + w`, `y0` to `y0 + h`. */
export interface Box {
    readonly x0: number;
    readonly y0: number;
    readonly w: number;
    readonly h: number;
}

/** `row` is where the box's row starts less the box's left edge, so `row + x` is a pixel's index for the picture's own x. */
export type Visit = (row: number, from: number, to: number, w1: number, w2: number, dw1: number, dw2: number) => void;

/** One triangle's pixels whose middles are inside, row by row, with the two shares its second and third corner have. */
export function rows(box: Box, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, visit: Visit): void {
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    const top = y0 < y1 ? (y0 < y2 ? y0 : y2) : y1 < y2 ? y1 : y2;
    const end = y0 > y1 ? (y0 > y2 ? y0 : y2) : y1 > y2 ? y1 : y2;
    const toY = Math.min(box.y0 + box.h - 1, Math.floor(end - 0.5));
    const right0 = box.x0 + box.w - 1;
    for (let y = Math.max(box.y0, Math.ceil(top - 0.5)); y <= toY; y++) {
        const at = y + 0.5;
        let left = Infinity;
        let right = -Infinity;
        if (y0 !== y1 && (y0 < y1 ? at >= y0 && at <= y1 : at >= y1 && at <= y0)) left = right = x0 + ((at - y0) / (y1 - y0)) * (x1 - x0);
        if (y1 !== y2 && (y1 < y2 ? at >= y1 && at <= y2 : at >= y2 && at <= y1)) {
            const x = x1 + ((at - y1) / (y2 - y1)) * (x2 - x1);
            if (x < left) left = x;
            if (x > right) right = x;
        }
        if (y2 !== y0 && (y2 < y0 ? at >= y2 && at <= y0 : at >= y0 && at <= y2)) {
            const x = x2 + ((at - y2) / (y0 - y2)) * (x0 - x2);
            if (x < left) left = x;
            if (x > right) right = x;
        }
        const from = Math.max(box.x0, Math.ceil(left - 0.5));
        const to = Math.min(right0, Math.floor(right - 0.5));
        if (from > to) continue;
        const dx = from + 0.5 - x0;
        visit((y - box.y0) * box.w - box.x0, from, to, (dx * (y2 - y0) - (x2 - x0) * (at - y0)) / area, ((x1 - x0) * (at - y0) - dx * (y1 - y0)) / area, (y2 - y0) / area, (y0 - y1) / area);
    }
}

/** Heights in a box, NaN where there are none (empty when there are none at all), and which pixels have one, in order. */
export interface Heights {
    readonly at: Float32Array;
    readonly on: Int32Array;
}

export interface Corner {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/* two heights this near to being walked on are both walked on, or neither is */
const AS_NEAR = 0.01;

/** The height of some triangles at each pixel: the one with the least `off`, three a triangle, and the highest of those. */
export function heightsOf(tris: ReadonlyArray<readonly [Corner, Corner, Corner]>, off: readonly number[], X: (x: number) => number, Y: (z: number) => number, box: Box): Heights {
    if (!tris.length) return { at: new Float32Array(0), on: new Int32Array(0) };
    const at = new Float32Array(box.w * box.h).fill(NaN);
    const least = new Float32Array(at.length);
    const seen = new Int32Array(at.length);
    let [n, corner] = [0, 0];
    for (const [p, q, r] of tris) {
        const o = off[corner] ?? 0;
        const [oq, or] = [(off[corner + 1] ?? 0) - o, (off[corner + 2] ?? 0) - o];
        corner += 3;
        const [py, dq, dr] = [p.y, q.y - p.y, r.y - p.y];
        rows(box, X(p.x), Y(p.z), X(q.x), Y(q.z), X(r.x), Y(r.z), (row, from, to, w1, w2, d1, d2) => {
            const end = row + to;
            for (let i = row + from; i <= end; i++, w1 += d1, w2 += d2) {
                const y = py + dq * w1 + dr * w2;
                const was = at[i] ?? 0;
                const by = o + oq * w1 + or * w2;
                if (was !== was) seen[n++] = i;
                else {
                    const more = by - (least[i] ?? 0);
                    if (more > AS_NEAR || (more >= -AS_NEAR && y <= was)) continue;
                }
                at[i] = y;
                least[i] = by;
            }
        });
    }
    return { at, on: seen.slice(0, n).sort() };
}
