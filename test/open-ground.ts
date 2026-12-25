import type { TRoad } from "../src/core/driving";
import type { TPropPlacement } from "../src/core/fragment";
import type { TTilesetTile } from "../src/core/props";

import { readFileSync } from "node:fs";

import { addFragment, createLevel } from "../src/core/fragment";
import { propCatalog } from "../src/core/props";
import { Level } from "../src/systems/level";



/**
 * Every baked prop, by name.
 */
export const CATALOG = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);

/**
 * A dry road with nothing on it.
 */
export const ROAD: TRoad = { hold: 1, around: () => ({ blocks: [], gives: [], cars: [] }) };

/**
 * Stands props in the open, 20 tiles by 20, with one wall at 2, 2.
 *
 * @param props The props
 * @returns The level, and each prop as it was added
 */
export function openGround(props: readonly TPropPlacement[]): { readonly level: Level; readonly added: ReturnType<typeof addFragment>["props"] } {
  const growing = createLevel(20, 20, 32, true);
  const { props: added } = addFragment(growing, { ground: [], walls: [{ x: 2, y: 2 }], props, player: { x: 1, y: 1 }, spawns: [], stations: [], doors: [], windows: [], perks: [], boxes: [], traps: [], terminals: [], barrels: [] }, CATALOG);

  return { level: new Level(growing.level), added };
}
