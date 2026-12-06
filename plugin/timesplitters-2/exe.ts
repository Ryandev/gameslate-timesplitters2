/*
 * The player's `TimeSplitters2.exe` (the TS2 Redux build inside Homefront), read by range in the
 * asset sandbox: its PE headers, its CodeView build id (the GUID the live source matches), and
 * reads of its data by virtual address.
 */
import type { InputFile } from '@gameslate/sdk';

const DOS_HEADER_BYTES = 64;
const PE_OFFSET_FIELD = 0x3c;
const NT_HEADER_BYTES = 24;
const PE32_PLUS_MAGIC = 0x020b;
const OPT_IMAGE_BASE = 24;
const OPT_DIR_COUNT = 108;
const OPT_DIRS = 112;
const DEBUG_DIRECTORY = 6;
const SECTION_HEADER_BYTES = 40;
const DEBUG_ENTRY_BYTES = 28;
const CODEVIEW_TYPE = 2;
const RSDS_GUID_BYTES = 16;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const hex = (b: Uint8Array): string => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

interface Section {
    rva: number;
    rawSize: number;
    rawOffset: number;
}

/** A PE32+ image read by range. */
export interface PeImage {
    /** the CodeView RSDS GUID as 32 hex digits, or null when the image has none */
    buildId: string | null;
    /** the bytes at a virtual address (the image loaded at its preferred base) */
    readVa(va: bigint, length: number): Uint8Array;
}

function fileOffsetOf(sections: readonly Section[], rva: number, length: number): number | null {
    const s = sections.find(x => rva >= x.rva && rva + length <= x.rva + x.rawSize);
    return s ? s.rawOffset + rva - s.rva : null;
}

function readSections(file: InputFile, at: number, count: number): Section[] {
    const table = viewOf(file.read(at, count * SECTION_HEADER_BYTES));
    return Array.from({ length: count }, (_, i) => ({
        rva: table.getUint32(i * SECTION_HEADER_BYTES + 12, true),
        rawSize: table.getUint32(i * SECTION_HEADER_BYTES + 16, true),
        rawOffset: table.getUint32(i * SECTION_HEADER_BYTES + 20, true),
    }));
}

function readBuildId(file: InputFile, sections: readonly Section[], opt: DataView): string | null {
    if (opt.getUint32(OPT_DIR_COUNT, true) <= DEBUG_DIRECTORY) return null;
    const rva = opt.getUint32(OPT_DIRS + DEBUG_DIRECTORY * 8, true);
    const size = opt.getUint32(OPT_DIRS + DEBUG_DIRECTORY * 8 + 4, true);
    const at = fileOffsetOf(sections, rva, size);
    if (at === null || size < DEBUG_ENTRY_BYTES) return null;
    const dir = viewOf(file.read(at, size));
    for (let off = 0; off + DEBUG_ENTRY_BYTES <= size; off += DEBUG_ENTRY_BYTES) {
        if (dir.getUint32(off + 12, true) !== CODEVIEW_TYPE) continue;
        const ptr = dir.getUint32(off + 24, true);
        if (ptr + 4 + RSDS_GUID_BYTES > file.size) continue;
        const cv = file.read(ptr, 4 + RSDS_GUID_BYTES);
        const magic = Array.from(cv.subarray(0, 4), (c) => String.fromCharCode(c)).join('');
        if (magic === 'RSDS') return hex(cv.subarray(4));
    }
    return null;
}

/** The image's headers, or null for a file that isn't a PE32+ image. */
export function openPe(file: InputFile): PeImage | null {
    if (file.size < DOS_HEADER_BYTES) return null;
    const dos = file.read(0, DOS_HEADER_BYTES);
    if (dos[0] !== 0x4d || dos[1] !== 0x5a) return null;
    const peOffset = viewOf(dos).getUint32(PE_OFFSET_FIELD, true);
    if (peOffset + NT_HEADER_BYTES + OPT_DIRS > file.size) return null;
    const nt = viewOf(file.read(peOffset, NT_HEADER_BYTES));
    if (nt.getUint32(0, true) !== 0x00004550) return null;
    const sectionCount = nt.getUint16(6, true);
    const optSize = nt.getUint16(20, true);
    if (optSize < OPT_DIRS + (DEBUG_DIRECTORY + 1) * 8) return null;
    const opt = viewOf(file.read(peOffset + NT_HEADER_BYTES, optSize));
    if (opt.getUint16(0, true) !== PE32_PLUS_MAGIC) return null;
    const imageBase = opt.getBigUint64(OPT_IMAGE_BASE, true);
    const sections = readSections(file, peOffset + NT_HEADER_BYTES + optSize, sectionCount);
    return {
        buildId: readBuildId(file, sections, opt),
        readVa(va, length) {
            const at = fileOffsetOf(sections, Number(va - imageBase), length);
            if (at === null) {
                throw new Error(`${file.name}: 0x${va.toString(16)} is not in the image's file data`);
            }
            return file.read(at, length);
        },
    };
}
