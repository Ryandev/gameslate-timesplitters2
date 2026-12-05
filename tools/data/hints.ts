/* Spoiler-tiered Story hints: tier 1 nudges, tier 2 points, tier 3 spells it out. */

import { hintNode } from '../hint-node.js';
import type { HintNode } from '../hint-node.js';

export const HINTS: readonly HintNode[] = [
    hintNode(
        'siberia-cabinets-and-dish',
        ['siberia'],
        [
            'Timed mines do most of the work in this level, on the dish and on the evidence, so pick them up before you head into the dam.',
            'Cross the wooden planks to the building with a hole in its roof and drop in for the timed mines. A mine stuck on the satellite dish knocks it out, and mines burn the papers in the cabinets too.',
            'Snipe the guard and the cameras near the start, cross the planks (a sniper shoots from a high window in the dam) and drop through the roof for the timed mines. From the second-floor walkway, toss a mine so it sticks to the dish. Two filing cabinets are out here, one in each of two buildings: open each and set a mine in it.',
        ],
        { objectivesIncomplete: ['obj_0'], reveals: ['siberia_dish', 'siberia_cabinets'] },
    ),
    hintNode(
        'siberia-cabinets-remaining',
        ['siberia'],
        [
            'Five cabinets hold papers, and a cabinet only burns once you open it and set a timed mine inside.',
            'Two are outside, one in each of two buildings near the start; two stand side by side in the shelf-lined storeroom inside the dam; the fifth sits in a small room beneath the stairs.',
            'Open each cabinet, set a timed mine in it and step back. Outside, check both buildings; inside the dam, the storeroom with the watermelons on its shelves has two on the left, and the last one sits in the small room beneath the stairs.',
        ],
        {
            objectivesIncomplete: ['obj_6'],
            objectivesComplete: ['obj_0'],
            reveals: ['siberia_cabinets'],
        },
    ),
    hintNode(
        'siberia-dig-site-biohazard',
        ['siberia'],
        [
            'The dig is at the very bottom of the dam: keep heading down.',
            'Take the large staircase down to the dig. The Time Crystal lies at the bottom, by the bio-hazard tank, and the zombies there drop fastest to headshots.',
            'At the bottom of the dig, pick up the Time Crystal and clear the zombies (a headshot or two each with the Soviet S47), then throw a few timed mines onto the bio-hazard tank to blow it apart.',
        ],
        { objectivesIncomplete: ['obj_2'], reveals: ['siberia_biohazard'] },
    ),
    hintNode(
        'siberia-normal-power-and-gunship',
        ['siberia'],
        [
            'The lift up the dam has no power. What brings it back is a disk somewhere down near the dig.',
            "A guard in the big windowed room past the control room carries a Computer Disk. Use it in the control room and the lift runs again, up to the gunship on the dam's crest.",
            'In the windowed room past the control room, shoot the guard behind the charts for the Computer Disk and headshot the four zombies that follow. Use the disk in the control room, fight your way back to the lift, ride it past level 5 to the crest, man the first turret, fire its missiles at the gunship and finish it with the machine gun.',
        ],
        {
            minDifficulty: 'normal',
            objectivesIncomplete: ['obj_5'],
            reveals: ['siberia_power', 'siberia_gunship'],
        },
    ),
    hintNode(
        'siberia-portal-escape',
        ['siberia'],
        [
            'With the Time Crystal in hand, a portal is your way out. Where it opens depends on the difficulty.',
            "On Easy the portal is inside the dam, by the third prison door. On Normal and Hard it opens on the dam's crest once the gunship is down.",
            'On Easy, go to the third prison door inside the dam and step into the portal there. On Normal and Hard, ride the lift to the crest, bring the gunship down from a turret, then run into the portal that opens.',
        ],
        {
            objectivesIncomplete: ['obj_9'],
            objectivesComplete: ['obj_8'],
            reveals: ['siberia_portal'],
        },
    ),
    hintNode(
        'chicago-barrels-and-marco',
        ['chicago'],
        [
            'Four whisky barrels are hidden along your route, and they empty when you shoot or punch them. Marco phones early on and wants to meet behind the newspaper stand.',
            "Two barrels are in the warehouses by the docks where you start, one in the garage beside O'Leary's and the last in the building next to Marco's hideout. Before the meeting a car carrying Tony's brother comes down the street: stand in front of it and pour Tommy Gun fire into it until it crashes.",
            "After the call, take the Tommy Gun from the guard down the street, shoot the brother's car from the front and empty the barrel in the garage by O'Leary's. Walk ahead of Marco as he heads home, watching upper windows for snipers. On Easy he hands you the pass card; on Normal he leaves TNT instead, so cross to the building opposite, empty its barrel, climb to the top floor, blow the safe and take the card.",
        ],
        { objectivesIncomplete: ['obj_3'], reveals: ['chicago_marco', 'chicago_barrels'] },
    ),
    hintNode(
        'chicago-big-tony-and-brother',
        ['chicago'],
        [
            'The card opens the gates of the Sunrise club. Big Tony waits deep inside, and he has the Time Crystal.',
            'Snipers cover the streets on the way to the club, so keep moving. Inside, a second Tommy Gun lies behind a window on your left; with two, Tony goes down fast.',
            'Use the card at the club gates and work through the rooms, picking off the guards and the sniper before the grand hall. When Tony starts shouting, back out to the room with the big pillar and shoot him with both Tommy Guns as he follows you round the corner. He drops the Time Crystal: take it and step into the portal.',
        ],
        {
            objectivesIncomplete: ['obj_7'],
            objectivesComplete: ['obj_3'],
            reveals: ['chicago_big_tony'],
        },
    ),
    hintNode(
        'notre-dame-maidens-and-daemon',
        ['notre_dame'],
        [
            'The maidens are held beneath the cathedral and zombies come at you all the way. Shoot the lock off a cell to open it, and keep burning zombies at a distance: nothing puts you out once you catch fire.',
            'Levers in the sewers raise the gates. In the wine cellar a wall blows open and burning zombies pour through; shoot those first. Beyond, maidens are chained to walls and locked in cells, and on Normal one of them is a fake that turns on you. The last hangs from a rope in the cathedral: never shoot her down, climb the stairs and ring the bells instead, then hold off the zombies while the hunchback carries her away.',
            'Take the Time Crystal from the altar once the Undead Priests in the pews are down. After the hunchback leaves, a door opens on the far side: climb to the balcony, where the Portal Daemon looms. Hit it with the twin Lugers and duck behind a pillar when it fires its homing blasts.',
        ],
        { objectivesIncomplete: ['obj_2'], reveals: ['notre_dame_daemon'] },
    ),
    hintNode(
        'notre-dame-jacque-and-roof',
        ['notre_dame'],
        [
            "Past the Daemon's balcony a door leads out onto the roof, where Jacque de la Morte is waiting. The portal opens once he is dead.",
            'Undead Priests carry guns and line the roof, and a shotgun suits them best. Jacque shows himself after a few waves of them. The Time Crystal sits on the cathedral altar, if you left it there.',
            'Take the armour in the passage before the roof, then advance slowly, shotgunning the priests and the Scourge Splitter that drop in. When Jacque appears, switch to the twin Lugers and keep firing until he falls, then run into the portal.',
        ],
        {
            objectivesIncomplete: ['obj_5'],
            objectivesComplete: ['obj_2'],
            reveals: ['notre_dame_jacque'],
        },
    ),
    hintNode(
        'planet-x-crashed-ufo',
        ['planet_x'],
        [
            'You start unarmed, but a Sci-Fi Handgun lies close by; its shots bounce off walls. Head down through the holes in the ground.',
            'On the lower beach, use the mounted gun or the Plasma Autorifle nearby to hold off the attackers; once they are gone the gates up the slope open. Hurry through the canyon of insect hives beyond, since shooting the bugs only wastes time.',
            'Past the hive canyon a path on the right leads to a third beach and the crashed saucer, which comes under attack. Fight from the far side of the beach, let the two alien species shoot each other, then finish the survivors. A blue teleport under the saucer takes you inside.',
        ],
        { objectivesIncomplete: ['obj_0'], reveals: ['planet_x_crash'] },
    ),
    hintNode(
        'planet-x-normal-ufo-base',
        ['planet_x'],
        [
            "On Normal and Hard the crystal isn't in the crashed saucer: drop through the dark hole in its floor and head for the alien hangar.",
            'Take the right-hand path below the saucer to a metal-floored hangar where the two alien species are fighting. Beyond it, a bridge full of insects leads to a cabin with a switch that launches a wave of UFOs, and a mounted gun to bring them down.',
            'Let the aliens in the hangar thin each other out, leave by its upper-right path, cross the bridge and flip the switch in the cabin. Man the gun just past it and bring down all fifteen UFOs as they rise, usually three at a time. A door then opens behind you, leading on to the base.',
        ],
        { minDifficulty: 'normal', objectivesIncomplete: ['obj_1'], reveals: ['planet_x_hangar'] },
    ),
    hintNode(
        'planet-x-crystal-escape',
        ['planet_x'],
        [
            'The Time Crystal is inside a UFO, and the portal opens close by once you hold it.',
            "On Easy it lies on the far side of the crashed saucer's interior. On Normal and Hard it is in the UFO sunk into the floor of the alien base, behind a gate on its outer rim.",
            'On Easy, cross the saucer through the widest gap, opposite where you came in, and pick up the crystal; the portal opens nearby. On Normal and Hard, clear the Mox around the sunken UFO, go inside and make for the outer rim before the cloaked TimeSplitters reach you, then right, where a gate hides the crystal, then leave by the portal near the entrance.',
        ],
        { objectivesIncomplete: ['obj_4'], reveals: ['planet_x_portal'] },
    ),
    hintNode(
        'neotokyo-stealth-tail',
        ['neotokyo'],
        [
            "Don't shoot the hacker: she is your way in. Stay well behind her; if she spots you she turns on you and the tail is over.",
            'Keep her in view without closing in, and stop when she stops to look around. On Normal and Hard, watch your Temporal Uplink too: cameras and a police car raise the alarm if you step into their sight.',
            'Follow her down the stairs into the sewers. Where blue lasers cross the tunnel, stop and wait while a second hacker joins her and they pass the security fence. A case of guns behind glass on the way is worth breaking into once she is far enough ahead.',
        ],
        { objectivesIncomplete: ['obj_0'], reveals: ['neotokyo_tail'] },
    ),
    hintNode(
        'neotokyo-normal-evidence-upload',
        ['neotokyo'],
        [
            'Inside, the police need photos. The Digital Camera is in one of the rooms past the password door.',
            "Watch the hacker type her password through the third camera in the control room, then use her terminal to open the door. Take the camera, photograph the TimeSplitter through its room's window and the research plans in a side room, then send both from the computer by the lockers.",
            'Take the SBP90 from the lockers first and use it on the wall guns. Photograph the TimeSplitter and the plans, upload them at the computer and ride out the alarm. The TimeSplitter room then unlocks: dodge the lightning and throw the power switch on its machine.',
        ],
        {
            minDifficulty: 'normal',
            objectivesIncomplete: ['obj_3'],
            reveals: ['neotokyo_evidence'],
        },
    ),
    hintNode(
        'neotokyo-easy-gang-leader',
        ['neotokyo'],
        [
            "On Easy difficulty, after deactivating the TimeSplitter machine, catch the gang's boss before she gets out of the lab complex!",
            'She is cloaked, fast and takes several times the damage of an ordinary hacker. Keep the SBP90 from the lockers ready and fire at her shimmering outline.',
            'Leave the machine room with the SBP90 up and keep spraying her outline until she falls. Pick up the Time Crystal she drops, go back up to the street and turn left at the junction for the portal.',
        ],
        { difficulties: ['easy'], objectivesIncomplete: ['obj_5'], reveals: ['neotokyo_leader'] },
    ),
    hintNode(
        'wild-west-jail-posters-barn',
        ['wild_west'],
        [
            'Ramona is locked in the jail, and a wagon of TNT is the way to get her out. Her wanted posters hang around town; tear each one down as you pass.',
            "Take the gunpowder from the chest in the Sheriff's office. Round the back, push the TNT wagon up to her cell window, lay a powder trail from the crates under the flag to the wagon, and shoot a crate. On Easy, shooting the wagon is enough. Watch for a sniper in the bell tower.",
            "With Ramona free, make for the burning barn along the street, climb its stairs and shoot the water barrels hanging above the flames, one after another, until the blaze dies. Posters hang on the Sheriff's office wall, in the saloon, on the general store and upstairs in a house beside the mine entrance; harder difficulties ask for more of them.",
        ],
        { objectivesIncomplete: ['obj_2'], reveals: ['wild_west_jail', 'wild_west_barn'] },
    ),
    hintNode(
        'wild-west-colonel-and-mine',
        ['wild_west'],
        [
            'The Colonel is holed up at the mine past the end of town, and the Time Crystal is sealed in a tunnel there.',
            'Go through the mine tunnel and chase the Colonel into the building in the middle of the mine area. Clear his men first, then aim for his head; twin Garrett Revolvers take him down in about ten hits.',
            "Once he is dead, pull the lever in his building to switch the rails (on Easy they are already set), then push the mine cart near the tunnel entrance so it smashes the barred door at the end of the track. The crystal is inside. TimeSplitters appear when you take it; the portal is down on a lower level, so drop to it carefully.",
        ],
        {
            objectivesIncomplete: ['obj_3'],
            objectivesComplete: ['obj_0'],
            reveals: ['wild_west_colonel'],
        },
    ),
    hintNode(
        'atom-smasher-bombs-and-scientists',
        ['atom_smasher'],
        [
            "Khallos's bombs run on a clock, and each one stopped buys you more time. Scientists disarm most of them for you, so keep them alive.",
            'Reach each scientist and clear the guards around him; he then disarms the bomb beside him. Fires block some doors: turn the valve wheel to cut the gas, then use a fire extinguisher. One bomb has no scientist: use the crane console to lift it on the magnet and lower it into the bin on the right.',
            'There are four bombs on Easy and five on Normal. Switch off the cameras at the console in the first room, and check your Uplink to see where autoguns are facing. Remote mines lie under the stairs at the first checkpoint and make short work of autoguns. The last scientist stands by a lever: pull it once he is done to open the way on.',
        ],
        { objectivesIncomplete: ['obj_1'], reveals: ['atom_smasher_bombs'] },
    ),
    hintNode(
        'atom-smasher-khallos',
        ['atom_smasher'],
        [
            'Khallos waits in the reactor room. Turn round as you walk in: he comes at you from behind.',
            'On Normal, lasers block the corridor to him: cross the steaming pipe between bursts and throw the switch in the control room beyond. Khallos carries two Soviet S47s, and shots to the head stagger him.',
            'Deal with the three henchmen in the corridor, enter the reactor room and face the way you came. Hold your aim on his head until he drops, grab the Time Crystal, throw every switch on the reactor while ignoring the TimeSplitters, and make for the portal.',
        ],
        {
            objectivesIncomplete: ['obj_5'],
            objectivesComplete: ['obj_1'],
            reveals: ['atom_smasher_khallos'],
        },
    ),
    hintNode(
        'aztec-ruins-temple-puzzles',
        ['aztec_ruins'],
        [
            'Natives with crossbows, Wood Golems and beehives stand between you and the temple. Fire deals with the golems and hives: light your crossbow bolts at a torch or fire pit.',
            'Take a crossbow from the first native, light its bolts at a fire pit and burn the golems and hives (reloading puts the flame out). In the room of pillars, turn each pillar until every carving faces a matching carving on its neighbour, and a door opens.',
            'After the pillar room, cross the bridge and pull the lever at the end of the tunnel. That opens a golden door near the middle of the first courtyard: go back, through it, and drop down the hole to reach the temple.',
        ],
        { objectivesIncomplete: ['obj_0'], reveals: ['aztec_temple'] },
    ),
    hintNode(
        'aztec-ruins-stone-golems',
        ['aztec_ruins'],
        [
            'Bullets and fire do nothing to the Stone Golems. The trapdoors in the floor will, and on Normal so will grenades.',
            'Below the temple, the bright floor panels open the wooden trapdoors: lead each golem over one. On Easy that is the whole fight, and the crystal lies in the same halls. On Normal the last three wait past the boulder stairs, beside a Grenade Launcher.',
            'Throw the switch hidden under the temple stairs, then go down and circle each golem round a trapdoor until it falls in. On Normal, time your run past the spear traps, shoot all seven stone faces at the rope bridge, sprint down the stairs ahead of the boulder, and use the Grenade Launcher on the last three (three or more grenades each). Take the crystal and enter the portal.',
        ],
        {
            objectivesIncomplete: ['obj_3'],
            objectivesComplete: ['obj_0'],
            reveals: ['aztec_golems'],
        },
    ),
    hintNode(
        'robot-factory-find-electrotool',
        ['robot_factory'],
        [
            'Only the ElectroTool can wreck the energy nodes, and it lies past a part of the factory that starts out sealed.',
            'At the green barrier, use the console in front of it to drive a rail robot into the barrier and blow it up. Through the gap, a panel extends a bridge elsewhere in the factory.',
            'Go back to the first room, take the other way and climb to the bridge you extended. Cross into the room with the big node and the missile launchers (shoot each missile at once), go down past the floor and find the ElectroTool on the far side of the rail room.',
        ],
        {
            objectivesIncomplete: ['obj_1'],
            excludeInventory: ['electrotool'],
            reveals: ['robot_factory_electrotool'],
        },
    ),
    hintNode(
        'robot-factory-overload-nodes-and-machinist',
        ['robot_factory'],
        [
            'Hold the ElectroTool on an energy node and it spins faster until it blows. Some nodes have to be brought within reach first.',
            'One node is wrecked from a rail robot you drive: shoot the device beside it and its own power does the rest. Later, consoles move nodes into range of the ElectroTool. The Machinist guards the core; aim at its centre and strafe clear of its arms.',
            'Overload each node, then clear the robots that answer before the red barriers drop. Take the Rocket Launchers the Sentry robots drop near the last nodes and save them for the Machinist: put every rocket into its centre, then switch to the Lasergun or Plasma Autorifle to finish it. It drops the Time Crystal, and the portal is back upstairs.',
        ],
        {
            objectivesIncomplete: ['obj_6'],
            inventory: ['electrotool'],
            reveals: ['robot_factory_machinist'],
        },
    ),
    hintNode(
        'space-station-crystals-and-self-destruct',
        ['space_station'],
        [
            'The crystals are right in front of you at the start. The self-destruct is set from consoles further down.',
            'Pick up the crystals, drop down to the lowest floor and go through the door marked 3 into a long corridor. Use each console along it to start the self-destruct.',
            "Grab the crystals, kill the TimeSplitter nearby, drop down and take door 3. Use all three consoles around the corridor; that unlocks the hangar door. The countdown is shorter on Normal, so don't stop to shoot the insects.",
        ],
        { objectivesIncomplete: ['obj_0'], reveals: ['space_station_destruct'] },
    ),
    hintNode(
        'space-station-ships-and-escape',
        ['space_station'],
        [
            'The TimeSplitter fleet is shot down from a gun out in space. Put on a space suit first, or the vacuum drains your health.',
            'Through the hangar, ride the lift down. A space suit waits at the end of the room below; then follow the corridors out through the airlock to the gun. About twenty ships come, mostly in threes.',
            "After the fleet, go back inside, take the corridor you haven't tried, destroy the ceiling autogun and take the Minigun from the cabinet. Call the lift beside it (it is slow) and ride it all the way down; your ship is just outside, entered from the back.",
        ],
        {
            objectivesIncomplete: ['obj_2'],
            objectivesComplete: ['obj_0'],
            reveals: ['space_station_escape'],
        },
    ),
];
