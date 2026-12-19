/**
 * The guns, each with a model in the kit.
 */
export type TGunId = "pistol" | "smg" | "shotgun" | "rifle";

/**
 * The melee weapons sold or carried.
 */
export type TMeleeId = "knife" | "bat" | "axe" | "spear" | "guitar" | "sawBat";

/**
 * Upgrades the bench can roll for a gun. The same upgrade can be picked again later; it stacks.
 */
export type TUpgradeId = "damage" | "fireRate" | "magazine" | "reload" | "pierce" | "accuracy" | "pellets" | "knockback";

/**
 * A gun's base stats, before upgrades.
 */
export interface TGunSpec {
  readonly id: TGunId;
  readonly name: string;
  /** Damage per bullet, in pistol hits */
  readonly damage: number;
  /** Seconds between shots while the trigger is held */
  readonly fireInterval: number;
  /** Bullets per shot */
  readonly pellets: number;
  /** How far shots stray from the aim either way, in radians */
  readonly spread: number;
  /** How much each shot widens the spread while firing, and the widest it gets, in radians */
  readonly recoil: number;
  readonly maxRecoil: number;
  readonly bulletSpeed: number;
  /** Seconds a bullet flies before it's gone */
  readonly bulletLife: number;
  /** Extra zombies a bullet passes through */
  readonly pierce: number;
  /** How hard each bullet shoves a zombie of mass 1, in world units per second */
  readonly knockback: number;
  readonly magazine: number;
  /** Rounds carried when bought */
  readonly reserve: number;
  readonly maxReserve: number;
  readonly reloadTime: number;
  /** Coins to buy the gun at a wall station */
  readonly price: number;
  /** Coins to refill its ammo at the same station */
  readonly ammoPrice: number;
  /** Score needed this run before its station opens */
  readonly scoreGate: number;
  /** What the upgrade bench can roll for it */
  readonly upgrades: readonly TUpgradeId[];
}

/**
 * A melee weapon's stats.
 */
export interface TMeleeSpec {
  readonly id: TMeleeId;
  readonly name: string;
  readonly damage: number;
  /** How far the swing reaches from the body, in world units */
  readonly reach: number;
  /** How wide the swing sweeps, in radians */
  readonly arc: number;
  /** Seconds between swings */
  readonly cooldown: number;
  /** The body animation played for a swing */
  readonly swing: "slash" | "stab";
  /** How hard a swing shoves a zombie of mass 1, in world units per second */
  readonly knockback: number;
  readonly price: number;
  readonly scoreGate: number;
  /** Whether only the mystery box hands it out; no wall sells it */
  readonly boxOnly: boolean;
}

/**
 * Upgrades every gun can roll; some guns add their own.
 */
const COMMON_UPGRADES: readonly TUpgradeId[] = ["damage", "fireRate", "magazine", "reload", "pierce", "accuracy", "knockback"];

/**
 * Every gun.
 */
export const GUNS: Readonly<Record<TGunId, TGunSpec>> = {
  pistol: {
    id: "pistol",
    name: "Pistol",
    damage: 1,
    fireInterval: 0.22,
    pellets: 1,
    spread: 0.03,
    recoil: 0.03,
    maxRecoil: 0.09,
    bulletSpeed: 720,
    bulletLife: 0.9,
    pierce: 0,
    knockback: 150,
    magazine: 12,
    reserve: 72,
    maxReserve: 120,
    reloadTime: 1.3,
    price: 0,
    ammoPrice: 100,
    scoreGate: 0,
    upgrades: COMMON_UPGRADES,
  },
  smg: {
    id: "smg",
    name: "SMG",
    damage: 0.8,
    fireInterval: 0.08,
    pellets: 1,
    spread: 0.09,
    recoil: 0.012,
    maxRecoil: 0.13,
    bulletSpeed: 760,
    bulletLife: 0.7,
    pierce: 0,
    knockback: 90,
    magazine: 30,
    reserve: 150,
    maxReserve: 240,
    reloadTime: 1.8,
    price: 300,
    ammoPrice: 150,
    scoreGate: 400,
    upgrades: COMMON_UPGRADES,
  },
  shotgun: {
    id: "shotgun",
    name: "Shotgun",
    damage: 1,
    fireInterval: 0.7,
    pellets: 6,
    spread: 0.32,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 640,
    bulletLife: 0.45,
    pierce: 0,
    knockback: 85,
    magazine: 6,
    reserve: 36,
    maxReserve: 60,
    reloadTime: 2.2,
    price: 500,
    ammoPrice: 250,
    scoreGate: 900,
    upgrades: [...COMMON_UPGRADES, "pellets"],
  },
  rifle: {
    id: "rifle",
    name: "Assault rifle",
    damage: 2,
    fireInterval: 0.12,
    pellets: 1,
    spread: 0.035,
    recoil: 0.01,
    maxRecoil: 0.08,
    bulletSpeed: 900,
    bulletLife: 0.9,
    pierce: 1,
    knockback: 240,
    magazine: 30,
    reserve: 120,
    maxReserve: 210,
    reloadTime: 2,
    price: 900,
    ammoPrice: 400,
    scoreGate: 1800,
    upgrades: COMMON_UPGRADES,
  },
};

/**
 * Every melee weapon.
 */
export const MELEE: Readonly<Record<TMeleeId, TMeleeSpec>> = {
  knife: { id: "knife", name: "Knife", damage: 2, reach: 30, arc: Math.PI / 2, cooldown: 0.45, swing: "stab", knockback: 90, price: 0, scoreGate: 0, boxOnly: false },
  bat: { id: "bat", name: "Barbed bat", damage: 4, reach: 38, arc: Math.PI * 0.8, cooldown: 0.6, swing: "slash", knockback: 220, price: 400, scoreGate: 700, boxOnly: false },
  spear: { id: "spear", name: "Spear", damage: 5, reach: 52, arc: Math.PI / 4, cooldown: 0.55, swing: "stab", knockback: 170, price: 600, scoreGate: 1200, boxOnly: false },
  axe: { id: "axe", name: "Axe", damage: 7, reach: 36, arc: Math.PI * 0.7, cooldown: 0.75, swing: "slash", knockback: 240, price: 800, scoreGate: 1600, boxOnly: false },
  guitar: { id: "guitar", name: "Spiked guitar", damage: 10, reach: 42, arc: Math.PI * 0.9, cooldown: 0.7, swing: "slash", knockback: 300, price: 0, scoreGate: 0, boxOnly: true },
  sawBat: { id: "sawBat", name: "Saw bat", damage: 12, reach: 40, arc: Math.PI * 0.75, cooldown: 0.65, swing: "slash", knockback: 280, price: 0, scoreGate: 0, boxOnly: true },
};

/**
 * What each upgrade is called and does, for the upgrade picker.
 */
export const UPGRADES: Readonly<Record<TUpgradeId, { readonly name: string; readonly description: string }>> = {
  damage: { name: "Hollow points", description: "+50% damage" },
  fireRate: { name: "Hair trigger", description: "+25% fire rate" },
  magazine: { name: "Extended mag", description: "+50% magazine and reserve" },
  reload: { name: "Speed loader", description: "30% faster reload" },
  pierce: { name: "Penetrator rounds", description: "Bullets pass through one more zombie" },
  accuracy: { name: "Rifled barrel", description: "40% tighter spread" },
  pellets: { name: "Wide choke", description: "+2 pellets per shot" },
  knockback: { name: "Stopping power", description: "+75% knockback" },
};

/**
 * The most upgrades a gun can take; each one raises its tier.
 */
export const MAX_TIER = 4;

/**
 * Coins for a gun's next upgrade at the bench.
 *
 * @param tier The gun's current tier
 * @returns The price
 */
export function upgradePrice(tier: number): number {
  return 500 * (tier + 1);
}
