import { describe, expect, it } from 'vitest';
import { openPe } from './exe.js';
import type { PeImage } from './exe.js';
import { farLists, makeTs2Exe } from './fixtures/exe.js';
import type { SetupLists } from './fixtures/exe.js';
import { bytesInput } from './fixtures/files.js';
import { readObjectiveLabels } from './objective-labels.js';

const CHICAGO = 20;
const SIBERIA = 35;

function exeWith(chicago: SetupLists['objectives'], buildId?: string): PeImage {
    const bytes = makeTs2Exe(
        levelId => ({ ...farLists(), ...(levelId === CHICAGO ? { objectives: chicago } : {}) }),
        buildId,
    );
    const pe = openPe(bytesInput('TimeSplitters2.exe', bytes));
    if (pe === null) throw new Error('fixture is not a PE image');
    return pe;
}

describe('readObjectiveLabels', () => {
    it("MISSIONS-01: reads each objective's label from the text table, in the setup's order, on one line", () => {
        const pe = exeWith(['Find the\nfirst thing', '  Then   the second ', 'Third']);
        expect(readObjectiveLabels(pe, CHICAGO)).toEqual(['Find the first thing', 'Then the second', 'Third']);
        /* another level's setup gives its own list */
        expect(readObjectiveLabels(pe, SIBERIA)).toHaveLength(10);
        expect(readObjectiveLabels(pe, SIBERIA)[0]).toBe('Test objective 1 of level 35');
    });

    it('reads a label longer than one read chunk', () => {
        const long = `${'a'.repeat(100)} end`;
        expect(readObjectiveLabels(exeWith([long]), CHICAGO)).toEqual([long]);
    });

    it.each([
        ['a text id of 0', [{ textId: 0 }], 'text id 0 is outside the text table'],
        ['a text id past the table', [{ textId: 0x5000 }], 'is outside the text table'],
        ['a text id with no text', [{ textId: 0x4ff }], 'text id 1279 has no text'],
        ['an empty label', [' \n '], 'is empty'],
        ['a label with no end', ['x'.repeat(300)], 'no label ends within 256 bytes'],
    ] as const)('refuses %s', (_, objectives, message) => {
        expect(() => readObjectiveLabels(exeWith(objectives), CHICAGO)).toThrow(message);
    });

    it('refuses another build, and a level with no Story setup', () => {
        expect(() => readObjectiveLabels(exeWith(['A'], '00112233445566778899aabbccddeeff'), CHICAGO)).toThrow(
            'not 00112233445566778899aabbccddeeff',
        );
        expect(() => readObjectiveLabels(exeWith(['A']), 7)).toThrow('No Story setup for level 7');
    });
});
