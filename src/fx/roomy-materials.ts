import type { ExcaliburGraphicsContextWebGL, HTMLImageSource, Material, RendererPlugin } from "excalibur";

import { Vector4 } from "excalibur";



/**
 * The engine's renderer for graphics with a material.
 */
export const MATERIALS = "ex.material";

/**
 * How much room each material that paints past its graphic's edge needs around it, in the graphic's
 * own pixels.
 */
const rooms = new WeakMap<Material, number>();

/**
 * Leaves room around whatever a material is drawn on, for it to paint past the edge.
 *
 * @param material The material
 * @param room How much, in the graphic's own pixels
 */
export function giveRoom(material: Material, room: number): void {
  if (room > 0) {
    rooms.set(material, room);
  }
}

/**
 * Draws graphics with a material as the engine does, but gives those whose material needs room around
 * them that room right on the picture: a larger quad, whose shader is told in `u_within` where the
 * graphic lies on its sheet. The engine only makes room by way of two pictures of its own, and leaving
 * the main one for every outlined zombie and coming back to it is the slowest thing a phone can do.
 */
export class RoomyMaterials implements RendererPlugin {
  readonly type = MATERIALS;
  readonly priority: number;
  readonly #context: ExcaliburGraphicsContextWebGL;
  readonly #inner: RendererPlugin;

  /**
   * Wraps the engine's renderer.
   *
   * @param context The context it draws with
   * @param inner The engine's renderer, ready to draw
   */
  constructor(context: ExcaliburGraphicsContextWebGL, inner: RendererPlugin) {
    this.#context = context;
    this.#inner = inner;
    this.priority = inner.priority;
  }

  /**
   * Whether anything waits to be drawn.
   *
   * @returns Whether it does
   */
  get hasPendingDraws(): boolean {
    return this.#inner.hasPendingDraws;
  }

  /**
   * Does nothing: the renderer it wraps is ready already.
   */
  initialize(): void {}

  /**
   * Draws a graphic with the material in use.
   *
   * @param image The image
   * @param sx Where the graphic starts on it, across
   * @param sy Where it starts on it, down
   * @param sw How wide it is on it
   * @param sh How tall it is on it
   * @param dx Where to draw it, across
   * @param dy Where to draw it, down
   * @param dw How wide to draw it
   * @param dh How tall to draw it
   */
  draw(image: HTMLImageSource, sx: number, sy: number, sw?: number, sh?: number, dx?: number, dy?: number, dw?: number, dh?: number): void {
    const { material } = this.#context;

    const room = material ? rooms.get(material) : undefined;

    if (!material || room === undefined) {
      this.#inner.draw(image, sx, sy, sw, sh, dx, dy, dw, dh);

      return;
    }

    // Given only a place, the whole image is drawn there as it is.
    const whole = dx === undefined || dy === undefined || dw === undefined || dh === undefined;
    const from = whole ? { x: 0, y: 0 } : { x: sx, y: sy };
    const to = whole ? { x: sx, y: sy } : { x: dx, y: dy };
    const width = sw ?? image.width;
    const height = sh ?? image.height;
    const drawn = whole ? { width, height } : { width: dw, height: dh };
    const across = room * drawn.width / width;
    const down = room * drawn.height / height;

    material.uniforms.u_within = new Vector4(from.x / image.width, from.y / image.height, (from.x + width) / image.width, (from.y + height) / image.height);
    this.#inner.draw(image, from.x - room, from.y - room, width + room * 2, height + room * 2, to.x - across, to.y - down, drawn.width + across * 2, drawn.height + down * 2);
  }

  /**
   * Draws whatever waits.
   */
  flush(): void {
    this.#inner.flush();
  }

  /**
   * Lets go of what it draws with.
   */
  dispose(): void {
    this.#inner.dispose();
  }
}
