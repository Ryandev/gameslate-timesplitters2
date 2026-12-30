/* Hand-made inputs for tests: a player's file from bytes, and a P8CK pak built from entries. */
import type { InputFile } from '@mabelguide/sdk';

export function bytesInput(name: string, bytes: Uint8Array): InputFile {
    return {
        name,
        size: bytes.length,
        read(offset, length) {
            if (offset < 0 || length < 0 || offset + length > bytes.length) {
                throw new Error(`a read past the end of ${name}`);
            }
            return bytes.slice(offset, offset + length);
        },
    };
}

export const latin1 = (s: string): Uint8Array => Uint8Array.from(s, c => c.charCodeAt(0));

export function concat(parts: readonly Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

/* A P8CK as the game lays it out: header, data, names, then the directory. */
export function makePak(entries: ReadonlyArray<readonly [string, Uint8Array]>): Uint8Array {
    const datas = entries.map(([, d]) => d);
    const names = concat(entries.map(([n]) => latin1(`${n}\0`)));
    const strOff = 16 + datas.reduce((s, d) => s + d.length, 0);
    const dirOff = strOff + names.length;
    const header = new Uint8Array(16);
    const hv = new DataView(header.buffer);
    header.set(latin1('P8CK'));
    hv.setUint32(4, dirOff, true);
    hv.setUint32(8, entries.length, true);
    hv.setUint32(12, strOff, true);
    const dir = new Uint8Array(12 * entries.length);
    const dv = new DataView(dir.buffer);
    let nameOff = 0;
    let off = 16;
    entries.forEach(([n, d], i) => {
        dv.setUint32(i * 12, nameOff, true);
        dv.setUint32(i * 12 + 4, d.length, true);
        dv.setUint32(i * 12 + 8, off, true);
        nameOff += n.length + 1;
        off += d.length;
    });
    return concat([header, ...datas, names, dir]);
}
