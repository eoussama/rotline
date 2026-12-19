import type { TPlacedStation } from "../../src/core/stations";



/**
 * A map as rows of text (see `parseMap`), and the stations on its walls.
 */
interface TMapLayout {
  readonly rows: readonly string[];
  readonly stations: readonly Omit<TPlacedStation, "stand">[];
}

/**
 * The first test room, kept as a fixture for pathing and station tests: a walled arena with six
 * spawn corridors, pillars and low walls. `#` wall, `.` floor, `P` player spawn, `S` enemy
 * spawn. Guns and the upgrade bench hang on the top wall, melee weapons and the rifle on the
 * bottom one.
 */
export const TEST_ROOM: TMapLayout = {
  rows: [
    "##########SS####################SS##########",
    "##########..####################..##########",
    "##########..####################..##########",
    "###......................................###",
    "###......................................###",
    "###......................................###",
    "###......................................###",
    "###.....##........................##.....###",
    "###.....##........................##.......S",
    "###............####...........#............S",
    "###...........................#..........###",
    "###...........................#..........###",
    "###...........................#..........###",
    "S.....................P..................###",
    "S........................................###",
    "###..........#...........................###",
    "###..........#...........................###",
    "###..........#...........................###",
    "###..........#...........####............###",
    "###.....##........................##.......S",
    "###.....##........................##.......S",
    "###......................................###",
    "###......................................###",
    "###......................................###",
    "###......................................###",
    "#####################..#####################",
    "#####################..#####################",
    "#####################SS#####################",
  ],
  stations: [
    { tile: { x: 6, y: 2 }, station: { kind: "gun", gun: "pistol" } },
    { tile: { x: 16, y: 2 }, station: { kind: "gun", gun: "smg" } },
    { tile: { x: 21, y: 2 }, station: { kind: "bench" } },
    { tile: { x: 26, y: 2 }, station: { kind: "gun", gun: "shotgun" } },
    { tile: { x: 8, y: 25 }, station: { kind: "melee", melee: "bat" } },
    { tile: { x: 14, y: 25 }, station: { kind: "melee", melee: "spear" } },
    { tile: { x: 30, y: 25 }, station: { kind: "gun", gun: "rifle" } },
    { tile: { x: 36, y: 25 }, station: { kind: "melee", melee: "axe" } },
  ],
};
