import { evaluate } from '@mabelguide/sdk';
import type { GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FLOOR_SPLITS, STORY_PINS } from '../stages.js';
import type { PlacedPin } from '../stages.js';
import { pickupLandmarksForFloor, pinLandmarksForFloor } from './landmarks.js';
import type { PlacedPickup } from './pickups.js';
import { fitProjection } from './projection.js';

const proj = fitProjection([-100, 100, -100, 100]);
const bands = [{ slug: 'main', yLo: -10, yHi: 10 }];
const pin = (id: string, difficulties?: readonly string[]): PlacedPin => ({
    id,
    label: 'Bomb',
    kind: 'objective',
    requiresObjective: 'obj_1',
    world: [0, 0, 0],
    ...(difficulties ? { difficulties } : {}),
});

describe('pinLandmarksForFloor', () => {
    const [everywhere, normalUp] = pinLandmarksForFloor(
        proj,
        [pin('bomb_1'), pin('bomb_5', ['normal', 'hard'])],
        bands,
        'main',
    );

    it('never hides a pin placed on every difficulty', () => {
        expect(everywhere).not.toHaveProperty('hiddenWhen');
    });

    it.each([
        ['easy', 'met'],
        ['normal', 'unmet'],
        ['hard', 'unmet'],
    ])('hides a Normal-and-Hard pin on %s: %s', (difficulty, expected) => {
        const hiddenWhen = normalUp?.hiddenWhen;
        if (!hiddenWhen) throw new Error('bomb_5 has no hiddenWhen');
        /* only the difficulty is read; the rest of the state is never consulted */
        const state = { difficulty } as GameState;
        expect(evaluate(hiddenWhen, state)).toBe(expected);
    });
});

it('MAP-11: a pin is on the floor it names, whatever its height', () => {
    const floors = [...bands, { slug: 'arena', yLo: 10, yHi: 90 }];
    const boss = { ...pin('boss'), floor: 'arena' };
    expect(pinLandmarksForFloor(proj, [boss], floors, 'arena').map(l => l.id)).toEqual(['boss']);
    expect(pinLandmarksForFloor(proj, [boss], floors, 'main')).toEqual([]);
    /* and every floor a Story pin names is one of its level's */
    for (const [level, pins] of STORY_PINS)
        for (const { floor } of pins) if (floor !== undefined) expect(FLOOR_SPLITS.get(level)?.map(f => f.slug)).toContain(floor);
});

describe('pickupLandmarksForFloor', () => {
    const pickup = (id: string, kind: PlacedPickup['kind'], world: PlacedPickup['world'], difficulties?: string[]): PlacedPickup => ({
        id,
        kind,
        label: `${kind} label`,
        world,
        ...(difficulties ? { difficulties } : {}),
    });
    const landmarks = pickupLandmarksForFloor(
        proj,
        [
            pickup('pickup_0', 'weapon', [1, 0, 2]),
            pickup('pickup_1', 'ammo', [3, 0, 4], ['hard']),
            pickup('pickup_2', 'armour', [5, 0, 6]),
            pickup('pickup_3', 'armour', [5, 50, 6]),
            pickup('pickup_4', 'weapon', [5000, 0, 6]),
        ],
        [...bands, { slug: 'upper', yLo: 10, yHi: 90 }],
        'main',
    );

    it('MAP-01: pins each pickup on its floor and in the drawing, in its category', () => {
        expect(landmarks.map(l => [l.id, l.label, l.category, l.kind])).toEqual([
            ['pickup_0', 'weapon label', 'weapons', 'poi'],
            ['pickup_1', 'ammo label', 'ammo', 'poi'],
            ['pickup_2', 'armour label', 'armour', 'poi'],
        ]);
        expect(landmarks[0]?.world).toEqual([1, 0, 2]);
    });

    it('hides a pickup on the difficulties the game leaves it off', () => {
        expect(landmarks[0]).not.toHaveProperty('hiddenWhen');
        const hiddenWhen = landmarks[1]?.hiddenWhen;
        if (!hiddenWhen) throw new Error('pickup_1 has no hiddenWhen');
        expect(evaluate(hiddenWhen, { difficulty: 'normal' } as GameState)).toBe('met');
        expect(evaluate(hiddenWhen, { difficulty: 'hard' } as GameState)).toBe('unmet');
    });
});
