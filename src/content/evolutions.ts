import type { TModId } from "./mods";
import type { TPerkId } from "./perks";
import type { TGunBase, TGunId } from "./weapons";



/**
 * What a gun becomes when it evolves at the bench: its new name, what it does, the mod it must
 * have and the perk the player must own, and how it changes the gun, after its mods and before
 * its upgrades.
 */
export interface TEvolution {
  readonly name: string;
  readonly description: string;
  readonly mod: TModId;
  readonly perk: TPerkId;
  readonly apply: (stats: TGunBase) => TGunBase;
}

/**
 * Each gun's evolution.
 */
export const EVOLUTIONS: Readonly<Record<TGunId, TEvolution>> = {
  pistol: {
    name: "Hand Cannon",
    description: "Hits twice as hard, bursting twice as wide",
    mod: "explosive",
    perk: "heavyHitter",
    apply: ({ fire, ...stats }) => ({ ...stats, damage: stats.damage * 2, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, radius: fire.blast.radius * 2, damage: fire.blast.damage * 2 } }) } }),
  },
  smg: {
    name: "Stormcaller",
    description: "Fires faster, its hits arcing to four zombies for most of their damage",
    mod: "chain",
    perk: "quickHands",
    apply: ({ fire, ...stats }) => ({ ...stats, fireInterval: stats.fireInterval * 0.85, fire: { ...fire, chain: { count: 4, reach: 130, share: 0.8 } } }),
  },
  shotgun: {
    name: "Dragon's Maw",
    description: "Six more pellets, and flames that burn twice as hot and half again as long",
    mod: "incendiary",
    perk: "afterburner",
    apply: ({ fire, ...stats }) => ({ ...stats, pellets: stats.pellets + 6, fire: { ...fire, ...(fire.burn && { burn: { ...fire.burn, seconds: fire.burn.seconds * 1.5, perSecond: fire.burn.perSecond * 2 } }) } }),
  },
  rifle: {
    name: "Hydra",
    description: "A kill splits into four, and every round passes through two more",
    mod: "splinter",
    perk: "fleetFoot",
    apply: ({ fire, ...stats }) => ({ ...stats, pierce: stats.pierce + 2, fire: { ...fire, split: 4 } }),
  },
  revolver: {
    name: "Widowmaker",
    description: "Every round hits three times as hard",
    mod: "hammer",
    perk: "bloodthirst",
    apply: stats => ({ ...stats, damage: stats.damage * 3 }),
  },
  sawedOff: {
    name: "Blizzard",
    description: "Freezes zombies almost still, and throws them twice as far",
    mod: "frost",
    perk: "kickback",
    apply: ({ fire, ...stats }) => ({ ...stats, knockback: stats.knockback * 2, fire: { ...fire, chill: { seconds: 2.5, slow: 0.15 } } }),
  },
  nailGun: {
    name: "Pinball",
    description: "Nails glance off walls six more times, and pass through two zombies",
    mod: "ricochet",
    perk: "packMule",
    apply: ({ fire, ...stats }) => ({ ...stats, pierce: stats.pierce + 2, fire: { ...fire, bounces: (fire.bounces ?? 0) + 6 } }),
  },
  crossbow: {
    name: "Siege Bow",
    description: "Bolts burst in a blast twice as hard and far wider",
    mod: "explosive",
    perk: "secondWind",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, radius: fire.blast.radius * 2.5, damage: fire.blast.damage * 2 } }) } }),
  },
  machineGun: {
    name: "Bottomless",
    description: "Spins up at once, on a belt three times as long",
    mod: "scavenger",
    perk: "toughSkin",
    apply: ({ fire, ...stats }) => ({
      ...stats,
      magazine: stats.magazine * 3,
      reserve: stats.reserve * 3,
      maxReserve: stats.maxReserve * 3,
      fire: { ...fire, ...(fire.spinUp !== undefined && { spinUp: fire.spinUp * 0.2 }) },
    }),
  },
  launcher: {
    name: "Carpet Bomber",
    description: "Bursts scatter eight bomblets",
    mod: "cluster",
    perk: "kickback",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, cluster: 8 } }) } }),
  },
  flamethrower: {
    name: "Inferno",
    description: "Flames reach farther and burn three times as hot",
    mod: "wildfire",
    perk: "afterburner",
    apply: ({ fire, ...stats }) => ({ ...stats, bulletLife: stats.bulletLife * 1.4, fire: { ...fire, ...(fire.burn && { burn: { ...fire.burn, perSecond: fire.burn.perSecond * 3 } }) } }),
  },
  railGun: {
    name: "Godspear",
    description: "Charges in a blink, arcing to three zombies from each it pierces",
    mod: "chain",
    perk: "secondWind",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, chain: { count: 3, reach: 110, share: 0.6 }, ...(fire.charge !== undefined && { charge: fire.charge * 0.3 }) } }),
  },
};
