import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts lays it out), in our own words from a fact list built from the
 * sources the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with
 * them. Names of people, places, items and weapons only; no game text.
 *
 * The buttons are the PlayStation 2 pad's Classic layout, each kept where two sources name the
 * same button for the same act. The pack reads the Win64 port inside
 * Homefront, whose own buttons no source here gives (README, Limitations).
 */

export interface Ts2ManualEntry {
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

/** Shown from the start: where the opening leaves things, and no further. */
export const TS2_BACKSTORY: readonly Ts2ManualEntry[] = [
    {
        id: 'you',
        title: 'You',
        summary:
            'You are Sergeant Cortez, after ten Time Crystals the TimeSplitters have strewn between 1853 and 2401. In almost every era you wake up as somebody local, with a job of theirs to get done, and the crystal lies somewhere along the way.',
        notes: ['Corporal Hart, your fellow marine, stayed behind at the portal’s controls to send you on.'],
    },
    {
        id: 'stakes',
        title: 'Why it matters',
        summary:
            'Left with the crystals, the TimeSplitters could reach into mankind’s past and tamper with it. Earth and the aliens are already at war.',
        notes: [
            'The crystals were taken from a space station, and the marines lost them through its portal.',
        ],
    },
];

/** Shown from the start, at the Backstory's depth. */
export const TS2_PEOPLE: readonly Ts2ManualEntry[] = [
    {
        id: 'cortez',
        title: 'Sergeant Cortez, the space marine',
        summary: 'The one you play: he travels to each era in turn and takes on the life of someone there.',
    },
    {
        id: 'hart',
        title: 'Corporal Hart, his partner',
        summary: 'A fellow space marine, who stays behind at the portal’s controls.',
    },
    {
        id: 'timesplitters',
        title: 'The TimeSplitters, the enemy',
        summary: 'Aliens at war with humankind; they took the crystals into the past.',
    },
];

/** How to Play: the pad, then the rules of a Story mission. */
export const TS2_HOW_TO_PLAY: readonly Ts2ManualEntry[] = [
    {
        id: 'controls',
        title: 'The pad (Classic layout)',
        rows: [
            { label: 'Left stick', detail: 'Walk forward and back, and step to either side.', buttons: ['L3'], short: 'Walk and sidestep' },
            { label: 'Right stick', detail: 'Turn, and look up or down.', buttons: ['R3'], short: 'Turn and look' },
            { label: 'Right stick, in Aim mode', detail: 'Move the crosshair.', buttons: ['R3'], when: ['aiming'], short: 'Move the crosshair' },
            { label: 'R2', detail: 'Fire.', buttons: ['R2'], short: 'Fire' },
            { label: 'R1', detail: 'Second fire mode; on a gun with only one, the same as R2.', buttons: ['R1'], short: 'Second fire mode' },
            { label: 'L2', detail: 'Aim mode, while held.', buttons: ['L2'], when: ['held'], short: 'Aim mode' },
            { label: 'L1', detail: 'Crouch or stand (a toggle).', buttons: ['L1'], short: 'Crouch or stand' },
            { label: 'Triangle', detail: 'Reload now, before the magazine runs dry.', buttons: ['Triangle'], short: 'Reload' },
            { label: 'Cross', detail: 'Use what you stand at.', buttons: ['Cross'], when: ['at the right spot'], short: 'Use what you stand at' },
            { label: 'D-pad left and right', detail: 'The previous or next weapon carried.', buttons: ['dpad'], short: 'Change weapon' },
            { label: 'D-pad up and down', detail: 'Zoom in or out, in Aim mode, with a weapon that has a scope.', buttons: ['dpad'], when: ['aiming'], short: 'Zoom' },
        ],
        notes: [
            'Inverse look, auto aim, the view levelling itself, and holding or toggling Aim mode and crouch are all settings in the options.',
        ],
    },
    {
        id: 'missions',
        title: 'Picking a mission',
        summary:
            'Story mode lists its missions by year. Only Siberia is open at first, and finishing a mission opens the one after it.',
        notes: [
            'Choose Easy, Normal or Hard for each run: Hard adds tasks that Easy leaves out.',
            'A second player can join in Story mode.',
            'Arcade mode’s extra characters and cheats are earned in Story missions.',
        ],
    },
    {
        id: 'objectives',
        title: 'Objectives and the crystal',
        summary:
            'The task list grows as you play, and one task is always that era’s Time Crystal.',
        notes: [
            'End a mission at the Time Portal, which usually opens once you hold the crystal.',
            'Restart from the pause menu and, past the halfway checkpoint most missions have, you pick up from there.',
        ],
    },
    {
        id: 'health',
        title: 'Health, armour and ammo',
        summary:
            'Two bars show how much more you can take: your health, and the armour you’ve picked up on the way.',
        notes: [
            'Armour pickups top that bar up.',
            'The weapon in hand shows its ammo, and the count for its second mode where it has one. It reloads by itself when the magazine is empty.',
            'Some guns can be carried two at a time, one for each hand.',
        ],
    },
    {
        id: 'gadgets',
        title: 'Gadgets',
        summary:
            'Some missions hand you a gadget. The Temporal Uplink shows a map of the level, which is handy for keeping out of sight.',
    },
    {
        id: 'profile',
        title: 'Your profile',
        summary:
            'Your unlocked characters and statistics go with the player profile chosen as the game starts.',
    },
];
