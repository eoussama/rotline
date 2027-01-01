import type { TTilesetTile } from "../src/core/props";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { EXPLOSIVES } from "../src/content/explosives";
import { allDone, buyItem, FULL_STOCK, stockOf } from "../src/core/armory";
import { rollSupplies } from "../src/core/chest";
import { createLoadout } from "../src/core/loadout";
import { NO_PROGRESS } from "../src/core/progress";
import { propCatalog } from "../src/core/props";
import { seededRandom } from "../src/core/random";
import { createScore } from "../src/core/scoring";
import { seedOf } from "../src/core/seed";
import { stationOffer, useStation } from "../src/core/stations";
import { ringOf } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const worth = (round: number, roll = 0.5): number => rollSupplies(round, () => roll).reduce((sum, { kind, amount }) => sum + (kind === "coin" ? amount : 0), 0);

describe("what a supply chest throws out", () => {
  it("holds more points each round, up to a most", () => {
    expect(worth(1)).toBe(200);
    expect(worth(6)).toBe(450);
    expect(worth(21)).toBe(1200);
    expect(worth(80)).toBe(1200);
  });

  it("always holds ammo and one thing that heals, and now and then a free upgrade", () => {
    const random = seededRandom(7);
    const rolls = Array.from({ length: 400 }, () => rollSupplies(5, random));
    const caches = rolls.filter(drops => drops.some(({ kind }) => kind === "cache")).length;

    expect(rolls.every(drops => drops.filter(({ kind }) => kind === "ammo").length === 2)).toBe(true);
    expect(rolls.every(drops => drops.filter(({ kind }) => kind === "medkit" || kind === "syringe").length === 1)).toBe(true);
    expect(caches).toBeGreaterThan(20);
    expect(caches).toBeLessThan(70);
  });
});

describe("opening a supply chest", () => {
  it("is free, even with no points at all", () => {
    expect(stationOffer({ kind: "chest" }, createLoadout(), createScore())).toMatchObject({ action: "openChest", price: 0, blocked: null });
    expect(useStation({ kind: "chest" }, createLoadout(), createScore())).toMatchObject({ price: 0, pick: false });
  });

  it("hands over one of each explosive unlocked, never past the most carried", () => {
    const none = { ...createLoadout(), explosives: { grenade: 0, mine: 0 } };
    const open = (loadout: typeof none): typeof none["explosives"] => useStation({ kind: "chest" }, loadout, createScore())!.loadout.explosives;

    expect(open(none)).toEqual({ grenade: 1, mine: 1 });
    expect(open({ ...none, explosives: { grenade: EXPLOSIVES.grenade.most, mine: 0 } })).toEqual({ grenade: EXPLOSIVES.grenade.most, mine: 1 });
    expect(open({ ...none, pouch: { grenade: 0, mine: 0 } })).toEqual({ grenade: 0, mine: 0 });
  });
});

describe.each(["rot", "K3F9QZ", "12345"])("the supply chests of seed %s", (text) => {
  const seed = seedOf(text)!.value;
  const chests = (plan: TownPlan): number[] => Array.from({ length: 49 }, (_, index) => ({ x: (index % 7) - 3, y: Math.floor(index / 7) - 3 }))
    .flatMap(node => plan.landmarksAt(node).filter(({ kind }) => kind === "chest").map(() => ringOf(node)));

  it("stand behind the barricades, a couple of them, one near", () => {
    const some = buyItem({ ...NO_PROGRESS, bank: 1e6, done: allDone() }, ARMORY.find(({ key }) => key === "station:chest")!)!;
    const rings = chests(new TownPlan(seed, catalog, stockOf(some)));

    expect(rings).toHaveLength(2);
    expect(Math.min(...rings)).toBeGreaterThan(0);
    expect(Math.min(...rings)).toBeLessThanOrEqual(2);
  });

  it("still have a place with everything else out there too, at a crossing or inside a lot", () => {
    const plan = new TownPlan(seed, catalog, FULL_STOCK);
    const lots = Array.from({ length: 64 }, (_, index) => ({ x: (index % 8) - 4, y: Math.floor(index / 8) - 4 })).filter(block => plan.findsIn(block).some(({ kind }) => kind === "chest"));

    expect(chests(plan).length + lots.length).toBeGreaterThan(0);
  });

  it("aren't there until they're unlocked", () => {
    expect(chests(new TownPlan(seed, catalog, stockOf(NO_PROGRESS)))).toEqual([]);
  });
});
