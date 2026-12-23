import type { TGunId } from "../src/content/weapons";

import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { GUN_LOOKS, GUN_PARTS, gunLook, gunParts } from "../src/content/gun-looks";
import { TIER_POWER } from "../src/content/tiers";
import { GUNS } from "../src/content/weapons";
import { gunStats, newGun, partsBoost } from "../src/core/loadout";



const LOOKS = Object.entries(GUN_LOOKS) as [TGunId, NonNullable<(typeof GUN_LOOKS)[TGunId]>][];

describe("the looks guns take on", () => {
  it("starts every gun as it's bought, and turns it at the tiers it has a look for", () => {
    expect(gunLook("pistol", 0, false)).toBeNull();
    expect(gunLook("pistol", 1, false)?.name).toBe("bronze");
    expect(gunLook("pistol", 4, false)?.name).toBe("bronze");
    expect(gunLook("pistol", 5, false)?.name).toBe("silver");
    // The shotgun has none past gold, so it keeps that.
    expect(gunLook("shotgun", 60, false)?.name).toBe("gold");
    expect(gunLook("sawedOff", 1, false)).toBeNull();
    expect(gunLook("nailGun", 30, false)).toBeNull();
  });

  it("turns a gun into its last look once evolved, whatever its level", () => {
    for (const [id, looks] of LOOKS) {
      expect(looks.at(-1)?.name).toBe("evolved");
      expect(gunLook(id, 3, true)).toBe(looks.at(-1));
      expect(gunLook(id, 60, false)?.name).not.toBe("evolved");
    }
  });

  it("never takes a part off again", () => {
    for (const [, looks] of LOOKS) {
      looks.slice(1).forEach((look, index) => expect(look.parts).toEqual(expect.arrayContaining([...looks[index]!.parts])));
    }
  });

  it("fits every part to some gun", () => {
    expect(new Set(LOOKS.flatMap(([, looks]) => looks.flatMap(({ parts }) => parts)))).toEqual(new Set(Object.keys(GUN_PARTS)));
  });

  it("has every look baked, in the hands and as an icon", () => {
    const files = LOOKS.flatMap(([id, looks]) => looks.flatMap(({ name }) => [`look-${id}-${name}.webp`, `look-${id}-${name}.json`, `icon-${id}-${name}.png`]));

    expect(files.filter(file => !existsSync(`assets/baked/${file}`))).toEqual([]);
  });
});

describe("the parts guns are fitted with", () => {
  it("adds a little to a gun's stats on top of its tier", () => {
    const bronze = gunStats("smg", ["magazine"]);
    const silver = gunStats("smg", Array.from<"magazine">({ length: 5 }).fill("magazine"));

    expect(gunParts("smg", 5, false)).toEqual(["stock", "silencer"]);
    expect(bronze.reloadTime).toBeCloseTo(GUNS.smg.reloadTime * 0.92);
    expect(silver.damage).toBeCloseTo(GUNS.smg.damage * TIER_POWER ** 2 * 1.05);
  });

  it("lights the way and arms the butt of a gun only with the parts for it", () => {
    const pistol = newGun("pistol");
    const rifle = { ...newGun("rifle"), upgrades: Array.from<"damage">({ length: 10 }).fill("damage") };

    expect(partsBoost(pistol, "sight")).toBe(1);
    expect(partsBoost({ ...pistol, upgrades: ["damage"] }, "sight")).toBe(GUN_PARTS.light.sight);
    expect(partsBoost(rifle, "melee")).toBe(GUN_PARTS.bayonet.melee);
    expect(partsBoost(rifle, "sight")).toBe(1);
  });
});
