import { describe, expect, it } from 'vitest';
import { openPe } from '../exe.js';
import type { PeImage } from '../exe.js';
import { farLists, makeTs2Exe } from '../fixtures/exe.js';
import type { FixturePickup } from '../fixtures/exe.js';
import { bytesInput } from '../fixtures/files.js';
import type { Vec3 } from './pak.js';
import { readStoryPickups } from './pickups.js';

const CHICAGO = 20;
const ALL = 0x380;
/* game weapon ids: 28 is the Tommy Gun (item 29), 32 the Double-Barrel Shotgun (item 33) */
const LOADOUT = [28, 32];
const PADS: ReadonlyMap<number, Vec3> = new Map([
    [1000, { x: 1, y: 2, z: 3 }],
    [9001, { x: 4, y: 5, z: 6 }],
]);

function exeWith(pickups: readonly FixturePickup[], buildId?: string, loadout: readonly number[] = LOADOUT): PeImage {
    const pe = openPe(
        bytesInput(
            'TimeSplitters2.exe',
            makeTs2Exe(l => ({ ...farLists(), ...(l === CHICAGO ? { pickups, loadout } : {}) }), buildId),
        ),
    );
    if (pe === null) throw new Error('fixture is not a PE image');
    return pe;
}

const read = (pickups: readonly FixturePickup[]) => readStoryPickups(exeWith(pickups), CHICAGO, PADS);

describe('readStoryPickups', () => {
    it("MAP-01: pins weapons, their ammo and armour at their pads, named from the level's loadout", () => {
        expect(
            read([
                { flags: ALL, kind: 2, index: 0, pad: 1000 },
                { flags: ALL, kind: 0x40, index: 1, pad: 9001 },
                { flags: ALL | 0x40000, kind: 0x10, index: 3, pad: 1000 },
            ]),
        ).toEqual([
            { id: 'pickup_0', kind: 'weapon', label: 'Tommy Gun', world: [1, 2, 3] },
            { id: 'pickup_1', kind: 'ammo', label: 'Double-Barrel Shotgun ammo', world: [4, 5, 6] },
            { id: 'pickup_2', kind: 'armour', label: 'Armour', world: [1, 2, 3] },
        ]);
    });

    it.each([
        ['Hard only', 0x200, ['hard']],
        ['Easy and Normal', 0x180, ['easy', 'normal']],
    ])('MAP-01: gives a pickup placed on %s those difficulties', (_, flags, difficulties) => {
        expect(read([{ flags, kind: 2, index: 0, pad: 1000 }])[0]?.difficulties).toEqual(difficulties);
    });

    it.each([
        ['a mission item', { flags: ALL, kind: 0x200, index: 0, pad: 1000 }],
        ['a kind no Story pin is known for', { flags: ALL, kind: 0x100, index: 0, pad: 1000 }],
        ['a pickup on no pad', { flags: ALL, kind: 2, index: 0, pad: -1 }],
        ['a pickup for two players only', { flags: ALL | 0x80000, kind: 2, index: 0, pad: 1000 }],
        ['a pickup on no difficulty', { flags: 0x40000, kind: 2, index: 0, pad: 1000 }],
        ['a weapon past the loadout, which the game skips', { flags: ALL, kind: 2, index: 2, pad: 1000 }],
        ['an empty loadout slot, which the game skips', { flags: ALL, kind: 2, index: 2, pad: 1000 }, [28, 32, 0]],
    ])('MAP-01: leaves out %s', (_, pickup, loadout = LOADOUT) => {
        const pickups = [pickup, { flags: ALL, kind: 0x10, index: 0, pad: 1000 }];
        expect(readStoryPickups(exeWith(pickups, undefined, loadout), CHICAGO, PADS).map(p => p.id)).toEqual(['pickup_1']);
    });

    it('refuses a kind no Story setup on this build uses, and a loadout longer than its record', () => {
        expect(() => read([{ flags: ALL, kind: 8, index: 0, pad: 1000 }])).toThrow("pickup kind 0x8 isn't known");
        const pickups = [{ flags: ALL, kind: 2, index: 0, pad: 1000 }];
        expect(() => readStoryPickups(exeWith(pickups, undefined, Array.from({ length: 16 }, () => 1)), CHICAGO, PADS)).toThrow(
            'lists 16 weapons',
        );
    });

    it('refuses a pad the pad file lacks, and a loadout weapon no item names', () => {
        expect(() => read([{ flags: ALL, kind: 2, index: 0, pad: 1234 }])).toThrow(
            'level 20 pickup 0 stands on pad 1234, which the pad file lacks',
        );
        const odd = openPe(
            bytesInput(
                'TimeSplitters2.exe',
                makeTs2Exe(l => ({
                    ...farLists(),
                    ...(l === CHICAGO ? { pickups: [{ flags: ALL, kind: 2, index: 0, pad: 1000 }], loadout: [99] } : {}),
                })),
            ),
        );
        if (odd === null) throw new Error('fixture is not a PE image');
        expect(() => readStoryPickups(odd, CHICAGO, PADS)).toThrow('loadout weapon 99 names no item');
    });

    it('refuses another build, and a level with no Story setup', () => {
        expect(() => readStoryPickups(exeWith([], '00112233445566778899aabbccddeeff'), CHICAGO, PADS)).toThrow(
            'not 00112233445566778899aabbccddeeff',
        );
        expect(() => readStoryPickups(exeWith([]), 7, PADS)).toThrow('No Story setup for level 7');
    });
});
