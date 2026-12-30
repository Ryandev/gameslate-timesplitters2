/*
 * The Inventory's and Ref's pictures, drawn on the player's PC from the models in their own Story
 * paks (subjects.ts) and never committed. Each is named by the id the app looks it up by: an
 * item's, or a Ref entry's `icon`.
 */
import type { AssetOutput } from '@mabelguide/sdk';
import type { P8ck } from '../map/pak.js';
import { readModel } from './model.js';
import { drawStill } from './still.js';
import type { Size, View } from './still.js';
import { ITEM_MODELS, PERSON_MODELS } from './subjects.js';
import { readTexture } from './texture.js';
import type { Rgba } from './texture.js';

interface PictureSet {
    readonly id: string;
    readonly label: string;
    readonly models: Readonly<Record<string, string>>;
    readonly view: View;
    readonly most: Size;
}

const TEXTURE_DIGITS = 4;

export const PICTURE_SETS: readonly PictureSet[] = [
    {
        id: 'inventory-pictures',
        label: 'Inventory pictures',
        models: ITEM_MODELS,
        view: { turn: -40, above: 10 },
        /* several times what the Gear list draws one at, for a sharp screen */
        most: { width: 128, height: 128 },
    },
    {
        id: 'character-pictures',
        label: "Ref's pictures",
        models: PERSON_MODELS,
        view: { turn: -25, above: 5 },
        /* twice what Ref's opened row draws one in, so each pixel is one of an iPad's */
        most: { width: 412, height: 284 },
    },
];

const holderOf = (paks: readonly P8ck[], model: string): P8ck | undefined => paks.find(p => p.files.has(model));

/** The sets some of these paks' models can draw, and how many pictures the paks have no model for. */
export function drawableSets(paks: readonly P8ck[]): { sets: PictureSet[]; undrawn: number } {
    const drawable = ({ models }: PictureSet) => Object.values(models).filter(m => holderOf(paks, m));
    return {
        sets: PICTURE_SETS.filter(s => drawable(s).length > 0),
        undrawn: PICTURE_SETS.reduce((n, s) => n + Object.keys(s.models).length - drawable(s).length, 0),
    };
}

function drawModel(pak: P8ck, model: string, { view, most }: PictureSet): Rgba {
    const textures = new Map<number, Rgba>();
    const textureOf = (id: number): Rgba => {
        const known = textures.get(id);
        if (known) return known;
        const name = `textures/${String(id).padStart(TEXTURE_DIGITS, '0')}.xbt`;
        const read = readTexture(pak.read(name), name);
        textures.set(id, read);
        return read;
    };
    return drawStill(readModel(pak.read(model)), textureOf, { view, most });
}

/** A set's pictures: one for each of its models the paks hold, a model shared by two drawn once. */
export function buildPictures(set: PictureSet, paks: readonly P8ck[]): AssetOutput[] {
    const drawn = new Map<string, Rgba>();
    return Object.entries(set.models).flatMap(([id, model]): AssetOutput[] => {
        const pak = holderOf(paks, model);
        /* its pak isn't among the player's files: the entry keeps its name alone, and the list's note says so */
        if (!pak) return [];
        const { width, height, pixels } = drawn.get(model) ?? drawModel(pak, model, set);
        drawn.set(model, { width, height, pixels });
        return [{ kind: 'image', id, purpose: 'icon', encoding: { format: 'webp', lossless: true }, width, height, pixels }];
    });
}
