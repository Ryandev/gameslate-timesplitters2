import { describe, expect, it } from 'vitest';
import { MODE_STORY } from './decode.js';
import { enemyFight, STORY_BOSSES } from './enemy-health.js';
import { isStoryFriendlyCharacter, TS2_CHAR_NAMES } from './ids.js';

const CHICAGO = { levelId: 20, gameMode: MODE_STORY };
const ARCADE = 1;
const THUG = 65;
const BIG_TONY = 13;

/* PEOPLE-01: no exe needed; characters.exe.test.ts checks every name */
it.each([
    [0, 'The Colonel'],
    [13, 'Big Tony'],
    [58, 'Portal Daemon'],
    [93, 'Feeder Zombie'],
    [99, 'Sadako'],
    [104, 'Jacque de la Morte'],
    [117, 'Khallos'],
])('PEOPLE-01: character %i is %s', (id, name) => expect(TS2_CHAR_NAMES[id]).toBe(name));

it('PEOPLE-02: only those to rescue, escort or spare, and who help, are friends', () => {
    const friends = Object.keys(TS2_CHAR_NAMES).map(Number).filter(isStoryFriendlyCharacter);
    expect([...new Set(friends.map(id => TS2_CHAR_NAMES[id]))]).toEqual([
        'Ramona Sosa',
        'Marco the Snitch',
        'Maiden',
        'The Master',
        'Krayola',
        'Civilian',
        'The Hunchback',
        'Venus Starr',
        'Dr. Peabody',
    ]);
    expect(friends.filter(id => TS2_CHAR_NAMES[id] === 'Civilian')).toHaveLength(23);
});

describe("an enemy's health", () => {
    it.each([
        ['whole', 4, 4, 100],
        ['hurt', 3, 4, 75],
        ['barely hurt', 3.999, 4, 99],
        ['nearly dead', 0.001, 4, 1],
        ['past full', 5, 4, 100],
    ])('PEOPLE-03: is out of 100: %s', (_, health, maxHealth, left) =>
        expect(enemyFight(THUG, { health, maxHealth }, CHICAGO)).toEqual({ health: { left, full: 100 } }));

    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('PEOPLE-03: is left out with a full amount of %d', maxHealth =>
        expect(enemyFight(BIG_TONY, { health: 2, maxHealth }, CHICAGO)).toEqual({}));
});

it.each([158, 159, 160])("PEOPLE-03: is left out for the Machinist's part %i", id =>
    expect(enemyFight(id, { health: 2, maxHealth: 4 }, { levelId: 41, gameMode: MODE_STORY })).toEqual({}));

describe('the boss', () => {
    const bosses = [...STORY_BOSSES].flatMap(([levelId, ids]) => [...ids].map(id => [TS2_CHAR_NAMES[id] ?? '?', levelId, id] as const));

    it('PEOPLE-04: is the one an objective names, six of them', () =>
        expect(bosses.map(([name]) => name)).toEqual(['Big Tony', 'Portal Daemon', 'Jacque de la Morte', 'Sadako', 'The Colonel', 'Khallos']));

    it.each(bosses)('PEOPLE-04: %s is marked once hurt, in their own mission only', (_, levelId, id) => {
        const place = { levelId, gameMode: MODE_STORY };
        const hurt = { health: 2, maxHealth: 4 };
        expect(enemyFight(id, hurt, place)).toEqual({ health: { left: 50, full: 100 }, boss: true });
        expect(enemyFight(id, { health: 4, maxHealth: 4 }, place)).toEqual({ health: { left: 100, full: 100 } });
        expect(enemyFight(id, hurt, { levelId: 35, gameMode: MODE_STORY })).not.toHaveProperty('boss');
        expect(enemyFight(id, hurt, { levelId, gameMode: ARCADE })).not.toHaveProperty('boss');
    });

    it('PEOPLE-04: is not one of the crowd beside them', () =>
        expect(enemyFight(THUG, { health: 2, maxHealth: 4 }, CHICAGO)).not.toHaveProperty('boss'));
});
