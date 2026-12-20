/**
 * The guns, each with a model in the kit.
 */
export type TGunId = "pistol" | "smg" | "shotgun" | "rifle";

/**
 * The melee weapons sold or carried.
 */
export type TMeleeId = "knife" | "bat" | "axe" | "spear" | "guitar" | "sawBat";

/**
 * Upgrades the bench can roll for a gun. The same upgrade can be picked again later: each pick is
 * one more rank of it.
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
 * An upgrade: what it's called, what one rank of it does, how much one rank changes its stat, and
 * how many ranks it takes at most, if there's a limit.
 */
export interface TUpgradeSpec {
  readonly name: string;
  readonly description: string;
  /**
   * How much one rank adds: a share of the base stat for damage, the magazine and knockback; a
   * share of the base rate for fire rate, reload and accuracy, so their times and spread shrink
   * toward nothing without ever reaching it; whole bullets for pierce and pellets
   */
  readonly step: number;
  /** The most ranks it takes, or `null` for no limit */
  readonly cap: number | null;
}

/**
 * Every upgrade. Most go on growing forever; a gun's level never stops, only its price climbs.
 */
export const UPGRADES: Readonly<Record<TUpgradeId, TUpgradeSpec>> = {
  damage: { name: "Hollow points", description: "+20% damage", step: 0.2, cap: null },
  fireRate: { name: "Hair trigger", description: "+12% fire rate", step: 0.12, cap: null },
  magazine: { name: "Extended mag", description: "+25% magazine and reserve", step: 0.25, cap: null },
  reload: { name: "Speed loader", description: "+10% reload speed", step: 0.1, cap: null },
  pierce: { name: "Penetrator rounds", description: "Bullets pass through one more zombie", step: 1, cap: 4 },
  accuracy: { name: "Rifled barrel", description: "+15% accuracy", step: 0.15, cap: null },
  pellets: { name: "Wide choke", description: "+1 pellet per shot", step: 1, cap: 6 },
  knockback: { name: "Stopping power", description: "+35% knockback", step: 0.35, cap: null },
};

/**
 * What a gun's first upgrade costs, how much dearer each one after is, and what prices round to.
 */
const UPGRADE_PRICE = { first: 500, growth: 1.2, round: 50 } as const;

/**
 * Coins for a gun's next upgrade at the bench: dearer with every level the gun has taken.
 *
 * @param level The gun's level: how many upgrades it has taken
 * @returns The price
 */
export function upgradePrice(level: number): number {
  return Math.round((UPGRADE_PRICE.first * UPGRADE_PRICE.growth ** level) / UPGRADE_PRICE.round) * UPGRADE_PRICE.round;
}
