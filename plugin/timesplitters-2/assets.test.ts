import fs from 'node:fs';
import path from 'node:path';
import { decodeHeights, GameManifestSchema, isValidAssetOutput, LocationMetaSchema, mergeLocalAssets } from '@mabelguide/sdk';
import type { AssetOutput, FloorplanDrawingOutput, InputFile } from '@mabelguide/sdk';
import { currentLocationFirst } from '@mabelguide/sdk/assets-core';
import { describe, expect, it } from 'vitest';
import assets from '../assets.js';
import { NO_EXE_NOTE, NO_PAKS_NOTE, ts2Extractor } from './assets.js';
import { farLists, makeTs2Exe } from './fixtures/exe.js';
import { bytesInput, latin1, makePak } from './fixtures/files.js';
import { makeLevelPak, makeXbr } from './fixtures/level.js';
import type { Section } from './fixtures/level.js';
import { TS2_LEVEL_IDS } from './ids.js';
import { STORY_MISSIONS } from './stages.js';

const SIBERIA = 35;
/*
 * Siberia's floors by height (stages.ts): main -3..24 m, upper 24..90 m. Sections 1 and 2 are on
 * the main floor, 3 on the upper one; 4 has no floor and 5 lies outside the pathing nodes, so
 * neither is drawn and both join the floor nearest Y = 0.
 */
const SECTIONS: readonly Section[] = [
    { xz: [0, -10, 10, 10], y: 0 },
    { xz: [20, 0, 30, 10], y: 1 },
    { xz: [0, 20, 10, 30], y: 30 },
    null,
    { xz: [500, 500, 510, 510], y: 0 },
];
const NODES = [
    [0, 0, -10],
    [30, 30, 30],
    /* one on each of sections 2 and 3: ground no node stands on is scenery (MAP-05) */
    [25, 1, 5],
    [5, 30, 25],
] as const;

const siberiaPak = (name = 'l_35_ST.pak'): InputFile =>
    bytesInput(name, makeLevelPak(SIBERIA, SECTIONS, NODES));

/* The exe with Siberia's Comms Dish (props[19]) on the main floor and every other entry far away. */
const ts2Exe = (name = 'Bin64/TimeSplitters2.exe', buildId?: string): InputFile =>
    bytesInput(
        name,
        makeTs2Exe(
            levelId =>
                levelId === SIBERIA
                    ? {
                          ...farLists({ props: { 19: [4.3, 9, -8.8] } }),
                          /* a Silenced Pistol (game weapon 1) on the first pathing node, every difficulty */
                          loadout: [1],
                          pickups: [{ flags: 0x380, kind: 2, index: 0, pad: 1000 }],
                      }
                    : farLists(),
            buildId,
        ),
    );

function locationOf(outputs: AssetOutput[]) {
    const loc = outputs.find(o => o.kind === 'location');
    if (loc?.kind !== 'location') throw new Error('no location output');
    return loc;
}

function drawingOf(outputs: AssetOutput[], id: string): FloorplanDrawingOutput {
    const plan = outputs.find(o => o.kind === 'floorplan' && o.id === id);
    if (plan?.kind !== 'floorplan') throw new Error(`no floorplan ${id}`);
    return plan.drawing;
}

/* A path's corners as "u,v" strings, in drawing order. */
const corners = (d: string): string[] => d.replace(/^M|Z$/g, '').split('L');

describe('ts2Extractor.listAssets', () => {
    it("offers each Story mission, a map where its level is in a pak, and notes the paks it can't find", () => {
        const list = ts2Extractor().listAssets(
            [
                siberiaPak(),
                ts2Exe(),
                bytesInput('readme.txt', latin1('P8CK but not a pak')),
                bytesInput('lsao_cached.pak', latin1('PK\u0003\u0004encrypted')),
            ],
            'folder',
        );
        /* and a picture of the one map there is a pak for */
        expect(list.assets).toHaveLength(STORY_MISSIONS.length + 1);
        expect(list.assets.at(-1)).toEqual({ id: 'drawn.siberia', label: 'Oblask Dam, Siberia map picture', locations: ['siberia'] });
        expect(list.assets).toContainEqual({ id: 'siberia', label: 'Oblask Dam, Siberia map', locations: ['siberia'] });
        expect(list.assets).toContainEqual({ id: 'chicago', label: 'Downtown Chicago objectives', locations: ['chicago'] });
        expect(list.notes).toHaveLength(STORY_MISSIONS.length - 1);
        expect(list.notes).toContain(
            "Downtown Chicago: no pak holds level 20 (its Story pak is l_20_ST.pak), so it gets its objectives' labels but no map.",
        );
    });

    it('offers no map from a pak that has the geometry but not the pathing nodes', () => {
        const xbrOnly = makePak([['bg/level35/level35.xbr', makeXbr(SECTIONS)]]);
        const list = ts2Extractor().listAssets([bytesInput('l_35_ST.pak', xbrOnly), ts2Exe()], 'files');
        expect(list.notes).toEqual([NO_PAKS_NOTE]);
        expect(list.assets).toContainEqual({ id: 'siberia', label: 'Oblask Dam, Siberia objectives', locations: ['siberia'] });
    });

    it("MISSIONS-02: offers every mission's objectives from the exe alone, saying where the paks come from", () => {
        const list = ts2Extractor().listAssets([ts2Exe()], 'folder');
        expect(list.notes).toEqual([NO_PAKS_NOTE]);
        expect(list.assets).toEqual(
            STORY_MISSIONS.map(m => ({ id: m.locationId, label: `${m.name} objectives`, locations: [m.locationId] })),
        );
    });

    it('asks for the exe when the paks are there but no exe of the TS2 Redux build is', () => {
        const other = ts2Exe('Bin64/TimeSplitters2.exe', '00112233445566778899aabbccddeeff');
        const notExe = bytesInput('TimeSplitters2.bin', makeTs2Exe(() => farLists()));
        for (const inputs of [[siberiaPak()], [siberiaPak(), other], [siberiaPak(), notExe]]) {
            expect(ts2Extractor().listAssets(inputs, 'folder')).toEqual({
                assets: [],
                notes: [NO_EXE_NOTE],
            });
        }
        expect(ts2Extractor().listAssets([siberiaPak(), ts2Exe('game.EXE')], 'files').assets).toContainEqual(
            { id: 'siberia', label: 'Oblask Dam, Siberia map', locations: ['siberia'] },
        );
    });

    it('says where the paks and the exe come from when neither is among the files', () => {
        expect(ts2Extractor().listAssets([], 'folder')).toEqual({
            assets: [],
            notes: [NO_PAKS_NOTE, NO_EXE_NOTE],
        });
    });

    it('MAP-07: each part names its own mission, so the core builds the one being played first', () => {
        const extractor = assets.extractors.get('timesplitters-2')?.();
        if (!extractor) throw new Error('no extractor for timesplitters-2');
        const parts = extractor.listAssets([siberiaPak(), ts2Exe()], 'folder').assets;
        for (const { levelId, locationId } of STORY_MISSIONS) {
            /* the id the live state gives the level */
            expect(TS2_LEVEL_IDS[levelId]).toBe(locationId);
            expect(parts.filter(p => p.locations?.includes(locationId)).map(p => p.id)).toEqual([
                locationId,
                /* only Siberia's pak is here */
                ...(locationId === 'siberia' ? ['drawn.siberia'] : []),
            ]);
            expect(currentLocationFirst(parts, locationId)[0]?.id).toBe(locationId);
        }
    });

    it('refuses two paks holding the same level, naming both', () => {
        expect(() =>
            ts2Extractor().listAssets([siberiaPak('a.pak'), siberiaPak('b.PAK')], 'files'),
        ).toThrow('level 35 is in more than one pak (a.pak, b.PAK)');
    });
});

describe('ts2Extractor.buildAsset', () => {
    const outputs = ts2Extractor().buildAsset('siberia', [siberiaPak(), ts2Exe()]);

    it('returns outputs the core accepts: one floorplan per floor and the location naming them', () => {
        for (const o of outputs) expect(isValidAssetOutput(o)).toBe(true);
        expect(outputs.map(o => `${o.kind}:${o.id}`)).toEqual([
            'floorplan:siberia-upper',
            'floorplan:siberia-main',
            'location:siberia',
        ]);
        const { location } = locationOf(outputs);
        expect(LocationMetaSchema.parse(location)).toEqual(location);
        expect(location.map?.layers.map(l => l.svg)).toEqual([
            'maps/siberia-upper.svg',
            'maps/siberia-main.svg',
        ]);
    });

    it("MISSIONS-01: carries the mission name and its objectives, labelled from the exe with the registry's rules", () => {
        const { location } = locationOf(outputs);
        expect(location.name).toBe('Oblask Dam, Siberia');
        expect(location.act).toBe('1990 · Mission 1');
        const siberia = STORY_MISSIONS.find(m => m.levelId === SIBERIA);
        expect(location.objectives).toEqual(
            siberia?.objectives.map((o, i) => ({ ...o, label: `Test objective ${i + 1} of level 35` })),
        );
        expect(location.objectives?.[3]).toEqual({
            id: 'obj_3',
            label: 'Test objective 4 of level 35',
            minDifficulty: 'normal',
        });
    });

    it('MISSIONS-02: builds a mission whose pak is missing as its labelled objectives alone, with no map', () => {
        const out = ts2Extractor().buildAsset('chicago', [siberiaPak(), ts2Exe()]);
        for (const o of out) expect(isValidAssetOutput(o)).toBe(true);
        expect(out.map(o => `${o.kind}:${o.id}`)).toEqual(['location:chicago']);
        const { location } = locationOf(out);
        expect(location).not.toHaveProperty('map');
        expect(location.objectives?.map(o => o.label)).toHaveLength(11);
        expect(location.objectives?.[5]).toEqual({
            id: 'obj_5',
            label: 'Test objective 6 of level 20',
            difficulties: [],
        });
    });

    it('MISSIONS-01: merged over the committed registry, the labels replace the numbered ones and the rules stand', () => {
        const registry = GameManifestSchema.parse(
            JSON.parse(
                fs.readFileSync(path.resolve(__dirname, '../registry/games/timesplitters-2/manifest.json'), 'utf8'),
            ),
        );
        const { location } = locationOf(ts2Extractor().buildAsset('chicago', [ts2Exe()]));
        const merged = mergeLocalAssets(registry, { schemaVersion: 1, locations: { chicago: location } }, '/local');
        expect(merged.conflicts).toEqual([]);
        expect(merged.staleObjectives).toEqual([]);
        const before = registry.locations['chicago']?.objectives ?? [];
        const after = merged.manifest.locations['chicago']?.objectives ?? [];
        expect(before.map(o => o.label)).toContain('Objective 1');
        expect(after.map(o => o.label)).toEqual(before.map((_, i) => `Test objective ${i + 1} of level 20`));
        expect(after.map(({ label: _, ...rules }) => rules)).toEqual(before.map(({ label: _, ...rules }) => rules));
        expect(merged.manifest.locations['chicago']?.map).toEqual(registry.locations['chicago']?.map);
    });

    it.each([
        ['fewer', 1],
        ['more', 12],
    ])("refuses an exe that lists %s objectives than the registry", (_, n) => {
        const exe = bytesInput(
            'TimeSplitters2.exe',
            makeTs2Exe(levelId => ({
                ...farLists(),
                ...(levelId === 20 ? { objectives: Array.from({ length: n }, (_, i) => `Label ${i}`) } : {}),
            })),
        );
        expect(() => ts2Extractor().buildAsset('chicago', [exe])).toThrow(
            `Downtown Chicago: the exe lists ${n} objectives, the registry 11`,
        );
    });

    it('groups sections into floors by height; undrawn ones join the floor nearest Y = 0', () => {
        const layers = locationOf(outputs).location.map?.layers ?? [];
        expect(layers.map(l => [l.id, l.rooms, l.yRange])).toEqual([
            ['siberia-upper', [3], [22, 92]],
            ['siberia-main', [1, 2, 4, 5], [-5, 26]],
        ]);
    });

    it("draws a floor's sections bright and the other floors' dimmed, in SVG pixels", () => {
        /*
         * The level spans x 0..30 and z -10..30 m, so 19.75 px/m centred in the 1000×950 view:
         * u = 19.75·x + 203.75 and v = 19.75·z + 297.5, at 0.1 px, half to even as Python rounds.
         */
        const layer = locationOf(outputs).location.map?.layers[1];
        expect(layer?.affine).toEqual([19.75, 0, 203.75, 0, 19.75, 297.5]);
        const drawing = drawingOf(outputs, 'siberia-main');
        const [ghostFill, ghostStroke, floorFill, floorStroke] = drawing.layers.filter(l => l.ground);
        expect(floorFill?.paths.map(p => new Set(corners(p)))).toEqual([
            new Set(['203.8,100.0', '401.2,100.0', '401.2,495.0', '203.8,495.0']),
            new Set(['598.8,297.5', '796.2,297.5', '796.2,495.0', '598.8,495.0']),
        ]);
        expect(floorStroke?.paths).toEqual(floorFill?.paths);
        expect(ghostFill?.paths.map(p => new Set(corners(p)))).toEqual([
            new Set(['203.8,692.5', '401.2,692.5', '401.2,890.0', '203.8,890.0']),
        ]);
        expect(ghostStroke?.paths).toEqual(ghostFill?.paths);
    });

    /* what the app shades on a floor: its corners' heights and how far they reach, and its walls */
    const groundOf = (out: AssetOutput[], id: string) => {
        const heights = drawingOf(out, id).heights;
        if (!heights) throw new Error(`no heights for ${id}`);
        const { triangles, walls } = decodeHeights(heights.data);
        const along = (k: number) => [...new Set([...triangles].filter((_, i) => i % 3 === k))].sort((a, b) => a - b);
        const reach = (ns: number[]) => [ns.at(0), ns.at(-1)];
        return {
            levels: along(2),
            u: reach(along(0)),
            v: reach(along(1)),
            walls: Array.from({ length: walls.length / 6 }, (_, i) => [...walls.subarray(i * 6, i * 6 + 6)]),
        };
    };
    /* Siberia built from these sections, with a pathing node at each of these spots */
    const built = (sections: readonly Section[], nodes: ReadonlyArray<readonly [number, number, number]>) =>
        ts2Extractor().buildAsset('siberia', [bytesInput('l_35_ST.pak', makeLevelPak(SIBERIA, sections, nodes)), ts2Exe()]);

    it('MAP-03: hands the app each floor with the ground under it, at its heights, and none of the floor above', () => {
        expect(groundOf(outputs, 'siberia-main').levels).toEqual([0, 1]);
        expect(groundOf(outputs, 'siberia-upper').levels).toEqual([0, 1, 30]);
        /* where the drawing puts x 0..30 m and z -10..10 m */
        expect(groundOf(outputs, 'siberia-main')).toMatchObject({ u: [203.75, 796.25], v: [100, 495] });
        expect(drawingOf(outputs, 'siberia-main').heights?.reach).toBeGreaterThan(0);
    });

    it('MAP-04: draws the floor above as an outline alone, and under the shaded ground a quiet edge', () => {
        const kept = (id: string) =>
            drawingOf(outputs, id).layers.slice(1).filter(l => !l.ground).map(l => ({ fill: l.fill, lines: l.paths.length }));
        expect(kept('siberia-main')).toEqual([{ fill: undefined, lines: 1 }, { fill: undefined, lines: 1 }]);
        expect(kept('siberia-upper')).toEqual([{ fill: undefined, lines: 0 }, { fill: undefined, lines: 1 }]);
    });

    it('MAP-04: draws no outline of the floor above over ground that is shown', () => {
        const out = built([{ xz: [0, 0, 20, 10], y: 0 }, { xz: [5, 2, 15, 8], y: 30 }], [[1, 0, 1], [10, 30, 5]]);
        expect(drawingOf(out, 'siberia-main').layers[1]?.paths).toEqual([]);
    });

    it('MAP-05: leaves ceilings and scenery out of the shaded ground', () => {
        const out = built(
            [
                { xz: [0, 0, 10, 10], y: 0 },
                /* a ceiling as near the node as a floor may be */
                { xz: [0, 0, 10, 10], y: 2, faces: 'down' },
                /* a cliff top no pathing node stands on, then a crate none does either */
                { xz: [12, 0, 30, 10], y: 8 },
                { xz: [2, 2, 4, 4], y: 1 },
            ],
            [[5, 0, 8], [9, 0, 9]],
        );
        expect(groundOf(out, 'siberia-main').levels).toEqual([0, 1]);
    });

    it('MAP-05: keeps ground that runs on into another section, where a pathing node stands', () => {
        const out = built([{ xz: [0, 0, 10, 10], y: 0 }, { xz: [10, 0, 20, 10], y: 0 }], [[5, 0, 5]]);
        const { u } = groundOf(out, 'siberia-main');
        /* the level is 20 m wide, so 42 px/m, centred */
        expect(u).toEqual([80, 920]);
    });

    it('MAP-10: shades every part of a section, and a see-through floor that is walked on, but no window', () => {
        const parts: Section = { parts: [{ xz: [0, 0, 10, 10], y: 0 }, { xz: [10, 0, 20, 10], y: 1 }] };
        const glass: Section = [
            { xz: [20, 0, 24, 10], y: 0 },
            { xz: [24, 0, 34, 10], y: 2, clear: true },
            { xz: [24, 0, 34, 10], y: 6, clear: true },
        ];
        const out = built([parts, glass], [[5, 0, 5], [15, 1, 5], [22, 0, 5], [30, 2, 5]]);
        expect(groundOf(out, 'siberia-main').levels).toEqual([0, 1, 2]);
        /* what is see-through changes no outline nor the level's size */
        expect(groundOf(built([parts, [glass[0]!]], [[5, 0, 5], [15, 1, 5], [22, 0, 5]]), 'siberia-main').u[0]).toBe(groundOf(out, 'siberia-main').u[0]);
    });

    it("MAP-03: shades ground at a floor's own height whichever floor its section is on", () => {
        /* the nave under the roof: its section, by its middle height, is on the floor above */
        const nave: Section = [{ xz: [0, 0, 10, 10], y: 2 }, { xz: [20, 0, 30, 10], y: 30 }];
        const out = built([{ xz: [40, 0, 50, 10], y: 0 }, nave], [[5, 2, 5], [25, 30, 5], [45, 0, 5]]);
        expect(groundOf(out, 'siberia-main').levels).toEqual([0, 2]);
        expect(groundOf(out, 'siberia-upper').levels).toEqual([0, 2, 30]);
    });

    it("MAP-03: shades all of a floor's own sections, and a ramp up past where the next floor starts", () => {
        /* main ends at 24 m: its own section has a ledge over that, the upper one a ramp from under it */
        const own: Section = [{ xz: [0, 0, 10, 10], y: 0 }, { xz: [10, 0, 20, 10], y: 0 }, { xz: [20, 0, 24, 4], y: 26 }];
        const ramp: Section = [
            { corners: [[30, 20, 0], [40, 28, 0], [30, 20, 10], [40, 28, 10]], flipped: true },
            { xz: [40, 0, 50, 10], y: 40 },
        ];
        const out = built([own, ramp], [[5, 0, 5], [15, 0, 5], [30, 20, 5], [45, 40, 5]]);
        expect(groundOf(out, 'siberia-main').levels).toEqual([0, 20, 26, 28]);
    });

    it('MAP-06: hands over the walls that stand on the ground, where the drawing puts them', () => {
        /* a wall 3 m high along z = 5 from x 2 to 8, its front towards +z */
        const wall: Section = [
            { xz: [0, 0, 10, 10], y: 0 },
            { corners: [[2, 0, 5], [8, 0, 5], [2, 3, 5], [8, 3, 5]] },
        ];
        const { walls } = groundOf(built([wall], [[5, 0, 8]]), 'siberia-main');
        /* 79 px/m, centred: x 2..8 is u 263..737, z = 5 is v 495 */
        expect(Math.min(...walls.map(w => w[0] ?? NaN))).toBe(263);
        expect(Math.max(...walls.map(w => w[2] ?? NaN))).toBe(737);
        for (const [, v1, , v2, bottom, top] of walls) expect([v1, v2, bottom, top]).toEqual([495, 495, 0, 3]);
    });

    it('gives each floor three calibration points and the Story pins that fall on it', () => {
        const layers = locationOf(outputs).location.map?.layers ?? [];
        for (const layer of layers) {
            expect(layer.landmarks.filter(l => l.kind === 'calibration')).toHaveLength(3);
        }
        const main = layers[1]?.landmarks.filter(l => l.kind !== 'calibration');
        expect(main).toContainEqual({
            id: 'dish_ant',
            label: 'Comms Dish',
            world: [4.3, 9, -8.8],
            kind: 'objective',
            requiresObjective: 'obj_0',
            spoilerFree: false,
        });
        /* the other pins sit far outside the drawn level; the pickup stands on its pad */
        expect(main?.map(l => l.id)).toEqual(['dish_ant', 'pickup_0']);
        expect(main?.find(l => l.id === 'pickup_0')).toEqual({
            id: 'pickup_0',
            label: 'Silenced Pistol',
            world: [0, 0, -10],
            kind: 'poi',
            category: 'weapons',
            spoilerFree: true,
        });
        expect(layers[0]?.landmarks.map(l => l.id)).not.toContain('dish_ant');
    });

    it("refuses a mission it doesn't know, or whose exe isn't among the files", () => {
        expect(() => ts2Extractor().buildAsset('compound', [siberiaPak(), ts2Exe()])).toThrow(
            'no Story mission compound',
        );
        expect(() => ts2Extractor().buildAsset('siberia', [siberiaPak()])).toThrow(NO_EXE_NOTE);
    });
});
