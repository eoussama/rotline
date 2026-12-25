import type { ExcaliburGraphicsContext } from "excalibur";
import type { TCarBody } from "../content/vehicles";

import { fromGround, SLANT, UPRIGHT } from "../core/slant";
import { rotate } from "../core/vec";
import { paintCanvas } from "./canvas";



/**
 * How many pixels the picture of a bay with no engine in it is along the car and across it.
 */
const SIZE = { along: 104, across: 160 } as const;

/**
 * What's left in there: the rim the hood shut on, the dark under it, what light falls in from above, the rails the
 * engine sat on, and the hoses and wires that hang loose, each from where to where, bent past where, in shares of it.
 */
const LOOK = {
  rim: { color: "#3b3836", wide: 9, corner: 16 },
  dark: "#141212",
  light: "#2b2726",
  rails: { color: "#46413d", wide: 11, at: [0.24, 0.76] },
  hoses: [
    { color: "#5d5650", wide: 6, from: [0.12, 0.34], past: [0.5, 0.2], to: [0.52, 0.5] },
    { color: "#7d3a2c", wide: 5, from: [0.1, 0.62], past: [0.35, 0.85], to: [0.6, 0.62] },
    { color: "#8a6f35", wide: 4, from: [0.88, 0.44], past: [0.66, 0.3], to: [0.64, 0.42] },
  ],
} as const;

/**
 * The bay's picture, painted with the first car that shows it.
 */
let picture: HTMLCanvasElement | undefined;

/**
 * Paints the bay from above, the car's front to the right.
 *
 * @returns Its picture
 */
function paintBay(): HTMLCanvasElement {
  const { along, across } = SIZE;
  const { rim, dark, light, rails, hoses } = LOOK;

  return paintCanvas(along, across, (context) => {
    const inner = [rim.wide, rim.wide, along - rim.wide * 2, across - rim.wide * 2] as const;

    context.fillStyle = rim.color;
    context.beginPath();
    context.roundRect(0, 0, along, across, rim.corner);
    context.fill();
    context.fillStyle = dark;
    context.beginPath();
    context.roundRect(...inner, rim.corner - rim.wide / 2);
    context.fill();
    context.clip();
    context.fillStyle = light;
    context.fillRect(along * 0.42, 0, along, across);
    context.fillStyle = rails.color;

    for (const at of rails.at) {
      context.fillRect(0, across * at - rails.wide / 2, along, rails.wide);
    }

    context.lineCap = "round";

    for (const { color, wide, from, past, to } of hoses) {
      context.strokeStyle = color;
      context.lineWidth = wide;
      context.beginPath();
      context.moveTo(from[0] * along, from[1] * across);
      context.quadraticCurveTo(past[0] * along, past[1] * across, to[0] * along, to[1] * across);
      context.stroke();
    }
  });
}

/**
 * Checks whether a car's hood is behind the rest of it, as seen from the front of the screen.
 *
 * @param body The car's body
 * @param heading The way it points, over the ground, in radians
 * @returns Whether it is
 */
function isBehind(body: TCarBody, heading: number): boolean {
  const { hood, tops } = body;
  const middle = (hood.from + hood.to) / 2;

  return tops.some(({ from, to, aside, high }) => {
    // Where on the car a line from the hood to the viewer comes up to this panel.
    const { x, y } = rotate({ x: 0, y: ((high - hood.high) * UPRIGHT) / SLANT }, -heading);

    return high > hood.high && middle + x > from && middle + x < to && Math.abs(y) < aside;
  });
}

/**
 * Draws the empty bay under a car's hood, where its engine should be.
 *
 * @param context The graphics context, moved to the car's middle on the ground
 * @param body The car's body
 * @param heading The way the car points, over the ground, in radians
 */
export function drawBay(context: ExcaliburGraphicsContext, body: TCarBody, heading: number): void {
  if (isBehind(body, heading)) {
    return;
  }

  const { from, to, aside, high } = body.hood;
  const { x, y } = fromGround(rotate({ x: (from + to) / 2, y: 0 }, heading));
  const [long, wide] = [to - from, aside * 2];

  picture ??= paintBay();
  context.save();
  context.translate(x, y - high * UPRIGHT);
  // It lies flat, turned as the car is.
  context.scale(1, SLANT);
  context.rotate(heading);
  context.drawImage(picture, 0, 0, picture.width, picture.height, -long / 2, -wide / 2, long, wide);
  context.restore();
}
