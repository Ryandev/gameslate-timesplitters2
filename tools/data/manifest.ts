/* Fixed parts of the TS2 registry manifest. */

export const GAME_ID = 'timesplitters-2';
export const TITLE = 'TimeSplitters 2';

export const CAPABILITIES = [
    'location',
    'map_2d',
    'objectives',
    'inventory',
    'stats',
    'chat_chips',
];

export const DIFFICULTIES = {
    easy: { label: 'Easy', rank: -1 },
    normal: { label: 'Normal', rank: 0 },
    hard: { label: 'Hard', rank: 2 },
};

export const CHIPS = [
    {
        id: 'next_obj',
        label: 'Next objective?',
        prompt: 'What should I focus on next for my current incomplete objectives without spoiling later missions?',
    },
    {
        id: 'where_portal',
        label: 'Time Crystal & Portal?',
        prompt: 'How do I reach the Time Crystal and escape portal from my current floor and progress?',
    },
    {
        id: 'secondary_objs',
        label: 'Bonus / Secondary?',
        prompt: 'Are there any subtle secondary objectives (like cabinets, cameras, or civilians) I should watch out for right here?',
    },
    {
        id: 'boss_tips',
        label: 'Combat / Boss tip?',
        prompt: 'Give me a spoiler-safe weapon or cover tip for the threats in this stage.',
    },
];

