import type { EnemyActor } from '@mabelguide/sdk';
import { MODE_STORY } from './decode.js';

/*
 * What is left of an enemy. A character's health and full health are floats in their own entity
 * (offsets.ts): the spawn code writes both from one value (0x1410951b6, 0x1410951be), and the
 * game's own bars divide the one by the other (0x14113842b). The value is a few units for a guard
 * and more for some people or a harder game, so it is shown out of 100, as the player's own is.
 */
const FULL = 100;

/**
 * Who a Story mission's objective names to defeat, by level id. Each is placed once in the level
 * (enemy-health.exe.test.ts), and the game's table of Story health (0x1411e634c) gives each an
 * amount apart from the ordinary one. Not here: Aztec Ruins' golems (three at once, and the same
 * character as the ones before them) and Robot Factory's Machinist (his body, which holds his
 * health, is one of the level's props, not a character).
 */
export const STORY_BOSSES: ReadonlyMap<number, ReadonlySet<number>> = new Map([
    [20, new Set([13])],
    [34, new Set([58, 104])],
    [38, new Set([99])],
    [32, new Set([0])],
    [31, new Set([117])],
]);

/** The characters Robot Factory places as the Machinist's attacking parts (0x14116e78d picks one):
 * their health isn't his, so they show none. */
const MACHINIST_PARTS: ReadonlySet<number> = new Set([158, 159, 160]);

/** Where a character is met. */
export interface Place {
    readonly levelId: number;
    readonly gameMode: number;
}

const isStoryBoss = (charId: number, { levelId, gameMode }: Place): boolean =>
    gameMode === MODE_STORY && (STORY_BOSSES.get(levelId)?.has(charId) ?? false);

/** A living enemy's health, and whether they are the boss being fought; nothing for a boss's part,
 * or without a full amount to measure by. */
export function enemyFight(
    charId: number,
    { health, maxHealth }: { readonly health: number; readonly maxHealth: number },
    place: Place,
): Pick<EnemyActor, 'health' | 'boss'> {
    if (MACHINIST_PARTS.has(charId) || !Number.isFinite(maxHealth) || maxHealth <= 0) return {};
    const isHurt = health < maxHealth;
    /* rounded down, so a hurt enemy is never full; one still standing has something left */
    const left = isHurt ? Math.max(1, Math.floor((health / maxHealth) * FULL)) : FULL;
    return { health: { left, full: FULL }, ...(isHurt && isStoryBoss(charId, place) ? { boss: true } : {}) };
}
