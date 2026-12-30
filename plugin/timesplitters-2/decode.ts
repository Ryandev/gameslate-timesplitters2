import type {
    EnemyActor,
    GamePhase,
    GameState,
    NpcActor,
    ObjectiveProgress,
    ObjectiveStatus,
    Position3D,
} from '@mabelguide/sdk';
import { MENU_LEVEL_IDS, TS2_DIFFICULTY_IDS, TS2_ITEM_IDS, TS2_LEVEL_IDS } from './ids.js';
import { shooterMeterCounters } from './catalogue.js';

/* What the memory source reads each tick, already split into plain fields (see source.ts). */
export interface TimeSplitters2RawSnapshot {
    timestamp: number;
    frame: number;
    levelId: number;
    gameMode: number;
    difficulty: number;
    pauseState: number;
    hasLocalPlayer: boolean;
    playerState: number;
    pos: { x: number; y: number; z: number } | null;
    yawDeg: number;
    roomId: number | undefined;
    /** null when the player's entity (health) or character (armour) wasn't read */
    health: number | null;
    maxHealth: number | null;
    armor: number | null;
    maxArmor: number | null;
    rightWeaponId: number;
    leftWeaponId: number;
    /** null when the player's character wasn't read (no local player, or its chr unread) */
    carriedItemIds: number[] | null;
    objectiveStatuses: number[];
    objectiveProgress?: Record<string, RawObjectiveProgress>;
    enemies?: EnemyActor[];
    npcs?: NpcActor[];
}

/*
 * A count as read: `held` when the game keeps the count itself (a counter and its target in
 * memory), `reckoned` when we work it out (entities at 0 health, two flags, a total less what's
 * left, or a target we set), which can drift from what the game counted.
 */
export type RawObjectiveProgress = ObjectiveProgress & { count: 'held' | 'reckoned' };

/* Level ids for the loader and the two cutscene players. */
const LEVEL_LOADING = 103;
const CUTSCENE_LEVELS = new Set([104, 106]);
/* Game modes */
const MODE_FRONTEND = 0;
const MODE_ARCADE = new Set([1, 2]);
export const MODE_STORY = 4;
const MODE_CHALLENGE = 8;
/* Player states that play a scripted sequence. */
const SCRIPTED_PLAYER_STATES = new Set([6, 8]);
/* objective.status values (offsets.ts). */
const OBJECTIVE_FAILED = 4;
const OBJECTIVE_COMPLETE = 5;
const MAX_ABS_COORD = 100000;
const MIN_ARMOR = 0.01;
const POSITIONED_PHASES = new Set<GamePhase>(['in_stage', 'paused', 'cutscene']);
const ACTOR_PHASES = new Set<GamePhase>(['in_stage', 'paused']);

/* The Time Crystal objective of each Story level. */
export const CRYSTAL_OBJECTIVE_BY_LEVEL: ReadonlyMap<number, string> = new Map([
    [35, 'obj_8'],
    [20, 'obj_8'],
    [34, 'obj_4'],
    [40, 'obj_3'],
    [38, 'obj_7'],
    [32, 'obj_5'],
    [31, 'obj_2'],
    [48, 'obj_1'],
    [41, 'obj_4'],
    [39, 'obj_3'],
]);

function isMenu(snap: TimeSplitters2RawSnapshot): boolean {
    return (
        snap.gameMode === MODE_FRONTEND ||
        MENU_LEVEL_IDS.has(snap.levelId) ||
        snap.levelId < 0 ||
        !snap.hasLocalPlayer
    );
}

function phaseFor(snap: TimeSplitters2RawSnapshot): GamePhase {
    if (snap.levelId === LEVEL_LOADING) return 'loading';
    if (CUTSCENE_LEVELS.has(snap.levelId)) return 'cutscene';
    if (isMenu(snap)) return 'menu';
    if (snap.pauseState !== 0) return 'paused';
    if (SCRIPTED_PLAYER_STATES.has(snap.playerState)) return 'cutscene';
    return 'in_stage';
}

const round = (v: number, places: number): number => Math.round(v * 10 ** places) / 10 ** places;

function positionFor(snap: TimeSplitters2RawSnapshot, phase: GamePhase): Position3D | null {
    const pos = snap.pos;
    if (!pos || !POSITIONED_PHASES.has(phase)) return null;
    const coords = [pos.x, pos.y, pos.z];
    if (
        !Number.isFinite(snap.yawDeg) ||
        !coords.every(v => Number.isFinite(v) && Math.abs(v) < MAX_ABS_COORD)
    ) {
        return null;
    }
    return {
        x: round(pos.x, 2),
        y: round(pos.y, 2),
        z: round(pos.z, 2),
        headingDeg: round(((snap.yawDeg % 360) + 360) % 360, 1),
        roomId: snap.roomId !== undefined && snap.roomId >= 1 ? snap.roomId : undefined,
    };
}

/* The phases whose player struct is the player's own run: not the front end, a load or a cutscene level's puppet. */
const isOwnRun = (snap: TimeSplitters2RawSnapshot, phase: GamePhase): boolean =>
    POSITIONED_PHASES.has(phase) && !CUTSCENE_LEVELS.has(snap.levelId);

/*
 * What the player holds, or nothing at all ("not read") when the character wasn't read, or the
 * phase has no player of their own: the front end, a load, or a cutscene level's puppet.
 */
function heldItems(
    snap: TimeSplitters2RawSnapshot,
    phase: GamePhase,
): Pick<GameState, 'inventory' | 'equipped'> {
    const carried = snap.carriedItemIds;
    if (carried === null || !isOwnRun(snap, phase)) return {};
    const equipped = TS2_ITEM_IDS[snap.rightWeaponId] ?? TS2_ITEM_IDS[snap.leftWeaponId] ?? null;
    const items = new Set<string>();
    if (equipped) items.add(equipped);
    const left = TS2_ITEM_IDS[snap.leftWeaponId];
    if (left) items.add(left);
    for (const id of carried) {
        const mapped = TS2_ITEM_IDS[id];
        if (mapped) items.add(mapped);
    }
    /* "Unarmed" is only worth listing when it's all the player has, or what they're holding. */
    if (items.size > 1 && equipped !== 'unarmed') items.delete('unarmed');
    return { inventory: Array.from(items), equipped };
}

function objectiveStatus(raw: number): ObjectiveStatus {
    if (raw === OBJECTIVE_COMPLETE) return 'complete';
    if (raw === OBJECTIVE_FAILED) return 'failed';
    return 'incomplete';
}

/*
 * Counted progress as the game holds it, past its target too, completed or not (fail-loud.md,
 * "The game's own value", decided 2026-12-17). A count below 0 is one the progress field can't
 * hold: it leaves that objective's progress alone out, completed or not (its status still says
 * done), never the target put in its place (fail-loud.md, "Invent nothing"). So does a target of
 * 0 or below, which no count can be "of"; a target past what any level sets is the game's, as the
 * pinned build vouches for the read. A count we reckon that falls short of its target on an
 * objective the game calls complete is ours gone wrong, not the game's (a destroyed entity freed
 * from its array, a target we set that the level doesn't use), so it is left out too, and the
 * status says done (PLAYER-05).
 */
function normalizedProgress(
    progress: Record<string, RawObjectiveProgress> | undefined,
    objectives: Record<string, ObjectiveStatus>,
): Record<string, ObjectiveProgress> | undefined {
    const valid = Object.entries(progress ?? {}).filter(
        ([id, p]) =>
            p.target > 0 &&
            p.current >= 0 &&
            !(p.count === 'reckoned' && objectives[id] === 'complete' && p.current < p.target),
    );
    if (valid.length === 0) return undefined;
    return Object.fromEntries(
        valid.map(([id, p]) => [
            id,
            {
                current: Math.floor(p.current),
                target: Math.floor(p.target),
            },
        ]),
    );
}

function flagsFor(
    snap: TimeSplitters2RawSnapshot,
    objectives: Record<string, ObjectiveStatus>,
): Record<string, boolean> {
    const crystal = CRYSTAL_OBJECTIVE_BY_LEVEL.get(snap.levelId);
    return {
        story_mode: snap.gameMode === MODE_STORY,
        arcade_mode: MODE_ARCADE.has(snap.gameMode),
        challenge_mode: snap.gameMode === MODE_CHALLENGE,
        ...(snap.armor !== null ? { has_armor: snap.armor > MIN_ARMOR } : {}),
        has_time_crystal: crystal !== undefined && objectives[crystal] === 'complete',
    };
}

/*
 * Not cut to 0..1: health past its maximum (a cheat, a mod) shows as the game holds it. A float
 * that isn't a number (NaN, Infinity) can't be a bar, so that bar alone is left out.
 */
const fraction = (value: number | null, max: number | null): number | undefined =>
    value !== null && max !== null && Number.isFinite(value) && Number.isFinite(max) && max > 0
        ? round(value / max, 2)
        : undefined;

/* Health and shield bars, each only when it was read in the player's own run: unknown, not full or empty. */
function metersFor(
    snap: TimeSplitters2RawSnapshot,
    phase: GamePhase,
): { health?: number; shield?: number } {
    if (!isOwnRun(snap, phase)) return {};
    const health = fraction(snap.health, snap.maxHealth);
    const shield = fraction(snap.armor, snap.maxArmor);
    return {
        ...(health !== undefined ? { health } : {}),
        ...(shield !== undefined ? { shield } : {}),
    };
}

/* Actors only show while playing; other phases send an empty list rather than stale ones. */
function actorsFor(
    snap: TimeSplitters2RawSnapshot,
    phase: GamePhase,
): Pick<GameState, 'enemies' | 'npcs'> {
    const live = ACTOR_PHASES.has(phase);
    return {
        ...(snap.enemies !== undefined ? { enemies: live ? snap.enemies : [] } : {}),
        ...(snap.npcs !== undefined ? { npcs: live ? snap.npcs : [] } : {}),
    };
}

export function decodeTimeSplitters2Snapshot(snap: TimeSplitters2RawSnapshot): GameState {
    const phase = phaseFor(snap);
    const objectives = Object.fromEntries(
        snap.objectiveStatuses.map((raw, i) => [`obj_${i}`, objectiveStatus(raw)]),
    );
    const progress = normalizedProgress(snap.objectiveProgress, objectives);
    const meters = metersFor(snap, phase);
    return {
        phase,
        provenance: { source: 'ram', asOf: snap.timestamp, frame: snap.frame },
        locationId:
            phase === 'menu'
                ? 'main_menu'
                : (TS2_LEVEL_IDS[snap.levelId] ?? `level_${snap.levelId}`),
        difficulty: TS2_DIFFICULTY_IDS[snap.difficulty] ?? 'normal',
        variant: 'vanilla',
        position: positionFor(snap, phase),
        ...(Object.keys(meters).length > 0 ? { counters: shooterMeterCounters(meters) } : {}),
        ...heldItems(snap, phase),
        objectives,
        ...(progress ? { objectiveProgress: progress } : {}),
        flags: flagsFor(snap, objectives),
        ...actorsFor(snap, phase),
    };
}
