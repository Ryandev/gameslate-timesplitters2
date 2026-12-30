import fs from 'node:fs';
import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../../tools/local-env.mjs';
import { openPe } from '../exe.js';
import { bytesInput } from '../fixtures/files.js';
import { TS2_ITEM_IDS } from '../ids.js';
import { ITEM_MODELS } from './subjects.js';

/*
 * Which model is whose, against the player's own exe (TS2_EXE): its weapon table gives each item
 * the number of the model others see in its holder's hand, and its object table that number's file.
 */
const EXE = findLocalEnv('TS2_EXE');
const WEAPONS = 0x1425131b8n;
const WEAPON_BYTES = 0x48;
const HELD_MODEL_AT = 8;
const OBJECTS = 0x14257f3c8n;
const OBJECT_BYTES = 0x40;
const LONGEST_NAME = 64;

describe.skipIf(!EXE)("the pictures' models, by the exe's weapon table (needs TS2_EXE)", () => {
    it('PICTURES-01: every gun is drawn from its own model', () => {
        const pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
        if (!pe) throw new Error('TS2_EXE is no exe');
        const at = (va: bigint, n: number) => new DataView(Uint8Array.from(pe.readVa(va, n)).buffer);
        const heldModel = (item: number) => {
            const object = at(WEAPONS + BigInt(item * WEAPON_BYTES + HELD_MODEL_AT), 4).getInt32(0, true);
            const name = at(OBJECTS + BigInt(object * OBJECT_BYTES), 8).getBigUint64(0, true);
            return new Bytes(pe.readVa(name, LONGEST_NAME)).toString('latin1', 0, LONGEST_NAME).split('\0')[0];
        };
        let checked = 0;
        for (const [number, id] of Object.entries(TS2_ITEM_IDS)) {
            const model = ITEM_MODELS[id];
            /* the table gives the camera a stand-in: it was told by eye (subjects.ts) */
            if (model === undefined || id === 'digital_camera') continue;
            expect(heldModel(Number(number)), id).toBe(model.replace('_promo.', '_cl.'));
            checked++;
        }
        /* the Sci-Fi Handgun has two numbers */
        expect(checked).toBe(Object.keys(ITEM_MODELS).length);
    });
});
