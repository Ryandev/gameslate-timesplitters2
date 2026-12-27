import type { Projection } from '../map/projection.js';
import { walkedGround } from '../map/reach.js';
import type { FloorSpan, Spot } from '../map/reach.js';
import type { Triangle3 } from '../map/surface.js';
import { PER_CORNER } from './faces.js';
import type { Surface } from './faces.js';
import { heightsOf, rows } from './raster.js';
import type { Box, Heights } from './raster.js';
import type { Textures } from './textures.js';

/*
 * One floor of a level from straight above, in its outline's frame to the pixel, no line painted. The
 * height of the floor's ground at each pixel first, where several lie over each other the one people
 * walk on, then the game's faces that lie on it. Nothing is
 * painted where the outline has no ground. Written for the sandbox, an interpreter: nothing is made
 * per pixel. Lengths are metres.
 */

/* how far off its ground a face is still that ground: a rug, a decal, a puddle */
const OVER = 0.35;
const UNDER = 0.1;
/* water and glass lie higher */
const CLEAR_OVER = 1.2;
/* a solid texture's holes (a grate, leaves) show what's under them */
const SOLID = 128;
const HARDLY = 0.03;
/* a detail at the same height goes over what it's laid on */
const SAME = 0.05;
/* ground under the floor's own heights gets darker with depth, down to this at so many metres: a slope or a pit runs on through */
const DEEPEST = 0.4;
const DEEP = 8;
/* ground the level's file draws nothing on */
const PLAIN = 96;

export interface Floor extends FloorSpan {
    /** all the ground its outline shows */
    readonly ground: readonly Triangle3[];
    /** where the level's people walk */
    readonly spots: readonly Spot[];
}

export interface Picture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
    /** the height of the ground painted at a place, null where there is none */
    readonly groundAt: (x: number, z: number) => number | null;
    readonly stats: { ground: number; painted: number; mean: number };
}

export interface Frame {
    readonly proj: Projection;
    /** the picture's pixels a drawing unit */
    readonly size: number;
    readonly width: number;
    readonly height: number;
}

interface Work {
    readonly box: Box;
    readonly X: (x: number) => number;
    readonly Y: (z: number) => number;
    readonly ground: Float32Array;
    readonly depth: Float32Array;
    readonly pixels: Uint8Array;
}

function boxOf(list: readonly Triangle3[], X: Work['X'], Y: Work['Y'], w: number, h: number): Box {
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (const t of list)
        for (const p of t) {
            const [x, y] = [X(p.x), Y(p.z)];
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
        }
    const [left, top] = [Math.max(0, Math.floor(x0) - 1), Math.max(0, Math.floor(y0) - 1)];
    return { x0: left, y0: top, w: Math.max(1, Math.min(w, Math.ceil(x1) + 1) - left), h: Math.max(1, Math.min(h, Math.ceil(y1) + 1) - top) };
}

const at = (list: Float32Array, i: number): number => list[i] ?? 0;

function paintSurface({ box, X, Y, ground, depth, pixels }: Work, surface: Surface, textures: Textures): void {
    const { corners: c, clampU, clampV, order } = surface;
    const texels = textures.texels(surface.texture);
    const over = order === 2 ? CLEAR_OVER : OVER;
    for (let t = 0; t < c.length; t += 3 * PER_CORNER) {
        const [p, q] = [t + PER_CORNER, t + 2 * PER_CORNER];
        const [x0, y0, x1, y1, x2, y2] = [X(at(c, t)), Y(at(c, t + 2)), X(at(c, p)), Y(at(c, p + 2)), X(at(c, q)), Y(at(c, q + 2))];
        const h0 = at(c, t + 1);
        const [h1, h2] = [at(c, p + 1) - h0, at(c, q + 1) - h0];
        const [r0, g0, b0, a0] = [at(c, t + 3), at(c, t + 4), at(c, t + 5), at(c, t + 6)];
        const [r1, g1, b1, a1] = [at(c, p + 3) - r0, at(c, p + 4) - g0, at(c, p + 5) - b0, at(c, p + 6) - a0];
        const [r2, g2, b2, a2] = [at(c, q + 3) - r0, at(c, q + 4) - g0, at(c, q + 5) - b0, at(c, q + 6) - a0];
        /* halved until a texel is about a pixel */
        const page = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0));
        if (page === 0) continue;
        const shown = Math.abs((at(c, p + 7) - at(c, t + 7)) * (at(c, q + 8) - at(c, t + 8)) - (at(c, q + 7) - at(c, t + 7)) * (at(c, p + 8) - at(c, t + 8)));
        const fineness = Math.log2(Math.max(1e-9, (shown * texels) / page)) / 2;
        const { width, height, pixels: source } = textures.at(surface.texture, Math.max(0, Math.round(fineness)));
        const [u0, v0] = [at(c, t + 7) * width, at(c, t + 8) * height];
        const [u1, v1, u2, v2] = [at(c, p + 7) * width - u0, at(c, p + 8) * height - v0, at(c, q + 7) * width - u0, at(c, q + 8) * height - v0];
        rows(box, x0, y0, x1, y1, x2, y2, (row, from, to, w1, w2, d1, d2) => {
            const end = row + to;
            for (let i = row + from; i <= end; i++, w1 += d1, w2 += d2) {
                const y = h0 + h1 * w1 + h2 * w2;
                const g = ground[i] ?? 0;
                /* no ground is NaN, which is in no range */
                if (!(y >= g - UNDER && y <= g + over) || y < (depth[i] ?? 0) - (order ? SAME : 0)) continue;
                let u = Math.floor(u0 + u1 * w1 + u2 * w2);
                let v = Math.floor(v0 + v1 * w1 + v2 * w2);
                u = clampU ? (u < 0 ? 0 : u >= width ? width - 1 : u) : u & (width - 1);
                v = clampV ? (v < 0 ? 0 : v >= height ? height - 1 : v) : v & (height - 1);
                const e = (v * width + u) * 4;
                const solid = source[e + 3] ?? 0;
                const o = i * 4;
                let share = 1;
                if (order === 0) {
                    if (solid < SOLID) continue;
                } else {
                    share = (solid / 255) * (a0 + a1 * w1 + a2 * w2);
                    /* snow is a detail with nothing under it */
                    const bare = !pixels[o + 3];
                    if (share < HARDLY && !(bare && order === 1)) continue;
                    if (share > 1 || bare) share = 1;
                }
                const red = (source[e] ?? 0) * (r0 + r1 * w1 + r2 * w2);
                const green = (source[e + 1] ?? 0) * (g0 + g1 * w1 + g2 * w2);
                const blue = (source[e + 2] ?? 0) * (b0 + b1 * w1 + b2 * w2);
                /* no further than its strongest channel can go, so it keeps its hue */
                const most = red > green ? (red > blue ? red : blue) : green > blue ? green : blue;
                const by = most > 255 ? (share * 255) / most : share;
                pixels[o] = (pixels[o] ?? 0) * (1 - share) + red * by;
                pixels[o + 1] = (pixels[o + 1] ?? 0) * (1 - share) + green * by;
                pixels[o + 2] = (pixels[o + 2] ?? 0) * (1 - share) + blue * by;
                pixels[o + 3] = 255;
                if (y > (depth[i] ?? 0)) depth[i] = y;
            }
        });
    }
}

/* ground the faces miss by a pixel at their edges takes the colour beside it */
function closeSeams(on: Int32Array, w: number, pixels: Uint8Array): void {
    const seams: number[] = [];
    for (const i of on) {
        if (pixels[i * 4 + 3]) continue;
        const from = pixels[i * 4 - 1] ? i - 1 : pixels[i * 4 + 7] ? i + 1 : pixels[(i - w) * 4 + 3] ? i - w : pixels[(i + w) * 4 + 3] ? i + w : -1;
        if (from >= 0) seams.push(i, from);
    }
    for (let k = 0; k < seams.length; k += 2) pixels.copyWithin((seams[k] ?? 0) * 4, (seams[k + 1] ?? 0) * 4, (seams[k + 1] ?? 0) * 4 + 4);
}

/* how light a floor's own ground is on the whole once it's raised, and the most the curve bends for that */
const WANTED = 105;
const BEND = 0.5;
/* near-black stays black: an unlit hole isn't ground */
const BLACK = 4;
const DARK = 20;

/** What each level is multiplied by, one curve for the whole floor: a dark one is raised, a light one left alone. */
function raised(mean: number): Float32Array {
    const bend = mean < WANTED ? Math.max(BEND, Math.log(WANTED / 255) / Math.log(Math.max(1, mean) / 255)) : 1;
    return Float32Array.from({ length: 256 }, (_, level) => {
        if (level <= BLACK) return 1;
        const by = (255 * (level / 255) ** bend) / level;
        return 1 + (by - 1) * Math.min(1, (level - BLACK) / (DARK - BLACK));
    });
}

/* where bright ground is held back, so pins read on snow */
const KNEE = 140;
const PAST_KNEE = 0.45;

const lightOf = (pixels: Uint8Array, o: number): number => (pixels[o] ?? 0) * 0.3 + (pixels[o + 1] ?? 0) * 0.59 + (pixels[o + 2] ?? 0) * 0.11;

function finish(ground: Heights, from: number, pixels: Uint8Array): Picture['stats'] {
    let [painted, own, sum] = [0, 0, 0];
    for (const i of ground.on) {
        if (!pixels[i * 4 + 3]) continue;
        painted++;
        if ((ground.at[i] ?? 0) < from) continue;
        own++;
        sum += lightOf(pixels, i * 4);
    }
    const mean = sum / Math.max(1, own);
    const curve = raised(mean);
    for (const i of ground.on) {
        const o = i * 4;
        if (!pixels[o + 3]) {
            pixels[o] = pixels[o + 1] = pixels[o + 2] = PLAIN;
            pixels[o + 3] = 255;
        }
        const [r, g, b] = [pixels[o] ?? 0, pixels[o + 1] ?? 0, pixels[o + 2] ?? 0];
        const deep = (from - (ground.at[i] ?? 0)) / DEEP;
        const below = deep <= 0 ? 1 : deep >= 1 ? DEEPEST : 1 - (1 - DEEPEST) * deep;
        const lift = Math.min(curve[Math.floor(lightOf(pixels, o))] ?? 1, 255 / Math.max(1, r, g, b));
        const lit = lift * Math.max(r, g, b);
        const by = lift * below * (lit > KNEE ? (KNEE + (lit - KNEE) * PAST_KNEE) / lit : 1);
        pixels[o] = r * by;
        pixels[o + 1] = g * by;
        pixels[o + 2] = b * by;
    }
    return { ground: ground.on.length, painted, mean };
}

/** One floor's picture: its frame's drawing at `size` pixels a unit. */
export function paintFloor({ proj, size, width, height }: Frame, floor: Floor, surfaces: readonly Surface[], textures: Textures): Picture {
    const X = (x: number): number => (proj.scale * x + proj.tx) * size;
    const Y = (z: number): number => (proj.scale * z + proj.ty) * size;
    const box = boxOf(floor.ground, X, Y, width, height);
    const walked = walkedGround(floor.ground, floor.spots, floor);
    const ground = heightsOf(walked.pieces, walked.off, X, Y, box);
    const work: Work = { box, X, Y, ground: ground.at, depth: new Float32Array(box.w * box.h).fill(-Infinity), pixels: new Uint8Array(box.w * box.h * 4) };
    for (const order of [0, 1, 2]) for (const s of surfaces) if (s.order === order) paintSurface(work, s, textures);
    closeSeams(ground.on, box.w, work.pixels);
    const stats = finish(ground, floor.from, work.pixels);
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < box.h; y++) pixels.set(work.pixels.subarray(y * box.w * 4, (y + 1) * box.w * 4), ((y + box.y0) * width + box.x0) * 4);
    const groundAt = (x: number, z: number): number | null => {
        const [px, py] = [Math.floor(X(x)) - box.x0, Math.floor(Y(z)) - box.y0];
        const y = px < 0 || py < 0 || px >= box.w || py >= box.h ? NaN : (ground.at[py * box.w + px] ?? NaN);
        return Number.isNaN(y) ? null : y;
    };
    return { width, height, pixels, stats, groundAt };
}
