import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { declaresFile } from '@mabelguide/sdk';
import assets from './assets.js';

/*
 * What the manifest must agree with that `validate` and `support` can't see. They check the rest:
 * the builds the code reads (both ways), and `icons` against the pictures a pack shows.
 */
/* the parts read here; the build parses the whole file with PluginManifestSchema */
const manifest = z
    .object({
        name: z.string(),
        version: z.string(),
        games: z.array(
            z.object({
                id: z.string(),
                /* `files` has no default: a location without it asks for every file (FILES-01) */
                inputs: z.array(z.object({ files: z.array(z.string()) })).default([]),
            }),
        ),
    })
    .parse(JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8')));
const pkg = z
    .object({ version: z.string() })
    .parse(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')));

/* a word in capitals with no lower case ("N64", "PS1", "GC") is an abbreviation */
const ABBREVIATION = /^(?=.*[A-Z])[A-Z0-9]{2,}$/;

describe('plugin manifest', () => {
    /* `name` heads the plugin's card in Settings: what the player knows it as, the console in full
     * or the game or port, with no bracketed note and no bare abbreviation (the maintainer,
     * 2026-12-14: "N64 (emulator)" and "PlayStation (PS1)" sat beside "GameCube") */
    it('is named as the player knows it', () => {
        expect(manifest.name).not.toMatch(/[()[\]{}]/);
        expect(manifest.name.split(/\s+/).filter(w => ABBREVIATION.test(w))).toEqual([]);
    });

    /* the release checks the tag against both, but only once the tag is pushed */
    it('carries the package version', () => {
        expect(manifest.version).toBe(pkg.version);
    });

    /* the app offers Build only for a game with input folders: five mabelguide-n64 games had
     * extractors and none, so players couldn't build their maps (2026-12-06) */
    it('gives every game the assets module builds an input to build from', () => {
        const without = [...assets.extractors.keys()].filter(
            id => (manifest.games.find(g => g.id === id)?.inputs.length ?? 0) === 0,
        );
        expect(without).toEqual([]);
    });
});

/* the question before a build says what is read, and until 2026-12-29 it said "every file" */
describe('FILES-01: the files the plugin asks for', () => {
    const files = manifest.games.flatMap(g => g.inputs.flatMap(i => i.files));

    it('are named by kind or by name, never "every file"', () => {
        expect(files.length).toBeGreaterThan(0);
        expect(files.filter(f => f === '*' || f.endsWith('/*'))).toEqual([]);
    });

    it('are the paks and the one program the build opens, where the game has them', () => {
        for (const [sub, name] of [
            ['', 'l_10_ST.pak'],
            ['Bin64', 'l_10_ST.pak'],
            ['Bin64', 'TimeSplitters2.exe'],
        ] as const)
            expect(declaresFile(files, sub, name), `${sub}/${name}`).toBe(true);
    });

    it.each([
        ['', 'steam_appid.txt'],
        ['', 'user.cfg'],
        ['Bin64', 'Homefront2_Release.exe'],
        ['Bin64', 'steam_api64.dll'],
        ['Bin64', 'error.log'],
    ])('leave out %s/%s', (sub, name) => {
        expect(declaresFile(files, sub, name)).toBe(false);
    });
});
