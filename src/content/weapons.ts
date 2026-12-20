import type { TBurn } from "../core/burn";



/**
 * The guns: the kit's four, and those drawn from Quaternius' gun pack or built in the kit's style.
 */
export type TGunId = "pistol" | "smg" | "shotgun" | "rifle" | "revolver" | "sawedOff" | "nailGun" | "crossbow" | "machineGun" | "launcher" | "flamethrower" | "railGun";

/**
 * The melee weapons sold or carried.
 */
export type TMeleeId = "knife" | "bat" | "axe" | "spear" | "guitar" | "sawBat";

/**
 * Upgrades the bench can roll for a gun. The same upgrade can be picked again later: each pick is
 * one more rank of it.
 */
export type TUpgradeId = "damage" | "fireRate" | "magazine" | "reload" | "pierce" | "accuracy" | "pellets" | "knockback" | "blast" | "burn" | "bounce" | "spin" | "charge";

/**
 * How a gun's shots fly: plain bullets, lobbed shells that burst where they land, a short stream
 * of flame, or a beam that strikes all along its line at once.
 */
export type TFireKind = "bullet" | "shell" | "flame" | "beam";

/**
 * A burst: how far it reaches, its damage to zombies at its middle, in pistol hits, and to the
 * player, less the farther each stands.
 */
export interface TBlast {
  readonly radius: number;
  readonly damage: number;
  readonly playerDamage: number;
  /** How many bomblets it scatters as it bursts, each a smaller burst of its own */
  readonly cluster?: number;
  /** How it sets the zombies it catches burning, if at all */
  readonly burn?: TBurn;
}

/**
 * How a hit arcs on to zombies nearby: to how many, how far each jump reaches, and the share of
 * the hit's damage each takes.
 */
export interface TChain {
  readonly count: number;
  readonly reach: number;
  readonly share: number;
}

/**
 * How a hit chills a zombie: for how many seconds, and the share of its speed it keeps meanwhile.
 */
export interface TChill {
  readonly seconds: number;
  readonly slow: number;
}

/**
 * How a gun fires, beyond its rate and spread: the kind of shot, and the extras that kind uses.
 */
export interface TGunFire {
  readonly kind: TFireKind;
  /** How many times a bullet glances off walls before it stops */
  readonly bounces?: number;
  /**
   * A shell's burst where it lands, or a bullet's or beam's where it hits: how far it reaches, its
   * damage to zombies at the middle, and to the player
   */
  readonly blast?: TBlast;
  /** How long a hit sets a zombie burning, and how much it takes each second */
  readonly burn?: TBurn;
  /** How many shots a bullet that kills splits into, flying on from the body */
  readonly split?: number;
  /** How a hit arcs on to zombies nearby */
  readonly chain?: TChain;
  /** How a hit slows a zombie */
  readonly chill?: TChill;
  /** How many times as hard the last round in a magazine hits */
  readonly lastRound?: number;
  /** Whether a kill puts a round back in the magazine */
  readonly refund?: boolean;
  /** Seconds the held trigger takes to spin it up to its full rate */
  readonly spinUp?: number;
  /** Seconds the trigger is held before each shot goes */
  readonly charge?: number;
  /** The share of the player's speed kept while firing it */
  readonly walkSlow?: number;
}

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
  /** How its shots fly */
  readonly fire: TGunFire;
}

/**
 * A gun's stats as it fires them: its spec without what the shop and the bench use.
 */
export type TGunBase = Omit<TGunSpec, "upgrades" | "price" | "ammoPrice" | "scoreGate">;

/**
 * Plain bullets, flying straight.
 */
const BULLET: TGunFire = { kind: "bullet" };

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
 * Upgrades for guns whose every shot hits hard and goes where it's aimed, with no rate or spread
 * worth improving.
 */
const HEAVY_UPGRADES: readonly TUpgradeId[] = ["damage", "magazine", "reload", "knockback"];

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
    fire: BULLET,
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
    fire: BULLET,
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
    fire: BULLET,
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
    fire: BULLET,
  },
  revolver: {
    id: "revolver",
    name: "Revolver",
    damage: 3.5,
    fireInterval: 0.45,
    pellets: 1,
    spread: 0.015,
    recoil: 0.06,
    maxRecoil: 0.12,
    bulletSpeed: 950,
    bulletLife: 0.9,
    pierce: 1,
    knockback: 320,
    magazine: 6,
    reserve: 36,
    maxReserve: 60,
    reloadTime: 1.9,
    price: 600,
    ammoPrice: 250,
    scoreGate: 1000,
    upgrades: COMMON_UPGRADES,
    fire: BULLET,
  },
  sawedOff: {
    id: "sawedOff",
    name: "Sawed-off",
    damage: 1.1,
    fireInterval: 0.25,
    pellets: 9,
    spread: 0.42,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 600,
    bulletLife: 0.3,
    pierce: 0,
    knockback: 160,
    magazine: 2,
    reserve: 30,
    maxReserve: 48,
    reloadTime: 1.6,
    price: 700,
    ammoPrice: 250,
    scoreGate: 1100,
    upgrades: [...COMMON_UPGRADES, "pellets"],
    fire: BULLET,
  },
  nailGun: {
    id: "nailGun",
    name: "Nail gun",
    damage: 0.6,
    fireInterval: 0.07,
    pellets: 1,
    spread: 0.06,
    recoil: 0.008,
    maxRecoil: 0.1,
    bulletSpeed: 680,
    bulletLife: 1.1,
    pierce: 0,
    knockback: 60,
    magazine: 40,
    reserve: 200,
    maxReserve: 320,
    reloadTime: 2.2,
    price: 1000,
    ammoPrice: 350,
    scoreGate: 1500,
    upgrades: [...COMMON_UPGRADES, "bounce"],
    fire: { kind: "bullet", bounces: 2 },
  },
  crossbow: {
    id: "crossbow",
    name: "Crossbow",
    damage: 6,
    fireInterval: 0.2,
    pellets: 1,
    spread: 0.005,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 820,
    bulletLife: 1,
    pierce: 6,
    knockback: 260,
    magazine: 1,
    reserve: 30,
    maxReserve: 50,
    reloadTime: 0.95,
    price: 1200,
    ammoPrice: 350,
    scoreGate: 1800,
    upgrades: [...HEAVY_UPGRADES, "pierce"],
    fire: BULLET,
  },
  machineGun: {
    id: "machineGun",
    name: "Machine gun",
    damage: 1.2,
    fireInterval: 0.055,
    pellets: 1,
    spread: 0.07,
    recoil: 0.006,
    maxRecoil: 0.12,
    bulletSpeed: 880,
    bulletLife: 0.9,
    pierce: 0,
    knockback: 140,
    magazine: 100,
    reserve: 200,
    maxReserve: 400,
    reloadTime: 3.4,
    price: 2000,
    ammoPrice: 600,
    scoreGate: 3500,
    upgrades: [...COMMON_UPGRADES, "spin"],
    fire: { kind: "bullet", spinUp: 0.8, walkSlow: 0.6 },
  },
  launcher: {
    id: "launcher",
    name: "Grenade launcher",
    damage: 0,
    fireInterval: 0.6,
    pellets: 1,
    spread: 0,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 380,
    bulletLife: 0.7,
    pierce: 0,
    knockback: 0,
    magazine: 6,
    reserve: 24,
    maxReserve: 36,
    reloadTime: 2.6,
    price: 2500,
    ammoPrice: 800,
    scoreGate: 4500,
    upgrades: ["damage", "fireRate", "magazine", "reload", "blast"],
    fire: { kind: "shell", blast: { radius: 70, damage: 10, playerDamage: 20 } },
  },
  flamethrower: {
    id: "flamethrower",
    name: "Flamethrower",
    damage: 0.25,
    fireInterval: 0.04,
    pellets: 1,
    spread: 0.18,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 320,
    bulletLife: 0.35,
    pierce: 3,
    knockback: 10,
    magazine: 100,
    reserve: 200,
    maxReserve: 300,
    reloadTime: 2.8,
    price: 0,
    ammoPrice: 600,
    scoreGate: 0,
    upgrades: ["damage", "magazine", "reload", "pierce", "burn"],
    fire: { kind: "flame", burn: { seconds: 3, perSecond: 1.5 } },
  },
  railGun: {
    id: "railGun",
    name: "Rail gun",
    damage: 14,
    fireInterval: 1,
    pellets: 1,
    spread: 0,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 1200,
    bulletLife: 0.5,
    pierce: 0,
    knockback: 500,
    magazine: 4,
    reserve: 16,
    maxReserve: 24,
    reloadTime: 2.8,
    price: 0,
    ammoPrice: 900,
    scoreGate: 0,
    upgrades: [...HEAVY_UPGRADES, "charge"],
    fire: { kind: "beam", charge: 0.6 },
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
  blast: { name: "Heavier charge", description: "+20% blast radius", step: 0.2, cap: null },
  burn: { name: "Hotter fuel", description: "+30% burn", step: 0.3, cap: null },
  bounce: { name: "Hardened tips", description: "Nails glance off walls once more", step: 1, cap: 4 },
  spin: { name: "Greased bearings", description: "+25% spin-up speed", step: 0.25, cap: null },
  charge: { name: "Capacitors", description: "+20% charge speed", step: 0.2, cap: null },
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
