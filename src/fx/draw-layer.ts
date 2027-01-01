import type { Color, ExcaliburGraphicsContext } from "excalibur";
import type { TVec } from "../core/vec";

import { Actor } from "excalibur";



/**
 * One actor that draws many small things at a depth, such as blood on the ground or flying
 * casings, straight from plain records. Far cheaper than an actor for each.
 */
export class DrawLayer extends Actor {
  /**
   * Creates the layer.
   *
   * @param z Its depth
   * @param draw Draws everything on it, in world coordinates
   */
  constructor(z: number, draw: (context: ExcaliburGraphicsContext) => void) {
    super({ z });
    // It has no size of its own, so it must never be culled as off screen.
    this.graphics.forceOnScreen = true;
    this.graphics.onPostDraw = context => draw(context);
  }
}

/**
 * How much nearer the viewer something drawn over an actor is than the actor: next to nothing, so whatever stands in front
 * of it still covers both. Of all that's drawn just as near, plain pictures come before any with a material on, so an actor
 * with an outline around it would cover what's drawn over it.
 */
const NEARER = 0.000001;

/**
 * Draws over an actor, in world units from where it stands, whatever outlines it.
 *
 * @param context The graphics context, moved to the actor and scaled as it is
 * @param scale How large the actor is drawn
 * @param draw Draws it
 */
export function drawOver(context: ExcaliburGraphicsContext, scale: TVec, draw: () => void): void {
  context.save();
  context.material = null;
  context.z += NEARER;
  context.scale(1 / scale.x, 1 / scale.y);
  draw();
  context.restore();
}

/**
 * How to draw one image on a layer.
 */
export interface TStamp {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scale: number;
  readonly opacity: number;
  /** Multiplies the image's colors, or `null` to draw it as is */
  readonly tint?: Color | null;
  /** Stretches the image along its length, after scaling */
  readonly stretch?: number;
}

/**
 * Draws an image centered on a point, turned, scaled and faded.
 *
 * @param context The graphics context
 * @param image The image
 * @param where Where and how
 */
export function stamp(context: ExcaliburGraphicsContext, image: HTMLCanvasElement | HTMLImageElement, where: TStamp): void {
  const { x, y, rotation, scale, opacity, tint, stretch = 1 } = where;

  if (opacity <= 0) {
    return;
  }

  // Most are drawn upright, as they are: that takes no moving the whole context about.
  if (rotation === 0 && !tint) {
    const { opacity: before } = context;
    const [width, height] = [image.width * scale * stretch, image.height * scale];

    context.opacity = opacity;
    context.drawImage(image, 0, 0, image.width, image.height, x - width / 2, y - height / 2, width, height);
    context.opacity = before;

    return;
  }

  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  context.scale(scale * stretch, scale);
  context.opacity = opacity;

  if (tint) {
    context.tint = tint;
  }

  context.drawImage(image, -image.width / 2, -image.height / 2);
  context.restore();
}
