import { CELL_TILES } from "../core/grid";
import { SETTINGS } from "../settings";
import { WORLD_CELLS } from "../world/lattice";



/**
 * How tall the world is, in world units: draw order is spread over all of it, wherever the town
 * has grown.
 */
const WORLD_HEIGHT = WORLD_CELLS * CELL_TILES * SETTINGS.tileSize;

/**
 * Things that stand in the world (characters, props) draw between the ground (below 0) and the
 * signs over them (z 7), ordered by how low on screen they stand: lower is closer to the camera.
 */
const STANDING = { from: 1, to: 6.9 } as const;

/**
 * Gets a draw order within a band, by how low on screen something stands: lower is closer to the
 * camera.
 *
 * @param y Where it stands, in world units from the top of the world
 * @param band The band's lowest and highest draw order
 * @param band.from Its lowest draw order, at the top of the world
 * @param band.to Its highest, at the bottom
 * @returns Its z
 */
export function depthWithin(y: number, band: { readonly from: number; readonly to: number }): number {
  return band.from + (Math.min(Math.max(y, 0), WORLD_HEIGHT) / WORLD_HEIGHT) * (band.to - band.from);
}

/**
 * Gets the draw order for something standing at a height in the world.
 *
 * @param y Where it stands, in world units from the top of the world
 * @returns Its z
 */
export function depthAt(y: number): number {
  return depthWithin(y, STANDING);
}
