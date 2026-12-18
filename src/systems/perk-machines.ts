import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene, Sprite } from "excalibur";
import type { TPerkId } from "../content/perks";
import type { TTile } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { Actor, Circle, Color, vec } from "excalibur";

import { Sign } from "../actors/sign";
import { depthAt } from "../art/depth";
import { propSprite } from "../art/tiled-map";
import { PERKS } from "../content/perks";
import { tileCenter } from "../core/grid";
import { perkOffer } from "../core/perks";
import { distance } from "../core/vec";



/**
 * How much bigger than the kit's chest a perk machine or the mystery box is drawn.
 */
export const CHEST_SCALE = 2.5;

/**
 * Glows lie on the ground, under everyone.
 */
const GLOW_DEPTH = -0.45;

/**
 * Puts a scaled-up chest on a tile, standing on its bottom edge, with a colored glow under it.
 *
 * @param scene The scene
 * @param tile The tile
 * @param tileSize The game's tile size
 * @param chest The chest sprite, at map art resolution
 * @param mapScale How large map art is drawn
 * @param glow The glow's color
 * @returns The chest's actor and the glow's actor
 */
export function placeChest(scene: Scene, tile: TTile, tileSize: number, chest: Sprite, mapScale: number, glow: string): { chest: Actor; glow: Actor } {
  const bottom = (tile.y + 1) * tileSize;
  const center = (tile.x + 0.5) * tileSize;
  const body = new Actor({ pos: vec(center, bottom), anchor: vec(0.5, 1), z: depthAt(bottom) });
  const light = new Actor({ pos: vec(center, bottom - tileSize * 0.3), z: GLOW_DEPTH });

  body.graphics.use(chest);
  body.scale = vec(mapScale * CHEST_SCALE, mapScale * CHEST_SCALE);
  light.graphics.use(new Circle({ radius: tileSize * 0.9, color: Color.fromHex(glow) }));
  light.graphics.opacity = 0.35;
  scene.add(body);
  scene.add(light);

  return { chest: body, glow: light };
}

/**
 * A perk machine the player stands at, and what it offers.
 */
export interface TPerkInReach {
  readonly perk: TPerkId;
  readonly offer: TOffer;
  readonly distance: number;
}

/**
 * The level's perk machines: glowing chests with a sign each, and the perks bought this run.
 */
export class PerkMachines {
  readonly #level: TLevel;
  readonly #signs: Sign[];
  #owned = new Set<TPerkId>();

  /**
   * Sets up every machine.
   *
   * @param scene The scene
   * @param level The level
   * @param map The loaded map, whose props tileset has the chest
   */
  constructor(scene: Scene, level: TLevel, map: TiledResource) {
    const { tileSize } = level.grid;
    const mapScale = tileSize / map.map.tilewidth;
    const chest = propSprite(map, "chest");

    this.#level = level;
    this.#signs = level.perks.map(({ tile, perk }) => {
      const { chest: body } = placeChest(scene, tile, tileSize, chest.clone(), mapScale, PERKS[perk].color);
      const sign = new Sign({ x: body.pos.x, y: body.pos.y - chest.height * mapScale * CHEST_SCALE - 2 });

      scene.add(sign);

      return sign;
    });
    this.#show();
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
    let found: TNullable<TPerkId> = null;
    let best = range;

    for (const { tile, perk } of this.#level.perks) {
      const gap = distance(tileCenter(this.#level.grid, tile), feet);

      if (gap <= best) {
        found = perk;
        best = gap;
      }
    }

    return isDefined(found) ? { perk: found, offer: perkOffer(found, this.#owned, score), distance: best } : null;
  }

  /**
   * Shows each machine's perk and price, grayed out once bought.
   */
  #show(): void {
    this.#level.perks.forEach(({ perk }, index) => {
      const { name, price, color } = PERKS[perk];
      const owned = this.#owned.has(perk);

      this.#signs[index]?.show({ title: name, detail: owned ? "Owned" : `${price} points`, color, dim: owned });
    });
  }
}
