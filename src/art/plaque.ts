import type { TVec } from "../core/vec";



/**
 * Small steel plaques painted on canvases in the world, such as prices over stations, in the same
 * look as the HTML interface.
 */

/**
 * The stencil face the interface uses, declared in the theme's stylesheet.
 */
export const DISPLAY_FAMILY = "Black Ops One";

const DISPLAY_FONT = `"${DISPLAY_FAMILY}", Impact, system-ui, sans-serif`;

/**
 * The text colors plaques use, matching the interface's palette.
 */
export const PLAQUE_INK = {
  light: "#f3efe2",
  dim: "#b9b0a6",
  gold: "#ffd24a",
} as const;

/**
 * Paints a riveted steel plaque filling the canvas, with a stripe of its accent color along the top.
 *
 * @param context The canvas context
 * @param width The canvas's width
 * @param height The canvas's height
 * @param accent The stripe's color
 */
export function paintPlaque(context: CanvasRenderingContext2D, width: number, height: number, accent: string): void {
  const steel = context.createLinearGradient(0, 0, 0, height);

  steel.addColorStop(0, "#625c54");
  steel.addColorStop(0.55, "#423d37");
  steel.addColorStop(1, "#27231f");
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#120c08";
  context.beginPath();
  context.roundRect(0.5, 0.5, width - 1, height - 1, 2.5);
  context.fill();
  context.fillStyle = steel;
  context.beginPath();
  context.roundRect(1.5, 1.5, width - 3, height - 3, 2);
  context.fill();
  context.fillStyle = accent;
  context.fillRect(2.5, 1.5, width - 5, 1.5);
  context.fillStyle = "#b8b0a4";

  for (const x of [3.5, width - 3.5]) {
    context.beginPath();
    context.arc(x, height / 2 + 0.75, 0.9, 0, Math.PI * 2);
    context.fill();
  }
}

/**
 * Writes a line of stenciled text on a plaque, outlined dark, squeezed to fit its width.
 *
 * @param context The canvas context
 * @param text The text
 * @param position Where its middle goes
 * @param size The font size
 * @param color The text's color
 * @param maxWidth The widest it may be
 */
export function plaqueText(context: CanvasRenderingContext2D, text: string, position: TVec, size: number, color: string, maxWidth: number): void {
  context.font = `${size}px ${DISPLAY_FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.lineWidth = size * 0.3;
  context.strokeStyle = "rgb(10 8 6 / 85%)";
  context.strokeText(text, position.x, position.y, maxWidth);
  context.fillStyle = color;
  context.fillText(text, position.x, position.y, maxWidth);
}
