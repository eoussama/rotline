import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { Stage } from "../art/stage";
import type { TPerkId } from "../content/perks";
import type { TStock } from "../core/armory";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";

import { Sign } from "../actors/sign";
import { placeLit } from "../art/lit-piece";
import { artScale, propPiece } from "../art/map-art";
import { PERKS } from "../content/perks";
import { inStock } from "../core/armory";
import { points, roman } from "../core/format";
import { reachPoint } from "../core/grid";
import { perkName, perkOffer, perkRank, perkRanks } from "../core/perks";
import { PerSeat } from "../core/turn";
import { nearestTo } from "../core/vec";
import { t } from "../core/words";



/**
 * How much larger than the map's scale a perk machine is drawn, so it stands a head over the
 * player while still fitting its tile.
 */
const MACHINE_SCALE = 1.15;

/**
 * A perk machine the player stands at, and what it offers.
 */
export interface TPerkInReach {
  readonly perk: TPerkId;
  readonly offer: TOffer;
  readonly distance: number;
  /** The machine, to highlight */
  readonly view: Actor;
}

/**
 * A machine as placed: its perk, its actor and sign, and where it's reached from.
 */
interface TMachine {
  readonly perk: TPerkId;
  readonly body: Actor;
  readonly base: TBox;
  readonly sign: Sign;
  readonly reach: TVec;
}

/**
 * The level's perk machines, each in its perk's color over a pool of its light, with a sign, and
 * the perks each player bought this run.
 */
export class PerkMachines {
  readonly #stage: Stage;
  readonly #level: TLevel;
  readonly #turn: Turn;
  readonly #stocks: (seat: number) => TStock;
  readonly #machines: TMachine[] = [];

  /**
   * The machines' signs, shown only near the player.
   *
   * @returns The signs
   */
  get labels(): readonly TLabel[] {
    return this.#machines.map(machine => machine.sign);
  }

  /** The rank of each perk every player bought this run */
  readonly #owned: PerSeat<ReadonlyMap<TPerkId, number>>;

  /**
   * Starts with no machines; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level, whose walls the machines stand against
   * @param turn Whose turn it is
   * @param stocks What a seat's player can buy
   */
  constructor(stage: Stage, level: TLevel, turn: Turn, stocks: (seat: number) => TStock) {
    this.#stage = stage;
    this.#level = level;
    this.#turn = turn;
    this.#stocks = stocks;
    this.#owned = new PerSeat(turn, () => new Map());
  }

  /**
   * The rank of each perk the player bought this run.
   *
   * @returns The ranks
   */
  get #ranks(): ReadonlyMap<TPerkId, number> {
    return this.#owned.now;
  }

  /**
   * Stands new machines against their walls.
   *
   * @param perks Each machine's tile and perk
   */
  add(perks: TLevel["perks"]): void {
    const level = this.#level;
    const mapScale = artScale(level.grid.tileSize);

    for (const { tile, perk } of perks) {
      const placed = placeLit(this.#stage, level, tile, propPiece(`perk-${perk}`), PERKS[perk].color, mapScale * MACHINE_SCALE);
      const sign = this.#stage.add(new Sign().over(placed));

      this.#machines.push({ perk, body: placed.body, base: placed.base, sign, reach: reachPoint(level.grid, tile, placed.body.pos.x) });
    }

    this.#show();
  }

  /**
   * The ground the machines' bases cover, which the player can't walk through.
   *
   * @returns The bases
   */
  get blockers(): readonly TBox[] {
    return this.#machines.map(machine => machine.base);
  }

  /**
   * The perks the player bought this run, at any rank.
   *
   * @returns The perks
   */
  get owned(): ReadonlySet<TPerkId> {
    return new Set(this.#ranks.keys());
  }

  /**
   * Gets the rank of a perk the player bought this run.
   *
   * @param perk The perk
   * @returns Its rank, or 0 if it wasn't bought
   */
  rank(perk: TPerkId): number {
    return this.#ranks.get(perk) ?? 0;
  }

  /**
   * Records a perk as bought by the player, a rank up from what they owned.
   *
   * @param perk The perk
   */
  buy(perk: TPerkId): void {
    this.#owned.now = new Map([...this.#ranks, [perk, Math.min(this.rank(perk) + 1, perkRanks(perk))]]);
    this.#show();
  }

  /**
   * Forgets every perk the player bought.
   */
  reset(): void {
    this.#owned.now = new Map();
    this.#show();
  }

  /**
   * Finds the machine closest to the player, within reach.
   *
   * @param feet Where the player stands
   * @param score The run's score
   * @param range How far the player can reach
   * @param wiped Whether all that came along with them fell
   * @returns The machine and its offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number, wiped: boolean): TNullable<TPerkInReach> {
    const found = nearestTo(this.#machines, machine => machine.reach, feet, range);

    return isDefined(found) ? { perk: found.item.perk, offer: perkOffer(found.item.perk, this.#ranks, score, this.#stocks(this.#turn.seat), wiped), distance: found.distance, view: found.item.body } : null;
  }

  /**
   * Shows each machine's perk and price, as they stand for whoever plays on this device: its next rank's
   * once one is owned, and grayed out once every rank is, or while it's still to unlock.
   */
  #show(): void {
    const ranks = this.#owned.of(this.#turn.here);
    const stock = this.#stocks(this.#turn.here);

    for (const { perk, sign } of this.#machines) {
      const { color } = PERKS[perk];
      const rank = ranks.get(perk) ?? 0;
      const maxed = rank >= perkRanks(perk);
      const price = t("{points} points", { points: points(perkRank(perk, rank + 1).price) });
      const open = inStock(stock, "perk", perk);
      const detail = !open ? t("Locked") : maxed ? t("Owned") : rank >= 1 ? t("Rank {rank} · {price}", { rank: roman(rank + 1), price }) : price;

      sign.show({ title: perkName(perk, rank), detail, color, dim: maxed || !open });
    }
  }
}
