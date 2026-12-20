import type { TUpgradeId } from "../src/content/weapons";
import type { TOwnedGun } from "../src/core/loadout";

import { describe, expect, it } from "vitest";

import { GUNS, upgradePrice, UPGRADES } from "../src/content/weapons";
import { fire } from "../src/core/ammo";
import { activeGun, collectAmmo, createLoadout, gunStats, isMaxed, levelOf, newGun, owns, previewUpgrade, ranksOf, refillAll, refillGun, rollUpgrades, swapGun, takeGun, updateActiveGun, upgradeActiveGun } from "../src/core/loadout";
import { seededRandom } from "../src/core/random";



describe("gunStats", () => {
  it("starts from the gun's base stats", () => {
    expect(gunStats("smg", []).damage).toBe(GUNS.smg.damage);
  });

  it("stacks upgrades rank by rank", () => {
    expect(gunStats("pistol", ["damage", "damage"]).damage).toBeCloseTo(1.4);
    expect(gunStats("shotgun", ["pellets"]).pellets).toBe(7);
    expect(gunStats("pistol", ["pierce"]).pierce).toBe(1);
    expect(gunStats("pistol", ["magazine"]).magazine).toBe(15);
    expect(gunStats("pistol", ["fireRate"]).fireInterval).toBeLessThan(GUNS.pistol.fireInterval);
  });

  it("grows damage steadily and shrinks times ever more slowly, never to nothing, over 50 ranks", () => {
    const fifty = (upgrade: TUpgradeId): TUpgradeId[] => Array.from<TUpgradeId>({ length: 50 }).fill(upgrade);
    const stats = gunStats("smg", [...fifty("damage"), ...fifty("fireRate"), ...fifty("reload"), ...fifty("accuracy")]);

    expect(stats.damage).toBeCloseTo(GUNS.smg.damage * (1 + 50 * UPGRADES.damage.step));
    expect(stats.fireInterval).toBeCloseTo(GUNS.smg.fireInterval / (1 + 50 * UPGRADES.fireRate.step));
    expect(stats.fireInterval).toBeGreaterThan(0);
    expect(stats.reloadTime).toBeGreaterThan(0);
    expect(stats.spread).toBeGreaterThan(0);
  });
});

describe("loadout", () => {
  it("starts with a pistol in hand and a knife", () => {
    const loadout = createLoadout();

    expect(activeGun(loadout).id).toBe("pistol");
    expect(loadout.melee).toBe("knife");
    expect(activeGun(loadout).ammo).toMatchObject({ magazine: 12, reserve: 72 });
  });

  it("puts a bought gun in the free slot and in hand", () => {
    const loadout = takeGun(createLoadout(), "smg");

    expect(loadout.guns.map(gun => gun.id)).toEqual(["pistol", "smg"]);
    expect(activeGun(loadout).id).toBe("smg");
  });

  it("replaces the gun in hand once both slots are full", () => {
    const loadout = takeGun(takeGun(createLoadout(), "smg"), "shotgun");

    expect(loadout.guns.map(gun => gun.id)).toEqual(["pistol", "shotgun"]);
    expect(owns(loadout, "smg")).toBe(false);
  });

  it("swaps between two guns, and does nothing with one", () => {
    const two = takeGun(createLoadout(), "smg");

    expect(activeGun(swapGun(two)).id).toBe("pistol");
    expect(swapGun(createLoadout())).toEqual(createLoadout());
  });

  it("refills a gun's magazine and reserve to the maximum", () => {
    const spent = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...fire(gun.ammo).ammo, reserve: 3 } }));
    const refilled = activeGun(refillGun(spent, "pistol")).ammo;

    expect(refilled).toMatchObject({ magazine: 12, reserve: GUNS.pistol.maxReserve });
  });

  it("cancels the reload of a gun put away", () => {
    const reloading = updateActiveGun(takeGun(createLoadout(), "smg"), gun => ({ ...gun, ammo: { ...gun.ammo, reloading: 1 } }));
    const swapped = swapGun(reloading);

    expect(swapped.guns[1]?.ammo.reloading).toBe(0);
    expect(activeGun(swapped).id).toBe("pistol");
  });

  it("refills every gun at once", () => {
    const empty = (gun: TOwnedGun): TOwnedGun => ({ ...gun, ammo: { ...gun.ammo, magazine: 0, reserve: 0 } });
    // Empty the SMG in hand, then swap to the pistol and empty that too.
    const spent = updateActiveGun(swapGun(updateActiveGun(takeGun(createLoadout(), "smg"), empty)), empty);
    const refilled = refillAll(spent);

    expect(refilled.guns.map(gun => gun.ammo.reserve)).toEqual([GUNS.pistol.maxReserve, GUNS.smg.maxReserve]);
  });

  it("adds a magazine of ammo to the gun in hand", () => {
    const spent = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, reserve: 0 } }));

    expect(activeGun(collectAmmo(spent, 1)).ammo.reserve).toBe(GUNS.pistol.magazine);
  });
});

describe("upgrades", () => {
  it("raises the level and grows the magazine with a magazine upgrade", () => {
    const upgraded = activeGun(upgradeActiveGun(createLoadout(), "magazine"));

    expect(levelOf(upgraded)).toBe(1);
    expect(upgraded.ammo).toMatchObject({ magazineSize: 15, magazine: 15 });
  });

  it("counts the ranks of each upgrade taken", () => {
    expect(ranksOf(["damage", "pierce", "damage"])).toMatchObject({ damage: 2, pierce: 1, reload: 0 });
  });

  it("keeps a reload in progress within a faster reload time", () => {
    const reloading = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, reloading: gun.ammo.reloadTime } }));
    const { ammo } = activeGun(upgradeActiveGun(reloading, "reload"));

    expect(ammo.reloading).toBeLessThanOrEqual(ammo.reloadTime);
  });

  it("rolls three distinct upgrades from the gun's pool, repeatably", () => {
    const gun = activeGun(createLoadout());
    const rolled = rollUpgrades(gun, seededRandom(9));

    expect(rolled).toHaveLength(3);
    expect(new Set(rolled).size).toBe(3);
    expect(rolled.every(upgrade => GUNS.pistol.upgrades.includes(upgrade))).toBe(true);
    expect(rollUpgrades(gun, seededRandom(9))).toEqual(rolled);
  });

  it("stops offering an upgrade once it reaches its top rank", () => {
    const pierced: TOwnedGun = { ...newGun("pistol"), upgrades: Array.from({ length: UPGRADES.pierce.cap ?? 0 }, () => "pierce" as const) };

    expect(isMaxed("pierce", UPGRADES.pierce.cap ?? 0)).toBe(true);
    expect(isMaxed("damage", 1000)).toBe(false);

    for (let seed = 0; seed < 40; seed++) {
      expect(rollUpgrades(pierced, seededRandom(seed))).not.toContain("pierce");
    }
  });

  it("always has three upgrades to offer, however high the gun levels", () => {
    let loadout = createLoadout();
    const random = seededRandom(3);

    for (let level = 0; level < 60; level++) {
      const rolled = rollUpgrades(activeGun(loadout), random);

      expect(rolled).toHaveLength(3);
      loadout = upgradeActiveGun(loadout, rolled[0]!);
    }

    expect(levelOf(activeGun(loadout))).toBe(60);
  });

  it("shows the stat an upgrade changes, before and after", () => {
    expect(previewUpgrade(newGun("pistol"), "damage")).toEqual({ label: "Damage", before: "1.00", after: "1.20" });
    expect(previewUpgrade(newGun("pistol"), "magazine")).toEqual({ label: "Magazine", before: "12", after: "15" });
    expect(previewUpgrade(newGun("shotgun"), "pellets")).toEqual({ label: "Pellets", before: "6", after: "7" });
  });
});

describe("upgradePrice", () => {
  it("starts at 500 and keeps rising, in steps of 50, well past level 20", () => {
    expect(upgradePrice(0)).toBe(500);

    for (let level = 1; level < 45; level++) {
      expect(upgradePrice(level)).toBeGreaterThan(upgradePrice(level - 1));
      expect(upgradePrice(level) % 50).toBe(0);
    }
  });
});
