import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../../tools/local-env.mjs';
import { openPe } from '../exe.js';
import { bytesInput } from '../fixtures/files.js';
import { FLOOR_SPLITS, STORY_MISSIONS, STORY_PINS } from '../stages.js';
import { readStoryPins } from './pins.js';

/*
 * The pins read from the player's own TimeSplitters2.exe (TS2_EXE, in the environment or
 * .env.local). Skipped without it, since the positions are never committed.
 */
const EXE = findLocalEnv('TS2_EXE');

/* reading the whole 40 MB exe took over vitest's 5 s on a loaded machine (2026-12-23): room, not a budget */
const READ_EXE_TIMEOUT_MS = 60_000;

describe.skipIf(!EXE)('Story pins from the TS2 Redux exe (needs TS2_EXE)', () => {
    /*
     * Counts per difficulty from walkthroughs: posters 3 Easy / 5 Normal (BellaOnline, Cayene of
     * Doma), bombs 4 / 5 and barrels 3 / 4 (Gbness, Cayene of Doma), energy nodes 4 on Easy and
     * Normal with one more on Hard (BellaOnline, Gbness). They pin the prop difficulty bits.
     */
    it.each([
        [32, 'poster_', [3, 5, 7]],
        [31, 'bomb_', [4, 5, 5]],
        [20, 'barrel_', [3, 4, 4]],
        [41, 'node_', [4, 4, 5]],
    ])('level %i has the walkthrough count of %s pins per difficulty', (levelId, prefix, counts) => {
        const pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
        if (pe === null) throw new Error(`${EXE} is not a PE image`);
        const pins = readStoryPins(pe, levelId).filter(p => p.id.startsWith(prefix));
        const on = (d: string) => pins.filter(p => p.difficulties?.includes(d) ?? true).length;
        expect([on('easy'), on('normal'), on('hard')]).toEqual(counts);
    }, READ_EXE_TIMEOUT_MS);

    /*
     * The two pins on points read the points' own difficulty bits: the Time Portal ends the
     * mission on every difficulty (the manual's How to Play), and the Dam Crest is gated by its
     * objective's rule (Normal and Hard), not by the point.
     */
    it('reads the pins on points as placed on every difficulty', () => {
        const pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
        if (pe === null) throw new Error(`${EXE} is not a PE image`);
        expect(readStoryPins(pe, 35).find(p => p.id === 'dam_crest')).not.toHaveProperty('difficulties');
        expect(readStoryPins(pe, 41).find(p => p.id === 'rf_portal')).not.toHaveProperty('difficulties');
    }, READ_EXE_TIMEOUT_MS);

    it("places every pin of every Story mission within its level's floors", () => {
        const pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
        if (pe === null) throw new Error(`${EXE} is not a PE image`);
        for (const { levelId, locationId } of STORY_MISSIONS) {
            const pins = readStoryPins(pe, levelId);
            expect(pins.map(p => p.id)).toEqual(STORY_PINS.get(levelId)?.map(p => p.id));
            const splits = FLOOR_SPLITS.get(levelId) ?? [];
            const yLo = Math.min(...splits.map(s => s.yLo));
            const yHi = Math.max(...splits.map(s => s.yHi));
            for (const { id, world } of pins) {
                expect(world.every(Number.isFinite), `${locationId}:${id}`).toBe(true);
                expect(world[1], `${locationId}:${id} height`).toBeGreaterThanOrEqual(yLo);
                expect(world[1], `${locationId}:${id} height`).toBeLessThan(yHi);
                /* a setup read from the wrong place gives zeros or wild floats */
                expect(Math.hypot(...world), `${locationId}:${id}`).toBeGreaterThan(0);
                expect(Math.hypot(...world), `${locationId}:${id}`).toBeLessThan(2000);
            }
        }
    }, READ_EXE_TIMEOUT_MS);
});
