/*
 * A model's still picture: its triangles seen from in front and a little to one side, lit from
 * above, with nothing behind it, cut to what it draws. Drawn at a few times its size and shrunk,
 * so its edges are smooth; no game data is here. Adapted from our own mabelguide-xbox360
 * (`plugin/sonic-unleashed/tools/still.ts`).
 */
import { guard } from '@mabelguide/sdk';
import type { Mesh, MeshKind, Vec3, Vertex } from './model.js';
import type { Rgba } from './texture.js';

/** Where it's seen from, in degrees: turned to its left, and from above. */
export interface View {
    readonly turn: number;
    readonly above: number;
}

/** The most a picture's sides may be, in pixels. */
export interface Size {
    readonly width: number;
    readonly height: number;
}

/* how many times its size it's drawn at, each way */
const FINER = 2;
/* a texture's pixel more see-through than this isn't there, in a solid mesh */
const CUTOUT_ALPHA = 128;
const DEGREE = Math.PI / 180;

/* the light: from above, in front and to the left, over an even glow */
const LIGHT: Vec3 = [-0.45, 0.68, 0.58];
const EVEN = 0.75;
const DIRECT = 0.8;
/* dark colours are lifted towards the middle, so a black gun shows on the app's navy */
const LIFT = 0.72;
/* how much farther than a surface a detail lying on it may be, of the canvas's height */
const DETAIL_REACH = 0.002;

interface Corner {
    readonly x: number;
    readonly y: number;
    /** towards the viewer */
    readonly z: number;
    readonly light: Vec3;
    readonly u: number;
    readonly v: number;
}

interface Drawn {
    readonly a: Corner;
    readonly b: Corner;
    readonly c: Corner;
    readonly texture: Rgba;
    readonly kind: MeshKind;
}

type See = (p: Vec3) => Vec3;

function seeFrom({ turn, above }: View): See {
    const [c, s] = [Math.cos(turn * DEGREE), Math.sin(turn * DEGREE)];
    const [ca, sa] = [Math.cos(above * DEGREE), Math.sin(above * DEGREE)];
    return ([x, y, z]) => [c * x + s * z, s * sa * x + ca * y - c * sa * z, -s * ca * x + sa * y + c * ca * z];
}

function lightOf({ normal, colour }: Vertex, see: See): Vec3 {
    if (!normal) return colour;
    const [x, y, z] = see(normal);
    const onto = (x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]) / (Math.hypot(x, y, z) || 1);
    const light = EVEN + DIRECT * Math.max(0, onto);
    return [colour[0] * light, colour[1] * light, colour[2] * light];
}

interface Canvas extends Size {
    readonly depth: Float32Array;
    readonly rgba: Uint8Array;
}

/* the pixels a triangle covers, with how near each is and its share of the second and third corners */
function cover({ a, b, c }: Drawn, { width, height }: Canvas, visit: (pixel: number, z: number, b: number, c: number) => void): void {
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(area) < 1e-9) return;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const x1 = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const y1 = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    for (let y = y0; y <= y1; y++) {
        const dy = y + 0.5 - a.y;
        for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - a.x;
            const wb = (dx * (c.y - a.y) - dy * (c.x - a.x)) / area;
            const wc = (dy * (b.x - a.x) - dx * (b.y - a.y)) / area;
            if (wb < 0 || wc < 0 || wb + wc > 1) continue;
            visit(y * width + x, a.z + wb * (b.z - a.z) + wc * (c.z - a.z), wb, wc);
        }
    }
}

/* the texture's four nearest pixels, mixed (a texture repeats past its edges) */
function sample({ width, height, pixels }: Rgba, u: number, v: number, out: Float64Array): void {
    const [x, y] = [u * width - 0.5, v * height - 0.5];
    const [fx, fy] = [Math.floor(x), Math.floor(y)];
    const [sx, sy] = [x - fx, y - fy];
    const [x0, y0] = [((fx % width) + width) % width, ((fy % height) + height) % height];
    const [x1, y1] = [(x0 + 1) % width, (y0 + 1) % height];
    const [p, q, r, s] = [(y0 * width + x0) * 4, (y0 * width + x1) * 4, (y1 * width + x0) * 4, (y1 * width + x1) * 4];
    const [wp, wq, wr, ws] = [(1 - sx) * (1 - sy), sx * (1 - sy), (1 - sx) * sy, sx * sy];
    for (let k = 0; k < 4; k++) out[k] = (pixels[p + k] ?? 0) * wp + (pixels[q + k] ?? 0) * wq + (pixels[r + k] ?? 0) * wr + (pixels[s + k] ?? 0) * ws;
}

/* a triangle's colour where it's `b` of the way to its second corner and `c` to its third, lit */
function colourAt(t: Drawn, b: number, c: number, out: Float64Array): void {
    const between = (p: number, q: number, r: number) => p + b * (q - p) + c * (r - p);
    sample(t.texture, between(t.a.u, t.b.u, t.c.u), between(t.a.v, t.b.v, t.c.v), out);
    for (let k = 0; k < 3; k++) {
        const light = between(t.a.light[k] ?? 1, t.b.light[k] ?? 1, t.c.light[k] ?? 1);
        out[k] = Math.min(255, 255 * ((out[k] ?? 0) / 255) ** LIFT * light);
    }
}

const colour = new Float64Array(4);

function drawSolid(canvas: Canvas, triangles: readonly Drawn[]): void {
    for (const t of triangles)
        cover(t, canvas, (pixel, z, b, c) => {
            if (z <= (canvas.depth[pixel] ?? 0)) return;
            colourAt(t, b, c, colour);
            if ((colour[3] ?? 0) < CUTOUT_ALPHA) return;
            canvas.depth[pixel] = z;
            canvas.rgba.set([colour[0] ?? 0, colour[1] ?? 0, colour[2] ?? 0, 255], pixel * 4);
        });
}

/* the see-through ones, farthest first, over what's behind them */
function drawClear(canvas: Canvas, triangles: readonly Drawn[]): void {
    const depth = (t: Drawn) => t.a.z + t.b.z + t.c.z;
    for (const t of [...triangles].sort((p, q) => depth(p) - depth(q)))
        cover(t, canvas, (pixel, z, b, c) => {
            const reach = t.kind === 'detail' ? DETAIL_REACH * canvas.height : 0;
            if (z + reach <= (canvas.depth[pixel] ?? 0)) return;
            colourAt(t, b, c, colour);
            const at = pixel * 4;
            const under = (canvas.rgba[at + 3] ?? 0) / 255;
            const own = (colour[3] ?? 0) / 255;
            const all = own + under * (1 - own);
            if (all <= 0) return;
            for (let k = 0; k < 3; k++) canvas.rgba[at + k] = ((colour[k] ?? 0) * own + (canvas.rgba[at + k] ?? 0) * under * (1 - own)) / all;
            canvas.rgba[at + 3] = all * 255;
        });
}

/* each FINER x FINER square of pixels to one, a clear one adding nothing but clearness */
function shrink({ width, height, rgba }: Canvas): Rgba {
    const [w, h] = [width / FINER, height / FINER];
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const sum = [0, 0, 0];
            let alpha = 0;
            for (let n = 0; n < FINER * FINER; n++) {
                const at = ((y * FINER + Math.floor(n / FINER)) * width + x * FINER + (n % FINER)) * 4;
                const a = rgba[at + 3] ?? 0;
                alpha += a;
                for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + (rgba[at + k] ?? 0) * a;
            }
            if (alpha === 0) continue;
            pixels.set([...sum.map(v => v / alpha), alpha / (FINER * FINER)], (y * w + x) * 4);
        }
    return { width: w, height: h, pixels };
}

/** The picture of a model, as large as fits `most`, cut to what it draws. */
export function drawStill(meshes: readonly Mesh[], textureOf: (id: number) => Rgba, { view, most }: { view: View; most: Size }): Rgba {
    const see = seeFrom(view);
    const corner = (p: Vertex): Corner => {
        const [x, y, z] = see(p.position);
        return { x, y, z, light: lightOf(p, see), u: p.uv[0], v: p.uv[1] };
    };
    const all = meshes.flatMap(({ kind, triangles }) =>
        triangles.map(({ texture, corners: [a, b, c] }): Drawn => ({ a: corner(a), b: corner(b), c: corner(c), texture: textureOf(texture), kind })),
    );
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const t of all)
        for (const p of [t.a, t.b, t.c]) {
            [left, right] = [Math.min(left, p.x), Math.max(right, p.x)];
            [low, high] = [Math.min(low, p.y), Math.max(high, p.y)];
        }
    guard(right > left && high > low, 'a model with nothing to draw');
    const scale = Math.min(most.width / (right - left), most.height / (high - low)) * FINER;
    const side = (size: number, limit: number) => Math.min(limit, Math.max(1, Math.ceil((size * scale) / FINER))) * FINER;
    const [width, height] = [side(right - left, most.width), side(high - low, most.height)];
    const canvas: Canvas = { width, height, depth: new Float32Array(width * height).fill(-Infinity), rgba: new Uint8Array(width * height * 4) };
    const place = (p: Corner): Corner => ({ ...p, x: (p.x - left) * scale, y: (high - p.y) * scale, z: p.z * scale });
    const placed = all.map(t => ({ ...t, a: place(t.a), b: place(t.b), c: place(t.c) }));
    drawSolid(canvas, placed.filter(t => t.kind === 'solid'));
    drawClear(canvas, placed.filter(t => t.kind !== 'solid'));
    return shrink(canvas);
}
