import { afterEach, describe, expect, it } from "vitest";

import { depthAt, depthOf, slant, stand, straighten } from "../src/art/depth";
import { VEHICLES } from "../src/content/vehicles";
import { carGround, onCar } from "../src/core/driving";
import { boxAroundAll } from "../src/core/vec";



const CAR = 7;
const { size } = VEHICLES.pickup.build;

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

afterEach(straighten);

describe("drawing someone beside a car that stands slanting", () => {
  it.each([Math.PI / 4, -Math.PI / 4, 0.4, 2.6])("puts them before it all along its near side, and behind it along its far one, pointing %f", (heading) => {
    const { pose, depth } = slanted(heading);
    const near = Math.cos(heading) > 0 ? 1 : -1;

    for (const along of [-0.4, -0.2, 0, 0.2, 0.4]) {
      const spot = (side: number): number => depthOf(onCar(pose, { x: along * size.length, y: side * (size.width / 2 + 16) }));

      expect(spot(near), `near ${along}`).toBeGreaterThan(depth);
      expect(spot(-near), `far ${along}`).toBeLessThan(depth);
    }
  });

  it("leaves everyone else as deep as they stand", () => {
    slanted(Math.PI / 4);

    for (const at of [{ x: 3000, y: 4000 }, { x: 4000, y: 3000 }, { x: 4000, y: 5000 }]) {
      expect(depthOf(at)).toBe(depthAt(at.y));
    }
  });

  it("forgets it once it stands straight or is gone", () => {
    const { pose } = slanted(Math.PI / 4);
    const beside = onCar(pose, { x: 0.4 * size.length, y: size.width / 2 + 16 });
    const other = onCar(pose, { x: -0.4 * size.length, y: size.width / 2 + 16 });

    slant(CAR, null);

    expect(depthOf(beside)).toBe(depthAt(beside.y));
    expect(depthOf(other)).toBe(depthAt(other.y));
  });
});

describe("drawing something that stands still beside a car that stands slanting", () => {
  /**
   * Finds the ground a lamp post stands on.
   *
   * @param at Its middle
   * @param at.x Across
   * @param at.y Down
   * @returns The ground
   */
  function postAt({ x, y }: { readonly x: number; readonly y: number }): { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } {
    return { left: x - 5, top: y - 4, right: x + 5, bottom: y + 4 };
  }

  const before = { x: 0.4 * size.length, y: size.width / 2 + 14 };
  const behind = { x: -0.4 * size.length, y: -size.width / 2 - 14 };

  it("puts it before the car on its near side and behind it on its far one, whichever came first", () => {
    const [near, far] = [{ z: 0 }, { z: 0 }];
    const { pose } = slanted(-Math.PI / 4);

    straighten();
    stand(near, postAt(onCar(pose, before)));
    stand(far, postAt(onCar(pose, behind)));

    expect(near.z).toBe(depthAt(postAt(onCar(pose, before)).bottom));

    const { depth } = slanted(-Math.PI / 4);

    expect(near.z).toBeGreaterThan(depth);
    expect(far.z).toBeLessThan(depth);

    const late = { z: 0 };

    stand(late, postAt(onCar(pose, before)));

    expect(late.z).toBe(near.z);
  });

  it("puts it back as deep as it stands once the car's gone, and leaves it be once it's lifted", () => {
    const post = { z: 0 };
    const { pose } = slanted(-Math.PI / 4);
    const ground = postAt(onCar(pose, before));

    stand(post, ground);
    slant(CAR, null);

    expect(post.z).toBe(depthAt(ground.bottom));

    stand(post, null);
    post.z = 3;
    slanted(-Math.PI / 4);

    expect(post.z).toBe(3);
  });

  it("leaves a wide wall as deep as it stands", () => {
    const wall = { z: 0 };
    const { pose } = slanted(-Math.PI / 4);
    const { x, y } = onCar(pose, before);
    const ground = { left: x - 100, top: y, right: x + 100, bottom: y + 20 };

    stand(wall, ground);

    expect(wall.z).toBe(depthAt(ground.bottom));
  });
});
