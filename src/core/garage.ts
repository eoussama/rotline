import type { TNullable } from "@eoussama/core";
import type { TTuneId } from "../content/tunes";
import type { TCarBuild } from "./driving";
import type { TBenchPick, TStatChange } from "./loadout";

import { SHOCK_HULL, TUNE_EFFECTS, TUNE_IDS, TUNE_RANKS, TUNES } from "../content/tunes";
import { hasRoom } from "./car-parts";
import { shuffled } from "./random";
import { diceFor } from "./seed";
import { percentage, t } from "./words";



/**
 * What repair stations did to a car: the ranks of all that's built into it, and how many times it was fixed and
 * filled, which makes the next time dearer.
 */
export interface TCarKit {
  readonly tunes: Readonly<Partial<Record<TTuneId, number>>>;
  readonly fixes: number;
  readonly fills: number;
}

/**
 * What a car has that never saw a repair station.
 */
export const PLAIN_KIT: TCarKit = { tunes: {}, fixes: 0, fills: 0 };

/**
 * What a repair station can do for a car, and the points it takes.
 */
export type TGaragePick
  = | { readonly kind: "fix" | "fill"; readonly price: number }
    | { readonly kind: "tune"; readonly id: TTuneId; readonly price: number };

/**
 * Tells what a repair station can do for a car from what the bench can for a gun, among cards.
 *
 * @param card The card
 * @returns Whether it's about a car
 */
export function isGaragePick(card: TBenchPick | TGaragePick): card is TGaragePick {
  return card.kind === "fix" || card.kind === "fill" || card.kind === "tune";
}

/**
 * A car at a repair station: its map object, how much of its health it has left, in pistol hits, and how full its tank
 * is, from 0 to 1.
 */
export interface TGarageCar {
  readonly id: number;
  readonly health: number;
  readonly most: number;
  readonly fuel: number;
  readonly kit: TCarKit;
}

/**
 * How many cards a repair station deals.
 */
const CARDS = 3;

/**
 * What it charges: to fix a car, for each pistol hit it took, to fill a whole tank, and for the first thing built into
 * it. Each is that many times as dear the time after. No work costs less than the least, and prices are rounded.
 */
const PRICES = {
  fix: { each: 20, grows: 1.25 },
  fill: { each: 600, grows: 1.2 },
  tune: { first: 750, grows: 1.25 },
  least: 100,
  round: 50,
} as const;

/**
 * How little of its health a car must miss for there to be nothing to fix.
 */
const SCRATCHED = 0.99;

/**
 * Tells the dice for a repair station's cards apart from any others.
 */
const CARDS_SALT = 22;

/**
 * The most times a car can have been worked on, by the word of another device, for its price to stay a number.
 */
const MOST_TIMES = 99;

/**
 * Rounds a price.
 *
 * @param points The points
 * @returns What's asked
 */
function priced(points: number): number {
  return Math.max(PRICES.least, Math.round(points / PRICES.round) * PRICES.round);
}

/**
 * Finds how many ranks of something are built into a car.
 *
 * @param kit What was done to the car
 * @param id What
 * @returns The ranks, from 0
 */
export function rankIn(kit: TCarKit, id: TTuneId): number {
  return kit.tunes[id] ?? 0;
}

/**
 * Counts all that's built into a car.
 *
 * @param kit What was done to the car
 * @returns The ranks of everything, added up
 */
function builtInto(kit: TCarKit): number {
  return TUNE_IDS.reduce((sum, each) => sum + rankIn(kit, each), 0);
}

/**
 * Works out how a car drives with all that's built into it. It never takes up more room.
 *
 * @param build How it came
 * @param kit What was done to it
 * @returns How it drives now
 */
export function tunedBuild(build: TCarBuild, kit: TCarKit): TCarBuild {
  if (Object.keys(kit.tunes).length === 0) {
    return build;
  }

  const { engine, tires, tank, ram } = TUNE_EFFECTS;
  const more = (id: TTuneId, each: number): number => 1 + each * rankIn(kit, id);

  return {
    ...build,
    top: build.top * more("engine", engine.top),
    pull: build.pull * more("engine", engine.pull),
    grip: build.grip * more("tires", tires.grip),
    turn: build.turn * more("tires", tires.turn),
    brake: build.brake * more("tires", tires.brake),
    heft: build.heft * more("ram", ram),
    thirst: build.thirst / more("tank", tank),
  };
}

/**
 * Works out how much of all that hits a car still wears it, with its frame reinforced.
 *
 * @param kit What was done to it
 * @returns The share, from 0 to 1
 */
export function wearShare(kit: TCarKit): number {
  return 1 / (1 + TUNE_EFFECTS.plating * rankIn(kit, "plating"));
}

/**
 * Works out how much of what a car runs into wears it, with a ram bar on.
 *
 * @param kit What was done to it
 * @returns The share, from 0 to 1
 */
export function ramShare(kit: TCarKit): number {
  return 1 / (1 + TUNE_EFFECTS.ram * rankIn(kit, "ram"));
}

/**
 * Finds how a car's shock hull hits.
 *
 * @param kit What was done to the car
 * @returns How, or `null` without one
 */
export function shockOf(kit: TCarKit): TNullable<typeof SHOCK_HULL[number]> {
  return SHOCK_HULL[rankIn(kit, "shock") - 1] ?? null;
}

/**
 * Works out what a repair station charges for something, for a car as it is now, which may have been beaten up since the
 * cards were dealt.
 *
 * @param kind What it does
 * @param car The car
 * @returns The points
 */
export function garagePrice(kind: TGaragePick["kind"], car: TGarageCar): number {
  const { health, most, fuel, kit, kit: { fixes, fills } } = car;
  const { fix, fill, tune } = PRICES;

  switch (kind) {
    case "fix":
      return priced((most - health) * fix.each * fix.grows ** fixes);

    case "fill":
      return priced((1 - fuel) * fill.each * fill.grows ** fills);

    case "tune":
      return priced(tune.first * tune.grows ** builtInto(kit));
  }
}

/**
 * Deals what a repair station can do for a car: fixing it if it's worn, filling its tank if there's room in it, and
 * something to build into it on each card left. Asked again, it deals the same until something's built into it.
 *
 * @param car The car
 * @returns The cards, none for a car it can do nothing more for
 */
export function garagePicks(car: TGarageCar): TGaragePick[] {
  const { id, health, most, fuel, kit } = car;
  const price = garagePrice("tune", car);
  const tunes = shuffled(TUNE_IDS, diceFor(id, CARDS_SALT, builtInto(kit))).filter(each => rankIn(kit, each) < TUNE_RANKS);

  return [
    ...(health < most * SCRATCHED ? [{ kind: "fix", price: garagePrice("fix", car) } as const] : []),
    ...(hasRoom(fuel) ? [{ kind: "fill", price: garagePrice("fill", car) } as const] : []),
    ...tunes.map(each => ({ kind: "tune", id: each, price } as const)),
  ].slice(0, CARDS);
}

/**
 * Notes down what a repair station did to a car.
 *
 * @param kit What was done to it before
 * @param pick What it did
 * @returns What was done to it by now
 */
export function worked(kit: TCarKit, pick: TGaragePick): TCarKit {
  switch (pick.kind) {
    case "fix":
      return { ...kit, fixes: kit.fixes + 1 };

    case "fill":
      return { ...kit, fills: kit.fills + 1 };

    case "tune":
      return { ...kit, tunes: { ...kit.tunes, [pick.id]: Math.min(TUNE_RANKS, rankIn(kit, pick.id) + 1) } };
  }
}

/**
 * Shows what a card changes: how worn the car is or how full its tank, and what it'll be then, or what another rank
 * of something does.
 *
 * @param pick The card
 * @param car The car
 * @returns It, before and after
 */
export function garageChange(pick: TGaragePick, car: TGarageCar): TStatChange {
  const { health, most, fuel, kit } = car;
  const shares = (label: string, before: number, after: number): TStatChange => ({ label, before: percentage(before), after: percentage(after), gain: `+${percentage(after - before)}` });

  if (pick.kind !== "tune") {
    return pick.kind === "fix" ? shares(t("Condition"), Math.max(0, health / most), 1) : shares(t("Gas"), fuel, 1);
  }

  const { id } = pick;
  const { changes } = TUNES[id];
  const rank = rankIn(kit, id);

  if (id === "shock") {
    const charges = (at: number): string => (SHOCK_HULL[at - 1] ? `${SHOCK_HULL[at - 1]?.every} s` : "–");

    return { label: changes, before: charges(rank), after: charges(rank + 1), gain: null };
  }

  const each = id === "engine" ? TUNE_EFFECTS.engine.top : id === "tires" ? TUNE_EFFECTS.tires.grip : TUNE_EFFECTS[id];

  return shares(changes, 1 + each * rank, 1 + each * (rank + 1));
}

/**
 * Takes another device's word for what was done to a car, as far as that can be.
 *
 * @param told What it says
 * @returns What was done to it
 */
export function soundKit(told: Partial<TCarKit> | undefined): TCarKit {
  const count = (value: unknown, most: number): number => (Number.isSafeInteger(value) ? Math.min(most, Math.max(0, value as number)) : 0);
  const tunes = TUNE_IDS.map((id): [TTuneId, number] => [id, count(told?.tunes?.[id], TUNE_RANKS)]).filter(([, rank]) => rank > 0);

  return { tunes: Object.fromEntries(tunes), fixes: count(told?.fixes, MOST_TIMES), fills: count(told?.fills, MOST_TIMES) };
}
