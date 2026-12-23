import type { TBarrelId } from "../content/barrels";
import type { TExplosive } from "../content/explosives";
import type { TPerkId } from "../content/perks";
import type { TTrapKind } from "../content/traps";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TFire, TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TBarrelSpot } from "../core/level";
import type { TPropCatalog, TPropSpec } from "../core/props";
import type { TStation } from "../core/stations";

import { invariant } from "@eoussama/core";
import { CELL_TILES } from "../core/grid";
import { MAX_BOARDS } from "../core/level";
import { ART_TILE_PIXELS, baseSize, imageForBase } from "../core/props";



/**
 * A rectangle of tiles, corners included: left, top, right, bottom.
 */
export type TTileSpan = readonly [number, number, number, number];

/**
 * The container colors walls are built in.
 */
export type TWallColor = "green" | "red";

/**
 * Lists every tile in a span.
 *
 * @param span The span
 * @returns Its tiles, row by row
 */
export function spanTiles(span: TTileSpan): TTile[] {
  const [left, top, right, bottom] = span;
  const tiles: TTile[] = [];

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      tiles.push({ x, y });
    }
  }

  return tiles;
}

/**
 * Builds a fragment of the town in its own tiles, placed in the level by whole cells, so its ground
 * lines up with everything else.
 */
export class FragmentBuilder {
  readonly #catalog: TPropCatalog;
  /** How far the fragment's own tiles sit from the level's */
  readonly #offset: TTile;
  readonly #ground: { cell: TTile; piece: number }[] = [];
  readonly #walls: TTile[] = [];
  readonly #props: TPropPlacement[] = [];
  #player: TTile | null = null;
  readonly #spawns: TTile[] = [];
  readonly #stations: { tile: TTile; station: TStation }[] = [];
  readonly #doors: { name: string; cost: number; tiles: TTile[]; opens: readonly TTile[] }[] = [];
  readonly #windows: { boards: number; tiles: TTile[] }[] = [];
  readonly #perks: { tile: TTile; perk: TPerkId }[] = [];
  readonly #boxes: TTile[] = [];
  readonly #traps: { cost: number; tiles: TTile[]; kind: TTrapKind }[] = [];
  readonly #terminals: TTile[] = [];
  readonly #barrels: TBarrelSpot[] = [];
  readonly #fires: TFire[] = [];

  /**
   * Starts a fragment.
   *
   * @param catalog Every baked prop, by name
   * @param origin The level cell the fragment's own top-left cell lands on
   */
  constructor(catalog: TPropCatalog, origin: TTile = { x: 0, y: 0 }) {
    this.#catalog = catalog;
    this.#offset = { x: origin.x * CELL_TILES, y: origin.y * CELL_TILES };
  }

  /**
   * Lays a street piece on a cell.
   *
   * @param cell The cell, in the fragment's own cells
   * @param piece The piece, by its index in the streets tileset
   * @returns The builder
   */
  ground(cell: TTile, piece: number): this {
    this.#ground.push({ cell: { x: cell.x + this.#offset.x / CELL_TILES, y: cell.y + this.#offset.y / CELL_TILES }, piece });

    return this;
  }

  /**
   * Places a prop by where its base's top-left corner goes. Its image lands on whole map art
   * pixels, as Tiled would place it.
   *
   * @param name The prop's name
   * @param left Where its base's left edge goes, in tiles
   * @param top Where its base's top edge goes, in tiles
   * @returns The builder
   */
  placeBase(name: string, left: number, top: number): this {
    const spec = this.#spec(name);
    const image = imageForBase(spec, left, top);
    const x = Math.round(image.left * ART_TILE_PIXELS) / ART_TILE_PIXELS;
    const bottom = Math.round(image.bottom * ART_TILE_PIXELS) / ART_TILE_PIXELS;
    const width = spec.width / ART_TILE_PIXELS;
    const height = spec.height / ART_TILE_PIXELS;

    this.#props.push({ name, image: { left: x + this.#offset.x, top: bottom - height + this.#offset.y, right: x + width + this.#offset.x, bottom: bottom + this.#offset.y } });

    return this;
  }

  /**
   * Places a prop with its base centered on a tile.
   *
   * @param name The prop's name
   * @param tile The tile
   * @returns The builder
   */
  placeOn(name: string, tile: TTile): this {
    const { width, depth } = baseSize(this.#spec(name));

    return this.placeBase(name, tile.x + (1 - width) / 2, tile.y + (1 - depth) / 2);
  }

  /**
   * Gets how much ground a prop's base takes up.
   *
   * @param name The prop's name
   * @returns Its base's size across and down, in tiles
   */
  baseOf(name: string): { readonly width: number; readonly depth: number } {
    return baseSize(this.#spec(name));
  }

  /**
   * Walls off tiles with nothing standing on them, such as the ground buildings cover.
   *
   * @param tiles The tiles
   * @returns The builder
   */
  wall(tiles: readonly TTile[]): this {
    this.#walls.push(...tiles.map(tile => this.#at(tile)));

    return this;
  }

  /**
   * Builds a wall one tile thick along a row: a container over every 4 tiles, low barriers over the
   * rest, or barriers all along for a fence, leaving gaps open.
   *
   * @param row The row
   * @param from Its first column
   * @param to Its last column
   * @param gaps Columns left open, for doors and windows
   * @param color The containers' color
   * @param fenced Whether it's a fence of low barriers only
   * @returns The builder
   */
  horizontalWall(row: number, from: number, to: number, gaps: ReadonlySet<number>, color: TWallColor, fenced = false): this {
    let x = from;

    while (x <= to) {
      if (gaps.has(x)) {
        x++;
        continue;
      }

      let run = 0;

      while (x + run <= to && !gaps.has(x + run)) {
        run++;
      }

      let start = x;

      // A fence is barriers all along.
      for (let containers = fenced ? 0 : Math.floor(run / 4); containers > 0; containers--, run -= 4, start += 4) {
        this.placeBase(`container-${color}-0`, start - 0.05, row - 0.1);
      }

      for (; run > 0; run--, start++) {
        this.placeBase("barrier-low-0", start - 0.08, row + 0.32);
      }

      x = start;
    }

    return this;
  }

  /**
   * Builds a wall two tiles thick down two columns: upright containers, each over 3 rows.
   *
   * @param column Its left column
   * @param from Its first row
   * @param to Its last row
   * @param color The containers' color
   * @returns The builder
   */
  verticalWall(column: number, from: number, to: number, color: TWallColor): this {
    invariant((to - from + 1) % 3 === 0, `A wall down column ${column} from row ${from} to ${to} isn't a whole number of containers`);

    for (let y = from; y <= to; y += 3) {
      this.placeBase(`container-${color}-1`, column - 0.04, y - 0.05);
    }

    return this;
  }

  /**
   * Sets where the player starts.
   *
   * @param tile The tile
   * @returns The builder
   */
  player(tile: TTile): this {
    this.#player = this.#at(tile);

    return this;
  }

  /**
   * Adds a zombie spawn.
   *
   * @param tile The tile
   * @returns The builder
   */
  spawn(tile: TTile): this {
    this.#spawns.push(this.#at(tile));

    return this;
  }

  /**
   * Adds a station on a wall tile: a gun or melee weapon for sale, or the upgrade bench.
   *
   * @param station What it sells
   * @param tile The wall tile it hangs on
   * @returns The builder
   */
  station(station: TStation, tile: TTile): this {
    this.#stations.push({ tile: this.#at(tile), station });

    return this;
  }

  /**
   * Adds a gun's wall station.
   *
   * @param gun The gun
   * @param tile The wall tile
   * @returns The builder
   */
  gun(gun: TGunId, tile: TTile): this {
    return this.station({ kind: "gun", gun }, tile);
  }

  /**
   * Adds a melee weapon's wall station.
   *
   * @param melee The melee weapon
   * @param tile The wall tile
   * @returns The builder
   */
  melee(melee: TMeleeId, tile: TTile): this {
    return this.station({ kind: "melee", melee }, tile);
  }

  /**
   * Adds a stand selling grenades or sensor bombs.
   *
   * @param explosive Which
   * @param tile The wall tile
   * @returns The builder
   */
  explosive(explosive: TExplosive, tile: TTile): this {
    return this.station({ kind: "explosive", explosive }, tile);
  }

  /**
   * Adds a paid door across a span of tiles.
   *
   * @param name What it opens onto, for the prompt
   * @param cost What it costs
   * @param span The tiles it closes
   * @param opens The crossings of the town it joins, which the town grows around once it's open
   * @returns The builder
   */
  door(name: string, cost: number, span: TTileSpan, opens: readonly TTile[] = []): this {
    this.#doors.push({ name, cost, tiles: this.#span(span), opens });

    return this;
  }

  /**
   * Adds a boarded window across a span of tiles.
   *
   * @param span The tiles it closes
   * @param boards How many boards it holds
   * @returns The builder
   */
  window(span: TTileSpan, boards = MAX_BOARDS): this {
    this.#windows.push({ boards, tiles: this.#span(span) });

    return this;
  }

  /**
   * Adds a perk machine.
   *
   * @param perk The perk it sells
   * @param tile The tile it stands on
   * @returns The builder
   */
  perk(perk: TPerkId, tile: TTile): this {
    this.#perks.push({ tile: this.#at(tile), perk });

    return this;
  }

  /**
   * Adds a spot the mystery box can stand on.
   *
   * @param tile The tile
   * @returns The builder
   */
  box(tile: TTile): this {
    this.#boxes.push(this.#at(tile));

    return this;
  }

  /**
   * Adds a trap across a span, and the terminal it's switched on at.
   *
   * @param span The tiles it covers
   * @param cost What switching it on costs
   * @param terminal The tile its terminal stands on
   * @param kind What kind it is
   * @returns The builder
   */
  trap(span: TTileSpan, cost: number, terminal: TTile, kind: TTrapKind): this {
    this.#traps.push({ cost, tiles: this.#span(span), kind });
    this.#terminals.push(this.#at(terminal));

    return this;
  }

  /**
   * Adds a barrel that bursts.
   *
   * @param tile The tile it stands on
   * @param kind What's in it
   * @returns The builder
   */
  barrel(tile: TTile, kind: TBarrelId): this {
    this.#barrels.push({ ...this.#at(tile), kind });

    return this;
  }

  /**
   * Sets something burning.
   *
   * @param fire Where, how high its flames start and which way its smoke hangs, in tiles
   * @returns The builder
   */
  fire(fire: TFire): this {
    this.#fires.push({ ...fire, ...this.#at(fire) });

    return this;
  }

  /**
   * Finishes the fragment.
   *
   * @returns The fragment
   */
  build(): TFragment {
    return {
      ground: this.#ground,
      walls: this.#walls,
      props: this.#props,
      player: this.#player,
      spawns: this.#spawns,
      stations: this.#stations,
      doors: this.#doors,
      windows: this.#windows,
      perks: this.#perks,
      boxes: this.#boxes,
      traps: this.#traps,
      terminals: this.#terminals,
      barrels: this.#barrels,
      fires: this.#fires,
    };
  }

  /**
   * Gets a prop from the catalog.
   *
   * @param name The prop's name
   * @returns The prop
   */
  #spec(name: string): TPropSpec {
    const spec = this.#catalog.get(name);

    invariant(spec, `There is no prop named "${name}"`);

    return spec;
  }

  /**
   * Moves a tile of the fragment's own into the level's tiles.
   *
   * @param tile The tile
   * @returns The level's tile
   */
  #at(tile: TTile): TTile {
    return { x: tile.x + this.#offset.x, y: tile.y + this.#offset.y };
  }

  /**
   * Lists a span's tiles in the level's tiles.
   *
   * @param span The span, in the fragment's own tiles
   * @returns The tiles
   */
  #span(span: TTileSpan): TTile[] {
    return spanTiles(span).map(tile => this.#at(tile));
  }
}
