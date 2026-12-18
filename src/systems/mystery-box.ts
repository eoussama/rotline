import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene, Sprite } from "excalibur";
import type { TBoxPrize } from "../core/box";
import type { TLevel } from "../core/level";
import type { TLoadout } from "../core/loadout";
import type { TRandom } from "../core/random";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TVec } from "../core/vec";
import type { TWeaponId } from "../resources";

import { isDefined } from "@eoussama/core";
import { Actor, vec } from "excalibur";

import { Sign } from "../actors/sign";
import { propSprite } from "../art/tiled-map";
import { BOX_PRICE, boxOffer, nextSpot, prizeName, rollPrize, usesBeforeMoving } from "../core/box";
import { tileCenter } from "../core/grid";
import { distance } from "../core/vec";
import { Resources, WEAPON_IDS } from "../resources";
import { SETTINGS } from "../settings";
import { placeChest } from "./perk-machines";



/**
 * The box's glow and sign color.
 */
const BOX_COLOR = "#b48cff";

/**
 * How often the spinning box changes the icon it shows, in seconds.
 */
const SPIN_STEP = 0.1;

/**
 * Icons float above everything.
 */
const ICON_DEPTH = 8.5;

/**
 * Where the box is in a roll: waiting, spinning, offering its prize, or gone while it moves.
 */
type TBoxPhase = "idle" | "spinning" | "offering" | "away";

/**
 * The box offer the player stands at.
 */
export interface TBoxInReach {
  readonly offer: TOffer;
  readonly distance: number;
}

/**
 * The mystery box: it stands on one of the level's box spots, spins for a random prize when paid,
 * offers the prize for a while, and after a few uses moves to another spot. Empty spots show a
 * broken pallet.
 */
export class MysteryBox {
  readonly #level: TLevel;
  readonly #random: TRandom;
  /** Each spot's chest and glow, shown while the box stands there, and the pallet shown otherwise */
  readonly #spots: readonly { readonly chest: Actor; readonly glow: Actor; readonly pallet: Actor }[];
  readonly #sign: Sign;
  readonly #icon: Actor;
  readonly #icons = new Map<TWeaponId, Sprite>();
  #spot = 0;
  #phase: TBoxPhase = "idle";
  #timer = 0;
  #usesLeft = 0;
  #prize: TNullable<TBoxPrize> = null;

  /**
   * Sets up the box on its first spot.
   *
   * @param scene The scene
   * @param level The level
   * @param map The loaded map, whose props tileset has the chests and pallet
   * @param random The random generator
   */
  constructor(scene: Scene, level: TLevel, map: TiledResource, random: TRandom) {
    const { tileSize } = level.grid;
    const mapScale = tileSize / map.map.tilewidth;
    const chest = propSprite(map, "chest-special");
    const pallet = propSprite(map, "pallet-broken");

    this.#level = level;
    this.#random = random;
    this.#spots = level.boxes.map((tile) => {
      const placed = placeChest(scene, tile, tileSize, chest.clone(), mapScale, BOX_COLOR);
      const empty = new Actor({ pos: placed.chest.pos.clone(), anchor: vec(0.5, 1), z: placed.chest.z });

      empty.graphics.use(pallet.clone());
      empty.scale = vec(mapScale * 1.5, mapScale * 1.5);
      scene.add(empty);

      return { ...placed, pallet: empty };
    });

    this.#sign = new Sign(vec(0, 0));
    this.#icon = new Actor({ z: ICON_DEPTH, scale: vec(0.4, 0.4) });
    scene.add(this.#sign);
    scene.add(this.#icon);
    this.reset();
  }

  /**
   * Puts the box back on its first spot, for a new run.
   */
  reset(): void {
    this.#spot = 0;
    this.#phase = "idle";
    this.#prize = null;
    this.#usesLeft = usesBeforeMoving(this.#random);
    this.#show();
  }

  /**
   * Finds the box if the player stands at it, with what it offers now.
   *
   * @param feet Where the player stands
   * @param score The run's score
   * @param range How far the player can reach
   * @returns The offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number): TNullable<TBoxInReach> {
    const tile = this.#level.boxes[this.#spot];

    if (!isDefined(tile) || this.#phase === "away") {
      return null;
    }

    const gap = distance(tileCenter(this.#level.grid, tile), feet);

    if (gap > range) {
      return null;
    }

    switch (this.#phase) {
      case "spinning":
        return { offer: { ...boxOffer(score), blocked: "busy" }, distance: gap };

      case "offering":
        return { offer: { action: "takePrize", label: `Take the ${this.#prize ? prizeName(this.#prize) : "prize"}`, price: 0, scoreGate: 0, blocked: null }, distance: gap };

      default:
        return { offer: boxOffer(score), distance: gap };
    }
  }

  /**
   * Spins the box for a prize; the roll is already paid for.
   *
   * @param loadout What the player carries, which the prize never repeats
   */
  roll(loadout: TLoadout): void {
    this.#prize = rollPrize(loadout, this.#random);
    this.#phase = "spinning";
    this.#timer = SETTINGS.box.spinSeconds;
    this.#usesLeft--;
  }

  /**
   * Takes the prize on offer.
   *
   * @returns The prize, or `null` when none is on offer
   */
  take(): TNullable<TBoxPrize> {
    const prize = this.#phase === "offering" ? this.#prize : null;

    if (isDefined(prize)) {
      this.#settle();
    }

    return prize;
  }

  /**
   * Runs the box's spin, offer and move for one frame.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#timer -= seconds;

    if (this.#phase === "spinning" && this.#timer <= 0) {
      this.#phase = "offering";
      this.#timer = SETTINGS.box.offerSeconds;
    }
    else if (this.#phase === "offering" && this.#timer <= 0) {
      // An unclaimed prize is lost.
      this.#settle();
    }
    else if (this.#phase === "away" && this.#timer <= 0) {
      this.#spot = nextSpot(this.#level.boxes.length, this.#spot, this.#random);
      this.#usesLeft = usesBeforeMoving(this.#random);
      this.#phase = "idle";
    }

    this.#show();
  }

  /**
   * Ends a roll: the box waits again, or leaves to move once its uses run out.
   */
  #settle(): void {
    this.#prize = null;

    if (this.#usesLeft <= 0 && this.#level.boxes.length > 1) {
      this.#phase = "away";
      this.#timer = SETTINGS.box.awaySeconds;
    }
    else {
      this.#phase = "idle";
    }
  }

  /**
   * Gets the icon for a weapon, made once.
   *
   * @param weapon The weapon
   * @returns The sprite
   */
  #iconFor(weapon: TWeaponId): Sprite {
    let icon = this.#icons.get(weapon);

    if (!icon) {
      icon = Resources.icons[weapon].toSprite();
      this.#icons.set(weapon, icon);
    }

    return icon;
  }

  /**
   * Shows the box on its spot (or nowhere while away), its sign, and the icon over it while
   * spinning or offering.
   */
  #show(): void {
    const here = this.#phase === "away" ? -1 : this.#spot;

    this.#spots.forEach(({ chest, glow, pallet }, index) => {
      chest.graphics.isVisible = index === here;
      glow.graphics.isVisible = index === here;
      pallet.graphics.isVisible = index !== here;
    });

    const chest = this.#spots[here]?.chest;

    this.#sign.graphics.isVisible = isDefined(chest);
    this.#icon.graphics.isVisible = isDefined(chest) && (this.#phase === "spinning" || this.#phase === "offering");

    if (!isDefined(chest)) {
      return;
    }

    // The chest's top: its drawn height above where it stands.
    const top = chest.pos.y - (chest.graphics.current?.height ?? 0) * chest.scale.y;

    this.#sign.pos.setTo(chest.pos.x, top - 2);
    this.#icon.pos.setTo(chest.pos.x, top - 34);
    this.#sign.show({ title: "Mystery box", detail: this.#phase === "offering" ? "Take it!" : `${BOX_PRICE} points`, color: BOX_COLOR, dim: false });

    if (this.#phase === "spinning") {
      // A different weapon every step, until it lands on the prize.
      const step = Math.floor(this.#timer / SPIN_STEP);

      this.#icon.graphics.use(this.#iconFor(WEAPON_IDS[step % WEAPON_IDS.length] ?? "pistol"));
    }
    else if (this.#phase === "offering" && this.#prize) {
      this.#icon.graphics.use(this.#iconFor(this.#prize.kind === "gun" ? this.#prize.gun : this.#prize.melee));
    }
  }
}
