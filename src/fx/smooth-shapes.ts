import type { Color, ExcaliburGraphicsContextWebGL, RendererPlugin } from "excalibur";
import type { SmoothImages } from "./smooth-images";

import { AffineMatrix, Vector } from "excalibur";



/**
 * The engine's renderer for lines and rectangles, whose place this one takes.
 */
const SHAPES = "ex.rectangle";

/**
 * What the engine asks for: a line from one point to another and how thick it is, or a rectangle's top
 * left corner and its size.
 */
type TLine = readonly [from: Vector, to: Vector, color: Color, thickness?: number];
type TRectangle = readonly [corner: Vector, width: number, height: number, color: Color];

/**
 * Draws lines and rectangles, such as shots' streaks and the bars over zombies, with edges as soft as
 * images have, by way of the renderer for those. It leaves out outlines, which nothing in the game has.
 */
export class SmoothShapes implements RendererPlugin {
  readonly type = SHAPES;
  readonly priority = 0;
  readonly #images: SmoothImages;
  #context!: ExcaliburGraphicsContextWebGL;
  /** How the world turns the line being drawn, kept so not every line makes one */
  readonly #turn = new AffineMatrix();

  /**
   * Creates the renderer.
   *
   * @param images The one drawing images, which draws these too
   */
  constructor(images: SmoothImages) {
    this.#images = images;
  }

  /**
   * Whether anything waits to be drawn.
   *
   * @returns Whether it does
   */
  get hasPendingDraws(): boolean {
    return this.#images.hasPendingDraws;
  }

  /**
   * Takes the engine's context. The renderer for images readies the rest.
   *
   * @param _gl The graphics card
   * @param context The engine's context
   */
  initialize(_gl: WebGL2RenderingContext, context: ExcaliburGraphicsContextWebGL): void {
    this.#context = context;
  }

  /**
   * Adds a line or a rectangle to the batch.
   *
   * @param shape What the engine asks for
   */
  draw(...shape: TLine | TRectangle): void {
    const world = this.#context.getTransform();

    if (!isLine(shape)) {
      const [corner, width, height, color] = shape;

      this.#images.fill(world, corner.x, corner.y, width, height, color);

      return;
    }

    const [from, to, color, thickness = 1] = shape;
    const length = from.distance(to);

    // One that goes nowhere has no way to face.
    if (length === 0) {
      return;
    }

    const turn = world.clone(this.#turn).translate(from.x, from.y).rotate(Math.atan2(to.y - from.y, to.x - from.x));

    this.#images.fill(turn, 0, -thickness / 2, length, thickness, color);
  }

  /**
   * Draws the batch.
   */
  flush(): void {
    this.#images.flush();
  }

  /**
   * Lets go of nothing: the renderer for images lets go of all it took.
   */
  dispose(): void {}
}

/**
 * Tells a line from a rectangle.
 *
 * @param shape What the engine asks for
 * @returns Whether it's a line
 */
function isLine(shape: TLine | TRectangle): shape is TLine {
  return shape[1] instanceof Vector;
}
