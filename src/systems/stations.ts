import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TGrid } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TLoadout } from "../core/loadout";
import type { TScore } from "../core/scoring";
import type { TOffer, TPlacedStation } from "../core/stations";
import type { TVec } from "../core/vec";

import { StationView } from "../actors/station-view";
import { tileCenter } from "../core/grid";
import { nearestStation, stationOffer } from "../core/stations";
import { distance } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * The station the player stands at, and what it offers.
 */
export interface TStationInReach {
  readonly placed: TPlacedStation;
  readonly offer: TOffer;
  /** How far the player stands from it */
  readonly distance: number;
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
   * @param level The level: its grid, stations, and the walls they hang on
   */
  constructor(scene: Scene, level: TLevel) {
    const { grid, stations, wallFront } = level;

    this.#grid = grid;
    this.#placed = stations;

    for (const station of stations) {
      const front = (wallFront[station.tile.y * grid.width + station.tile.x] || station.tile.y + 1) * grid.tileSize;
      const view = new StationView(station.station, tileCenter(grid, station.tile), front);

      this.#views.set(station, view);
      scene.add(view);
    }
  }

  /**
   * Updates every plaque and finds the station in reach.
   *
   * @param loadout What the player carries
   * @param score The run's score, which opens stations and pays for them
   * @param feet Where the player stands
   * @returns The station in reach and its offer, or `null`
   */
  update(loadout: TLoadout, score: TScore, feet: TVec): TNullable<TStationInReach> {
    for (const [placed, view] of this.#views) {
      view.show(stationOffer(placed.station, loadout, score));
    }

    const placed = nearestStation(this.#placed, this.#grid, feet, SETTINGS.stations.range);

    return placed ? { placed, offer: stationOffer(placed.station, loadout, score), distance: distance(tileCenter(this.#grid, placed.tile), feet) } : null;
  }
}
