import type { CatalogueItem, GamePack } from '@mabelguide/sdk';
import { EMPTY_CATALOGUE, gadgetChips, SHOOTER_METERS } from './catalogue.js';
import { TS2_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';

/*
 * TimeSplitters 2 (the native Win64 port inside Homefront's install, TS2 Redux). Missions and
 * objectives come from the registry; the pack adds the story gadgets the AI chips ask about.
 */
export const GADGETS: CatalogueItem[] = [
    { id: 'electrotool', label: 'ElectroTool', category: 'gadget', icon: 'electrotool' },
    { id: 'digital_camera', label: 'Digital Camera', category: 'gadget', icon: 'digital_camera' },
    { id: 'temporal_uplink', label: 'Temporal Uplink', category: 'gadget', icon: 'temporal_uplink' },
];

const pack: GamePack = {
    id: 'timesplitters-2',
    title: 'TimeSplitters 2',
    catalogue: {
        ...EMPTY_CATALOGUE,
        items: GADGETS,
        counters: [...SHOOTER_METERS],
        /* the game's manual (manual.ts; manual.test.ts holds it) */
        reference: TS2_MANUAL,
        chips: gadgetChips(GADGETS),
        variants: [{ id: 'vanilla', label: 'Story' }],
        /* the Story maps' pickups (map/pickups.ts), built on the player's PC */
        pinCategories: [
            { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon' },
            { id: PIN_CATEGORIES.ammo, label: 'Ammo', shownByDefault: true, icon: 'ammo' },
            { id: PIN_CATEGORIES.armour, label: 'Armour', shownByDefault: true, icon: 'armor' },
        ],
    },
    /* TS2 positions are already in metres */
    world: { unitsPerMeter: 1 },
};

export default pack;
