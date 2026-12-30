import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin } from '@mabelguide/sdk/build';
import { AssetSandbox, InputSet, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { expect, it } from 'vitest';
import { farLists, makeTs2Exe } from './timesplitters-2/fixtures/exe.js';
import { makeLevelPak } from './timesplitters-2/fixtures/level.js';

/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

/* Building the bundle and starting the sandbox ran past vitest's 5 s default under load in
 * mabelguide-n64 (2026-12-06): this test gets room for its own work. */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 30_000;

/* The extractor as the core runs it: bundled, in the asset sandbox, reading a pak by range. */
it('lists and builds a Story map in the sandbox from a pak and the exe on disk', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'timesplitters-2-assets-'));
    await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
    const read = readPluginManifest(out);
    if ('problem' in read) throw new Error(read.problem);
    const assetsFile = read.manifest.assets?.file;
    if (assetsFile === undefined) throw new Error('the build made no assets bundle');

    const pakDir = fs.mkdtempSync(path.join(os.tmpdir(), 'timesplitters-2-paks-'));
    const pakPath = path.join(pakDir, 'l_35_ST.pak');
    fs.writeFileSync(
        pakPath,
        makeLevelPak(
            35,
            [
                { xz: [0, 0, 10, 10], y: 0 },
                { xz: [20, 0, 30, 10], y: 0 },
            ],
            [
                [0, 0, 0],
                [30, 0, 10],
            ],
        ),
    );
    fs.mkdirSync(path.join(pakDir, 'Bin64'));
    const exePath = path.join(pakDir, 'Bin64', 'TimeSplitters2.exe');
    fs.writeFileSync(exePath, makeTs2Exe(() => farLists()));
    const inputs = new InputSet([pakPath, exePath], pakDir);
    const sandbox = new AssetSandbox(await loadQuickJs(), {
        name: 'timesplitters-2',
        code: fs.readFileSync(path.join(out, assetsFile), 'utf8'),
        inputs,
        log: () => {},
        now: stillClock,
    });
    try {
        expect(sandbox.games()).toEqual(['timesplitters-2']);
        const list = sandbox.list('timesplitters-2', 'folder');
        expect(list.assets).toContainEqual({ id: 'siberia', label: 'Oblask Dam, Siberia map', locations: ['siberia'] });
        expect(list.assets).toContainEqual({ id: 'chicago', label: 'Downtown Chicago objectives', locations: ['chicago'] });
        const { outputs } = sandbox.build('timesplitters-2', 'siberia');
        expect(outputs.map(o => `${o.kind}:${o.id}`)).toEqual([
            'floorplan:siberia-main',
            'location:siberia',
        ]);
        /* MISSIONS-01: the labels are read in the sandbox too */
        const location = outputs.find(o => o.kind === 'location');
        expect(location?.kind === 'location' && location.location.objectives?.[0]?.label).toBe(
            'Test objective 1 of level 35',
        );
        const chicago = sandbox.build('timesplitters-2', 'chicago').outputs;
        expect(chicago.map(o => `${o.kind}:${o.id}`)).toEqual(['location:chicago']);
    } finally {
        sandbox.dispose();
        inputs.close();
    }
}, BUILD_AND_SANDBOX_TIMEOUT_MS);
