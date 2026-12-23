import type { TModId } from "./mods";
import type { TPerkId } from "./perks";
import type { TGunBase, TGunId } from "./weapons";

import { addCrit } from "../core/crit";
import { t } from "../core/words";
import { firing } from "./mods";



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
    name: t("Hand Cannon"),
    description: t("Hits twice as hard, bursting twice as wide"),
    mod: "explosive",
    perk: "heavyHitter",
    apply: ({ fire, ...stats }) => ({ ...stats, damage: stats.damage * 2, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, radius: fire.blast.radius * 2, damage: fire.blast.damage * 2 } }) } }),
  },
  smg: {
    name: t("Stormcaller"),
    description: t("Fires faster, its hits arcing to four zombies for most of their damage"),
    mod: "chain",
    perk: "quickHands",
    apply: ({ fire, ...stats }) => ({ ...stats, fireInterval: stats.fireInterval * 0.85, fire: { ...fire, chain: { count: 4, reach: 130, share: 0.8 } } }),
  },
  shotgun: {
    name: t("Dragon's Maw"),
    description: t("Six more pellets, and flames that burn twice as hot and half again as long"),
    mod: "incendiary",
    perk: "afterburner",
    apply: ({ fire, ...stats }) => ({ ...stats, pellets: stats.pellets + 6, fire: { ...fire, ...(fire.burn && { burn: { ...fire.burn, seconds: fire.burn.seconds * 1.5, perSecond: fire.burn.perSecond * 2 } }) } }),
  },
  rifle: {
    name: t("Hydra"),
    description: t("A kill splits into four, and every round passes through two more"),
    mod: "splinter",
    perk: "fleetFoot",
    apply: ({ fire, ...stats }) => ({ ...stats, pierce: stats.pierce + 2, fire: { ...fire, split: 4 } }),
  },
  revolver: {
    name: t("Widowmaker"),
    description: t("Every round hits three times as hard"),
    mod: "hammer",
    perk: "bloodthirst",
    apply: stats => ({ ...stats, damage: stats.damage * 3 }),
  },
  sawedOff: {
    name: t("Blizzard"),
    description: t("Freezes zombies almost still, and throws them twice as far"),
    mod: "frost",
    perk: "kickback",
    apply: ({ fire, ...stats }) => ({ ...stats, knockback: stats.knockback * 2, fire: { ...fire, chill: { seconds: 2.5, slow: 0.15 } } }),
  },
  nailGun: {
    name: t("Pinball"),
    description: t("Nails glance off walls six more times, and pass through two zombies"),
    mod: "ricochet",
    perk: "packMule",
    apply: ({ fire, ...stats }) => ({ ...stats, pierce: stats.pierce + 2, fire: { ...fire, bounces: (fire.bounces ?? 0) + 6 } }),
  },
  crossbow: {
    name: t("Siege Bow"),
    description: t("Bolts burst in a blast twice as hard and far wider"),
    mod: "explosive",
    perk: "secondWind",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, radius: fire.blast.radius * 2.5, damage: fire.blast.damage * 2 } }) } }),
  },
  machineGun: {
    name: t("Bottomless"),
    description: t("Spins up at once, on a belt three times as long"),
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
    name: t("Carpet Bomber"),
    description: t("Bursts scatter eight bomblets"),
    mod: "cluster",
    perk: "kickback",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, cluster: 8 } }) } }),
  },
  rocketLauncher: {
    name: t("Cerberus"),
    description: t("Three rockets at once, each two thirds as hard"),
    mod: "seeker",
    perk: "bombardier",
    apply: ({ fire, ...stats }) => ({ ...stats, pellets: 3, spread: 0.32, fire: { ...fire, ...(fire.blast && { blast: { ...fire.blast, damage: fire.blast.damage * 2 / 3 } }) } }),
  },
  minigun: {
    name: t("Perfect Storm"),
    description: t("Walk at full speed as it fires, every bullet through one more zombie"),
    mod: "doubleTap",
    perk: "fleetFoot",
    apply: stats => firing({ ...stats, pierce: stats.pierce + 1 }, { walkSlow: 1 }),
  },
  flamethrower: {
    name: t("Inferno"),
    description: t("Flames reach farther and burn three times as hot"),
    mod: "wildfire",
    perk: "afterburner",
    apply: ({ fire, ...stats }) => ({ ...stats, bulletLife: stats.bulletLife * 1.4, fire: { ...fire, ...(fire.burn && { burn: { ...fire.burn, perSecond: fire.burn.perSecond * 3 } }) } }),
  },
  railGun: {
    name: t("Godspear"),
    description: t("Charges in a blink, arcing to three zombies from each it pierces"),
    mod: "chain",
    perk: "secondWind",
    apply: ({ fire, ...stats }) => ({ ...stats, fire: { ...fire, chain: { count: 3, reach: 110, share: 0.6 }, ...(fire.charge !== undefined && { charge: fire.charge * 0.3 }) } }),
  },
  burstRifle: {
    name: t("Hexfire"),
    description: t("Six rounds a burst, each likelier still to be critical"),
    mod: "keen",
    perk: "deadeye",
    apply: stats => firing({ ...stats, magazine: stats.magazine * 2 }, { crit: addCrit({ chance: 0.1, times: 0 }, stats.fire.crit), ...(stats.fire.burst && { burst: { ...stats.fire.burst, rounds: stats.fire.burst.rounds * 2 } }) }),
  },
  sweeper: {
    name: t("Clean Slate"),
    description: t("Four more pellets, each passing through two zombies"),
    mod: "doubleTap",
    perk: "frenzy",
    apply: stats => ({ ...stats, pellets: stats.pellets + 4, pierce: stats.pierce + 2 }),
  },
  sniper: {
    name: t("Last Word"),
    description: t("Every hit is critical, and it reloads twice as fast"),
    mod: "slipstream",
    perk: "deadeye",
    apply: stats => firing({ ...stats, reloadTime: stats.reloadTime * 0.5 }, { crit: addCrit({ chance: 1, times: 0 }, stats.fire.crit) }),
  },
  ripper: {
    name: t("Meat Grinder"),
    description: t("Throws three blades at once"),
    mod: "seeker",
    perk: "berserker",
    apply: stats => ({ ...stats, pellets: stats.pellets + 2, spread: 0.22 }),
  },
  cryoGun: {
    name: t("Absolute Zero"),
    description: t("Freezes zombies solid, their shards flying half again as far"),
    mod: "shatter",
    perk: "tinkerer",
    apply: stats => firing(stats, { ...(stats.fire.chill && { chill: { ...stats.fire.chill, slow: 0, brittle: 1.8 } }), ...(stats.fire.shatter && { shatter: { ...stats.fire.shatter, radius: stats.fire.shatter.radius * 1.5 } }) }),
  },
  arcCaster: {
    name: t("Thunderhead"),
    description: t("Leaps to eight zombies, farther apart, and loses nothing on the way"),
    mod: "scavenger",
    perk: "magnetism",
    apply: stats => firing(stats, { chain: { count: 8, reach: 140, share: 1 } }),
  },
  vortex: {
    name: t("Event Horizon"),
    description: t("Drags them in from half again as far, and closes twice as hard"),
    mod: "heavyShells",
    perk: "luckyCharm",
    apply: (stats) => {
      const { blast } = stats.fire;

      return blast ? firing(stats, { blast: { ...blast, damage: blast.damage * 2, ...(blast.pull && { pull: { ...blast.pull, radius: blast.pull.radius * 1.5 } }) } }) : stats;
    },
  },
};
