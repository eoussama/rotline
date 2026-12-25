import type { TTiledMap, TTiledObject } from "../src/core/tiled";

import { describe, expect, it } from "vitest";

import { computeFlowField, flowDirection, flowDistance } from "../src/core/flow-field";
import { isSolid } from "../src/core/grid";
import { activeSpawns, barrelAt, barrelsWithin, boardedWindowAhead, boardsLeft, changeBoards, coveringTile, createLevelState, doorOffer, explodeBarrel, inWindow, isDamaged, moverGrid, nearestCovering, openDoor, spawnsByReach, windowAt, windowOffer } from "../src/core/level";
import { footprintTiles, imageForBase } from "../src/core/props";
import { createScore } from "../src/core/scoring";
import { parseTiledMap, TILED } from "../src/core/tiled";
import { Level } from "../src/systems/level";
import { CATALOG, openGround } from "./open-ground";



/**
 * Tiled pixels per tile in the fixtures: twice the game's, like the real maps.
 */
const TILED_TILE = 64;

/**
 * Builds a Tiled map from a sketch. `#` wall, `G` a wall with an SMG station, `D` a door tile
 * (one door covering all of them, costing 750), `W` a window tile (one window, 4 boards),
 * `P` the player and `s` zombie spawns.
 *
 * @param rows The sketch
 * @returns The map JSON
 */
function sketch(rows: readonly string[]): TTiledMap {
  const width = rows[0]?.length ?? 0;
  const cells = rows.flatMap((row, y) => [...row].map((cell, x) => ({ cell, x, y })));
  const at = (marks: string): { x: number; y: number }[] => cells.filter(({ cell }) => marks.includes(cell));
  const point = (id: number, kind: string, { x, y }: { x: number; y: number }, extra: Partial<TTiledObject> = {}): TTiledObject =>
    ({ id, class: kind, x: (x + 0.5) * TILED_TILE, y: (y + 0.5) * TILED_TILE, ...extra });
  const rectangle = (id: number, kind: string, tiles: { x: number; y: number }[], extra: Partial<TTiledObject>): TTiledObject => {
    const xs = tiles.map(tile => tile.x);
    const ys = tiles.map(tile => tile.y);

    return {
      id,
      class: kind,
      x: Math.min(...xs) * TILED_TILE,
      y: Math.min(...ys) * TILED_TILE,
      width: (Math.max(...xs) - Math.min(...xs) + 1) * TILED_TILE,
      height: (Math.max(...ys) - Math.min(...ys) + 1) * TILED_TILE,
      ...extra,
    };
  };
  let id = 1;
  const objects: TTiledObject[] = [
    ...at("P").map(tile => point(id++, TILED.classes.player, tile)),
    ...at("s").map(tile => point(id++, TILED.classes.spawn, tile)),
    ...at("G").map(tile => point(id++, TILED.classes.station, tile, { properties: [{ name: "kind", value: "gun" }, { name: "item", value: "smg" }] })),
  ];

  if (at("D").length > 0) {
    objects.push(rectangle(id++, TILED.classes.door, at("D"), { name: "the yard", properties: [{ name: "cost", value: 750 }] }));
  }

  if (at("W").length > 0) {
    objects.push(rectangle(id++, TILED.classes.window, at("W"), { properties: [{ name: "boards", value: 4 }] }));
  }

  return {
    width,
    height: rows.length,
    tilewidth: TILED_TILE,
    orientation: "orthogonal",
    layers: [
      { name: "ground", type: "tilelayer", data: cells.map(() => 3) },
      { name: TILED.collision, type: "tilelayer", data: cells.map(({ cell }) => ("#G".includes(cell) ? 1 : 0)) },
      { name: TILED.logic, type: "objectgroup", objects },
    ],
  };
}

/**
 * Two rooms joined by a door, and a pocket outside a window where zombies gather.
 */
const ROOMS = [
  "############",
  "#....#.....#",
  "#.P..D..s..#",
  "#....D.....#",
  "G....#######",
  "#....W.s####",
  "#....#######",
  "############",
];

/**
 * Stands props on a sketch's map.
 *
 * @param objects The props, as Tiled objects
 * @param rows The sketch
 * @returns The map JSON
 */
function withProps(objects: readonly TTiledObject[], rows: readonly string[] = ROOMS): TTiledMap {
  const map = sketch(rows);

  return { ...map, layers: [...map.layers, { name: TILED.props, type: "objectgroup", objects }] };
}

describe("parseTiledMap", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);

  it("reads the walls, scaled from Tiled's pixels to the game's tiles", () => {
    expect(level.grid).toMatchObject({ width: 12, height: 8, tileSize: 32 });
    expect(isSolid(level.grid, 0, 0)).toBe(true);
    expect(isSolid(level.grid, 1, 1)).toBe(false);
  });

  it("reads the player spawn, zombie spawns and stations", () => {
    expect(level.playerSpawn).toEqual({ x: 2, y: 2 });
    expect(level.enemySpawns).toEqual([{ x: 8, y: 2 }, { x: 7, y: 5 }]);
    // Against a side wall, its stand goes in the open tile beside it.
    expect(level.stations).toEqual([{ tile: { x: 0, y: 4 }, station: { kind: "gun", gun: "smg" }, stand: { x: 48, y: 128 } }]);
  });

  it("reads doors and windows with the tiles they cover", () => {
    expect(level.doors).toEqual([{ id: expect.any(Number), name: "the yard", cost: 750, tiles: [{ x: 5, y: 2 }, { x: 5, y: 3 }], opens: [] }]);
    expect(level.windows).toEqual([{ id: expect.any(Number), boards: 4, tiles: [{ x: 5, y: 5 }] }]);
  });

  it("rejects maps missing what the game needs", () => {
    const map = sketch(ROOMS);

    expect(() => parseTiledMap({ ...map, layers: map.layers.filter(layer => layer.name !== TILED.logic) }, 32)).toThrow(/logic/);
    expect(() => parseTiledMap({ ...map, layers: map.layers.map(layer => (layer.name === TILED.collision ? { ...layer, data: "eJw=" } : layer)) }, 32)).toThrow(/CSV/);
    expect(() => parseTiledMap(sketch(ROOMS.map(row => row.replace("P", "."))), 32)).toThrow(/player/);
  });
});

describe("props", () => {
  // A props tileset: a solid barrel whose base fills the lower half of its image, and loose trash.
  const tilesets = [{
    firstgid: 100,
    tiles: [
      { id: 0, properties: [{ name: "solid", value: true }, { name: "footx", value: 0 }, { name: "footy", value: 0.5 }, { name: "footw", value: 1 }, { name: "footh", value: 0.5 }] },
      { id: 1, properties: [{ name: "solid", value: false }, { name: "footx", value: 0 }, { name: "footy", value: 0 }, { name: "footw", value: 1 }, { name: "footh", value: 1 }] },
      { id: 2, properties: [{ name: "solid", value: true }, { name: "low", value: true }, { name: "footx", value: 0 }, { name: "footy", value: 0 }, { name: "footw", value: 1 }, { name: "footh", value: 1 }] },
    ],
  }];

  it("makes solid props walls where their base stands", () => {
    // A barrel two tiles wide, standing on the bottom edge of row 3, its base in row 2.
    const level = parseTiledMap(withProps([{ id: 90, gid: 100, x: 7 * TILED_TILE, y: 3 * TILED_TILE, width: 2 * TILED_TILE, height: 2 * TILED_TILE }]), 32, tilesets);

    expect(isSolid(level.grid, 7, 2)).toBe(true);
    expect(isSolid(level.grid, 8, 2)).toBe(true);
    expect(isSolid(level.grid, 7, 1)).toBe(false);
    // Its base's front edge is the bottom of row 2.
    expect(level.wallFront[2 * level.grid.width + 7]).toBeCloseTo(3);
  });

  it("lets bullets fly over low props, which still block everyone walking", () => {
    // A traffic cone in row 2, and a barrel's base over the same tile next to it.
    const level = parseTiledMap(withProps([
      { id: 92, gid: 102, x: 7 * TILED_TILE, y: 3 * TILED_TILE, width: TILED_TILE, height: TILED_TILE },
      { id: 93, gid: 102, x: 8 * TILED_TILE, y: 3 * TILED_TILE, width: TILED_TILE, height: TILED_TILE },
      { id: 94, gid: 100, x: 8 * TILED_TILE, y: 3 * TILED_TILE, width: TILED_TILE, height: 2 * TILED_TILE },
    ]), 32, tilesets);
    const state = createLevelState(level);

    expect(isSolid(moverGrid(level, state, "player"), 7, 2)).toBe(true);
    expect(isSolid(moverGrid(level, state, "zombie"), 7, 2)).toBe(true);
    expect(isSolid(moverGrid(level, state, "bullet"), 7, 2)).toBe(false);
    // A tall prop over the same tile still stops bullets.
    expect(isSolid(moverGrid(level, state, "bullet"), 8, 2)).toBe(true);
  });

  it("lets a prop smaller than a tile block with its own base instead of the whole tile", () => {
    // A cone whose base is a third of a tile, in the middle of tile (7, 2).
    const small = [{ firstgid: 100, tiles: [{ id: 0, properties: [{ name: "solid", value: true }, { name: "low", value: true }, { name: "footx", value: 1 / 3 }, { name: "footy", value: 1 / 3 }, { name: "footw", value: 1 / 3 }, { name: "footh", value: 1 / 3 }] }] }];
    const level = parseTiledMap(withProps([{ id: 95, gid: 100, x: 7 * TILED_TILE, y: 3 * TILED_TILE, width: TILED_TILE, height: TILED_TILE }]), 32, small);
    const [cone] = level.blockers;

    expect(isSolid(level.grid, 7, 2)).toBe(false);
    expect(level.blockers).toHaveLength(1);
    expect(cone?.low).toBe(true);
    expect(cone?.box.left).toBeCloseTo(7 * 32 + 32 / 3);
    expect(cone?.box.bottom).toBeCloseTo(2 * 32 + (2 * 32) / 3);
    // Bullets strike it where it's drawn: from its image's top down to its base's front.
    expect(cone?.body.top).toBeCloseTo(2 * 32);
    expect(cone?.body.bottom).toBeCloseTo(cone?.box.bottom ?? 0);
    expect(level.bulks).toEqual([]);
  });

  it("stops bullets at a pole's foot, but not at the rest of it overhead", () => {
    // A pole four tiles tall in column 7, its base a quarter tile across at the bottom of row 6.
    const pole = [{ firstgid: 100, tiles: [{ id: 0, properties: [{ name: "solid", value: true }, { name: "footx", value: 0.375 }, { name: "footy", value: 0.95 }, { name: "footw", value: 0.25 }, { name: "footh", value: 0.05 }] }] }];
    const level = new Level(parseTiledMap(withProps([{ id: 97, gid: 100, x: 7 * TILED_TILE, y: 7 * TILED_TILE, width: TILED_TILE, height: 4 * TILED_TILE }]), 32, pole));
    const stops = (up: number): boolean => level.stopsShots({ x: 7.5 * 32, y: 7 * 32 - up });

    expect([2, 10, 20, 28].map(stops)).toEqual([true, true, true, true]);
    expect([36, 60, 90, 120].map(stops)).toEqual([false, false, false, false]);
  });

  it("hides the ground a tall prop's image is drawn over, above its base, from shots", () => {
    // The barrel two tiles wide and tall, its base the lower half: its image's upper half hides row 1.
    const level = parseTiledMap(withProps([{ id: 96, gid: 100, x: 7 * TILED_TILE, y: 3 * TILED_TILE, width: 2 * TILED_TILE, height: 2 * TILED_TILE }]), 32, tilesets);
    const [cover] = level.bulks.flatMap(({ covers }) => covers);

    expect(level.bulks).toHaveLength(1);
    expect(cover?.left).toBeCloseTo(7 * 32);
    expect(cover?.right).toBeCloseTo(9 * 32);
    expect(cover?.top).toBeCloseTo(32);
    expect(cover?.bottom).toBeCloseTo(2 * 32);
  });

  it("lets the player walk through loose props", () => {
    const level = parseTiledMap(withProps([{ id: 91, gid: 101, x: 7 * TILED_TILE, y: 3 * TILED_TILE, width: TILED_TILE, height: TILED_TILE }]), 32, tilesets);

    expect(isSolid(level.grid, 7, 2)).toBe(false);
  });
});

describe("groundNear", () => {
  // Two props as wide as their image: a car whose base fills all of its lower tile and the bottom
  // 0.4 of the one above, and a bench whose base is a thin strip across the middle of its tile.
  const base = (id: number, footy: number, footh: number) => ({ id, properties: [{ name: "solid", value: true }, { name: "footx", value: 0 }, { name: "footy", value: footy }, { name: "footw", value: 1 }, { name: "footh", value: footh }] });
  const tilesets = [{ firstgid: 100, tiles: [base(0, 0.3, 0.7), base(1, 0.33, 0.34)] }];
  const standing = (gid: number, tilesHigh: number, bottom: number, tilesWide = 2, rows = ROOMS): Level => new Level(parseTiledMap(
    withProps([{ id: 90, gid, x: 2 * TILED_TILE, y: bottom * TILED_TILE, width: tilesWide * TILED_TILE, height: tilesHigh * TILED_TILE }], rows),
    32,
    tilesets,
  ));

  it("is the point itself where zombies can walk", () => {
    const at = { x: 40, y: 40 };

    expect(standing(100, 2, 4).groundNear(at)).toBe(at);
  });

  it("is the open ground beside a car the player stands right against", () => {
    const level = standing(100, 2, 4);
    // Inside the tile the car's base partly covers, clear of the base.
    const at = { x: 80, y: 2 * 32 + 8 };

    expect(isSolid(level.grid("player"), 2, 2)).toBe(false);
    expect(isSolid(level.grid("path"), 2, 2)).toBe(true);

    const ground = level.groundNear(at);

    expect(ground.x).toBe(80);
    expect(ground.y).toBeCloseTo(2 * 32, 1);
    expect(isSolid(level.grid("path"), 2, Math.floor(ground.y / 32))).toBe(false);
  });

  it("stays on the player's side of a thin prop", () => {
    const level = standing(101, 1, 3);

    expect(level.groundNear({ x: 96, y: 2 * 32 + 6 }).y).toBeLessThan(2 * 32);
    expect(level.groundNear({ x: 96, y: 3 * 32 - 6 }).y).toBeGreaterThanOrEqual(3 * 32);
  });

  it("goes along a thin prop rather than through it, with a wall behind the player", () => {
    const level = standing(101, 1, 4.3, 4, ["#########", "#P..s...#", "#########", "#.......#", "#.......#", "#########"]);

    // The far side is the nearest ground, but the bench is in the way.
    expect(level.groundNear({ x: 128, y: 106 })).toEqual({ x: 192, y: 106 });
  });
});

describe("shadeAt and baseAt", () => {
  // A car whose base covers its lower tile and the bottom 0.6 of the one above.
  const footprint = [{ name: "solid", value: true }, { name: "footx", value: 0 }, { name: "footy", value: 0.2 }, { name: "footw", value: 1 }, { name: "footh", value: 0.8 }];
  const level = new Level(parseTiledMap(
    withProps([{ id: 90, gid: 100, x: 2 * TILED_TILE, y: 4 * TILED_TILE, width: 2 * TILED_TILE, height: 2 * TILED_TILE }]),
    32,
    [{ firstgid: 100, tiles: [{ id: 0, properties: footprint }] }],
  ));
  const top = 2 * 32 + 0.4 * 32;

  it("stops light where the car is drawn, though shots stop at its tile's edge", () => {
    expect(level.solidToShots({ x: 80, y: top - 4 })).toBe(true);
    expect(level.shadeAt({ x: 80, y: top - 4 })).toBe("hidden");
    expect(level.shadeAt({ x: 80, y: top + 4 })).toBe("solid");
    expect(level.shadeAt({ x: 10, y: 10 })).toBe("solid");
    expect(level.shadeAt({ x: 40, y: 40 })).toBe("open");
  });

  it("finds the base of what stands at a point", () => {
    const base = level.baseAt({ x: 80, y: 3 * 32 });

    expect(base?.top).toBeCloseTo(top);
    expect(base?.bottom).toBeCloseTo(4 * 32);
    expect(level.baseAt({ x: 40, y: 40 })).toBeNull();
  });
});

describe("solidToShots", () => {
  // A car whose base covers its lower tile and the bottom 0.4 of the one above, and the same low.
  const base = (id: number, low: boolean) => ({ id, properties: [{ name: "solid", value: true }, { name: "low", value: low }, { name: "footx", value: 0 }, { name: "footy", value: 0.3 }, { name: "footw", value: 1 }, { name: "footh", value: 0.7 }] });
  const level = (gid: number): Level => new Level(parseTiledMap(
    withProps([{ id: 90, gid, x: 2 * TILED_TILE, y: 4 * TILED_TILE, width: 2 * TILED_TILE, height: 2 * TILED_TILE }]),
    32,
    [{ firstgid: 100, tiles: [base(0, false), base(1, true)] }],
  ));
  const top = 2 * 32 + 0.3 * 64;

  it("stops shots right at a car's edge, not at the tile it partly covers", () => {
    const car = level(100);

    expect(isSolid(car.grid("zombie"), 2, 2)).toBe(true);
    expect(car.solidToShots({ x: 80, y: top - 2 })).toBe(false);
    expect(car.solidToShots({ x: 80, y: top + 2 })).toBe(true);
    expect(car.solidToShots({ x: 80, y: 3 * 32 + 10 })).toBe(true);
  });

  it("lets shots over a low prop, and stops them at walls", () => {
    const low = level(101);

    expect(low.solidToShots({ x: 80, y: top + 2 })).toBe(false);
    expect(low.solidToShots({ x: 80, y: 3 * 32 + 10 })).toBe(false);
    expect(low.solidToShots({ x: 10, y: 10 })).toBe(true);
  });

  it("lets shots past the car they're fired from, and none of what stands about it", () => {
    const car = level(100);
    const inside = { x: 80, y: 3 * 32 + 10 };
    const beside = { x: 80, y: 4 * 32 + 20 };
    const id = car.stoppedBy(inside, new Set());

    expect(id).not.toBeNull();
    expect(car.solidToShots(inside, id)).toBe(false);
    expect(car.solidToShots({ x: 10, y: 10 }, id)).toBe(true);
    expect(car.stoppedBy(inside, new Set(), id)).toBeNull();
    expect(car.clearShot(inside, inside, beside, id)).toBe(true);
    expect(car.clearShot({ x: 80, y: top - 20 }, { x: 80, y: top - 20 }, beside)).toBe(false);
    expect(car.clearShot({ x: 80, y: top - 20 }, { x: 80, y: top - 20 }, beside, id)).toBe(true);
  });
});

describe("footprintTiles", () => {
  it("covers tiles the base fills enough of", () => {
    expect(footprintTiles({ left: 1, top: 1, right: 3.2, bottom: 2 })).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }]);
    expect(footprintTiles({ left: 1, top: 0.6, right: 2, bottom: 2 })).toEqual([{ x: 1, y: 0 }, { x: 1, y: 1 }]);
  });

  it("covers the middle tile of a base too small for any", () => {
    expect(footprintTiles({ left: 4.4, top: 2.7, right: 4.6, bottom: 2.9 })).toEqual([{ x: 4, y: 2 }]);
  });
});

describe("moverGrid", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);
  const closed = createLevelState(level);
  const door = { x: 5, y: 2 };
  const window = { x: 5, y: 5 };
  const blocked = (state: ReturnType<typeof createLevelState>, mover: Parameters<typeof moverGrid>[2], tile: { x: number; y: number }): boolean =>
    isSolid(moverGrid(level, state, mover), tile.x, tile.y);

  it("closes doors to everyone until they open", () => {
    for (const mover of ["player", "zombie", "path", "bullet"] as const) {
      expect(blocked(closed, mover, door)).toBe(true);
      expect(blocked(openDoor(closed, level.doors[0]!), mover, door)).toBe(false);
    }
  });

  it("never lets the player through a window, and stops zombies only while boards remain", () => {
    const torn = changeBoards(closed, level.windows[0]!, -4);
    const oneLeft = changeBoards(closed, level.windows[0]!, -3);

    expect(blocked(closed, "player", window)).toBe(true);
    expect(blocked(torn, "player", window)).toBe(true);
    expect(blocked(closed, "zombie", window)).toBe(true);
    expect(blocked(oneLeft, "zombie", window)).toBe(true);
    expect(blocked(torn, "zombie", window)).toBe(false);
  });

  it("routes zombies and bullets through windows, boards or not", () => {
    expect(blocked(closed, "path", window)).toBe(false);
    expect(blocked(closed, "bullet", window)).toBe(false);
  });
});

describe("activeSpawns", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);
  const active = (state: ReturnType<typeof createLevelState>): { x: number; y: number }[] => activeSpawns(level, state, level.playerSpawn);

  it("keeps spawns behind closed doors quiet, but not those outside windows", () => {
    expect(active(createLevelState(level))).toEqual([{ x: 7, y: 5 }]);
  });

  it("still counts a room as behind its window once zombies broke in from it", () => {
    const [window] = level.windows;
    const whole = createLevelState(level);
    const torn = changeBoards(whole, window!, -4);

    expect(spawnsByReach(level, whole, level.playerSpawn)).toEqual({ open: [], behind: [{ x: 7, y: 5 }] });
    expect(spawnsByReach(level, torn, level.playerSpawn)).toEqual({ open: [], behind: [{ x: 7, y: 5 }] });
  });

  it("wakes spawns once their door opens", () => {
    expect(active(openDoor(createLevelState(level), level.doors[0]!))).toHaveLength(2);
  });
});

describe("boards", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);
  const window = level.windows[0]!;

  it("starts whole, and stays between none and whole", () => {
    const state = createLevelState(level);

    expect(boardsLeft(state, window)).toBe(4);
    expect(boardsLeft(changeBoards(state, window, -9), window)).toBe(0);
    expect(boardsLeft(changeBoards(changeBoards(state, window, -2), window, 5), window)).toBe(4);
  });
});

describe("finding doors and windows", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);

  it("finds what covers a tile", () => {
    expect(coveringTile(level.doors, { x: 5, y: 3 })).toBe(level.doors[0]);
    expect(coveringTile(level.doors, { x: 4, y: 3 })).toBeNull();
  });

  it("finds the closest one in range", () => {
    const distanceTo = (tile: { x: number; y: number }): number => Math.hypot(tile.x - 4, tile.y - 3);

    expect(nearestCovering(level.doors, distanceTo, 1.5)).toEqual({ item: level.doors[0], distance: 1 });
    expect(nearestCovering(level.doors, distanceTo, 0.5)).toBeNull();
  });
});

describe("boardedWindowAhead", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);
  const state = createLevelState(level);
  const outside = { x: 6, y: 5 };
  const west = { x: -1, y: 0 };

  it("finds the boarded window a zombie is walking into", () => {
    expect(boardedWindowAhead(level, state, outside, west)).toBe(level.windows[0]);
  });

  it("ignores torn-open windows and other directions", () => {
    expect(boardedWindowAhead(level, changeBoards(state, level.windows[0]!, -4), outside, west)).toBeNull();
    expect(boardedWindowAhead(level, state, outside, { x: 1, y: 0 })).toBeNull();
  });
});

describe("windowAt", () => {
  it("finds the window covering a tile, including windows added as the level grows", () => {
    const level = parseTiledMap(sketch(ROOMS), 32);
    const [first] = level.windows;

    expect(windowAt(level, first!.tiles[0]!)).toBe(first);
    expect(windowAt(level, { x: 0, y: 0 })).toBeNull();

    const added = { id: 999, boards: 2, tiles: [{ x: 1, y: 1 }] };

    (level.windows as unknown as (typeof added)[]).push(added);
    expect(windowAt(level, { x: 1, y: 1 })).toBe(added);
  });
});

describe("door and window offers", () => {
  const level = parseTiledMap(sketch(ROOMS), 32);
  const state = createLevelState(level);

  it("sells a door for its cost", () => {
    expect(doorOffer(level.doors[0]!, { ...createScore(), score: 1000 })).toMatchObject({ action: "openDoor", label: "Open the yard", price: 750, blocked: null });
    expect(doorOffer(level.doors[0]!, { ...createScore(), score: 100 }).blocked).toBe("points");
  });

  it("offers to rebuild a window only while boards are missing, by holding, a price per board", () => {
    const window = level.windows[0]!;
    const rich = { ...createScore(), score: 100 };

    expect(isDamaged(state, window)).toBe(false);
    expect(windowOffer(state, window, rich, 10)).toBeNull();
    expect(windowOffer(changeBoards(state, window, -1), window, rich, 10)).toMatchObject({ action: "rebuild", hold: true, price: 10, blocked: null });
  });

  it("needs the points for a board", () => {
    const window = level.windows[0]!;

    expect(windowOffer(changeBoards(state, window, -1), window, { ...createScore(), score: 9 }, 10)?.blocked).toBe("points");
  });

  it("holds off rebuilding while a zombie climbs through the gap", () => {
    const window = level.windows[0]!;

    expect(windowOffer(changeBoards(state, window, -1), window, createScore(), 10, true)?.blocked).toBe("occupied");
  });

  it("tells when a circle stands in a window's gap", () => {
    const window = level.windows[0]!;
    const center = { x: 5.5 * 32, y: 5.5 * 32 };

    expect(inWindow(level.grid, window, center, 10)).toBe(true);
    expect(inWindow(level.grid, window, { x: center.x + 25, y: center.y }, 10)).toBe(true);
    expect(inWindow(level.grid, window, { x: center.x + 30, y: center.y }, 10)).toBe(false);
  });
});

describe("parsing extras", () => {
  const map = sketch(ROOMS);
  const logic = map.layers.find(layer => layer.name === TILED.logic);
  const extras: TTiledObject[] = [
    { id: 200, class: TILED.classes.perk, x: 3.5 * TILED_TILE, y: 1.5 * TILED_TILE, properties: [{ name: "perk", value: "quickHands" }] },
    { id: 201, class: TILED.classes.box, x: 8.5 * TILED_TILE, y: 3.5 * TILED_TILE },
    { id: 202, class: TILED.classes.trap, x: 7 * TILED_TILE, y: 1 * TILED_TILE, width: 2 * TILED_TILE, height: TILED_TILE, properties: [{ name: "cost", value: 1000 }] },
    { id: 203, class: TILED.classes.barrel, x: 2.5 * TILED_TILE, y: 6.5 * TILED_TILE },
    { id: 204, class: TILED.classes.terminal, x: 6.5 * TILED_TILE, y: 1.5 * TILED_TILE },
  ];
  const level = parseTiledMap({ ...map, layers: map.layers.map(layer => (layer === logic ? { ...layer, objects: [...(layer.objects ?? []), ...extras] } : layer)) }, 32);

  it("reads perk machines, box spots, traps and barrels", () => {
    expect(level.perks).toEqual([{ tile: { x: 3, y: 1 }, perk: "quickHands" }]);
    expect(level.boxes).toEqual([{ x: 8, y: 3 }]);
    expect(level.traps).toEqual([{ id: expect.any(Number) as number, kind: "wires", cost: 1000, tiles: [{ x: 7, y: 1 }, { x: 8, y: 1 }], terminal: { x: 6, y: 1 } }]);
    expect(level.barrels).toEqual([{ x: 2, y: 6, kind: "explosive" }]);
  });

  it("rejects unknown perks", () => {
    const bad = { ...extras[0]!, properties: [{ name: "perk", value: "flying" }] };

    expect(() => parseTiledMap({ ...map, layers: map.layers.map(layer => (layer === logic ? { ...layer, objects: [...(layer.objects ?? []), bad] } : layer)) }, 32)).toThrow(/unknown perk/);
  });
});

describe("explosive barrels", () => {
  const map = sketch(ROOMS);
  const logic = map.layers.find(layer => layer.name === TILED.logic);
  const barrel: TTiledObject = { id: 300, class: TILED.classes.barrel, x: 3.5 * TILED_TILE, y: 3.5 * TILED_TILE };
  const level = parseTiledMap({ ...map, layers: map.layers.map(layer => (layer === logic ? { ...layer, objects: [...(layer.objects ?? []), barrel] } : layer)) }, 32);

  // Its base, a little smaller than its tile, and its body drawn up over it, as the game draws it.
  const base = { left: 104, top: 106, right: 120, bottom: 116 };
  const barrels = [{ box: base, body: { ...base, top: 90 } }];

  it("block walkers with their base rather than their whole tile", () => {
    const standing = new Level(level);

    standing.addBarrels(barrels);
    expect(isSolid(standing.grid("player"), 3, 3)).toBe(false);
    expect(standing.blockersNear({ x: 112, y: 110 }, 10)).toEqual([base]);
  });

  it("are struck anywhere on their body as drawn, not just their base", () => {
    const state = createLevelState(level);

    expect(barrelAt(barrels, state, { x: 112, y: 110 })).toBe(0);
    expect(barrelAt(barrels, state, { x: 112, y: 95 })).toBe(0);
    expect(barrelAt(barrels, state, { x: 100, y: 110 })).toBeNull();
  });

  it("are found within reach of a blast or a charge, only while standing", () => {
    const state = createLevelState(level);

    expect(barrelsWithin(barrels, state, { x: 140, y: 111 }, 30)).toEqual([0]);
    expect(barrelsWithin(barrels, state, { x: 160, y: 111 }, 30)).toEqual([]);
    expect(barrelsWithin(barrels, explodeBarrel(state, 0), { x: 140, y: 111 }, 30)).toEqual([]);
  });

  it("block nothing once blown up", () => {
    const blown = explodeBarrel(createLevelState(level), 0);

    const standing = new Level(level);

    standing.addBarrels(barrels);
    standing.explode(0);
    expect(standing.blockersNear({ x: 112, y: 110 }, 10)).toEqual([]);
    expect(barrelAt(barrels, blown, { x: 112, y: 110 })).toBeNull();
  });
});

describe("what stops a car", () => {
  const ready = (): Level => new Level(parseTiledMap(sketch(ROOMS), 32));
  const all = { left: 0, top: 0, right: 12 * 32, bottom: 8 * 32 };

  it("is walls, windows and shut doors, whole rows of them at a time", () => {
    const level = ready();
    const rows = level.roadblocks(all, []);

    expect(rows).toContainEqual({ left: 0, top: 0, right: 12 * 32, bottom: 32 });
    // The door, and the window lower down.
    expect(rows).toContainEqual({ left: 5 * 32, top: 2 * 32, right: 6 * 32, bottom: 3 * 32 });
    expect(rows).toContainEqual({ left: 5 * 32, top: 5 * 32, right: 6 * 32, bottom: 6 * 32 });
    expect(level.roadblocks({ left: 40, top: 40, right: 60, bottom: 60 }, [])).toEqual([]);

    level.open(level.data.doors[0]!);
    expect(level.roadblocks(all, [])).not.toContainEqual({ left: 5 * 32, top: 2 * 32, right: 6 * 32, bottom: 3 * 32 });
  });

  it("is whatever the player built that stands shut, but no car it's asked to leave out, wherever that stands", () => {
    const pickup = CATALOG.get("car-pickup-1")!;
    const { level, added: [mine, theirs] } = openGround([6, 12].map(top => ({ name: pickup.name, image: imageForBase(pickup, 8, top) })));
    const wall = { left: 9 * 32, right: 10 * 32, top: 10.5 * 32 - 5, bottom: 10.5 * 32 + 5 };
    const [own, other] = [{ left: 280, top: 250, right: 330, bottom: 270 }, { left: 280, top: 400, right: 330, bottom: 430 }];
    const area = { left: 8 * 32, top: 6 * 32, right: 12 * 32, bottom: 15 * 32 };

    level.build({ tile: { x: 9, y: 10 }, boxes: [wall], solid: true, toll: 7 });

    const parked = level.roadblocks(area, [mine!.id]);

    // Where the town parked them, they take up whole tiles too.
    expect(parked.length).toBeGreaterThan(1);
    expect(level.roadblocks(area, [mine!.id, theirs!.id])).toEqual([wall]);
    expect(level.roadblocks(area, []).length).toBeGreaterThan(parked.length);

    level.move(mine!.id, { boxes: [own], covers: [own], toll: null });
    level.move(theirs!.id, { boxes: [other], covers: [other], toll: null });

    expect(level.roadblocks(area, [mine!.id])).toHaveLength(2);
    expect(level.roadblocks(area, [mine!.id])).toEqual(expect.arrayContaining([wall, other]));
    expect(level.roadblocks(area, [theirs!.id])).toEqual(expect.arrayContaining([wall, own]));
    expect(level.roadblocks(area, [mine!.id, theirs!.id])).toEqual([wall]);
  });
});

describe("what the player builds", () => {
  const strip = { left: 2 * 32, right: 3 * 32, top: 2.5 * 32 - 5, bottom: 2.5 * 32 + 5 };
  const tile = { x: 2, y: 2 };
  const ready = (): Level => new Level(parseTiledMap(sketch(ROOMS), 32));

  it("blocks walkers by just the strip it stands on, but never shots or the grid", () => {
    const level = ready();

    level.build({ tile, boxes: [strip], solid: true, toll: 7 });

    expect(level.playerBlockersNear({ x: 80, y: 80 }, 20)).toContainEqual(strip);
    expect(level.blockersNear({ x: 80, y: 80 }, 20)).toContainEqual(strip);
    expect(level.solidToShots({ x: 80, y: 80 })).toBe(false);
    expect(isSolid(level.grid("zombie"), 2, 2)).toBe(false);
    expect([...level.tolls]).toEqual([[2 * 12 + 2, 7]]);
  });

  it("is come at from the side whoever leans on it stands, so the way round it still counts", () => {
    const level = ready();
    const middle = { x: 80, y: 80 };

    level.build({ tile, boxes: [strip], solid: true, toll: 7 });

    expect(level.wayTile({ x: middle.x, y: middle.y + 15 })).toEqual({ x: 2, y: 3 });
    expect(level.wayTile({ x: middle.x, y: middle.y - 15 })).toEqual({ x: 2, y: 1 });
    expect(level.wayTile({ x: middle.x, y: middle.y + 32 })).toEqual({ x: 2, y: 3 });
    expect(level.openBetween({ x: middle.x, y: middle.y - 15 }, { x: middle.x, y: middle.y + 15 })).toBe(false);
    expect(level.clearBetween({ x: middle.x, y: middle.y - 15 }, { x: middle.x, y: middle.y + 15 })).toBe(true);

    // From above, it's walked round to whoever leans on it from below, rather than broken through.
    const field = computeFlowField(level.grid("path"), level.wayTile({ x: middle.x, y: middle.y + 15 }), undefined, Infinity, level.tolls);

    expect(flowDistance(level.grid("path"), field, { x: 2, y: 1 })).toBeLessThan(7);
    expect(flowDirection(level.grid("path"), field, { x: 2, y: 1 }).y).toBe(0);
  });

  it("lets walkers through a gate standing open, and leaves nothing behind once it's gone", () => {
    const level = ready();

    level.build({ tile, boxes: [strip], solid: false, toll: 7 });
    expect(level.playerBlockersNear({ x: 80, y: 80 }, 20)).not.toContainEqual(strip);
    // Even open, nothing else goes up where it stands, though it can turn round there itself.
    expect(level.groundClear(strip, [])).toBe(false);
    expect(level.groundClear(strip, [], tile)).toBe(true);
    expect(level.groundClear(strip, [strip], tile)).toBe(false);

    level.unbuild(tile);
    expect(level.groundClear(strip, [])).toBe(true);
    expect(level.tolls.size).toBe(0);
  });
});
