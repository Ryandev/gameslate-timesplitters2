import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { STORY_BOSSES } from './enemy-health.js';
import { openPe, type PeImage } from './exe.js';
import { bytesInput } from './fixtures/files.js';
import { isStoryFriendlyCharacter, TS2_CHAR_NAMES } from './ids.js';
import { DIFFICULTY_BITS, STORY_SETUP_VA } from './map/pins.js';
import { TS2_OFFSETS } from './offsets.js';

/*
 * Who each Story level places, from the player's own exe (TS2_EXE): a setup lists its characters at
 * + 0x80 (a pointer, a count; 0x58-byte entries: + 4 the difficulty flags, + 0xc an index into the
 * level's roster, + 0x28 how they behave), and the roster is 0x14251ad10 + setup[+ 8] * 0x7c, a count then character ids
 * (0x1410a6d6b and 0x14114e0cd read them so).
 */
const EXE = findLocalEnv('TS2_EXE');
const ROSTERS = 0x14251ad10n;
const ROSTER_BYTES = 0x7c;
const ENTRY_BYTES = 0x58;

/* movss [rsi + <offset>], xmm0: the spawn code's two stores, full health first */
const FULL_HEALTH_STORE = 0x1410951b6n;
const HEALTH_STORE = 0x1410951ben;
const MOVSS_RSI_XMM0 = 0x86110ff3;

describe.skipIf(!EXE)("enemies' health and the bosses, by the player's exe (needs TS2_EXE)", () => {
    let pe: PeImage | null = null;
    beforeAll(() => {
        pe = openPe(bytesInput('TimeSplitters2.exe', new Uint8Array(fs.readFileSync(EXE ?? ''))));
    });
    const at = (va: bigint, n: number) => {
        if (pe === null) throw new Error('TS2_EXE is not a PE image');
        return new DataView(Uint8Array.from(pe.readVa(va, n)).buffer);
    };
    /** The characters a level places, one per entry. */
    const placedIn = (levelId: number) => {
        const setup = STORY_SETUP_VA.get(levelId) ?? 0n;
        const roster = at(ROSTERS + BigInt(at(setup + 8n, 4).getUint32(0, true) * ROSTER_BYTES), ROSTER_BYTES);
        const list = at(setup + 0x80n, 12);
        return Array.from({ length: list.getUint32(8, true) }, (_, i) =>
            at(list.getBigUint64(0, true) + BigInt(i * ENTRY_BYTES), ENTRY_BYTES))
            .map(entry => ({
                id: roster.getInt32(4 + entry.getUint32(0xc, true) * 4, true),
                difficulties: entry.getUint32(4, true),
                behaviour: entry.getUint32(0x28, true),
            }));
    };
    const placedOn = (levelId: number, bit: number): number[] =>
        placedIn(levelId).filter(p => (p.difficulties & bit) !== 0).map(p => p.id);

    it('PEOPLE-03: a character spawns with their full health and health where they are read', () => {
        for (const [store, offset] of [[FULL_HEALTH_STORE, TS2_OFFSETS.entity.maxHealth], [HEALTH_STORE, TS2_OFFSETS.entity.health]] as const) {
            expect(at(store, 8).getUint32(0, true)).toBe(MOVSS_RSI_XMM0);
            expect(at(store, 8).getUint32(4, true)).toBe(offset);
        }
    });

    it('PEOPLE-01: everyone a Story level places is named, but the four with a stand-in name', () => {
        const unnamed = [...STORY_SETUP_VA.keys()].flatMap(placedIn).filter(p => TS2_CHAR_NAMES[p.id] === undefined);
        expect([...new Set(unnamed.map(p => p.id))].sort()).toEqual([158, 159, 160, 161]);
    });

    /* what the flag does isn't traced: only Marco, the hacker and The Master carry it */
    it('PEOPLE-02: the three the levels set apart are friends', () => {
        const apart = [...STORY_SETUP_VA.keys()].flatMap(placedIn).filter(p => (p.behaviour & 0x8000) !== 0);
        expect([...new Set(apart.map(p => p.id))].sort()).toEqual([53, 59, 60]);
        for (const { id } of apart) expect(isStoryFriendlyCharacter(id)).toBe(true);
    });

    it('PEOPLE-04: each is placed once in their mission, on every difficulty', () => {
        for (const [levelId, bosses] of STORY_BOSSES) {
            for (const [difficulty, bit] of DIFFICULTY_BITS) {
                const placed = placedOn(levelId, bit);
                expect(placed.length).toBeGreaterThan(5);
                for (const id of bosses) expect(placed.filter(c => c === id), `${id} in ${levelId}, ${difficulty}`).toHaveLength(1);
            }
        }
    });
});
