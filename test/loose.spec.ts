import type { TMover } from "../src/core/level";
import type { TBox } from "../src/core/vec";
import type { TLoose } from "../src/systems/level";

import { describe, expect, it } from "vitest";

import { computeFlowField, flowDistance } from "../src/core/flow-field";
import { isSolid } from "../src/core/grid";
import { imageForBase, inWorld, propBase } from "../src/core/props";
import { boxAround, boxMiddle, moveBox } from "../src/core/vec";
import { CATALOG, openGround } from "./open-ground";



const MOVERS: readonly TMover[] = ["player", "zombie", "path", "bullet"];
const PICKUP = CATALOG.get("car-pickup-1")!;
const TOLL = 6;
// Somewhere out of the way of all that's looked at.
const FAR: TBox = { left: 40, top: 560, right: 60, bottom: 570 };

/**
 * Stands a pickup in the open, some way into its tiles.
 *
 * @returns The level, the car's map object and its base, in world units
 */
function parked(): Pick<ReturnType<typeof openGround>, "level"> & { readonly id: number; readonly base: TBox } {
  const { level, added: [car] } = openGround([{ name: PICKUP.name, image: imageForBase(PICKUP, 8.3, 8.6) }]);

  return { level, id: car!.id, base: inWorld(car!.base!, 32) };
}

/**
 * Stands something free of the town's ground, drawn over a little of what's behind it.
 *
 * @param box The ground it blocks
 * @param toll What going through it costs zombies
 * @returns It
 */
function loose(box: TBox, toll: number | null = null): TLoose {
  return { boxes: [box], covers: [{ ...box, top: box.top - 20, bottom: box.top }], toll };
}

/**
 * Everything the level says about the ground around a car: what's solid to whom, and what every point holds.
 *
 * @param place Where the level is
 * @returns It
 */
function groundOf(place: Pick<ReturnType<typeof openGround>, "level">): unknown {
  const { level } = place;
  const points = Array.from({ length: 80 * 60 }, (_, index) => ({ x: 192 + (index % 80) * 4 + 1, y: 192 + Math.floor(index / 80) * 4 + 1 }));

  return {
    grids: MOVERS.map(mover => level.grid(mover).solid),
    points: points.map(at => [level.solidAt(at), level.solidToShots(at), level.coversAt(at), level.shadeAt(at), level.baseAt(at), level.stoppedBy(at, new Set())]),
    tolls: [...level.tolls],
  };
}

describe("moving a bigger prop off its ground", () => {
  it("leaves nothing of it anywhere once it has no ground left, till it stands somewhere again", () => {
    const { level, id, base } = parked();
    const box = moveBox(base, { x: 40, y: 24 });

    level.move(id, loose(box, TOLL));
    level.move(id, { boxes: [], covers: [], toll: null });

    for (const at of [boxMiddle(box), boxMiddle(base)]) {
      expect(level.solidAt(at)).toBe(false);
      expect(level.stoppedBy(at, new Set())).toBeNull();
      expect(level.blockersNear(at, 10)).toEqual([]);
    }

    expect(level.tolls.size).toBe(0);
    level.move(id, loose(box));
    expect(level.blockersNear(boxMiddle(box), 10)).toEqual([box]);
  });

  it("opens all of the ground it stood on, to everyone and everything", () => {
    const { level, id, base } = parked();

    expect(MOVERS.map(mover => isSolid(level.grid(mover), 10, 9))).toEqual([false, true, true, true]);
    level.move(id, loose(FAR));

    for (const mover of MOVERS) {
      const { solid, width } = level.grid(mover);

      expect(solid.flatMap((is, index) => (is ? [index] : [])), mover).toEqual([2 * width + 2]);
    }

    expect(level.solidAt(boxMiddle(base))).toBe(false);
    expect(level.solidToShots(boxMiddle(base))).toBe(false);
    expect(level.coversAt({ x: boxMiddle(base).x, y: base.top - 4 })).toEqual([]);
    expect(level.stoppedBy(boxMiddle(base), new Set())).toBeNull();
    expect(level.playerBlockersNear(boxMiddle(base), 60)).toEqual([]);
  });

  it("leaves everything just as it was once it's put back", () => {
    const place = parked();
    const before = groundOf(place);

    place.level.move(place.id, loose(FAR));
    expect(groundOf(place)).not.toEqual(before);
    place.level.move(place.id, loose(moveBox(place.base, { x: 8, y: 8 })));
    place.level.move(place.id, null);
    expect(groundOf(place)).toEqual(before);
  });

  it("leaves what else stands on its tiles where it is", () => {
    const { level, added: [first, second] } = openGround([8, 9.2].map(top => ({ name: PICKUP.name, image: imageForBase(PICKUP, 8, top) })));
    const other = inWorld(second!.base!, 32);

    level.move(first!.id, loose(FAR));
    expect(isSolid(level.grid("path"), 9, 9)).toBe(true);
    expect(level.solidAt(boxMiddle(other))).toBe(true);
    expect(level.stoppedBy(boxMiddle(other), new Set())).toBe(second!.id);
    level.move(second!.id, loose(FAR));
    expect(isSolid(level.grid("path"), 9, 9)).toBe(false);
  });

  it("is one thing to the light over it, however many boxes it stands on askew, before it's moved and once it's back", () => {
    const image = imageForBase(PICKUP, 8, 8);
    const { left, top, right, bottom } = propBase(PICKUP, image)!;
    const middle = (top + bottom) / 2;
    const ground = [{ left, top, right: right - 0.1, bottom: middle }, { left: left + 0.1, top: middle, right, bottom }];
    const { level, added: [car] } = openGround([{ name: PICKUP.name, image, askew: { turn: 0.05, shown: 0.05, ground, covers: [{ ...image, bottom: top }] } }]);
    const at = boxMiddle(inWorld(ground[0]!, 32));
    const whole = inWorld({ left, top, right, bottom }, 32);

    expect(level.baseAt(at)).toEqual(whole);
    level.move(car!.id, loose(FAR));
    expect(level.baseAt(at)).toBeNull();
    level.move(car!.id, null);
    expect(level.baseAt(at)).toEqual(whole);
  });

  it("knows nothing of what isn't there", () => {
    const place = parked();
    const before = groundOf(place);

    place.level.move(999, loose(FAR));
    place.level.move(place.id, null);
    expect(groundOf(place)).toEqual(before);
  });
});

describe("standing something big free of the town's ground", () => {
  const off = { x: 0, y: 128 };

  it("blocks players, shots and light where it stands now, and nothing where it stood", () => {
    const { level, id, base } = parked();
    const box = moveBox(base, off);

    level.move(id, loose(box, TOLL));

    expect(level.solidAt(boxMiddle(base))).toBe(false);
    expect(level.solidAt(boxMiddle(box))).toBe(true);
    expect(level.standsOn(id, boxAround(boxMiddle(box), 2))).toBe(true);
    expect(level.standsOn(id, boxAround(boxMiddle(base), 2))).toBe(false);
    expect(level.solidToShots(boxMiddle(box))).toBe(true);
    expect(level.shadeAt(boxMiddle(box))).toBe("solid");
    expect(level.stoppedBy(boxMiddle(box), new Set())).toBe(id);
    expect(level.coversAt({ x: boxMiddle(box).x, y: box.top - 4 })).toEqual([id]);
    expect(level.stoppedBy({ x: boxMiddle(box).x, y: box.top - 4 }, new Set())).toBe(id);
    expect(level.baseAt(boxMiddle(box))).toEqual(box);
    expect(level.playerBlockersNear(boxMiddle(box), 10)).toContainEqual(box);
    expect(level.blockersNear(boxMiddle(box), 10)).toEqual([box]);
    expect(level.groundClear(box, [])).toBe(false);
    level.move(id, null);
    expect(level.solidAt(boxMiddle(box))).toBe(false);
    expect(level.groundClear(box, [])).toBe(true);
    expect(level.tolls.size).toBe(0);
  });

  it("has zombies walk round it, but never shuts a way for good", () => {
    const { level, id, base } = parked();
    const across: TBox = { left: 0, top: 320, right: 640, bottom: 352 };

    level.move(id, loose(FAR));

    const way = (): number => flowDistance(level.grid("path"), computeFlowField(level.grid("path"), { x: 10, y: 15 }, undefined, Infinity, level.tolls), { x: 10, y: 6 });
    const open = way();

    level.move(id, loose(moveBox(base, off), TOLL));
    expect(way()).toBeGreaterThan(open);
    expect(way()).toBeLessThan(open + TOLL);
    // From one end of the ground to the other, there's no way round, so they come through it.
    level.move(id, loose(across, TOLL));
    expect(way()).toBe(open + TOLL);
  });

  it("has them think again about their way as it comes to rest and as it leaves, not while it moves", () => {
    const { level, id, base } = parked();

    level.move(id, loose(base));

    const { tolls } = level;
    const path = level.grid("path");

    level.move(id, loose(moveBox(base, off)));
    expect(level.tolls).toBe(tolls);
    expect(level.grid("path")).toBe(path);
    level.move(id, loose(moveBox(base, off), TOLL));
    expect(level.tolls).not.toBe(tolls);
    expect(level.tolls.size).toBeGreaterThan(0);
    level.move(id, loose(base));
    expect(level.tolls.size).toBe(0);
    expect(level.grid("path")).toBe(path);
  });
});
