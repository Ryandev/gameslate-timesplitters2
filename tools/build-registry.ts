/*
 * Writes the committed TimeSplitters 2 registry entry (tools/registry.ts) into
 * plugin/registry/games/timesplitters-2/. Needs no game files: the maps come from the asset
 * extractor on the player's PC. Run: yarn registry:build
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_GAME_DIR, registryFiles } from './registry.js';

const gameDir = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), REGISTRY_GAME_DIR);
mkdirSync(gameDir, { recursive: true });
for (const [name, bytes] of registryFiles()) writeFileSync(join(gameDir, name), bytes, 'utf-8');
console.log(`==> Wrote ${gameDir}`);
