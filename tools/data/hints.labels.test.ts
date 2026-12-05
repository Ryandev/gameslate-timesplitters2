import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { findLocalEnv } from '../local-env.mjs';
import { HINTS } from './hints.js';

/*
 * Hints are our own words: they never quote the game's on-screen objective labels
 * (data-licensing). The real labels come from the player's own copy (TS2_OBJECTIVE_LABELS, in the
 * environment or .env.local: {locationId: {obj_N: label}}) and are never committed, so the check
 * against them is skipped without it. The matcher itself is pinned on made-up labels.
 */

/* A run this long, copied from a label, reads as a quote rather than a shared phrase. */
const QUOTED_RUN_WORDS = 5;

const words = (s: string): string[] =>
    s
        .toLowerCase()
        .replace(/[^a-z0-9' ]+/g, ' ')
        .split(' ')
        .filter(w => w !== '');

/* The labels a hint text quotes: whole, in quote marks, or as a long enough run of words. */
function findQuotedLabels(text: string, labels: readonly string[]): string[] {
    const hint = ` ${words(text).join(' ')} `;
    const quoted = [...text.matchAll(/[`'"‘“]([^`'"’”]+)[`'"’”]/g)].map(m => words(m[1] ?? '').join(' '));
    return labels.filter(label => {
        const w = words(label);
        if (hint.includes(` ${w.join(' ')} `)) return true;
        if (w.length > 1 && quoted.some(q => q.split(' ').length > 1 && ` ${w.join(' ')} `.includes(` ${q} `))) {
            return true;
        }
        for (let i = 0; i + QUOTED_RUN_WORDS <= w.length; i++) {
            if (hint.includes(` ${w.slice(i, i + QUOTED_RUN_WORDS).join(' ')} `)) return true;
        }
        return false;
    });
}

describe('findQuotedLabels', () => {
    const labels = ['Polish the brass lamp', 'Open the door', 'Carry the very heavy sack of oats home'];
    it.each([
        ['quotes nothing', 'Shine the lamp until it gleams.', []],
        ['a whole label, any case', 'First, polish the brass lamp.', ['Polish the brass lamp']],
        ['a short whole label', 'Then open the door.', ['Open the door']],
        ['not a label inside a longer word', 'Then reopen the doorway.', []],
        ['a quoted part of a label', "Look for the 'brass lamp' objective.", ['Polish the brass lamp']],
        ['a backticked part of a label', 'Finish `the door` next.', ['Open the door']],
        ['a one-word quote is not a quote of the label', "The 'lamp' is upstairs.", []],
        ['a five-word run of a long label', 'You must carry the very heavy sack yourself.', [
            'Carry the very heavy sack of oats home',
        ]],
        ['a four-word run is a shared phrase', 'Carry the very heavy load.', []],
    ])('%s', (_, text, expected) => {
        expect(findQuotedLabels(text, labels)).toEqual(expected);
    });
});

const LABELS_FILE = findLocalEnv('TS2_OBJECTIVE_LABELS');
const LabelsSchema = z.record(z.string(), z.record(z.string(), z.string()));

describe.skipIf(!LABELS_FILE)("hints and the game's objective labels (needs TS2_OBJECTIVE_LABELS)", () => {
    it('quotes no objective label in any tier of any hint', () => {
        const byLocation = LabelsSchema.parse(JSON.parse(fs.readFileSync(LABELS_FILE ?? '', 'utf8')));
        const all = Object.values(byLocation).flatMap(Object.values);
        expect(all.length).toBeGreaterThan(0);
        const quotes = HINTS.flatMap(hint =>
            Object.entries(hint.tiers).flatMap(([tier, text]) =>
                findQuotedLabels(text, all).length > 0 ? [`${hint.id} tier ${tier}`] : [],
            ),
        );
        /* names only the hint and tier, so a failure never prints a label */
        expect(quotes).toEqual([]);
    });
});
