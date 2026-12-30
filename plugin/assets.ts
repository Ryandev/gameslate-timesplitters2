import type { PluginAssetsModule } from '@mabelguide/sdk/plugin';
import { ts2Extractor } from './timesplitters-2/assets.js';

/* What the cog's extraction jobs build from the player's Story paks, in the core's sandbox. */
const assets: PluginAssetsModule = {
    id: 'timesplitters-2',
    extractors: new Map([['timesplitters-2', ts2Extractor]]),
};
export default assets;
