import type { modActiveGun } from "../src/core/loadout";

import type { TTilesetTile } from "../src/core/props";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { ARMORY } from "../src/content/armory";
import { COMPANIONS } from "../src/content/companions";
import { DEFENSES } from "../src/content/defenses";
import { EXPLOSIVES } from "../src/content/explosives";
import { modsFor } from "../src/content/mods";
import { PERKS, TRAP_PERKS } from "../src/content/perks";
import { SURVIVORS } from "../src/content/survivors";
import { TRAPS } from "../src/content/traps";
import { GUNS, MELEE } from "../src/content/weapons";
import { buyItem, fillIn, freshFirst, FULL_STOCK, inStock, isFresh, neededFor, nextItem, stockOf, unlockedOf } from "../src/core/armory";
import { DAILY_BONUS, dailySeed, dayOf } from "../src/core/daily";
import { createLoadout, newGun, refillAll, rollBench, stockExplosive, upgradeActiveGun } from "../src/core/loadout";
import { bankRun, NO_PROGRESS, readProgress } from "../src/core/progress";
import { propCatalog } from "../src/core/props";
import { seededRandom } from "../src/core/random";
import { seedOf } from "../src/core/seed";
import { ringOf } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { startFragment } from "../src/world/start";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);

describe("the bank", () => {
  it("keeps what each run earned, for good, and counts it toward the survivor's rank", () => {
    const first = bankRun(NO_PROGRESS, 5000.4, "sam", null);
    const second = bankRun(first.progress, 4000, "sam", null);

    expect(first).toMatchObject({ points: 5000, bonus: false, rank: null });
    expect(second.progress).toMatchObject({ bank: 9000, mastery: { sam: 9000 } });
    expect(second.rank).toBe(2);
    expect(bankRun(NO_PROGRESS, -5, "lis", null).points).toBe(0);
  });

  it("doubles the first daily run of a day, and banks nothing for the rest, without ranking up twice as fast", () => {
    const first = bankRun(NO_PROGRESS, 1000, "sam", "2026-12-22");
    const again = bankRun(first.progress, 1000, "sam", "2026-12-22");

    expect(first).toMatchObject({ points: 1000 * DAILY_BONUS, bonus: true });
    expect(first.progress.mastery.sam).toBe(1000);
    expect(again).toMatchObject({ points: 0, bonus: false });
    expect(again.progress).toMatchObject({ bank: 2000, mastery: { sam: 2000 } });
    expect(bankRun(again.progress, 1000, "sam", "2026-12-23").bonus).toBe(true);
  });

  it("leaves the progress before it as it was, so a run saved midway is banked whole at its end, once", () => {
    const midway = bankRun(NO_PROGRESS, 1000, "sam", "2026-12-22");
    const end = bankRun(NO_PROGRESS, 3000, "sam", "2026-12-22");

    expect(midway.progress).toMatchObject({ bank: 1000 * DAILY_BONUS, daily: "2026-12-22" });
    expect(end.progress).toMatchObject({ bank: 3000 * DAILY_BONUS, mastery: { sam: 3000 } });
  });

  it("keeps what was just unlocked new past a daily run, which has everything anyway", () => {
    const fresh = { ...NO_PROGRESS, bought: ["gun:sniper" as const], fresh: ["gun:sniper" as const] };

    expect(bankRun(fresh, 1000, "sam", "2026-12-22").progress.fresh).toEqual(["gun:sniper"]);
    expect(bankRun(fresh, 1000, "sam", null).progress.fresh).toEqual([]);
  });

  it("credits runs from before there was a bank, only so much", () => {
    const record = { score: 9000, round: 5, kills: 40, seconds: 300, survivor: "sam", mode: "survival", seed: "ROT", at: 0 };

    expect(readProgress({ milestones: [], records: [record] })).toMatchObject({ bank: 9000, mastery: { sam: 9000 } });
    expect(readProgress({ milestones: [], records: Array.from({ length: 9 }).fill(record) }).bank).toBe(25_000);
    expect(readProgress({ milestones: [], records: [record], bank: 40 }).bank).toBe(40);
  });
});

describe("the daily run", () => {
  it("gives everyone the same town for a day, and another the next", () => {
    const day = dayOf(Date.UTC(2026, 11, 22, 23, 59));

    expect(day).toBe("2026-12-22");
    expect(seedOf(dailySeed(day))).not.toBeNull();
    expect(seedOf(dailySeed(day))!.value).not.toBe(seedOf(dailySeed("2026-12-23"))!.value);
  });
});

describe("the armory", () => {
  const rich = { ...NO_PROGRESS, bank: 10_000_000 };
  const having = (...keys: readonly string[]): typeof rich => keys.reduce((progress, key) => buyItem(progress, ARMORY.find(item => item.key === key)!)!, rich);

  it("leaves a new player only Sam, the pistol and the knife", () => {
    const stock = stockOf(NO_PROGRESS);
    const open = (kind: Parameters<typeof inStock>[1], ids: object): string[] => Object.keys(ids).filter(id => inStock(stock, kind, id));

    expect(open("survivor", SURVIVORS)).toEqual(["sam"]);
    expect(open("gun", GUNS)).toEqual(["pistol"]);
    expect(open("melee", MELEE)).toEqual(["knife"]);
    expect(open("perk", PERKS)).toEqual([]);
    expect(open("defense", DEFENSES)).toEqual([]);
    expect(open("explosive", EXPLOSIVES)).toEqual([]);
    expect(open("trap", TRAPS)).toEqual([]);
    expect(open("station", { bench: null, chest: null })).toEqual([]);
    expect(open("companion", COMPANIONS)).toEqual([]);
    expect(modsFor(GUNS.pistol).filter(mod => inStock(stock, "mod", mod))).toEqual([]);
  });

  it("unlocks what a survivor starts with along with them, and what makes that better", () => {
    const rook = having("survivor:rook");

    expect([...unlockedOf(rook)].sort()).toEqual(["defense:spikes", "gun:burstRifle", "perk:razorWire", "survivor:rook"]);
    expect(buyItem(rook, ARMORY.find(item => item.key === "gun:burstRifle")!)).toBeNull();
    expect(inStock(stockOf(rook), "perk", "razorWire")).toBe(true);
  });

  it("puts something unlocked in a locked thing's place, each once, the newest first", () => {
    const stock = stockOf({ ...having("gun:revolver", "gun:rifle", "gun:launcher"), fresh: ["gun:launcher"] });

    expect(fillIn(stock, "gun", ["smg", "shotgun", "rifle"], ["smg", "revolver", "rifle", "launcher"])).toEqual(["launcher", "revolver", "rifle"]);
    expect(fillIn(stockOf(NO_PROGRESS), "gun", ["smg", "shotgun"], ["revolver"])).toEqual([null, null]);
    expect(fillIn(FULL_STOCK, "gun", ["smg", "shotgun"], ["revolver"])).toEqual(["smg", "shotgun"]);
  });

  it("sells each thing once, to those who can pay", () => {
    const item = ARMORY[0]!;
    const bought = buyItem(rich, item)!;

    expect(buyItem({ ...NO_PROGRESS, bank: item.price - 1 }, item)).toBeNull();
    expect(bought).toMatchObject({ bank: rich.bank - item.price, bought: [item.key], fresh: [item.key] });
    expect(buyItem(bought, item)).toBeNull();
  });

  it("points past what the bank covers already, to what comes next", () => {
    const next = nextItem({ ...NO_PROGRESS, bank: 1600 }, 1600);

    expect(next?.price).toBe(Math.min(...ARMORY.filter(item => item.needs === null && item.price > 1600).map(item => item.price)));
    expect(nextItem(NO_PROGRESS, Infinity)).toBeNull();
  });

  it("points at the cheapest thing left, until there's nothing", () => {
    // What came along with something else is unlocked already.
    const all = ARMORY.reduce((progress, item) => buyItem(progress, item) ?? progress, rich);

    expect(nextItem(NO_PROGRESS)!.price).toBe(Math.min(...ARMORY.map(item => item.price)));
    expect(ARMORY.filter(item => !unlockedOf(all).has(item.key))).toEqual([]);
    expect(nextItem(all)).toBeNull();
    expect(stockOf(all).locked.size).toBe(0);
  });

  it("sells mods only once there's a bench to fit them at", () => {
    const frost = ARMORY.find(item => item.key === "mod:frost")!;
    const bench = having("station:bench");

    expect(buyItem(rich, frost)).toBeNull();
    expect(neededFor(unlockedOf(rich), frost)!.key).toBe("station:bench");
    expect(buyItem(bench, frost)!.bought).toEqual(["station:bench", "mod:frost"]);
    expect(neededFor(unlockedOf(bench), frost)).toBeNull();
  });

  it("starts a run with only the explosives unlocked, and never gives any of the others", () => {
    const none = createLoadout(stockOf(NO_PROGRESS));
    const grenades = createLoadout(stockOf(having("explosive:grenade")));

    expect(none.explosives).toEqual({ grenade: 0, mine: 0 });
    expect(stockExplosive(none, "grenade", 2).explosives.grenade).toBe(0);
    expect(refillAll(none).explosives).toEqual({ grenade: 0, mine: 0 });
    expect(grenades.explosives).toEqual({ grenade: EXPLOSIVES.grenade.start, mine: 0 });
    expect(refillAll(grenades).explosives).toEqual({ grenade: EXPLOSIVES.grenade.most, mine: 0 });
  });

  it("lays only the street traps unlocked, one just unlocked by the start", () => {
    const laid = (progress: typeof rich): string[] => {
      const plan = new TownPlan(seedOf("rot")!.value, catalog, stockOf(progress));

      return [...plan.start(), ...[1, 2, 3, 4].flatMap(ring => [plan.reach({ x: ring, y: 0 }), plan.reach({ x: 0, y: ring }), plan.reach({ x: -ring, y: ring })].flat())].flatMap(({ traps }) => traps.map(({ kind }) => kind));
    };

    expect(laid(NO_PROGRESS)).toEqual([]);
    expect(new Set(laid(having("trap:frost")))).toEqual(new Set(["frost"]));
    expect(laid(having("trap:frost")).length).toBeGreaterThan(0);
  });

  it("keeps the perk that improves a defense back until that defense is unlocked", () => {
    const locked = stockOf(NO_PROGRESS);

    expect(inStock(locked, "defense", "tesla")).toBe(false);
    expect(inStock(locked, "perk", TRAP_PERKS.tesla)).toBe(false);

    const open = stockOf(buyItem(rich, ARMORY.find(item => item.key === "defense:tesla")!)!);

    expect(inStock(open, "defense", "tesla")).toBe(true);
    expect(inStock(open, "perk", TRAP_PERKS.tesla)).toBe(true);
    expect(inStock(open, "perk", TRAP_PERKS.turret)).toBe(false);
    expect(isFresh(open, "defense", "tesla")).toBe(true);
    expect(freshFirst(open, "defense", ["spikes", "tesla"])).toEqual(["tesla", "spikes"]);
  });

  it("builds towns without what's locked, and puts what was just bought within reach", () => {
    const seed = seedOf("rot")!.value;
    const around = (reach: number): { x: number; y: number }[] => Array.from({ length: (reach * 2 + 1) ** 2 }, (_, index) => ({ x: (index % (reach * 2 + 1)) - reach, y: Math.floor(index / (reach * 2 + 1)) - reach }));
    const shown = (stock: ReturnType<typeof stockOf>): { key: string; ring: number }[] => {
      const plan = new TownPlan(seed, catalog, stock);

      return around(6).flatMap(node => plan.landmarksAt(node).flatMap(landmark => (landmark.kind === "perk" ? [{ key: `perk:${landmark.perk}`, ring: ringOf(node) }] : landmark.kind === "defense" ? [{ key: `defense:${landmark.defense}`, ring: ringOf(node) }] : [])));
    };
    const locked = stockOf(NO_PROGRESS);

    expect(shown(locked).filter(({ key }) => locked.locked.has(key))).toEqual([]);

    const bought = ["perk:luckyCharm", "defense:mortar"].reduce((progress, key) => buyItem(progress, ARMORY.find(item => item.key === key)!)!, rich);
    const rings = shown(stockOf(bought));

    for (const key of ["perk:luckyCharm", "defense:mortar"]) {
      expect(Math.min(...rings.filter(found => found.key === key).map(found => found.ring))).toBeLessThanOrEqual(4);
    }
  });

  it("sells a new player only the pistol's ammo, and nothing that's still locked to anyone", () => {
    const sold = (progress: typeof rich): { stations: string[]; perks: string[]; boxes: number } => {
      const plan = new TownPlan(seedOf("rot")!.value, catalog, stockOf(progress));
      const fragments = [...plan.start(), ...[1, 2, 3, 4].flatMap(ring => [plan.reach({ x: ring, y: 0 }), plan.reach({ x: 0, y: ring }), plan.reach({ x: -ring, y: ring })].flat())];

      return {
        stations: [...new Set(fragments.flatMap(({ stations }) => stations.map(({ station }) => (station.kind === "gun" ? `gun:${station.gun}` : station.kind === "melee" ? `melee:${station.melee}` : station.kind === "defense" ? `defense:${station.defense}` : station.kind === "explosive" ? `explosive:${station.explosive}` : station.kind))))].sort(),
        perks: fragments.flatMap(({ perks }) => perks.map(({ perk }) => perk)),
        boxes: fragments.flatMap(({ boxes }) => boxes).length,
      };
    };

    expect(sold(NO_PROGRESS)).toEqual({ stations: ["gun:pistol"], perks: [], boxes: 0 });
    expect(sold(having("station:bench", "explosive:mine")).stations).toEqual(["bench", "explosive:mine", "gun:pistol"]);

    const some = sold(having("gun:revolver", "melee:sledge", "perk:bloodthirst"));

    expect(some.stations).toEqual(["gun:pistol", "gun:revolver", "melee:sledge"]);
    expect(new Set(some.perks)).toEqual(new Set(["bloodthirst"]));
    expect(some.boxes).toBeGreaterThan(0);
  });

  it("hangs a weapon just unlocked by the start, in the place of a locked one", () => {
    const stations = startFragment(1, catalog, stockOf(having("gun:machineGun", "melee:sledge"))).stations.map(({ station }) => station);

    expect(stations).toContainEqual({ kind: "gun", gun: "machineGun" });
    expect(stations).toContainEqual({ kind: "melee", melee: "sledge" });
    expect(stations.filter(station => station.kind === "gun" || station.kind === "melee")).toHaveLength(3);
  });

  it("deals stat upgrades beside a mod with too few unlocked to choose from", () => {
    const gun = Array.from({ length: 4 }).reduce(loadout => upgradeActiveGun(loadout as Parameters<typeof upgradeActiveGun>[0], "damage"), { guns: [newGun("pistol")], active: 0, slots: 2 }) as Parameters<typeof upgradeActiveGun>[0];
    const picks = rollBench(gun.guns[0], seededRandom(1), new Set(), { ...stockOf(having("station:bench", "mod:frost")), fresh: [] });

    expect(picks.map(pick => pick.kind)).toEqual(["mod", "upgrade", "upgrade"]);
    expect(rollBench(gun.guns[0], seededRandom(1), new Set(), stockOf(NO_PROGRESS)).map(pick => pick.kind)).toEqual(["upgrade", "upgrade", "upgrade"]);
  });

  it("offers a mod just bought first at the bench", () => {
    const stock = stockOf(having("station:bench", "mod:midas"));
    // Silver is the first tier to earn a mod.
    const gun = Array.from({ length: 4 }).reduce(loadout => upgradeActiveGun(loadout as Parameters<typeof upgradeActiveGun>[0], "damage"), { guns: [newGun("pistol")], active: 0, slots: 2 }) as Parameters<typeof modActiveGun>[0];

    for (let seed = 0; seed < 10; seed++) {
      const picks = rollBench(gun.guns[0], seededRandom(seed), new Set(), stock);

      expect(picks[0]).toEqual({ kind: "mod", id: "midas" });
      expect(picks).not.toContainEqual({ kind: "mod", id: "executioner" });
    }
  });

  it("rolls another card at the bench when asked again, even with every card shown just bought", () => {
    const stock = stockOf(having("station:bench", "mod:midas", "mod:executioner"));
    const gun = Array.from({ length: 4 }).reduce(loadout => upgradeActiveGun(loadout as Parameters<typeof upgradeActiveGun>[0], "damage"), { guns: [newGun("pistol")], active: 0, slots: 2 }) as Parameters<typeof upgradeActiveGun>[0];

    for (let seed = 0; seed < 20; seed++) {
      const random = seededRandom(seed);
      const shown = rollBench(gun.guns[0], random, new Set(), stock);
      const again = rollBench(gun.guns[0], random, new Set(), stock, shown);
      const known = shown.map(pick => JSON.stringify(pick));

      expect(again).toHaveLength(shown.length);
      expect(new Set(again.map(pick => JSON.stringify(pick))).size).toBe(again.length);
      expect(again.some(pick => !known.includes(JSON.stringify(pick)))).toBe(true);
    }
  });
});
