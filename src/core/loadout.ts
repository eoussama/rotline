import type { TNonEmptyArray, TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TExplosive } from "../content/explosives";
import type { TModId } from "../content/mods";
import type { TPerkId } from "../content/perks";
import type { TGunBase, TGunFire, TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TAmmo } from "./ammo";
import type { TStock } from "./armory";
import type { TRandom } from "./random";

import { isDefined } from "@eoussama/core";

import { DEFENSES } from "../content/defenses";
import { EVOLUTIONS } from "../content/evolutions";
import { EXPLOSIVE_KINDS, EXPLOSIVES } from "../content/explosives";
import { GUN_PARTS, gunParts } from "../content/gun-looks";
import { MODS, modsFor } from "../content/mods";
import { TIER_POWER, tierAt, tierPower, TIERS } from "../content/tiers";
import { BURSTING, GUNS, UPGRADES } from "../content/weapons";
import { addAmmo, createAmmo } from "./ammo";
import { FULL_STOCK, inStock, isFresh } from "./armory";
import { percent } from "./format";
import { pickDistinct } from "./random";
import { recordOf } from "./record";
import { decimal, fixed, t } from "./words";



/**
 * A gun's stats after its mods, evolution and upgrades.
 */
export type TGunStats = TGunBase;

/**
 * A gun the player carries.
 */
export interface TOwnedGun {
  readonly id: TGunId;
  readonly upgrades: readonly TUpgradeId[];
  /** The rules its shots follow, in the order they were bought */
  readonly mods: readonly TModId[];
  /** Whether it has evolved into its stronger form */
  readonly evolved: boolean;
  readonly ammo: TAmmo;
}

/**
 * What the bench offers to pick from: a rank of a stat upgrade, or a mod.
 */
export type TBenchPick
  = | { readonly kind: "upgrade"; readonly id: TUpgradeId }
    | { readonly kind: "mod"; readonly id: TModId }
    | { readonly kind: "evolution" };

/**
 * What the player carries: one or two guns, one of them in hand, and a melee weapon.
 */
export interface TLoadout {
  readonly guns: TNonEmptyArray<TOwnedGun>;
  /** The index of the gun in hand */
  readonly active: number;
  readonly melee: TMeleeId;
  /** The most guns carried at once */
  readonly slots: number;
  /** Explosives carried: grenades to throw, and sensor bombs to plant */
  readonly explosives: Readonly<Record<TExplosive, number>>;
  /** The most of each explosive carried at once: none while it's still locked */
  readonly pouch: Readonly<Record<TExplosive, number>>;
  /** How many defenses of each kind the player bought this run, each making the next dearer */
  readonly defenses: Readonly<Record<TDefenseId, number>>;
  /** Multiplies what defenses cost, such as with a perk */
  readonly defenseDiscount: number;
}

/**
 * The most guns carried at once, before any perk adds a slot.
 */
export const GUN_SLOTS = 2;

/**
 * How many upgrades the bench offers to pick from.
 */
export const UPGRADE_CHOICES = 3;

/**
 * Counts how many ranks of each upgrade a gun has taken.
 *
 * @param upgrades Its upgrades, in the order they were picked
 * @returns The ranks
 */
export function ranksOf(upgrades: readonly TUpgradeId[]): Readonly<Record<TUpgradeId, number>> {
  const ranks = Object.fromEntries(Object.keys(UPGRADES).map(upgrade => [upgrade, 0])) as Record<TUpgradeId, number>;

  for (const upgrade of upgrades) {
    ranks[upgrade]++;
  }

  return ranks;
}

/**
 * Applies a gun's mods, then its upgrades, to its base stats. Mods change the base, so upgrades
 * grow what they add. Upgrades go rank by rank: damage, the magazine and knockback grow by a share
 * of the base each, while fire rate, reload and accuracy speed up by a share of the base rate, so
 * times and spread shrink ever more slowly and never reach nothing. The parts its tier fits to it
 * come last.
 *
 * @param id The gun
 * @param upgrades Its upgrades, in the order they were picked
 * @param mods Its mods
 * @param evolved Whether it has evolved, which changes it after its mods
 * @returns The upgraded stats
 */
export function gunStats(id: TGunId, upgrades: readonly TUpgradeId[], mods: readonly TModId[] = [], evolved = false): TGunStats {
  const { upgrades: _pool, price: _price, ammoPrice: _ammoPrice, scoreGate: _gate, ...spec } = GUNS[id];
  const modded = mods.reduce<TGunStats>((stats, mod) => ({ ...stats, ...MODS[mod].apply(stats) }), spec);
  const base = evolved ? EVOLUTIONS[id].apply(modded) : modded;
  const ranks = ranksOf(upgrades);
  // Every tier the gun climbs makes each hit land harder, on top of its damage upgrades: its blast
  // and its burn too.
  const level = upgrades.length + mods.length + (evolved ? 1 : 0);
  const power = tierPower(level);
  const grown = (upgrade: TUpgradeId): number => (1 + UPGRADES[upgrade].step * ranks[upgrade]) * (upgrade === "damage" ? power : 1);

  const grownStats: TGunStats = {
    ...base,
    damage: base.damage * grown("damage"),
    fireInterval: base.fireInterval / grown("fireRate"),
    magazine: Math.round(base.magazine * grown("magazine")),
    reserve: Math.round(base.reserve * grown("magazine")),
    maxReserve: Math.round(base.maxReserve * grown("magazine")),
    reloadTime: base.reloadTime / grown("reload"),
    pierce: base.pierce + ranks.pierce * UPGRADES.pierce.step,
    spread: base.spread / grown("accuracy"),
    recoil: base.recoil / grown("accuracy"),
    maxRecoil: base.maxRecoil / grown("accuracy"),
    pellets: base.pellets + ranks.pellets * UPGRADES.pellets.step,
    knockback: base.knockback * grown("knockback"),
    fire: upgradedFire(base.fire, ranks, grown),
  };

  // Then whatever is fitted to it by that tier.
  return gunParts(id, level, evolved).reduce<TGunStats>((stats, part) => ({ ...stats, ...GUN_PARTS[part].apply?.(stats) }), grownStats);
}

/**
 * Gets a carried gun's stats, after its mods and upgrades.
 *
 * @param gun The gun
 * @returns The stats
 */
export function statsOf(gun: TOwnedGun): TGunStats {
  return gunStats(gun.id, gun.upgrades, gun.mods, gun.evolved);
}

/**
 * Gets what the parts fitted to a carried gun do for the player past the gun's own stats, while
 * it's in hand.
 *
 * @param gun The gun
 * @param what What they do: how hard melee hits land, or how far the player sees in the dark
 * @returns The factor to multiply it by
 */
export function partsBoost(gun: TOwnedGun, what: "melee" | "sight"): number {
  return gunParts(gun.id, levelOf(gun), gun.evolved).reduce((boost, part) => boost * (GUN_PARTS[part][what] ?? 1), 1);
}

/**
 * Gets a carried gun's name: its evolved form's, once it has evolved.
 *
 * @param gun The gun
 * @returns The name
 */
export function gunName(gun: TOwnedGun): string {
  return gun.evolved ? EVOLUTIONS[gun.id].name : GUNS[gun.id].name;
}

/**
 * Checks whether a gun can evolve: it hasn't yet, it has its evolution's mod, and the player owns
 * its perk.
 *
 * @param gun The gun
 * @param perks The perks the player owns
 * @returns Whether it can evolve
 */
export function canEvolve(gun: TOwnedGun, perks: ReadonlySet<TPerkId>): boolean {
  const { mod, perk } = EVOLUTIONS[gun.id];

  return !gun.evolved && gun.mods.includes(mod) && perks.has(perk);
}

/**
 * Applies a gun's upgrades to how it fires: a bigger, harder blast, longer and hotter burning,
 * more bounces, quicker spin-up and charge, more zombies arced to and a longer chill.
 *
 * @param fire How it fires, before upgrades
 * @param ranks The ranks it has taken of each upgrade
 * @param grown How far an upgrade's ranks grow its stat, as a factor
 * @returns How it fires, upgraded
 */
function upgradedFire(fire: TGunFire, ranks: Readonly<Record<TUpgradeId, number>>, grown: (upgrade: TUpgradeId) => number): TGunFire {
  const { blast, burn, bounces, spinUp, charge, chain, chill } = fire;

  return {
    ...fire,
    ...(blast && { blast: { ...blast, radius: blast.radius * grown("blast"), damage: blast.damage * grown("damage") } }),
    ...(burn && { burn: { ...burn, seconds: burn.seconds * grown("burn"), perSecond: burn.perSecond * grown("damage") } }),
    ...(isDefined(bounces) && { bounces: bounces + ranks.bounce * UPGRADES.bounce.step }),
    ...(isDefined(spinUp) && { spinUp: spinUp / grown("spin") }),
    ...(isDefined(charge) && { charge: charge / grown("charge") }),
    ...(chain && { chain: { ...chain, count: chain.count + ranks.arc * UPGRADES.arc.step } }),
    ...(chill && { chill: { ...chill, seconds: chill.seconds * grown("chill") } }),
  };
}

/**
 * Creates a freshly bought gun: full magazine and its starting reserve.
 *
 * @param id The gun
 * @returns The gun
 */
export function newGun(id: TGunId): TOwnedGun {
  const stats = gunStats(id, []);

  return { id, upgrades: [], mods: [], evolved: false, ammo: createAmmo(stats.magazine, stats.reserve, stats.maxReserve, stats.reloadTime) };
}

/**
 * The loadout a run starts with: a pistol, a knife, and a few of each explosive unlocked.
 *
 * @param stock What the player's runs can bring, everything when left out
 * @returns The loadout
 */
export function createLoadout(stock: TStock = FULL_STOCK): TLoadout {
  const amount = (count: (kind: TExplosive) => number): Record<TExplosive, number> => recordOf(EXPLOSIVE_KINDS, kind => (inStock(stock, "explosive", kind) ? count(kind) : 0));

  return { guns: [newGun("pistol")], active: 0, melee: "knife", slots: GUN_SLOTS, explosives: amount(kind => EXPLOSIVES[kind].start), pouch: amount(kind => EXPLOSIVES[kind].most), defenses: recordOf(Object.keys(DEFENSES) as TDefenseId[], () => 0), defenseDiscount: 1 };
}

/**
 * Counts a defense the player bought.
 *
 * @param loadout The loadout
 * @param id Which
 * @returns The new loadout
 */
export function countDefense(loadout: TLoadout, id: TDefenseId): TLoadout {
  return { ...loadout, defenses: { ...loadout.defenses, [id]: loadout.defenses[id] + 1 } };
}

/**
 * Uses up one explosive, if any is left.
 *
 * @param loadout The loadout
 * @param kind Which
 * @returns The new loadout, or `null` with none left
 */
export function spendExplosive(loadout: TLoadout, kind: TExplosive): TNullable<TLoadout> {
  const left = loadout.explosives[kind];

  return left > 0 ? { ...loadout, explosives: { ...loadout.explosives, [kind]: left - 1 } } : null;
}

/**
 * Adds explosives, never past the most carried, so none of a kind still locked.
 *
 * @param loadout The loadout
 * @param kind Which
 * @param count How many
 * @returns The new loadout
 */
export function stockExplosive(loadout: TLoadout, kind: TExplosive, count: number): TLoadout {
  return { ...loadout, explosives: { ...loadout.explosives, [kind]: Math.min(loadout.pouch[kind], loadout.explosives[kind] + count) } };
}

/**
 * Checks whether a gun's shots are all burst: shells and rockets, rather than bullets a mod has burst.
 *
 * @param fire How it fires
 * @param fire.kind The kind of shot
 * @returns Whether they are
 */
export function bursts({ kind }: TGunFire): boolean {
  return BURSTING.includes(kind);
}

/**
 * Checks whether the player carries anything that blows up: an explosive unlocked, whether or not one
 * is left, or a gun that fires shells or rockets.
 *
 * @param loadout The loadout
 * @returns Whether they do
 */
export function canBlowUp(loadout: TLoadout): boolean {
  return Object.values(loadout.pouch).some(most => most > 0) || loadout.guns.some(gun => bursts(statsOf(gun).fire));
}

/**
 * Gets the gun in hand.
 *
 * @param loadout The loadout
 * @returns The gun
 */
export function activeGun(loadout: TLoadout): TOwnedGun {
  return loadout.guns[loadout.active] ?? loadout.guns[0];
}

/**
 * Checks whether the loadout carries a gun.
 *
 * @param loadout The loadout
 * @param id The gun
 * @returns Whether it is carried
 */
export function owns(loadout: TLoadout, id: TGunId): boolean {
  return loadout.guns.some(gun => gun.id === id);
}

/**
 * Replaces the gun in hand with an updated copy.
 *
 * @param loadout The loadout
 * @param update Returns the updated gun
 * @returns The new loadout
 */
export function updateActiveGun(loadout: TLoadout, update: (gun: TOwnedGun) => TOwnedGun): TLoadout {
  const guns = loadout.guns.map((gun, index) => (index === loadout.active ? update(gun) : gun)) as TNonEmptyArray<TOwnedGun>;

  return { ...loadout, guns };
}

/**
 * Finds the slot after the gun in hand, back around to the first.
 *
 * @param loadout The loadout
 * @returns The slot
 */
function nextSlot(loadout: TLoadout): number {
  return (loadout.active + 1) % loadout.guns.length;
}

/**
 * Finds the gun swapping would bring to hand.
 *
 * @param loadout The loadout
 * @returns The gun, or `null` with only one carried
 */
export function otherGun(loadout: TLoadout): TNullable<TOwnedGun> {
  return loadout.guns.length < 2 ? null : loadout.guns[nextSlot(loadout)] ?? null;
}

/**
 * Switches to the other gun, if two are carried. Putting a gun away cancels its reload.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function swapGun(loadout: TLoadout): TLoadout {
  if (loadout.guns.length < 2) {
    return loadout;
  }

  const holstered = updateActiveGun(loadout, gun => ({ ...gun, ammo: { ...gun.ammo, reloading: 0 } }));

  return { ...holstered, active: nextSlot(loadout) };
}

/**
 * Adds magazines of ammo to the gun in hand, sized to its magazine.
 *
 * @param loadout The loadout
 * @param magazines How many magazines
 * @returns The new loadout
 */
export function collectAmmo(loadout: TLoadout, magazines: number): TLoadout {
  return updateActiveGun(loadout, gun => ({ ...gun, ammo: addAmmo(gun.ammo, gun.ammo.magazineSize * magazines) }));
}

/**
 * Takes a gun bought at a wall station: a free slot gets it, otherwise it replaces the gun in
 * hand. Either way it ends up in hand.
 *
 * @param loadout The loadout
 * @param id The gun bought
 * @returns The new loadout
 */
export function takeGun(loadout: TLoadout, id: TGunId): TLoadout {
  if (loadout.guns.length < loadout.slots) {
    return { ...loadout, guns: [...loadout.guns, newGun(id)], active: loadout.guns.length };
  }

  return updateActiveGun(loadout, () => newGun(id));
}

/**
 * Refills a carried gun's ammo: a full magazine and the most it can carry.
 *
 * @param loadout The loadout
 * @param id The gun
 * @returns The new loadout
 */
export function refillGun(loadout: TLoadout, id: TGunId): TLoadout {
  const guns = loadout.guns.map((gun) => {
    if (gun.id !== id) {
      return gun;
    }

    const stats = statsOf(gun);

    return { ...gun, ammo: { ...gun.ammo, magazine: stats.magazine, reserve: stats.maxReserve, reloading: 0 } };
  }) as TNonEmptyArray<TOwnedGun>;

  return { ...loadout, guns };
}

/**
 * Puts a round back in a carried gun's magazine, up to its size, such as for a kill with a mod. One
 * that fills it ends its reload.
 *
 * @param loadout The loadout
 * @param id The gun
 * @returns The new loadout
 */
export function refundRound(loadout: TLoadout, id: TGunId): TLoadout {
  const guns = loadout.guns.map((gun) => {
    const magazine = Math.min(gun.ammo.magazineSize, gun.ammo.magazine + 1);

    return gun.id === id ? { ...gun, ammo: { ...gun.ammo, magazine, reloading: magazine === gun.ammo.magazineSize ? 0 : gun.ammo.reloading } } : gun;
  }) as TNonEmptyArray<TOwnedGun>;

  return { ...loadout, guns };
}

/**
 * Gets a gun's level: how many upgrades and mods it has taken. It has no top.
 *
 * @param gun The gun
 * @returns The level
 */
export function levelOf(gun: TOwnedGun): number {
  return gun.upgrades.length + gun.mods.length + (gun.evolved ? 1 : 0);
}

/**
 * Says what a gun gains as it levels up: at a new tier every hit lands that much harder, and whatever
 * is fitted to it as it changes its look.
 *
 * @param was The gun before
 * @param level Its level after
 * @param evolved Whether it has evolved after
 * @returns The line, or `null` with nothing to say
 */
export function levelBrings(was: TOwnedGun, level: number, evolved: boolean): TNullable<string> {
  const had = gunParts(was.id, levelOf(was), was.evolved);
  const fitted = gunParts(was.id, level, evolved).filter(part => !had.includes(part)).map(part => t("{part}: {does}", { part: GUN_PARTS[part].name, does: GUN_PARTS[part].description }));
  const lines = [...(tierAt(level) > tierAt(levelOf(was)) ? [t("Every hit lands {share} harder", { share: percent(TIER_POWER - 1) })] : []), ...fitted];

  return lines.length > 0 ? lines.join(". ") : null;
}

/**
 * The first tier whose levels each earn a mod: silver, then every tier after.
 */
const MOD_TIER = 2;

/**
 * Counts the mods a gun has earned by a level: one for each tier from silver it has reached.
 *
 * @param level The gun's level
 * @returns How many mods
 */
export function modsEarned(level: number): number {
  return TIERS.slice(MOD_TIER).filter(tier => level >= tier.from).length;
}

/**
 * Lists everything the bench could offer for a gun's next level: mods it hasn't taken, when that
 * level earns one it doesn't have yet, such as on reaching a new tier; otherwise, or with too few
 * of those left or unlocked to choose from, stat upgrades.
 *
 * @param gun The gun
 * @param stock What the player's runs can bring
 * @returns The picks
 */
function benchPicks(gun: TOwnedGun, stock: TStock): readonly TBenchPick[] {
  const mods = modsEarned(levelOf(gun) + 1) > gun.mods.length
    ? modsFor(GUNS[gun.id]).filter(mod => !gun.mods.includes(mod) && inStock(stock, "mod", mod))
    : [];

  return [
    ...mods.map(id => ({ kind: "mod", id } as const)),
    ...(mods.length < UPGRADE_CHOICES ? openUpgrades(gun).map(id => ({ kind: "upgrade", id } as const)) : []),
  ];
}

/**
 * Rolls what the bench offers for a gun's next level. A gun that can evolve is offered its evolution
 * first, a mod just unlocked is always on a card, and other mods come before stat upgrades. Rolled
 * again, one card at least is another.
 *
 * @param gun The gun
 * @param random The random generator
 * @param perks The perks the player owns, which an evolution needs
 * @param stock What the player's runs can bring
 * @param shown The cards already on show, when rolling again
 * @returns Up to {@link UPGRADE_CHOICES} distinct picks
 */
export function rollBench(gun: TOwnedGun, random: TRandom, perks: ReadonlySet<TPerkId> = new Set(), stock: TStock = FULL_STOCK, shown: readonly TBenchPick[] = []): TBenchPick[] {
  const isShown = (pick: TBenchPick): boolean => shown.some(card => card.kind !== "evolution" && pick.kind !== "evolution" && card.id === pick.id);
  const isNew = (pick: TBenchPick): boolean => pick.kind === "mod" && isFresh(stock, "mod", pick.id);
  const open = benchPicks(gun, stock);
  const first: readonly TBenchPick[] = canEvolve(gun, perks) ? [{ kind: "evolution" }] : [];

  const another = shown.length > 0 ? pickDistinct(open.filter(pick => !isShown(pick)), 1, random) : [];
  const rest = open.filter(pick => !another.includes(pick));

  const drawn = (kind: TBenchPick["kind"]): TBenchPick[] => pickDistinct(rest.filter(pick => pick.kind === kind && !isNew(pick)), UPGRADE_CHOICES, random);

  return [...first, ...another, ...rest.filter(isNew), ...drawn("mod"), ...drawn("upgrade")].slice(0, UPGRADE_CHOICES);
}

/**
 * Checks whether rolling the bench's cards again could bring anything else.
 *
 * @param gun The gun
 * @param picks The cards on offer
 * @param stock What the player's runs can bring
 * @returns Whether it could
 */
export function canReroll(gun: TOwnedGun, picks: readonly TBenchPick[], stock: TStock): boolean {
  return benchPicks(gun, stock).length > picks.filter(pick => pick.kind !== "evolution").length;
}

/**
 * Lists the upgrades a gun can still take, leaving out any it has taken every rank of.
 *
 * @param gun The gun
 * @returns The upgrades
 */
function openUpgrades(gun: TOwnedGun): TUpgradeId[] {
  const ranks = ranksOf(gun.upgrades);

  return GUNS[gun.id].upgrades.filter(upgrade => !isMaxed(upgrade, ranks[upgrade]));
}

/**
 * Checks whether an upgrade has reached its top rank, if it has one.
 *
 * @param upgrade The upgrade
 * @param rank The ranks taken of it
 * @returns Whether it has no more ranks to take
 */
export function isMaxed(upgrade: TUpgradeId, rank: number): boolean {
  const { cap } = UPGRADES[upgrade];

  return cap !== null && rank >= cap;
}

/**
 * A stat an upgrade changes, before and after it, written out to show.
 */
export interface TStatChange {
  readonly label: string;
  readonly before: string;
  readonly after: string;
  /** How much it changes, such as `+20%`, or `+1` for a small count, or `null` when it doesn't */
  readonly gain: TNullable<string>;
}

/**
 * How an upgrade's stat is read off a gun's stats, and written.
 */
interface TStatLook {
  readonly label: string;
  readonly read: (stats: TGunStats) => number;
  readonly show: (value: number) => string;
}

/**
 * The stat each upgrade changes, and how it's written.
 */
const UPGRADE_STATS: Readonly<Record<TUpgradeId, TStatLook>> = {
  damage: { label: t("Damage"), read: hitDamage, show: value => fixed(value, 2) },
  fireRate: { label: t("Fire rate"), read: stats => 1 / stats.fireInterval, show: value => `${fixed(value, 1)}/s` },
  magazine: { label: t("Magazine"), read: stats => stats.magazine, show: String },
  reload: { label: t("Reload"), read: stats => stats.reloadTime, show: value => `${fixed(value, 2)} s` },
  pierce: { label: t("Pierce"), read: stats => stats.pierce, show: String },
  accuracy: { label: t("Spread"), read: stats => (stats.spread * 180) / Math.PI, show: value => `${fixed(value, 1)}°` },
  pellets: { label: t("Pellets"), read: stats => stats.pellets, show: String },
  knockback: { label: t("Knockback"), read: stats => stats.knockback, show: value => String(Math.round(value)) },
  blast: { label: t("Blast"), read: stats => stats.fire.blast?.radius ?? 0, show: value => String(Math.round(value)) },
  burn: { label: t("Burns for"), read: stats => stats.fire.burn?.seconds ?? 0, show: value => `${fixed(value, 1)} s` },
  bounce: { label: t("Bounces"), read: stats => stats.fire.bounces ?? 0, show: String },
  spin: { label: t("Spin-up"), read: stats => stats.fire.spinUp ?? 0, show: value => `${fixed(value, 2)} s` },
  charge: { label: t("Charge"), read: stats => stats.fire.charge ?? 0, show: value => `${fixed(value, 2)} s` },
  arc: { label: t("Arcs to"), read: stats => stats.fire.chain?.count ?? 0, show: String },
  chill: { label: t("Chills for"), read: stats => stats.fire.chill?.seconds ?? 0, show: value => `${fixed(value, 1)} s` },
};

/**
 * Counts below this go up by the count, such as `+1`, rather than by a share.
 */
const SMALL_COUNT = 5;

/**
 * Says how much a stat changes: by the count for a small count, such as one more pierce, and
 * otherwise by a share of what it was, such as `+20%` or `-12%`.
 *
 * @param before The stat before
 * @param after The stat after
 * @returns The change, or `null` when there's none
 */
export function statGain(before: number, after: number): TNullable<string> {
  if (after === before) {
    return null;
  }

  if ((Number.isInteger(before) && Number.isInteger(after) && before < SMALL_COUNT) || before === 0) {
    const change = after - before;

    return `${change > 0 ? "+" : "-"}${decimal(Math.abs(Number(change.toFixed(2))))}`;
  }

  const share = Math.round((after / before - 1) * 100);

  return share === 0 ? null : `${share > 0 ? "+" : "-"}${percent(Math.abs(share) / 100)}`;
}

/**
 * Gets the damage a gun's shot deals where it lands: a shell's or a rocket's burst, or a bullet's hit.
 *
 * @param stats The gun's stats
 * @returns The damage
 */
export function hitDamage(stats: TGunStats): number {
  return bursts(stats.fire) && stats.fire.blast ? stats.fire.blast.damage : stats.damage;
}

/**
 * Shows what an upgrade would change on a gun: its stat now, and once the upgrade is taken.
 *
 * @param gun The gun
 * @param upgrade The upgrade
 * @returns The stat, before and after
 */
export function previewUpgrade(gun: TOwnedGun, upgrade: TUpgradeId): TStatChange {
  const { label, read, show } = UPGRADE_STATS[upgrade];
  const before = read(statsOf(gun));
  const after = read(statsOf({ ...gun, upgrades: [...gun.upgrades, upgrade] }));

  return { label, before: show(before), after: show(after), gain: statGain(before, after) };
}

/**
 * Applies an upgrade to the gun in hand. Its ammo follows the new stats: a bigger magazine or
 * reserve raises the limits, and a faster reload applies from the next one.
 *
 * @param loadout The loadout
 * @param upgrade The upgrade
 * @returns The new loadout
 */
export function upgradeActiveGun(loadout: TLoadout, upgrade: TUpgradeId): TLoadout {
  return improveActiveGun(loadout, gun => ({ ...gun, upgrades: [...gun.upgrades, upgrade] }));
}

/**
 * Fits a mod to the gun in hand.
 *
 * @param loadout The loadout
 * @param mod The mod
 * @returns The new loadout
 */
export function modActiveGun(loadout: TLoadout, mod: TModId): TLoadout {
  return improveActiveGun(loadout, gun => ({ ...gun, mods: [...gun.mods, mod] }));
}

/**
 * Evolves the gun in hand into its stronger form.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function evolveActiveGun(loadout: TLoadout): TLoadout {
  return improveActiveGun(loadout, gun => ({ ...gun, evolved: true }));
}

/**
 * Improves the gun in hand, its ammo following its new stats.
 *
 * @param loadout The loadout
 * @param improve What changes on the gun
 * @returns The new loadout
 */
function improveActiveGun(loadout: TLoadout, improve: (gun: TOwnedGun) => TOwnedGun): TLoadout {
  return updateActiveGun(loadout, (before) => {
    const gun = improve(before);
    const stats = statsOf(gun);
    const grown = stats.magazine - gun.ammo.magazineSize;

    return {
      ...gun,
      ammo: {
        ...gun.ammo,
        magazineSize: stats.magazine,
        magazine: gun.ammo.magazine + Math.max(grown, 0),
        maxReserve: stats.maxReserve,
        reloadTime: stats.reloadTime,
        reloading: Math.min(gun.ammo.reloading, stats.reloadTime),
      },
    };
  });
}

/**
 * Refills every carried gun: a full magazine and the most it can carry, and every explosive unlocked.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function refillAll(loadout: TLoadout): TLoadout {
  return { ...refillGuns(loadout), explosives: loadout.pouch };
}

/**
 * Gets someone who's back in a match ready for more: every carried gun refilled, and as many of each explosive
 * as they'd start with, should they have fewer.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
export function rearm(loadout: TLoadout): TLoadout {
  const { explosives, pouch } = loadout;

  return { ...refillGuns(loadout), explosives: recordOf(EXPLOSIVE_KINDS, kind => Math.max(explosives[kind], Math.min(pouch[kind], EXPLOSIVES[kind].start))) };
}

/**
 * Refills every carried gun: a full magazine and the most it can carry.
 *
 * @param loadout The loadout
 * @returns The new loadout
 */
function refillGuns(loadout: TLoadout): TLoadout {
  return loadout.guns.reduce((filled, gun) => refillGun(filled, gun.id), loadout);
}
