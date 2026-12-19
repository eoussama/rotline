import type { ExcaliburGraphicsContext } from "excalibur";
import type { TVec } from "../core/vec";

import { Color, vec } from "excalibur";

import { stamp } from "./draw-layer";
import { fxTextures } from "./textures";



/**
 * Seconds a muzzle flash shows.
 */
const FLASH_SECONDS = 0.055;

/**
 * Seconds a bullet's trail takes to fade once the bullet is gone.
 */
const TRAIL_SECONDS = 0.14;

/**
 * How long the faint trail behind a flying bullet is, and how long the bright slug itself, in
 * world units.
 */
const TAIL = 90;
const SLUG = 13;

/**
 * How many pieces the trail is drawn in, each fainter than the one ahead.
 */
const TAIL_PIECES = 6;

/**
 * The trail's color, and the hot core of each slug.
 */
const SMOKE = Color.fromHex("#efe7d2");
const CORE = Color.fromHex("#fffbe8");
const FLASH_GLOW = Color.fromHex("#fff2b8");

/**
 * A flying bullet, as gunfire draws it.
 */
export interface TTracer {
  readonly origin: TVec;
  readonly pos: TVec;
  readonly streak: Color;
}

/**
 * How long a muzzle flash reaches at size 1, in world units.
 */
const FLASH_LENGTH = 36;

/**
 * A muzzle flash, or a glint where a bullet strikes.
 */
interface TFlash {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly image: HTMLImageElement;
  readonly scale: number;
  life: number;
}

/**
 * The tail a bullet leaves where it stopped, fading.
 */
interface TTrail {
  /** Where the bullet stopped */
  readonly x: number;
  readonly y: number;
  /** The way it flew */
  readonly dx: number;
  readonly dy: number;
  /** How long the tail was */
  readonly length: number;
  life: number;
}

/**
 * What guns leave in the air: muzzle flashes, and every bullet as a bright slug with a faint trail
 * tapering behind it, which fades where the bullet stops.
 */
export class Gunfire {
  readonly #flashes: TFlash[] = [];
  readonly #trails: TTrail[] = [];

  /**
   * Flashes a muzzle.
   *
   * @param muzzle Where the gun's barrel ends
   * @param angle The way it fires, in radians
   * @param size How big the flash is, bigger for heavier guns
   * @param pick Picks one of the flash shapes, from 0 up to 1
   */
  flash(muzzle: TVec, angle: number, size: number, pick: number): void {
    const { flashes } = fxTextures();
    const image = flashes[Math.floor(pick * flashes.length)] ?? flashes[0];

    if (image) {
      this.#flashes.push({ x: muzzle.x, y: muzzle.y, angle, image, scale: size, life: FLASH_SECONDS });
    }
  }

  /**
   * Flashes a glint of light, such as where a bullet strikes metal or stone.
   *
   * @param position Where
   * @param size How big
   * @param turn Turns the glint, from 0 up to 1, so no two look alike
   */
  glint(position: TVec, size: number, turn: number): void {
    this.#flashes.push({ x: position.x, y: position.y, angle: turn * Math.PI, image: fxTextures().flare, scale: size, life: FLASH_SECONDS });
  }

  /**
   * Leaves a bullet's trail fading where it stopped.
   *
   * @param from Where it was fired
   * @param to Where it stopped
   */
  trail(from: TVec, to: TVec): void {
    const span = Math.hypot(to.x - from.x, to.y - from.y);

    if (span > 0) {
      this.#trails.push({ x: to.x, y: to.y, dx: (to.x - from.x) / span, dy: (to.y - from.y) / span, length: Math.min(TAIL, span), life: TRAIL_SECONDS });
    }
  }

  /**
   * Ages flashes and trails.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const list of [this.#flashes, this.#trails]) {
      let kept = 0;

      for (const item of list) {
        item.life -= seconds;

        if (item.life > 0) {
          list[kept++] = item;
        }
      }

      list.length = kept;
    }
  }

  /**
   * Draws fading trails, the bullets in flight, and muzzle flashes.
   *
   * @param context The graphics context
   * @param tracers The bullets in flight
   */
  draw(context: ExcaliburGraphicsContext, tracers: Iterable<TTracer>): void {
    for (const trail of this.#trails) {
      this.#tail(context, trail.x, trail.y, trail.dx, trail.dy, trail.length, trail.life / TRAIL_SECONDS);
    }

    for (const tracer of tracers) {
      const dx = tracer.pos.x - tracer.origin.x;
      const dy = tracer.pos.y - tracer.origin.y;
      const span = Math.hypot(dx, dy);

      if (span === 0) {
        continue;
      }

      const ux = dx / span;
      const uy = dy / span;
      const slug = Math.min(SLUG, span);
      const back = { x: tracer.pos.x - ux * slug, y: tracer.pos.y - uy * slug };
      const core = { x: tracer.pos.x - ux * slug * 0.55, y: tracer.pos.y - uy * slug * 0.55 };

      this.#tail(context, tracer.pos.x, tracer.pos.y, ux, uy, Math.min(TAIL, span), 1);
      this.#line(context, back, tracer.pos, tracer.streak, 1, 3.6);
      this.#line(context, core, tracer.pos, CORE, 0.85, 1.4);
    }

    const glow = fxTextures().glow;

    for (const flash of this.#flashes) {
      const share = flash.life / FLASH_SECONDS;

      stamp(context, glow, { x: flash.x, y: flash.y, rotation: 0, scale: flash.scale * 0.9, opacity: 0.45 * share, tint: FLASH_GLOW });
      stamp(context, flash.image, { x: flash.x, y: flash.y, rotation: flash.angle, scale: (flash.scale * FLASH_LENGTH) / flash.image.width, opacity: Math.min(1, share * 1.6) });
    }
  }

  /**
   * Clears every flash and trail.
   */
  reset(): void {
    this.#flashes.length = 0;
    this.#trails.length = 0;
  }

  /**
   * Draws the faint trail behind a bullet: pieces fading out the farther back they are.
   *
   * @param context The graphics context
   * @param x Where the bullet is, across
   * @param y Where the bullet is, down
   * @param dx The way it flies, across
   * @param dy The way it flies, down
   * @param length How long the trail is
   * @param strength How strong it is, fading to 0 after the bullet stops
   */
  #tail(context: ExcaliburGraphicsContext, x: number, y: number, dx: number, dy: number, length: number, strength: number): void {
    for (let piece = 0; piece < TAIL_PIECES; piece++) {
      const near = (length * piece) / TAIL_PIECES;
      const far = (length * (piece + 1)) / TAIL_PIECES;

      this.#line(context, { x: x - dx * near, y: y - dy * near }, { x: x - dx * far, y: y - dy * far }, SMOKE, 0.55 * strength * (1 - piece / TAIL_PIECES), 2.6 - piece * 0.3);
    }
  }

  /**
   * Draws a faded line.
   *
   * @param context The graphics context
   * @param from One end
   * @param to The other end
   * @param color Its color
   * @param alpha Its opacity
   * @param thickness Its width
   */
  #line(context: ExcaliburGraphicsContext, from: TVec, to: TVec, color: Color, alpha: number, thickness: number): void {
    // The graphics context queues draws and runs them later, so each line needs its own points
    // and color rather than shared ones changed between lines.
    context.drawLine(vec(from.x, from.y), vec(to.x, to.y), new Color(color.r, color.g, color.b, alpha), thickness);
  }
}
