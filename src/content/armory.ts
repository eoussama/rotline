import type { TNullable } from "@eoussama/core";
import type { TWallTier } from "./building";
import type { TCompanionId } from "./companions";
import type { TDeed, TDeedId } from "./deeds";
import type { TDefenseId } from "./defenses";
import type { TExplosive } from "./explosives";
import type { TModId } from "./mods";
import type { TPerkId } from "./perks";
import type { TSurvivorId } from "./survivors";
import type { TThreatId } from "./threat";
import type { TTrapKind } from "./traps";
import type { TVehicleId } from "./vehicles";
import type { TGunId, TMeleeId } from "./weapons";

import { percent } from "../core/format";
import { inSentence, t } from "../core/words";
import { WALL_TIERS, WALLS } from "./building";
import { COMPANIONS } from "./companions";
import { DEFENSES } from "./defenses";
import { EXPLOSIVES } from "./explosives";
import { MODS } from "./mods";
import { PACK_PERK, PERKS, TRAP_PERKS } from "./perks";
import { SURVIVORS } from "./survivors";
import { THREAT_EFFECTS, THREAT_IDS, THREAT_PRICES } from "./threat";
import { TRAPS } from "./traps";
import { VEHICLE_IDS, VEHICLES } from "./vehicles";
import { GUNS, MELEE } from "./weapons";



/**
 * What the armory unlocks for good, by kind.
 */
interface TArmoryIds {
  readonly survivor: TSurvivorId;
  readonly companion: TCompanionId;
  readonly gun: TGunId;
  readonly melee: TMeleeId;
  readonly perk: TPerkId;
  readonly station: "bench" | "chest" | "garage";
  readonly explosive: TExplosive;
  readonly trap: TTrapKind;
  readonly defense: TDefenseId;
  readonly wall: TWallTier;
  readonly vehicle: TVehicleId;
  readonly mod: TModId;
  readonly threat: TThreatId;
}

/**
 * The kinds of thing the armory unlocks.
 */
export type TArmoryKind = keyof TArmoryIds;

/**
 * Names one thing the armory unlocks, such as `gun:sniper`, which is how it's saved.
 */
export type TArmoryKey = { [K in TArmoryKind]: `${K}:${TArmoryIds[K]}` }[TArmoryKind];

/**
 * One thing the armory unlocks: until then it turns up nowhere in a run.
 */
export interface TArmoryItem {
  readonly key: TArmoryKey;
  readonly kind: TArmoryKind;
  /** Which of its kind, such as `sniper` */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Where it turns up or what comes along with it, where that needs saying */
  readonly note: TNullable<string>;
  readonly color: string;
  /** What else it unlocks */
  readonly brings: readonly TArmoryKey[];
  /** What has to be unlocked before it, being no use without, or `null` */
  readonly needs: TNullable<TArmoryKey>;
  /** The banked points it costs */
  readonly price: number;
  /** What the player has to get done before they can have it, or `null` for what only takes points */
  readonly deed: TNullable<TDeed>;
}

/**
 * How an item is told about: its name, a line on what it does, and its color.
 */
type TPitch = Pick<TArmoryItem, "name" | "description" | "color"> & Partial<Pick<TArmoryItem, "note" | "brings" | "needs">>;

/**
 * Says where a weapon no wall sells turns up.
 */
const FROM_BOX = t("From the mystery box");

/**
 * Builds what has to be done for an item.
 *
 * @param id What
 * @param target How much of it
 * @returns It
 */
function after(id: TDeedId, target: number): TDeed {
  return { id, target };
}

/**
 * Builds an item.
 *
 * @param kind What kind of thing it unlocks
 * @param id Which
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param pitch How it's told about
 * @returns The item
 */
function item<K extends TArmoryKind>(kind: K, id: TArmoryIds[K], price: number, deed: TArmoryItem["deed"], pitch: TPitch): TArmoryItem {
  return { key: `${kind}:${id}` as TArmoryKey, kind, id, price, deed, note: null, brings: [], needs: null, ...pitch };
}

/**
 * Builds a survivor's item, told about by what's special about them. What they start with is
 * unlocked with them, so the town has ammo for their gun.
 *
 * @param id The survivor
 * @param price The banked points they cost
 * @param deed What has to be done for them
 * @returns The item
 */
function survivor(id: TSurvivorId, price: number, deed: TArmoryItem["deed"]): TArmoryItem {
  const { name, benefit, start } = SURVIVORS[id];
  const gear = [
    ...(start.gun ? [{ key: `gun:${start.gun}`, name: GUNS[start.gun].name } as const] : []),
    ...(start.melee ? [{ key: `melee:${start.melee}`, name: MELEE[start.melee].name } as const] : []),
    ...(start.defense ? [{ key: `defense:${start.defense}`, name: DEFENSES[start.defense].name } as const] : []),
  ];

  return item("survivor", id, price, deed, { name, description: benefit, color: "#f2e6c9", note: t("Also unlocks: {names}", { names: gear.map(thing => thing.name).join(", ") }), brings: gear.map(thing => thing.key) });
}

/**
 * Builds a gun's item.
 *
 * @param id The gun
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param description What it's about, in a line
 * @returns The item
 */
function gun(id: TGunId, price: number, deed: TArmoryItem["deed"], description: string): TArmoryItem {
  return item("gun", id, price, deed, { name: GUNS[id].name, description, color: "#ffb347", note: GUNS[id].price > 0 ? null : FROM_BOX });
}

/**
 * Builds a melee weapon's item.
 *
 * @param id The weapon
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param description What it's about, in a line
 * @returns The item
 */
function melee(id: TMeleeId, price: number, deed: TArmoryItem["deed"], description: string): TArmoryItem {
  return item("melee", id, price, deed, { name: MELEE[id].name, description, color: "#d8dee4", note: MELEE[id].boxOnly ? FROM_BOX : null });
}

/**
 * Builds a perk's item, told about by its first rank.
 *
 * @param id The perk
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @returns The item
 */
function perk(id: TPerkId, price: number, deed: TArmoryItem["deed"]): TArmoryItem {
  const { name, color, ranks } = PERKS[id];

  return item("perk", id, price, deed, { name, description: ranks[0]?.description ?? "", color });
}

/**
 * Builds a defense's item. The perk that makes it better is unlocked with it.
 *
 * @param id The defense
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @returns The item
 */
function defense(id: TDefenseId, price: number, deed: TArmoryItem["deed"]): TArmoryItem {
  const { name, color, description } = DEFENSES[id];

  const perk = TRAP_PERKS[id];

  return item("defense", id, price, deed, { name, description, color, note: t("Also unlocks: {names}", { names: PERKS[perk].name }), brings: [`perk:${perk}`] });
}

/**
 * Builds an explosive's item: every run starts with a few from then on, and stands sell more.
 *
 * @param id The explosive
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param description What it's about, in a line
 * @returns The item
 */
function explosive(id: TExplosive, price: number, deed: TArmoryItem["deed"], description: string): TArmoryItem {
  const { plural, start } = EXPLOSIVES[id];

  return item("explosive", id, price, deed, { name: plural, description, color: "#a9c26b", note: t("Start every run with {count}", { count: start }) });
}

/**
 * Builds the item of a trap built into the town's streets.
 *
 * @param id The trap
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param description What it's about, in a line
 * @returns The item
 */
function trap(id: TTrapKind, price: number, deed: TArmoryItem["deed"], description: string): TArmoryItem {
  return item("trap", id, price, deed, { name: TRAPS[id].name, description, color: TRAPS[id].color, note: t("Street trap, switched on for points") });
}

/**
 * Builds a make of wall's item. Each is made over from the one before, so that one comes first.
 *
 * @param id The make
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @returns The item
 */
function wall(id: TWallTier, price: number, deed: TArmoryItem["deed"]): TArmoryItem {
  const { name, description, color } = WALLS[id];
  const before = WALL_TIERS[WALL_TIERS.indexOf(id) - 1];

  return item("wall", id, price, deed, { name, description, color, note: before ? t("Made over from {walls}", { walls: inSentence(WALLS[before].name) }) : t("Built anywhere, a tile at a time, for points"), needs: before ? `wall:${before}` : null });
}

/**
 * Builds the item of a make of car, which opens its driver's door. They come one after another, from the easiest to
 * drive.
 *
 * @param id The make
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @param description What it's about, in a line
 * @returns The item
 */
function vehicle(id: TVehicleId, price: number, deed: TArmoryItem["deed"], description: string): TArmoryItem {
  const before = VEHICLE_IDS[VEHICLE_IDS.indexOf(id) - 1];

  return item("vehicle", id, price, deed, { name: VEHICLES[id].name, description, color: "#8fb7d6", note: t("Parked about town, most of them out of gas or short of a part"), needs: before ? `vehicle:${before}` : null });
}

/**
 * Builds a mod's item. Only the bench fits mods, so it comes first.
 *
 * @param id The mod
 * @param price The banked points it costs
 * @param deed What has to be done for it, or `null`
 * @returns The item
 */
function mod(id: TModId, price: number, deed: TArmoryItem["deed"]): TArmoryItem {
  return item("mod", id, price, deed, { name: MODS[id].name, description: MODS[id].description, color: "#b48cff", needs: "station:bench" });
}

/**
 * Builds a tier of threat's item. Each opens the next: they're what's left to buy once there's nothing
 * else, and each pays more of what it makes harder to earn.
 *
 * @param id The tier
 * @returns The item
 */
function threat(id: TThreatId): TArmoryItem {
  const tier = Number(id);
  const { health, blows, pay } = THREAT_EFFECTS;

  return item("threat", id, THREAT_PRICES.first + THREAT_PRICES.each * (tier - 1), null, {
    name: t("Threat {tier}", { tier }),
    description: t("Zombies {health} tougher that hit {blows} harder. Runs bank {pay} more", { health: percent(health * tier), blows: percent(blows * tier), pay: percent(pay * tier) }),
    color: "#e0443a",
    note: t("Picked before a run, or left off"),
    needs: tier > 1 ? `threat:${tier - 1}` : null,
  });
}

/**
 * Everything the armory unlocks, cheapest first within each kind. A new player has Sam, the pistol
 * and the knife, and nothing else. Even a poor first run buys the bench; from then on a run buys a
 * thing or two, or saves toward one, and the dearest take several. All but a few of the first ask for
 * something done along the way too, no more than earning what they cost tends to bring, so it's the runs
 * that differ rather than how many it takes. Mods that fit only a gun or two aren't sold: they come with
 * those guns.
 */
export const ARMORY: readonly TArmoryItem[] = [
  survivor("lis", 9000, after("runner", 25)),
  survivor("matt", 17_000, after("melee", 50)),
  survivor("shaun", 27_000, after("crawler", 50)),
  survivor("nia", 55_000, after("seconds", 720)),
  survivor("boone", 90_000, after("ember", 50)),
  survivor("rook", 155_000, after("round", 15)),
  survivor("vex", 220_000, after("criticals", 600)),
  item("companion", "pug", 25_000, after("hound", 25), { name: COMPANIONS.pug.name, description: COMPANIONS.pug.description, color: "#e3bd8b", note: t("Also unlocks: {names}", { names: PERKS[PACK_PERK].name }), brings: [`perk:${PACK_PERK}`] }),
  gun("smg", 4000, null, t("Light and fast, for a crowd up close")),
  gun("shotgun", 7000, after("round", 5), t("A wide blast that stops a rush")),
  gun("revolver", 13_000, after("criticals", 40), t("Six heavy rounds, each through two zombies")),
  gun("sawedOff", 17_000, after("bloater", 15), t("Two huge blasts, point-blank")),
  gun("burstRifle", 23_000, after("kills", 400), t("Three quick, careful rounds a pull")),
  gun("rifle", 29_000, after("round", 9), t("Hard and steady at any range")),
  gun("nailGun", 33_000, after("doors", 15), t("A stream of nails that bounce off walls")),
  gun("crossbow", 37_000, after("leaper", 35), t("One bolt, through the whole line")),
  gun("sniper", 45_000, after("criticals", 150), t("One shot, through one long line of zombies")),
  gun("sweeper", 55_000, after("hound", 45), t("An automatic shotgun that empties a street")),
  gun("machineGun", 65_000, after("kills", 1200), t("A hundred rounds, once it spins up")),
  gun("launcher", 75_000, after("blown", 120), t("Lobs grenades into the thick of them")),
  gun("flamethrower", 85_000, after("ember", 45), t("Sets everything in front of it burning")),
  gun("ripper", 95_000, after("bosses", 5), t("Fires saw blades that bounce off walls")),
  gun("railGun", 110_000, after("brute", 25), t("Charges, then goes through everything")),
  gun("cryoGun", 125_000, after("seconds", 1080), t("Freezes the crowd solid, to break apart")),
  gun("rocketLauncher", 138_000, after("blown", 250), t("Few rockets, and each clears half a street")),
  gun("minigun", 150_000, after("kills", 2500), t("Two hundred rounds, once it turns")),
  gun("arcCaster", 165_000, after("round", 18), t("Lightning that leaps from zombie to zombie")),
  gun("vortex", 250_000, after("bosses", 12), t("Tears a hole that drags the crowd in, then bursts")),
  melee("bat", 2500, null, t("A wide swing with a hard shove")),
  melee("spear", 5500, after("melee", 20), t("A long stab that keeps them away")),
  melee("axe", 9000, after("doors", 5), t("Slower, but it cuts deep")),
  melee("machete", 15_000, after("runner", 45), t("Quick cuts, now and then critical")),
  melee("guitar", 21_000, after("streak", 25), t("A wide swing that sends them flying")),
  melee("baton", 29_000, after("screamer", 6), t("Its shock stuns, and leaps on")),
  melee("sledge", 35_000, after("brute", 7), t("Slow, and shakes the ground where it lands")),
  melee("sawBat", 40_000, after("melee", 120), t("A bat with teeth that hits very hard")),
  melee("chainsaw", 55_000, after("butcher", 3), t("Held down, it cuts as long as it has fuel")),
  melee("katana", 75_000, after("melee", 300), t("Wide, fast and often critical")),
  item("station", "bench", 1000, null, { name: t("Upgrade bench"), description: t("Levels up the gun in hand, a card at a time"), color: "#ffd24a", note: t("By the start, and all over town") }),
  item("station", "chest", 6000, after("coins", 60), { name: t("Supply chests"), description: t("Points, ammo and healing, free to take"), color: "#9fd46a", note: t("Behind the barricades, each opens once a run") }),
  item("station", "garage", 45_000, after("ranOver", 25), { name: t("Repair station"), description: t("Fixes and fills the car you pull up in, and builds things into it"), color: "#7fd0c0", note: t("A few about town, by the curb"), needs: "vehicle:pickup" }),
  explosive("grenade", 4000, null, t("Thrown at your aim, for a crowd")),
  explosive("mine", 7000, after("blown", 10), t("Set at your feet, for what's coming")),
  trap("wires", 7000, after("goals", 2), t("Shocks all who cross the street")),
  trap("fire", 15_000, after("ember", 8), t("Jets of flame that leave them burning")),
  trap("frost", 23_000, after("spitter", 20), t("Slows them down and leaves them brittle")),
  defense("spikes", 4000, after("kills", 60)),
  defense("vent", 17_000, after("bloater", 15)),
  defense("turret", 29_000, after("seconds", 600)),
  defense("boombox", 35_000, after("screamer", 8)),
  defense("blades", 45_000, after("crawler", 80)),
  defense("tesla", 70_000, after("elites", 15)),
  defense("mortar", 115_000, after("gravecaller", 20)),
  wall("wood", 6000, after("doors", 3)),
  wall("steel", 25_000, after("riot", 6)),
  wall("concrete", 60_000, after("round", 12)),
  vehicle("pickup", 21_000, after("coins", 200), t("Easy to drive, with room for three on its bed")),
  vehicle("sports", 58_000, after("ranOver", 50), t("The fastest there is, if you can hold it")),
  vehicle("truck", 95_000, after("ranOver", 150), t("Slow to get going, and little stops it")),
  perk("quickHands", 4000, null),
  perk("heavyHitter", 5500, after("criticals", 15)),
  perk("lifeline", 7000, after("round", 6)),
  perk("toughSkin", 11_000, after("seconds", 360)),
  perk("fleetFoot", 13_000, after("runner", 40)),
  perk("magnetism", 17_000, after("coins", 160)),
  perk("kickback", 21_000, after("crawler", 40)),
  perk("berserker", 25_000, after("melee", 80)),
  perk("afterburner", 29_000, after("ember", 16)),
  perk("bloodthirst", 33_000, after("kills", 600)),
  perk("footwork", 37_000, after("goals", 10)),
  perk("packMule", 45_000, after("round", 10)),
  perk("frenzy", 50_000, after("abilities", 15)),
  perk("secondWind", 55_000, after("escapes", 1)),
  perk("tinkerer", 60_000, after("evolutions", 1)),
  perk("deadeye", 70_000, after("criticals", 300)),
  perk("bloodMoney", 90_000, after("spent", 60_000)),
  perk("luckyCharm", 110_000, after("spins", 15)),
  mod("hammer", 5500, after("kills", 100)),
  mod("scavenger", 9000, after("coins", 80)),
  mod("ricochet", 13_000, after("goals", 4)),
  mod("frost", 17_000, after("spitter", 12)),
  mod("incendiary", 21_000, after("ember", 12)),
  mod("keen", 25_000, after("criticals", 80)),
  mod("executioner", 29_000, after("butcher", 1)),
  mod("doubleTap", 33_000, after("streak", 40)),
  mod("slipstream", 37_000, after("runner", 100)),
  mod("splinter", 40_000, after("bloater", 35)),
  mod("seeker", 50_000, after("leaper", 50)),
  mod("chain", 55_000, after("elites", 12)),
  mod("explosive", 65_000, after("blown", 80)),
  mod("midas", 75_000, after("coins", 800)),
  mod("vacuum", 80_000, after("gravecaller", 12)),
  ...THREAT_IDS.map(threat),
];
