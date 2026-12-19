import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Actor, Scene } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { TLevel } from "../core/level";
import type { TLoadout } from "../core/loadout";
import type { TScore } from "../core/scoring";
import type { TOffer, TPlacedStation, TStation } from "../core/stations";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { StationView } from "../actors/station-view";
import { groundGlow } from "../art/lit-piece";
import { frontAgainst, pieceTop, placePiece, propPiece } from "../art/tiled-map";
import { stationOffer } from "../core/stations";
import { nearestTo } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * The color of the light under each kind of station.
 */
const GLOWS: Readonly<Record<TStation["kind"], string>> = { gun: "#ffc75a", melee: "#ff7a4d", bench: "#62c8ff" };

/**
 * The station the player stands at, and what it offers.
 */
export interface TStationInReach {
  readonly placed: TPlacedStation;
  readonly offer: TOffer;
  /** How far the player stands from it */
  readonly distance: number;
  /** Its stand, to highlight */
  readonly view: Actor;
}

/**
 * The map's stations: keeps each wall plaque showing its current offer, and finds the one the
 * player can use.
 */
export class Stations {
  readonly #views = new Map<TPlacedStation, StationView>();
  readonly #bases: TBox[] = [];

  /**
   * The stations' price plaques, shown only near the player.
   *
   * @returns The plaques
   */
  get labels(): readonly TLabel[] {
    return [...this.#views.values()];
  }

  /**
   * The ground the stands' bases cover, which the player can't walk through.
   *
   * @returns The bases
   */
  get blockers(): readonly TBox[] {
    return this.#bases;
  }

  /**
   * Hangs a plaque for each station.
   *
   * @param scene The scene the plaques are added to
   * @param level The level: its grid, stations, and the walls they hang on
   * @param map The loaded map, whose props tileset holds the baked stands and bench
   */
  constructor(scene: Scene, level: TLevel, map: TiledResource) {
    const { grid, stations } = level;
    const scale = grid.tileSize / map.map.tilewidth;

    for (const station of stations) {
      const { kind } = station.station;
      const piece = propPiece(map, kind === "bench" ? "bench" : `rack-${kind === "gun" ? station.station.gun : station.station.melee}`);
      // Its base's back edge rests against the wall's front.
      const stand = vec(station.stand.x, frontAgainst(piece, station.stand.y, scale));
      const { body, base } = placePiece(scene, new StationView(station.station, stand, pieceTop(piece, stand, scale)), piece, scale);

      // A pool of light under it, like the perk machines': warm for guns, red for blades, cool for the bench.
      groundGlow(scene, vec(stand.x, stand.y - (piece.depth * scale) / 2), GLOWS[kind], grid.tileSize);
      this.#views.set(station, body);
      this.#bases.push(base);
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

    // Reach is measured from the stand, where it's drawn.
    const found = nearestTo(this.#views, ([, view]) => view.pos, feet, SETTINGS.stations.range);

    if (!isDefined(found)) {
      return null;
    }

    const [placed, view] = found.item;

    return { placed, offer: stationOffer(placed.station, loadout, score), distance: found.distance, view };
  }
}
