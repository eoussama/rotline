import type { TNullable } from "@eoussama/core";
import type { ExcaliburGraphicsContext } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { paintCanvas } from "../art/canvas";
import { ELITES } from "../content/elites";
import { isBoss, ZOMBIES } from "../content/zombies";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * How a name is painted, in the HUD's display face, outlined so it reads over anything: its size
 * painted, in pixels, and drawn, in world units, and its colors, a boss's own.
 */
const LABEL = { size: 36, drawn: 10, outline: 6, ink: "#f3efe2", boss: "#ff6a4d", shadow: "#140d0a", font: "\"Black Ops One\", Impact, system-ui, sans-serif" } as const;

/**
 * How a tag is laid out over a zombie, in world units: the bar's height, its width against the
 * zombie's size and within bounds, the gap between name and bar, and how far over the head it
 * floats.
 */
const LAYOUT = { bar: 3.5, widthPerRadius: 2.8, least: 26, most: 52, gap: 1.5, over: 1 } as const;

/**
 * How a tag comes and goes, in seconds: popping in, and slipping away, fading as it rises and
 * narrows.
 */
const MOTION = { in: 0.12, out: 0.3, rise: 5 } as const;

/**
 * How fast the bar's trail of lost health catches up with what's left, as a share a second.
 */
const TRAIL_SPEED = 1.6;

/**
 * Colors: the bar's back, the health left, the trail of what was just lost, and a boss's health.
 */
const COLORS = {
  back: Color.fromRGB(14, 10, 8, 0.75),
  health: Color.fromHex("#d8432f"),
  boss: Color.fromHex("#9e1f1a"),
  trail: Color.fromHex("#f3efe2"),
} as const;

/**
 * A tag showing over a zombie.
 */
interface TTag {
  /** Seconds before it starts to go, unless the zombie is under the mouse */
  left: number;
  /** Seconds since it showed */
  age: number;
  /** The share of health the trail shows, catching up with what's left */
  trail: number;
}

/**
 * Name tags with health bars over zombies: shown while the mouse is over one, and for a while after
 * one is hurt, then slipping away.
 */
export class HealthBars {
  readonly #tags = new Map<Zombie, TTag>();
  /** Each name's painted label, painted the first time it's shown */
  readonly #labels = new Map<string, HTMLCanvasElement>();
  #hovered: TNullable<Zombie> = null;

  /**
   * Shows the tag of the zombie under the mouse, for as long as it's there.
   *
   * @param zombie The zombie, or `null` with none under it
   */
  hover(zombie: TNullable<Zombie>): void {
    this.#hovered = zombie;

    if (zombie) {
      this.#show(zombie);
    }
  }

  /**
   * Shows a hurt zombie's tag for a while.
   *
   * @param zombie The zombie
   */
  hurt(zombie: Zombie): void {
    this.#show(zombie);
  }

  /**
   * Takes a zombie's tag away at once, such as when it dies.
   *
   * @param zombie The zombie
   */
  forget(zombie: Zombie): void {
    this.#tags.delete(zombie);

    if (this.#hovered === zombie) {
      this.#hovered = null;
    }
  }

  /**
   * Counts the tags down, lets their trails catch up, and drops those gone.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const [zombie, tag] of this.#tags) {
      tag.age += seconds;
      tag.trail = Math.max(share(zombie), tag.trail - TRAIL_SPEED * seconds);

      if (zombie === this.#hovered) {
        tag.left = SETTINGS.feel.tagSeconds;
      }
      else {
        tag.left -= seconds;
      }

      if (tag.left <= -MOTION.out || zombie.health <= 0) {
        this.#tags.delete(zombie);
      }
    }
  }

  /**
   * Draws every tag over its zombie.
   *
   * @param context The graphics context
   */
  draw(context: ExcaliburGraphicsContext): void {
    for (const [zombie, tag] of this.#tags) {
      this.#drawTag(context, zombie, tag);
    }
  }

  /**
   * Clears every tag.
   */
  reset(): void {
    this.#tags.clear();
    this.#hovered = null;
  }

  /**
   * Shows a zombie's tag afresh, keeping its trail if it's already showing.
   *
   * @param zombie The zombie
   */
  #show(zombie: Zombie): void {
    const tag = this.#tags.get(zombie);

    if (tag) {
      // One slipping away comes back without popping in again.
      tag.left = SETTINGS.feel.tagSeconds;

      return;
    }

    this.#tags.set(zombie, { left: SETTINGS.feel.tagSeconds, age: 0, trail: share(zombie) });
  }

  /**
   * Draws a tag over its zombie's head: its name, and under it the bar, its trail and what's left,
   * popping in at first and slipping away at the end.
   *
   * @param context The graphics context
   * @param zombie The zombie
   * @param tag Its tag
   */
  #drawTag(context: ExcaliburGraphicsContext, zombie: Zombie, tag: TTag): void {
    const going = tag.left < 0 ? -tag.left / MOTION.out : 0;
    const pop = Math.min(1, tag.age / MOTION.in);
    // In the dark, a zombie's tag shows only as much as the zombie does.
    const opacity = pop * (1 - going) * zombie.lit;

    if (opacity <= 0) {
      return;
    }

    const { radius } = ZOMBIES[zombie.kind];
    const width = Math.min(LAYOUT.most, Math.max(LAYOUT.least, radius * LAYOUT.widthPerRadius)) * (1 - going * 0.4);
    // Over the top of the zombie as it's drawn now, however tall its kind stands.
    const barTop = zombie.graphics.bounds.top - LAYOUT.over - LAYOUT.bar - going * MOTION.rise;
    const left = zombie.pos.x - width / 2;
    const label = this.#label(nameOf(zombie), colorOf(zombie));
    const labelHeight = LABEL.drawn;
    const labelWidth = (label.width / label.height) * labelHeight;
    const scale = 0.85 + pop * 0.15;

    context.save();
    context.opacity = opacity;
    context.translate(zombie.pos.x, barTop);
    context.scale(scale, scale);
    context.translate(-zombie.pos.x, -barTop);
    context.drawRectangle(vec(left - 0.5, barTop - 0.5), width + 1, LAYOUT.bar + 1, COLORS.back);
    context.drawRectangle(vec(left, barTop), width * tag.trail, LAYOUT.bar, COLORS.trail);
    context.drawRectangle(vec(left, barTop), width * share(zombie), LAYOUT.bar, isBoss(zombie.kind) ? COLORS.boss : COLORS.health);
    context.drawImage(label, 0, 0, label.width, label.height, zombie.pos.x - labelWidth / 2, barTop - LAYOUT.gap - labelHeight, labelWidth, labelHeight);
    context.restore();
  }

  /**
   * Gets a name's label in a color, painting it the first time.
   *
   * @param name The name
   * @param color Its color, as CSS
   * @returns The label
   */
  #label(name: string, color: string): HTMLCanvasElement {
    const key = `${name}|${color}`;
    let label = this.#labels.get(key);

    if (!label) {
      label = paintLabel(name, color);
      this.#labels.set(key, label);
    }

    return label;
  }
}

/**
 * Gets the share of its health a zombie has left.
 *
 * @param zombie The zombie
 * @returns The share, from 0 to 1
 */
function share(zombie: Zombie): number {
  return Math.min(1, Math.max(0, zombie.health / Math.max(zombie.maxHealth, 1e-6)));
}

/**
 * Names a zombie as its tag shows it: its kind, after what makes it an elite.
 *
 * @param zombie The zombie
 * @returns The name
 */
function nameOf(zombie: Zombie): string {
  const kind = ZOMBIES[zombie.kind].name;

  return isDefined(zombie.elite) ? t("{elite} {zombie}", { elite: ELITES[zombie.elite].name, zombie: kind }) : kind;
}

/**
 * Colors a zombie's name: an elite's in its own color, a boss's in red.
 *
 * @param zombie The zombie
 * @returns The color, as CSS
 */
function colorOf(zombie: Zombie): string {
  if (isDefined(zombie.elite)) {
    return ELITES[zombie.elite].color;
  }

  return isBoss(zombie.kind) ? LABEL.boss : LABEL.ink;
}

/**
 * Paints a name, outlined.
 *
 * @param name The name
 * @param color Its color, as CSS
 * @returns The label
 */
function paintLabel(name: string, color: string): HTMLCanvasElement {
  const text = name.toUpperCase();
  const font = `${LABEL.size}px ${LABEL.font}`;
  const measure = paintCanvas(1, 1, () => undefined).getContext("2d");

  if (measure) {
    measure.font = font;
  }

  const width = Math.ceil((measure?.measureText(text).width ?? text.length * LABEL.size * 0.6) + LABEL.outline * 2);
  const height = Math.ceil(LABEL.size * 1.3 + LABEL.outline);

  return paintCanvas(width, height, (context) => {
    context.font = font;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = LABEL.outline;
    context.strokeStyle = LABEL.shadow;
    context.fillStyle = color;
    context.strokeText(text, width / 2, height / 2);
    context.fillText(text, width / 2, height / 2);
  });
}
