import { evaluate } from '@gameslate/sdk';
import type { GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import type { PlacedPin } from '../stages.js';
import { pinLandmarksForFloor } from './landmarks.js';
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
