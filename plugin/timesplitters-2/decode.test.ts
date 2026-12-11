import { evaluate } from '@gameslate/sdk';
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
