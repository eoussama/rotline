import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Actor, Scene } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { TPerkId } from "../content/perks";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";

import { Sign } from "../actors/sign";
import { placeLit } from "../art/lit-piece";
import { propPiece } from "../art/tiled-map";
import { PERKS } from "../content/perks";
import { points } from "../core/format";
import { reachPoint } from "../core/grid";
import { perkOffer } from "../core/perks";
import { nearestTo } from "../core/vec";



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
 * the perks bought this run.
 */
export class PerkMachines {
  readonly #machines: readonly TMachine[];

  /**
   * The machines' signs, shown only near the player.
   *
   * @returns The signs
   */
  get labels(): readonly TLabel[] {
    return this.#machines.map(machine => machine.sign);
  }

  #owned = new Set<TPerkId>();

  /**
   * Sets up every machine.
   *
   * @param scene The scene
   * @param level The level
   * @param map The loaded map, whose props tileset has the machines
   */
  constructor(scene: Scene, level: TLevel, map: TiledResource) {
    const mapScale = level.grid.tileSize / map.map.tilewidth;

    this.#machines = level.perks.map(({ tile, perk }) => {
      const placed = placeLit(scene, level, tile, propPiece(map, `perk-${perk}`), PERKS[perk].color, mapScale * MACHINE_SCALE);
      const sign = new Sign().over(placed);

      scene.add(sign);

      return { perk, body: placed.body, base: placed.base, sign, reach: reachPoint(level.grid, tile, placed.body.pos.x) };
    });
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
   * The perks bought this run.
   *
   * @returns The perks
   */
  get owned(): ReadonlySet<TPerkId> {
    return this.#owned;
  }

  /**
   * Forgets every perk, for a new run.
   */
  reset(): void {
    this.#owned = new Set();
    this.#show();
  }

  /**
   * Records a perk as bought.
   *
   * @param perk The perk
   */
  buy(perk: TPerkId): void {
    this.#owned = new Set([...this.#owned, perk]);
    this.#show();
  }

  /**
   * Finds the machine closest to the player, within reach.
   *
   * @param feet Where the player stands
   * @param score The run's score
   * @param range How far the player can reach
   * @returns The machine and its offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number): TNullable<TPerkInReach> {
    const found = nearestTo(this.#machines, machine => machine.reach, feet, range);

    return isDefined(found) ? { perk: found.item.perk, offer: perkOffer(found.item.perk, this.#owned, score), distance: found.distance, view: found.item.body } : null;
  }

  /**
   * Shows each machine's perk and price, grayed out once bought.
   */
  #show(): void {
    for (const { perk, sign } of this.#machines) {
      const { name, price, color } = PERKS[perk];
      const owned = this.#owned.has(perk);

      sign.show({ title: name, detail: owned ? "Owned" : `${points(price)} points`, color, dim: owned });
    }
  }
}
