import type { TNullable } from "@eoussama/core";
import type { TAmmo } from "../core/ammo";
import type { TLoadout, TOwnedGun } from "../core/loadout";
import type { Seat } from "./seat";

import { EXPLOSIVE_KINDS } from "../content/explosives";
import { sameValue } from "../core/ledger";



/**
 * A gun but for the rounds left in it, which its owner's own orders use up.
 */
type TFittedGun = Omit<TOwnedGun, "ammo"> & { readonly ammo: Pick<TAmmo, "magazineSize" | "maxReserve" | "reloadTime"> };

/**
 * What a loadout is made of, but for what its owner's own orders use up.
 */
export type TFittings = Omit<TLoadout, "active" | "explosives" | "guns"> & { readonly guns: readonly TFittedGun[] };

/**
 * What a loadout's owner uses up of it.
 */
export type TRounds = Pick<TLoadout, "active" | "explosives"> & { readonly guns: readonly Pick<TAmmo, "magazine" | "reserve" | "reloading">[] };

/**
 * How far off each count is from what it was. Two that never run out are no different, though taking one from the
 * other isn't nothing.
 *
 * @param counts The counts
 * @param were What they were
 * @returns How far off each is
 */
export function countsOff(counts: readonly number[], were: readonly number[]): readonly number[] {
  return counts.map((count, index) => (count === were[index] ? 0 : count - (were[index] ?? count)));
}

/**
 * How many counts there are of each gun: the rounds in it, and those to spare.
 */
const PER_GUN = 2;

/**
 * Takes a loadout apart into what it's made of and what's used up of it.
 *
 * @param loadout The loadout
 * @returns Both
 */
export function apart(loadout: TLoadout): { readonly fittings: TFittings; readonly rounds: TRounds } {
  const { active, explosives, guns, ...rest } = loadout;

  return {
    fittings: { ...rest, guns: guns.map(({ ammo: { magazineSize, maxReserve, reloadTime }, ...gun }) => ({ ...gun, ammo: { magazineSize, maxReserve, reloadTime } })) },
    rounds: { active, explosives, guns: guns.map(({ ammo: { magazine, reserve, reloading } }) => ({ magazine, reserve, reloading })) },
  };
}

/**
 * Puts a loadout together again.
 *
 * @param fittings What it's made of
 * @param rounds What's left of what's used up
 * @returns The loadout, or `null` when the two don't go together
 */
export function together(fittings: TFittings, rounds: TRounds): TNullable<TLoadout> {
  const [first, ...others] = fittings.guns.flatMap((gun, index): TOwnedGun[] => {
    const { [index]: left } = rounds.guns;

    return left ? [{ ...gun, ammo: { ...gun.ammo, ...left } }] : [];
  });

  return first ? { ...fittings, guns: [first, ...others], active: rounds.active, explosives: rounds.explosives } : null;
}

/**
 * Tells which of the loadouts a player has had they carry now, noting it when it's a new one.
 *
 * @param seat The player's seat
 * @returns Its number, which only goes up
 */
export function revise(seat: Seat): number {
  const { arsenal: { loadout } } = seat;

  // It's a new one with each round fired, but never changes itself.
  if (seat.revised !== loadout) {
    const { fittings } = apart(loadout);

    seat.revised = loadout;

    if (!sameValue(seat.fittings, fittings)) {
      seat.fittings = fittings;
      seat.rev += 1;
    }
  }

  return seat.rev;
}

/**
 * Lists how much a player has left of all that their own orders use up, for two devices to compare.
 *
 * @param seat The player's seat
 * @returns How much of each thing, always in the same order for the same loadout
 */
export function countsOf(seat: Seat): number[] {
  const { player, ability, arsenal, hammer } = seat;
  const { explosives, active, guns } = arsenal.loadout;

  return [...player.stamina, ability.charge, arsenal.tank, active, hammer.grip, ...EXPLOSIVE_KINDS.map(kind => explosives[kind]), ...guns.flatMap(({ ammo }) => [ammo.magazine, ammo.reserve])];
}

/**
 * Puts right how much a player has left.
 *
 * @param seat The player's seat
 * @param off How far off each count is, in the order `countsOf` lists them
 */
export function putRight(seat: Seat, off: readonly number[]): void {
  if (off.every(by => by === 0)) {
    return;
  }

  const { player, ability, arsenal, hammer } = seat;
  const { loadout } = arsenal;
  const [dashes = 0, guard = 0, reel = 0, chilled = 0, stunned = 0, charge = 0, tank = 0, active = 0, grip = 0, ...rest] = countsOf(seat).map((count, index) => {
    const right = count + (off[index] ?? 0);

    // Something that never runs out is as full as it was, however far off it's said to be.
    return Number.isNaN(right) ? count : right;
  });
  const explosives = rest.splice(0, EXPLOSIVE_KINDS.length);
  const left = (index: number, most: number): number => Math.min(most, Math.max(0, rest[index] ?? 0));
  const [first, ...others] = loadout.guns.map(({ ammo, ...gun }, index): TOwnedGun => (
    { ...gun, ammo: { ...ammo, magazine: left(index * PER_GUN, ammo.magazineSize), reserve: left(index * PER_GUN + 1, Infinity) } }
  ));
  const guns = loadout.guns.length;

  player.stamina = [dashes, guard, reel, chilled, stunned];
  ability.charge = charge;
  arsenal.tank = tank;
  hammer.grip = Math.min(2, Math.max(0, Math.round(grip)));
  arsenal.loadout = {
    ...loadout,
    guns: first ? [first, ...others] : loadout.guns,
    // Which gun is out goes around.
    active: ((Math.round(active) % guns) + guns) % guns,
    explosives: { ...loadout.explosives, ...Object.fromEntries(EXPLOSIVE_KINDS.map((kind, index) => [kind, Math.max(0, explosives[index] ?? 0)])) },
  };
}
