import type { TTrapKind } from "../content/traps";
import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TDistrict, TTheme } from "./districts";
import type { TLandmark } from "./landmarks";
import type { TNode, TRoadCell, TStreets } from "./lattice";
import type { TLotLayout } from "./lots";

import { TRAPS } from "../content/traps";
import { inStock, isFresh } from "../core/armory";
import { hasBox } from "../core/box";
import { CELL_TILES } from "../core/grid";
import { pickBy, pickOne } from "../core/random";
import { diceFor } from "../core/seed";
import { FragmentBuilder } from "./builder";
import { byWeight, DISTRICTS } from "./districts";
import { placeLandmark } from "./landmarks";
import { areaCells, barricadesOf, insideWorld, keyOf, ringOf } from "./lattice";
import { beforeOpenings, columnsOf, coveredBy, openingsOf, wallTiles } from "./lots";
import { PIECES } from "./pieces";
import { hangStand } from "./stands";



/**
 * What a barricade between crossings costs, in the first ring and more for each ring beyond.
 */
const BARRICADE_COST = { first: 750, perRing: 250 } as const;

/**
 * What switching a trap on costs.
 */
const TRAP_COST = 1000;

/**
 * Tells dice for crossings apart from dice for anything else at the same coordinates.
 */
const CROSSING_SALT = 1;

/**
 * How likely each extra is at a crossing, past the landmarks.
 */
const CHANCES = { stand: 0.4, trap: 0.6, extraBox: 0.08 } as const;

/**
 * What's left on a crossing's roads by what they've been through: how many loose things, how
 * likely each road is to have a car parked on it, and how many explosive barrels at most. Loose
 * things are small enough never to close a road.
 */
const THEMES: Readonly<Record<TTheme, { readonly clutter: readonly string[]; readonly loose: readonly [number, number]; readonly cars: number; readonly armored: boolean; readonly barrels: number }>> = {
  quiet: { clutter: ["cone", "cone-short", "wheels", "barrel-plain", "trash-bag", "trash-bags", "cinder-block", "blood-1"], loose: [2, 4], cars: 0.35, armored: false, barrels: 2 },
  parking: { clutter: ["cone", "cone", "trash-bag"], loose: [1, 3], cars: 1, armored: false, barrels: 1 },
  roadwork: { clutter: ["cone", "cone", "cone-short", "barrier-plastic-0", "barrier-plastic-1", "cinder-block", "pipes-1", "pallet"], loose: [5, 8], cars: 0.15, armored: true, barrels: 2 },
  wreck: { clutter: ["blood-0", "blood-1", "blood-2", "wheel", "wheels", "trash-bags", "barrel-plain", "pallet-broken"], loose: [4, 7], cars: 0.8, armored: true, barrels: 3 },
  camp: { clutter: ["couch-0", "trash-bags", "trash-bags", "pallet", "pallet-broken", "blood-0", "blood-1", "barrel-plain"], loose: [4, 7], cars: 0.3, armored: false, barrels: 2 },
  industry: { clutter: ["pallet", "pallet", "pallet-broken", "wheel", "wheels", "cinder-block", "pipes-1", "barrel-plain"], loose: [3, 6], cars: 0.4, armored: false, barrels: 3 },
};

/**
 * Street furniture by district: how likely a street across has a lamp post on its top curb, a
 * crossing traffic lights at its corners, a street across a sign gantry over it, and any street
 * a hydrant on one of its curbs.
 */
const FURNITURE: Readonly<Record<TDistrict, { readonly lamps: number; readonly signals: number; readonly gantry: number; readonly hydrants: number }>> = {
  downtown: { lamps: 0.7, signals: 0.6, gantry: 0.25, hydrants: 0.35 },
  roadworks: { lamps: 0.35, signals: 0.2, gantry: 0.15, hydrants: 0.25 },
  wreck: { lamps: 0.25, signals: 0.15, gantry: 0, hydrants: 0.2 },
  slum: { lamps: 0.1, signals: 0, gantry: 0, hydrants: 0.25 },
  industrial: { lamps: 0.3, signals: 0, gantry: 0, hydrants: 0.3 },
};

/**
 * Loose things wider than a tile, which need the tiles either side clear too.
 */
const WIDE: ReadonlySet<string> = new Set(["couch-0", "pipes-1"]);

/**
 * Cars parked along a road, by which way it runs, and the armored ones a district at war leaves.
 */
const CARS = { down: ["car-pickup-0", "car-sports-0", "car-truck-0"], across: ["car-pickup-1", "car-sports-1", "car-truck-1"] } as const;
const ARMORED = { down: ["car-pickup-armored-0", "car-sports-armored-0", "car-truck-armored-0"], across: ["car-pickup-armored-1", "car-sports-armored-1", "car-truck-armored-1"] } as const;

/**
 * Pieces for each set of streets meeting at a crossing, listed north, east, south, west.
 */
const CROSSING_PIECES: Readonly<Record<string, number>> = {
  "north east south west": PIECES.crossing,
  "north south west": PIECES.nsw,
  "north east west": PIECES.new,
  "north east south": PIECES.nes,
  "east south west": PIECES.esw,
  "east south": PIECES.es,
  "south west": PIECES.sw,
  "north west": PIECES.nw,
  "north east": PIECES.ne,
  "north south": PIECES.ns,
  "east west": PIECES.ew,
  "north": PIECES.ns,
  "south": PIECES.ns,
  "east": PIECES.ew,
  "west": PIECES.ew,
};

/**
 * A road cell of a crossing's area, with the lots right above and below it.
 */
interface TRoad extends TRoadCell {
  readonly corner: TTile;
  readonly above: TLotLayout | null;
  readonly below: TLotLayout | null;
}

/**
 * Picks a street piece for a road cell, now and then a cracked one, and for the crossing the piece
 * its open streets meet in: all four, a T-junction, a corner, a straight run, or a street's end.
 *
 * @param road The road cell
 * @param random The dice
 * @param streets How its crossing's streets run
 * @returns The piece
 */
function pieceFor(road: TRoadCell, random: TRandom, streets: TStreets): number {
  if (road.kind === "crossing") {
    const ways = (["north", "east", "south", "west"] as const).filter(way => streets(way) !== "closed").join(" ");

    return CROSSING_PIECES[ways] ?? PIECES.asphalt;
  }

  const roll = random();
  const [plain, cracked, crackedMore] = road.kind === "across" ? [PIECES.ew, PIECES.ewCracked, PIECES.ewCracked2] : [PIECES.ns, PIECES.nsCracked, PIECES.nsCracked2];

  return roll < 0.6 ? plain : roll < 0.8 ? cracked : crackedMore;
}

/**
 * A crossing's ground before anything is put on it: its road cells with the lots above and below
 * them, the tiles kept clear in front of openings, stands and barricades and along the way on to
 * the next crossings, and of those the tiles something stands on.
 */
interface TGround {
  readonly roads: readonly TRoad[];
  readonly kept: Set<string>;
  readonly standing: Set<string>;
}

/**
 * Lays out a crossing's ground: which road cells it takes, with the lots beside them, and the
 * tiles kept clear before anything is put down, the same every time it's worked out.
 *
 * @param node The crossing
 * @param streets How its streets run
 * @param lotAt Gets the lot on a cell, if any
 * @returns The ground
 */
function groundOf(node: TNode, streets: TStreets, lotAt: (cell: TTile) => TLotLayout | null): TGround {
  const roads: TRoad[] = areaCells(node, streets).map(road => ({
    ...road,
    corner: { x: road.cell.x * CELL_TILES, y: road.cell.y * CELL_TILES },
    above: lotAt({ x: road.cell.x, y: road.cell.y - 1 }),
    below: lotAt({ x: road.cell.x, y: road.cell.y + 1 }),
  }));
  const kept = new Set<string>();
  const standing = new Set<string>();

  for (const { span } of barricadesOf(node, streets)) {
    const [x0, y0, x1, y1] = span;

    for (let y = y0 - 1; y <= y1 + 1; y++) {
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        kept.add(keyOf({ x, y }));
        standing.add(keyOf({ x, y }));
      }
    }
  }

  for (const road of roads) {
    for (const lot of [road.above, road.below]) {
      [...(lot ? beforeOpenings(lot) : [])].forEach(key => kept.add(key));
    }

    // A stand already hanging on the wall above, and the ground in front of it.
    for (const x of road.above?.taken ?? []) {
      [-1, 0, 1].forEach(dx => [0, 1].forEach(dy => kept.add(keyOf({ x: x + dx, y: road.corner.y + dy }))));
    }

    // The column leading on to the next crossing.
    if (road.kind === "across") {
      kept.add(keyOf({ x: road.way === "east" ? road.corner.x + CELL_TILES - 1 : road.corner.x, y: road.corner.y }));
    }
  }

  return { roads, kept, standing };
}

/**
 * Lists the spots against the bottom wall of a lot above one of a crossing's roads, where
 * something usable can stand: the lot's own wall for two tiles either side, so it centers the
 * same whatever is built beside it, no opening behind it, and nothing kept clear there or beside it.
 *
 * @param ground The crossing's ground
 * @returns The spots, the tiles in front of the wall
 */
function spotsOn(ground: TGround): TTile[] {
  return ground.roads.flatMap(({ corner, above }) => {
    if (!above) {
      return [];
    }

    const row = corner.y - 1;
    const covered = coveredBy(above.cells);
    const walls = wallTiles(above.walls);
    const gaps = new Set(openingsOf(above).filter(opening => opening.row === row).flatMap(opening => columnsOf(opening)));

    return Array.from({ length: CELL_TILES }, (_, index) => corner.x + index)
      .filter(x => [-2, -1, 0, 1, 2].every(dx => covered(x + dx, row) && walls.has(keyOf({ x: x + dx, y: row })))
        && [-1, 0, 1].every(dx => !gaps.has(x + dx) && !ground.kept.has(keyOf({ x: x + dx, y: corner.y }))))
      .map(x => ({ x, y: corner.y }));
  });
}

/**
 * Builds a crossing's area of the town: its road cells, the barricades across the gated streets it
 * holds, its landmarks and extras against the walls of the lots above its roads, and parked cars
 * and clutter in its district's style, all clear of the lots' doors and windows.
 *
 * @param seed The run's seed
 * @param node The crossing
 * @param catalog Every baked prop, by name
 * @param lotAt Gets the lot on a cell, if any
 * @param landmarks What the seed puts here
 * @param streets How its streets run
 * @param district Its district
 * @param stock What the player's runs can bring
 * @returns The fragment
 */
export function crossingFragment(seed: number, node: TNode, catalog: TPropCatalog, lotAt: (cell: TTile) => TLotLayout | null, landmarks: readonly TLandmark[], streets: TStreets, district: TDistrict, stock: TStock): TFragment {
  const random = diceFor(seed, CROSSING_SALT, node.x, node.y);
  const builder = new FragmentBuilder(catalog);
  const ground = groundOf(node, streets, lotAt);
  const { roads, kept, standing } = ground;
  const theme = THEMES[byWeight(DISTRICTS[district].themes, random())];
  const keep = (x: number, y: number): void => {
    kept.add(keyOf({ x, y }));
  };
  const stand = (x: number, y: number): void => {
    keep(x, y);
    standing.add(keyOf({ x, y }));
  };
  const clear = (x: number, y: number): boolean => !kept.has(keyOf({ x, y }));

  for (const road of roads) {
    builder.ground(road.cell, pieceFor(road, random, streets));
  }

  for (const barricade of barricadesOf(node, streets)) {
    const [x0, y0, x1, y1] = barricade.span;

    if (insideWorld(barricade.leadsTo)) {
      builder.door(`the ${barricade.way} road`, BARRICADE_COST.first + BARRICADE_COST.perRing * (ringOf(barricade.leadsTo) - 1), barricade.span, [node, barricade.leadsTo]);
    }
    else if (barricade.way === "north" || barricade.way === "south") {
      // The world ends here: the street is walled off.
      builder.horizontalWall(y0, x0, x1, new Set(), "red");
    }
    else {
      builder.verticalWall(barricade.way === "east" ? x0 - 1 : x0, y0, y1, "red");
    }
  }

  // Landmarks take spots apart, so each crossing fits all it was given.
  const takeSlot = (spaced = false): TTile | null => {
    const spots = spotsOn(ground);
    const slot = pickOne(spaced ? apart(spots) : spots, random);

    if (slot) {
      for (const dx of [-1, 0, 1]) {
        stand(slot.x + dx, slot.y);
        stand(slot.x + dx, slot.y + 1);
      }
    }

    return slot;
  };

  const ring = ringOf(node);

  // Few streets have room for a trap, so it's laid first, where the landmarks still fit beside it.
  const traps = trapsOf(stock);

  if (traps.length > 0 && random() < (isFresh(stock, "trap", traps[0] ?? "") ? 1 : CHANCES.trap)) {
    layTrap(builder, traps, roads.filter(road => road.kind === "across"), random, (x, y) => !standing.has(keyOf({ x, y })), keep, spotsOn(ground), landmarks.length);
  }

  for (const landmark of landmarks) {
    const slot = takeSlot(true);

    if (slot) {
      placeLandmark(builder, landmark, slot, ring, random, stock);
    }
  }

  if (random() < CHANCES.extraBox && ring >= 3 && hasBox(stock)) {
    const slot = takeSlot();

    if (slot) {
      builder.box(slot);
    }
  }

  if (random() < CHANCES.stand && ring >= 2) {
    const slot = takeSlot();

    if (slot) {
      hangStand(builder, { x: slot.x, y: slot.y - 1 }, ring, random, stock);
    }
  }

  furnish(builder, roads, random, (x, y) => clear(x, y) && !standing.has(keyOf({ x, y })), keep, FURNITURE[district], ring >= 2 ? streets : () => "gated");
  parkCars(builder, roads, random, clear, keep, theme);
  scatter(builder, roads, random, clear, keep, theme, district);

  return builder.build();
}

/**
 * Counts how many things a crossing has room for against lots' walls, for landmarks to stand on,
 * each taking its spot and the ones either side.
 *
 * @param node The crossing
 * @param streets How its streets run
 * @param lotAt Gets the lot on a cell, if any
 * @returns How many
 */
export function roomFor(node: TNode, streets: TStreets, lotAt: (cell: TTile) => TLotLayout | null): number {
  return apart(spotsOn(groundOf(node, streets, lotAt))).length;
}

/**
 * Picks spots far enough apart that each leaves the others free: each takes its own tile and the
 * ones either side, along the same row.
 *
 * @param spots The spots
 * @returns The spots kept, left to right, row by row
 */
function apart(spots: readonly TTile[]): TTile[] {
  const kept: TTile[] = [];

  for (const spot of [...spots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = kept.at(-1);

    if (!last || last.y !== spot.y || spot.x - last.x > 2) {
      kept.push(spot);
    }
  }

  return kept;
}

/**
 * Lists the kinds of trap a run's streets can have: only those unlocked since the last run while
 * there are any, so they're soon come across, else every one unlocked.
 *
 * @param stock What the player's runs can bring
 * @returns The kinds
 */
function trapsOf(stock: TStock): readonly TTrapKind[] {
  const open = (Object.keys(TRAPS) as TTrapKind[]).filter(kind => inStock(stock, "trap", kind));
  const fresh = open.filter(kind => isFresh(stock, "trap", kind));

  return fresh.length > 0 ? fresh : open;
}

/**
 * Lays a trap across one of a crossing's streets across, of a kind the dice pick, two columns wide from
 * curb to curb, with its terminal against the wall beside it.
 *
 * @param builder The fragment
 * @param kinds The kinds it can be
 * @param across The crossing's streets across
 * @param random The dice
 * @param clear Whether a tile is free for wires: nothing stands there
 * @param keep Keeps a tile clear
 * @param spots The spots against walls still free
 * @param spare How many of those, apart, it has to leave
 */
function layTrap(builder: FragmentBuilder, kinds: readonly TTrapKind[], across: readonly TRoad[], random: TRandom, clear: (x: number, y: number) => boolean, keep: (x: number, y: number) => void, spots: readonly TTile[], spare: number): void {
  const free = new Set(spots.map(keyOf));
  // What it keeps clear, and the spots too near that.
  const left = (x: number, y: number): readonly TTile[] => spots.filter(spot => spot.y < y - 1 || spot.y > y + CELL_TILES || Math.abs(spot.x - x) > 3);
  const options = across.flatMap(({ corner }) => Array.from({ length: CELL_TILES - 3 }, (_, index) => corner.x + 1 + index).flatMap((x) => {
    const strip = Array.from({ length: CELL_TILES }, (_, row) => [{ x, y: corner.y + row }, { x: x + 1, y: corner.y + row }]).flat();
    const terminal = { x: x - 1, y: corner.y };

    return strip.every(tile => clear(tile.x, tile.y)) && free.has(keyOf(terminal)) && apart(left(x, corner.y)).length >= spare ? [{ x, y: corner.y, terminal }] : [];
  }));
  const chosen = pickOne(options, random);

  if (!chosen) {
    return;
  }

  const kind = pickBy(kinds, each => TRAPS[each].weight, random) ?? "wires";

  builder.trap([chosen.x, chosen.y, chosen.x + 1, chosen.y + CELL_TILES - 1], TRAP_COST, chosen.terminal, kind);

  for (let row = -1; row <= CELL_TILES; row++) {
    for (let x = chosen.x - 2; x <= chosen.x + 2; x++) {
      keep(x, chosen.y + row);
    }
  }
}

/**
 * Stands street furniture: lamp posts on the top curb of streets across, their arms over the road,
 * traffic lights at the corners of a crossing where three or four streets meet, now and then a
 * sign gantry over a free street across, its post on the bottom curb, out past the first ring, and
 * hydrants on the curbs, never out in the road. Each stands on its own post, clear of everything
 * kept clear.
 *
 * @param builder The fragment
 * @param roads The crossing's road cells
 * @param random The dice
 * @param clear Whether a tile is still clear, with nothing standing there
 * @param keep Keeps a tile clear
 * @param furniture How likely each piece is in the district
 * @param streets How the crossing's streets run, where a gantry may stand
 */
function furnish(builder: FragmentBuilder, roads: readonly TRoad[], random: TRandom, clear: (x: number, y: number) => boolean, keep: (x: number, y: number) => void, furniture: (typeof FURNITURE)[TDistrict], streets: TStreets): void {
  const post = (name: string, tile: TTile): boolean => {
    if (![-1, 0, 1].every(dx => clear(tile.x + dx, tile.y) && clear(tile.x + dx, tile.y + 1))) {
      return false;
    }

    builder.placeOn(name, tile);
    [-1, 0, 1].forEach(dx => keep(tile.x + dx, tile.y));
    keep(tile.x, tile.y + 1);

    return true;
  };

  for (const road of roads.filter(found => found.kind === "across")) {
    const { corner } = road;

    // The gantry stands on the bottom curb and reaches up and left of its post, over a street
    // running west from the crossing.
    if (road.way === "west" && streets("west") === "free" && random() < furniture.gantry) {
      post("town-sign", { x: corner.x + CELL_TILES - 2, y: corner.y + CELL_TILES - 1 });
    }
    else if (random() < furniture.lamps) {
      const columns = random() < 0.5 ? [1, 2, 3, 4] : [4, 3, 2, 1];

      columns.some(column => post("street-light-0", { x: corner.x + column, y: corner.y }));
    }
  }

  for (const road of roads.filter(found => found.kind !== "crossing" && random() < furniture.hydrants)) {
    const tile = pickOne(curbTiles(road), random);

    if (tile && clear(tile.x, tile.y)) {
      builder.placeOn("hydrant", tile);
      keep(tile.x, tile.y);
    }
  }

  const crossing = roads.find(road => road.kind === "crossing");
  const meeting = roads.filter(road => road.kind !== "crossing").length;

  if (crossing && meeting >= 3 && random() < furniture.signals) {
    const { corner } = crossing;

    for (const [dx, dy] of [[0, 0], [CELL_TILES - 1, CELL_TILES - 1]] as const) {
      post("traffic-light", { x: corner.x + dx, y: corner.y + dy });
    }
  }
}

/**
 * Lists a street cell's curb tiles, along the sidewalk either side of its road: the top and bottom
 * rows of a street across, the outer columns of one running north to south, away from the cell's
 * corners, where the curbs meet the crossing's and the lots'.
 *
 * @param road The street cell
 * @param road.kind Which way it runs
 * @param road.corner Its top left tile
 * @returns Its curb tiles
 */
export function curbTiles(road: { readonly kind: TRoadCell["kind"]; readonly corner: TTile }): TTile[] {
  const { kind, corner } = road;

  return [0, CELL_TILES - 1].flatMap(side => Array.from({ length: CELL_TILES - 2 }, (_, index) => (kind === "across"
    ? { x: corner.x + 1 + index, y: corner.y + side }
    : { x: corner.x + side, y: corner.y + 1 + index })));
}

/**
 * Parks cars along the curbs: one down a side of a street running north to south, or along the
 * bottom curb of one running east to west where no window opens onto it, armored ones too where
 * the district was fought over.
 *
 * @param builder The fragment
 * @param roads The crossing's road cells
 * @param random The dice
 * @param clear Whether a tile is still clear
 * @param keep Keeps a tile clear
 * @param theme What's left on the roads
 * @param theme.cars How likely each road is to have a car parked on it
 * @param theme.armored Whether armored cars are parked there too
 */
function parkCars(builder: FragmentBuilder, roads: readonly TRoad[], random: TRandom, clear: (x: number, y: number) => boolean, keep: (x: number, y: number) => void, theme: { readonly cars: number; readonly armored: boolean }): void {
  for (const road of roads) {
    if (road.kind === "crossing" || random() >= theme.cars) {
      continue;
    }

    const { corner } = road;
    const name = pickOne(theme.armored && random() < 0.5 ? ARMORED[road.kind] : CARS[road.kind], random);

    if (!name) {
      continue;
    }

    // Down a street: against its left or right side, clear of both ends.
    const left = road.kind === "down" ? corner.x + (random() < 0.5 ? 0.15 : CELL_TILES - 2.2) : corner.x + 0.6 + random() * 0.8;
    const top = road.kind === "down" ? corner.y + 1.6 : corner.y + CELL_TILES - 1.45;
    const width = road.kind === "down" ? 3 : 5;
    const rows = road.kind === "down" ? [1, 2, 3, 4] : [CELL_TILES - 2, CELL_TILES - 1];
    const columns = Array.from({ length: width }, (_, index) => Math.floor(left) + index);

    if (columns.every(x => rows.every(row => clear(x, corner.y + row)))) {
      builder.placeBase(name, left, top);
      columns.forEach(x => rows.forEach(row => keep(x, corner.y + row)));
    }
  }
}

/**
 * Leaves loose things on the roads, each on a tile of its own, and now and then a barrel that bursts.
 *
 * @param builder The fragment
 * @param roads The crossing's road cells
 * @param random The dice
 * @param clear Whether a tile is still clear
 * @param keep Keeps a tile clear
 * @param theme What's left on the roads, how much, and how many barrels that burst at most
 * @param theme.clutter What's left on the roads
 * @param theme.loose How many things, at least and at most
 * @param theme.barrels The most barrels that burst
 * @param district The district, which sets what's in them
 */
function scatter(builder: FragmentBuilder, roads: readonly TRoad[], random: TRandom, clear: (x: number, y: number) => boolean, keep: (x: number, y: number) => void, theme: { readonly clutter: readonly string[]; readonly loose: readonly [number, number]; readonly barrels: number }, district: TDistrict): void {
  const spot = (): TTile | null => {
    const road = pickOne(roads, random);

    if (!road) {
      return null;
    }

    // Not on a cell's outer ring of tiles, where the ground meets walls and neighbors.
    const tile = { x: road.corner.x + 1 + Math.floor(random() * (CELL_TILES - 2)), y: road.corner.y + 1 + Math.floor(random() * (CELL_TILES - 2)) };

    return clear(tile.x, tile.y) ? tile : null;
  };

  const [least, most] = theme.loose;

  for (let count = least + Math.floor(random() * (most - least + 1)); count > 0; count--) {
    const tile = spot();
    const name = pickOne(theme.clutter, random);
    // A couch or pipes reach a tile either side.
    const reach = WIDE.has(name ?? "") ? [-1, 0, 1] : [0];

    if (tile && name && reach.every(dx => clear(tile.x + dx, tile.y))) {
      builder.placeOn(name, tile);
      reach.forEach(dx => keep(tile.x + dx, tile.y));
    }
  }

  // Explosive barrels stand in the upper rows of a street across, where nothing tall hangs over
  // them to hide them from shots: lots' top walls and parked cars cast over the lower rows.
  const upper = roads.filter(road => road.kind === "across");

  for (let count = Math.floor(random() * (theme.barrels + 1)); count > 0 && upper.length > 0; count--) {
    const corner = pickOne(upper, random)?.corner ?? { x: 0, y: 0 };
    const tile = { x: corner.x + 1 + Math.floor(random() * (CELL_TILES - 2)), y: corner.y + 1 + Math.floor(random() * 2) };

    if (clear(tile.x, tile.y)) {
      builder.barrel(tile, byWeight(DISTRICTS[district].barrels, random()));
      keep(tile.x, tile.y);
    }
  }
}
