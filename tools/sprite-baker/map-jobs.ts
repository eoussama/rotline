import type { TPerkId } from "../../src/content/perks";
import type { TPowerUpId } from "../../src/content/power-ups";
import type { TEmblem, TPerkEmblem, TPieceBuilder } from "./set-pieces";

import { SPIN_FRAMES } from "../../src/art/spin";
import { PERKS } from "../../src/content/perks";
import { POWER_UP_IDS, POWER_UPS } from "../../src/content/power-ups";
import { ALONG_WINDOW_LENGTHS, MAX_BOARDS } from "../../src/core/level";

import { WEAPON_MESHES } from "./jobs";

import { alongWindowPiece, ammoPiece, benchPiece, coinPiece, perkPiece, rackPiece, terminalPiece, tokenPiece, turnedPiece, windowPiece } from "./set-pieces";



/**
 * Where the kit's environment and vehicle models are served from in development.
 */
const ENVIRONMENT = "/art-sources/quaternius-zombie-kit/Environment/glTF";
const VEHICLES = "/art-sources/quaternius-zombie-kit/Vehicles/glTF";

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
 * Each perk machine's emblem.
 */
const PERK_EMBLEMS: Readonly<Record<TPerkId, TPerkEmblem>> = {
  quickHands: "stopwatch",
  toughSkin: "heart",
  fleetFoot: "chevrons",
  packMule: "pack",
  heavyHitter: "burst",
};

/**
 * Lists a prop in the given turns.
 *
 * @param name The base name
 * @param model The kit model's URL
 * @param kind Solid props block movement and bullets, low ones block movement but not bullets, loose
 * ones can be walked through, and flat ones lie on the ground
 * @param turns The quarter turns to bake
 * @returns The prop jobs
 */
function prop(name: string, model: string, kind: TPropKind, turns: readonly number[] = [0]): TPropJob[] {
  return turns.map(turn => ({
    name: turns.length > 1 ? `${name}-${turn}` : name,
    model,
    turns: turn,
    solid: kind === "solid" || kind === "low",
    flat: kind === "flat",
    low: kind === "low",
  }));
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
  ...prop("cinder-block", `${ENVIRONMENT}/CinderBlock.gltf`, "loose"),
  ...prop("pallet", `${ENVIRONMENT}/Pallet.gltf`, "flat"),
  ...prop("pallet-broken", `${ENVIRONMENT}/Pallet_Broken.gltf`, "flat"),
  ...prop("blood-1", `${ENVIRONMENT}/Blood_2.gltf`, "flat"),
  ...prop("blood-2", `${ENVIRONMENT}/Blood_3.gltf`, "flat"),
  // The mystery box.
  ...prop("chest-special", `${ENVIRONMENT}/Chest_Special.gltf`, "solid"),
  // Set pieces the game places itself: windows with every count of boards, both ways, weapon
  // stands for each station, and the upgrade bench.
  ...BOARD_COUNTS.map(boards => setPiece(`window-across-${boards}`, windowPiece(2, 1, boards))),
  ...Object.entries(ALONG_WINDOW_LENGTHS).flatMap(([size, length]) => BOARD_COUNTS.map(boards => setPiece(`window-along-${size}-${boards}`, alongWindowPiece(length, 2, boards)))),
  // A stand for every weapon, so a map can put a station for any of them.
  ...Object.entries(WEAPON_MESHES).map(([id, mesh]) => setPiece(`rack-${id}`, rackPiece(mesh, 1.15))),
  setPiece("bench", benchPiece()),
  // Pickups: a coin and power-up tokens spun through half a turn, and an ammo crate.
  ...SPIN.map((angle, frame) => setPiece(`coin-${frame}`, coinPiece(angle), true)),
  ...POWER_UP_IDS.flatMap(id => SPIN.map((angle, frame) => setPiece(`token-${id}-${frame}`, tokenPiece(POWER_UPS[id].color, TOKEN_EMBLEMS[id], angle), true))),
  setPiece("ammo-box", ammoPiece(), true),
  // Striped barriers at a slant, for doors running down the screen, where one seen edge-on is a thin rail.
  setPiece("barrier-slant-0", turnedPiece(`${ENVIRONMENT}/TrafficBarrier_1.gltf`, Math.PI / 4)),
  setPiece("barrier-slant-1", turnedPiece(`${ENVIRONMENT}/TrafficBarrier_1.gltf`, -Math.PI / 4)),
  setPiece("terminal", terminalPiece()),
  // A perk machine for each perk, in its color with its emblem.
  ...Object.values(PERKS).map(({ id, color }) => setPiece(`perk-${id}`, perkPiece(color, PERK_EMBLEMS[id]))),
];
