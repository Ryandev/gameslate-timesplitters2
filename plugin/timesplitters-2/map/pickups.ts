/*
 * The Story levels' weapon, ammo and armour pickups, read from the player's TimeSplitters2.exe
 * and placed by the level's pad file, on their PC (positions are game-traced: data-licensing.md).
 *
 * Each Story setup lists its pickups at + 0x20 (a pointer, a count at + 0x28; 32-byte entries),
 * which level load walks to spawn them (0x14114ec50: 0x14114eda3 loads the list, 0x14114f047
 * steps 0x20, 0x14114f055 ends at the count). An entry: + 0x00 flags, through the props' own
 * placement check (0x14114edde → 0x14114dcc8: 0x80 Easy, 0x100 Normal, 0x200 Hard; 0x80000 two
 * players only); + 0x04 its kind (2 a weapon, 0x40 ammo for one, 0x10 armour; the kind picks
 * the definition table at 0x1411f1e50); + 0x08 an index, for a weapon or its ammo into the
 * level's loadout (`0x14251c070 + setup[+4] * 0x44`, a count at + 4, weapon ids from + 8; an
 * index past the count, or a weapon id of 0, spawns nothing: 0x14114e330); + 0x18 the pad it
 * stands on (-1: none, skipped). The loop skips more under global modes this reader doesn't
 * read, taken as off in a Story run and not proved so (a PC check, #3): a weapon at index 0 while
 * 0x143f2f958 has 0x400 (0x14114e35c), armour while 0x143f2f950 is 0xd or 0xe (0x14114eeca).
 * A loadout's weapon g is the plugin's item `TS2_ITEM_IDS[g + 1]`, the step the owned-weapons
 * array reads (source.ts): checked on build 8a9aa6d9… (2026-12-23), where every Story loadout
 * weapon's model file is the weapon its item id names. Mission items (kind 0x200) have their
 * objective pins; the one other kind a Story level uses (0x100, Planet X) isn't known. Any
 * other kind is refused: this build's Story setups use only these five.
 */
import type { PeImage } from '../exe.js';
import { TS2_ITEM_IDS } from '../ids.js';
import { ITEMS_CATALOG } from '../items.js';
import type { Vec3 } from './pak.js';
import { DIFFICULTY_BITS, LIST_FIELD_BYTES, PINS_BUILD_ID, STORY_SETUP_VA, viewOf } from './pins.js';

const PICKUPS_FIELD = 0x20;
const LOADOUT_INDEX_FIELD = 0x04;
const ENTRY_BYTES = 0x20;
const LOADOUT_TABLE_VA = 0x14251c070n;
const LOADOUT_BYTES = 0x44;
const LOADOUT_IDS_OFFSET = 8;
/* the pad field of an entry that stands on none */
const NO_PAD = -1;
const TWO_PLAYERS_ONLY = 0x80000;
const KIND_WEAPON = 2;
const KIND_AMMO = 0x40;
const KIND_ARMOUR = 0x10;
/* mission items, pinned as their objectives; Planet X's unknown kind */
const KINDS_WITHOUT_PINS = new Set([0x200, 0x100]);
/* a loadout slot the game leaves empty (0x14114e382) */
const NO_WEAPON = 0;

export type PickupKind = 'weapon' | 'ammo' | 'armour';

/** A pickup with its position, read from the player's exe and pad file. */
export interface PlacedPickup {
    id: string;
    kind: PickupKind;
    label: string;
    world: readonly [number, number, number];
    /** the difficulties it is placed on, when not every one */
    difficulties?: readonly string[];
}

function itemName(gameWeaponId: number): string {
    const id = TS2_ITEM_IDS[gameWeaponId + 1];
    const entry = id === undefined ? undefined : ITEMS_CATALOG[id];
    if (entry === undefined) throw new Error(`loadout weapon ${gameWeaponId} names no item`);
    return entry.name;
}

function readLoadout(exe: PeImage, setup: bigint): number[] {
    const index = viewOf(exe.readVa(setup + BigInt(LOADOUT_INDEX_FIELD), 4)).getUint32(0, true);
    const loadout = LOADOUT_TABLE_VA + BigInt(index * LOADOUT_BYTES);
    const v = viewOf(exe.readVa(loadout, LOADOUT_BYTES));
    const count = v.getUint32(4, true);
    if (LOADOUT_IDS_OFFSET + count * 4 > LOADOUT_BYTES) throw new Error(`loadout ${index} lists ${count} weapons`);
    return Array.from({ length: count }, (_, i) => v.getUint32(LOADOUT_IDS_OFFSET + i * 4, true));
}

/* the pickup's label, or null for a kind that gets no pin or a loadout index the game skips */
function labelOf(kind: number, index: number, loadout: readonly number[]): { kind: PickupKind; label: string } | null {
    if (kind === KIND_ARMOUR) return { kind: 'armour', label: 'Armour' };
    if (KINDS_WITHOUT_PINS.has(kind)) return null;
    if (kind !== KIND_WEAPON && kind !== KIND_AMMO) throw new Error(`pickup kind 0x${kind.toString(16)} isn't known`);
    const weapon = loadout[index];
    if (weapon === undefined || weapon === NO_WEAPON) return null;
    return kind === KIND_WEAPON
        ? { kind: 'weapon', label: itemName(weapon) }
        : { kind: 'ammo', label: `${itemName(weapon)} ammo` };
}

/** A Story level's weapon, ammo and armour pickups, at their pads in the level's pad file. */
export function readStoryPickups(exe: PeImage, levelId: number, pads: ReadonlyMap<number, Vec3>): PlacedPickup[] {
    if (exe.buildId !== PINS_BUILD_ID) {
        throw new Error(`pickups are read from TimeSplitters2.exe build ${PINS_BUILD_ID}, not ${exe.buildId}`);
    }
    const setup = STORY_SETUP_VA.get(levelId);
    if (setup === undefined) throw new Error(`No Story setup for level ${levelId}`);
    const loadout = readLoadout(exe, setup);
    const field = viewOf(exe.readVa(setup + BigInt(PICKUPS_FIELD), LIST_FIELD_BYTES));
    const list = field.getBigUint64(0, true);
    const count = field.getUint32(8, true);
    const out: PlacedPickup[] = [];
    for (let i = 0; i < count; i++) {
        const e = viewOf(exe.readVa(list + BigInt(i * ENTRY_BYTES), ENTRY_BYTES));
        const flags = e.getUint32(0, true);
        const pad = e.getInt32(0x18, true);
        const what = labelOf(e.getUint32(4, true), e.getUint32(8, true), loadout);
        const difficulties = DIFFICULTY_BITS.filter(([, bit]) => (flags & bit) !== 0).map(([d]) => d);
        /* what the game doesn't spawn in a one-player Story run */
        if (what === null || pad === NO_PAD || (flags & TWO_PLAYERS_ONLY) !== 0 || difficulties.length === 0) continue;
        const at = pads.get(pad);
        if (at === undefined) throw new Error(`level ${levelId} pickup ${i} stands on pad ${pad}, which the pad file lacks`);
        out.push({
            id: `pickup_${i}`,
            ...what,
            world: [at.x, at.y, at.z],
            ...(difficulties.length < DIFFICULTY_BITS.length ? { difficulties } : {}),
        });
    }
    return out;
}
