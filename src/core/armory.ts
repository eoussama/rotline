import type { TNullable } from "@eoussama/core";
import type { TArmoryItem, TArmoryKey, TArmoryKind } from "../content/armory";
import type { TCompanionId } from "../content/companions";
import type { TMilestoneId } from "../content/milestones";
import type { TDone } from "./deeds";
import type { TProgress } from "./progress";

import { invariant } from "@eoussama/core";

import { ARMORY } from "../content/armory";
import { COMPANIONS } from "../content/companions";
import { VEHICLE_IDS } from "../content/vehicles";
import { deedShare } from "./deeds";



/**
 * What a run can bring: everything open from the start, and whatever the player unlocked.
 */
export interface TStock {
  /** What the armory still holds back */
  readonly locked: ReadonlySet<string>;
  /** What was unlocked since the last run, to turn up early */
  readonly fresh: readonly TArmoryKey[];
}

/**
 * The milestone a player reaches before the armory offers them threat.
 */
const THREAT_AFTER: TMilestoneId = "round10";

/**
 * A stock with nothing held back.
 */
export const FULL_STOCK: TStock = { locked: new Set(), fresh: [] };

/**
 * The armory's things, by key.
 */
const ITEMS: ReadonlyMap<string, TArmoryItem> = new Map(ARMORY.map(item => [item.key, item]));

/**
 * Finds something in the armory.
 *
 * @param key Its key there, of something it has
 * @returns It
 */
export function itemOf(key: TArmoryKey): TArmoryItem {
  const item = ITEMS.get(key);

  invariant(item, `The armory has no ${key}`);

  return item;
}

/**
 * Lists something from the armory and all it brings along, and what that brings in turn.
 *
 * @param key Its key
 * @returns Every key it unlocks
 */
function unlocks(key: TArmoryKey): readonly TArmoryKey[] {
  return [key, ...(ITEMS.get(key)?.brings ?? []).flatMap(unlocks)];
}

/**
 * A stock with nothing in it but what's open to everyone from the start.
 */
export const BARE_STOCK: TStock = { locked: new Set(ARMORY.flatMap(item => unlocks(item.key))), fresh: [] };

/**
 * Lists everything a player has unlocked: what they bought, and what came along with it.
 *
 * @param progress The player's progress
 * @returns The keys
 */
export function unlockedOf(progress: TProgress): ReadonlySet<TArmoryKey> {
  return new Set(progress.bought.flatMap(unlocks));
}

/**
 * Works out what a player's runs can bring.
 *
 * @param progress What they've unlocked
 * @returns The stock
 */
export function stockOf(progress: TProgress): TStock {
  const unlocked = unlockedOf(progress);

  return { locked: new Set([...BARE_STOCK.locked].filter(key => !unlocked.has(key as TArmoryKey))), fresh: progress.fresh };
}

/**
 * Works out what a run with several players can bring: whatever any of them has unlocked.
 *
 * @param stocks What each of them can bring, in the same order on every device
 * @returns The stock
 */
export function pooled(stocks: readonly TStock[]): TStock {
  const [first = FULL_STOCK, ...others] = stocks;

  return { locked: new Set([...first.locked].filter(key => others.every(({ locked }) => locked.has(key)))), fresh: [...new Set(stocks.flatMap(({ fresh }) => fresh))] };
}

/**
 * Opens everything of a kind, whatever a player unlocked.
 *
 * @param stock The stock
 * @param kind The kind
 * @returns The stock with all of it
 */
export function withAll(stock: TStock, kind: TArmoryKind): TStock {
  return { ...stock, locked: new Set([...stock.locked].filter(key => !key.startsWith(`${kind}:`))) };
}

/**
 * Checks whether a run can bring something.
 *
 * @param stock The stock
 * @param kind What kind of thing it is
 * @param id Which
 * @returns Whether it's open
 */
export function inStock(stock: TStock, kind: TArmoryKind, id: string): boolean {
  return !stock.locked.has(`${kind}:${id}`);
}

/**
 * Checks whether any car can be driven on a run.
 *
 * @param stock What the run can bring
 * @returns Whether one can
 */
export function drivesAny(stock: TStock): boolean {
  return VEHICLE_IDS.some(make => inStock(stock, "vehicle", make));
}

/**
 * Finds the companion that comes along on a run.
 *
 * @param stock What the run can bring
 * @returns The companion, or `null` with none unlocked
 */
export function companionOf(stock: TStock): TNullable<TCompanionId> {
  return (Object.keys(COMPANIONS) as TCompanionId[]).find(id => inStock(stock, "companion", id)) ?? null;
}

/**
 * Checks whether something was unlocked since the last run.
 *
 * @param stock What a run can bring
 * @param kind What kind of thing
 * @param id Which
 * @returns Whether it's new this run
 */
export function isFresh(stock: TStock, kind: TArmoryKind, id: string): boolean {
  return (stock.fresh as readonly string[]).includes(`${kind}:${id}`);
}

/**
 * Puts what was unlocked since the last run ahead of the rest, each in the order it came.
 *
 * @param stock What a run can bring
 * @param kind What kind of things
 * @param ids Which
 * @returns The same things, the new ones first
 */
export function freshFirst<T extends string>(stock: TStock, kind: TArmoryKind, ids: readonly T[]): T[] {
  return [...ids.filter(id => isFresh(stock, kind, id)), ...ids.filter(id => !isFresh(stock, kind, id))];
}

/**
 * Picks what each of a few places holds: its own thing where a run can bring it, else a spare, so
 * a place isn't left empty while there's something for it. Each spare goes to one place, what was
 * just unlocked first.
 *
 * @param stock What a run can bring
 * @param kind What kind of things
 * @param own What each place holds with nothing locked
 * @param spares What may take the place of something locked, best first
 * @returns What each place holds, `null` for nothing
 */
export function fillIn<T extends string>(stock: TStock, kind: TArmoryKind, own: readonly T[], spares: readonly T[]): TNullable<T>[] {
  const left = freshFirst(stock, kind, spares.filter(id => !own.includes(id) && inStock(stock, kind, id)));

  return own.map(id => (inStock(stock, kind, id) ? id : left.shift() ?? null));
}

/**
 * Checks whether the armory has something out for a player yet: threat only once they've held out long
 * enough to want it, a tier at a time.
 *
 * @param progress The player's progress
 * @param item It
 * @param unlocked Everything they've unlocked, where it's worked out already
 * @returns Whether it's on show
 */
export function onShow(progress: TProgress, item: TArmoryItem, unlocked: ReadonlySet<TArmoryKey> = unlockedOf(progress)): boolean {
  return item.kind !== "threat" || unlocked.has(item.key) || (progress.milestones.includes(THREAT_AFTER) && neededFor(unlocked, item) === null);
}

/**
 * Finds the highest tier of threat a player has unlocked.
 *
 * @param progress Their progress
 * @returns The tier, or 0 for none
 */
export function topThreat(progress: TProgress): number {
  return progress.bought.filter(key => key.startsWith("threat:")).length;
}

/**
 * Finds what has to be unlocked before something in the armory can be.
 *
 * @param unlocked Everything the player has unlocked
 * @param item What they'd unlock
 * @returns It, or `null` with nothing in the way
 */
export function neededFor(unlocked: ReadonlySet<TArmoryKey>, item: TArmoryItem): TNullable<TArmoryItem> {
  return item.needs === null || unlocked.has(item.needs) ? null : ITEMS.get(item.needs) ?? null;
}

/**
 * Works out what it takes to have done all the armory asks for.
 *
 * @returns It
 */
export function allDone(): TDone {
  return ARMORY.reduce<TDone>((done, { deed }) => (deed ? { ...done, [deed.id]: Math.max(done[deed.id] ?? 0, deed.target) } : done), {});
}

/**
 * Finds how near a player is to something in the armory: as near as the farther of what they've banked for it and what
 * they've done of what it asks.
 *
 * @param progress The player's progress
 * @param item It
 * @returns How near, from 0 to 1
 */
function nearness(progress: TProgress, item: TArmoryItem): number {
  return Math.min(1, progress.bank / item.price, deedShare(progress.done, item.deed));
}

/**
 * Checks whether a player has the points for something in the armory, and did what it asks.
 *
 * @param progress The player's progress
 * @param item It
 * @returns Whether they have
 */
export function covers(progress: TProgress, item: TArmoryItem): boolean {
  return nearness(progress, item) === 1;
}

/**
 * Checks whether a player can buy something from the armory now.
 *
 * @param progress The player's progress
 * @param item What they'd buy
 * @param unlocked Everything they've unlocked, where it's worked out already
 * @returns Whether it's still to unlock, nothing has to come before it, they've done what it asks, and the bank covers it
 */
export function canBuy(progress: TProgress, item: TArmoryItem, unlocked: ReadonlySet<TArmoryKey> = unlockedOf(progress)): boolean {
  return !unlocked.has(item.key) && neededFor(unlocked, item) === null && covers(progress, item) && onShow(progress, item, unlocked);
}

/**
 * Buys something from the armory with banked points.
 *
 * @param progress The player's progress
 * @param item What to buy
 * @returns The progress after, or `null` when it can't be bought
 */
export function buyItem(progress: TProgress, item: TArmoryItem): TNullable<TProgress> {
  if (!canBuy(progress, item)) {
    return null;
  }

  return { ...progress, bank: progress.bank - item.price, bought: [...progress.bought, item.key], fresh: item.kind === "threat" ? progress.fresh : [...progress.fresh, item.key] };
}

/**
 * Lists what's left in the armory to work toward, that nothing else has to come before.
 *
 * @param progress The player's progress
 * @returns The things, cheapest first
 */
export function leftToBuy(progress: TProgress): readonly TArmoryItem[] {
  const unlocked = unlockedOf(progress);

  return ARMORY.filter(item => !unlocked.has(item.key) && neededFor(unlocked, item) === null && onShow(progress, item, unlocked)).toSorted((a, b) => a.price - b.price);
}

/**
 * Finds what a player is nearest to in the armory: the cheapest thing they can buy, or else the one they lack the smallest
 * part of.
 *
 * @param progress The player's progress
 * @returns It, or `null` with nothing left
 */
export function nextItem(progress: TProgress): TNullable<TArmoryItem> {
  return leftToBuy(progress).toSorted((a, b) => nearness(progress, b) - nearness(progress, a))[0] ?? null;
}
