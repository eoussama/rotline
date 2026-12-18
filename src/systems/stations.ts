import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TGrid } from "../core/grid";
import type { TLoadout } from "../core/loadout";
import type { TOffer, TPlacedStation } from "../core/stations";
import type { TVec } from "../core/vec";

import { StationView } from "../actors/station-view";
import { tileCenter } from "../core/grid";
import { nearestStation, stationOffer } from "../core/stations";
import { SETTINGS } from "../settings";



/**
 * The station the player stands at, and what it offers.
 */
export interface TStationInReach {
  readonly placed: TPlacedStation;
  readonly offer: TOffer;
}

/**
 * The map's stations: keeps each wall plaque showing its current offer, and finds the one the
 * player can use.
 */
export class Stations {
  readonly #grid: TGrid;
  readonly #placed: readonly TPlacedStation[];
  readonly #views = new Map<TPlacedStation, StationView>();

  /**
   * Hangs a plaque for each station.
   *
   * @param scene The scene the plaques are added to
   * @param grid The map grid
   * @param placed The map's stations
   */
  constructor(scene: Scene, grid: TGrid, placed: readonly TPlacedStation[]) {
    this.#grid = grid;
    this.#placed = placed;

    for (const station of placed) {
      const view = new StationView(station.station, tileCenter(grid, station.tile));

      this.#views.set(station, view);
      scene.add(view);
    }
  }

  /**
   * Updates every plaque and finds the station in reach.
   *
   * @param loadout What the player carries
   * @param score The run's score
   * @param coins The player's coins
   * @param feet Where the player stands
   * @returns The station in reach and its offer, or `null`
   */
  update(loadout: TLoadout, score: number, coins: number, feet: TVec): TNullable<TStationInReach> {
    for (const [placed, view] of this.#views) {
      view.show(stationOffer(placed.station, loadout, score, coins));
    }

    const placed = nearestStation(this.#placed, this.#grid, feet, SETTINGS.stations.range);

    return placed ? { placed, offer: stationOffer(placed.station, loadout, score, coins) } : null;
  }
}
