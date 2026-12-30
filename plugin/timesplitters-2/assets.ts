import type { AssetList, AssetOutput, InputFile, ObjectiveMeta } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { buildDrawn } from './drawn/level.js';
import { openPe } from './exe.js';
import type { PeImage } from './exe.js';
import { levelMap } from './map/floorplan.js';
import { extractStoryLevelGeometry, levelFiles } from './map/geometry.js';
import { isP8ck, openP8ck, readPadRecords } from './map/pak.js';
import { readStoryPickups } from './map/pickups.js';
import type { P8ck } from './map/pak.js';
import { PINS_BUILD_ID, readStoryPins } from './map/pins.js';
import { readObjectiveLabels } from './objective-labels.js';
import { buildPictures, drawableSets, PICTURE_SETS } from './pictures/pictures.js';
import { STORY_MISSIONS } from './stages.js';
import type { StoryMission } from './stages.js';

/*
 * TimeSplitters 2's Story maps, built on the player's PC from their own files: the Story level
 * paks (P8CK, `l_<level>_ST.pak`) give one floorplan per floor, traced from each level's .xbr
 * floor geometry and bounded by its pathing nodes; TimeSplitters2.exe gives the pins' positions
 * and the objectives' own labels, which replace the registry's numbered ones ("Objective 1"). The
 * exe alone still gives each mission its labels, as a location with no map: most players have no
 * extracted paks (README, Limitations). The paks' models give the Inventory's and Ref's pictures,
 * after the maps (pictures/pictures.ts).
 */

const PAK_EXTENSION = /\.pak$/i;
const EXE_EXTENSION = /\.exe$/i;
/* a mission's pictures, after every outline: the app's Render */
const DRAWN = 'drawn.';

export const NO_EXE_NOTE =
    `No TimeSplitters2.exe of the TS2 Redux build (${PINS_BUILD_ID.slice(0, 8)}…) among the ` +
    "files: choose it with the paks, or choose Homefront's folder (its Bin64 is read too).";

export const NO_PAKS_NOTE =
    'No TimeSplitters 2 Story level paks found. Homefront: The Revolution keeps them encrypted ' +
    'inside gamehf2/lsao_cached.pak: extract its l_<level>_ST.pak files first, then choose them ' +
    'or their folder.';

const undrawnNote = (n: number): string =>
    `${n} of the pictures can't be drawn: their models are in Story paks that aren't among the files.`;

interface StoryPak {
    file: InputFile;
    pak: P8ck;
}

const holdsLevel = (pak: P8ck, levelId: number): boolean => {
    const { xbr, pad } = levelFiles(levelId);
    return pak.files.has(xbr) && pak.files.has(pad);
};

/** Each Story mission's pak among the inputs; throws when two paks hold the same level. */
function storyPaks(paks: readonly StoryPak[]): Map<string, StoryPak> {
    const found = new Map<string, StoryPak>();
    for (const mission of STORY_MISSIONS) {
        const holders = paks.filter(p => holdsLevel(p.pak, mission.levelId));
        if (holders.length > 1) {
            throw new Error(
                `${mission.name}: level ${mission.levelId} is in more than one pak ` +
                    `(${holders.map(h => h.file.name).join(', ')}); choose one`,
            );
        }
        const [holder] = holders;
        if (holder) found.set(mission.locationId, holder);
    }
    return found;
}

const missingNote = (m: StoryMission): string =>
    `${m.name}: no pak holds level ${m.levelId} (its Story pak is l_${m.levelId}_ST.pak), so it gets its objectives' labels but no map.`;

/** The exe of the build the pins were read from; null when none of the inputs is. */
function findExe(inputs: readonly InputFile[]): PeImage | null {
    for (const file of inputs) {
        if (!EXE_EXTENSION.test(file.name)) continue;
        const pe = openPe(file);
        if (pe?.buildId === PINS_BUILD_ID) return pe;
    }
    return null;
}

function theExe(inputs: readonly InputFile[]): PeImage {
    const pe = findExe(inputs);
    if (pe === null) throw new Error(NO_EXE_NOTE);
    return pe;
}

/*
 * The mission's objectives with the exe's labels, each keeping the registry's difficulty rules
 * (the local list replaces the registry's for the location). A count that isn't the registry's
 * is another layout than the one checked, so it stops the build rather than misname objectives.
 */
function labelledObjectives(pe: PeImage, mission: StoryMission): ObjectiveMeta[] {
    const labels = readObjectiveLabels(pe, mission.levelId);
    if (labels.length !== mission.objectives.length) {
        throw new Error(
            `${mission.name}: the exe lists ${labels.length} objectives, the registry ${mission.objectives.length}`,
        );
    }
    return labels.map((label, i) => {
        const objective = mission.objectives[i];
        if (objective === undefined) throw new Error(`${mission.name}: no objective ${i} in the registry`);
        const { id, ...rules } = objective;
        return { id, label, ...rules };
    });
}

/** One extractor per run: it keeps each pak's directory between missions. */
export function ts2Extractor(): AssetExtractor {
    const opened = new Map<InputFile, P8ck>();
    const openPaks = (inputs: readonly InputFile[]): StoryPak[] => {
        const paks: StoryPak[] = [];
        for (const file of inputs) {
            if (!PAK_EXTENSION.test(file.name) || !isP8ck(file)) continue;
            let pak = opened.get(file);
            if (pak === undefined) opened.set(file, (pak = openP8ck(file)));
            paks.push({ file, pak });
        }
        return paks;
    };
    const paksOf = (inputs: readonly InputFile[]) => storyPaks(openPaks(inputs));
    const pictures = (inputs: readonly InputFile[]): AssetList => {
        const { sets, undrawn } = drawableSets(openPaks(inputs).map(p => p.pak));
        return {
            assets: sets.map(({ id, label }) => ({ id, label })),
            notes: sets.length > 0 && undrawn > 0 ? [undrawnNote(undrawn)] : [],
        };
    };
    return {
        listAssets(inputs): AssetList {
            const found = paksOf(inputs);
            if (findExe(inputs) === null) {
                /* nothing, not the pictures either: a folder's list that isn't empty replaces the
                 * whole earlier build, and this one would leave it no maps (PICTURES-03) */
                return { assets: [], notes: found.size === 0 ? [NO_PAKS_NOTE, NO_EXE_NOTE] : [NO_EXE_NOTE] };
            }
            const drawn = pictures(inputs);
            return {
                /* each names its mission, so the core builds the one being played first (MAP-51 there) */
                assets: [
                    ...STORY_MISSIONS.map(m => ({
                        id: m.locationId,
                        label: found.has(m.locationId) ? `${m.name} map` : `${m.name} objectives`,
                        locations: [m.locationId],
                    })),
                    ...STORY_MISSIONS.filter(m => found.has(m.locationId)).map(m => ({
                        id: `${DRAWN}${m.locationId}`,
                        label: `${m.name} map picture`,
                        locations: [m.locationId],
                    })),
                    ...drawn.assets,
                ],
                notes: [
                    ...(found.size === 0
                        ? [NO_PAKS_NOTE]
                        : STORY_MISSIONS.filter(m => !found.has(m.locationId)).map(missingNote)),
                    ...drawn.notes,
                ],
            };
        },
        buildAsset(id, inputs): AssetOutput[] {
            const set = PICTURE_SETS.find(s => s.id === id);
            if (set) return buildPictures(set, openPaks(inputs).map(p => p.pak));
            const painted = STORY_MISSIONS.find(m => `${DRAWN}${m.locationId}` === id);
            if (painted) {
                const pak = paksOf(inputs).get(painted.locationId)?.pak;
                if (pak === undefined) throw new Error(missingNote(painted));
                return buildDrawn(pak, painted.levelId, readStoryPins(theExe(inputs), painted.levelId));
            }
            const mission = STORY_MISSIONS.find(m => m.locationId === id);
            if (mission === undefined) throw new Error(`no Story mission ${id}`);
            const pe = theExe(inputs);
            const objectives = labelledObjectives(pe, mission);
            const named = { name: mission.name, act: mission.act, objectives };
            const holder = paksOf(inputs).get(id);
            if (holder === undefined) return [{ kind: 'location', id, location: named }];
            const pins = readStoryPins(pe, mission.levelId);
            const geom = extractStoryLevelGeometry(holder.pak, mission.levelId, pins);
            const pads = readPadRecords(holder.pak.read(levelFiles(mission.levelId).pad));
            const pickups = readStoryPickups(pe, mission.levelId, pads);
            const { floorplans, map } = levelMap(mission.levelId, geom, pins, pickups);
            return [
                ...floorplans.map((f): AssetOutput => ({ kind: 'floorplan', ...f })),
                { kind: 'location', id, location: { ...named, map } },
            ];
        },
    };
}
