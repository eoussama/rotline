import type { TNonEmptyArray } from "@eoussama/core";
import type { TGunId, TGunSpec, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TAmmo } from "./ammo";
import type { TRandom } from "./random";

import { GUNS, UPGRADES } from "../content/weapons";
import { addAmmo, createAmmo } from "./ammo";
import { pickDistinct } from "./random";



/**
 * A gun's stats after its upgrades.
 */
export type TGunStats = Omit<TGunSpec, "upgrades" | "price" | "ammoPrice" | "scoreGate">;

/**
 * A gun the player carries.
 */
export interface TOwnedGun {
  readonly id: TGunId;
  readonly upgrades: readonly TUpgradeId[];
  readonly ammo: TAmmo;
}

/**
 * What the player carries: one or two guns, one of them in hand, and a melee weapon.
 */
export interface TLoadout {
  readonly guns: TNonEmptyArray<TOwnedGun>;
  /** The index of the gun in hand */
  readonly active: number;
  readonly melee: TMeleeId;
  /** The most guns carried at once */
  readonly slots: number;
}

/**
 * The most guns carried at once, before any perk adds a slot.
 */
export const GUN_SLOTS = 2;

/**
 * How many upgrades the bench offers to pick from.
 */
export const UPGRADE_CHOICES = 3;

/**
 * Counts how many ranks of each upgrade a gun has taken.
 *
 * @param upgrades Its upgrades, in the order they were picked
 * @returns The ranks
 */
export function ranksOf(upgrades: readonly TUpgradeId[]): Readonly<Record<TUpgradeId, number>> {
  const ranks: Record<TUpgradeId, number> = { damage: 0, fireRate: 0, magazine: 0, reload: 0, pierce: 0, accuracy: 0, pellets: 0, knockback: 0 };

  for (const upgrade of upgrades) {
    ranks[upgrade]++;
  }

  return ranks;
}

/**
 * Applies a gun's upgrades to its base stats, rank by rank: damage, the magazine and knockback
 * grow by a share of the base each, while fire rate, reload and accuracy speed up by a share of
 * the base rate, so times and spread shrink ever more slowly and never reach nothing.
 *
 * @param id The gun
 * @param upgrades Its upgrades, in the order they were picked
 * @returns The upgraded stats
 */
export function gunStats(id: TGunId, upgrades: readonly TUpgradeId[]): TGunStats {
  const { upgrades: _pool, price: _price, ammoPrice: _ammoPrice, scoreGate: _gate, ...base } = GUNS[id];
  const ranks = ranksOf(upgrades);
  const grown = (upgrade: TUpgradeId): number => 1 + UPGRADES[upgrade].step * ranks[upgrade];

  return {
    ...base,
    damage: base.damage * grown("damage"),
    fireInterval: base.fireInterval / grown("fireRate"),
    magazine: Math.round(base.magazine * grown("magazine")),
    reserve: Math.round(base.reserve * grown("magazine")),
    maxReserve: Math.round(base.maxReserve * grown("magazine")),
    reloadTime: base.reloadTime / grown("reload"),
    pierce: base.pierce + ranks.pierce * UPGRADES.pierce.step,
    spread: base.spread / grown("accuracy"),
    recoil: base.recoil / grown("accuracy"),
    maxRecoil: base.maxRecoil / grown("accuracy"),
    pellets: base.pellets + ranks.pellets * UPGRADES.pellets.step,
    knockback: base.knockback * grown("knockback"),
  };
}

/**
 * Creates a freshly bought gun: full magazine and its starting reserve.
 *
 * @param id The gun
 * @returns The gun
 */
export function newGun(id: TGunId): TOwnedGun {
  const stats = gunStats(id, []);

  return { id, upgrades: [], ammo: createAmmo(stats.magazine, stats.reserve, stats.maxReserve, stats.reloadTime) };
}

/**
 * The loadout a run starts with: a pistol and a knife.
 *
 * @returns The loadout
 */
export function createLoadout(): TLoadout {
  return { guns: [newGun("pistol")], active: 0, melee: "knife", slots: GUN_SLOTS };
}

/**
 * Gets the gun in hand.
 *
 * @param loadout The loadout
 * @returns The gun
 */
export function activeGun(loadout: TLoadout): TOwnedGun {
  return loadout.guns[loadout.active] ?? loadout.guns[0];
}

/**
 * Checks whether the loadout carries a gun.
 *
 * @param loadout The loadout
 * @param id The gun
 * @returns Whether it is carried
 */
export function owns(loadout: TLoadout, id: TGunId): boolean {
  return loadout.guns.some(gun => gun.id === id);
}

/**
 * Replaces the gun in hand with an updated copy.
 *
 * @param loadout The loadout
 * @param update Returns the updated gun
 * @returns The new loadout
 */
export function updateActiveGun(loadout: TLoadout, update: (gun: TOwnedGun) => TOwnedGun): TLoadout {
  const guns = loadout.guns.map((gun, index) => (index === loadout.active ? update(gun) : gun)) as TNonEmptyArray<TOwnedGun>;

  return { ...loadout, guns };
}

/**
 * Switches to the other gun, if two are carried. Putting a gun away cancels its reload.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function swapGun(loadout: TLoadout): TLoadout {
  if (loadout.guns.length < 2) {
    return loadout;
  }

  const holstered = updateActiveGun(loadout, gun => ({ ...gun, ammo: { ...gun.ammo, reloading: 0 } }));

  return { ...holstered, active: (loadout.active + 1) % loadout.guns.length };
}

/**
 * Adds magazines of ammo to the gun in hand, sized to its magazine.
 *
 * @param loadout The loadout
 * @param magazines How many magazines
 * @returns The new loadout
 */
export function collectAmmo(loadout: TLoadout, magazines: number): TLoadout {
  return updateActiveGun(loadout, gun => ({ ...gun, ammo: addAmmo(gun.ammo, gun.ammo.magazineSize * magazines) }));
}

/**
 * Takes a gun bought at a wall station: a free slot gets it, otherwise it replaces the gun in
 * hand. Either way it ends up in hand.
 *
 * @param loadout The loadout
 * @param id The gun bought
 * @returns The new loadout
 */
export function takeGun(loadout: TLoadout, id: TGunId): TLoadout {
  if (loadout.guns.length < loadout.slots) {
    return { ...loadout, guns: [...loadout.guns, newGun(id)], active: loadout.guns.length };
  }

  return updateActiveGun(loadout, () => newGun(id));
}

/**
 * Refills a carried gun's ammo: a full magazine and the most it can carry.
 *
 * @param loadout The loadout
 * @param id The gun
 * @returns The new loadout
 */
export function refillGun(loadout: TLoadout, id: TGunId): TLoadout {
  const guns = loadout.guns.map((gun) => {
    if (gun.id !== id) {
      return gun;
    }

    const stats = gunStats(gun.id, gun.upgrades);

    return { ...gun, ammo: { ...gun.ammo, magazine: stats.magazine, reserve: stats.maxReserve, reloading: 0 } };
  }) as TNonEmptyArray<TOwnedGun>;

  return { ...loadout, guns };
}

/**
 * Gets a gun's level: how many upgrades it has taken. It has no top.
 *
 * @param gun The gun
 * @returns The level
 */
export function levelOf(gun: TOwnedGun): number {
  return gun.upgrades.length;
}

/**
 * Rolls the upgrades the bench offers for a gun, leaving out any it has taken every rank of.
 *
 * @param gun The gun
 * @param random The random generator
 * @returns Up to {@link UPGRADE_CHOICES} distinct upgrades
 */
export function rollUpgrades(gun: TOwnedGun, random: TRandom): TUpgradeId[] {
  const ranks = ranksOf(gun.upgrades);
  const open = GUNS[gun.id].upgrades.filter(upgrade => !isMaxed(upgrade, ranks[upgrade]));

  return pickDistinct(open, UPGRADE_CHOICES, random);
}

/**
 * Checks whether an upgrade has reached its top rank, if it has one.
 *
 * @param upgrade The upgrade
 * @param rank The ranks taken of it
 * @returns Whether it has no more ranks to take
 */
export function isMaxed(upgrade: TUpgradeId, rank: number): boolean {
  const { cap } = UPGRADES[upgrade];

  return cap !== null && rank >= cap;
}

/**
 * A stat an upgrade changes, before and after it, written out to show.
 */
export interface TStatChange {
  readonly label: string;
  readonly before: string;
  readonly after: string;
}

/**
 * The stat each upgrade changes, and how it's written.
 */
const UPGRADE_STATS: Readonly<Record<TUpgradeId, { readonly label: string; readonly show: (stats: TGunStats) => string }>> = {
  damage: { label: "Damage", show: stats => stats.damage.toFixed(2) },
  fireRate: { label: "Fire rate", show: stats => `${(1 / stats.fireInterval).toFixed(1)}/s` },
  magazine: { label: "Magazine", show: stats => String(stats.magazine) },
  reload: { label: "Reload", show: stats => `${stats.reloadTime.toFixed(2)} s` },
  pierce: { label: "Pierce", show: stats => String(stats.pierce) },
  accuracy: { label: "Spread", show: stats => `${((stats.spread * 180) / Math.PI).toFixed(1)}°` },
  pellets: { label: "Pellets", show: stats => String(stats.pellets) },
  knockback: { label: "Knockback", show: stats => String(Math.round(stats.knockback)) },
};

/**
 * Shows what an upgrade would change on a gun: its stat now, and once the upgrade is taken.
 *
 * @param gun The gun
 * @param upgrade The upgrade
 * @returns The stat, before and after
 */
export function previewUpgrade(gun: TOwnedGun, upgrade: TUpgradeId): TStatChange {
  const { label, show } = UPGRADE_STATS[upgrade];

  return { label, before: show(gunStats(gun.id, gun.upgrades)), after: show(gunStats(gun.id, [...gun.upgrades, upgrade])) };
}

/**
 * Applies an upgrade to the gun in hand. Its ammo follows the new stats: a bigger magazine or
 * reserve raises the limits, and a faster reload applies from the next one.
 *
 * @param loadout The loadout
 * @param upgrade The upgrade
 * @returns The new loadout
 */
export function upgradeActiveGun(loadout: TLoadout, upgrade: TUpgradeId): TLoadout {
  return updateActiveGun(loadout, (gun) => {
    const upgrades = [...gun.upgrades, upgrade];
    const stats = gunStats(gun.id, upgrades);
    const grown = stats.magazine - gun.ammo.magazineSize;

    return {
      ...gun,
      upgrades,
      ammo: {
        ...gun.ammo,
        magazineSize: stats.magazine,
        magazine: gun.ammo.magazine + Math.max(grown, 0),
        maxReserve: stats.maxReserve,
        reloadTime: stats.reloadTime,
        reloading: Math.min(gun.ammo.reloading, stats.reloadTime),
      },
    };
  });
}

/**
 * Refills every carried gun: a full magazine and the most it can carry.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function refillAll(loadout: TLoadout): TLoadout {
  return loadout.guns.reduce((refilled, gun) => refillGun(refilled, gun.id), loadout);
}
