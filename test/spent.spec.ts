import type { Seat } from "../src/systems/seat";

import { describe, expect, it } from "vitest";

import { dashWorth, READY, withDashes } from "../src/core/dash";
import { createLoadout, stockExplosive, takeGun } from "../src/core/loadout";
import { SETTINGS } from "../src/settings";

import { apart, countsOf, putRight, revise, together } from "../src/systems/spent";



/**
 * A seat with only what's counted of it.
 *
 * @param loadout What they carry
 * @returns The seat
 */
function seatWith(loadout = takeGun(createLoadout(), "smg")): Seat {
  return { player: { stamina: [1, 0, 0, 0, 0] }, ability: { charge: 0.5 }, arsenal: { tank: Infinity, loadout }, hammer: { grip: 0 }, rev: 0, fittings: null } as unknown as Seat;
}

describe("what a player uses up", () => {
  it("comes back together as it was, once taken apart", () => {
    const loadout = stockExplosive(takeGun(createLoadout(), "shotgun"), "grenade", 1);
    const { fittings, rounds } = apart(loadout);

    expect(together(fittings, rounds)).toEqual(loadout);
    expect(together({ ...fittings, guns: [] }, rounds)).toBeNull();
  });

  it("is of another loadout only once what it's made of changes", () => {
    const seat = seatWith();
    const first = revise(seat);
    const [gun, ...rest] = seat.arsenal.loadout.guns;

    seat.arsenal.loadout = { ...seat.arsenal.loadout, active: 0, guns: [{ ...gun, ammo: { ...gun.ammo, magazine: 1 } }, ...rest] };
    expect(revise(seat)).toBe(first);

    seat.arsenal.loadout = { ...seat.arsenal.loadout, melee: "axe" };
    expect(revise(seat)).toBe(first + 1);
  });

  it("is put right by how far off it was, and by nothing else", () => {
    const seat = seatWith();
    const before = countsOf(seat);
    const { loadout } = seat.arsenal;

    putRight(seat, before.map(() => 0));
    expect(seat.arsenal.loadout).toBe(loadout);

    // One round fewer in the second gun, and the first one out.
    const off = before.map((_, index) => (index === before.length - 2 ? -1 : index === 7 ? 1 : 0));

    putRight(seat, off);

    const after = countsOf(seat);

    expect(after.at(-2)).toBe((before.at(-2) ?? 0) - 1);
    expect(seat.arsenal.loadout.active).toBe((loadout.active + 1) % 2);
    expect(seat.arsenal.tank).toBe(Infinity);
    expect(after.slice(0, 5)).toEqual(before.slice(0, 5));
  });

  it("never leaves more in a gun than fits, or less than nothing", () => {
    const seat = seatWith();
    const count = countsOf(seat).length;

    putRight(seat, Array.from({ length: count }).fill(500) as number[]);
    expect(seat.arsenal.loadout.guns.every(({ ammo }) => ammo.magazine <= ammo.magazineSize)).toBe(true);

    putRight(seat, Array.from({ length: count }).fill(-5000) as number[]);
    expect(countsOf(seat).slice(7).every(left => left >= 0)).toBe(true);
  });
});

describe("how much dashing there's left", () => {
  const rules = SETTINGS.dash;

  it("is the same dash once told and taken back", () => {
    const dash = { ...READY, charges: 1, refill: 0.3 };

    expect(withDashes(READY, dashWorth(dash, rules, 3), rules, 3).charges).toBe(1);
    expect(withDashes(READY, dashWorth(dash, rules, 3), rules, 3).refill).toBeCloseTo(0.3);
  });

  it("is never more than there can be", () => {
    expect(dashWorth({ ...READY, charges: 2 }, rules, 2)).toBe(2);
    expect(withDashes(READY, 9, rules, 2)).toMatchObject({ charges: 2, refill: 0 });
    expect(withDashes(READY, -1, rules, 2).charges).toBe(0);
  });
});
