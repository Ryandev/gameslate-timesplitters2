/*
 * The committed registry entry: what we produced ourselves. Location names, objective ids with
 * their difficulty rules, item names, chips and our hint prose. Objective labels are the game's
 * text, so they are numbered here ("Objective 1"); the Story maps are built on the player's PC
 * by the asset extractor (plugin/timesplitters-2/assets.ts) and merged over this entry.
 */
import { ARCADE_LOCATIONS, STORY_MISSIONS } from '../plugin/timesplitters-2/stages.js';
import type { Objective } from '../plugin/timesplitters-2/stages.js';
import { pyJsonDumps } from '../plugin/timesplitters-2/py/py.js';
import { HINTS } from './data/hints.js';
import { ITEMS_CATALOG } from '../plugin/timesplitters-2/items.js';
import { CAPABILITIES, CHIPS, DIFFICULTIES, GAME_ID, TITLE } from './data/manifest.js';

/* `label` second, as the registry manifest has always written it: key order is part of its bytes. */
type NumberedObjective = { id: string; label: string } & Omit<Objective, 'id'>;

interface Location {
    name: string;
    act: string;
    objectives: readonly NumberedObjective[];
}

/** Each objective labelled by its place in the mission, from 1. */
export const numberObjectives = (objectives: readonly Objective[]): NumberedObjective[] =>
    objectives.map(({ id, ...rules }, i) => ({ id, label: `Objective ${i + 1}`, ...rules }));

const json = (value: unknown): string => `${pyJsonDumps(value, { indent: 2 })}\n`;

/** The registry files by path under `plugin/registry/games/<id>/`, as their bytes. */
export function registryFiles(): Map<string, string> {
    const locations = new Map<string, Location>();
    for (const { locationId, name, act, objectives } of STORY_MISSIONS) {
        locations.set(locationId, { name, act, objectives: numberObjectives(objectives) });
    }
    for (const { locationId, name, act } of ARCADE_LOCATIONS) {
        locations.set(locationId, { name, act, objectives: [] });
    }
    const manifest = {
        schemaVersion: 1,
        gameId: GAME_ID,
        requiresStateSchema: 1,
        title: TITLE,
        capabilities: CAPABILITIES,
        difficulties: DIFFICULTIES,
        chips: CHIPS,
        locations,
        items: ITEMS_CATALOG,
    };
    return new Map([
        ['manifest.json', json(manifest)],
        ['hints.json', json({ schemaVersion: 1, gameId: GAME_ID, hints: HINTS })],
    ]);
}

export const REGISTRY_GAME_DIR = `plugin/registry/games/${GAME_ID}`;
