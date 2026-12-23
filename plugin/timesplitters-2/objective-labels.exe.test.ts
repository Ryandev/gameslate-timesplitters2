import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { CRYSTAL_OBJECTIVE_BY_LEVEL } from './decode.js';
import { openPe } from './exe.js';
import type { PeImage } from './exe.js';
import { bytesInput } from './fixtures/files.js';
import { readObjectiveLabels } from './objective-labels.js';
import { STORY_MISSIONS } from './stages.js';

/*
 * The labels read from the player's own TimeSplitters2.exe (TS2_EXE): each Story level gives one
 * per objective the registry lists, its Time Crystal objective's names the crystal, and, when
 * TS2_OBJECTIVE_LABELS is set, they are the labels in that file. Skipped without the exe: nothing
 * read from it is committed, and no label is written here.
 */
const EXE = findLocalEnv('TS2_EXE');
const LABELS_FILE = findLocalEnv('TS2_OBJECTIVE_LABELS');

describe.skipIf(!EXE)("objective labels from the player's exe (needs TS2_EXE)", () => {
    /* opened in the tests, not the describe body: vitest runs a skipped describe's body too */
    let pe: PeImage | null = null;
    beforeAll(() => {
        pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
    });

    it.each(STORY_MISSIONS.map(m => [m.locationId, m] as const))('%s', (_, mission) => {
        if (pe === null) throw new Error('TS2_EXE is not a PE image');
        const labels = readObjectiveLabels(pe, mission.levelId);
        expect(labels).toHaveLength(mission.objectives.length);
        const crystal = Number(CRYSTAL_OBJECTIVE_BY_LEVEL.get(mission.levelId)?.replace('obj_', ''));
        expect(labels[crystal]).toMatch(/crystal/i);
        expect(labels.filter(l => /crystal/i.test(l))).toHaveLength(1);
        if (LABELS_FILE) {
            const file: Record<string, Record<string, string>> = JSON.parse(fs.readFileSync(LABELS_FILE, 'utf8'));
            expect(Object.fromEntries(labels.map((l, i) => [`obj_${i}`, l]))).toEqual(file[mission.locationId]);
        }
    });
});
