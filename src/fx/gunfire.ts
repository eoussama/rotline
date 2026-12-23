import type { ExcaliburGraphicsContext } from "excalibur";
import type { TBulletKind } from "../actors/bullet";
import type { TVec } from "../core/vec";
import type { TFlashHeat, TFlashShape } from "./flashes";

import { Color, vec } from "excalibur";

import { pathLength, slicePath, tailOf } from "../core/path";
import { length, normalize, sub } from "../core/vec";

import { stamp } from "./draw-layer";
import { FLASH_ROLLS, FLASH_STAGES, FLASH_UNIT, flashPicture } from "./flashes";
import { fxTextures } from "./textures";



/**
 * Seconds a muzzle flash shows.
 */
const FLASH_SECONDS = 0.075;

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
 * How far a bullet flies before it's drawn at its full width, in world units, and how wide it starts, as a
 * share, so a shotgun's pellets don't blend into one white blaze as they leave the barrel.
 */
const SPREAD = { over: 80, from: 0.3 } as const;

/**
 * How many pieces the trail is drawn in, each fainter than the one ahead.
 */
const TAIL_PIECES = 6;

/**
 * The trail's color, and the hot core of each slug.
 */
const SMOKE = Color.fromHex("#efe7d2");
const CORE = Color.fromHex("#fffbe8");

/**
 * A flying bullet, as gunfire draws it.
 */
export interface TTracer {
  /** Where it was fired from, then each point it glanced off a wall at */
  readonly path: readonly TVec[];
  readonly pos: TVec;
  readonly streak: Color;
  /** A bullet, drawn as a streak; a tongue of flame or cold, swelling as it flies; a saw blade, spinning; or a rocket */
  readonly kind: TBulletKind;
  /** Seconds left in its flight, and in all */
  readonly life: number;
  readonly span: number;
}

/**
 * Seconds a beam's line burns on screen.
 */
const BEAM_SECONDS = 0.22;

/**
 * Each stream's colors, from its core out to its edge: a flame's hot to smoky, a cold one's white to
 * deep blue.
 */
const STREAMS = {
  flame: { core: Color.fromHex("#fff1b8"), body: Color.fromHex("#ff9a2e"), edge: Color.fromHex("#d2431b") },
  frost: { core: Color.fromHex("#ffffff"), body: Color.fromHex("#b5ecff"), edge: Color.fromHex("#5fb6ff") },
} as const;

/**
 * How large a flying saw blade is drawn, in world units across, and how fast it spins, in radians a
 * second.
 */
const BLADE = { size: 17, spin: 34 } as const;

/**
 * How long a flying rocket is drawn, in world units, and the fire behind it: how large, against a muzzle
 * flash, how far behind its middle, and how many times a second it flickers.
 */
const ROCKET = { size: 30, fire: 0.5, behind: 12, flicker: 28 } as const;

/**
 * Seconds a bolt of lightning crackles, how far apart its kinks are, and how far each strays.
 */
const BOLT = { seconds: 0.16, step: 14, stray: 8 } as const;

/**
 * How far a muzzle flash of size 1 reaches, in world units.
 */
const FLASH_LENGTH = 25;

/**
 * How large a glint of size 1 is where a bullet strikes, in world units, and the soft light round it.
 */
const GLINT = { size: 26, halo: 0.5, tint: Color.fromHex("#ffd08a") } as const;

/**
 * What a muzzle flash looks like: how big, bigger for heavier guns, its shape and what it burns.
 */
export interface TFlashLook {
  readonly size: number;
  readonly shape: TFlashShape;
  readonly heat: TFlashHeat;
}

/**
 * A muzzle flash.
 */
interface TFlash {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly look: TFlashLook;
  /** Which of its shape's rolls it is */
  readonly roll: number;
  life: number;
}

/**
 * A glint of light where a bullet strikes.
 */
interface TGlint {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly size: number;
  life: number;
}

/**
 * The tail a bullet leaves where it stopped, fading.
 */
interface TTrail {
  /** The tail's points, from where the bullet stopped back along the way it flew, through its turns */
  readonly points: readonly TVec[];
  /** How long the tail is */
  readonly length: number;
  life: number;
}

/**
 * What guns leave in the air: muzzle flashes, and every bullet as a bright slug with a faint trail
 * tapering behind it, which fades where the bullet stops.
 */
export class Gunfire {
  readonly #flashes: TFlash[] = [];
  readonly #glints: TGlint[] = [];
  readonly #trails: TTrail[] = [];
  readonly #beams: { readonly from: TVec; readonly to: TVec; readonly color: Color; life: number }[] = [];
  readonly #bolts: { readonly points: readonly TVec[]; readonly color: Color; life: number }[] = [];

  /**
   * Burns a beam's line across the screen, fading fast.
   *
   * @param from Where it starts
   * @param to Where it ends
   * @param color Its color
   */
  beam(from: TVec, to: TVec, color: Color): void {
    this.#beams.push({ from, to, color, life: BEAM_SECONDS });
  }

  /**
   * Cracks a jagged bolt of lightning from one point to another.
   *
   * @param from Where it starts
   * @param to Where it ends
   * @param color Its color
   * @param random The random generator its kinks are thrown by
   */
  bolt(from: TVec, to: TVec, color: Color, random: () => number): void {
    const along = sub(to, from);
    const kinks = Math.max(1, Math.round(length(along) / BOLT.step));
    const side = normalize({ x: -along.y, y: along.x });
    const points = Array.from({ length: kinks + 1 }, (_, index) => {
      const share = index / kinks;
      // Both ends hold still; between them it strays to either side.
      const stray = index === 0 || index === kinks ? 0 : (random() * 2 - 1) * BOLT.stray;

      return { x: from.x + along.x * share + side.x * stray, y: from.y + along.y * share + side.y * stray };
    });

    this.#bolts.push({ points, color, life: BOLT.seconds });
  }

  /**
   * Flashes a muzzle.
   *
   * @param muzzle Where the gun's barrel ends
   * @param angle The way it fires, in radians
   * @param look What the flash looks like
   * @param pick Picks one of its shape's rolls, from 0 up to 1
   */
  flash(muzzle: TVec, angle: number, look: TFlashLook, pick: number): void {
    this.#flashes.push({ x: muzzle.x, y: muzzle.y, angle, look, roll: Math.floor(pick * FLASH_ROLLS), life: FLASH_SECONDS });
  }

  /**
   * Flashes a glint of light, such as where a bullet strikes metal or stone.
   *
   * @param position Where
   * @param size How big
   * @param turn Turns the glint, from 0 up to 1, so no two look alike
   */
  glint(position: TVec, size: number, turn: number): void {
    this.#glints.push({ x: position.x, y: position.y, angle: turn * Math.PI, size, life: FLASH_SECONDS });
  }

  /**
   * Leaves a bullet's trail fading where it stopped.
   *
   * @param path Where it was fired, then each point it turned at
   * @param to Where it stopped
   */
  trail(path: readonly TVec[], to: TVec): void {
    const points = tailOf(path, to, TAIL);
    const length = pathLength(points);

    if (length > 0) {
      this.#trails.push({ points, length, life: TRAIL_SECONDS });
    }
  }

  /**
   * Ages flashes and trails.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const list of [this.#flashes, this.#glints, this.#trails, this.#beams, this.#bolts]) {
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
      this.#tail(context, trail.points, trail.length, trail.life / TRAIL_SECONDS);
    }

    for (const beam of this.#beams) {
      const share = beam.life / BEAM_SECONDS;

      this.#line(context, beam.from, beam.to, beam.color, 0.55 * share, 9 * share + 2);
      this.#line(context, beam.from, beam.to, CORE, share, 3 * share + 1);
    }

    for (const { points, color, life } of this.#bolts) {
      const share = life / BOLT.seconds;

      this.#lines(context, points, color, 0.35 * share, 7);
      this.#lines(context, points, color, 0.9 * share, 3);
      this.#lines(context, points, CORE, share, 1.4);
    }

    for (const tracer of tracers) {
      if (tracer.kind === "flame" || tracer.kind === "frost") {
        this.#stream(context, tracer, STREAMS[tracer.kind]);
        continue;
      }

      if (tracer.kind === "blade") {
        const { blade } = fxTextures();

        this.#tail(context, tailOf(tracer.path, tracer.pos, TAIL * 0.5), TAIL * 0.5, 0.8);
        stamp(context, blade, { x: tracer.pos.x, y: tracer.pos.y, rotation: (tracer.span - tracer.life) * BLADE.spin, scale: BLADE.size / blade.width, opacity: 1 });
        continue;
      }

      if (tracer.kind === "rocket") {
        this.#rocket(context, tracer);
        continue;
      }

      // The tail and slug follow the way the bullet really flew, turning where it glanced off a
      // wall rather than pointing back at the gun.
      const tail = tailOf(tracer.path, tracer.pos, TAIL);
      const length = pathLength(tail);

      if (length === 0) {
        continue;
      }

      const slug = Math.min(SLUG, length);

      this.#tail(context, tail, length, 1);
      const grown = Math.min(1, SPREAD.from + (1 - SPREAD.from) * (length / SPREAD.over));

      this.#lines(context, slicePath(tail, 0, slug), tracer.streak, 1, 3.6 * grown);
      this.#lines(context, slicePath(tail, 0, slug * 0.55), CORE, 0.85 * grown, 1.4 * grown);
    }

    for (const { x, y, angle, look, roll, life } of this.#flashes) {
      const stage = Math.min(FLASH_STAGES - 1, Math.floor((1 - life / FLASH_SECONDS) * FLASH_STAGES));

      stamp(context, flashPicture(look.shape, look.heat, roll, stage), { x, y, rotation: angle, scale: (look.size * FLASH_LENGTH) / FLASH_UNIT, opacity: 1 });
    }

    const { flare, glow } = fxTextures();

    for (const { x, y, angle, size, life } of this.#glints) {
      const share = life / FLASH_SECONDS;

      stamp(context, glow, { x, y, rotation: 0, scale: (size * GLINT.size) / glow.width, opacity: GLINT.halo * share, tint: GLINT.tint });
      stamp(context, flare, { x, y, rotation: angle, scale: (size * GLINT.size) / flare.width, opacity: Math.min(1, share * 1.6) });
    }
  }

  /**
   * Clears every flash and trail.
   */
  reset(): void {
    this.#flashes.length = 0;
    this.#glints.length = 0;
    this.#trails.length = 0;
    this.#beams.length = 0;
    this.#bolts.length = 0;
  }

  /**
   * Draws a rocket, its fire flickering behind it.
   *
   * @param context The graphics context
   * @param tracer The rocket
   */
  #rocket(context: ExcaliburGraphicsContext, tracer: TTracer): void {
    const { rocket } = fxTextures();
    const { size, fire, behind, flicker } = ROCKET;
    const { x, y } = tracer.pos;
    const way = normalize(sub(tracer.pos, tracer.path.at(-1) ?? tracer.pos));
    const angle = Math.atan2(way.y, way.x);
    const beat = Math.floor((tracer.span - tracer.life) * flicker);

    stamp(context, flashPicture("tongue", "powder", beat % FLASH_ROLLS, beat % 2), { x: x - way.x * behind, y: y - way.y * behind, rotation: angle + Math.PI, scale: (fire * FLASH_LENGTH) / FLASH_UNIT, opacity: 1 });
    stamp(context, rocket, { x, y, rotation: angle, scale: size / rocket.width, opacity: 1 });
  }

  /**
   * Draws the faint trail behind a bullet: pieces fading out the farther back they are, each
   * turning with the bullet's path.
   *
   * @param context The graphics context
   * @param points The trail's points, from the bullet back
   * @param length How long the trail is
   * @param strength How strong it is, fading to 0 after the bullet stops
   */
  #tail(context: ExcaliburGraphicsContext, points: readonly TVec[], length: number, strength: number): void {
    for (let piece = 0; piece < TAIL_PIECES; piece++) {
      const near = (length * piece) / TAIL_PIECES;
      const far = (length * (piece + 1)) / TAIL_PIECES;

      this.#lines(context, slicePath(points, near, far), SMOKE, 0.55 * strength * (1 - piece / TAIL_PIECES), 2.6 - piece * 0.3);
    }
  }

  /**
   * Draws a faded line through points.
   *
   * @param context The graphics context
   * @param points The points, in order
   * @param color Its color
   * @param alpha Its opacity
   * @param thickness Its width
   */
  #lines(context: ExcaliburGraphicsContext, points: readonly TVec[], color: Color, alpha: number, thickness: number): void {
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1];
      const to = points[index];

      if (from && to) {
        this.#line(context, from, to, color, alpha, thickness);
      }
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
  /**
   * Draws a tongue of flame or cold: a bright core in a swelling, deepening glow, fading as it
   * spends itself.
   *
   * @param context The graphics context
   * @param tracer The stream
   * @param colors Its colors, from its core out
   */
  #stream(context: ExcaliburGraphicsContext, tracer: TTracer, colors: (typeof STREAMS)[keyof typeof STREAMS]): void {
    const age = 1 - tracer.life / Math.max(tracer.span, 0.001);
    const glow = fxTextures().glow;
    const color = age < 0.4 ? colors.body : colors.edge;

    stamp(context, glow, { x: tracer.pos.x, y: tracer.pos.y, rotation: 0, scale: 0.25 + age * 0.55, opacity: 0.85 * (1 - age * 0.7), tint: color });
    stamp(context, glow, { x: tracer.pos.x, y: tracer.pos.y, rotation: 0, scale: 0.12 + age * 0.15, opacity: 0.9 * (1 - age), tint: colors.core });
  }

  #line(context: ExcaliburGraphicsContext, from: TVec, to: TVec, color: Color, alpha: number, thickness: number): void {
    // The graphics context queues draws and runs them later, so each line needs its own points
    // and color rather than shared ones changed between lines.
    context.drawLine(vec(from.x, from.y), vec(to.x, to.y), new Color(color.r, color.g, color.b, alpha), thickness);
  }
}
