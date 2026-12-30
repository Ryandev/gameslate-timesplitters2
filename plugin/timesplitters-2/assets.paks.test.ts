import fs from 'node:fs';
import path from 'node:path';
import {
    decodeHeights,
    GameManifestSchema,
    HintGraphSchema,
    isValidAssetOutput,
    mergeLocalManifest,
    selectMapLayer,
    signedTriangleArea2D,
    worldToMapPoint,
} from '@mabelguide/sdk';
import type { AssetOutput, InputFile, LocalManifest, MapLayer, MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { ts2Extractor } from './assets.js';
import { openPe } from './exe.js';
import { paintLevel } from './drawn/level.js';
import { levelGround, levelMap } from './map/floorplan.js';
import { extractStoryLevelGeometry, levelFiles, stripTriangles } from './map/geometry.js';
import { isP8ck, openP8ck, readPadNodes, readPadRecords, readXbrSections } from './map/pak.js';
import type { Vec3 } from './map/pak.js';
import { groundBelow, groundLookup } from './map/surface.js';
import type { Triangle3 } from './map/surface.js';
import { readStoryPickups } from './map/pickups.js';
import { readStoryPins } from './map/pins.js';
import { bytesInput } from './fixtures/files.js';
import { ITEM_MODELS, PERSON_MODELS } from './pictures/subjects.js';
import { STORY_MISSIONS } from './stages.js';

/*
 * The extractor over the player's own Story paks and exe (TS2_PAKS_DIR and TS2_EXE, in the
 * environment or .env.local): every mission builds, and the maps merged over the committed
 * registry entry line up. Skipped where they aren't available, since nothing derived from them is
 * committed.
 */
const PAKS_DIR = findLocalEnv('TS2_PAKS_DIR');
const EXE = findLocalEnv('TS2_EXE');
const REGISTRY_DIR = path.resolve(__dirname, '../registry/games/timesplitters-2');
const LOCAL_BASE = '/local-assets/timesplitters-2';

const readInputs = (dir: string, exe: string) => [
    ...fs.readdirSync(dir).map(n => bytesInput(n, new Uint8Array(fs.readFileSync(path.join(dir, n))))),
    bytesInput('Bin64/TimeSplitters2.exe', new Uint8Array(fs.readFileSync(exe))),
];

/* what the reader returns for each mission, from the pak holding its pad file */
function pickupIdsRead(inputs: readonly InputFile[]): Map<string, string[]> {
    const pe = inputs.map(openPe).find(p => p !== null);
    if (!pe) throw new Error('no exe among the inputs');
    const paks = inputs.filter(isP8ck).map(openP8ck);
    return new Map(
        STORY_MISSIONS.map(m => {
            const name = levelFiles(m.levelId).pad;
            const pak = paks.find(p => p.files.has(name));
            if (!pak) throw new Error(`no pak holds ${name}`);
            return [m.locationId, readStoryPickups(pe, m.levelId, readPadRecords(pak.read(name))).map(p => p.id)];
        }),
    );
}

function buildAll(inputs: readonly InputFile[]): { outputs: AssetOutput[]; local: LocalManifest } {
    const extractor = ts2Extractor();
    const list = extractor.listAssets(inputs, 'folder');
    expect(list.notes).toEqual([]);
    const outputs = list.assets.flatMap(a => extractor.buildAsset(a.id, inputs));
    const local: LocalManifest = { schemaVersion: 1, locations: {} };
    for (const o of outputs) {
        expect(isValidAssetOutput(o), `${o.kind} ${o.id}`).toBe(true);
        if (o.kind === 'location') local.locations[o.id] = o.location;
    }
    return { outputs, local };
}

const point = (lm: MapLandmark) => ({ x: lm.world[0], y: lm.world[1], z: lm.world[2], headingDeg: 0 });

function expectCalibrated(layer: MapLayer, viewBox: readonly [number, number]): void {
    const [vbW, vbH] = viewBox;
    expect(layer.headingOffsetDeg).toBe(180);
    expect(layer.headingSign).toBe(-1);
    expect(layer.landmarks.length, `Landmarks <3 on ${layer.id}`).toBeGreaterThanOrEqual(3);
    for (const lm of layer.landmarks) {
        const p = worldToMapPoint(layer, point(lm));
        expect(p.u).toBeGreaterThan(15);
        expect(p.u).toBeLessThan(vbW - 15);
        expect(p.v).toBeGreaterThan(15);
        expect(p.v).toBeLessThan(vbH - 15);
    }
    const [l0, l1, l2] = [layer.landmarks[0]!, layer.landmarks[1]!, layer.landmarks[2]!];
    const wArea = signedTriangleArea2D(
        { x: l0.world[0], y: l0.world[2] },
        { x: l1.world[0], y: l1.world[2] },
        { x: l2.world[0], y: l2.world[2] },
    );
    const [uv0, uv1, uv2] = [l0, l1, l2].map(lm => worldToMapPoint(layer, point(lm)));
    const sArea = signedTriangleArea2D(
        { x: uv0!.u, y: uv0!.v },
        { x: uv1!.u, y: uv1!.v },
        { x: uv2!.u, y: uv2!.v },
    );
    expect(Math.abs(sArea), `Collinear landmarks on ${layer.id}`).toBeGreaterThan(200);
    expect(Math.sign(sArea), `Mirrored orientation on ${layer.id}`).toBe(Math.sign(wArea));
}

/* building all 10 missions from the paks took 98 s on a loaded laptop (2026-12-23): room, not a budget */
const WHOLE_BUILD_TIMEOUT_MS = 300_000;

describe.skipIf(!PAKS_DIR || !EXE)(
    'TimeSplitters 2 maps from the Story paks and exe (needs TS2_PAKS_DIR and TS2_EXE)',
    () => {
    it('builds all 10 Story missions into multi-floor maps merged over the registry', () => {
        const inputs = readInputs(PAKS_DIR ?? '', EXE ?? '');
        const { outputs, local } = buildAll(inputs);
        const pickupsRead = pickupIdsRead(inputs);
        const committed = GameManifestSchema.parse(
            JSON.parse(fs.readFileSync(path.join(REGISTRY_DIR, 'manifest.json'), 'utf8')),
        );
        const manifest = GameManifestSchema.parse(mergeLocalManifest(committed, local, LOCAL_BASE));
        const floorplans = new Set(
            outputs.filter(o => o.kind === 'floorplan').map(o => `${LOCAL_BASE}/maps/${o.id}.svg`),
        );

        /* PICTURES-01, PICTURES-02: each model is in the paks, and draws */
        expect(outputs.filter(o => o.kind === 'image' && o.purpose === 'icon').map(o => o.id)).toEqual([...Object.keys(ITEM_MODELS), ...Object.keys(PERSON_MODELS)]);

        /* MAP-08: every floor's outline has its picture */
        const ids = (kind: 'floorplan' | 'image') => outputs.filter(o => o.kind === kind && (o.kind !== 'image' || o.purpose === 'map')).map(o => o.id).sort();
        expect(ids('image')).toEqual(ids('floorplan'));

        for (const o of outputs) {
            if (o.kind !== 'floorplan') continue;
            const heights = o.drawing.heights;
            if (!heights || typeof heights.data === 'number') throw new Error(`no heights for ${o.id}`);
            const { triangles, walls } = decodeHeights(heights.data);
            expect(triangles.length, `ground of ${o.id}`).toBeGreaterThan(0);
            expect(walls.length, `walls of ${o.id}`).toBeGreaterThan(0);
        }

        const mapped = Object.entries(manifest.locations).filter(([, l]) => Boolean(l.map));
        expect(mapped.map(([id]) => id).sort()).toEqual(STORY_MISSIONS.map(m => m.locationId).sort());
        for (const [locId, loc] of mapped) {
            /* the exe's labels over the registry's numbered objectives, the ids and rules kept */
            const unlabelled = (objs: typeof loc.objectives) => objs?.map(({ label: _, ...rest }) => rest);
            expect(unlabelled(loc.objectives)).toEqual(unlabelled(committed.locations[locId]?.objectives));
            for (const o of loc.objectives ?? []) expect(o.label).not.toMatch(/^Objective \d+$/);
            for (const layer of loc.map!.layers) {
                expect(floorplans.has(layer.svg), `Missing ${layer.svg}`).toBe(true);
                expectCalibrated(layer, loc.map!.viewBox);
            }
            const nonCalib = loc.map!.layers.flatMap(l =>
                l.landmarks.filter(lm => lm.kind !== 'calibration'),
            );
            expect(nonCalib.length, `Expected real objective/exit pins on TS2:${locId}`).toBeGreaterThanOrEqual(3);
            expect(nonCalib.some(lm => lm.kind === 'objective' && Boolean(lm.requiresObjective))).toBe(true);
            /* every Story level places weapon and armour pickups, each in its category */
            const pickups = nonCalib.filter(lm => lm.id.startsWith('pickup_'));
            expect(pickups.some(lm => lm.category === 'weapons'), `weapons on TS2:${locId}`).toBe(true);
            expect(pickups.some(lm => lm.category === 'armour'), `armour on TS2:${locId}`).toBe(true);
            for (const lm of pickups) expect(['weapons', 'ammo', 'armour']).toContain(lm.category);
            /* every pickup the reader finds lands on one of the level's floors */
            expect(pickups.map(lm => lm.id).sort()).toEqual([...(pickupsRead.get(locId) ?? [])].sort());
        }

        // Multi-floor room-first switching on 1990 Siberia (Dam Crest vs Underground Bio-Lab)
        const sibMap = manifest.locations.siberia!.map!;
        const upperRoom = sibMap.layers.find(l => l.id === 'siberia-upper')!.rooms[0];
        const lowerRoom = sibMap.layers.find(l => l.id === 'siberia-lower')!.rooms[0];
        expect(
            selectMapLayer(sibMap, { x: 80, y: 35, z: 0, headingDeg: 0, roomId: upperRoom }, null, 1000)
                .layerId,
        ).toBe('siberia-upper');
        expect(
            selectMapLayer(sibMap, { x: 20, y: -25, z: 10, headingDeg: 0, roomId: lowerRoom }, null, 2000)
                .layerId,
        ).toBe('siberia-lower');

        // 100% mapped-location hint coverage
        const hints = HintGraphSchema.parse(
            JSON.parse(fs.readFileSync(path.join(REGISTRY_DIR, 'hints.json'), 'utf8')),
        );
        const coveredLocs = new Set(hints.hints.flatMap(h => h.locationIds));
        for (const [lid] of mapped) {
            expect(coveredLocs.has(lid), `Mapped TS2 location ${lid} has 0 hints`).toBe(true);
        }
    }, WHOLE_BUILD_TIMEOUT_MS);

    it('MAP-08, MAP-09, MAP-10, MAP-11: paints every floor of every map, on its outline\'s ground and nowhere else, under its pins and where it is walked', () => {
        const inputs = readInputs(PAKS_DIR ?? '', EXE ?? '');
        const pe = inputs.map(openPe).find(p => p !== null);
        if (!pe) throw new Error('no exe among the inputs');
        const paks = inputs.filter(isP8ck).map(openP8ck);
        const bare: string[] = [];
        const covered: string[] = [];
        for (const m of STORY_MISSIONS) {
            const pak = paks.find(p => p.files.has(levelFiles(m.levelId).xbr));
            if (!pak) throw new Error(`no pak holds ${m.name}`);
            const pins = readStoryPins(pe, m.levelId);
            const geom = extractStoryLevelGeometry(pak, m.levelId, pins);
            const { proj, floors } = levelGround(m.levelId, geom);
            const pad = pak.read(levelFiles(m.levelId).pad);
            const { layers } = levelMap(m.levelId, geom, pins, readStoryPickups(pe, m.levelId, readPadRecords(pad))).map;
            const nodes = readPadNodes(pad);
            const below = groundBelow([...geom.rooms.values()].flatMap(r => r.ground));
            for (const [n, { id, picture }] of paintLevel(pak, m.levelId, pins).entries()) {
                /* MAP-11: painted ground under each pin, or within 2 m of it, and under the places the level's people walk */
                const painted = ([x, , z]: readonly [number, number, number]) =>
                    [0, 1, 2].some(r => Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).some(turn => {
                        const [px, py] = [(x + r * Math.cos(turn)) * proj.scale + proj.tx, (z + r * Math.sin(turn)) * proj.scale + proj.ty].map(v => Math.floor(v * 2));
                        return (picture.pixels[(py! * picture.width + px!) * 4 + 3] ?? 0) > 0;
                    }));
                const { landmarks } = layers.find(l => l.id === id)!;
                bare.push(...landmarks.filter(lm => lm.kind !== 'calibration' && !painted(lm.world)).map(lm => `${id} ${lm.id}`));
                const { from, to } = floors[n]!;
                const own = nodes.filter(p => p.y >= from && p.y < to);
                expect(own.filter(p => painted([p.x, p.y, p.z])).length / own.length, `${id} walked`).toBeGreaterThan(0.95);

                /* MAP-09, MAP-11: and it's the ground they stand on, or another that is walked on over it */
                const here = geom.spots.filter(s => (s.floor === undefined ? s.at >= from && s.at < to : s.floor === id));
                const shown = ({ x, y, z }: Vec3) => {
                    const near = [0, 1, 2].flatMap(r => Array.from({ length: r ? 16 : 1 }, (_, i) => (i * Math.PI) / 8).map(turn => picture.groundAt(x + r * Math.cos(turn), z + r * Math.sin(turn)))).filter(g => g !== null);
                    const walkedAt = (g: number) => here.some(s => Math.abs(s.y - g) < 1.5 && Math.hypot(s.x - x, s.z - z) <= 6);
                    return near.length === 0 || near.some(g => Math.abs(g - y) <= 1.5) || walkedAt(near[0]!);
                };
                covered.push(...here.filter(s => s.y !== s.at && !shown(s)).map(s => `${id} ${s.pin ? 'pin' : 'node'}`));
                covered.push(...landmarks.filter(lm => lm.kind !== 'calibration').flatMap(({ id: pin, world: [x, y, z] }) => {
                    const own = below.pin({ x, y, z });
                    return own === y || shown({ x, y: own, z }) ? [] : [`${id} ${pin}`];
                }));

                expect(picture.stats.painted / picture.stats.ground, id).toBeGreaterThan(0.99);
                const heightsAt = groundLookup(floors[n]!.ground);
                const world = (px: number, t: number) => ((px + 0.5) / 2 - t) / proj.scale;
                let past = 0;
                /* a sample; a pixel's middle on an edge may fall either way */
                for (let i = 0; i < picture.width * picture.height; i += 97) {
                    if (picture.pixels[i * 4 + 3] === 0) continue;
                    const [x, z] = [world(i % picture.width, proj.tx), world(Math.floor(i / picture.width), proj.ty)];
                    if (![[0, 0], [0.001, 0], [-0.001, 0], [0, 0.001], [0, -0.001]].some(([dx, dz]) => heightsAt(x + dx!, z + dz!).length > 0)) past++;
                }
                expect(past, id).toBe(0);
            }
        }
        /* it hangs over a gap the level has no ground in */
        expect(bare).toEqual(['robot_factory-core node_4']);
        expect(covered).toEqual([]);
    }, WHOLE_BUILD_TIMEOUT_MS);

    it('MAP-05: the strips are wound so that the ground under the pathing nodes faces up', () => {
        const paks = readInputs(PAKS_DIR ?? '', EXE ?? '').filter(isP8ck).map(openP8ck);
        for (const m of STORY_MISSIONS) {
            const { xbr, pad } = levelFiles(m.levelId);
            const pak = paks.find(p => p.files.has(xbr) && p.files.has(pad));
            if (!pak) throw new Error(`no pak holds ${xbr}`);
            const tris = readXbrSections(pak.read(xbr)).flatMap(s => s.meshes.flatMap(stripTriangles));
            const turn = ([a, b, c]: Triangle3) => (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
            const [up, down] = [groundLookup(tris.filter(t => turn(t) > 0)), groundLookup(tris.filter(t => turn(t) < 0))];
            const nodes = readPadNodes(pak.read(pad));
            const over = (at: typeof up, n: (typeof nodes)[number]) => at(n.x, n.z).some(y => Math.abs(n.y - y) < 0.3);
            const only = (a: typeof up, b: typeof up) => nodes.filter(n => over(a, n) && !over(b, n)).length;
            expect(only(up, down), m.name).toBeGreaterThan(5 * only(down, up));
        }
    }, WHOLE_BUILD_TIMEOUT_MS);
});
