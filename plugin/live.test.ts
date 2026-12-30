import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Bytes, checkCatalogue, progressCountProblems, spoilerProblems } from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { expect, it } from 'vitest';
import { TS2_OBJECTIVE_PROGRESS_SPECS, TS2_OFFSETS as O } from './timesplitters-2/offsets.js';
import { timeSplitters2Plugin } from './timesplitters-2/source.js';

/*
 * Building the bundle and loading it in QuickJS took 4.1-4.4 s for mabelguide-n64 at a load average
 * of 30-50, and ran past vitest's 5 s default twice at about 27 (2026-12-06): this test gets room
 * for its own work, not a raised global default.
 */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 30_000;
/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

const BUILD_ID = '8a9aa6d976cb69489e87c4330cf86369';
const MODULE_BASE = 0x140000000n;
const PAGE_BYTES = 0x1000;

/* Little-endian process memory, zero wherever nothing was written. */
function fakeProcess() {
    const pages = new Map<bigint, Uint8Array>();
    const page = (index: bigint): Uint8Array => {
        let p = pages.get(index);
        if (!p) pages.set(index, (p = new Uint8Array(PAGE_BYTES)));
        return p;
    };
    const bytesAt = (address: bigint, n: number): Uint8Array => {
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            const a = address + BigInt(i);
            out[i] = pages.get(a / BigInt(PAGE_BYTES))?.[Number(a % BigInt(PAGE_BYTES))] ?? 0;
        }
        return out;
    };
    const put = (address: bigint, bytes: Uint8Array) => {
        bytes.forEach((b, i) => {
            const a = address + BigInt(i);
            page(a / BigInt(PAGE_BYTES))[Number(a % BigInt(PAGE_BYTES))] = b;
        });
    };
    const encode = (n: number, fill: (v: DataView) => void) => {
        const buf = new Uint8Array(n);
        fill(new DataView(buf.buffer));
        return buf;
    };
    /* reads starting at these addresses fail, as an unmapped page does */
    const failing = new Set<bigint>();
    const memory: GameMemory = {
        buildId: BUILD_ID,
        commandLine: [],
        moduleBase: MODULE_BASE,
        read: (address, n) => (failing.has(address) ? null : new Bytes(bytesAt(address, n))),
        isValidRange: () => true,
        resolveSymbol: () => null,
        refreshMappings: () => {},
    };
    return {
        memory,
        i32: (a: bigint, v: number) => put(a, encode(4, d => d.setInt32(0, v, true))),
        i16: (a: bigint, v: number) => put(a, encode(2, d => d.setInt16(0, v, true))),
        f32: (a: bigint, v: number) => put(a, encode(4, d => d.setFloat32(0, v, true))),
        ptr: (a: bigint, v: bigint) => put(a, encode(8, d => d.setBigUint64(0, v, true))),
        failRead: (a: bigint) => failing.add(a),
    };
}

const rva = (offset: number) => MODULE_BASE + BigInt(offset);
const at = (base: bigint, offset: number) => base + BigInt(offset);

const PLAYER = 0x20000000n;
const PLAYER_ENTITY = 0x20001000n;
const PLAYER_CHR = 0x20002000n;
const OBJECTIVES = 0x20020000n;
const TONY_ENTITY = 0x20010000n;
const POOL = 0x21000000n;
const TONY_SLOT = POOL + BigInt(O.chr.stride);

/* Chicago on Normal: the player with a Tommy Gun, a barrel drained of four, Big Tony nearby. */
function chicagoProcess() {
    return chicagoFake().memory;
}

function chicagoFake() {
    const p = fakeProcess();
    const player = PLAYER;
    const entity = PLAYER_ENTITY;
    const chr = PLAYER_CHR;
    const tonyEntity = TONY_ENTITY;
    const objectives = OBJECTIVES;
    const pool = POOL;
    p.i32(rva(O.rva.currentLevelId), 20);
    p.i32(rva(O.rva.gameMode), 4);
    p.i32(rva(O.rva.storyDifficulty), 1);
    p.i32(rva(O.rva.gameTick), 1234);
    p.ptr(rva(O.rva.localPlayerPtr), player);
    p.f32(at(player, O.player.posX), 45.5);
    p.f32(at(player, O.player.posY), 28.1);
    p.f32(at(player, O.player.posZ), -47.3);
    p.f32(at(player, O.player.yawDeg), 90);
    p.i32(at(player, O.player.state), 1);
    p.i32(at(player, O.player.roomId), 15);
    p.ptr(at(player, O.player.entityPtr), entity);
    p.i32(at(entity, O.entity.type), 8);
    p.i32(at(entity, O.entity.roomId), 15);
    p.f32(at(entity, O.entity.health), 80);
    p.f32(at(entity, O.entity.maxHealth), 100);
    p.ptr(at(entity, O.entity.chrPtr), chr);
    p.f32(at(chr, O.chr.armor), 25);
    p.f32(at(chr, O.chr.maxArmor), 100);
    p.i32(at(chr, O.chr.rightGunWeaponId), 29);
    p.i32(at(chr, O.chr.ownedWeaponsOffset), 1);
    p.i32(at(chr, O.chr.ownedWeaponsOffset + 28 * 4), 1);
    p.ptr(rva(O.rva.objectivesArrayPtr), objectives);
    p.i32(rva(O.rva.totalObjectivesCount), 11);
    for (let i = 0; i < 11; i++) p.i32(at(objectives, i * O.objective.stride + O.objective.status), 2);
    p.i32(rva(0x3f27340), 4);
    p.i32(rva(0x3f27344), 3);
    p.ptr(rva(O.rva.chrPoolPtr), pool);
    p.ptr(at(pool, O.chr.entityPtr), entity);
    const tonySlot = at(pool, O.chr.stride);
    p.i16(at(tonySlot, O.chr.charId), 13);
    p.ptr(at(tonySlot, O.chr.entityPtr), tonyEntity);
    p.i32(at(tonyEntity, O.entity.type), 8);
    p.f32(at(tonyEntity, O.entity.health), 6);
    p.f32(at(tonyEntity, O.entity.maxHealth), 24);
    p.f32(at(tonyEntity, O.entity.posX), 48.9);
    p.f32(at(tonyEntity, O.entity.posY), 18.8);
    p.f32(at(tonyEntity, O.entity.posZ), -86.4);
    p.i32(at(tonyEntity, O.entity.roomId), 30);
    return p;
}

/* The plugin as the core runs it: built, checked and loaded in the core's own sandbox. */
it('builds, passes the core checks, and decodes in the sandbox exactly as natively', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'timesplitters-2-'));
    await buildPlugin({
        srcDir: path.resolve(__dirname),
        outDir: out,
        testedWith: ['test'],
    });
    const read = readPluginManifest(out);
    if ('problem' in read) throw new Error(read.problem);
    const plugin = inspectPlugin(await loadQuickJs(), out, read.manifest, {
        coreVersion: 'test',
        log: () => {},
        now: stillClock,
    });
    if (typeof plugin === 'string') throw new Error(plugin);
    expect(plugin.warnings).toEqual([]);

    const source = plugin.live.sources.find(s => s.gameId === 'timesplitters-2');
    const sandboxed = source?.createSession(chicagoProcess())?.poll();
    const native = timeSplitters2Plugin.createSession(chicagoProcess())?.poll();
    expect(sandboxed).toMatchObject({
        phase: 'in_stage',
        locationId: 'chicago',
        difficulty: 'normal',
        position: { x: 45.5, y: 28.1, z: -47.3, headingDeg: 90, roomId: 15 },
        equipped: 'tommy_gun',
        inventory: ['tommy_gun'],
        counters: { healthPct: 80, shieldPct: 25 },
        objectiveProgress: { obj_0: { current: 3, target: 4 } },
        enemies: [
            { id: 'ts2_chr_1', label: 'Big Tony', x: 48.9, y: 18.8, z: -86.4, roomId: 30, health: { left: 25, full: 100 }, boss: true },
        ],
        npcs: [],
    });
    /* everything but the poll's own clock */
    const withoutClock = (s: typeof native) => s && { ...s, provenance: { ...s.provenance, asOf: 0 } };
    expect(withoutClock(sandboxed)).toEqual(withoutClock(native));

    /* the pack contract: every condition, slot and counter names something the catalogue has */
    for (const pack of plugin.live.packs) expect(checkCatalogue(pack.catalogue)).toEqual([]);
    /* always-drawn text (a chip, a title) names nothing the pack gates with revealWhen: the
     * core's spoiler level would hold the gated thing back and the text would give it away */
    for (const pack of plugin.live.packs) expect(spoilerProblems(pack.catalogue)).toEqual([]);
    /* design rule 12: a count toward a whole opens the checklist of what's left */
    for (const pack of plugin.live.packs) expect(progressCountProblems(pack.catalogue)).toEqual([]);
}, BUILD_AND_SANDBOX_TIMEOUT_MS);

const peopleOf = (p: ReturnType<typeof chicagoFake>) => {
    const state = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(state?.locationId).toBe('chicago');
    return { enemies: state?.enemies, npcs: state?.npcs };
};

it('PEOPLE-03, PEOPLE-04: a boss has a bar whole, is the boss once hurt, and is gone once dead', () => {
    const p = chicagoFake();
    p.f32(at(TONY_ENTITY, O.entity.health), 24);
    const whole = peopleOf(p).enemies;
    expect(whole).toMatchObject([{ label: 'Big Tony', health: { left: 100, full: 100 } }]);
    expect(whole?.[0]).not.toHaveProperty('boss');
    p.f32(at(TONY_ENTITY, O.entity.health), 12);
    expect(peopleOf(p).enemies).toMatchObject([{ health: { left: 50, full: 100 }, boss: true }]);
    p.f32(at(TONY_ENTITY, O.entity.health), 0);
    expect(peopleOf(p).enemies).toEqual([]);
});

it('PEOPLE-02, PEOPLE-03: a friend is no enemy and has no health', () => {
    const p = chicagoFake();
    p.i16(at(TONY_SLOT, O.chr.charId), 70);
    const { enemies, npcs } = peopleOf(p);
    expect(enemies).toEqual([]);
    expect(npcs).toEqual([{ id: 'ts2_chr_1', label: 'Civilian', x: 48.9, y: 18.8, z: -86.4, roomId: 30 }]);
});

it.each([
    ['their body', TONY_ENTITY],
    ['who they are', at(TONY_SLOT, O.chr.charId)],
])('PEOPLE-03: someone is left off the Map while %s is unread', (_, address) => {
    const p = chicagoFake();
    expect(peopleOf(p).enemies).toHaveLength(1);
    p.failRead(address);
    expect(peopleOf(p)).toEqual({ enemies: [], npcs: [] });
});

/* PLAYER-04 (decided 2026-12-17): a hacked game's values are read as the game holds them */
/* Chicago's whisky barrels (obj_0), read where the offsets table says */
function chicagoBarrels() {
    const spec = TS2_OBJECTIVE_PROGRESS_SPECS[20]?.find(p => p.objId === 'obj_0');
    if (spec?.kind !== 'direct' || spec.tgtRva === undefined) throw new Error('no barrel count');
    return { curRva: spec.curRva, tgtRva: spec.tgtRva };
}

it('PLAYER-04: reads health and a count past full as the game holds them', () => {
    const p = chicagoFake();
    p.f32(at(PLAYER_ENTITY, O.entity.health), 250);
    p.i32(rva(chicagoBarrels().curRva), 7);
    const state = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(state).not.toBeNull();
    expect(state).toMatchObject({
        counters: { healthPct: 250, shieldPct: 25 },
        objectiveProgress: { obj_0: { current: 7, target: 4 } },
    });
});

it('PLAYER-04: reads a target past 64 as the game holds it', () => {
    const p = chicagoFake();
    p.i32(rva(chicagoBarrels().tgtRva), 100);
    const state = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(state).not.toBeNull();
    expect(state?.objectiveProgress?.['obj_0']).toEqual({ current: 3, target: 100 });
});

it('PLAYER-04: leaves out only the progress of a count below 0', () => {
    const p = chicagoFake();
    const { curRva, tgtRva } = chicagoBarrels();
    p.i32(rva(tgtRva), 4);
    p.i32(rva(curRva), -1);
    const state = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(state).not.toBeNull();
    expect(state?.objectiveProgress ?? {}).not.toHaveProperty('obj_0');
    expect(state?.counters).toEqual({ healthPct: 80, shieldPct: 25 });
    expect(state?.locationId).toBe('chicago');
});

/* PLAYER-05: Chicago's henchmen (obj_9) are counted against a target we set (5), its barrels not */
it("PLAYER-05: leaves out a completed objective's count we reckon short of its target, and keeps the game's own", () => {
    const p = chicagoFake();
    const henchmen = TS2_OBJECTIVE_PROGRESS_SPECS[20]?.find(s => s.objId === 'obj_9');
    if (henchmen?.kind !== 'direct' || henchmen.fixedTarget === undefined) throw new Error('no henchmen count');
    const complete = (i: number) => p.i32(at(OBJECTIVES, i * O.objective.stride + O.objective.status), 5);
    p.i32(rva(henchmen.curRva), 3);
    const open = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(open?.objectiveProgress).toEqual({
        obj_0: { current: 3, target: 4 },
        obj_9: { current: 3, target: 5 },
    });
    complete(0);
    complete(9);
    const done = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(done).not.toBeNull();
    expect(done?.objectives).toMatchObject({ obj_0: 'complete', obj_9: 'complete' });
    expect(done?.objectiveProgress).toEqual({ obj_0: { current: 3, target: 4 } });
});

/* PLAYER-05: every count but a game counter against a game target is ours, one row per kind */
const reckonedSpecs = Object.entries(TS2_OBJECTIVE_PROGRESS_SPECS).flatMap(([level, specs]) =>
    specs.filter(s => s.kind !== 'direct').map(s => [`${s.kind} (level ${level} ${s.objId})`, Number(level), s] as const),
);
it.each(reckonedSpecs)('PLAYER-05: the %s count short of its target is left out once the objective is complete', (_, level, spec) => {
    const p = chicagoFake();
    p.i32(rva(O.rva.currentLevelId), level);
    p.i32(rva(O.rva.totalObjectivesCount), 12);
    /* one of two done, read the way the kind reads it */
    switch (spec.kind) {
        case 'entityHealthZero': {
            const [done, left] = [0x20030000n, 0x20031000n];
            p.i32(rva(spec.countRva), 2);
            p.ptr(rva(spec.ptrArrayRva), done);
            p.ptr(rva(spec.ptrArrayRva) + 8n, left);
            p.f32(at(done, O.entity.health), 0);
            p.f32(at(left, O.entity.health), 50);
            break;
        }
        case 'totalMinusRem':
            p.i32(rva(spec.totalRva), 2);
            p.i32(rva(spec.remRva), 1);
            break;
        case 'twoFlags':
            p.i32(rva(spec.flagARva), 1);
            p.i32(rva(spec.flagBRva), 0);
            break;
    }
    const index = Number(spec.objId.replace('obj_', ''));
    const open = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(open?.objectiveProgress?.[spec.objId]).toEqual({ current: 1, target: 2 });
    p.i32(at(OBJECTIVES, index * O.objective.stride + O.objective.status), 5);
    const done = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(done?.objectives[spec.objId]).toBe('complete');
    expect(done?.objectiveProgress ?? {}).not.toHaveProperty(spec.objId);
});

it('attaches only to the build its offsets were verified against', () => {
    const memory = { ...chicagoProcess(), buildId: '0'.repeat(32) };
    expect(timeSplitters2Plugin.createSession(memory)).toBeNull();
});

/*
 * Unread is not empty: what the player holds, and a health or shield bar, is left out when it
 * wasn't read, not reported as nothing (or as full health).
 */
type Fake = ReturnType<typeof fakeProcess>;
it.each([
    ['the front end', (p: Fake) => p.i32(rva(O.rva.gameMode), 0), {}],
    ['an unread player entity', (p: Fake) => p.ptr(at(PLAYER, O.player.entityPtr), 0n), {}],
    [
        'an unread character',
        (p: Fake) => p.ptr(at(PLAYER_ENTITY, O.entity.chrPtr), 0n),
        { healthPct: 80 },
    ],
    ['no local player', (p: Fake) => p.ptr(rva(O.rva.localPlayerPtr), 0n), {}],
    [
        'a failed read of the owned weapons',
        (p: Fake) => p.failRead(at(PLAYER_CHR, O.chr.ownedWeaponsOffset)),
        { healthPct: 80, shieldPct: 25 },
    ],
])('PLAYER-01, PLAYER-03: leaves out what it did not read for %s', (_, change, counters) => {
    const p = chicagoFake();
    change(p);
    const state = timeSplitters2Plugin.createSession(p.memory)?.poll();
    expect(state).toBeTruthy();
    expect(state).not.toHaveProperty('inventory');
    expect(state).not.toHaveProperty('equipped');
    expect(state?.counters ?? {}).toEqual(counters);
});
