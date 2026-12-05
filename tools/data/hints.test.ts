import { filterHintGraph, HintGraphSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { decodeTimeSplitters2Snapshot } from '../../plugin/timesplitters-2/decode.js';
import { GAME_ID } from './manifest.js';
import { HINTS } from './hints.js';

/* The hint graph as `yarn registry:build` writes it to hints.json. */
const ts2Hints = HintGraphSchema.parse({ schemaVersion: 1, gameId: GAME_ID, hints: HINTS });

describe('TimeSplitters 2 hints', () => {
    it('decodes TS2 snapshots and enforces NeoTokyo Easy-only vs Normal/Hard & ElectroTool hint gating', () => {
        const neoEasyState = decodeTimeSplitters2Snapshot({
            timestamp: 1700000000000,
            frame: 1200,
            levelId: 38,
            gameMode: 4,
            difficulty: 0, // Easy
            pauseState: 0,
            hasLocalPlayer: true,
            playerState: 1,
            pos: { x: -12.4, y: -4.2, z: 18.5 },
            yawDeg: 90,
            roomId: 12,
            health: 80,
            maxHealth: 100,
            armor: 50,
            maxArmor: 100,
            rightWeaponId: 36, // digital_camera
            leftWeaponId: 0,
            carriedItemIds: [2, 36, 37],
            objectiveStatuses: [5, 5, 2, 2, 5, 2, 2, 5, 2],
            objectiveProgress: { obj_2: { current: 1, target: 2 } },
            enemies: [
                { id: 'ts2_chr_1', label: 'Riot Officer', x: -8.5, y: 0, z: 14.2, roomId: 12 },
            ],
        });
        expect(neoEasyState.phase).toBe('in_stage');
        expect(neoEasyState.locationId).toBe('neotokyo');
        expect(neoEasyState.difficulty).toBe('easy');
        expect(neoEasyState.stats?.health).toBe(0.8);
        expect(neoEasyState.stats?.shield).toBe(0.5);
        expect(neoEasyState.equipped).toBe('digital_camera');
        expect(neoEasyState.flags.has_time_crystal).toBe(true);
        expect(neoEasyState.objectiveProgress?.obj_2).toEqual({ current: 1, target: 2 });
        expect(neoEasyState.enemies).toEqual([
            { id: 'ts2_chr_1', label: 'Riot Officer', x: -8.5, y: 0, z: 14.2, roomId: 12 },
        ]);

        const easyHintIds = filterHintGraph(ts2Hints, neoEasyState, 2, { shuffled: false }).map(
            h => h.id,
        );
        expect(easyHintIds).toContain('neotokyo-easy-gang-leader');
        expect(easyHintIds).not.toContain('neotokyo-normal-evidence-upload');

        const normHintIds = filterHintGraph(
            ts2Hints,
            { ...neoEasyState, difficulty: 'normal' },
            2,
            { shuffled: false },
        ).map(h => h.id);
        expect(normHintIds).toContain('neotokyo-normal-evidence-upload');
        expect(normHintIds).not.toContain('neotokyo-easy-gang-leader');

        // Robot Factory ElectroTool item gate
        const rfNoTool = decodeTimeSplitters2Snapshot({
            timestamp: 1700000005000,
            frame: 2400,
            levelId: 41,
            gameMode: 4,
            difficulty: 1,
            pauseState: 0,
            hasLocalPlayer: true,
            playerState: 1,
            pos: { x: -40, y: 2, z: 90 },
            yawDeg: 180,
            roomId: 10,
            health: 100,
            maxHealth: 100,
            armor: 0,
            maxArmor: 100,
            rightWeaponId: 23,
            leftWeaponId: 0,
            carriedItemIds: [23],
            objectiveStatuses: [5, 2, 2, 2, 2, 2, 2],
        });
        expect(
            filterHintGraph(ts2Hints, rfNoTool, 2, { shuffled: false }).map(h => h.id),
        ).toContain('robot-factory-find-electrotool');
        expect(
            filterHintGraph(ts2Hints, rfNoTool, 2, { shuffled: false }).map(h => h.id),
        ).not.toContain('robot-factory-overload-nodes-and-machinist');

        const rfWithTool = { ...rfNoTool, inventory: ['plasma_autorifle', 'electrotool'] };
        expect(
            filterHintGraph(ts2Hints, rfWithTool, 2, { shuffled: false }).map(h => h.id),
        ).toContain('robot-factory-overload-nodes-and-machinist');
        expect(
            filterHintGraph(ts2Hints, rfWithTool, 2, { shuffled: false }).map(h => h.id),
        ).not.toContain('robot-factory-find-electrotool');

    });
});
