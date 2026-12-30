/*
 * The Story objectives' own labels, read from the player's TimeSplitters2.exe on their PC (the
 * game's text is never committed: data-licensing.md). Each level's setup holds its objectives
 * (setup + 0x130 a pointer, + 0x138 a count; 0x30-byte entries, a text id at + 0x00), and the
 * live objective i is objective i of that list: 0x14110cf9c and 0x14110d7c8 set
 * `objectivesArrayPtr` and its count from exactly these two fields of the current level's setup
 * (0x14114d5fc(levelId)). A text id (`stringId`, offsets.ts) indexes the English text table, the
 * first of the per-language tables at 0x1424e2430 and the only one this build carries: the game
 * loads `[0x1424e2430 + language * 8]`, then a text as `[table + id * 8]` (0x14110d94e-0x14110d963,
 * text 0x529).
 * Checked on build 8a9aa6d9… (2026-12-23): each of the 72 Story objectives gives a label, every
 * level's count is its registry list's, each level's Time Crystal objective (decode.ts) is
 * the one whose label names the crystal, and 52 of the labels are the Prima guide's
 * objective lines for that mission (the rest it words differently).
 */
import { Bytes } from '@mabelguide/sdk';
import type { PeImage } from './exe.js';
import { PINS_BUILD_ID, STORY_SETUP_VA } from './map/pins.js';
import { TS2_OFFSETS as O } from './offsets.js';

const OBJECTIVES_FIELD = 0x130;
const LIST_FIELD_BYTES = 12;
const ENGLISH_TEXT_TABLE_VA = 0x1424e2440n;
const POINTER_BYTES = 8;
/* the longest objective label is 52 bytes; a label is read a chunk at a time, up to a bound, so
 * a missing terminator stops the read (a label within a chunk of its section's end would be
 * refused: none of the pinned build's is) */
const LABEL_CHUNK_BYTES = 64;
const MAX_LABEL_BYTES = 256;
/* a sanity bound, not the table's end: about 0x500 entries hold the Story text */
const MAX_TEXT_ID = 0x4000;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

function readCString(exe: PeImage, va: bigint): string {
    const label = new Uint8Array(MAX_LABEL_BYTES);
    for (let at = 0; at < MAX_LABEL_BYTES; at += LABEL_CHUNK_BYTES) {
        const chunk = exe.readVa(va + BigInt(at), LABEL_CHUNK_BYTES);
        const end = chunk.indexOf(0);
        label.set(end < 0 ? chunk : chunk.subarray(0, end), at);
        if (end >= 0) return new Bytes(label).toString('latin1', 0, at + end);
    }
    throw new Error(`no label ends within ${MAX_LABEL_BYTES} bytes of 0x${va.toString(16)}`);
}

/* The game breaks a label over lines for its HUD ("Drain the …\nbarrels"); one line here. */
const oneLine = (label: string): string => label.replace(/\s+/g, ' ').trim();

function readLabel(exe: PeImage, textId: number): string {
    if (textId <= 0 || textId > MAX_TEXT_ID) throw new Error(`objective text id ${textId} is outside the text table`);
    const entry = ENGLISH_TEXT_TABLE_VA + BigInt(textId * POINTER_BYTES);
    const pointer = viewOf(exe.readVa(entry, POINTER_BYTES)).getBigUint64(0, true);
    if (pointer === 0n) throw new Error(`objective text id ${textId} has no text`);
    const label = oneLine(readCString(exe, pointer));
    if (label === '') throw new Error(`objective text id ${textId} is empty`);
    return label;
}

/** A Story level's objective labels, objective i at index i (the live `obj_<i>`). */
export function readObjectiveLabels(exe: PeImage, levelId: number): string[] {
    if (exe.buildId !== PINS_BUILD_ID) {
        throw new Error(`objective labels are read from TimeSplitters2.exe build ${PINS_BUILD_ID}, not ${exe.buildId}`);
    }
    const setup = STORY_SETUP_VA.get(levelId);
    if (setup === undefined) throw new Error(`No Story setup for level ${levelId}`);
    const field = viewOf(exe.readVa(setup + BigInt(OBJECTIVES_FIELD), LIST_FIELD_BYTES));
    const list = field.getBigUint64(0, true);
    const count = field.getUint32(8, true);
    return Array.from({ length: count }, (_, i) => {
        const entry = list + BigInt(i * O.objective.stride + O.objective.stringId);
        return readLabel(exe, viewOf(exe.readVa(entry, 4)).getUint32(0, true));
    });
}
