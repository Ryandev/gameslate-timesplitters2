/*
 * TimeSplitters 2 Story stage tables: objective/portal pins, the per-mission floor bands by
 * section median Y in metres, mission objectives (ids and the difficulties they apply on) and the
 * arcade/frontend locations. A pin names the entries of its level's setup in TimeSplitters2.exe it
 * stands on, not a position: positions traced from the game are built on the player's PC
 * (map/pins.ts). Objective labels are the game's own text, so they are not here either: the
 * committed registry numbers them ("Objective 1").
 */

/** An entry of a Story level's setup in the exe: its prop list, or its list of points. */
export interface PinSource {
    list: 'props' | 'points';
    index: number;
}

export interface StoryPin {
    id: string;
    label: string;
    /** the setup entries the pin stands on; with several, it stands at their middle */
    from: readonly PinSource[];
    kind: 'objective' | 'exit' | 'poi';
    requiresObjective: string;
}

/** A pin with its position, read from the player's exe. */
export type PlacedPin = Omit<StoryPin, 'from'> & {
    world: readonly [number, number, number];
    /** the difficulties its props are placed on, when not every one */
    difficulties?: readonly string[];
};

export interface FloorSplit {
    slug: string;
    name: string;
    yLo: number;
    yHi: number;
}

export interface Objective {
    id: string;
    minDifficulty?: string;
    difficulties?: string[];
}

export interface StoryMission {
    levelId: number;
    locationId: string;
    name: string;
    act: string;
    objectives: Objective[];
}

export interface ArcadeLocation {
    locationId: string;
    name: string;
    act: string;
}

export const STORY_PINS: ReadonlyMap<number, readonly StoryPin[]> = new Map<number, StoryPin[]>([
    [
        35,
        [
            {
                id: 'dish_ant',
                label: 'Comms Dish',
                from: [{ list: 'props', index: 19 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'cab_1',
                label: 'Filing Cabinet',
                from: [{ list: 'props', index: 2 }],
                kind: 'objective',
                requiresObjective: 'obj_6',
            },
            {
                id: 'cab_2',
                label: 'Filing Cabinet',
                from: [{ list: 'props', index: 3 }],
                kind: 'objective',
                requiresObjective: 'obj_6',
            },
            {
                id: 'cab_3',
                label: 'Filing Cabinet',
                from: [{ list: 'props', index: 1 }],
                kind: 'objective',
                requiresObjective: 'obj_6',
            },
            {
                id: 'cab_4',
                label: 'Filing Cabinets (×2)',
                from: [{ list: 'props', index: 4 }, { list: 'props', index: 5 }],
                kind: 'objective',
                requiresObjective: 'obj_6',
            },
            {
                id: 'bio_cage',
                label: 'Bio-Hazard & Time Crystal',
                from: [{ list: 'props', index: 179 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'control_room',
                label: 'Control Room (the disk restores power)',
                from: [
                    { list: 'props', index: 147 },
                    { list: 'props', index: 149 },
                    { list: 'props', index: 153 },
                ],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
            {
                id: 'dam_crest',
                label: 'Dam Crest (gunship; portal on Normal and Hard)',
                from: [{ list: 'points', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_5',
            },
        ],
    ],
    [
        20,
        [
            {
                id: 'barrel_1',
                label: 'Whisky Barrel',
                from: [{ list: 'props', index: 12 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'barrel_2',
                label: 'Whisky Barrel',
                from: [{ list: 'props', index: 13 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'barrel_3',
                label: 'Whisky Barrel',
                from: [{ list: 'props', index: 30 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'barrel_4',
                label: 'Whisky Barrel',
                from: [{ list: 'props', index: 111 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'phone_1',
                label: 'Phone Booth',
                from: [{ list: 'props', index: 159 }],
                kind: 'objective',
                requiresObjective: 'obj_4',
            },
            {
                id: 'phone_2',
                label: 'Phone Booth',
                from: [{ list: 'props', index: 161 }],
                kind: 'objective',
                requiresObjective: 'obj_4',
            },
            {
                id: 'marco_wh',
                label: "Marco's Hideout",
                from: [{ list: 'props', index: 27 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'tony_safe',
                label: "Tony's Safe (the pass card on Normal and Hard)",
                from: [{ list: 'props', index: 127 }],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
        ],
    ],
    [
        34,
        [
            {
                id: 'cell_1',
                label: 'Maiden Cell',
                from: [{ list: 'props', index: 60 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'cell_2',
                label: 'Maiden Cell',
                from: [{ list: 'props', index: 61 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'sewer_gate',
                label: 'Sewer Gate',
                from: [{ list: 'props', index: 56 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'nave_daemon',
                label: 'Nave (Portal Daemon)',
                from: [{ list: 'props', index: 47 }, { list: 'props', index: 50 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'bell_ropes',
                label: 'Bell Ropes',
                from: [{ list: 'props', index: 58 }, { list: 'props', index: 59 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
        ],
    ],
    [
        40,
        [
            {
                id: 'crashed_ufo',
                label: 'Crashed UFO',
                from: [{ list: 'props', index: 3 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'iris_door',
                label: 'UFO Base Entrance',
                from: [{ list: 'props', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'big_ufo',
                label: 'Large UFO',
                from: [{ list: 'props', index: 1 }],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
        ],
    ],
    [
        38,
        [
            {
                id: 'hacker_laptop',
                label: "Hacker's Laptop",
                from: [{ list: 'props', index: 18 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'camera_room',
                label: 'Camera Monitors (watch the password)',
                from: [{ list: 'props', index: 28 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'ts_machine',
                label: 'TimeSplitter Machine',
                from: [{ list: 'props', index: 22 }],
                kind: 'objective',
                requiresObjective: 'obj_4',
            },
            {
                id: 'upload_pc',
                label: 'Computer',
                from: [{ list: 'props', index: 17 }],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
        ],
    ],
    [
        32,
        [
            {
                id: 'jail_cell',
                label: "Ramona's Jail Cell",
                from: [{ list: 'props', index: 24 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'poster_1',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_2',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 1 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_3',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 2 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_4',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 4 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_5',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 5 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_6',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 3 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'poster_7',
                label: 'Wanted Poster',
                from: [{ list: 'props', index: 6 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'barn_water',
                label: 'Barn Water Barrels',
                from: [{ list: 'props', index: 34 }, { list: 'props', index: 35 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'mine_colonel',
                label: "Rail Lever (the Colonel's building)",
                from: [{ list: 'props', index: 80 }],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
        ],
    ],
    [
        31,
        [
            {
                id: 'bomb_1',
                label: 'Bomb',
                from: [{ list: 'props', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'bomb_2',
                label: 'Bomb',
                from: [{ list: 'props', index: 1 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'bomb_3',
                label: 'Bomb',
                from: [{ list: 'props', index: 3 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'bomb_4',
                label: 'Bomb',
                from: [{ list: 'props', index: 4 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'bomb_5',
                label: 'Bomb',
                from: [{ list: 'props', index: 2 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'reactor_1',
                label: 'Reactor Switch',
                from: [{ list: 'props', index: 187 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'reactor_2',
                label: 'Reactor Switch',
                from: [{ list: 'props', index: 188 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'reactor_3',
                label: 'Reactor Switch',
                from: [{ list: 'props', index: 189 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'reactor_room',
                label: 'Reactor Room (Khallos)',
                from: [
                    { list: 'props', index: 187 },
                    { list: 'props', index: 188 },
                    { list: 'props', index: 189 },
                ],
                kind: 'objective',
                requiresObjective: 'obj_5',
            },
        ],
    ],
    [
        48,
        [
            {
                id: 'temple_lever',
                label: 'Temple Lever',
                from: [{ list: 'props', index: 42 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'falls_crank',
                label: 'Waterfall Crank',
                from: [{ list: 'props', index: 40 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'aztec_crystal',
                label: 'Time Crystal',
                from: [{ list: 'props', index: 19 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'stone_faces',
                label: 'Seven Stone Faces',
                from: [
                    { list: 'props', index: 22 },
                    { list: 'props', index: 23 },
                    { list: 'props', index: 24 },
                    { list: 'props', index: 25 },
                    { list: 'props', index: 26 },
                    { list: 'props', index: 27 },
                    { list: 'props', index: 28 },
                ],
                kind: 'objective',
                requiresObjective: 'obj_3',
            },
        ],
    ],
    [
        41,
        [
            {
                id: 'bridge_sw',
                label: 'Processing Bridge Switch',
                from: [{ list: 'props', index: 4 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'node_1',
                label: 'Energy Node',
                from: [{ list: 'props', index: 6 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_2',
                label: 'Energy Node',
                from: [{ list: 'props', index: 7 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_3',
                label: 'Energy Node',
                from: [{ list: 'props', index: 12 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_4',
                label: 'Energy Node',
                from: [{ list: 'props', index: 13 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_5',
                label: 'Energy Node (shielded)',
                from: [{ list: 'props', index: 11 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_6',
                label: 'Energy Node (moved by a console)',
                from: [{ list: 'props', index: 8 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'node_7',
                label: 'Energy Node (moved by a console)',
                from: [{ list: 'props', index: 10 }],
                kind: 'objective',
                requiresObjective: 'obj_2',
            },
            {
                id: 'machinist',
                label: 'The Machinist',
                from: [{ list: 'props', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_6',
            },
            {
                id: 'rf_portal',
                label: 'Time Portal',
                from: [{ list: 'points', index: 24 }],
                kind: 'exit',
                requiresObjective: 'obj_5',
            },
        ],
    ],
    [
        39,
        [
            {
                id: 'destruct_1',
                label: 'Self-Destruct Console 1',
                from: [{ list: 'props', index: 0 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'destruct_2',
                label: 'Self-Destruct Console 2',
                from: [{ list: 'props', index: 4 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'destruct_3',
                label: 'Self-Destruct Console 3',
                from: [{ list: 'props', index: 10 }],
                kind: 'objective',
                requiresObjective: 'obj_0',
            },
            {
                id: 'airlock_sw',
                label: 'Airlock (the gun is outside)',
                from: [{ list: 'props', index: 30 }],
                kind: 'objective',
                requiresObjective: 'obj_1',
            },
            {
                id: 'escape_ship',
                label: 'Escape Hangar Ship',
                from: [{ list: 'props', index: 31 }],
                kind: 'exit',
                requiresObjective: 'obj_2',
            },
        ],
    ],
]);

export const FLOOR_SPLITS: ReadonlyMap<number, readonly FloorSplit[]> = new Map<
    number,
    FloorSplit[]
>([
    [
        35,
        [
            { slug: 'siberia-upper', name: 'Dam Crest & Heliport', yLo: 24.0, yHi: 90.0 },
            { slug: 'siberia-main', name: 'Main Compound, Dish & Tunnels', yLo: -3.0, yHi: 24.0 },
            {
                slug: 'siberia-lower',
                name: 'Underground Bio-Lab & Dig Site',
                yLo: -80.0,
                yHi: -3.0,
            },
        ],
    ],
    [
        20,
        [
            {
                slug: 'chicago-upper',
                name: 'Sunrise Nightclub & Upper Tenements',
                yLo: 5.5,
                yHi: 50.0,
            },
            {
                slug: 'chicago-streets',
                name: 'Downtown Streets, Docks & Speakeasy',
                yLo: -15.0,
                yHi: 5.5,
            },
        ],
    ],
    [
        34,
        [
            { slug: 'notre_dame-roof', name: 'Belfry & Cathedral Roof', yLo: 9.5, yHi: 50.0 },
            { slug: 'notre_dame-nave', name: 'Cathedral Nave & Galleries', yLo: -8.5, yHi: 9.5 },
            {
                slug: 'notre_dame-crypt',
                name: 'Catacombs & Underground Crypts',
                yLo: -45.0,
                yHi: -8.5,
            },
        ],
    ],
    [
        40,
        [
            { slug: 'planet_x-surface', name: 'Canyon Crash Site & Beach', yLo: -4.5, yHi: 40.0 },
            {
                slug: 'planet_x-base',
                name: 'Underground UFO Base & Caverns',
                yLo: -50.0,
                yHi: -4.5,
            },
        ],
    ],
    [
        38,
        [
            {
                slug: 'neotokyo-streets',
                name: 'City Streets & Police Precinct',
                yLo: -0.8,
                yHi: 25.0,
            },
            {
                slug: 'neotokyo-lab',
                name: 'Subway & TimeSplitter Research Lab',
                yLo: -20.0,
                yHi: -0.8,
            },
        ],
    ],
    [
        32,
        [{ slug: 'wild_west-main', name: 'Main Street, Jail, Barn & Mine', yLo: -25.0, yHi: 25.0 }],
    ],
    [
        31,
        [
            {
                slug: 'atom_smasher-upper',
                name: 'Bunkers, Control Rooms & Train Bay',
                yLo: -13.0,
                yHi: 15.0,
            },
            {
                slug: 'atom_smasher-core',
                name: 'Lower Reactor Core & Bomb Silos',
                yLo: -40.0,
                yHi: -13.0,
            },
        ],
    ],
    [
        48,
        [
            {
                slug: 'aztec_ruins-jungle',
                name: 'Jungle Courtyards & Pyramid Exterior',
                yLo: -18.0,
                yHi: 50.0,
            },
            {
                slug: 'aztec_ruins-temple',
                name: 'Lost Temple Sanctum & Golem Chambers',
                yLo: -70.0,
                yHi: -18.0,
            },
        ],
    ],
    [
        41,
        [
            {
                slug: 'robot_factory-upper',
                name: 'Upper Catwalks & Energy Nodes',
                yLo: 3.5,
                yHi: 40.0,
            },
            {
                slug: 'robot_factory-core',
                name: 'Inner Processing & Machinist Core',
                yLo: -20.0,
                yHi: 3.5,
            },
        ],
    ],
    [
        39,
        [
            {
                slug: 'space_station-bridge',
                name: 'Command Bridge & Self-Destruct Core',
                yLo: 70.0,
                yHi: 130.0,
            },
            {
                slug: 'space_station-decks',
                name: 'Mid Decks & Defense Turrets',
                yLo: 35.0,
                yHi: 70.0,
            },
            {
                slug: 'space_station-hangar',
                name: 'Lower Escape Hangar & Dock',
                yLo: -10.0,
                yHi: 35.0,
            },
        ],
    ],
]);

/** A Story level's floors, by the heights that part them. */
export function getFloorSplits(levelId: number): readonly FloorSplit[] {
    const splits = FLOOR_SPLITS.get(levelId);
    if (splits === undefined) throw new Error(`No FLOOR_SPLITS for level ${levelId}`);
    return splits;
}

export const STORY_MISSIONS: readonly StoryMission[] = [
    {
        levelId: 35,
        locationId: 'siberia',
        name: 'Oblask Dam, Siberia',
        act: '1990 · Mission 1',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3', minDifficulty: 'normal' },
            { id: 'obj_4', minDifficulty: 'normal' },
            { id: 'obj_5', minDifficulty: 'normal' },
            { id: 'obj_6' },
            { id: 'obj_7', minDifficulty: 'normal' },
            { id: 'obj_8' },
            { id: 'obj_9' },
        ],
    },
    {
        levelId: 20,
        locationId: 'chicago',
        name: 'Downtown Chicago',
        act: '1932 · Mission 2',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
            { id: 'obj_4' },
            { id: 'obj_5', difficulties: [] },
            { id: 'obj_6' },
            { id: 'obj_7' },
            { id: 'obj_8' },
            { id: 'obj_9', minDifficulty: 'normal' },
            { id: 'obj_10' },
        ],
    },
    {
        levelId: 34,
        locationId: 'notre_dame',
        name: 'Notre Dame Cathedral',
        act: '1895 · Mission 3',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
            { id: 'obj_4' },
            { id: 'obj_5' },
            { id: 'obj_6' },
        ],
    },
    {
        levelId: 40,
        locationId: 'planet_x',
        name: 'Return to Planet X',
        act: '2280 · Mission 4',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1', minDifficulty: 'normal' },
            { id: 'obj_2', minDifficulty: 'normal' },
            { id: 'obj_3' },
            { id: 'obj_4' },
            { id: 'obj_5' },
            { id: 'obj_6' },
        ],
    },
    {
        levelId: 38,
        locationId: 'neotokyo',
        name: 'NeoTokyo',
        act: '2019 · Mission 5',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2', minDifficulty: 'normal' },
            { id: 'obj_3', minDifficulty: 'normal' },
            { id: 'obj_4' },
            { id: 'obj_5', difficulties: ['easy'] },
            { id: 'obj_6' },
            { id: 'obj_7' },
            { id: 'obj_8', minDifficulty: 'normal' },
        ],
    },
    {
        levelId: 32,
        locationId: 'wild_west',
        name: 'Wild West',
        act: '1853 · Mission 6',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
            { id: 'obj_4', difficulties: [] },
            { id: 'obj_5' },
            { id: 'obj_6' },
        ],
    },
    {
        levelId: 31,
        locationId: 'atom_smasher',
        name: 'AtomSmasher',
        act: '1972 · Mission 7',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
            { id: 'obj_4' },
            { id: 'obj_5' },
        ],
    },
    {
        levelId: 48,
        locationId: 'aztec_ruins',
        name: 'Aztec Ruins',
        act: '1920 · Mission 8',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
        ],
    },
    {
        levelId: 41,
        locationId: 'robot_factory',
        name: 'Robot Factory',
        act: '2315 · Mission 9',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
            { id: 'obj_4' },
            { id: 'obj_5' },
            { id: 'obj_6' },
        ],
    },
    {
        levelId: 39,
        locationId: 'space_station',
        name: 'Space Station',
        act: '2401 · Mission 10',
        objectives: [
            { id: 'obj_0' },
            { id: 'obj_1' },
            { id: 'obj_2' },
            { id: 'obj_3' },
        ],
    },
];

export const ARCADE_LOCATIONS: readonly ArcadeLocation[] = [
    { locationId: 'compound', name: 'Compound', act: 'Arcade & Challenge' },
    { locationId: 'streets', name: 'Streets', act: 'Arcade & Challenge' },
    { locationId: 'site', name: 'Site', act: 'Arcade & Challenge' },
    { locationId: 'chinese', name: 'Chinese Restaurant', act: 'Arcade & Challenge' },
    { locationId: 'aztec_arcade', name: 'Aztec', act: 'Arcade & Challenge' },
    { locationId: 'hangar', name: 'Hangar', act: 'Arcade & Challenge' },
    { locationId: 'ice_station', name: 'Ice Station', act: 'Arcade & Challenge' },
    { locationId: 'mexican_mission', name: 'Mexican Mission', act: 'Arcade & Challenge' },
    { locationId: 'nightclub', name: 'Nightclub', act: 'Arcade & Challenge' },
    { locationId: 'hospital', name: 'Hospital', act: 'Arcade & Challenge' },
    { locationId: 'scrapyard', name: 'Scrapyard', act: 'Arcade & Challenge' },
    { locationId: 'circus', name: 'Circus', act: 'Arcade & Challenge' },
    { locationId: 'ufopia', name: 'Ufopia', act: 'Arcade & Challenge' },
    { locationId: 'training_ground', name: 'Training Ground', act: 'Arcade & Challenge' },
    { locationId: 'chasm', name: 'Chasm', act: 'Arcade & Challenge' },
    {
        locationId: 'robot_factory_arcade',
        name: 'Robot Factory (Arcade)',
        act: 'Arcade & Challenge',
    },
    { locationId: 'scrapyard_arcade', name: 'Scrapyard (Challenge)', act: 'Arcade & Challenge' },
    { locationId: 'tileset_map', name: 'MapMaker Custom Map', act: 'MapMaker' },
    { locationId: 'main_menu', name: 'TimeSplitters 2 Main Menu', act: 'Frontend' },
    { locationId: 'mapmaker', name: 'MapMaker Editor', act: 'Frontend' },
    { locationId: 'loading_screen', name: 'Temporal Portal Transit', act: 'System' },
    { locationId: 'credits', name: 'End Credits', act: 'Frontend' },
    { locationId: 'intro_cutscene', name: 'Space Station Prologue', act: 'Cutscene' },
];
