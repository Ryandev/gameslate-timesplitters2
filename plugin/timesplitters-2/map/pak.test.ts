import { describe, expect, it } from 'vitest';
import { bytesInput, concat, latin1, makePak } from '../fixtures/files.js';
import { isP8ck, openP8ck, readPadGraph, readPadNodes, readPadRecords } from './pak.js';
import { makePad } from '../fixtures/level.js';

const text = (b: Uint8Array): string => String.fromCharCode(...b);

describe('openP8ck', () => {
    it('maps lower-cased names to their bytes, reading only the files asked for', () => {
        const bytes = makePak([
            ['BG/Level1.XBR', latin1('abc')],
            ['pad/x.raw', latin1('de')],
        ]);
        const reads: Array<[number, number]> = [];
        const input = bytesInput('l_1_ST.pak', bytes);
        const pak = openP8ck({
            ...input,
            read: (o, n) => (reads.push([o, n]), input.read(o, n)),
        });
        expect([...pak.files.keys()]).toEqual(['bg/level1.xbr', 'pad/x.raw']);
        /* the header, then the names and directory: none of the 5 data bytes at 16..21 */
        const DATA_START = 16;
        const DATA_END = 21;
        expect(reads.length).toBeGreaterThan(0);
        expect(reads.filter(([o, n]) => o < DATA_END && o + n > DATA_START)).toEqual([]);
        expect(text(pak.read('bg/level1.xbr'))).toBe('abc');
        expect(text(pak.read('pad/x.raw'))).toBe('de');
    });

    it('lets a later duplicate name win and drops non-ASCII bytes from names', () => {
        const pak = openP8ck(
            bytesInput(
                'p',
                makePak([
                    ['aéb', latin1('1')],
                    ['AB', latin1('2')],
                ]),
            ),
        );
        expect([...pak.files.keys()]).toEqual(['ab']);
        expect(text(pak.read('ab'))).toBe('2');
    });

    it('rejects a file without the P8CK magic', () => {
        const pak = makePak([['a', latin1('b')]]);
        pak.set(latin1('ZZZZ'));
        expect(isP8ck(bytesInput('bad.pak', pak))).toBe(false);
        expect(() => openP8ck(bytesInput('bad.pak', pak))).toThrow(
            /Unexpected pak magic in bad\.pak/,
        );
    });

    it('rejects a directory that runs past the end of the file', () => {
        const pak = makePak([['a', latin1('b')]]);
        new DataView(pak.buffer).setUint32(8, 1000, true);
        expect(() => openP8ck(bytesInput('cut.pak', pak))).toThrow(/runs past the end/);
    });

    it('names the file a missing entry was looked for in', () => {
        const pak = openP8ck(bytesInput('l_9_ST.pak', makePak([['a', latin1('b')]])));
        expect(() => pak.read('pad/data/level9.raw')).toThrow(
            'Missing pad/data/level9.raw in l_9_ST.pak',
        );
    });

    it('knows a pak by its magic', () => {
        expect(isP8ck(bytesInput('x', makePak([['a', latin1('b')]])))).toBe(true);
        expect(isP8ck(bytesInput('short', latin1('P8CK')))).toBe(false);
    });
});

function padNode(x: number, y: number, z: number): Uint8Array {
    const b = new Uint8Array(32);
    const v = new DataView(b.buffer);
    v.setFloat32(12, x, true);
    v.setFloat32(16, y, true);
    v.setFloat32(20, z, true);
    return b;
}

function padHeader(nodes: number, links: number): Uint8Array {
    const b = new Uint8Array(12);
    const v = new DataView(b.buffer);
    v.setUint32(4, nodes, true);
    v.setUint32(8, links, true);
    return b;
}

describe('readPadNodes', () => {
    it('reads the main table, skips links, then reads the extra table as float32', () => {
        const extraCount = new Uint8Array(4);
        new DataView(extraCount.buffer).setUint32(0, 1, true);
        const pad = concat([
            padHeader(1, 1),
            padNode(1.5, -2, 3),
            new Uint8Array(20),
            extraCount,
            padNode(0.1, 0, 0),
        ]);
        const nodes = readPadNodes(pad);
        expect(nodes).toHaveLength(2);
        expect(nodes[0]).toEqual({ x: 1.5, y: -2, z: 3 });
        /* struct "f" widens float32 to double, so 0.1 comes back as the float32 neighbour. */
        expect(nodes[1]?.x).toBe(Math.fround(0.1));
    });

    it('treats a missing extra table as empty', () => {
        expect(readPadNodes(concat([padHeader(1, 0), padNode(1, 2, 3)]))).toHaveLength(1);
    });

    it('reads a pad that sits inside a larger buffer from its own start', () => {
        const whole = concat([new Uint8Array(8), padHeader(1, 0), padNode(4, 5, 6)]);
        expect(readPadNodes(whole.subarray(8))).toEqual([{ x: 4, y: 5, z: 6 }]);
    });
});

describe('readPadRecords', () => {
    it('finds each node, main table and extra table, by its own id', () => {
        const pads = readPadRecords(makePad([[1, 2, 3], [4, 5, 6]], [[7, 8, 9]]));
        expect([...pads.keys()]).toEqual([1000, 1001, 9001]);
        expect(pads.get(1001)).toEqual({ x: 4, y: 5, z: 6 });
        expect(pads.get(9001)).toEqual({ x: 7, y: 8, z: 9 });
    });

    it('refuses a pad file holding an id twice', () => {
        const pad = makePad([[1, 2, 3], [4, 5, 6]]);
        new DataView(pad.buffer).setInt32(12 + 32, 1000, true);
        expect(() => readPadRecords(pad)).toThrow('pad 1000 is in the pad file twice');
    });
});

describe('readPadGraph', () => {
    const NODES = [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
    ] as const;

    it("MAP-02: reads the main table's nodes and the open links, by place, saying which go one way", () => {
        const pad = makePad(NODES, [[0, 0, 0]], [
            { from: 1000, to: 1002, flags: 0x10000 },
            { from: 1002, to: 1001, flags: 0x10002 },
            /* a door's flag (0x4) and the rest say nothing about the way */
            { from: 1001, to: 1000, flags: 0x10004 },
            /* closed: the game's characters don't walk it */
            { from: 1000, to: 1001, flags: 0x2 },
        ]);
        expect(readPadGraph(pad)).toEqual({
            nodes: [
                { x: 1, y: 2, z: 3 },
                { x: 4, y: 5, z: 6 },
                { x: 7, y: 8, z: 9 },
            ],
            links: [
                { from: 0, to: 2, oneWay: false },
                { from: 2, to: 1, oneWay: true },
                { from: 1, to: 0, oneWay: false },
            ],
        });
    });

    it('refuses a link to a node that is not in the main table', () => {
        const pad = makePad(NODES, [[0, 0, 0]], [{ from: 1000, to: 9001, flags: 0x10000 }]);
        expect(() => readPadGraph(pad)).toThrow("a pathing link names node 9001, which isn't there");
    });
});
