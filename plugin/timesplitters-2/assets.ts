import type { AssetList, AssetOutput, InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPe } from './exe.js';
import type { PeImage } from './exe.js';
import { levelMap } from './map/floorplan.js';
import { extractStoryLevelGeometry, levelFiles } from './map/geometry.js';
import { isP8ck, openP8ck } from './map/pak.js';
import type { P8ck } from './map/pak.js';
import { PINS_BUILD_ID, readStoryPins } from './map/pins.js';
import { STORY_MISSIONS } from './stages.js';
import type { StoryMission } from './stages.js';

/*
 * TimeSplitters 2's Story maps, built on the player's PC from their own files: the Story level
 * paks (P8CK, `l_<level>_ST.pak`) give one floorplan per floor, traced from each level's .xbr
 * floor geometry and bounded by its pathing nodes; TimeSplitters2.exe gives the pins' positions.
 * The paks hold no objective text, so the locations carry no objectives and the registry's
 * numbered ones stay.
 */

const PAK_EXTENSION = /\.pak$/i;
const EXE_EXTENSION = /\.exe$/i;

export const NO_EXE_NOTE =
    `No TimeSplitters2.exe of the TS2 Redux build (${PINS_BUILD_ID.slice(0, 8)}…) among the ` +
    "files: choose it with the paks, or choose Homefront's folder (its Bin64 is read too).";

export const NO_PAKS_NOTE =
    'No TimeSplitters 2 Story level paks found. Homefront: The Revolution keeps them encrypted ' +
    'inside gamehf2/lsao_cached.pak: extract its l_<level>_ST.pak files first, then choose them ' +
    'or their folder.';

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
    `${m.name}: no pak holds level ${m.levelId} (its Story pak is l_${m.levelId}_ST.pak).`;

/** The exe of the build the pins were read from; null when none of the inputs is. */
function findExe(inputs: readonly InputFile[]): PeImage | null {
    for (const file of inputs) {
        if (!EXE_EXTENSION.test(file.name)) continue;
        const pe = openPe(file);
        if (pe?.buildId === PINS_BUILD_ID) return pe;
    }
    return null;
}

/** One extractor per run: it keeps each pak's directory between missions. */
export function ts2Extractor(): AssetExtractor {
    const opened = new Map<InputFile, P8ck>();
    const paksOf = (inputs: readonly InputFile[]): Map<string, StoryPak> => {
        const paks: StoryPak[] = [];
        for (const file of inputs) {
            if (!PAK_EXTENSION.test(file.name) || !isP8ck(file)) continue;
            let pak = opened.get(file);
            if (pak === undefined) opened.set(file, (pak = openP8ck(file)));
            paks.push({ file, pak });
        }
        return storyPaks(paks);
    };
    return {
        listAssets(inputs): AssetList {
            const found = paksOf(inputs);
            if (found.size === 0) return { assets: [], notes: [NO_PAKS_NOTE] };
            if (findExe(inputs) === null) return { assets: [], notes: [NO_EXE_NOTE] };
            return {
                assets: STORY_MISSIONS.filter(m => found.has(m.locationId)).map(m => ({
                    id: m.locationId,
                    label: `${m.name} map`,
                })),
                notes: STORY_MISSIONS.filter(m => !found.has(m.locationId)).map(missingNote),
            };
        },
        buildAsset(id, inputs): AssetOutput[] {
            const mission = STORY_MISSIONS.find(m => m.locationId === id);
            if (mission === undefined) throw new Error(`no Story mission ${id}`);
            const holder = paksOf(inputs).get(id);
            if (holder === undefined) throw new Error(missingNote(mission));
            const pe = findExe(inputs);
            if (pe === null) throw new Error(NO_EXE_NOTE);
            const geom = extractStoryLevelGeometry(holder.pak, mission.levelId);
            const pins = readStoryPins(pe, mission.levelId);
            const { floorplans, map } = levelMap(mission.levelId, geom, pins);
            return [
                ...floorplans.map((f): AssetOutput => ({ kind: 'floorplan', ...f })),
                {
                    kind: 'location',
                    id,
                    location: { name: mission.name, act: mission.act, map },
                },
            ];
        },
    };
}
