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
  readonly model: string;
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
  // Perk machines and the mystery box.
  ...prop("chest", `${ENVIRONMENT}/Chest.gltf`, "solid"),
  ...prop("chest-special", `${ENVIRONMENT}/Chest_Special.gltf`, "solid"),
];
