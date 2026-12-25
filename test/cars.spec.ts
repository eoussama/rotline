import type { TNullable } from "@eoussama/core";
import type { TVehicle } from "../src/content/vehicles";
import type { TBox } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, vehicleOf, VEHICLES } from "../src/content/vehicles";
import { carTrouble } from "../src/core/cars";
import { carGround, onCar } from "../src/core/driving";
import { baseSize, imageForBase, propBase } from "../src/core/props";
import { traceBeam } from "../src/core/shot";
import { boxAroundAll, boxMiddle } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { hoodOf } from "../src/world/burning";
import { turned } from "../src/world/car-room";
import { ARMORED, CAR_HEADINGS, CAR_PROPS, CARS, LEFT_FACING, turnedAbout, waysOf } from "../src/world/cars";
import { CATALOG, openGround } from "./open-ground";



const RULES = { smokes: 0.6, burns: 0.3 };
const SQUARE = [CARS, ARMORED].flatMap(({ down, across }) => [...down, ...across]);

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

  it("take every shot that stops at them, from any side and wherever they're parked", () => {
    for (const kind of CAR_PROPS.values()) {
      const { prop, faces } = kind;
      const { length } = vehicleOf(kind).build.size;

      for (const [left, top] of [[8, 8], [8.15, 8.55], [8.6, 8.4], [8.85, 8.7]] as const) {
        const image = imageForBase(CATALOG.get(prop)!, left, top);
        const middle = boxMiddle(propBase(CATALOG.get(prop)!, image)!);
        const { level, added: [car] } = openGround([{ name: prop, image, askew: turned(kind, middle, 0) }]);

        for (let share = -0.45; share < 0.5; share += 0.05) {
          const at = onCar({ at: { x: middle.x * 32, y: middle.y * 32 }, heading: faces }, { x: share * length, y: 0 });

          for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
            const from = { x: x === 0 ? at.x : at.x - x * 200, y: y === 0 ? at.y : at.y - y * 200 };
            const { stop } = traceBeam(from, { x, y }, 400, 6, () => [], point => level.solidToShots(point) || level.coversAt(point).length > 0);

            expect(stop && level.stoppedBy(stop, new Set()), `${prop} at ${left}, ${top} from ${x}, ${y}`).toBe(car!.id);
          }
        }
      }
    }
  });

  it("take no shot a wall stops, nor one the car before them does", () => {
    const pickup = CATALOG.get("car-pickup-1")!;
    const { level, added: [behind, before] } = openGround([8, 10.5].map(top => ({ name: pickup.name, image: imageForBase(pickup, 8, top) })));
    const stoppedAt = (x: number, y: number): TNullable<number> => level.stoppedBy({ x: x * 32, y: y * 32 }, new Set());

    expect(stoppedAt(2.5, 2.5)).toBeNull();
    expect(stoppedAt(5, 5)).toBeNull();
    expect(stoppedAt(10, before!.base!.bottom - 0.03)).toBe(before!.id);
    expect(stoppedAt(10, behind!.base!.bottom - 0.03)).toBe(behind!.id);
  });

  it("take a shot stopped where they're drawn, and not what it flew past, however tall", () => {
    const [building, pickup] = [CATALOG.get("factory-a")!, CATALOG.get("car-pickup-1")!];
    const front = imageForBase(building, 8, 14);
    const { level, added: [tall, car] } = openGround([{ name: building.name, image: front }, { name: pickup.name, image: imageForBase(pickup, 9, 12) }]);
    // Just above the car's base: over what it hides, and over what the building hides too.
    const at = { x: 10 * 32, y: (car!.base!.top - 0.1) * 32 };
    const covers = level.coversAt(at);

    expect(covers).toHaveLength(2);
    expect(level.stoppedBy(at, new Set())).toBe(tall!.id);
    expect(level.stoppedBy(at, new Set([tall!.id]))).toBe(car!.id);
    expect(level.stoppedBy(at, new Set(covers))).toBeNull();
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

  it("take more and hit harder in armor, but go slower and are slower to start, turn and stop", () => {
    for (const make of VEHICLE_IDS) {
      const [plain, armored] = [false, true].map(so => vehicleOf({ make, armored: so })) as [TVehicle, TVehicle];

      expect(armored.health).toBeGreaterThan(plain.health * 1.5);
      expect(armored.build.heft).toBeGreaterThan(plain.build.heft);

      for (const part of ["top", "pull", "brake", "turn"] as const) {
        expect(armored.build[part], part).toBeLessThan(plain.build[part]);
        expect(armored.build[part], part).toBeGreaterThan(plain.build[part] * 0.7);
      }
    }
  });

  it("take up as much ground pointing any way as they do where they're parked", () => {
    for (const { make, armored, prop, faces } of SQUARE) {
      const { width, depth } = baseSize(CATALOG.get(prop)!);
      const [{ left, top, right, bottom }] = carGround({ at: { x: 0, y: 0 }, heading: faces }, vehicleOf({ make, armored }).build.size) as [TBox];

      expect(Math.abs(right - left - width * SETTINGS.tileSize), prop).toBeLessThan(2);
      expect(Math.abs(bottom - top - depth * SETTINGS.tileSize), prop).toBeLessThan(2);
    }
  });

  it("each leave a wreck that stands where they did", () => {
    expect(SQUARE.length).toBe(12);

    for (const { prop, burnt } of SQUARE) {
      const [whole, wreck] = [CATALOG.get(prop)!, CATALOG.get(burnt)!];

      expect(wreck, burnt).toBeDefined();
      // It takes over the whole one's place, so it can't be drawn any larger or off to a side.
      expect(Math.abs(wreck.width - whole.width), burnt).toBeLessThanOrEqual(2);
      expect(Math.abs(wreck.height - whole.height), burnt).toBeLessThanOrEqual(2);
    }
  });

  it("are drawn every other way they're left in town, just as they are once they're driven", () => {
    expect(CAR_PROPS.size).toBe(12 + 6 * LEFT_FACING.length);

    for (const { model, prop, faces, armored, make } of CAR_PROPS.values()) {
      const step = faces / (Math.PI * 2 / CAR_HEADINGS);
      const { width, depth } = baseSize(CATALOG.get(prop)!);
      const whole = boxAroundAll(carGround({ at: { x: 0, y: 0 }, heading: faces }, vehicleOf({ make, armored }).build.size));

      expect(step).toBeCloseTo(Math.round(step));
      expect(waysOf(model).length).toBe(2 + LEFT_FACING.length);
      // The ground it's drawn on is what it stands on.
      expect(Math.abs(whole.right - whole.left - width * SETTINGS.tileSize), prop).toBeLessThan(12);
      expect(Math.abs(whole.bottom - whole.top - depth * SETTINGS.tileSize), prop).toBeLessThan(12);
    }

    for (const car of SQUARE) {
      expect(Math.cos(turnedAbout(car)!.faces - car.faces)).toBeCloseTo(-1);
    }
  });

  it("burn at their hood, over their own base", () => {
    for (const { prop, lies } of SQUARE) {
      const spec = CATALOG.get(prop)!;
      const base = propBase(spec, { left: 0, top: 0, right: spec.width / 64, bottom: spec.height / 64 })!;
      const { x, y, up } = hoodOf(lies, base);

      expect(x > base.left && x < base.right && y > base.top && y < base.bottom, prop).toBe(true);
      expect(up).toBeGreaterThan(0);
    }
  });
});
