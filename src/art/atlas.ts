import type { TNullable } from "@eoussama/core";
import type { Loadable, Sprite } from "excalibur";
import type { TPropCatalog, TPropSpec, TTilesetTile } from "../core/props";

import { invariant } from "@eoussama/core";
import { ImageSource } from "excalibur";

import { propCatalog } from "../core/props";



/**
 * The streets tileset as saved: one image of street pieces, tiled in a grid.
 */
interface TStreetsTileset {
  readonly image: string;
  readonly tilewidth: number;
  readonly columns: number;
}

/**
 * The street pieces' image, and how its tiles are laid out.
 */
export interface TStreets {
  readonly image: HTMLImageElement;
  /** Pixels per tile */
  readonly tile: number;
  readonly columns: number;
}

/**
 * The map art the sprite baker writes: the props tileset (each prop its own image, with its base
 * and shadow) and the streets tileset (the ground's pieces). Loaded once before the game starts;
 * everything that draws a prop or the ground reads it from here.
 */
export class Atlas implements Loadable<Atlas> {
  data: Atlas = this;
  readonly #folder: string;
  #catalog: TPropCatalog = new Map();
  readonly #images = new Map<string, ImageSource>();
  #streets: TNullable<{ readonly source: ImageSource; readonly tile: number; readonly columns: number }> = null;
  #loaded = false;
  /** How many of its images have loaded, and how many it has */
  #done = 0;
  #total = 0;
  /** Called as each of its images loads, such as for the loading screen */
  onProgress: TNullable<() => void> = null;

  /**
   * Creates the atlas.
   *
   * @param folder Where the tilesets are served from, ending in a slash
   */
  constructor(folder: string) {
    this.#folder = folder;
  }

  /**
   * Whether the tilesets and their images have loaded.
   *
   * @returns Whether they have
   */
  get isLoaded(): boolean {
    return this.#loaded;
  }

  /**
   * How far its images have loaded, from 0 to 1.
   *
   * @returns The share
   */
  get progress(): number {
    return this.#loaded ? 1 : this.#total > 0 ? this.#done / this.#total : 0;
  }

  /**
   * Loads both tilesets, then every image they name, telling as each one loads.
   *
   * @returns The atlas
   */
  async load(): Promise<Atlas> {
    const [props, streets] = await Promise.all([
      this.#json<{ readonly tiles: readonly TTilesetTile[] }>("props.tsj"),
      this.#json<TStreetsTileset>("streets.tsj"),
    ]);

    this.#catalog = propCatalog(props.tiles);

    for (const spec of this.#catalog.values()) {
      for (const image of [spec.image, spec.shadow]) {
        if (image && !this.#images.has(image)) {
          this.#images.set(image, new ImageSource(`${this.#folder}${image}`));
        }
      }
    }

    const source = new ImageSource(`${this.#folder}${streets.image}`);

    this.#streets = { source, tile: streets.tilewidth, columns: streets.columns };

    const images = [source, ...this.#images.values()];

    this.#total = images.length;
    await Promise.all(images.map(async (image) => {
      await image.load();
      this.#done += 1;
      this.onProgress?.();
    }));
    this.#loaded = true;

    return this;
  }

  /**
   * Every baked prop, by name.
   *
   * @returns The catalog
   */
  get catalog(): TPropCatalog {
    return this.#catalog;
  }

  /**
   * The street pieces' image.
   *
   * @returns The image and its layout
   */
  get streets(): TStreets {
    invariant(this.#streets, "The atlas isn't loaded");

    return { image: this.#streets.source.image, tile: this.#streets.tile, columns: this.#streets.columns };
  }

  /**
   * Gets a baked prop.
   *
   * @param name The prop's name, such as `barrel`
   * @returns The prop
   */
  spec(name: string): TPropSpec {
    const spec = this.#catalog.get(name);

    invariant(spec, `There is no baked prop named "${name}"`);

    return spec;
  }

  /**
   * Makes a sprite of a prop, its own to scale or tint.
   *
   * @param name The prop's name
   * @returns The sprite
   */
  sprite(name: string): Sprite {
    return this.#sprite(this.spec(name).image);
  }

  /**
   * Finds where a prop's image is served from, to show it on the page.
   *
   * @param name The prop's name
   * @returns The address
   */
  url(name: string): string {
    return `${this.#folder}${this.spec(name).image}`;
  }

  /**
   * Makes a sprite of a prop's baked shadow.
   *
   * @param name The prop's name
   * @returns The sprite, or `null` when it casts none
   */
  shadow(name: string): TNullable<Sprite> {
    const image = this.spec(name).shadow;

    return image ? this.#sprite(image) : null;
  }

  /**
   * Makes a sprite of a loaded image.
   *
   * @param image The image, relative to the tilesets
   * @returns The sprite
   */
  #sprite(image: string): Sprite {
    const source = this.#images.get(image);

    invariant(source, `The atlas has no image "${image}"`);

    return source.toSprite();
  }

  /**
   * Fetches one of the tilesets.
   *
   * @param name Its file name
   * @returns Its JSON
   */
  async #json<T>(name: string): Promise<T> {
    const response = await fetch(`${this.#folder}${name}`);

    invariant(response.ok, `Couldn't load ${name}: ${response.status}`);

    return await response.json() as T;
  }
}
