import type { ExcaliburGraphicsContext } from "excalibur";
import type { TVec } from "../core/vec";

import { shownDamage } from "../core/feel";
import { SETTINGS } from "../settings";



/**
 * How fast numbers rise, in world units per second.
 */
const RISE_SPEED = 34;

/**
 * The digit sheet's glyph size, in pixels, and how small it is drawn in the world.
 */
const GLYPH_WIDTH = 16;
const GLYPH_HEIGHT = 24;
const GLYPH_SCALE = 0.5;

/**
 * Number colors: a hit, the hit that kills, and a critical one.
 */
const COLORS = ["#f3efe2", "#ffb347", "#ff4f3a"] as const;

/**
 * How much bigger a critical hit's number is drawn, and how much harder it pops in.
 */
const CRITICAL = { size: 1.45, pop: 2.4 } as const;

/**
 * A number floating over a zombie it hurt.
 */
interface TNumber {
  owner: object;
  amount: number;
  /** Seconds since the last hit it counts */
  age: number;
  x: number;
  y: number;
  killed: boolean;
  critical: boolean;
}

/**
 * Paints the digits 0 to 9 once, in each color, outlined so they read over anything.
 *
 * @returns The sheet: one row per color, one glyph per digit
 */
function paintDigits(): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  const context = sheet.getContext("2d");

  sheet.width = GLYPH_WIDTH * 10;
  sheet.height = GLYPH_HEIGHT * COLORS.length;

  if (context) {
    context.font = `900 ${GLYPH_HEIGHT - 4}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = 4;
    context.strokeStyle = "#140d0a";

    COLORS.forEach((color, row) => {
      context.fillStyle = color;

      for (let digit = 0; digit < 10; digit++) {
        const x = digit * GLYPH_WIDTH + GLYPH_WIDTH / 2;
        const y = row * GLYPH_HEIGHT + GLYPH_HEIGHT / 2 + 1;

        context.strokeText(String(digit), x, y);
        context.fillText(String(digit), x, y);
      }
    });
  }

  return sheet;
}

/**
 * Numbers that float up from zombies as they are hit, showing the damage dealt. Quick hits on the
 * same zombie add into one number. Drawn from a painted digit sheet, so a new number costs no
 * text drawing.
 */
export class DamageNumbers {
  readonly #numbers: TNumber[] = [];
  /** The number each zombie is adding hits into */
  readonly #byOwner = new Map<object, TNumber>();
  #digits: HTMLCanvasElement | null = null;

  /**
   * Shows a hit. Hits soon after the last one on the same zombie add into its number.
   *
   * @param owner What was hit
   * @param position Where to show it
   * @param amount The damage
   * @param killed Whether the hit killed
   * @param critical Whether it was critical
   */
  show(owner: object, position: TVec, amount: number, killed: boolean, critical: boolean): void {
    const { stackWindow, maxNumbers } = SETTINGS.feel;
    const current = this.#byOwner.get(owner);

    // A critical hit stands on its own, so it's never lost in a stream of plain ones.
    if (current && current.age < stackWindow && current.critical === critical) {
      current.amount += amount;
      current.age = 0;
      current.x = position.x;
      current.y = position.y;
      current.killed = killed;

      return;
    }

    while (this.#numbers.length >= maxNumbers) {
      this.#forget(this.#numbers.shift());
    }

    const created = { owner, amount, age: 0, x: position.x, y: position.y, killed, critical };

    this.#numbers.push(created);
    this.#byOwner.set(owner, created);
  }

  /**
   * Floats the numbers up and drops the faded.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    const life = SETTINGS.feel.numberSeconds;
    let kept = 0;

    for (const number of this.#numbers) {
      number.age += seconds;
      number.y -= RISE_SPEED * seconds;

      if (number.age < life) {
        this.#numbers[kept++] = number;
      }
      else {
        this.#forget(number);
      }
    }

    this.#numbers.length = kept;
  }

  /**
   * Draws the numbers, glyph by glyph from the digit sheet.
   *
   * @param context The graphics context
   */
  draw(context: ExcaliburGraphicsContext): void {
    const { damageScale, numberSeconds } = SETTINGS.feel;

    this.#digits ??= paintDigits();

    for (const number of this.#numbers) {
      const text = String(shownDamage(number.amount, damageScale));
      const width = text.length * GLYPH_WIDTH * GLYPH_SCALE;
      const row = number.critical ? 2 : number.killed ? 1 : 0;
      // A fresh number pops in big and settles.
      const pop = (1 + Math.max(0, 0.12 - number.age) * 4 * (number.critical ? CRITICAL.pop : 1)) * (number.critical ? CRITICAL.size : 1);

      context.save();
      context.translate(number.x, number.y);
      context.scale(pop, pop);
      context.opacity = Math.max(0, 1 - number.age / numberSeconds);

      for (let index = 0; index < text.length; index++) {
        const digit = text.charCodeAt(index) - 48;

        context.drawImage(
          this.#digits,
          digit * GLYPH_WIDTH,
          row * GLYPH_HEIGHT,
          GLYPH_WIDTH,
          GLYPH_HEIGHT,
          -width / 2 + index * GLYPH_WIDTH * GLYPH_SCALE,
          (-GLYPH_HEIGHT * GLYPH_SCALE) / 2,
          GLYPH_WIDTH * GLYPH_SCALE,
          GLYPH_HEIGHT * GLYPH_SCALE,
        );
      }

      context.restore();
    }
  }

  /**
   * Clears every number.
   */
  reset(): void {
    this.#numbers.length = 0;
    this.#byOwner.clear();
  }

  /**
   * Stops a number counting hits for its zombie.
   *
   * @param number The number, if any
   */
  #forget(number: TNumber | undefined): void {
    if (number && this.#byOwner.get(number.owner) === number) {
      this.#byOwner.delete(number.owner);
    }
  }
}
