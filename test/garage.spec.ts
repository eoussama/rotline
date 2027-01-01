import type { TGarageCar, TGaragePick } from "../src/core/garage";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { SHOCK_HULL, TUNE_IDS, TUNE_RANKS } from "../src/content/tunes";
import { VEHICLE_IDS, vehicleOf } from "../src/content/vehicles";
import { stockOf } from "../src/core/armory";
import { carGround } from "../src/core/driving";
import { addFragment, createLevel } from "../src/core/fragment";
import { garageChange, garagePicks, garagePrice, PLAIN_KIT, ramShare, rankIn, shockOf, soundKit, tunedBuild, wearShare, worked } from "../src/core/garage";
import { CELL_TILES } from "../src/core/grid";
import { NO_PROGRESS } from "../src/core/progress";
import { seedOf } from "../src/core/seed";
import { bayOf } from "../src/core/stations";
import { boxesOverlap } from "../src/core/vec";
import { Level } from "../src/systems/level";
import { streetOf } from "../src/systems/road";
import { ringOf, WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { CATALOG } from "./open-ground";



const WHOLE: TGarageCar = { id: 7, health: 48, most: 48, fuel: 1, kit: PLAIN_KIT };
const TILE = 32;
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor"];

/**
 * Has a repair station do the first thing it can for a car that's whole, over and over.
 *
 * @param times How many times
 * @returns The car, and all that was asked for it
 */
function builtUp(times: number): { readonly car: TGarageCar; readonly prices: number[] } {
  let car = WHOLE;
  const prices: number[] = [];

  for (let time = 0; time < times; time++) {
    const [pick] = garagePicks(car);

    if (pick) {
      prices.push(pick.price);
      car = { ...car, kit: worked(car.kit, pick) };
    }
  }

  return { car, prices };
}

/**
 * Checks whether a car that stands somewhere can get a good way off, by small steps and turns.
 *
 * @param from Where it stands, lying across
 * @param fits Whether it has room somewhere, pointing some way
 * @returns Whether it can
 */
function getsAway(from: TVec, fits: (at: TVec, heading: number) => boolean): boolean {
  const [step, ways, far] = [16, 16, 400];
  const seen = new Set<string>();
  const next = [{ x: 0, y: 0, way: 0 }];

  while (next.length > 0) {
    const { x, y, way } = next.pop()!;
    const key = `${x},${y},${way}`;

    if (seen.has(key) || !fits({ x: from.x + x * step, y: from.y + y * step }, (way / ways) * Math.PI * 2)) {
      continue;
    }

    if (Math.hypot(x, y) * step > far) {
      return true;
    }

    const heading = (way / ways) * Math.PI * 2;
    const [dx, dy] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];

    seen.add(key);
    next.push({ x, y, way: (way + 1) % ways }, { x, y, way: (way + ways - 1) % ways }, { x: x - dx, y: y - dy, way }, { x: x + dx, y: y + dy, way });
  }

  return false;
}

describe("what a repair station offers for a car", () => {
  it("is charged for by what the car is like as it's done, not as the cards were dealt", () => {
    const scratched: TGarageCar = { ...WHOLE, health: 47 };
    const beaten: TGarageCar = { ...scratched, health: 10 };
    const [fix] = garagePicks(scratched);

    expect(fix).toEqual({ kind: "fix", price: garagePrice("fix", scratched) });
    expect(garagePrice("fix", beaten)).toBe(garagePicks(beaten)[0]?.price);
    expect(garagePrice("fix", beaten)).toBeGreaterThan(garagePrice("fix", scratched) * 5);
  });

  it("is only what can be done: a fix for one that's worn, gas for one with room for it, and things to build in", () => {
    const kinds = (car: TGarageCar): string[] => garagePicks(car).map(({ kind }) => kind);

    expect(kinds(WHOLE)).toEqual(["tune", "tune", "tune"]);
    expect(kinds({ ...WHOLE, health: 30 })).toEqual(["fix", "tune", "tune"]);
    expect(kinds({ ...WHOLE, fuel: 0.2 })).toEqual(["fill", "tune", "tune"]);
    expect(kinds({ ...WHOLE, health: 30, fuel: 0.2 })).toEqual(["fix", "fill", "tune"]);
  });

  it("stays the same however often it's asked, till something's built in", () => {
    const [first] = garagePicks(WHOLE);

    expect(garagePicks({ ...WHOLE, health: 47.9 })).toEqual(garagePicks(WHOLE));
    expect(garagePicks({ ...WHOLE, health: 20 }).slice(1)).toEqual(garagePicks(WHOLE).slice(0, 2));
    expect(garagePicks({ ...WHOLE, kit: worked(PLAIN_KIT, first!) })).not.toEqual(garagePicks(WHOLE));
  });

  it("costs more the more there's to do, and the more was done", () => {
    const priceOf = (car: TGarageCar, kind: TGaragePick["kind"]): number => garagePicks(car).find(pick => pick.kind === kind)!.price;
    const worn = { ...WHOLE, health: 8 };
    const dry = { ...WHOLE, fuel: 0 };

    expect(priceOf(worn, "fix")).toBeGreaterThan(priceOf({ ...WHOLE, health: 30 }, "fix"));
    expect(priceOf({ ...worn, kit: worked(PLAIN_KIT, { kind: "fix", price: 0 }) }, "fix")).toBeGreaterThan(priceOf(worn, "fix"));
    expect(priceOf(dry, "fill")).toBeGreaterThan(priceOf({ ...WHOLE, fuel: 0.6 }, "fill"));
    expect(priceOf({ ...dry, kit: worked(PLAIN_KIT, { kind: "fill", price: 0 }) }, "fill")).toBeGreaterThan(priceOf(dry, "fill"));

    const { prices } = builtUp(8);

    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(new Set(prices).size).toBe(prices.length);
  });

  it("runs out once all of it is built in as far as it goes, and leaves a whole, full car nothing", () => {
    const { car, prices } = builtUp(100);

    expect(prices).toHaveLength(TUNE_IDS.length * TUNE_RANKS);
    expect(TUNE_IDS.every(id => rankIn(car.kit, id) === TUNE_RANKS)).toBe(true);
    expect(garagePicks(car)).toEqual([]);
    expect(garagePicks({ ...car, health: 1 }).map(({ kind }) => kind)).toEqual(["fix"]);
  });

  it("says what each card changes", () => {
    const { kit } = builtUp(100).car;

    expect(garageChange({ kind: "fix", price: 0 }, { ...WHOLE, health: 12 })).toMatchObject({ before: "25%", after: "100%", gain: "+75%" });
    expect(garageChange({ kind: "fill", price: 0 }, { ...WHOLE, fuel: 0.4 })).toMatchObject({ before: "40%", after: "100%", gain: "+60%" });
    expect(garageChange({ kind: "tune", id: "ram", price: 0 }, WHOLE)).toMatchObject({ before: "100%", after: "125%", gain: "+25%" });
    expect(garageChange({ kind: "tune", id: "shock", price: 0 }, WHOLE)).toMatchObject({ before: "–", after: "8 s", gain: null });
    expect(garageChange({ kind: "tune", id: "shock", price: 0 }, { ...WHOLE, kit: { ...kit, tunes: { shock: 1 } } })).toMatchObject({ before: "8 s", after: "6 s" });
  });
});

describe("a car that was worked on", () => {
  it.each(VEHICLE_IDS)("drives better in every way as a %s, but takes up no more room", (make) => {
    const { build } = vehicleOf({ make, armored: true });
    const better = tunedBuild(build, builtUp(100).car.kit);

    expect(tunedBuild(build, PLAIN_KIT)).toBe(build);
    expect(better.size).toBe(build.size);

    for (const id of ["top", "pull", "grip", "turn", "brake", "heft"] as const) {
      expect(better[id], id).toBeGreaterThan(build[id]);
    }

    expect(better.thirst).toBeLessThan(build.thirst);
    // Not so much that nothing could catch it, or hold it on a street.
    expect(better.top).toBeLessThan(build.top * 1.25);
  });

  it("wears less, and shocks what's around it more the more of that is built in", () => {
    const { kit } = builtUp(100).car;

    expect([wearShare(PLAIN_KIT), ramShare(PLAIN_KIT), shockOf(PLAIN_KIT)]).toEqual([1, 1, null]);
    expect(wearShare(kit)).toBeLessThan(1);
    expect(wearShare(kit)).toBeGreaterThan(0.5);
    expect(ramShare(kit)).toBeLessThan(1);
    expect(shockOf(kit)).toBe(SHOCK_HULL.at(-1));
  });

  it("is only ever told to be so as far as it can be", () => {
    const told = { tunes: { engine: 40, tires: -2, plating: Number.NaN, ram: 2, wings: 3 }, fixes: 1e9, fills: "2" };

    expect(soundKit(told as never)).toEqual({ tunes: { engine: TUNE_RANKS, ram: 2 }, fixes: 99, fills: 0 });
    expect(soundKit(undefined)).toEqual(PLAIN_KIT);
    expect(soundKit({ tunes: null } as never)).toEqual(PLAIN_KIT);
    expect(Object.keys(soundKit(JSON.parse("{\"tunes\":{\"__proto__\":{\"engine\":3}}}") as never).tunes)).toEqual([]);
  });
});

describe.each(SEEDS)("the repair stations in the town grown from seed %s", (text) => {
  const plan = new TownPlan(seedOf(text)!.value, CATALOG);
  const near = Array.from({ length: 13 * 13 }, (_, index) => ({ x: (index % 13) - 6, y: Math.floor(index / 13) - 6 }));
  const nodes = near.filter(node => plan.streets.land.holds(node) && plan.landmarksAt(node).some(({ kind }) => kind === "garage"));

  it("stand a few crossings out, where whoever saves up for one comes by", () => {
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.every(node => ringOf(node) >= 2)).toBe(true);
    expect(Math.min(...nodes.map(ringOf))).toBeLessThanOrEqual(3);
  });

  it("have room for any car to pull up at them, and to drive in from off down the street", () => {
    for (const node of nodes) {
      const growing = createLevel(WORLD_CELLS * CELL_TILES, WORLD_CELLS * CELL_TILES, TILE);
      const here = new TownPlan(seedOf(text)!.value, CATALOG);

      for (const piece of [...here.start(), ...here.reach(node)]) {
        addFragment(growing, piece, CATALOG);
      }

      const level = new Level(growing.level);

      // Whoever drives this far has paid their way through.
      growing.level.doors.forEach(door => level.open(door));

      const street = streetOf(level, [], false, () => []);
      const bay = bayOf(growing.level.stations.find(({ station }) => station.kind === "garage")!, TILE);

      for (const make of VEHICLE_IDS) {
        const { build: { size } } = vehicleOf({ make, armored: true });
        const fits = (at: TVec, heading: number): boolean => !carGround({ at, heading }, size).some(box => street.around(box, []).blocks.some(block => boxesOverlap(block, box)));

        expect(fits(bay, 0), `${make} at ${node.x}, ${node.y}`).toBe(true);
        expect(getsAway(bay, fits), `${make} from ${node.x}, ${node.y}`).toBe(true);
      }
    }
  });

  it("aren't there for those who haven't got them in stock", () => {
    const without = new TownPlan(seedOf(text)!.value, CATALOG, stockOf(NO_PROGRESS));

    expect(near.every(node => !without.streets.land.holds(node) || without.landmarksAt(node).every(({ kind }) => kind !== "garage"))).toBe(true);
  });
});
