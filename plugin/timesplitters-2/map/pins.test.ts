import { describe, expect, it } from 'vitest';
import { openPe } from '../exe.js';
import type { PeImage } from '../exe.js';
import { farLists, makeTs2Exe } from '../fixtures/exe.js';
import type { SetupLists } from '../fixtures/exe.js';
import { bytesInput } from '../fixtures/files.js';
import { STORY_PINS } from '../stages.js';
import { readStoryPins } from './pins.js';

function peWith(lists: (levelId: number) => SetupLists, buildId?: string): PeImage {
    const pe = openPe(bytesInput('TimeSplitters2.exe', makeTs2Exe(lists, buildId)));
    if (pe === null) throw new Error('fixture is not a PE');
    return pe;
}

/* Siberia (level 35): prop i at (i + 0.25, i / 2, -i), point j at (1000 + j, 2, 3). */
const siberia = peWith(levelId =>
    levelId === 35
        ? {
              props: Array.from({ length: 200 }, (_, i) => [i + 0.25, i / 2, -i] as const),
              points: Array.from({ length: 40 }, (_, j) => [1000 + j, 2, 3] as const),
          }
        : farLists(),
);

describe('readStoryPins', () => {
    const pins = readStoryPins(siberia, 35);

    it('places every committed pin of the level, keeping its id, label and objective', () => {
        expect(pins.map(p => p.id)).toEqual(STORY_PINS.get(35)?.map(p => p.id));
        expect(pins.find(p => p.id === 'dish_ant')).toEqual({
            id: 'dish_ant',
            label: 'Comms Dish',
            kind: 'objective',
            requiresObjective: 'obj_0',
            /* props[19], at 0.1 m, half to even as Python rounds */
            world: [19.2, 9.5, -19],
        });
    });

    it('puts a pin on several entries at their middle', () => {
        /* cab_4 stands on props 4 and 5 */
        expect(pins.find(p => p.id === 'cab_4')?.world).toEqual([4.8, 2.2, -4.5]);
    });

    it('reads a pin on a point from the points list', () => {
        /* the dam crest is points[0] */
        expect(pins.find(p => p.id === 'dam_crest')?.world).toEqual([1000, 2, 3]);
    });

    it('leaves a pin on every difficulty without a difficulty list', () => {
        expect(pins.find(p => p.id === 'dish_ant')).not.toHaveProperty('difficulties');
        expect(pins.find(p => p.id === 'dam_crest')).not.toHaveProperty('difficulties');
    });

    it('refuses an exe of another build, whose setups may be elsewhere', () => {
        const other = peWith(() => farLists(), '00112233445566778899aabbccddeeff');
        expect(() => readStoryPins(other, 35)).toThrow(/not 00112233445566778899aabbccddeeff/);
    });

    it('refuses a pin on an entry past the end of its list', () => {
        const short = peWith(() => farLists({}, 10));
        expect(() => readStoryPins(short, 35)).toThrow('setup props has 10 entries, not 20');
    });

    describe("a point's difficulty bits, the props' own", () => {
        const crest = (pointFlags: Record<number, number>) =>
            readStoryPins(peWith(l => (l === 35 ? { ...farLists(), pointFlags } : farLists())), 35).find(
                p => p.id === 'dam_crest',
            );

        it.each([
            ['Hard only', 0x200, ['hard']],
            ['Normal and Hard, with its callback bit', 0x1300, ['normal', 'hard']],
        ])('gives a pin on a point placed on %s those difficulties', (_, flags, expected) => {
            expect(crest({ 0: flags })?.difficulties).toEqual(expected);
        });

        it('leaves a point on all three without a list, and refuses one on none', () => {
            expect(crest({ 0: 0x1380 })).not.toHaveProperty('difficulties');
            expect(() => crest({ 0: 0x1000 })).toThrow('setup points[0] is placed on no difficulty');
        });
    });

    describe("a prop's difficulty bits (0x80 Easy, 0x100 Normal, 0x200 Hard)", () => {
        const withFlags = (propFlags: Record<number, number>): PeImage =>
            peWith(levelId => (levelId === 35 ? { ...farLists(), propFlags } : farLists()));
        const dish = (propFlags: Record<number, number>) =>
            readStoryPins(withFlags(propFlags), 35).find(p => p.id === 'dish_ant');

        it.each([
            ['Normal and Hard', 0x300, ['normal', 'hard']],
            ['Hard only', 0x200, ['hard']],
            ['Easy only, with other bits set', 0x1080, ['easy']],
            ['Easy and Normal', 0x180, ['easy', 'normal']],
        ])('gives a prop on %s those difficulties', (_, flags, expected) => {
            expect(dish({ 19: flags })?.difficulties).toEqual(expected);
        });

        it('gives a prop on every difficulty no list', () => {
            expect(dish({ 19: 0x1811bff })).not.toHaveProperty('difficulties');
        });

        it('gives a pin on several props the difficulties they share', () => {
            const pinsOf = readStoryPins(withFlags({ 4: 0x300, 5: 0x300 }), 35);
            const cab4 = pinsOf.find(p => p.id === 'cab_4');
            expect(cab4?.difficulties).toEqual(['normal', 'hard']);
        });

        it('refuses a pin whose props are placed on different difficulties', () => {
            expect(() => readStoryPins(withFlags({ 4: 0x300, 5: 0x380 }), 35)).toThrow(
                'pin cab_4 stands on entries placed on different difficulties',
            );
        });

        it('refuses a pin on a prop placed on no difficulty', () => {
            expect(() => readStoryPins(withFlags({ 19: 0x1800 }), 35)).toThrow(
                'setup props[19] is placed on no difficulty',
            );
        });
    });

    it('refuses a level without a setup', () => {
        expect(() => readStoryPins(siberia, 99)).toThrow('No Story pins for level 99');
    });
});
