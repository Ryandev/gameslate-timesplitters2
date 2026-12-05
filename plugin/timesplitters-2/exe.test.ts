import { describe, expect, it } from 'vitest';
import { openPe } from './exe.js';
import { makeTs2Exe, farLists } from './fixtures/exe.js';
import { bytesInput, latin1 } from './fixtures/files.js';

const exe = (buildId?: string | null) =>
    bytesInput('TimeSplitters2.exe', makeTs2Exe(() => farLists(), buildId));

describe('openPe', () => {
    it('reads the CodeView build id', () => {
        expect(openPe(exe())?.buildId).toBe('8a9aa6d976cb69489e87c4330cf86369');
        expect(openPe(exe('00112233445566778899aabbccddeeff'))?.buildId).toBe(
            '00112233445566778899aabbccddeeff',
        );
    });

    it('has no build id for an image without a debug directory', () => {
        expect(openPe(exe(null))?.buildId).toBeNull();
        /* the optional header lists 6 data directories, so the 7th (debug) slot isn't one */
        const bytes = makeTs2Exe(() => farLists());
        new DataView(bytes.buffer).setUint32(0x40 + 24 + 108, 6, true);
        expect(openPe(bytesInput('x.exe', bytes))?.buildId).toBeNull();
    });

    it("isn't a PE image without the MZ and PE signatures", () => {
        expect(openPe(bytesInput('notes.exe', latin1('not an image at all, just some text here.....................')))).toBeNull();
        const bytes = makeTs2Exe(() => farLists());
        bytes[0x40] = 0;
        expect(openPe(bytesInput('x.exe', bytes))).toBeNull();
    });

    it('reads data by virtual address through the section table', () => {
        const pe = openPe(exe());
        /* the RSDS record sits 0x100 into the section at RVA 0x2520000 */
        expect(String.fromCharCode(...(pe?.readVa(0x142520100n, 4) ?? []))).toBe('RSDS');
        expect(() => pe?.readVa(0x140001000n, 4)).toThrow(/not in the image's file data/);
    });
});
