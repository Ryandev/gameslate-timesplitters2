/*
 * Story pin positions, read from the player's TimeSplitters2.exe: each Story level has a setup
 * struct in the exe's data with a list of props (64-byte entries, position at +12) and a list of
 * points (40-byte entries, position at +16). A committed pin names the entries it stands on
 * (stages.ts); its position is their middle, rounded to 0.1 m.
 *
 * A prop's flags word (+4) says which difficulties it is placed on: 0x80 Easy, 0x100 Normal,
 * 0x200 Hard. Checked against four walkthrough counts: Wild West's wanted posters (3 Easy, 5
 * Normal), AtomSmasher's bombs (4 Easy, 5 Normal), Chicago's whisky barrels (3 Easy, 4 Normal)
 * and the wagon you may simply shoot on Easy (Easy only). A point's flags word (+4) holds the same
 * bits: level load passes each point's +4 to the props' placement check (0x14114ffea, then
 * 0x14114dcc8, which in Story tests 0x80, 0x100 or 0x200 by the difficulty, 0x14114dd6a-dd91).
 * That check also places an entry whatever its bits under two global modes, and holds back one
 * with 0x40000 or 0x80000 by the player count; the read takes single-player Story, and no pinned
 * entry carries those bits.
 */
import type { PeImage } from '../exe.js';
import { num, pyRound } from '../py/py.js';
import { STORY_PINS } from '../stages.js';
import type { PinSource, PlacedPin } from '../stages.js';

/** The build these addresses were read from: the one the live source attaches to. */
export const PINS_BUILD_ID = '8a9aa6d976cb69489e87c4330cf86369';

/* Each Story level's setup struct, by level id (virtual addresses at the preferred image base). */
export const STORY_SETUP_VA: ReadonlyMap<number, bigint> = new Map([
    [35, 0x142533860n],
    [20, 0x142572cf0n],
    [34, 0x142542d00n],
    [40, 0x14254b1b0n],
    [38, 0x14253ddd0n],
    [32, 0x142577230n],
    [31, 0x1425249e0n],
    [48, 0x1425516f0n],
    [41, 0x14255a960n],
    [39, 0x142563be0n],
]);

/* Where each list's pointer and count sit in the setup, and its entries' layout. */
const LISTS: Record<PinSource['list'], { field: number; stride: number; position: number }> = {
    props: { field: 0x10, stride: 64, position: 12 },
    points: { field: 0xb0, stride: 40, position: 16 },
};
/* a list field: u64 pointer, u32 count */
export const LIST_FIELD_BYTES = 12;
const POSITION_BYTES = 12;
const FLAGS_OFFSET = 4;
/* the placement check's difficulty bits (0x14114dcc8), for props, points and pickups */
export const DIFFICULTY_BITS: readonly (readonly [string, number])[] = [
    ['easy', 0x80],
    ['normal', 0x100],
    ['hard', 0x200],
];

export const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const round1 = (x: number): number => num(pyRound(x, 1));

type Vec = readonly [number, number, number];

interface Entry {
    position: Vec;
    /** the difficulties the entry is placed on */
    difficulties: readonly string[];
}

function readEntry(exe: PeImage, setup: bigint, { list, index }: PinSource): Entry {
    const layout = LISTS[list];
    const field = viewOf(exe.readVa(setup + BigInt(layout.field), LIST_FIELD_BYTES));
    const pointer = field.getBigUint64(0, true);
    const count = field.getUint32(8, true);
    if (index >= count) throw new Error(`setup ${list} has ${count} entries, not ${index + 1}`);
    const entry = pointer + BigInt(index * layout.stride);
    const p = viewOf(exe.readVa(entry + BigInt(layout.position), POSITION_BYTES));
    const position: Vec = [p.getFloat32(0, true), p.getFloat32(4, true), p.getFloat32(8, true)];
    const flags = viewOf(exe.readVa(entry + BigInt(FLAGS_OFFSET), 4)).getUint32(0, true);
    const difficulties = DIFFICULTY_BITS.filter(([, bit]) => (flags & bit) !== 0).map(([d]) => d);
    if (difficulties.length === 0) throw new Error(`setup ${list}[${index}] is placed on no difficulty`);
    return { position, difficulties };
}

/* The difficulties a pin's entries share, or undefined when it stands on every difficulty. */
function pinDifficulties(id: string, entries: readonly Entry[]): readonly string[] | undefined {
    const sets = entries.map(e => e.difficulties.join(','));
    if (new Set(sets).size > 1) {
        throw new Error(`pin ${id} stands on entries placed on different difficulties`);
    }
    const shared = entries[0]?.difficulties;
    return shared === undefined || shared.length === DIFFICULTY_BITS.length ? undefined : shared;
}

/** A Story level's pins at their positions in the player's exe. */
export function readStoryPins(exe: PeImage, levelId: number): PlacedPin[] {
    if (exe.buildId !== PINS_BUILD_ID) {
        throw new Error(`pins are read from TimeSplitters2.exe build ${PINS_BUILD_ID}, not ${exe.buildId}`);
    }
    const setup = STORY_SETUP_VA.get(levelId);
    const pins = STORY_PINS.get(levelId);
    if (setup === undefined || pins === undefined) throw new Error(`No Story pins for level ${levelId}`);
    return pins.map(({ from, ...pin }) => {
        if (from.length === 0) throw new Error(`pin ${pin.id} stands on no setup entry`);
        const entries = from.map(source => readEntry(exe, setup, source));
        const mid = (axis: 0 | 1 | 2): number =>
            round1(entries.reduce((sum, e) => sum + e.position[axis], 0) / entries.length);
        const difficulties = pinDifficulties(pin.id, entries);
        return { ...pin, world: [mid(0), mid(1), mid(2)], ...(difficulties ? { difficulties } : {}) };
    });
}
