import type { ExcaliburGraphicsContextWebGL, Material } from "excalibur";
import type { SmoothImages } from "./smooth-images";

import { Vector4 } from "excalibur";



/**
 * How the engine's renderer for graphics with a material draws one: the part of an image that starts at
 * `sx` and `sy`, at `dx` and `dy` and as large as `dw` by `dh`, or all of it at `sx` and `sy` with no
 * more than those.
 */
type TDraw = SmoothImages["draw"];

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
  rooms.set(material, room);
}

/**
 * Has the engine give graphics whose material needs room around them that room right on the picture: a
 * larger quad, whose shader is told in `u_within` where the graphic lies on its sheet. The engine only
 * makes room by way of two pictures of its own, and leaving the main one for every outlined zombie and
 * coming back to it is the slowest thing a phone can do.
 *
 * @param context The engine's context, just readied
 */
export function makeRoom(context: ExcaliburGraphicsContextWebGL): void {
  const renderer = context.get("ex.material");

  if (!renderer) {
    return;
  }

  const draw = renderer.draw.bind(renderer) as TDraw;
  const roomy: TDraw = (image, sx, sy, sw = image.width, sh = image.height, dx, dy, dw, dh) => {
    const { material } = context;
    const room = material && rooms.get(material);

    if (!room) {
      draw(image, sx, sy, sw, sh, dx, dy, dw, dh);
    }
    else if (dx === undefined || dy === undefined || dw === undefined || dh === undefined) {
      // Given only a place, the whole image is drawn there as it is.
      roomy(image, 0, 0, image.width, image.height, sx, sy, image.width, image.height);
    }
    else {
      const across = room * dw / sw;
      const down = room * dh / sh;

      material.uniforms.u_within = new Vector4(sx / image.width, sy / image.height, (sx + sw) / image.width, (sy + sh) / image.height);
      draw(image, sx - room, sy - room, sw + room * 2, sh + room * 2, dx - across, dy - down, dw + across * 2, dh + down * 2);
    }
  };

  renderer.draw = roomy;
}
