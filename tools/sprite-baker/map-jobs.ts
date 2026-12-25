import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../../src/content/defenses";
import type { TPerkId } from "../../src/content/perks";
import type { TPowerUpId } from "../../src/content/power-ups";
import type { TEmblem, TPerkEmblem, TPieceBuilder } from "./set-pieces";

import { isDefined } from "@eoussama/core";
import { SPIN_FRAMES } from "../../src/art/spin";
import { DEFENSES } from "../../src/content/defenses";
import { PERKS } from "../../src/content/perks";
import { POWER_UP_IDS, POWER_UPS } from "../../src/content/power-ups";
import { MAX_BOARDS, WINDOW_TILES } from "../../src/core/level";
import { CAR_HEADINGS, LEFT_FACING } from "../../src/world/cars";

import { WEAPON_ART } from "./jobs";
import { MADE } from "./kit";

import { alongWindowPiece, ammoPiece, bayLinePiece, benchPiece, bollardPiece, buoyPiece, clippedHedgePiece, coinPiece, cranePiece, fountainPiece, garageBayPiece, garagePiece, hedgePiece, jettyPiece, lowWallPiece, medkitPiece, parkBenchPiece, perkPiece, rackPiece, rowboatPiece, sinkingPiece, supplyPiece, syringePiece, terminalPiece, tokenPiece, trawlerPiece, turnedPiece, windowPiece } from "./set-pieces";



/**
 * Where the kit's environment and vehicle models are served from in development.
 */
const ENVIRONMENT = "/art-sources/quaternius-zombie-kit/Environment/glTF";
const VEHICLES = "/art-sources/quaternius-zombie-kit/Vehicles/glTF";

/**
 * The barrels' colors by what's in them, besides the kit's own blue and the red of those that explode.
 */
const BARREL_LOOKS = {
  plain: "grayscale(1) brightness(150%)",
  acid: "hue-rotate(-105deg) saturate(150%) brightness(125%)",
  fuel: "grayscale(1) sepia(1) hue-rotate(-14deg) saturate(560%) brightness(140%)",
  frost: "grayscale(1) sepia(0.35) hue-rotate(160deg) saturate(70%) brightness(290%) contrast(88%)",
} as const;

/**
 * How a thing that burned out looks: charred, with a little of its color left.
 */
const BURNT = "grayscale(75%) sepia(35%) brightness(42%) contrast(115%)";

/**
 * Where the building, tree and park packs' models are served from in development.
 */
const SUBURBAN = "/art-sources/kenney-city-kit-suburban/unpacked/Models";
const COMMERCIAL = "/art-sources/kenney-city-kit-commercial/unpacked/Models";
const INDUSTRIAL = "/art-sources/kenney-city-kit-industrial/unpacked/Models";
const NATURE = "/art-sources/quaternius-ultimate-nature/unpacked/OBJ";

/**
 * How much larger than their own units each pack is baked, to stand at the kit's scale of about a
 * model unit to a meter: Kenney's city kits are about a unit to a house, and the nature pack's
 * trees small.
 */
const KENNEY_SCALE = 6;
const TREE_SCALE = 2.2;

/**
 * Kenney's fence is brighter than the kit: its colors are muted to sit in a town gone to ruin.
 */
const MUTED = "saturate(55%) brightness(85%)";

/**
 * How high up a tree's base is taken from, in model units: its trunk, under the canopy.
 */
const TRUNK_FOOT = 0.6;

/**
 * How high up the crane's base is taken from, in model units: the feet of its legs.
 */
const CRANE_FOOT = 0.35;

/**
 * How high up a post's base is taken from, in model units: its foot, below any arm or sign.
 */
const POST_FOOT = 0.3;

/**
 * Map art pixels per game tile. Maps are drawn at twice the game's 32-unit tiles, so they stay
 * sharp when the camera zooms in; the game draws them at half size.
 */
export const MAP_TILE_PIXELS = 64;

/**
 * The kit's street pieces are 8 model units across and fill 6 game tiles, which matches the scale
 * characters are drawn at.
 */
export const STREET_TILES = 6;

/**
 * Map art pixels per model unit.
 */
export const MAP_PIXELS_PER_UNIT = (STREET_TILES * MAP_TILE_PIXELS) / 8;

/**
 * Where the baked map art goes, inside `public/maps/`. Tiled tilesets refer to it from there.
 */
export const MAP_ART_FOLDER = "art";

/**
 * A ground piece: a street model seen from straight above, turned a number of quarter turns
 * clockwise, or a plain filler color where the kit has no piece.
 */
export interface TGroundPiece {
  /** The piece's name in the tileset, such as `street-turn-1` */
  readonly name: string;
  readonly model?: string;
  readonly turns: number;
  /** The filler's color, for a piece without a model */
  readonly fill: string;
}

/**
 * Lists a street piece in the given turns.
 *
 * @param name The base name
 * @param model The kit model's file name
 * @param turns The quarter turns to bake
 * @returns The pieces
 */
function piece(name: string, model: string, turns: readonly number[]): TGroundPiece[] {
  return turns.map(turn => ({ name: turns.length > 1 ? `${name}-${turn}` : name, model: `${ENVIRONMENT}/${model}.gltf`, turns: turn, fill: "" }));
}

/**
 * Every street piece in the ground tileset, in tileset order. Each fills a 6 by 6 tile block.
 */
export const GROUND_PIECES: readonly TGroundPiece[] = [
  ...piece("street", "Street_Straight", [0, 1]),
  ...piece("street-cracked", "Street_Straight_Crack1", [0, 1]),
  ...piece("street-broken", "Street_Straight_Crack2", [0, 1]),
  ...piece("street-crossing", "Street_4Way", [0]),
  ...piece("street-t", "Street_T", [0, 1, 2, 3]),
  ...piece("street-turn", "Street_Turn", [0, 1, 2, 3]),
  // Fillers in the street pieces' own sidewalk and asphalt colors, for blocks and open lots.
  { name: "lot", turns: 0, fill: "#cbc3bd" },
  { name: "asphalt", turns: 0, fill: "#413f3f" },
  // A lawn, for parks and houses, gone dry and patchy.
  { name: "grass", turns: 0, fill: "#5a6340" },
  { name: "dirt", turns: 0, fill: "#7d6c54" },
  { name: "sea", turns: 0, fill: "#34505a" },
];

/**
 * A prop rendered at the game's camera angle, for placing on maps.
 */
export interface TPropJob {
  /** The image's name, such as `container-green-1` */
  readonly name: string;
  /** The kit model's URL, or empty for a set piece built from shapes */
  readonly model: string;
  /** Builds a set piece instead of loading a model */
  readonly build?: TPieceBuilder;
  readonly turns: number;
  /** Whether it blocks movement where it stands */
  readonly solid: boolean;
  /** Whether it lies flat on the ground, drawn under everyone, without a shadow */
  readonly flat: boolean;
  /** Whether it is solid but low enough that bullets fly over it, like a traffic cone */
  readonly low: boolean;
  /**
   * How high up its base is taken from, in model units, for a prop narrower at the foot than
   * above, such as a lamp post under its arm: only what stands this low is solid. Absent, its
   * whole outline is.
   */
  readonly foot?: number;
  /** How much larger than its own units the model is baked, for a pack made at another scale than the kit's */
  readonly scale?: number;
  /** Another texture to paint the model with, laid out like its own, such as a pack's color variation */
  readonly texture?: string;
  /** A CSS filter for its colors, such as muting a pack brighter than the kit */
  readonly look?: string;
  /** Whether it's saved as WebP, far smaller than PNG, as the sheets are */
  readonly webp?: boolean;
}

/**
 * How a prop behaves on the map.
 */
type TPropKind = "solid" | "low" | "loose" | "flat";

/**
 * Lists a set piece, built from shapes rather than loaded, and placed by the game itself.
 *
 * @param name Its name
 * @param build Builds it
 * @param flat Whether it has no shadow of its own, such as a pickup the game shadows itself
 * @returns The prop job
 */
function setPiece(name: string, build: TPieceBuilder, flat = false): TPropJob {
  return { name, model: "", build, turns: 0, solid: false, flat, low: false };
}

/**
 * The angles spinning pickups are baked at: a half turn in 8 frames, since a disc looks the same
 * from behind.
 */
const SPIN = Array.from({ length: SPIN_FRAMES }, (_, frame) => (frame * Math.PI) / SPIN_FRAMES);

/**
 * Each power-up token's emblem.
 */
const TOKEN_EMBLEMS: Readonly<Record<TPowerUpId, TEmblem>> = {
  doublePoints: "double",
  instakill: "skull",
  maxAmmo: "ammo",
  nuke: "nuke",
};

/**
 * Every count of boards a window can hold, from none up.
 */
const BOARD_COUNTS = Array.from({ length: MAX_BOARDS + 1 }, (_, boards) => boards);

/**
 * Each supply crate's emblem.
 */
const SUPPLY_EMBLEMS: Readonly<Record<TDefenseId, TPerkEmblem>> = {
  turret: "turret",
  spikes: "spikes",
  vent: "vent",
  blades: "blades",
  tesla: "coil",
  boombox: "boombox",
  mortar: "mortar",
};

/**
 * Each perk machine's emblem.
 */
const PERK_EMBLEMS: Readonly<Record<TPerkId, TPerkEmblem>> = {
  quickHands: "stopwatch",
  toughSkin: "heart",
  fleetFoot: "chevrons",
  packMule: "pack",
  heavyHitter: "burst",
  bloodthirst: "drop",
  afterburner: "flame",
  kickback: "rings",
  secondWind: "rise",
  footwork: "streaks",
  lifeline: "pulse",
  deadeye: "crosshair",
  frenzy: "claws",
  magnetism: "magnet",
  tinkerer: "wrench",
  berserker: "axe",
  luckyCharm: "clover",
  overwatch: "eye",
  razorWire: "wire",
  pyromaniac: "match",
  buzzsaw: "teeth",
  highVoltage: "bolt",
  heavyBass: "speaker",
  bombardier: "shell",
  bloodMoney: "ransom",
  packLeader: "paw",
};

/**
 * The weapon stands, perk machines and supply crates added after the tileset was laid out, in the
 * order they were: they join its end, so they never move another prop's tile.
 */
const LATER_RACKS = new Set(["burstRifle", "sweeper", "sniper", "ripper", "cryoGun", "machete", "sledge", "chainsaw"]);
const LAST_RACKS = new Set(["rocketLauncher", "minigun"]);
const UNSOLD = new Set(["arcCaster", "vortex", "katana", "baton"]);
const LATER_PERKS: readonly TPerkId[] = ["deadeye", "frenzy", "magnetism", "tinkerer", "berserker", "luckyCharm", "overwatch", "razorWire", "pyromaniac", "buzzsaw", "highVoltage", "heavyBass", "bombardier"];
const LAST_PERKS: readonly TPerkId[] = ["bloodMoney"];
const PACK_PERKS: readonly TPerkId[] = ["packLeader"];
const LATER_SUPPLIES: readonly TDefenseId[] = ["tesla", "boombox", "mortar"];

/**
 * How much larger than the kit has it the supply chest stands, to be seen across a street, and how
 * high up its base is taken from.
 */
const CHEST_SCALE = 1.5;
const CHEST_FOOT = 0.2;

/**
 * Lists a perk's machine, in its color with its emblem.
 *
 * @param id The perk
 * @returns The prop job
 */
function perkMachine(id: TPerkId): TPropJob {
  return setPiece(`perk-${id}`, perkPiece(PERKS[id].color, PERK_EMBLEMS[id]));
}

/**
 * Lists a defense's supply crate, in its color with its emblem.
 *
 * @param id The defense
 * @returns The prop job
 */
function supplyCrate(id: TDefenseId): TPropJob {
  return setPiece(`supply-${id}`, supplyPiece(DEFENSES[id].color, SUPPLY_EMBLEMS[id]));
}

/**
 * Lists stands for weapons, each holding its own.
 *
 * @param sold Picks the weapons, by id
 * @returns The prop jobs
 */
function racks(sold: (id: string) => boolean): TPropJob[] {
  return Object.entries(WEAPON_ART).filter(([id]) => sold(id)).map(([id, art]) => setPiece(`rack-${id}`, rackPiece(art, 1.15)));
}

/**
 * Lists a prop in the given turns.
 *
 * @param name The base name
 * @param model The kit model's URL
 * @param kind Solid props block movement and bullets, low ones block movement but not bullets, loose
 * ones can be walked through, and flat ones lie on the ground
 * @param turns The quarter turns to bake
 * @param foot How high up its base is taken from, in model units, for a prop narrower at the foot
 * @returns The prop jobs
 */
function prop(name: string, model: string, kind: TPropKind, turns: readonly number[] = [0], foot?: number): TPropJob[] {
  return turns.map(turn => ({
    name: turns.length > 1 ? `${name}-${turn}` : name,
    model,
    turns: turn,
    solid: kind === "solid" || kind === "low",
    flat: kind === "flat",
    low: kind === "low",
    ...(isDefined(foot) ? { foot } : {}),
  }));
}

/**
 * Bakes props from a pack made at another scale than the kit's, larger by a factor.
 *
 * @param scale How much larger than its own units
 * @param jobs The props
 * @returns The props, scaled
 */
function scaled(scale: number, jobs: readonly TPropJob[]): TPropJob[] {
  return jobs.map(job => ({ ...job, scale }));
}

/**
 * Lists a prop built from shapes, sometimes with kit models on it, placed on the map like any
 * other.
 *
 * @param name Its name
 * @param build Builds it
 * @param kind How it behaves on the map
 * @returns The prop job
 */
function built(name: string, build: TPieceBuilder, kind: TPropKind): TPropJob {
  return { ...prop(name, "", kind)[0]!, build };
}

/**
 * Lists a run of the nature pack's numbered models, such as its five common trees, named by letter,
 * such as `tree-a` to `tree-e`.
 *
 * @param name The props' shared name
 * @param model The models' shared name, before the number
 * @param count How many, numbered from 1
 * @param kind How they behave on the map
 * @param foot How high up their base is taken from, for one narrower at the foot
 * @returns The prop jobs
 */
function nature(name: string, model: string, count: number, kind: TPropKind, foot?: number): TPropJob[] {
  return Array.from({ length: count }, (_, index) => prop(`${name}-${String.fromCodePoint(97 + index)}`, `${NATURE}/${model}_${index + 1}.obj`, kind, [0], foot)).flat();
}

/**
 * Lists a pack's buildings, each baked from its GLB model and painted with one of the pack's color
 * variations, named by kind and letter, such as `shop-a-brick`.
 *
 * @param pack The pack's models folder
 * @param kind What the buildings are, such as `shop`
 * @param letters Which of the pack's buildings, by the letter ending each model's name
 * @param variation The color variation's texture, or `null` for the pack's own colors
 * @param suffix What a variation adds to each name
 * @returns The prop jobs
 */
function buildings(pack: string, kind: string, letters: string, variation: TNullable<string>, suffix = ""): TPropJob[] {
  const model = kind === "house" ? "building-type" : "building";
  const jobs = [...letters].flatMap(letter => prop(`${kind}-${letter}${suffix}`, `${pack}/GLB%20format/${model}-${letter}.glb`, "solid"));

  return jobs.map(job => (isDefined(variation) ? { ...job, texture: `${pack}/Textures/${variation}.png` } : job));
}

/**
 * A make of car as it's driven, drawn pointing every way.
 */
export interface TCarJob {
  /** The file name, saved in `assets/baked` */
  readonly name: string;
  readonly model: string;
}

/**
 * Every make of car there is to drive, plain and armored.
 */
export const CAR_JOBS: readonly TCarJob[] = ["", "-armored"].flatMap(kind => ["Pickup", "Sports", "Truck"].map(make => ({
  name: `car-${make.toLowerCase()}${kind}`,
  model: `${VEHICLES}/Vehicle_${make}${kind === "" ? "" : "_Armored"}.gltf`,
})));

/**
 * Lists every car burned black.
 *
 * @param armored Whether it's the armored ones, or the plain ones
 * @returns The props
 */
function burntCars(armored: boolean): TPropJob[] {
  return CAR_JOBS.filter(({ name }) => name.endsWith("-armored") === armored).flatMap(({ name, model }) => prop(`${name}-burnt`, model, "solid", [0, 1]).map(job => ({ ...job, look: BURNT })));
}

/**
 * Every prop in the props tileset: walls of containers and barriers, cars, and clutter.
 */
export const PROP_JOBS: readonly TPropJob[] = [
  ...prop("container-green", `${ENVIRONMENT}/Container_Green.gltf`, "solid", [0, 1]),
  ...prop("container-red", `${ENVIRONMENT}/Container_Red.gltf`, "solid", [0, 1]),
  ...prop("barrier-striped", `${ENVIRONMENT}/TrafficBarrier_1.gltf`, "solid", [0, 1]),
  ...prop("barrier-low", `${ENVIRONMENT}/TrafficBarrier_2.gltf`, "low", [0, 1]),
  ...prop("barrier-plastic", `${ENVIRONMENT}/PlasticBarrier.gltf`, "low", [0, 1]),
  ...prop("car-pickup", `${VEHICLES}/Vehicle_Pickup.gltf`, "solid", [0, 1]),
  ...prop("car-sports", `${VEHICLES}/Vehicle_Sports.gltf`, "solid", [0, 1]),
  ...prop("car-truck", `${VEHICLES}/Vehicle_Truck.gltf`, "solid", [0, 1]),
  ...prop("couch", `${ENVIRONMENT}/Couch.gltf`, "low", [0, 1]),
  ...prop("pipes", `${ENVIRONMENT}/Pipes.gltf`, "low", [0, 1]),
  ...prop("barrel", `${ENVIRONMENT}/Barrel.gltf`, "solid"),
  ...prop("cone", `${ENVIRONMENT}/TrafficCone_2.gltf`, "low"),
  ...prop("hydrant", `${ENVIRONMENT}/FireHydrant.gltf`, "low"),
  ...prop("wheels", `${ENVIRONMENT}/Wheels_Stack.gltf`, "low"),
  ...prop("trash-bag", `${ENVIRONMENT}/TrashBag_1.gltf`, "loose"),
  ...prop("trash-bags", `${ENVIRONMENT}/TrashBag_2.gltf`, "loose"),
  ...prop("cinder-block", `${ENVIRONMENT}/CinderBlock.gltf`, "low"),
  ...prop("pallet", `${ENVIRONMENT}/Pallet.gltf`, "flat"),
  ...prop("pallet-broken", `${ENVIRONMENT}/Pallet_Broken.gltf`, "flat"),
  ...prop("blood-1", `${ENVIRONMENT}/Blood_2.gltf`, "flat"),
  ...prop("blood-2", `${ENVIRONMENT}/Blood_3.gltf`, "flat"),
  // The mystery box.
  ...prop("chest-special", `${ENVIRONMENT}/Chest_Special.gltf`, "solid"),
  // Set pieces the game places itself: windows with every count of boards, both ways, weapon
  // stands for each station, and the upgrade bench.
  ...BOARD_COUNTS.map(boards => setPiece(`window-across-${boards}`, windowPiece(WINDOW_TILES, 1, boards))),
  ...BOARD_COUNTS.map(boards => setPiece(`window-along-${boards}`, alongWindowPiece(WINDOW_TILES, 1.2, boards))),
  // A stand for every weapon sold, so a map can put a station for any of them.
  ...racks(id => !LATER_RACKS.has(id) && !LAST_RACKS.has(id) && !UNSOLD.has(id)),
  setPiece("bench", benchPiece()),
  // Pickups: a coin and power-up tokens spun through half a turn, and an ammo crate.
  ...SPIN.map((angle, frame) => setPiece(`coin-${frame}`, coinPiece(angle), true)),
  ...POWER_UP_IDS.flatMap(id => SPIN.map((angle, frame) => setPiece(`token-${id}-${frame}`, tokenPiece(POWER_UPS[id].color, TOKEN_EMBLEMS[id], angle), true))),
  setPiece("ammo-box", ammoPiece(), true),
  // Striped barriers at a slant, for doors running down the screen, where one seen edge-on is a thin rail.
  setPiece("barrier-slant-0", turnedPiece(`${ENVIRONMENT}/TrafficBarrier_1.gltf`, Math.PI / 4)),
  setPiece("barrier-slant-1", turnedPiece(`${ENVIRONMENT}/TrafficBarrier_1.gltf`, -Math.PI / 4)),
  setPiece("terminal", terminalPiece()),
  // A perk machine for each perk, and a supply crate for each defense.
  ...Object.values(PERKS).filter(({ id }) => id !== "lifeline" && ![...LATER_PERKS, ...LAST_PERKS, ...PACK_PERKS].includes(id)).map(({ id }) => perkMachine(id)),
  ...Object.values(DEFENSES).filter(({ id }) => !LATER_SUPPLIES.includes(id)).map(({ id }) => supplyCrate(id)),
  // Street furniture and landmarks: lamp posts and traffic lights solid only at their posts.
  ...prop("street-light", `${ENVIRONMENT}/StreetLights.gltf`, "solid", [0, 1, 2, 3], POST_FOOT),
  ...prop("traffic-light", `${ENVIRONMENT}/TrafficLight_1.gltf`, "solid", [0], POST_FOOT),
  ...prop("traffic-arm", `${ENVIRONMENT}/TrafficLight_2.gltf`, "solid", [0, 1, 2, 3], POST_FOOT),
  ...prop("town-sign", `${ENVIRONMENT}/TownSign.gltf`, "solid", [0], POST_FOOT),
  ...prop("water-tower", `${ENVIRONMENT}/WaterTower.gltf`, "solid", [0], POST_FOOT),
  ...prop("cone-short", `${ENVIRONMENT}/TrafficCone_1.gltf`, "low"),
  ...prop("wheel", `${ENVIRONMENT}/Wheel.gltf`, "low"),
  ...prop("blood-0", `${ENVIRONMENT}/Blood_1.gltf`, "flat"),
  ...prop("car-pickup-armored", `${VEHICLES}/Vehicle_Pickup_Armored.gltf`, "solid", [0, 1]),
  ...prop("car-sports-armored", `${VEHICLES}/Vehicle_Sports_Armored.gltf`, "solid", [0, 1]),
  ...prop("car-truck-armored", `${VEHICLES}/Vehicle_Truck_Armored.gltf`, "solid", [0, 1]),
  // Buildings, whole blocks of them, none deeper than a block: shops and offices downtown, white
  // or brick; houses with gray roofs; and factories, white or gray.
  ...scaled(KENNEY_SCALE, [
    ...buildings(COMMERCIAL, "shop", "abcdefghk", null),
    // A wooden fence round a house's yard, in the houses' colors, along and down the screen.
    ...prop("yard-fence", `${SUBURBAN}/GLB%20format/fence.glb`, "low", [0, 1]).map(job => ({ ...job, texture: `${SUBURBAN}/Textures/variation-c.png`, look: MUTED })),
    ...buildings(COMMERCIAL, "shop", "abcdefghk", "variation-b", "-brick"),
    ...buildings(SUBURBAN, "house", "abcdehijlops", "variation-c"),
    ...buildings(INDUSTRIAL, "factory", "abeghkprs", null),
    ...buildings(INDUSTRIAL, "factory", "aehks", "variation-c", "-gray"),
  ]),
  // Trees by the kit's own author, in leaf, autumn or dead: blocking the way only at their
  // trunks, which shots pass.
  ...scaled(TREE_SCALE, [
    ...nature("tree", "CommonTree", 5, "low", TRUNK_FOOT),
    ...nature("tree-autumn", "CommonTree_Autumn", 3, "low", TRUNK_FOOT),
    ...nature("pine", "PineTree", 2, "low", TRUNK_FOOT),
    ...nature("tree-bare", "CommonTree_Dead", 5, "low", TRUNK_FOOT),
    ...nature("birch-bare", "BirchTree_Dead", 3, "low", TRUNK_FOOT),
  ]),
  // Bushes, stumps, logs, plants and tufts of grass.
  ...nature("bush", "Bush", 2, "low"),
  ...prop("bush-berries", `${NATURE}/BushBerries_1.obj`, "low"),
  ...prop("stump", `${NATURE}/TreeStump.obj`, "low"),
  ...prop("log", `${NATURE}/WoodLog.obj`, "low", [1]),
  ...prop("grass-a", `${NATURE}/Grass.obj`, "loose"),
  ...prop("grass-b", `${NATURE}/Grass_Short.obj`, "loose"),
  ...prop("flowers", `${NATURE}/Flowers.obj`, "loose"),
  ...prop("plant", `${NATURE}/Plant_1.obj`, "loose"),
  // A park's fountain, benches and hedges, built in the kit's style, the hedges from its bushes.
  built("fountain", fountainPiece(), "low"),
  built("park-bench", parkBenchPiece(), "low"),
  built("hedge-long", hedgePiece([`${NATURE}/Bush_1.obj`, `${NATURE}/Bush_2.obj`, `${NATURE}/Bush_1.obj`], 1.25), "low"),
  // A low concrete wall round blocks of shops and factories, along and down the screen.
  built("low-wall-0", lowWallPiece(), "low"),
  { ...built("low-wall-1", lowWallPiece(), "low"), turns: 1 },
  // Stands selling grenades and sensor bombs: weapon stands holding a few, built in the gun pack's
  // style.
  setPiece("rack-grenade", rackPiece({ model: "grenades", like: "Pistol", length: 0.6 }, 0.95)),
  setPiece("rack-mine", rackPiece({ model: "mines", like: "Pistol", length: 0.6 }, 0.95)),
  // Lifeline's machine, and the medkits and syringes zombies drop.
  perkMachine("lifeline"),
  setPiece("medkit", medkitPiece(), true),
  setPiece("syringe", syringePiece(), true),
  // The second wave of weapons, perks and defenses.
  ...racks(id => LATER_RACKS.has(id)),
  ...LATER_PERKS.map(perkMachine),
  ...LATER_SUPPLIES.map(supplyCrate),
  // The supply chest, shut and then opened, its lid behind it out of the way of its base. The game
  // places it itself, as it does stands, so its base blocks without the map saying so.
  ...scaled(CHEST_SCALE, [
    ...prop("chest", `${ENVIRONMENT}/Chest.gltf`, "loose"),
    ...prop("chest-open", `${MADE}/chestOpen.glb`, "loose", [0], CHEST_FOOT),
  ]),
  // The kit's containers in other colors, for the docks and the works.
  ...prop("container-blue", `${ENVIRONMENT}/Container_Green.gltf`, "solid", [0, 1]).map(job => ({ ...job, look: "hue-rotate(118deg) saturate(72%) brightness(105%)" })),
  ...prop("container-ochre", `${ENVIRONMENT}/Container_Green.gltf`, "solid", [0, 1]).map(job => ({ ...job, look: "hue-rotate(-46deg) saturate(92%) brightness(128%)" })),
  // The kit's barrel in red: the ones that explode.
  ...prop("barrel-explosive", `${ENVIRONMENT}/Barrel.gltf`, "solid").map(job => ({ ...job, look: "grayscale(1) sepia(1) hue-rotate(-50deg) saturate(480%) brightness(105%)" })),
  // Clipped hedges round gardens: a tile's length, and a thick one for a lot's sides, as big as an
  // upright container.
  built("hedge-0", clippedHedgePiece(1.04, 1.5, 0.95), "low"),
  built("hedge-1", clippedHedgePiece(2, 4.75, 0.98), "low"),
  // What lies at the docks and off them.
  built("rowboat", rowboatPiece(), "low"),
  built("trawler", trawlerPiece(), "low"),
  built("rowboat-sunk", sinkingPiece(rowboatPiece(), 0.22, 0.2, 0.25), "low"),
  built("trawler-sunk", sinkingPiece(trawlerPiece(), 0.3, 0.24, 0.75), "low"),
  setPiece("jetty", jettyPiece(4), true),
  // Only its legs block: its boom reaches out over open ground.
  { ...built("crane", cranePiece(), "low"), foot: CRANE_FOOT },
  built("buoy", buoyPiece(), "low"),
  built("bollard", bollardPiece(), "low"),
  setPiece("bay-line", bayLinePiece(), true),
  // The kit's barrel in a color for whatever else is in one: nothing, acid, fuel and coolant.
  ...Object.entries(BARREL_LOOKS).flatMap(([name, look]) => prop(`barrel-${name}`, `${ENVIRONMENT}/Barrel.gltf`, "solid").map(job => ({ ...job, look }))),
  // What burns around town: the kit's cars and a heap of pallets, burned black.
  ...burntCars(false),
  ...prop("pallet-burnt", `${ENVIRONMENT}/Pallet_Broken.gltf`, "flat").map(job => ({ ...job, look: BURNT })),
  // The heaviest guns' stands.
  ...racks(id => LAST_RACKS.has(id)),
  // Blood Money's machine.
  ...LAST_PERKS.map(perkMachine),
  // What's left of the armored cars once they blow up.
  ...burntCars(true),
  // Every car the other ways they're left in town, just as they're drawn once they're driven.
  ...CAR_JOBS.flatMap(({ name, model }) => LEFT_FACING.map(view => ({ ...prop(`${name}-at-${view}`, model, "solid")[0]!, turns: (view / CAR_HEADINGS) * 4 - 1, webp: true }))),
  // What a car may be missing, besides the kit's own wheels.
  ...prop("gas-can", `${MADE}/gasCan.glb`, "low"),
  ...prop("car-engine", `${MADE}/engine.glb`, "low"),
  // The repair station, and the bay on the street before it.
  setPiece("garage", garagePiece()),
  setPiece("garage-bay", garageBayPiece(), true),
  // Pack Leader's machine.
  ...PACK_PERKS.map(perkMachine),
];
