import fs from 'node:fs';
import path from 'node:path';
import {
    AssetOutputSchema,
    GameManifestSchema,
    HintGraphSchema,
    mergeLocalManifest,
    navGraphProblems,
    selectMapLayer,
    signedTriangleArea2D,
    worldToMapPoint,
} from '@gameslate/sdk';
import type { AssetOutput, InputFile, LocalManifest, MapLayer, MapLandmark, NavGraph } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { ts2Extractor } from './assets.js';
import { openPe } from './exe.js';
import { levelFiles } from './map/geometry.js';
import { isP8ck, openP8ck, readPadGraph, readPadRecords } from './map/pak.js';
import { readStoryPickups } from './map/pickups.js';
import { bytesInput } from './fixtures/files.js';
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
        AssetOutputSchema.parse(o);
        if (o.kind === 'location') local.locations[o.id] = o.location;
    }
    return { outputs, local };
}

/* an area's ground is within this of its floor's height, and a pin within as much again of that */
const PIN_ABOVE_M = 3;

/* whether a pin stands in one of a floor's walk areas (rectangles, nav.ts), by the even-odd rule */
const walkable = (graph: NavGraph, { world: [x, y, z] }: MapLandmark): boolean =>
    graph.areas.some(
        a =>
            Math.abs(a.floor - y) <= PIN_ABOVE_M &&
            a.loops.filter(
                ([x0 = NaN, z0 = NaN, , , x1 = NaN, z1 = NaN]) => x >= x0 && x < x1 && z >= z0 && z < z1,
            ).length %
                2 ===
            1,
    );

/* the ways of a level's walk graphs, by where each is crossed: a link's middle is one */
const crossings = (graphs: readonly NavGraph[]): Set<string> =>
    new Set(graphs.flatMap(g => g.links.filter(l => l.kind !== 'drop').map(l => l.a.join())));

/* the middles of the pak's own two-way links, read here, not from the graphs */
function padCrossings(inputs: readonly InputFile[], levelId: number): Set<string> {
    const name = levelFiles(levelId).pad;
    const pak = inputs
        .filter(isP8ck)
        .map(openP8ck)
        .find(k => k.files.has(name));
    if (!pak) throw new Error(`no pak holds ${name}`);
    const { nodes, links } = readPadGraph(pak.read(name));
    const round = (v: number) => Math.round(v * 1000) / 1000;
    return new Set(
        links
            .filter(l => !l.oneWay)
            .map(l => {
                const [a, b] = [nodes[l.from], nodes[l.to]];
                if (!a || !b) throw new Error('a link to no node');
                return [round((a.x + b.x) / 2), round((a.z + b.z) / 2)].join();
            }),
    );
}

/* the map and every pin's way there: the pins the walk graphs don't reach, by floor and id */
function pinsOffTheGraphs(layers: readonly MapLayer[], graphs: Record<string, NavGraph>): string[] {
    return layers.flatMap(l => {
        const graph = graphs[l.id];
        if (!graph) throw new Error(`no walk graph for ${l.id}`);
        return l.landmarks
            .filter(lm => lm.kind !== 'calibration' && !walkable(graph, lm))
            .map(lm => `${l.id}/${lm.id}`);
    });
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

/* building all 10 missions and their walk graphs took 40 s on a loaded machine: room, not a budget */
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

        /* MAP-02: each floor has its walk graph, the floors' links meet, and every pin stands where a
         * route can end but Robot Factory's nodes a console moves into place */
        const graphs = Object.fromEntries(outputs.flatMap(o => (o.kind === 'nav' ? [[o.id, o.graph]] : [])));
        const layers = mapped.map(([, l]) => l.map!.layers);
        expect(Object.keys(graphs).sort()).toEqual(layers.flatMap(ls => ls.map(l => l.id)).sort());
        for (const ls of layers)
            expect(navGraphProblems(Object.fromEntries(ls.map(l => [l.id, graphs[l.id]!])))).toEqual([]);
        for (const m of STORY_MISSIONS) {
            const ls = manifest.locations[m.locationId]!.map!.layers;
            const walked = crossings(ls.map(l => graphs[l.id]!));
            const linked = padCrossings(inputs, m.levelId);
            expect(linked.size, m.locationId).toBeGreaterThan(0);
            expect([...linked].filter(at => !walked.has(at)), m.locationId).toEqual([]);
            const changes = ls.flatMap(l => graphs[l.id]!.links.filter(k => k.toLayer));
            expect(changes.length > 0, `${m.locationId}'s floors joined`).toBe(ls.length > 1);
        }
        expect(pinsOffTheGraphs(layers.flat(), graphs)).toEqual([
            'robot_factory-upper/node_6',
            'robot_factory-upper/node_7',
            'robot_factory-core/node_4',
        ]);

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
});
