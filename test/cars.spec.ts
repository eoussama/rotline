import type { TTilesetTile } from "../src/core/props";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { VEHICLES } from "../src/content/vehicles";
import { carTrouble, leapHeight } from "../src/core/cars";
import { propBase, propCatalog } from "../src/core/props";
import { SETTINGS } from "../src/settings";
import { hoodOf } from "../src/world/burning";
import { CAR_PROPS } from "../src/world/cars";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const RULES = { smokes: 0.6, burns: 0.3 };

describe("cars", () => {
  it("smoke, then burn, the less they have left", () => {
    expect(carTrouble(100, 100, false, RULES)).toBe("none");
    expect(carTrouble(61, 100, false, RULES)).toBe("none");
    expect(carTrouble(60, 100, false, RULES)).toBe("smoke");
    expect(carTrouble(31, 100, false, RULES)).toBe("smoke");
    expect(carTrouble(30, 100, false, RULES)).toBe("fire");
    expect(carTrouble(0, 100, false, RULES)).toBe("fire");
  });

  it("only smoke in the rain, however little they have left", () => {
    expect(carTrouble(100, 100, true, RULES)).toBe("none");
    expect(carTrouble(30, 100, true, RULES)).toBe("smoke");
    expect(carTrouble(0, 100, true, RULES)).toBe("smoke");
  });

  it("leap up as they blow up, and come back down where they stood", () => {
    const leap = { height: 16, seconds: 0.4 };

    expect(leapHeight(0.4, leap)).toBe(0);
    expect(leapHeight(0.2, leap)).toBe(16);
    expect(leapHeight(0, leap)).toBe(0);
    // Neither before nor after is it in the air, nor under the ground.
    expect(leapHeight(3, leap)).toBe(0);
    expect(leapHeight(-1, leap)).toBe(0);
  });

  it("smoke before they burn, and leave time to get clear", () => {
    const { smokes, burns, fuse } = SETTINGS.cars;

    expect(smokes).toBeLessThan(1);
    expect(burns).toBeLessThan(smokes);
    expect(burns).toBeGreaterThan(0);
    expect(fuse).toBeGreaterThanOrEqual(3);
  });

  it("take more, and go up bigger, the bigger they are", () => {
    const { sports, pickup, truck } = VEHICLES;

    expect([sports, pickup, truck].map(({ health }) => health)).toEqual([sports, pickup, truck].map(({ health }) => health).sort((a, b) => a - b));
    expect([sports, pickup, truck].map(({ blast }) => blast.radius)).toEqual([sports, pickup, truck].map(({ blast }) => blast.radius).sort((a, b) => a - b));
  });

  it("each leave a wreck that stands where they did", () => {
    expect(CAR_PROPS.size).toBe(12);

    for (const { prop, burnt } of CAR_PROPS.values()) {
      const [whole, wreck] = [catalog.get(prop)!, catalog.get(burnt)!];

      expect(wreck, burnt).toBeDefined();
      // It takes over the whole one's place, so it can't be drawn any larger or off to a side.
      expect(Math.abs(wreck.width - whole.width), burnt).toBeLessThanOrEqual(2);
      expect(Math.abs(wreck.height - whole.height), burnt).toBeLessThanOrEqual(2);
    }
  });

  it("burn at their hood, over their own base", () => {
    for (const { prop, lies } of CAR_PROPS.values()) {
      const spec = catalog.get(prop)!;
      const base = propBase(spec, { left: 0, top: 0, right: spec.width / 64, bottom: spec.height / 64 })!;
      const { x, y, up } = hoodOf(lies, base);

      expect(x > base.left && x < base.right && y > base.top && y < base.bottom, prop).toBe(true);
      expect(up).toBeGreaterThan(0);
    }
  });
});
