import type { TOwnedGun } from "../src/core/loadout";

import { describe, expect, it } from "vitest";

import { GUNS, MAX_TIER } from "../src/content/weapons";
import { fire } from "../src/core/ammo";
import { activeGun, collectAmmo, createLoadout, gunStats, owns, refillAll, refillGun, rollUpgrades, swapGun, takeGun, tierOf, updateActiveGun, upgradeActiveGun } from "../src/core/loadout";
import { seededRandom } from "../src/core/random";



describe("gunStats", () => {
  it("starts from the gun's base stats", () => {
    expect(gunStats("smg", []).damage).toBe(GUNS.smg.damage);
  });

  it("stacks upgrades", () => {
    expect(gunStats("pistol", ["damage", "damage"]).damage).toBeCloseTo(2.25);
    expect(gunStats("shotgun", ["pellets"]).pellets).toBe(8);
    expect(gunStats("pistol", ["pierce"]).pierce).toBe(1);
    expect(gunStats("pistol", ["magazine"]).magazine).toBe(18);
    expect(gunStats("pistol", ["fireRate"]).fireInterval).toBeLessThan(GUNS.pistol.fireInterval);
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
  it("raises the tier and grows the magazine with a magazine upgrade", () => {
    const upgraded = activeGun(upgradeActiveGun(createLoadout(), "magazine"));

    expect(tierOf(upgraded)).toBe(1);
    expect(upgraded.ammo).toMatchObject({ magazineSize: 18, magazine: 18 });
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

  it("offers nothing once the gun is maxed", () => {
    let loadout = createLoadout();

    for (let tier = 0; tier < MAX_TIER; tier++) {
      loadout = upgradeActiveGun(loadout, "damage");
    }

    expect(rollUpgrades(activeGun(loadout), seededRandom(1))).toEqual([]);
  });
});
