import { afterEach, describe, expect, it } from "vitest";

import { depthAt, depthOf, slant } from "../src/art/depth";
import { VEHICLES } from "../src/content/vehicles";
import { carGround, onCar } from "../src/core/driving";
import { boxAroundAll } from "../src/core/vec";



const CAR = 7;
const { size } = VEHICLES.pickup.build;
const REACH = 10;

/**
 * Stands a car slanting across the ground.
 *
 * @param heading The way it points
 * @returns Its pose and its draw order
 */
function slanted(heading: number): { readonly pose: Parameters<typeof onCar>[0]; readonly depth: number } {
  const pose = { at: { x: 4000, y: 4000 }, heading };
  const ground = carGround(pose, size);

  slant(CAR, ground);

  return { pose, depth: depthAt(boxAroundAll(ground).bottom) };
}

afterEach(() => slant(CAR, null));

describe("drawing someone beside a car that stands slanting", () => {
  it.each([Math.PI / 4, -Math.PI / 4, 0.4, 2.6])("puts them before it all along its near side, and behind it along its far one, pointing %f", (heading) => {
    const { pose, depth } = slanted(heading);
    const near = Math.cos(heading) > 0 ? 1 : -1;

    for (const along of [-0.4, -0.2, 0, 0.2, 0.4]) {
      const spot = (side: number): number => depthOf(onCar(pose, { x: along * size.length, y: side * (size.width / 2 + 16) }), REACH);

      expect(spot(near), `near ${along}`).toBeGreaterThan(depth);
      expect(spot(-near), `far ${along}`).toBeLessThan(depth);
    }
  });

  it("leaves everyone else as deep as they stand", () => {
    slanted(Math.PI / 4);

    for (const at of [{ x: 3000, y: 4000 }, { x: 4000, y: 3000 }, { x: 4000, y: 5000 }]) {
      expect(depthOf(at, REACH)).toBe(depthAt(at.y));
    }
  });

  it("forgets it once it stands straight or is gone", () => {
    const { pose } = slanted(Math.PI / 4);
    const beside = onCar(pose, { x: 0.4 * size.length, y: size.width / 2 + 16 });
    const other = onCar(pose, { x: -0.4 * size.length, y: size.width / 2 + 16 });

    slant(CAR, null);

    expect(depthOf(beside, REACH)).toBe(depthAt(beside.y));
    expect(depthOf(other, REACH)).toBe(depthAt(other.y));
  });
});
