/*
 * A hand-made TimeSplitters2.exe for tests: a PE32+ image whose one section holds the CodeView
 * record, the English text table and each Story level's setup at the addresses map/pins.ts and
 * objective-labels.ts read, with prop and point lists at positions the test chooses and
 * objectives whose labels it chooses.
 */
import { PINS_BUILD_ID, STORY_SETUP_VA } from '../map/pins.js';
import { STORY_MISSIONS } from '../stages.js';

type Vec = readonly [number, number, number];

export interface SetupLists {
    props: readonly Vec[];
    points: readonly Vec[];
    /** props' flags words by index; a prop not named is on every difficulty */
    propFlags?: Readonly<Record<number, number>>;
    /** points' flags words by index; a point not named is on every difficulty */
    pointFlags?: Readonly<Record<number, number>>;
    /**
     * the setup's objectives: a label (given a text id and written to the text table) or a raw
     * text id; by default one made-up label per objective the mission lists
     */
    objectives?: readonly (string | { textId: number })[];
    /** the setup's pickups (none by default) */
    pickups?: readonly FixturePickup[];
    /** the level's loadout: game weapon ids, which a weapon or ammo pickup's index picks */
    loadout?: readonly number[];
}

export interface FixturePickup {
    flags: number;
    kind: number;
    index: number;
    pad: number;
}

/* made-up labels, one per objective the registry lists for the level */
const defaultObjectives = (levelId: number): string[] =>
    (STORY_MISSIONS.find(m => m.levelId === levelId)?.objectives ?? []).map(
        (_, i) => `Test objective ${i + 1}\nof level ${levelId}`,
    );

/* an entry placed on Easy, Normal and Hard */
const ALL_DIFFICULTIES = 0x380;

const IMAGE_BASE = 0x140000000n;
const PE_OFFSET = 0x40;
const OPT_SIZE = 240;
const SECTION_TABLE = PE_OFFSET + 24 + OPT_SIZE;
const RAW_OFFSET = 0x200;
const SECTION_RVA = 0x24e0000;
const SECTION_BYTES = 0xc0000;
const DEBUG_RVA = SECTION_RVA;
const RSDS_RVA = SECTION_RVA + 0x100;
/* the lists go after the last setup */
const LISTS_RVA = 0x2578000;
const TEXT_TABLE_RVA = 0x24e2440;
const OBJECTIVES_FIELD = 0x130;
const OBJECTIVE_STRIDE = 0x30;
const FIRST_TEXT_ID = 0x430;
const PICKUPS_FIELD = 0x20;
const PICKUP_BYTES = 0x20;
const LOADOUT_TABLE_RVA = 0x251c070;
const LOADOUT_BYTES = 0x44;

const hexBytes = (hex: string): number[] => hex.match(/../g)?.map(h => parseInt(h, 16)) ?? [];

export function makeTs2Exe(
    lists: (levelId: number) => SetupLists,
    buildId: string | null = PINS_BUILD_ID,
): Uint8Array {
    const file = new Uint8Array(RAW_OFFSET + SECTION_BYTES);
    const v = new DataView(file.buffer);
    const at = (rva: number): number => RAW_OFFSET + rva - SECTION_RVA;
    file.set([0x4d, 0x5a]);
    v.setUint32(0x3c, PE_OFFSET, true);
    file.set([0x50, 0x45, 0, 0], PE_OFFSET);
    v.setUint16(PE_OFFSET + 4, 0x8664, true);
    v.setUint16(PE_OFFSET + 6, 1, true);
    v.setUint16(PE_OFFSET + 20, OPT_SIZE, true);
    const opt = PE_OFFSET + 24;
    v.setUint16(opt, 0x20b, true);
    v.setBigUint64(opt + 24, IMAGE_BASE, true);
    v.setUint32(opt + 108, 16, true);
    if (buildId !== null) {
        v.setUint32(opt + 112 + 6 * 8, DEBUG_RVA, true);
        v.setUint32(opt + 112 + 6 * 8 + 4, 28, true);
        v.setUint32(at(DEBUG_RVA) + 12, 2, true);
        v.setUint32(at(DEBUG_RVA) + 16, 24, true);
        v.setUint32(at(DEBUG_RVA) + 20, RSDS_RVA, true);
        v.setUint32(at(DEBUG_RVA) + 24, at(RSDS_RVA), true);
        file.set([0x52, 0x53, 0x44, 0x53, ...hexBytes(buildId)], at(RSDS_RVA));
    }
    v.setUint32(SECTION_TABLE + 8, SECTION_BYTES, true);
    v.setUint32(SECTION_TABLE + 12, SECTION_RVA, true);
    v.setUint32(SECTION_TABLE + 16, SECTION_BYTES, true);
    v.setUint32(SECTION_TABLE + 20, RAW_OFFSET, true);

    let next = LISTS_RVA;
    const writeList = (
        setupRva: number,
        field: number,
        stride: number,
        pos: number,
        vecs: readonly Vec[],
        flags?: (i: number) => number,
    ) => {
        v.setBigUint64(at(setupRva + field), IMAGE_BASE + BigInt(next), true);
        v.setUint32(at(setupRva + field + 8), vecs.length, true);
        vecs.forEach(([x, y, z], i) => {
            if (flags) v.setUint32(at(next + i * stride + 4), flags(i), true);
            const e = at(next + i * stride + pos);
            v.setFloat32(e, x, true);
            v.setFloat32(e + 4, y, true);
            v.setFloat32(e + 8, z, true);
        });
        next += vecs.length * stride;
    };
    let textId = FIRST_TEXT_ID;
    const writeText = (label: string): number => {
        const id = textId++;
        v.setBigUint64(at(TEXT_TABLE_RVA + id * 8), IMAGE_BASE + BigInt(next), true);
        file.set([...label].map(c => c.charCodeAt(0)), at(next));
        next += label.length + 1;
        return id;
    };
    const writeObjectives = (setupRva: number, objectives: readonly (string | { textId: number })[]) => {
        const list = next;
        next += objectives.length * OBJECTIVE_STRIDE;
        v.setBigUint64(at(setupRva + OBJECTIVES_FIELD), IMAGE_BASE + BigInt(list), true);
        v.setUint32(at(setupRva + OBJECTIVES_FIELD + 8), objectives.length, true);
        objectives.forEach((o, i) => {
            const id = typeof o === 'string' ? writeText(o) : o.textId;
            v.setUint32(at(list + i * OBJECTIVE_STRIDE), id, true);
        });
    };
    const writePickups = (setupRva: number, slot: number, pickups: readonly FixturePickup[], loadout: readonly number[]) => {
        v.setUint32(at(setupRva + 4), slot, true);
        const loadoutAt = at(LOADOUT_TABLE_RVA + slot * LOADOUT_BYTES);
        v.setUint32(loadoutAt + 4, loadout.length, true);
        loadout.forEach((g, i) => v.setUint32(loadoutAt + 8 + i * 4, g, true));
        v.setBigUint64(at(setupRva + PICKUPS_FIELD), IMAGE_BASE + BigInt(next), true);
        v.setUint32(at(setupRva + PICKUPS_FIELD + 8), pickups.length, true);
        pickups.forEach((p, i) => {
            const e = at(next + i * PICKUP_BYTES);
            v.setUint32(e, p.flags, true);
            v.setUint32(e + 4, p.kind, true);
            v.setUint32(e + 8, p.index, true);
            v.setInt32(e + 0x18, p.pad, true);
        });
        next += pickups.length * PICKUP_BYTES;
    };
    let slot = 0;
    for (const [levelId, va] of STORY_SETUP_VA) {
        const setupRva = Number(va - IMAGE_BASE);
        const { props, points, propFlags, pointFlags, objectives, pickups, loadout } = lists(levelId);
        writePickups(setupRva, slot++, pickups ?? [], loadout ?? []);
        writeList(setupRva, 0x10, 64, 12, props, i => propFlags?.[i] ?? ALL_DIFFICULTIES);
        writeList(setupRva, 0xb0, 40, 16, points, i => pointFlags?.[i] ?? ALL_DIFFICULTIES);
        writeObjectives(setupRva, objectives ?? defaultObjectives(levelId));
    }
    if (next > SECTION_RVA + SECTION_BYTES) throw new Error('fixture lists overflow the section');
    return file;
}

/** Lists of `n` props and points far outside any level, with some entries placed. */
export function farLists(
    placed: { props?: Record<number, Vec>; points?: Record<number, Vec> } = {},
    n = 200,
): SetupLists {
    const far: Vec = [5000, 0, 5000];
    return {
        props: Array.from({ length: n }, (_, i) => placed.props?.[i] ?? far),
        points: Array.from({ length: 40 }, (_, i) => placed.points?.[i] ?? far),
    };
}
