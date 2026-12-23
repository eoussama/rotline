import type { TAmmo } from "../src/core/ammo";

import { describe, expect, it } from "vitest";

import { addAmmo, canReload, createAmmo, fire, isDry, isLow, startReload, tickAmmo } from "../src/core/ammo";



/**
 * Fires until the magazine is empty.
 *
 * @param ammo The ammunition
 * @returns The emptied ammunition
 */
function empty(ammo: TAmmo): TAmmo {
  while (ammo.magazine > 0) {
    ammo = fire(ammo).ammo;
  }

  return ammo;
}

describe("ammo", () => {
  const full = createAmmo(12, 24, 60, 1.5);

  it("fires one round at a time from the magazine", () => {
    const shot = fire(full);

    expect(shot.fired).toBe(true);
    expect(shot.ammo.magazine).toBe(11);
  });

  it("starts a reload instead of firing when the magazine is empty", () => {
    const shot = fire(empty(full));

    expect(shot.fired).toBe(false);
    expect(shot.ammo.reloading).toBe(1.5);
  });

  it("loads the next round by itself in a gun that holds only one", () => {
    const single = createAmmo(1, 5, 10, 2);

    expect(fire(single)).toEqual({ ammo: { ...single, magazine: 0, reloading: 2 }, fired: true });
    expect(fire({ ...single, reserve: 0 }).ammo.reloading).toBe(0);
    expect(fire(full).ammo.reloading).toBe(0);
  });

  it("can't fire while reloading", () => {
    expect(fire(startReload(fire(full).ammo)).fired).toBe(false);
  });

  it("fills the magazine from the reserve when the reload ends", () => {
    const reloading = startReload(empty(full));

    expect(tickAmmo(reloading, 1).magazine).toBe(0);

    const reloaded = tickAmmo(reloading, 2);

    expect(reloaded).toMatchObject({ magazine: 12, reserve: 12, reloading: 0 });
  });

  it("loads only what the reserve holds", () => {
    const low = { ...empty(full), reserve: 5 };

    expect(tickAmmo(startReload(low), 2)).toMatchObject({ magazine: 5, reserve: 0 });
  });

  it("doesn't reload a full magazine or with nothing in reserve", () => {
    expect(canReload(full)).toBe(false);
    expect(canReload({ ...fire(full).ammo, reserve: 0 })).toBe(false);
  });

  it("adds picked up rounds up to the most that can be carried", () => {
    expect(addAmmo(full, 12).reserve).toBe(36);
    expect(addAmmo(full, 100).reserve).toBe(60);
    // A share of a magazine still comes as whole rounds, or a gun would never count down to empty.
    expect(addAmmo({ ...full, reserve: 0 }, 7.5).reserve).toBe(8);
    expect(fire({ ...full, magazine: 0.5 }).fired).toBe(false);
  });

  it("is low with less than a magazine carried", () => {
    expect(isLow(full)).toBe(false);
    expect(isLow({ ...full, reserve: 11 })).toBe(true);
  });

  it("is dry only with the magazine and reserve both empty", () => {
    expect(isDry(empty(full))).toBe(false);
    expect(isDry({ ...empty(full), reserve: 0 })).toBe(true);
  });
});
