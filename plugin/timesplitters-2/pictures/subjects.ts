/*
 * What each picture is drawn from: a model file in the Story paks. The paks hold no flat icon of a
 * weapon and no portrait (the character select's aren't in them), so each is a still of the model
 * itself. A gun's `_promo` model is the whole gun with no hand or muzzle flash; which model is
 * whose is the exe's own weapon table (subjects.exe.test.ts), and the camera, which that table
 * gives a stand-in, was told by eye.
 */

const gun = (name: string): string => `ob/guns/${name}_promo.xbr`;

/** Each item's model. Two of a gun show the one gun: the name says ×2. */
export const ITEM_MODELS: Readonly<Record<string, string>> = {
    silenced_pistol: gun('silencedpistol'),
    silenced_pistol_dual: gun('silencedpistol'),
    silenced_luger: gun('silencedluger'),
    silenced_luger_dual: gun('silencedluger'),
    luger_pistol: gun('luger'),
    luger_pistol_dual: gun('luger'),
    garrett_revolver: gun('magnum'),
    garrett_revolver_dual: gun('magnum'),
    tactical_12_gauge: gun('assaultshotgun'),
    minigun: gun('minigun'),
    sniper_rifle: gun('sniperrifle'),
    vintage_rifle: gun('sniperbolt'),
    flamethrower: gun('flamethrower'),
    fire_extinguisher: gun('fireext'),
    soviet_s47: gun('ak47'),
    soviet_s47_dual: gun('ak47'),
    electrotool: gun('electrogun'),
    scifi_handgun: gun('scifihandgun'),
    homing_launcher: gun('homingrocketlauncher'),
    lasergun: gun('laser'),
    plasma_autorifle: gun('plasmamachinegun'),
    grenade_launcher: gun('grenadelauncher'),
    remote_mine: gun('remotemine'),
    timed_mine: gun('timedmine'),
    tnt: gun('tnt'),
    tommy_gun: gun('tommygun'),
    tommy_gun_dual: gun('tommygun'),
    sbp90_machinegun: gun('uzi'),
    sbp90_machinegun_dual: gun('uzi'),
    shotgun: gun('doublebarrelshotgun'),
    shotgun_dual: gun('doublebarrelshotgun'),
    digital_camera: 'ob/neotokyo/neocamera.xbr',
    temporal_uplink: gun('mapboy'),
    crossbow: gun('crossbow'),
    gun_powder: gun('powderkeg'),
};

/** The items no Story pak has a model of: they stay names (README, Limitations). */
export const ITEMS_WITHOUT_MODEL: readonly string[] = ['unarmed', 'rocket_launcher', 'proximity_mine', 'brick'];

/*
 * A file's number isn't the exe's character id (ids.ts), nor a fixed step from it: these were told
 * by eye.
 */
/** Ref's Characters, by their entries' ids: the TimeSplitters are the Reaper Splitter, met in most eras. */
export const PERSON_MODELS: Readonly<Record<string, string>> = {
    person_cortez: 'ob/chrs/chr107.xbr',
    person_hart: 'ob/chrs/chr128.xbr',
    person_timesplitters: 'ob/chrs/chr56.xbr',
};
