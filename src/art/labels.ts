import type { ExcaliburGraphicsContext } from "excalibur";
import type { TVec } from "../core/vec";

import { paintCanvas } from "./canvas";
import { displayFont } from "./display-font";



/**
 * How a name is painted, in the HUD's display face, outlined so it reads over anything: its size
 * painted, in pixels, and how wide its outline is, in what color.
 */
const PAINTED = { size: 36, outline: 6, shadow: "#140d0a" } as const;

/**
 * Words drawn in the world, such as names over heads: each painted the first time it's shown.
 */
export class Labels {
  readonly #painted = new Map<string, HTMLCanvasElement>();

  /**
   * Draws a line of words, centered.
   *
   * @param context The graphics context
   * @param text The words
   * @param color Their color, as CSS
   * @param foot The middle of their foot
   * @param height How high they are, in world units
   */
  draw(context: ExcaliburGraphicsContext, text: string, color: string, foot: TVec, height: number): void {
    const { x, y } = foot;
    const label = this.#label(text, color);
    const width = (label.width / label.height) * height;

    context.drawImage(label, 0, 0, label.width, label.height, x - width / 2, y - height, width, height);
  }

  /**
   * Gets words painted in a color, painting them the first time.
   *
   * @param text The words
   * @param color Their color, as CSS
   * @returns Them, painted
   */
  #label(text: string, color: string): HTMLCanvasElement {
    const key = `${text}|${color}`;
    let label = this.#painted.get(key);

    if (!label) {
      label = paintLabel(text, color);
      this.#painted.set(key, label);
    }

    return label;
  }
}

/**
 * Paints words, outlined.
 *
 * @param words The words
 * @param color Their color, as CSS
 * @returns Them, painted
 */
function paintLabel(words: string, color: string): HTMLCanvasElement {
  const { size, outline, shadow } = PAINTED;
  const text = words.toUpperCase();
  const font = displayFont(size);
  const measure = paintCanvas(1, 1, () => undefined).getContext("2d");

  if (measure) {
    measure.font = font;
  }

  const width = Math.ceil((measure?.measureText(text).width ?? text.length * size * 0.6) + outline * 2);
  const height = Math.ceil(size * 1.3 + outline);

  return paintCanvas(width, height, (context) => {
    context.font = font;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = outline;
    context.strokeStyle = shadow;
    context.fillStyle = color;
    context.strokeText(text, width / 2, height / 2);
    context.fillText(text, width / 2, height / 2);
  });
}
