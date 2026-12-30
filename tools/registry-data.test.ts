import fs from 'node:fs';
import path from 'node:path';
import { GameManifestSchema, getActiveObjectivesForDifficulty, HintGraphSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { TS2_ITEM_IDS, TS2_LEVEL_IDS } from '../plugin/timesplitters-2/ids.js';
import { STORY_MISSIONS } from '../plugin/timesplitters-2/stages.js';
import { numberObjectives, REGISTRY_GAME_DIR, registryFiles } from './registry.js';

/*
 * The committed registry entry (plugin/registry/games/timesplitters-2/). Its maps are built on the
 * player's PC and checked in plugin/timesplitters-2/assets.paks.test.ts.
 */
const GAME_DIR = path.resolve(__dirname, '..', REGISTRY_GAME_DIR);
const read = (name: string): string => fs.readFileSync(path.join(GAME_DIR, name), 'utf8');

describe('TimeSplitters 2 registry entry', () => {
    const ts2Manifest = GameManifestSchema.parse(JSON.parse(read('manifest.json')));
    const ts2Hints = HintGraphSchema.parse(JSON.parse(read('hints.json')));

    it('is exactly what `yarn registry:build` writes', () => {
        const files = registryFiles();
        expect([...files.keys()].sort()).toEqual(fs.readdirSync(GAME_DIR).sort());
        for (const [name, bytes] of files) expect(read(name), name).toBe(bytes);
    });

    it('names every level and item id the source reports', () => {
        for (const locId of Object.values(TS2_LEVEL_IDS)) {
            expect(ts2Manifest.locations[locId], `Missing TS2 location ${locId}`).toBeDefined();
        }
        for (const itemId of Object.values(TS2_ITEM_IDS)) {
            expect(ts2Manifest.items[itemId], `Missing TS2 item ${itemId}`).toBeDefined();
        }
    });

    it("numbers the objectives instead of carrying the game's text, and has no maps", () => {
        for (const { locationId, objectives } of STORY_MISSIONS) {
            const labels = ts2Manifest.locations[locationId]?.objectives?.map(o => o.label);
            expect(labels).toEqual(objectives.map((_, i) => `Objective ${i + 1}`));
        }
        for (const loc of Object.values(ts2Manifest.locations)) expect(loc.map).toBeUndefined();
    });

    it('gates non-monotonic NeoTokyo objectives by difficulty, and every Story mission has hints', () => {
        // Non-monotonic NeoTokyo objectives: obj_5 is Easy-only, while obj_2/obj_3/obj_8 are Normal/Hard-only
        const neoEasyObjs = getActiveObjectivesForDifficulty(ts2Manifest, 'neotokyo', 'easy').map(
            o => o.id,
        );
        const neoNormObjs = getActiveObjectivesForDifficulty(ts2Manifest, 'neotokyo', 'normal').map(
            o => o.id,
        );
        expect(neoEasyObjs).toContain('obj_5');
        expect(neoEasyObjs).not.toContain('obj_2');
        expect(neoNormObjs).toContain('obj_2');
        expect(neoNormObjs).toContain('obj_3');
        expect(neoNormObjs).not.toContain('obj_5');

        const coveredLocs = new Set(ts2Hints.hints.flatMap(h => h.locationIds));
        for (const { locationId } of STORY_MISSIONS) {
            expect(coveredLocs.has(locationId), `Story mission ${locationId} has 0 hints`).toBe(true);
        }
    });
});

describe('numberObjectives', () => {
    it('labels each objective by its place from 1, id then label then the difficulty rules', () => {
        const numbered = numberObjectives([
            { id: 'obj_0' },
            { id: 'obj_1', minDifficulty: 'normal' },
            { id: 'obj_2', difficulties: [] },
        ]);
        expect(numbered).toEqual([
            { id: 'obj_0', label: 'Objective 1' },
            { id: 'obj_1', label: 'Objective 2', minDifficulty: 'normal' },
            { id: 'obj_2', label: 'Objective 3', difficulties: [] },
        ]);
        /* the registry manifest's bytes depend on the key order */
        expect(numbered.map(o => Object.keys(o))).toEqual([
            ['id', 'label'],
            ['id', 'label', 'minDifficulty'],
            ['id', 'label', 'difficulties'],
        ]);
    });
});
