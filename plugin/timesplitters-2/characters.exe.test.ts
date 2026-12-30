import fs from 'node:fs';
import { Bytes } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { openPe, type PeImage } from './exe.js';
import { bytesInput } from './fixtures/files.js';
import { isStoryFriendlyCharacter, TS2_CHAR_NAMES } from './ids.js';

/*
 * Who each character id is, against the player's own exe (TS2_EXE). A character's record starts
 * with the text id of their name (0x14117ffde reads it so), and the text table is the one the
 * objective labels are read from (objective-labels.ts).
 */
const EXE = findLocalEnv('TS2_EXE');
const CHARACTERS = 0x1424e7db0n;
const CHARACTER_BYTES = 0x50;
const TEXTS = 0x1424e2440n;
const LONGEST_NAME = 64;
/* the game numbers its passers-by ("... pedestrian 3") or gives a trade */
const PASSER_BY = /pedestrian|^(Accountant|Lawyer|Consultant)$/;

describe.skipIf(!EXE)("the characters, by the player's exe (needs TS2_EXE)", () => {
    let pe: PeImage | null = null;
    beforeAll(() => {
        pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
    });
    const at = (va: bigint, n: number) => {
        if (pe === null) throw new Error('TS2_EXE is not a PE image');
        return new DataView(Uint8Array.from(pe.readVa(va, n)).buffer);
    };
    const nameOf = (charId: number): string => {
        const text = at(CHARACTERS + BigInt(charId * CHARACTER_BYTES), 2).getInt16(0, true);
        const name = at(at(TEXTS + BigInt(text * 8), 8).getBigUint64(0, true), LONGEST_NAME);
        return new Bytes(new Uint8Array(name.buffer)).toString('latin1', 0, LONGEST_NAME).split('\0')[0] ?? '';
    };

    it('PEOPLE-01: every character on the Map is called what the game calls them', () => {
        const ids = Object.keys(TS2_CHAR_NAMES).map(Number);
        expect(ids.length).toBeGreaterThan(150);
        for (const id of ids) {
            const name = nameOf(id);
            expect(TS2_CHAR_NAMES[id], `character ${id}`).toBe(PASSER_BY.test(name) ? 'Civilian' : name);
            if (PASSER_BY.test(name)) expect(isStoryFriendlyCharacter(id), name).toBe(true);
        }
    });
});
