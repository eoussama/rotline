import type { TBurn } from "../core/burn";
import { t } from "../core/words";



/**
 * The guns: the kit's four, and those drawn from Quaternius' gun packs or built in the kit's style.
 */
export type TGunId
  = | "pistol" | "smg" | "shotgun" | "rifle" | "revolver" | "sawedOff" | "nailGun" | "crossbow" | "machineGun" | "launcher" | "flamethrower" | "railGun"
    | "burstRifle" | "sweeper" | "sniper" | "ripper" | "cryoGun" | "arcCaster" | "vortex" | "rocketLauncher" | "minigun";

/**
 * The melee weapons sold or carried.
 */
export type TMeleeId = "knife" | "bat" | "axe" | "spear" | "guitar" | "sawBat" | "machete" | "sledge" | "katana" | "baton" | "chainsaw";

/**
 * Upgrades the bench can roll for a gun. The same upgrade can be picked again later: each pick is
 * one more rank of it.
 */
export type TUpgradeId = "damage" | "fireRate" | "magazine" | "reload" | "pierce" | "accuracy" | "pellets" | "knockback" | "blast" | "burn" | "bounce" | "spin" | "charge" | "arc" | "chill";

/**
 * How a gun's shots fly: plain bullets, lobbed shells that burst where they land, rockets that fly
 * straight and burst on whatever they meet, a short stream of flame or cold, a beam that strikes all
 * along its line at once, or lightning that leaps to whatever is nearest ahead.
 */
export type TFireKind = "bullet" | "shell" | "rocket" | "flame" | "beam" | "arc";

/**
 * The kinds of shot that are all burst, rather than bullets a mod has burst.
 */
export const BURSTING: readonly TFireKind[] = ["shell", "rocket"];

/**
 * How a burst drags zombies in before it goes off: from how far, for how long, and how fast they
 * slide at its edge, in world units per second.
 */
export interface TPull {
  readonly radius: number;
  readonly seconds: number;
  readonly speed: number;
}

/**
 * A burst: how far it reaches, its damage to zombies at its middle, in pistol hits, and to the
 * player, less the farther each stands.
 */
export interface TBlast {
  readonly radius: number;
  readonly damage: number;
  readonly playerDamage: number;
  /** Its damage to other players at its middle in a match against them, or left out to go by what it does to whoever set it off */
  readonly rivalDamage?: number;
  /** How many bomblets it scatters as it bursts, each a smaller burst of its own */
  readonly cluster?: number;
  /** How it sets the zombies it catches burning, if at all */
  readonly burn?: TBurn;
  /** How it drags zombies in before it goes off, if at all */
  readonly pull?: TPull;
  /** Whether it does cars no harm, as what goes off by itself does, or it would blow up those a player stands by */
  readonly sparesCars?: true;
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
  /** How many times as hard every hit lands on it meanwhile, frozen brittle */
  readonly brittle?: number;
}

/**
 * A critical hit: how likely each hit is to be one, from 0 to 1, and how many times as hard it
 * lands.
 */
export interface TCrit {
  readonly chance: number;
  readonly times: number;
}

/**
 * How a frozen body bursts into shards of ice: how far they fly, and how many times as hard as the
 * hit that broke it they land.
 */
export interface TShatter {
  readonly radius: number;
  readonly share: number;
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
  /** How many rounds one pull of the trigger fires, and the seconds between them */
  readonly burst?: { readonly rounds: number; readonly gap: number };
  /** What its hits add to everyone's odds of a critical hit */
  readonly crit?: TCrit;
  /** How sharply its bullets bend toward zombies near their path, in radians per second */
  readonly homing?: number;
  /** The share of its health below which a hit finishes a zombie off, bosses aside */
  readonly execute?: number;
  /** How much more a kill pays, as a share */
  readonly midas?: number;
  /** Every how many shots one more flies free */
  readonly echo?: number;
  /** How many times as hard a bullet hits at the end of its flight as at the start */
  readonly slipstream?: number;
  /** How a chilled zombie it kills bursts into shards */
  readonly shatter?: TShatter;
  /** Whether it fires round saw blades, drawn and heard as such */
  readonly blade?: boolean;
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
 * A melee weapon with a motor: held rather than swung, it cuts everything in front for as long as
 * it has fuel. It refuels while it rests, and with every kill.
 */
export interface TMotor {
  /** Seconds between cuts */
  readonly tick: number;
  /** Seconds it runs on a full tank */
  readonly fuel: number;
  /** Seconds of fuel it takes back each second it rests */
  readonly refill: number;
  /** Seconds of fuel a kill gives back */
  readonly perKill: number;
  /** How full an emptied tank must be before it starts again, from 0 to 1 */
  readonly restart: number;
  /** The share of the player's speed kept while it runs */
  readonly walkSlow: number;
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
  /** What its hits add to everyone's odds of a critical hit */
  readonly crit?: TCrit;
  /** Its hits stun, for how many seconds, and arc on to zombies nearby */
  readonly shock?: { readonly seconds: number; readonly chain: TChain };
  /** A swing that lands shakes the ground: how far, and the share of its damage it does there */
  readonly quake?: { readonly radius: number; readonly share: number };
  /** Its motor, for one that's held running rather than swung */
  readonly motor?: TMotor;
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
    name: t("Pistol"),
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
    name: t("Shotgun"),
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
    name: t("Assault rifle"),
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
    name: t("Revolver"),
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
    name: t("Sawed-off"),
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
    name: t("Nail gun"),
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
    name: t("Crossbow"),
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
    name: t("Machine gun"),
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
    name: t("Grenade launcher"),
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
    name: t("Flamethrower"),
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
    name: t("Rail gun"),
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
  // Three quick, careful rounds a pull: between the SMG and the rifle, for those who aim.
  burstRifle: {
    id: "burstRifle",
    name: t("Burst rifle"),
    damage: 2.4,
    fireInterval: 0.4,
    pellets: 1,
    spread: 0.02,
    recoil: 0.014,
    maxRecoil: 0.07,
    bulletSpeed: 940,
    bulletLife: 0.9,
    pierce: 0,
    knockback: 190,
    magazine: 24,
    reserve: 120,
    maxReserve: 192,
    reloadTime: 1.9,
    price: 800,
    ammoPrice: 350,
    scoreGate: 1400,
    upgrades: COMMON_UPGRADES,
    fire: { kind: "bullet", burst: { rounds: 3, gap: 0.055 }, crit: { chance: 0.07, times: 0 } },
  },
  // An automatic shotgun on a drum: it empties a street, then takes its time reloading.
  sweeper: {
    id: "sweeper",
    name: t("Street sweeper"),
    damage: 0.9,
    fireInterval: 0.27,
    pellets: 5,
    spread: 0.36,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 620,
    bulletLife: 0.38,
    pierce: 0,
    knockback: 70,
    magazine: 12,
    reserve: 60,
    maxReserve: 96,
    reloadTime: 2.9,
    price: 1700,
    ammoPrice: 500,
    scoreGate: 3000,
    upgrades: [...COMMON_UPGRADES, "pellets"],
    fire: { kind: "bullet", walkSlow: 0.85 },
  },
  // One round through a whole line of them, and often a critical one.
  sniper: {
    id: "sniper",
    name: t("Longshot"),
    damage: 13,
    fireInterval: 0.95,
    pellets: 1,
    spread: 0.002,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 1700,
    bulletLife: 0.6,
    pierce: 5,
    knockback: 420,
    magazine: 5,
    reserve: 30,
    maxReserve: 45,
    reloadTime: 2.4,
    price: 1800,
    ammoPrice: 600,
    scoreGate: 3200,
    upgrades: [...HEAVY_UPGRADES, "fireRate", "pierce"],
    fire: { kind: "bullet", crit: { chance: 0.25, times: 0.5 } },
  },
  // Slow round blades that saw through everything and come back off the walls.
  ripper: {
    id: "ripper",
    name: t("Ripper"),
    damage: 3.2,
    fireInterval: 0.6,
    pellets: 1,
    spread: 0.02,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 430,
    bulletLife: 2.2,
    pierce: 8,
    knockback: 120,
    magazine: 8,
    reserve: 40,
    maxReserve: 64,
    reloadTime: 2.6,
    price: 2300,
    ammoPrice: 700,
    scoreGate: 4000,
    upgrades: [...HEAVY_UPGRADES, "fireRate", "pierce", "bounce"],
    fire: { kind: "bullet", bounces: 4, blade: true },
  },
  // A stream of cold: weak alone, but what it chills crawls, and breaks under anything else.
  cryoGun: {
    id: "cryoGun",
    name: t("Cryo gun"),
    damage: 0.22,
    fireInterval: 0.045,
    pellets: 1,
    spread: 0.16,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 340,
    bulletLife: 0.4,
    pierce: 4,
    knockback: 6,
    magazine: 90,
    reserve: 180,
    maxReserve: 270,
    reloadTime: 2.6,
    price: 2100,
    ammoPrice: 550,
    scoreGate: 3600,
    upgrades: ["damage", "magazine", "reload", "pierce", "chill"],
    fire: { kind: "flame", chill: { seconds: 2.2, slow: 0.3, brittle: 1.4 } },
  },
  // Lightning that needs no aim to speak of, leaping from the nearest zombie to the next.
  arcCaster: {
    id: "arcCaster",
    name: t("Arc caster"),
    damage: 0.85,
    fireInterval: 0.11,
    pellets: 1,
    spread: 0.55,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 1000,
    bulletLife: 0.22,
    pierce: 0,
    knockback: 30,
    magazine: 60,
    reserve: 180,
    maxReserve: 270,
    reloadTime: 2.7,
    price: 0,
    ammoPrice: 700,
    scoreGate: 0,
    upgrades: ["damage", "fireRate", "magazine", "reload", "arc"],
    fire: { kind: "arc", chain: { count: 3, reach: 95, share: 0.6 } },
  },
  // A hole in the air that drags the crowd together, then closes on it.
  vortex: {
    id: "vortex",
    name: t("Vortex cannon"),
    damage: 0,
    fireInterval: 1,
    pellets: 1,
    spread: 0,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 420,
    bulletLife: 0.7,
    pierce: 0,
    knockback: 0,
    magazine: 2,
    reserve: 12,
    maxReserve: 18,
    reloadTime: 2.6,
    price: 0,
    ammoPrice: 1100,
    scoreGate: 0,
    upgrades: ["damage", "magazine", "reload", "blast"],
    fire: { kind: "shell", blast: { radius: 80, damage: 15, playerDamage: 10, rivalDamage: 55, pull: { radius: 165, seconds: 1.3, speed: 210 } } },
  },
  // One rocket at a time and only a few to carry, each enough to clear half a street. It flies straight,
  // so it wants a clear line, and room between its burst and whoever fired it.
  rocketLauncher: {
    id: "rocketLauncher",
    name: t("Rocket launcher"),
    damage: 8,
    fireInterval: 0.4,
    pellets: 1,
    spread: 0.004,
    recoil: 0,
    maxRecoil: 0,
    bulletSpeed: 720,
    bulletLife: 1.4,
    pierce: 0,
    knockback: 500,
    magazine: 1,
    reserve: 7,
    maxReserve: 10,
    reloadTime: 1.9,
    price: 3000,
    ammoPrice: 1200,
    scoreGate: 6000,
    upgrades: ["damage", "reload", "blast"],
    fire: { kind: "rocket", blast: { radius: 115, damage: 30, playerDamage: 45 } },
  },
  // It takes its time to turn and roots whoever holds it nearly to the spot; then nothing gets near.
  minigun: {
    id: "minigun",
    name: t("Minigun"),
    damage: 1.1,
    fireInterval: 0.032,
    pellets: 1,
    spread: 0.085,
    recoil: 0.003,
    maxRecoil: 0.08,
    bulletSpeed: 920,
    bulletLife: 0.85,
    pierce: 0,
    knockback: 110,
    magazine: 200,
    reserve: 400,
    maxReserve: 600,
    reloadTime: 4.6,
    price: 3500,
    ammoPrice: 1100,
    scoreGate: 7000,
    upgrades: [...COMMON_UPGRADES, "spin"],
    fire: { kind: "bullet", spinUp: 1.5, walkSlow: 0.35 },
  },
};

/**
 * Every melee weapon.
 */
export const MELEE: Readonly<Record<TMeleeId, TMeleeSpec>> = {
  knife: { id: "knife", name: t("Knife"), damage: 2, reach: 30, arc: Math.PI / 2, cooldown: 0.45, swing: "stab", knockback: 90, price: 0, scoreGate: 0, boxOnly: false },
  bat: { id: "bat", name: t("Barbed bat"), damage: 4, reach: 38, arc: Math.PI * 0.8, cooldown: 0.6, swing: "slash", knockback: 220, price: 400, scoreGate: 700, boxOnly: false },
  spear: { id: "spear", name: t("Spear"), damage: 5, reach: 52, arc: Math.PI / 4, cooldown: 0.55, swing: "stab", knockback: 170, price: 600, scoreGate: 1200, boxOnly: false },
  axe: { id: "axe", name: t("Axe"), damage: 7, reach: 36, arc: Math.PI * 0.7, cooldown: 0.75, swing: "slash", knockback: 240, price: 800, scoreGate: 1600, boxOnly: false },
  guitar: { id: "guitar", name: t("Spiked guitar"), damage: 10, reach: 42, arc: Math.PI * 0.9, cooldown: 0.7, swing: "slash", knockback: 300, price: 0, scoreGate: 0, boxOnly: true },
  sawBat: { id: "sawBat", name: t("Saw bat"), damage: 12, reach: 40, arc: Math.PI * 0.75, cooldown: 0.65, swing: "slash", knockback: 280, price: 0, scoreGate: 0, boxOnly: true },
  machete: { id: "machete", name: t("Machete"), damage: 4, reach: 36, arc: Math.PI * 0.75, cooldown: 0.38, swing: "slash", knockback: 90, price: 700, scoreGate: 1300, boxOnly: false, crit: { chance: 0.1, times: 0 } },
  sledge: { id: "sledge", name: t("Sledgehammer"), damage: 11, reach: 42, arc: Math.PI * 0.6, cooldown: 1.05, swing: "slash", knockback: 520, price: 1100, scoreGate: 2200, boxOnly: false, quake: { radius: 70, share: 0.4 } },
  baton: { id: "baton", name: t("Shock baton"), damage: 5, reach: 38, arc: Math.PI * 0.7, cooldown: 0.55, swing: "slash", knockback: 120, price: 0, scoreGate: 0, boxOnly: true, shock: { seconds: 1, chain: { count: 3, reach: 90, share: 0.6 } } },
  katana: { id: "katana", name: t("Katana"), damage: 9, reach: 50, arc: Math.PI * 1.05, cooldown: 0.42, swing: "slash", knockback: 110, price: 0, scoreGate: 0, boxOnly: true, crit: { chance: 0.2, times: 0.5 } },
  // Held, not swung: it cuts for as long as it has fuel, and every kill tops it up.
  chainsaw: { id: "chainsaw", name: t("Chainsaw"), damage: 1.6, reach: 48, arc: Math.PI * 0.5, cooldown: 0, swing: "slash", knockback: 34, price: 2400, scoreGate: 3000, boxOnly: false, motor: { tick: 0.09, fuel: 6, refill: 0.7, perKill: 0.35, restart: 0.25, walkSlow: 0.85 } },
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
  damage: { name: t("Hollow points"), description: t("+20% damage"), step: 0.2, cap: null },
  fireRate: { name: t("Hair trigger"), description: t("+12% fire rate"), step: 0.12, cap: null },
  magazine: { name: t("Extended mag"), description: t("+25% magazine and reserve"), step: 0.25, cap: null },
  reload: { name: t("Speed loader"), description: t("+10% reload speed"), step: 0.1, cap: null },
  pierce: { name: t("Penetrator rounds"), description: t("Bullets pass through one more zombie"), step: 1, cap: 4 },
  accuracy: { name: t("Rifled barrel"), description: t("+15% accuracy"), step: 0.15, cap: null },
  pellets: { name: t("Wide choke"), description: t("+1 pellet per shot"), step: 1, cap: 6 },
  knockback: { name: t("Stopping power"), description: t("+35% knockback"), step: 0.35, cap: null },
  blast: { name: t("Heavier charge"), description: t("+20% blast radius"), step: 0.2, cap: null },
  burn: { name: t("Hotter fuel"), description: t("+30% burn"), step: 0.3, cap: null },
  bounce: { name: t("Hardened tips"), description: t("Nails glance off walls once more"), step: 1, cap: 4 },
  spin: { name: t("Greased bearings"), description: t("+25% spin-up speed"), step: 0.25, cap: null },
  charge: { name: t("Capacitors"), description: t("+20% charge speed"), step: 0.2, cap: null },
  arc: { name: t("Extra coils"), description: t("Lightning leaps to one more zombie"), step: 1, cap: 5 },
  chill: { name: t("Colder mix"), description: t("+25% chill time"), step: 0.25, cap: null },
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
