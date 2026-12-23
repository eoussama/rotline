import type { TGunId, TUpgradeId } from "../src/content/weapons";
import type { TGunStats, TLoadout, TOwnedGun } from "../src/core/loadout";

import { isDefined } from "@eoussama/core";
import { describe, expect, it } from "vitest";

import { EVOLUTIONS } from "../src/content/evolutions";
import { EXPLOSIVES } from "../src/content/explosives";
import { modsFor } from "../src/content/mods";
import { TIER_POWER, tierPower } from "../src/content/tiers";
import { GUNS, upgradePrice, UPGRADES } from "../src/content/weapons";
import { fire } from "../src/core/ammo";
import { FULL_STOCK } from "../src/core/armory";
import { activeGun, canEvolve, canReroll, collectAmmo, createLoadout, evolveActiveGun, gunName, gunStats, hitDamage, isMaxed, levelOf, modActiveGun, modsEarned, newGun, otherGun, owns, previewUpgrade, ranksOf, refillAll, refillGun, refundRound, rollBench, spendExplosive, statGain, stockExplosive, swapGun, takeGun, updateActiveGun, upgradeActiveGun } from "../src/core/loadout";
import { seededRandom } from "../src/core/random";



describe("gunStats", () => {
  it("starts from the gun's base stats", () => {
    expect(gunStats("smg", []).damage).toBe(GUNS.smg.damage);
  });

  it("stacks upgrades rank by rank", () => {
    // Two ranks of damage, on a gun two levels up, which is bronze.
    expect(gunStats("pistol", ["damage", "damage"]).damage).toBeCloseTo(1.4 * TIER_POWER);
    expect(gunStats("shotgun", ["pellets"]).pellets).toBe(7);
    expect(gunStats("pistol", ["pierce"]).pierce).toBe(1);
    expect(gunStats("pistol", ["magazine"]).magazine).toBe(15);
    expect(gunStats("pistol", ["fireRate"]).fireInterval).toBeLessThan(GUNS.pistol.fireInterval);
  });

  it("grows damage steadily and shrinks times ever more slowly, never to nothing, over 50 ranks", () => {
    const fifty = (upgrade: TUpgradeId): TUpgradeId[] => Array.from<TUpgradeId>({ length: 50 }).fill(upgrade);
    // A gun that fits no parts as it climbs, so the ranks are all that count.
    const stats = gunStats("nailGun", [...fifty("damage"), ...fifty("fireRate"), ...fifty("reload"), ...fifty("accuracy")]);

    expect(stats.damage).toBeCloseTo(GUNS.nailGun.damage * (1 + 50 * UPGRADES.damage.step) * tierPower(200));
    expect(stats.fireInterval).toBeCloseTo(GUNS.nailGun.fireInterval / (1 + 50 * UPGRADES.fireRate.step));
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

  it("tells which gun a swap brings to hand, also with three carried", () => {
    const pistol = createLoadout();

    expect(otherGun(pistol)).toBeNull();

    for (const active of [0, 1, 2]) {
      const loadout: TLoadout = { ...pistol, guns: [...pistol.guns, newGun("smg"), newGun("shotgun")], active };

      expect(otherGun(loadout)?.id).toBe(activeGun(swapGun(loadout)).id);
    }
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

  it("hits harder for every tier the gun climbs, on top of its upgrades", () => {
    const at = (level: number): number => gunStats("nailGun", Array.from<TUpgradeId>({ length: level }).fill("magazine")).damage;

    expect(at(0)).toBe(GUNS.nailGun.damage);
    expect(at(1)).toBeCloseTo(GUNS.nailGun.damage * TIER_POWER);
    expect(at(4)).toBeCloseTo(at(1));
    expect(at(5)).toBeCloseTo(GUNS.nailGun.damage * TIER_POWER ** 2);
    expect(at(10)).toBeCloseTo(GUNS.nailGun.damage * TIER_POWER ** 3);
    expect(gunStats("launcher", ["magazine"]).fire.blast?.damage).toBeCloseTo((GUNS.launcher.fire.blast?.damage ?? 0) * TIER_POWER);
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
    const rolled = rollBench(gun, seededRandom(9));

    expect(rolled).toHaveLength(3);
    expect(new Set(rolled.map(pick => pick.kind === "upgrade" ? pick.id : null)).size).toBe(3);
    expect(rolled.every(pick => pick.kind === "upgrade" && GUNS.pistol.upgrades.includes(pick.id))).toBe(true);
    expect(rollBench(gun, seededRandom(9))).toEqual(rolled);
  });

  it("stops offering an upgrade once it reaches its top rank", () => {
    const pierced: TOwnedGun = { ...newGun("pistol"), upgrades: Array.from({ length: UPGRADES.pierce.cap ?? 0 }, () => "pierce" as const) };

    expect(isMaxed("pierce", UPGRADES.pierce.cap ?? 0)).toBe(true);
    expect(isMaxed("damage", 1000)).toBe(false);

    for (let seed = 0; seed < 40; seed++) {
      expect(rollBench(pierced, seededRandom(seed))).not.toContainEqual({ kind: "upgrade", id: "pierce" });
    }
  });

  it("always has three choices to offer, however high the gun levels", () => {
    let loadout = createLoadout();
    const random = seededRandom(3);

    for (let step = 0; step < 60; step++) {
      const rolled = rollBench(activeGun(loadout), random);
      const [first] = rolled;

      // The last of a gun's mods come fewer than three to a roll.
      expect(rolled.length).toBeGreaterThanOrEqual(first?.kind === "mod" ? 1 : 3);
      loadout = first?.kind === "mod" ? modActiveGun(loadout, first.id) : first?.kind === "upgrade" ? upgradeActiveGun(loadout, first.id) : loadout;
    }

    expect(levelOf(activeGun(loadout))).toBe(60);
  });

  it("rerolls only when the bench has something else to offer", () => {
    const gun = activeGun(createLoadout());
    const rolled = rollBench(gun, seededRandom(1));

    expect(canReroll(gun, rolled, FULL_STOCK)).toBe(true);
    expect(canReroll(gun, GUNS.pistol.upgrades.map(id => ({ kind: "upgrade", id })), FULL_STOCK)).toBe(false);
  });

  it("shows the stat an upgrade changes, before and after", () => {
    // The first upgrade takes a gun to bronze, which hits harder on its own.
    expect(previewUpgrade(newGun("pistol"), "damage")).toEqual({ label: "Damage", before: "1.00", after: (1.2 * TIER_POWER).toFixed(2), gain: `+${Math.round((1.2 * TIER_POWER - 1) * 100)}%` });
    expect(previewUpgrade(newGun("pistol"), "magazine")).toEqual({ label: "Magazine", before: "12", after: "15", gain: "+25%" });
    expect(previewUpgrade(newGun("shotgun"), "pellets")).toEqual({ label: "Pellets", before: "6", after: "7", gain: "+17%" });
    // An evolved gun keeps its evolution's strength on both sides.
    const evolved = { ...newGun("pistol"), mods: ["explosive" as const], evolved: true };
    const damage = previewUpgrade(evolved, "damage");

    expect(Number(damage.after)).toBeGreaterThan(Number(damage.before));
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

describe("how guns fire", () => {
  it("gives every gun a way to fire that fits its kind", () => {
    for (const gun of Object.values(GUNS)) {
      const { fire } = gun;

      expect((fire.kind !== "shell" && fire.kind !== "rocket") || isDefined(fire.blast)).toBe(true);
      expect(fire.kind !== "beam" || isDefined(fire.charge)).toBe(true);
      expect(gun.upgrades.every(upgrade => upgrade in UPGRADES)).toBe(true);
    }
  });

  it("makes a rocket hit far harder and wider than a launcher's shell, with few to carry", () => {
    const rocket = GUNS.rocketLauncher;
    const shell = GUNS.launcher;

    expect(rocket.fire.blast?.damage).toBeGreaterThan((shell.fire.blast?.damage ?? 0) * 2);
    expect(rocket.fire.blast?.radius).toBeGreaterThan(shell.fire.blast?.radius ?? 0);
    expect(rocket.magazine + rocket.maxReserve).toBeLessThan(shell.magazine + shell.maxReserve);
    expect(hitDamage(gunStats("rocketLauncher", []))).toBe(rocket.fire.blast?.damage);
  });

  it("makes the minigun fire fastest, from a belt of 200, while whoever holds it barely walks", () => {
    const { minigun, ...others } = GUNS;

    expect(minigun.magazine).toBe(200);

    for (const gun of Object.values(others).filter(({ fire }) => fire.kind === "bullet")) {
      expect(minigun.fireInterval).toBeLessThan(gun.fireInterval);
      expect(minigun.fire.spinUp).toBeGreaterThan(gun.fire.spinUp ?? 0);
      expect(minigun.fire.walkSlow).toBeLessThan(gun.fire.walkSlow ?? 1);
    }
  });

  it("grows a gun's blast, burn, bounces, spin-up and charge with their upgrades", () => {
    expect(gunStats("launcher", ["blast"]).fire.blast?.radius).toBeCloseTo((GUNS.launcher.fire.blast?.radius ?? 0) * 1.2);
    expect(gunStats("launcher", ["damage"]).fire.blast?.damage).toBeCloseTo((GUNS.launcher.fire.blast?.damage ?? 0) * 1.2 * TIER_POWER);
    expect(gunStats("flamethrower", ["burn"]).fire.burn?.seconds).toBeCloseTo((GUNS.flamethrower.fire.burn?.seconds ?? 0) * 1.3);
    expect(gunStats("nailGun", ["bounce", "bounce"]).fire.bounces).toBe((GUNS.nailGun.fire.bounces ?? 0) + 2);
    expect(gunStats("machineGun", ["spin"]).fire.spinUp).toBeLessThan(GUNS.machineGun.fire.spinUp ?? 0);
    expect(gunStats("railGun", ["charge"]).fire.charge).toBeLessThan(GUNS.railGun.fire.charge ?? 0);
  });

  it("previews the new lines' stats, and a launcher's damage by its blast", () => {
    expect(previewUpgrade(newGun("launcher"), "blast")).toEqual({ label: "Blast", before: "70", after: "84", gain: "+20%" });
    expect(previewUpgrade(newGun("launcher"), "damage").before).toBe("10.00");
    expect(previewUpgrade(newGun("nailGun"), "bounce")).toEqual({ label: "Bounces", before: "2", after: "3", gain: "+1" });
  });
});

describe("explosives", () => {
  it("starts with grenades and no sensor bombs", () => {
    expect(createLoadout().explosives).toEqual({ grenade: EXPLOSIVES.grenade.start, mine: EXPLOSIVES.mine.start });
  });

  it("spends one at a time, and refuses with none left", () => {
    const spent = spendExplosive(createLoadout(), "grenade");

    expect(spent?.explosives.grenade).toBe(EXPLOSIVES.grenade.start - 1);

    let loadout = createLoadout();

    for (let left = EXPLOSIVES.mine.start; left > 0; left--) {
      const after = spendExplosive(loadout, "mine");

      expect(after).not.toBeNull();
      loadout = after ?? loadout;
    }

    expect(loadout.explosives.mine).toBe(0);
    expect(spendExplosive(loadout, "mine")).toBeNull();
  });

  it("stocks up to the most carried, and tops both up on a full refill", () => {
    expect(stockExplosive(createLoadout(), "mine", 99).explosives.mine).toBe(EXPLOSIVES.mine.most);
    expect(refillAll(createLoadout()).explosives).toEqual({ grenade: EXPLOSIVES.grenade.most, mine: EXPLOSIVES.mine.most });
  });
});

describe("mods", () => {
  const leveled = (id: TGunId, upgrades: number): TOwnedGun => ({ ...newGun(id), upgrades: Array.from({ length: upgrades }, () => "damage" as const) });

  it("fit each gun by its kind of shot, and every one that fits changes it", () => {
    for (const id of Object.keys(GUNS) as TGunId[]) {
      const pool = modsFor(GUNS[id]);

      expect(pool.length).toBeGreaterThan(0);

      for (const mod of pool) {
        expect(gunStats(id, [], [mod])).not.toEqual(gunStats(id, []));
      }
    }
  });

  it("leave out a heavy last round for guns with too few rounds to save one", () => {
    expect(modsFor(GUNS.crossbow)).not.toContain("hammer");
    expect(modsFor(GUNS.pistol)).toContain("hammer");
  });

  it("grow with upgrades, since they change the base", () => {
    const burning = (upgrades: readonly TUpgradeId[]): number => gunStats("pistol", upgrades, ["incendiary"]).fire.burn?.perSecond ?? 0;

    expect(burning(["damage"])).toBeCloseTo(burning([]) * 1.2);
  });

  it("count as levels", () => {
    expect(levelOf({ ...newGun("pistol"), mods: ["ricochet"] })).toBe(1);
  });

  it("are earned at silver and every tier after", () => {
    expect([0, 4, 5, 9, 10, 15, 25, 40, 100].map(modsEarned)).toEqual([0, 0, 1, 1, 2, 3, 4, 5, 5]);
  });

  it("are offered when the next level earns one the gun lacks, then stat upgrades again", () => {
    const silver = leveled("pistol", 4);

    expect(rollBench(silver, seededRandom(1)).every(pick => pick.kind === "mod")).toBe(true);
    expect(rollBench({ ...silver, mods: ["ricochet"] }, seededRandom(1)).every(pick => pick.kind === "upgrade")).toBe(true);
  });

  it("are still owed to a gun that leveled past a tier without one", () => {
    expect(rollBench(leveled("rifle", 7), seededRandom(2)).every(pick => pick.kind === "mod")).toBe(true);
  });

  it("fall back to stat upgrades once every mod that fits is taken, so the bench always has a pick", () => {
    const pool = modsFor(GUNS.flamethrower);
    const picks = rollBench({ ...leveled("flamethrower", 39 - pool.length), mods: pool }, seededRandom(3));

    expect(picks.length).toBeGreaterThan(0);
    expect(picks.every(pick => pick.kind === "upgrade")).toBe(true);
  });

  it("fit the gun in hand, its ammo following", () => {
    const modded = modActiveGun(createLoadout(), "ricochet");

    expect(activeGun(modded).mods).toEqual(["ricochet"]);
    expect(gunStats("pistol", [], activeGun(modded).mods).fire.bounces).toBe(2);
  });

  it("give a round back for a kill, never past the magazine", () => {
    const loadout = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, magazine: 3 } }));

    expect(activeGun(refundRound(loadout, "pistol")).ammo.magazine).toBe(4);
    expect(activeGun(refundRound(createLoadout(), "pistol")).ammo.magazine).toBe(GUNS.pistol.magazine);
  });

  it("end a reload once the round given back fills the magazine", () => {
    const reloading = (magazine: number): TLoadout => updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, magazine, reloading: 1 } }));

    expect(activeGun(refundRound(reloading(GUNS.pistol.magazine - 1), "pistol")).ammo).toMatchObject({ magazine: GUNS.pistol.magazine, reloading: 0 });
    expect(activeGun(refundRound(reloading(2), "pistol")).ammo).toMatchObject({ magazine: 3, reloading: 1 });
  });

  it("show a bullet's damage where it hits, even with explosive tips, and a shell's where it bursts", () => {
    expect(hitDamage(gunStats("pistol", [], ["explosive"]))).toBeCloseTo(GUNS.pistol.damage * TIER_POWER);
    expect(hitDamage(gunStats("launcher", []))).toBe(GUNS.launcher.fire.blast?.damage);
  });
});

describe("evolutions", () => {
  const ready = (id: TGunId): TOwnedGun => ({ ...newGun(id), mods: [EVOLUTIONS[id].mod] });

  it("need a mod that fits the gun, and change it", () => {
    for (const id of Object.keys(GUNS) as TGunId[]) {
      expect(modsFor(GUNS[id])).toContain(EVOLUTIONS[id].mod);
      expect(gunStats(id, [], [EVOLUTIONS[id].mod], true)).not.toEqual(gunStats(id, [], [EVOLUTIONS[id].mod]));
    }
  });

  it("each have a name of their own", () => {
    const names = Object.values(EVOLUTIONS).map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);
  });

  it("turn the rocket launcher's one rocket into three, and let the minigun's bearer walk", () => {
    const evolved = (id: TGunId): TGunStats => gunStats(id, [], [EVOLUTIONS[id].mod], true);

    expect(evolved("rocketLauncher").pellets).toBe(3);
    expect(3 * hitDamage(evolved("rocketLauncher"))).toBeGreaterThan(hitDamage(gunStats("rocketLauncher", [])));
    expect(evolved("minigun").fire.walkSlow).toBe(1);
  });

  it("need both the mod on the gun and the perk, and happen once", () => {
    const perks = new Set([EVOLUTIONS.pistol.perk]);

    expect(canEvolve(ready("pistol"), perks)).toBe(true);
    expect(canEvolve(ready("pistol"), new Set())).toBe(false);
    expect(canEvolve(newGun("pistol"), perks)).toBe(false);
    expect(canEvolve({ ...ready("pistol"), evolved: true }, perks)).toBe(false);
  });

  it("are offered first at the bench once they can happen, keeping three picks", () => {
    const picks = rollBench(ready("smg"), seededRandom(4), new Set([EVOLUTIONS.smg.perk]));

    expect(picks[0]).toEqual({ kind: "evolution" });
    expect(picks).toHaveLength(3);
  });

  it("rename the gun and count as a level", () => {
    const evolved = activeGun(evolveActiveGun(modActiveGun(createLoadout(), "explosive")));

    expect(gunName(evolved)).toBe(EVOLUTIONS.pistol.name);
    expect(levelOf(evolved)).toBe(2);
  });
});

describe("statGain", () => {
  it("says a small count's change by the count, and anything else by its share", () => {
    expect(statGain(0, 1)).toBe("+1");
    expect(statGain(2, 3)).toBe("+1");
    expect(statGain(12, 15)).toBe("+25%");
    expect(statGain(1.7, 1.5)).toBe("-12%");
    expect(statGain(0, 0.5)).toBe("+0.5");
    expect(statGain(4, 4)).toBeNull();
  });
});
