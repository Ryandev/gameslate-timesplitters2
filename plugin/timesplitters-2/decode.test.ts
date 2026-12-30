import { evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    decodeTimeSplitters2Snapshot,
    MODE_STORY,
    type TimeSplitters2RawSnapshot,
} from './decode.js';

/* Story mode in Chicago (level 20), holding a Tommy Gun (29). */
const inStage: TimeSplitters2RawSnapshot = {
    timestamp: 0,
    frame: 0,
    levelId: 20,
    gameMode: MODE_STORY,
    difficulty: 1,
    pauseState: 0,
    hasLocalPlayer: true,
    playerState: 1,
    pos: null,
    yawDeg: 0,
    roomId: undefined,
    health: 80,
    maxHealth: 100,
    armor: 0,
    maxArmor: 100,
    rightWeaponId: 29,
    leftWeaponId: 0,
    carriedItemIds: [29],
    objectiveStatuses: [],
};

describe('what the player holds', () => {
    it.each([
        ['in a level', {}],
        ['paused', { pauseState: 1 }],
        ['in a scripted sequence', { playerState: 6 }],
    ])('PLAYER-01: is read %s', (_, over) => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, ...over });
        expect(s.inventory).toEqual(['tommy_gun']);
        expect(s.equipped).toBe('tommy_gun');
    });

    it('PLAYER-02: holds nothing when the character was read and carries nothing', () => {
        const s = decodeTimeSplitters2Snapshot({
            ...inStage,
            rightWeaponId: 0,
            carriedItemIds: [],
        });
        expect(s.inventory).toEqual([]);
        expect(s.equipped).toBeNull();
    });

    /* There the player struct isn't the player's run, or wasn't read: unread, not empty. */
    it.each([
        ['in the front end', { gameMode: 0 }],
        ['with no local player', { hasLocalPlayer: false }],
        ['while a level loads', { levelId: 103 }],
        ['in a cutscene level', { levelId: 104 }],
        ['when the character was not read', { carriedItemIds: null }],
    ])('PLAYER-01: is left out %s', (_, over) => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, ...over });
        expect(s).not.toHaveProperty('inventory');
        expect(s).not.toHaveProperty('equipped');
        expect(evaluate({ has: 'tommy_gun' }, s)).toBe('unknown');
    });
});

describe('the health and shield bars', () => {
    it('PLAYER-03: are read in a level', () => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, armor: 50 });
        expect(s.counters).toEqual({ healthPct: 80, shieldPct: 50 });
        /* contract 4: the counters only, no `stats` copy */
        expect(s).not.toHaveProperty('stats');
        expect(s.flags['has_armor']).toBe(true);
    });

    /* Regression: the front end read 100% health and a player not yet read 100%/0%. */
    it.each([
        ['in the front end', { gameMode: 0 }],
        ['with no local player', { hasLocalPlayer: false }],
        ['while a level loads', { levelId: 103 }],
        ['in a cutscene level', { levelId: 104 }],
        ['when neither was read', { health: null, maxHealth: null, armor: null, maxArmor: null }],
    ])('PLAYER-03: are left out %s', (_, over) => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, ...over });
        expect(s).not.toHaveProperty('counters');
        expect(s).not.toHaveProperty('stats');
    });

    it('PLAYER-03: leave out only the bar that was not read', () => {
        const noArmour = decodeTimeSplitters2Snapshot({ ...inStage, armor: null, maxArmor: null });
        expect(noArmour.counters).toEqual({ healthPct: 80 });
        expect(noArmour.flags).not.toHaveProperty('has_armor');
        const noHealth = decodeTimeSplitters2Snapshot({ ...inStage, health: null, maxHealth: null });
        expect(noHealth.counters).toEqual({ shieldPct: 0 });
    });
});

/* fail-loud.md, "The game's own value" (decided 2026-12-17) */
describe("a hacked game's values", () => {
    it('PLAYER-04: show a bar past full as the game holds it', () => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, health: 250, armor: 300 });
        expect(s).not.toBeNull();
        expect(s.counters).toEqual({ healthPct: 250, shieldPct: 300 });
    });

    it.each([
        ['health Infinity', { health: Infinity }, { shieldPct: 0 }],
        ['health NaN', { health: NaN }, { shieldPct: 0 }],
        ['armour Infinity', { armor: Infinity }, { healthPct: 80 }],
        ['armour NaN', { armor: NaN }, { healthPct: 80 }],
        ['max armour NaN', { maxArmor: NaN }, { healthPct: 80 }],
    ])('PLAYER-04: leave out only a bar whose float is not a number (%s)', (_, over, counters) => {
        const s = decodeTimeSplitters2Snapshot({ ...inStage, ...over });
        expect(s).not.toBeNull();
        expect(s.counters).toEqual(counters);
        expect(s.locationId).toBe('chicago');
    });

    it.each([
        ['a count past its target', 7, { obj_0: { current: 7, target: 4 } }],
        ['a count short of its target', 2, { obj_0: { current: 2, target: 4 } }],
        ['a count below 0', -1, undefined],
    ])('PLAYER-04: show a completed objective with %s as held, or leave it out', (_, current, shown) => {
        const s = decodeTimeSplitters2Snapshot({
            ...inStage,
            objectiveStatuses: [5],
            objectiveProgress: { obj_0: { current, target: 4, count: 'held' } },
        });
        expect(s).not.toBeNull();
        expect(s.objectives['obj_0']).toBe('complete');
        expect(s.objectiveProgress).toEqual(shown);
    });

    it("PLAYER-04: show an objective's count past its target as the game holds it", () => {
        const s = decodeTimeSplitters2Snapshot({
            ...inStage,
            objectiveStatuses: [0, 0],
            objectiveProgress: {
                obj_0: { current: 7, target: 4, count: 'held' },
                obj_1: { current: -1, target: 4, count: 'held' },
            },
        });
        expect(s).not.toBeNull();
        expect(s.objectiveProgress).toEqual({ obj_0: { current: 7, target: 4 } });
        expect(s.counters).toEqual({ healthPct: 80, shieldPct: 0 });
    });

    it.each([
        ['past 64', 100, { obj_0: { current: 3, target: 100 }, obj_1: { current: 2, target: 4 } }],
        ['of 0', 0, { obj_1: { current: 2, target: 4 } }],
        ['below 0', -4, { obj_1: { current: 2, target: 4 } }],
    ])("PLAYER-04: show an objective's target %s as the game holds it, or leave out only that count", (_, target, shown) => {
        const s = decodeTimeSplitters2Snapshot({
            ...inStage,
            objectiveStatuses: [0, 0],
            objectiveProgress: {
                obj_0: { current: 3, target, count: 'held' },
                obj_1: { current: 2, target: 4, count: 'held' },
            },
        });
        expect(s).not.toBeNull();
        expect(s.objectiveProgress).toEqual(shown);
        expect(s.counters).toEqual({ healthPct: 80, shieldPct: 0 });
        expect(s.locationId).toBe('chicago');
    });
});

/* PLAYER-05: a count we work out can drift from the game's; the game's own status decides */
describe('a count we reckon', () => {
    it.each([
        ['complete, reckoned short of its target', 5, 'reckoned', 3, undefined],
        ['complete, reckoned at its target', 5, 'reckoned', 5, { current: 5, target: 5 }],
        ['complete, reckoned past its target', 5, 'reckoned', 6, { current: 6, target: 5 }],
        ['open, reckoned short of its target', 2, 'reckoned', 3, { current: 3, target: 5 }],
        ['complete, held short of its target', 5, 'held', 3, { current: 3, target: 5 }],
    ] as const)('PLAYER-05: %s', (_, status, count, current, shown) => {
        const s = decodeTimeSplitters2Snapshot({
            ...inStage,
            objectiveStatuses: [status, 2],
            objectiveProgress: {
                obj_0: { current, target: 5, count },
                obj_1: { current: 1, target: 4, count: 'reckoned' },
            },
        });
        expect(s).not.toBeNull();
        expect(s.objectives['obj_0']).toBe(status === 5 ? 'complete' : 'incomplete');
        expect(s.objectiveProgress?.['obj_0']).toEqual(shown);
        expect(s.objectiveProgress?.['obj_1']).toEqual({ current: 1, target: 4 });
        expect(s.counters).toEqual({ healthPct: 80, shieldPct: 0 });
    });
});
