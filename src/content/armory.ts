import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "./defenses";
import type { TExplosive } from "./explosives";
import type { TModId } from "./mods";
import type { TPerkId } from "./perks";
import type { TSurvivorId } from "./survivors";
import type { TTrapKind } from "./traps";
import type { TGunId, TMeleeId } from "./weapons";

import { DEFENSES } from "./defenses";
import { EXPLOSIVES } from "./explosives";
import { MODS } from "./mods";
import { PERKS, TRAP_PERKS } from "./perks";
import { SURVIVORS } from "./survivors";
import { TRAPS } from "./traps";
import { GUNS, MELEE } from "./weapons";



/**
 * What the armory unlocks for good, by kind.
 */
interface TArmoryIds {
  readonly survivor: TSurvivorId;
  readonly gun: TGunId;
  readonly melee: TMeleeId;
  readonly perk: TPerkId;
  readonly station: "bench";
  readonly explosive: TExplosive;
  readonly trap: TTrapKind;
  readonly defense: TDefenseId;
  readonly mod: TModId;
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
}

/**
 * How an item is told about: its name, a line on what it does, and its color.
 */
type TPitch = Pick<TArmoryItem, "name" | "description" | "color"> & Partial<Pick<TArmoryItem, "note" | "brings" | "needs">>;

/**
 * Says where a weapon no wall sells turns up.
 */
const FROM_BOX = "From the mystery box";

/**
 * Builds an item.
 *
 * @param kind What kind of thing it unlocks
 * @param id Which
 * @param price The banked points it costs
 * @param pitch How it's told about
 * @returns The item
 */
function item<K extends TArmoryKind>(kind: K, id: TArmoryIds[K], price: number, pitch: TPitch): TArmoryItem {
  return { key: `${kind}:${id}` as TArmoryKey, kind, id, price, note: null, brings: [], needs: null, ...pitch };
}

/**
 * Builds a survivor's item, told about by what's special about them. What they start with is
 * unlocked with them, so the town has ammo for their gun.
 *
 * @param id The survivor
 * @param price The banked points they cost
 * @returns The item
 */
function survivor(id: TSurvivorId, price: number): TArmoryItem {
  const { name, benefit, start } = SURVIVORS[id];
  const gear = [
    ...(start.gun ? [{ key: `gun:${start.gun}`, name: GUNS[start.gun].name } as const] : []),
    ...(start.melee ? [{ key: `melee:${start.melee}`, name: MELEE[start.melee].name } as const] : []),
    ...(start.defense ? [{ key: `defense:${start.defense}`, name: DEFENSES[start.defense].name } as const] : []),
  ];

  return item("survivor", id, price, { name, description: benefit, color: "#f2e6c9", note: `Also unlocks: ${gear.map(thing => thing.name).join(", ")}`, brings: gear.map(thing => thing.key) });
}

/**
 * Builds a gun's item.
 *
 * @param id The gun
 * @param price The banked points it costs
 * @param description What it's about, in a line
 * @returns The item
 */
function gun(id: TGunId, price: number, description: string): TArmoryItem {
  return item("gun", id, price, { name: GUNS[id].name, description, color: "#ffb347", note: GUNS[id].price > 0 ? null : FROM_BOX });
}

/**
 * Builds a melee weapon's item.
 *
 * @param id The weapon
 * @param price The banked points it costs
 * @param description What it's about, in a line
 * @returns The item
 */
function melee(id: TMeleeId, price: number, description: string): TArmoryItem {
  return item("melee", id, price, { name: MELEE[id].name, description, color: "#d8dee4", note: MELEE[id].boxOnly ? FROM_BOX : null });
}

/**
 * Builds a perk's item, told about by its first rank.
 *
 * @param id The perk
 * @param price The banked points it costs
 * @returns The item
 */
function perk(id: TPerkId, price: number): TArmoryItem {
  const { name, color, ranks } = PERKS[id];

  return item("perk", id, price, { name, description: ranks[0]?.description ?? "", color });
}

/**
 * Builds a defense's item. The perk that makes it better is unlocked with it.
 *
 * @param id The defense
 * @param price The banked points it costs
 * @returns The item
 */
function defense(id: TDefenseId, price: number): TArmoryItem {
  const { name, color, description } = DEFENSES[id];

  const perk = TRAP_PERKS[id];

  return item("defense", id, price, { name, description, color, note: `Also unlocks: ${PERKS[perk].name}`, brings: [`perk:${perk}`] });
}

/**
 * Builds an explosive's item: every run starts with a few from then on, and stands sell more.
 *
 * @param id The explosive
 * @param price The banked points it costs
 * @param description What it's about, in a line
 * @returns The item
 */
function explosive(id: TExplosive, price: number, description: string): TArmoryItem {
  const { plural, start } = EXPLOSIVES[id];

  return item("explosive", id, price, { name: plural, description, color: "#a9c26b", note: `Start every run with ${start}` });
}

/**
 * Builds the item of a trap built into the town's streets.
 *
 * @param id The trap
 * @param price The banked points it costs
 * @param description What it's about, in a line
 * @returns The item
 */
function trap(id: TTrapKind, price: number, description: string): TArmoryItem {
  return item("trap", id, price, { name: TRAPS[id].name, description, color: TRAPS[id].color, note: "Street trap, switched on for points" });
}

/**
 * Builds a mod's item. Only the bench fits mods, so it comes first.
 *
 * @param id The mod
 * @param price The banked points it costs
 * @returns The item
 */
function mod(id: TModId, price: number): TArmoryItem {
  return item("mod", id, price, { name: MODS[id].name, description: MODS[id].description, color: "#b48cff", needs: "station:bench" });
}

/**
 * Everything the armory unlocks, cheapest first within each kind. A new player has Sam, the pistol
 * and the knife, and nothing else. A first run or two buys the cheapest; the dearest take many. Mods
 * that fit only a gun or two aren't sold: they come with those guns.
 */
export const ARMORY: readonly TArmoryItem[] = [
  survivor("lis", 3000),
  survivor("matt", 5000),
  survivor("shaun", 7500),
  survivor("nia", 14_000),
  survivor("boone", 25_000),
  survivor("rook", 45_000),
  survivor("vex", 70_000),
  gun("smg", 1500, "Light and fast, for a crowd up close"),
  gun("shotgun", 2500, "A wide blast that stops a rush"),
  gun("revolver", 4000, "Six heavy rounds, each through two zombies"),
  gun("sawedOff", 5000, "Two huge blasts, point-blank"),
  gun("burstRifle", 6500, "Three quick, careful rounds a pull"),
  gun("rifle", 8000, "Hard and steady at any range"),
  gun("nailGun", 9000, "A stream of nails that bounce off walls"),
  gun("crossbow", 10_000, "One bolt, through the whole line"),
  gun("sniper", 12_000, "One shot, through one long line of zombies"),
  gun("sweeper", 14_000, "An automatic shotgun that empties a street"),
  gun("machineGun", 17_000, "A hundred rounds, once it spins up"),
  gun("launcher", 20_000, "Lobs grenades into the thick of them"),
  gun("flamethrower", 23_000, "Sets everything in front of it burning"),
  gun("ripper", 26_000, "Fires saw blades that bounce off walls"),
  gun("railGun", 30_000, "Charges, then goes through everything"),
  gun("cryoGun", 35_000, "Freezes the crowd solid, to break apart"),
  gun("rocketLauncher", 40_000, "Few rockets, and each clears half a street"),
  gun("minigun", 45_000, "Two hundred rounds, once it turns"),
  gun("arcCaster", 50_000, "Lightning that leaps from zombie to zombie"),
  gun("vortex", 80_000, "Tears a hole that drags the crowd in, then bursts"),
  melee("bat", 1250, "A wide swing with a hard shove"),
  melee("spear", 2000, "A long stab that keeps them away"),
  melee("axe", 3000, "Slower, but it cuts deep"),
  melee("machete", 4500, "Quick cuts, now and then critical"),
  melee("guitar", 6000, "A wide swing that sends them flying"),
  melee("baton", 8000, "Its shock stuns, and leaps on"),
  melee("sledge", 9500, "Slow, and shakes the ground where it lands"),
  melee("sawBat", 11_000, "A bat with teeth that hits very hard"),
  melee("chainsaw", 15_000, "Held down, it cuts as long as it has fuel"),
  melee("katana", 20_000, "Wide, fast and often critical"),
  item("station", "bench", 1000, { name: "Upgrade bench", description: "Levels up the gun in hand, a card at a time", color: "#ffd24a", note: "By the start, and all over town" }),
  explosive("grenade", 1500, "Thrown at your aim, for a crowd"),
  explosive("mine", 2500, "Set at your feet, for what's coming"),
  trap("wires", 2500, "Shocks all who cross the street"),
  trap("fire", 4500, "Jets of flame that leave them burning"),
  trap("frost", 6500, "Slows them down and leaves them brittle"),
  defense("spikes", 1500),
  defense("vent", 5000),
  defense("turret", 8000),
  defense("boombox", 9500),
  defense("blades", 12_000),
  defense("tesla", 18_000),
  defense("mortar", 32_000),
  perk("quickHands", 1500),
  perk("heavyHitter", 2000),
  perk("lifeline", 2500),
  perk("toughSkin", 3500),
  perk("fleetFoot", 4000),
  perk("magnetism", 5000),
  perk("kickback", 6000),
  perk("berserker", 7000),
  perk("afterburner", 8000),
  perk("bloodthirst", 9000),
  perk("footwork", 10_000),
  perk("packMule", 12_000),
  perk("frenzy", 13_000),
  perk("secondWind", 14_000),
  perk("tinkerer", 16_000),
  perk("deadeye", 18_000),
  perk("luckyCharm", 30_000),
  mod("hammer", 2000),
  mod("scavenger", 3000),
  mod("ricochet", 4000),
  mod("frost", 5000),
  mod("incendiary", 6000),
  mod("keen", 7000),
  mod("executioner", 8000),
  mod("doubleTap", 9000),
  mod("slipstream", 10_000),
  mod("splinter", 11_000),
  mod("seeker", 13_000),
  mod("chain", 15_000),
  mod("explosive", 17_000),
  mod("midas", 20_000),
  mod("vacuum", 21_000),
];
