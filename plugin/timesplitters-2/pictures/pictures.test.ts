import fs from 'node:fs';
import path from 'node:path';
import { isValidAssetOutput } from '@mabelguide/sdk';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { ts2Extractor } from '../assets.js';
import { farLists, makeTs2Exe } from '../fixtures/exe.js';
import { bytesInput, makePak } from '../fixtures/files.js';
import { board, makeModel, plainTexture } from '../fixtures/model.js';
import { ITEMS_CATALOG } from '../items.js';
import { TS2_MANUAL } from '../manual.js';
import pack from '../pack.js';
import { STORY_MISSIONS } from '../stages.js';
import { ITEM_MODELS, ITEMS_WITHOUT_MODEL, PERSON_MODELS } from './subjects.js';

const RED = plainTexture(255, 0, 0);
const BLUE = plainTexture(0, 0, 255);
const model = (texture: number, width = 1) => makeModel([texture], [{ solid: { strips: [board(0, [0, width, 0, 2, 0])] } }]);
const pakOf = (name: string, models: readonly string[], texture = RED): InputFile =>
    bytesInput(name, makePak([...models.map(m => [m, model(7)] as const), ['textures/0007.xbt', texture]]));

const itemModels = [...new Set(Object.values(ITEM_MODELS))];
const people = Object.values(PERSON_MODELS);
const exe = bytesInput('Bin64/TimeSplitters2.exe', makeTs2Exe(() => farLists()));

function build(id: string, inputs: readonly InputFile[]) {
    return ts2Extractor().buildAsset(id, inputs).map(o => {
        expect(isValidAssetOutput(o), o.id).toBe(true);
        if (o.kind !== 'image') throw new Error(`${o.id} is no picture`);
        return o;
    });
}

describe('the pictures', () => {
    it('PICTURES-01: every item the Inventory names has a picture under its id, but those whose model no pak holds', () => {
        expect([...Object.keys(ITEM_MODELS), ...ITEMS_WITHOUT_MODEL].sort()).toEqual(Object.keys(ITEMS_CATALOG).sort());
        for (const { id, icon } of pack.catalogue.items) {
            expect(ITEM_MODELS, id).toHaveProperty(id);
            expect(icon, id).toBe(id);
        }
        const built = build('inventory-pictures', [pakOf('a.pak', itemModels)]);
        expect(built.map(o => o.id)).toEqual(Object.keys(ITEM_MODELS));
        for (const o of built) expect([o.purpose, o.encoding]).toEqual(['icon', { format: 'webp', lossless: true }]);
    });

    it('PICTURES-01: two of a gun show the gun', () => {
        for (const id of Object.keys(ITEM_MODELS).filter(k => k.endsWith('_dual')))
            expect(ITEM_MODELS[id], id).toBe(ITEM_MODELS[id.replace(/_dual$/, '')]);
    });

    it('PICTURES-01: the README names the items that stay names', () => {
        const readme = fs.readFileSync(path.resolve(__dirname, '../README.md'), 'utf8');
        for (const id of ITEMS_WITHOUT_MODEL) expect(readme).toContain(ITEMS_CATALOG[id]?.name);
    });

    it("PICTURES-02: each of Ref's Characters has a picture of its own, all as tall", () => {
        const entries = TS2_MANUAL.find(s => s.id === 'people')?.entries ?? [];
        expect(entries.map(e => e.icon)).toEqual(Object.keys(PERSON_MODELS));
        expect(entries.map(e => e.icon)).toEqual(entries.map(e => e.id));
        expect(new Set(people).size).toBe(people.length);
        const built = build('character-pictures', [pakOf('a.pak', people)]);
        expect(built.map(o => o.id)).toEqual(entries.map(e => e.icon));
        for (const o of built) expect(o.height).toBe(284);
        /* no other entry asks for one */
        expect(TS2_MANUAL.flatMap(s => s.entries).filter(e => e.icon).length).toBe(entries.length);
    });

    it("PICTURES-01: draws a model in its own pak's textures", () => {
        const [first = '', second = ''] = people;
        const built = build('character-pictures', [pakOf('a.pak', [first]), pakOf('b.pak', [second], BLUE)]);
        const middle = built.map(({ width, height, pixels }) => [...pixels.subarray((height / 2) * width * 4 + Math.floor(width / 2) * 4)].slice(0, 3).map(v => v > 0));
        expect(middle).toEqual([[true, false, false], [false, false, true]]);
    });

    it('PICTURES-03: are built after the maps, under labels that name no one', () => {
        const { assets, notes } = ts2Extractor().listAssets([pakOf('a.pak', [...itemModels, ...people]), exe], 'folder');
        expect(assets.slice(STORY_MISSIONS.length)).toEqual([
            { id: 'inventory-pictures', label: 'Inventory pictures' },
            { id: 'character-pictures', label: "Ref's pictures" },
        ]);
        expect(notes.join()).not.toMatch(/pictures can't be drawn/);
    });

    it("PICTURES-03: without the exe nothing is offered, so an earlier build's maps aren't replaced; nor without their models", () => {
        expect(ts2Extractor().listAssets([pakOf('a.pak', [...itemModels, ...people])], 'folder').assets).toEqual([]);
        expect(ts2Extractor().listAssets([pakOf('a.pak', []), exe], 'files').assets).toHaveLength(STORY_MISSIONS.length);
        expect(ts2Extractor().listAssets([exe], 'files').assets).toHaveLength(STORY_MISSIONS.length);
    });

    it('PICTURES-03: a model in no chosen pak leaves its entry a name, the rest drawn, and a note counts them', () => {
        const [, hart = '', splitter = ''] = people;
        const inputs = [pakOf('a.pak', [hart, splitter, ...itemModels])];
        expect(ts2Extractor().listAssets([...inputs, exe], 'files').notes).toContain(
            "1 of the pictures can't be drawn: their models are in Story paks that aren't among the files.",
        );
        expect(build('character-pictures', inputs).map(o => o.id)).toEqual(['person_hart', 'person_timesplitters']);
    });
});
