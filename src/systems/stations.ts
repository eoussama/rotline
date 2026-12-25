import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { Stage } from "../art/stage";
import type { TStock } from "../core/armory";
import type { TCarBuild, TCarPose } from "../core/driving";
import type { TLedgerSection } from "../core/ledger";
import type { TLoadout } from "../core/loadout";
import type { TScore } from "../core/scoring";
import type { TOffer, TPlacedStation, TStation } from "../core/stations";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { StationView } from "../actors/station-view";
import { groundGlow } from "../art/lit-piece";
import { artScale, frontAgainst, pieceTop, placePiece, propPiece, standPiece } from "../art/map-art";
import { wayFromCar } from "../core/driving";
import { ledgerSection } from "../core/ledger";
import { bayOf, stationOffer } from "../core/stations";
import { length, nearestTo } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * The color of the light under each kind of station.
 */
const GLOWS: Readonly<Record<TStation["kind"], string>> = { gun: "#ffc75a", melee: "#ff7a4d", explosive: "#ff9a3a", bench: "#62c8ff", garage: "#7fd0c0", chest: "#9fd46a", defense: "#9fd46a" };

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
 * Names the baked piece a station stands as: the bench, a supply chest or crate, or a rack holding its
 * weapon or its explosives.
 *
 * @param station The station
 * @returns The piece's name
 */
function pieceOf(station: TStation): string {
  switch (station.kind) {
    case "bench":

    case "chest":

    case "garage":
      return station.kind;

    case "defense":
      return `supply-${station.defense}`;

    case "gun":
      return `rack-${station.gun}`;

    case "melee":
      return `rack-${station.melee}`;

    case "explosive":
      return `rack-${station.explosive}`;
  }
}

/**
 * The map's stations: keeps each wall plaque showing its current offer, and finds the one the
 * player can use.
 */
export class Stations {
  readonly #stage: Stage;
  readonly #tileSize: number;
  readonly #views = new Map<TPlacedStation, StationView>();
  readonly #bases: TBox[] = [];
  /** The middles of the repair stations' bays */
  readonly #bays: TVec[] = [];
  /** The supply chests opened, which have nothing more to give */
  readonly #emptied = new Set<TPlacedStation>();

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
   * Starts with no stations; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param tileSize The game's tile size, in world units
   */
  constructor(stage: Stage, tileSize: number) {
    this.#stage = stage;
    this.#tileSize = tileSize;
  }

  /**
   * The chests emptied, by where they come among the stations built.
   */
  readonly ledger: TLedgerSection = ledgerSection<true>({
    list: () => [...this.#views.keys()].flatMap((placed, index) => (this.#emptied.has(placed) ? [[index, true] as const] : [])),
    put: (index) => {
      const placed = [...this.#views.keys()][Number(index)];

      if (placed && !this.#emptied.has(placed)) {
        this.empty(placed);
      }

      return isDefined(placed);
    },
  });

  /**
   * Stands a booth for each new station, with its plaque.
   *
   * @param stations The stations, placed against their walls
   */
  add(stations: readonly TPlacedStation[]): void {
    const scale = artScale(this.#tileSize);

    for (const station of stations) {
      const { kind } = station.station;
      const piece = propPiece(pieceOf(station.station));
      // Its base's back edge rests against the wall's front.
      const stand = vec(station.stand.x, frontAgainst(piece, station.stand.y, scale));
      const { body, base } = placePiece(this.#stage, new StationView(station.station, stand, pieceTop(piece, stand, scale)), piece, scale);

      // A pool of light under it, like the perk machines': warm for guns, red for blades, cool for the bench.
      groundGlow(this.#stage, vec(stand.x, stand.y - (piece.depth * scale) / 2), GLOWS[kind], this.#tileSize);
      this.#views.set(station, body);
      this.#bases.push(base);

      if (kind === "garage") {
        this.#bays.push(bayOf(station, this.#tileSize));
      }
    }
  }

  /**
   * Checks whether a car stands in a repair station's bay.
   *
   * @param pose How it stands
   * @param size How long and wide it is
   * @returns Whether it does
   */
  inBay(pose: TCarPose, size: TCarBuild["size"]): boolean {
    return this.#bays.some(bay => length(wayFromCar(pose, size, bay)) <= SETTINGS.stations.bay.reach);
  }

  /**
   * Leaves a supply chest standing open, with nothing more to give.
   *
   * @param placed The chest
   */
  empty(placed: TPlacedStation): void {
    const view = this.#views.get(placed);

    this.#emptied.add(placed);

    if (view) {
      view.close();
      standPiece(view, propPiece("chest-open"), artScale(this.#tileSize));
    }
  }

  /**
   * Has every plaque show what its station offers the player on this screen.
   *
   * @param loadout What they carry
   * @param score Their score, which opens stations and pays for them
   * @param stock What they can buy
   */
  show(loadout: TLoadout, score: TScore, stock: TStock): void {
    for (const [placed, view] of this.#views) {
      view.show(stationOffer(placed.station, loadout, score, stock));
    }
  }

  /**
   * Finds the station in reach. A repair station does nothing for anyone on foot, and would only be in the way of
   * getting into the car in its bay, so it's asked for on its own.
   *
   * @param loadout What the player carries
   * @param score The run's score, which opens stations and pays for them
   * @param feet Where the player stands
   * @param stock What the player can buy
   * @param garage Whether to look for a repair station, rather than any other
   * @returns The station in reach and its offer, or `null`
   */
  nearest(loadout: TLoadout, score: TScore, feet: TVec, stock: TStock, garage = false): TNullable<TStationInReach> {
    // Reach is measured from the stand, where it's drawn.
    const found = nearestTo([...this.#views].filter(([placed]) => (placed.station.kind === "garage") === garage && !this.#emptied.has(placed)), ([, view]) => view.pos, feet, SETTINGS.stations.range);

    if (!isDefined(found)) {
      return null;
    }

    const [placed, view] = found.item;

    return { placed, offer: stationOffer(placed.station, loadout, score, stock), distance: found.distance, view };
  }
}
