import type { TNullable } from "@eoussama/core";
import type { TTile } from "./grid";
import type { TBox, TVec } from "./vec";



/**
 * How many pixels map art has per tile: props and street pieces are baked at twice the game's
 * tile size, so they stay sharp zoomed in.
 */
export const ART_TILE_PIXELS = 64;

/**
 * A rectangle, in tiles.
 */
export interface TTileRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * A baked prop: its image, and what the game needs to stand it on the ground.
 */
export interface TPropSpec {
  readonly name: string;
  /** Its image, relative to the props tileset */
  readonly image: string;
  /** Its image's size, in map art pixels */
  readonly width: number;
  readonly height: number;
  /** Whether it blocks where its base stands */
  readonly solid: boolean;
  /** Whether bullets fly over it, such as a traffic cone */
  readonly low: boolean;
  /** Whether it lies flat on the ground, such as a blood pool, under everything standing */
  readonly flat: boolean;
  /** Its base, as fractions of its image: where it meets the ground */
  readonly foot: TNullable<{ readonly x: number; readonly y: number; readonly w: number; readonly h: number }>;
  /** Where its baked shadow's top-left sits from its image's, in the image's pixels */
  readonly shadowOffset: TNullable<{ readonly x: number; readonly y: number }>;
  /** Its baked shadow's image, relative to the props tileset */
  readonly shadow: TNullable<string>;
}

/**
 * A tile of a Tiled tileset saved as JSON, as far as the catalog reads it.
 */
export interface TTilesetTile {
  readonly id: number;
  readonly image?: string;
  readonly imagewidth?: number;
  readonly imageheight?: number;
  readonly properties?: readonly { readonly name: string; readonly value: unknown }[];
}

/**
 * Every baked prop, by name.
 */
export type TPropCatalog = ReadonlyMap<string, TPropSpec>;

/**
 * Reads the props tileset into a catalog of props by name, each with its shadow.
 *
 * @param tiles The tileset's tiles
 * @returns The catalog
 */
export function propCatalog(tiles: readonly TTilesetTile[]): TPropCatalog {
  const property = (tile: TTilesetTile, name: string): unknown => tile.properties?.find(found => found.name === name)?.value;
  const shadows = new Map(tiles.flatMap((tile) => {
    const of = property(tile, "shadowof");

    return typeof of === "string" && tile.image ? [[of, tile.image] as const] : [];
  }));

  return new Map(tiles.flatMap((tile) => {
    const name = property(tile, "prop");

    if (typeof name !== "string" || !tile.image) {
      return [];
    }

    const [x, y, w, h] = ["footx", "footy", "footw", "footh"].map(key => property(tile, key));
    const [shadowX, shadowY] = ["shadowx", "shadowy"].map(key => property(tile, key));
    const spec: TPropSpec = {
      name,
      image: tile.image,
      width: tile.imagewidth ?? 0,
      height: tile.imageheight ?? 0,
      solid: property(tile, "solid") === true,
      low: property(tile, "low") === true,
      flat: property(tile, "flat") === true,
      foot: [x, y, w, h].every(value => typeof value === "number") ? { x: x as number, y: y as number, w: w as number, h: h as number } : null,
      shadowOffset: typeof shadowX === "number" && typeof shadowY === "number" ? { x: shadowX, y: shadowY } : null,
      shadow: shadows.get(name) ?? null,
    };

    return [[name, spec] as const];
  }));
}

/**
 * Gets how much ground a prop's base takes up, across and down, in tiles.
 *
 * @param spec The prop
 * @returns Its base's size, or nothing for a prop without one
 */
export function baseSize(spec: TPropSpec): { readonly width: number; readonly depth: number } {
  return { width: ((spec.foot?.w ?? 0) * spec.width) / ART_TILE_PIXELS, depth: ((spec.foot?.h ?? 0) * spec.height) / ART_TILE_PIXELS };
}

/**
 * How much of a tile, across and down, a prop's base must cover to make the tile solid.
 */
const SOLID_COVER = 0.3;

/**
 * Checks whether a prop's base is smaller than a tile both ways, such as a traffic cone's, so it
 * blocks with its own base instead of a whole tile.
 *
 * @param base The base, in tiles
 * @returns Whether it's small
 */
export function isSmall(base: TTileRect): boolean {
  return base.right - base.left < 1 && base.bottom - base.top < 1;
}

/**
 * Lists the tiles a prop's base covers enough to be solid: those it covers at least
 * {@link SOLID_COVER} of the way across and down, or, for a prop smaller than that, the tile
 * under its middle.
 *
 * @param base The base, in tiles
 * @returns The tiles
 */
export function footprintTiles(base: TTileRect): TTile[] {
  const tiles: TTile[] = [];

  for (let y = Math.floor(base.top); y < Math.ceil(base.bottom); y++) {
    for (let x = Math.floor(base.left); x < Math.ceil(base.right); x++) {
      const across = Math.min(base.right, x + 1) - Math.max(base.left, x);
      const down = Math.min(base.bottom, y + 1) - Math.max(base.top, y);

      if (across >= SOLID_COVER && down >= SOLID_COVER) {
        tiles.push({ x, y });
      }
    }
  }

  return tiles.length > 0 ? tiles : [{ x: Math.floor((base.left + base.right) / 2), y: Math.floor((base.top + base.bottom) / 2) }];
}

/**
 * Gets where a prop's base sits, from where its image is drawn.
 *
 * @param spec The prop
 * @param image Its image's box, in tiles
 * @returns The base, in tiles, or `null` for a prop without one
 */
export function propBase(spec: Pick<TPropSpec, "foot">, image: TTileRect): TNullable<TTileRect> {
  if (!spec.foot) {
    return null;
  }

  const width = image.right - image.left;
  const height = image.bottom - image.top;
  const left = image.left + spec.foot.x * width;
  const top = image.top + spec.foot.y * height;

  return { left, top, right: left + spec.foot.w * width, bottom: top + spec.foot.h * height };
}

/**
 * How high above its base a prop stops shots, in tiles: about as high as a gun is held. Barrels,
 * barriers and crates are all lower, but a street light's pole goes on far over anyone's head.
 */
const SHOT_HEIGHT = 0.75;

/**
 * Gets the part of a small prop that shots strike: over its base's width, as high as it's drawn,
 * but no higher than shots fly, so they pass under the top of a pole.
 *
 * @param base Its base, in tiles
 * @param top Its image's top edge, in tiles
 * @returns The part, in tiles
 */
export function struckPart(base: TTileRect, top: number): TTileRect {
  return { ...base, top: Math.max(top, base.top - SHOT_HEIGHT) };
}

/**
 * Gets where a prop's image goes so its base's top-left corner lands on a point.
 *
 * @param spec The prop
 * @param left Where its base's left edge goes, in tiles
 * @param top Where its base's top edge goes, in tiles
 * @returns Its image's box, in tiles
 */
export function imageForBase(spec: TPropSpec, left: number, top: number): TTileRect {
  const width = spec.width / ART_TILE_PIXELS;
  const height = spec.height / ART_TILE_PIXELS;
  const imageLeft = left - (spec.foot?.x ?? 0) * width;
  const imageTop = top - (spec.foot?.y ?? 0) * height;

  return { left: imageLeft, top: imageTop, right: imageLeft + width, bottom: imageTop + height };
}

/**
 * Where a prop stands with its base's middle on a point, in world units: its base, the part of its
 * body that shots strike, where its image's bottom-left corner goes, and where its shadow's
 * top-left corner goes, for a prop that casts one.
 */
export interface TPropFrame {
  readonly base: TBox;
  readonly body: TBox;
  readonly image: TVec;
  readonly shadow: TNullable<TVec>;
}

/**
 * Stands a prop with its base's middle on a point, as the town stands it: drawn at map scale, its
 * shadow where it was baked beside it.
 *
 * @param spec The prop
 * @param middle Where its base's middle goes, in world units
 * @param tileSize The game's tile size, in world units
 * @returns Where it stands, or `null` for a prop without a base
 */
export function propFrame(spec: TPropSpec, middle: TVec, tileSize: number): TNullable<TPropFrame> {
  const size = baseSize(spec);
  const image = imageForBase(spec, middle.x / tileSize - size.width / 2, middle.y / tileSize - size.depth / 2);
  const base = propBase(spec, image);

  if (!base) {
    return null;
  }

  const scale = tileSize / ART_TILE_PIXELS;
  const world = (box: TTileRect): TBox => ({ left: box.left * tileSize, top: box.top * tileSize, right: box.right * tileSize, bottom: box.bottom * tileSize });

  return {
    base: world(base),
    body: world(struckPart(base, image.top)),
    image: { x: image.left * tileSize, y: image.bottom * tileSize },
    shadow: spec.shadowOffset ? { x: image.left * tileSize + spec.shadowOffset.x * scale, y: image.top * tileSize + spec.shadowOffset.y * scale } : null,
  };
}

/**
 * Finds the next way a prop was baked lying, a quarter turn on, for props baked more than one way
 * and named by their turn, such as `barrier-plastic-0` and `barrier-plastic-1`: after the last
 * turn comes the first again.
 *
 * @param name The prop's name
 * @param has Whether a prop by a name exists
 * @returns The turned prop's name, or `null` for a prop baked only one way
 */
export function turnedProp(name: string, has: (name: string) => boolean): TNullable<string> {
  const match = /^(.+)-(\d+)$/.exec(name);

  if (!match) {
    return null;
  }

  const [, stem = "", turn = "0"] = match;
  const next = `${stem}-${Number(turn) + 1}`;
  const first = `${stem}-0`;

  if (has(next)) {
    return next;
  }

  return first !== name && has(first) ? first : null;
}
