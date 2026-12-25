import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TS2_CHAR_NAMES } from './ids.js';
import { TS2_MANUAL } from './manual.js';
import { STORY_PINS } from './stages.js';
import pack from './pack.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const registryDir = path.join(here, '..', 'registry', 'games', 'timesplitters-2');

/* Every string the manual draws, whatever field it sits in. */
const manualText = (): string[] => stringsOf(TS2_MANUAL);

const sectionById = (id: string) => {
    const s = TS2_MANUAL.find(x => x.id === id);
    if (!s) throw new Error(`no section ${id}`);
    return s;
};

/* Every string value in a JSON tree. */
function stringsOf(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(stringsOf);
    if (value !== null && typeof value === 'object') return Object.values(value).flatMap(stringsOf);
    return [];
}

/*
 * What the opening doesn't tell: how the story ends (Hart's fate, the station's end, the crystals
 * brought home), and whom Cortez becomes in each era and whom he meets there (the levels' own
 * people, from the sources' cast lists). Written out here, not
 * read from the text under test.
 */
const TURNS: ReadonlyArray<[string, RegExp]> = [
    ['someone dies', /\b(kill|die[sd]?\b|death|dead|slain|shot\b|murder|surviv|fate|perish|sacrific)\w*/i],
    ['the station goes', /\b(destr\w*|explo\w*|blow\w*|self-destruct|goes up)\b/i],
    ['the crystals come home', /\b(return\w*|home|escape\w*|back to)\b.*\b(earth|home)\b|\b(all|every) (ten )?crystals?\b/i],
    ['the aliens retake the machine', /\b(retak|regain|break|storm|attack|overr|get back in)\w*/i],
];
/*
 * The levels' own people: every word of every name in the game's character roster (ids.ts, the
 * dots' labels), less the words the manual may say. A part of a name ("Gregor", "Sosa") counts.
 */
/* titles, the two marines, and words that are no one's name ("Marco the Snitch", "Portal Daemon") */
const MAY_SAY = new Set(['The', 'the', 'Sgt', 'Corp', 'Cortez', 'Hart', 'Mr', 'Dr.', 'Lt', 'Capt', 'Portal']);
const LEVEL_PEOPLE = [
    ...new Set(
        Object.values(TS2_CHAR_NAMES)
            .flatMap(name => name.split(/\s+/))
            .filter(word => !MAY_SAY.has(word)),
    ),
];

describe('the TimeSplitters 2 manual (Ref)', () => {
    it('MANUAL-01: Ref reads Backstory, Characters, How to Play, in that order, as the pack draws it', () => {
        expect(pack.catalogue.reference.map(s => [s.id, s.title])).toEqual([
            ['backstory', 'Backstory'],
            ['people', 'Characters'],
            ['how_to_play', 'How to Play'],
        ]);
        expect(TS2_MANUAL.map(s => s.entries.map(e => e.id))).toEqual([
            ['backstory_you', 'backstory_stakes'],
            ['person_cortez', 'person_hart', 'person_timesplitters'],
            ['how_controls', 'how_missions', 'how_objectives', 'how_health', 'how_gadgets', 'how_profile'],
        ]);
        for (const s of TS2_MANUAL)
            for (const e of s.entries)
                expect(
                    (e.summary?.length ?? 0) > 0 || (e.rows?.length ?? 0) > 0,
                    `${e.id} draws nothing but its title`,
                ).toBe(true);
    });

    it('MANUAL-02: there is no Story So Far, and every entry shows from the start', () => {
        expect(TS2_MANUAL.map(s => s.id)).not.toContain('story_so_far');
        expect(TS2_MANUAL.flatMap(s => s.entries).filter(e => e.revealWhen !== undefined)).toEqual([]);
    });

    it('MANUAL-02: nothing in the manual tells a turn past the opening', () => {
        const text = manualText();
        for (const [turn, pattern] of TURNS)
            expect(text.filter(t => pattern.test(t)), turn).toEqual([]);
    });

    it('MANUAL-02: the manual names none of the levels’ own people', () => {
        /* the roster reaches the level people, villains and contacts, by every word */
        expect(LEVEL_PEOPLE).toEqual(expect.arrayContaining(['Ilsa', 'Nadir', 'Gregor', 'Sosa', 'Ozor', 'Crump', 'Peabody']));
        expect(LEVEL_PEOPLE).not.toContain('Hart');
        const text = manualText().join('\n');
        const named = (word: string) => new RegExp(`(^|[^\\w])${word.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}($|[^\\w])`).test(text);
        expect(LEVEL_PEOPLE.filter(named)).toEqual([]);
    });

    it('MANUAL-02: the README’s Limitations say there is no Story So Far', () => {
        const readme = fs.readFileSync(path.join(here, 'README.md'), 'utf8');
        const limitations = readme.slice(readme.indexOf('## Limitations'), readme.indexOf('## Verification'));
        expect(limitations).toMatch(/Ref has no Story So Far: the pack reads no save/);
    });

    it('MANUAL-03: Characters are Cortez, Hart and the TimeSplitters, each "Name, the description"', () => {
        const titles = sectionById('people').entries.map(e => e.title);
        expect(titles.map(t => t.split(',')[0])).toEqual(['Sergeant Cortez', 'Corporal Hart', 'The TimeSplitters']);
        for (const t of titles) expect(t).toMatch(/^[^,]+, \S.+$/);
    });

    it('MANUAL-04: How to Play gives each PlayStation 2 button its act in the Classic layout', () => {
        const controls = sectionById('how_to_play').entries.find(e => e.id === 'how_controls');
        const rows = new Map((controls?.rows ?? []).map(r => [r.label, r.detail]));
        /* the act each button does, where two sources agree */
        const acts: ReadonlyArray<[string, RegExp]> = [
            ['Left stick', /^Walk forward and back, and step to either side/],
            ['Right stick', /^Turn, and look up or down/],
            ['Right stick, in Aim mode', /^Move the crosshair/],
            ['R2', /^Fire\.$/],
            ['R1', /^Second fire mode/],
            ['L2', /^Aim mode/],
            ['L1', /^Crouch or stand/],
            ['Triangle', /^Reload/],
            /* the sources' respawn on Cross is a multiplayer act, left out */
            ['Cross', /^Use what you stand at/],
            ['D-pad left and right', /^The previous or next weapon/],
            ['D-pad up and down', /^Zoom in or out, in Aim mode/],
        ];
        expect([...rows.keys()]).toEqual(acts.map(([label]) => label));
        for (const [label, act] of acts) expect(rows.get(label), label).toMatch(act);
    });

    it('MANUAL-04: How to Play tells the Story rules: the open order, the crystal and portal, the checkpoint', () => {
        const how = sectionById('how_to_play').entries;
        const textOf = (id: string) => {
            const e = how.find(x => x.id === id);
            return [e?.summary ?? '', ...(e?.notes ?? [])].join(' ');
        };
        expect(textOf('how_missions')).toMatch(/Only Siberia is open at first, and finishing a mission opens the one after it/);
        expect(textOf('how_missions')).toMatch(/Easy, Normal or Hard/);
        expect(textOf('how_missions')).toMatch(/Hard adds tasks/);
        expect(textOf('how_objectives')).toMatch(/Time Crystal/);
        expect(textOf('how_objectives')).toMatch(/Time Portal/);
        expect(textOf('how_objectives')).toMatch(/checkpoint/);
        expect(textOf('how_health')).toMatch(/your health, and the armour/);
    });

    it('MANUAL-05: nothing else the pack draws as text names Hart, so none of it can tell his fate', () => {
        const registry = fs
            .readdirSync(registryDir)
            .filter(f => f.endsWith('.json'))
            .flatMap(f => stringsOf(JSON.parse(fs.readFileSync(path.join(registryDir, f), 'utf8'))));
        const rest = Object.entries(pack.catalogue).filter(([key]) => key !== 'reference');
        const pins = stringsOf([...STORY_PINS.values()]);
        const elsewhere = [...registry, ...stringsOf(rest.map(([, v]) => v)), ...pins];
        /* proves the sweep reads the registry's hints, the pack's chips and the pins' labels */
        expect(elsewhere.some(t => t.includes('Time Crystal'))).toBe(true);
        expect(elsewhere.some(t => t.startsWith('Where to use'))).toBe(true);
        expect(pins.length).toBeGreaterThan(0);
        expect(elsewhere.filter(t => /\bHart\b/.test(t))).toEqual([]);
        /* the one exception: a live dot's label is the game's own roster name, drawn only in the level
         * (two characters carry it) */
        expect([...new Set(Object.values(TS2_CHAR_NAMES).filter(n => /\bHart\b/.test(n)))]).toEqual(['Corp Hart']);
    });
});
