/**
 * Things that stand in the world (characters, props) draw between the ground (below 0) and
 * bullets (z 8), ordered by how low on screen they stand: lower is closer to the camera.
 */
const DEPTH_BASE = 1;
const DEPTH_PER_PIXEL = 0.001;

/**
 * Gets the draw order for something standing at a height on the map.
 *
 * @param y Where it stands, in world units from the top of the map
 * @returns Its z
 */
export function depthAt(y: number): number {
  return DEPTH_BASE + y * DEPTH_PER_PIXEL;
}
