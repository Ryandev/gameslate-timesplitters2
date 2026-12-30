import type { ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { TS2_BACKSTORY, TS2_HOW_TO_PLAY, TS2_PEOPLE, type Ts2ManualEntry } from './manual-text.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21): the
 * backstory, the characters and how to play, all shown from the start. The text is
 * manual-text.ts.
 *
 * There is no Story So Far: the pack reads no save, only the mission being played, and a part
 * gated on the live place (`at`) would close again in the menu (the build skill's Demon's Souls
 * lesson). So nothing here tells more than the opening does, and the levels' own people (whom
 * Cortez becomes in each era) stay out with the story (MANUAL-02, README Limitations).
 */

function entryOf(prefix: string, e: Ts2ManualEntry): ReferenceEntry {
    return {
        id: `${prefix}_${e.id}`,
        title: e.title,
        ...(e.summary ? { summary: e.summary } : {}),
        ...(e.rows ? { rows: e.rows.map(r => ({ ...r })) } : {}),
        ...(e.notes ? { notes: [...e.notes] } : {}),
    };
}

/** The manual's sections, in the order a manual reads. */
export const TS2_MANUAL: ReferenceSection[] = [
    {
        id: 'backstory',
        title: 'Backstory',
        entries: TS2_BACKSTORY.map(e => entryOf('backstory', e)),
    },
    {
        id: 'people',
        title: 'Characters',
        /* each one's picture is named by its entry's id (pictures/subjects.ts, PICTURES-02) */
        entries: TS2_PEOPLE.map(e => entryOf('person', e)).map(e => ({ ...e, icon: e.id })),
    },
    {
        id: 'how_to_play',
        title: 'How to Play',
        pad: 'ps',
        intro: 'The PlayStation 2 pad’s Classic layout; the port inside Homefront may set its buttons differently.',
        entries: TS2_HOW_TO_PLAY.map(e => entryOf('how', e)),
    },
];
