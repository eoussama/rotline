import type { TNullable } from "@eoussama/core";
import type { ExcaliburGraphicsContext } from "excalibur";
import type { Follower } from "../actors/characters/follower";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { Zombie } from "../actors/characters/zombie";
import { Labels } from "../art/labels";
import { ELITES } from "../content/elites";
import { isBoss, ZOMBIES } from "../content/zombies";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * How high a name is drawn, in world units, and its colors, a boss's own.
 */
const LABEL = { drawn: 10, ink: "#f3efe2", boss: "#ff6a4d" } as const;

/**
 * How a tag is laid out over a zombie, in world units: the bar's height, its width against the
 * zombie's size and within bounds, the gap between name and bar, and how far over the head it
 * floats; and how wide and high the bar is over an animal that came along, which are small and many.
 */
const LAYOUT = { bar: 3.5, widthPerRadius: 2.8, least: 26, most: 52, gap: 1.5, over: 1, pet: { width: 17, bar: 2.5 } } as const;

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
 * Colors: the bar's back, the health left, the trail of what was just lost, a boss's health, and that of an animal that
 * came along with a player.
 */
const COLORS = {
  back: Color.fromRGB(14, 10, 8, 0.75),
  health: Color.fromHex("#d8432f"),
  boss: Color.fromHex("#9e1f1a"),
  pet: Color.fromHex("#8fb34a"),
  trail: Color.fromHex("#f3efe2"),
} as const;

/**
 * Whatever has a tag over it.
 */
type TTagged = Follower | Zombie;

/**
 * A tag showing over something.
 */
interface TTag {
  /** Seconds before it starts to go, unless what it's over is under the mouse */
  left: number;
  /** Seconds since it showed */
  age: number;
  /** The share of health the trail shows, catching up with what's left */
  trail: number;
}

/**
 * Name tags with health bars over zombies: shown while the mouse is over one, and for a while after
 * one is hurt, then slipping away. An animal that came along with a player has just the bar.
 */
export class HealthBars {
  readonly #tags = new Map<TTagged, TTag>();
  readonly #labels = new Labels();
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
   * Shows the tag of something hurt for a while.
   *
   * @param body It
   */
  hurt(body: TTagged): void {
    this.#show(body);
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
    for (const [body, tag] of this.#tags) {
      tag.age += seconds;
      tag.trail = Math.max(share(body), tag.trail - TRAIL_SPEED * seconds);

      if (body === this.#hovered) {
        tag.left = SETTINGS.feel.tagSeconds;
      }
      else {
        tag.left -= seconds;
      }

      if (tag.left <= -MOTION.out || share(body) <= 0) {
        this.#tags.delete(body);
      }
    }
  }

  /**
   * Draws every tag over what it's of, but for those out of sight.
   *
   * @param context The graphics context
   */
  draw(context: ExcaliburGraphicsContext): void {
    for (const [body, tag] of this.#tags) {
      if (body.graphics.isVisible) {
        this.#drawTag(context, body, tag);
      }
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
   * Shows a tag afresh, keeping its trail if it's already showing.
   *
   * @param body What it's of
   */
  #show(body: TTagged): void {
    const tag = this.#tags.get(body);

    if (tag) {
      // One slipping away comes back without popping in again.
      tag.left = SETTINGS.feel.tagSeconds;

      return;
    }

    this.#tags.set(body, { left: SETTINGS.feel.tagSeconds, age: 0, trail: share(body) });
  }

  /**
   * Draws a tag over the head of what it's of: a zombie's name, and under it the bar, its trail and what's left,
   * popping in at first and slipping away at the end.
   *
   * @param context The graphics context
   * @param body What it's of
   * @param tag The tag
   */
  #drawTag(context: ExcaliburGraphicsContext, body: TTagged, tag: TTag): void {
    const zombie = body instanceof Zombie ? body : null;
    const going = tag.left < 0 ? -tag.left / MOTION.out : 0;
    const pop = Math.min(1, tag.age / MOTION.in);
    // In the dark, a zombie's tag shows only as much as the zombie does.
    const opacity = pop * (1 - going) * (zombie?.lit ?? 1);

    if (opacity <= 0) {
      return;
    }

    const wide = zombie ? Math.min(LAYOUT.most, Math.max(LAYOUT.least, ZOMBIES[zombie.kind].radius * LAYOUT.widthPerRadius)) : LAYOUT.pet.width;
    const width = wide * (1 - going * 0.4);
    const high = zombie ? LAYOUT.bar : LAYOUT.pet.bar;
    // Over the top of it as it's drawn now, however tall its kind stands.
    const barTop = body.graphics.bounds.top + (zombie?.sunk ?? 0) - LAYOUT.over - high - going * MOTION.rise;
    const left = body.pos.x - width / 2;
    const scale = 0.85 + pop * 0.15;

    context.save();
    context.opacity = opacity;
    context.translate(body.pos.x, barTop);
    context.scale(scale, scale);
    context.translate(-body.pos.x, -barTop);
    context.drawRectangle(vec(left - 0.5, barTop - 0.5), width + 1, high + 1, COLORS.back);
    context.drawRectangle(vec(left, barTop), width * tag.trail, high, COLORS.trail);
    context.drawRectangle(vec(left, barTop), width * share(body), high, !zombie ? COLORS.pet : isBoss(zombie.kind) ? COLORS.boss : COLORS.health);

    if (zombie) {
      this.#labels.draw(context, nameOf(zombie), colorOf(zombie), { x: zombie.pos.x, y: barTop - LAYOUT.gap }, LABEL.drawn);
    }

    context.restore();
  }
}

/**
 * Gets the share of its health something has left.
 *
 * @param body It
 * @returns The share, from 0 to 1
 */
function share(body: TTagged): number {
  return body instanceof Zombie ? Math.min(1, Math.max(0, body.health / Math.max(body.maxHealth, 1e-6))) : body.share;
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
