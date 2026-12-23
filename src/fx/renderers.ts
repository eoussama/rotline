import type { ExcaliburGraphicsContext } from "excalibur";

import { ExcaliburGraphicsContextWebGL, Plugin } from "excalibur";

import { MATERIALS, RoomyMaterials } from "./roomy-materials";
import { IMAGES, SmoothImages } from "./smooth-images";



/**
 * Has the engine draw images and materials with the game's own renderers, which look the same and take
 * a fraction of the time: from the start, and again whenever the browser takes the graphics card away and
 * gives it back.
 */
export class Renderers extends Plugin {
  /**
   * Names the plugin.
   */
  constructor() {
    super("rotline.renderers");
  }

  /**
   * Takes the places of the engine's renderers.
   *
   * @param context The context, just readied
   */
  override onGraphicsPostInitialize(context: ExcaliburGraphicsContext): void {
    if (!(context instanceof ExcaliburGraphicsContextWebGL)) {
      return;
    }

    const materials = context.get(MATERIALS);

    context.get(IMAGES)?.dispose();
    context.register(new SmoothImages());

    if (materials) {
      context.register(new RoomyMaterials(context, materials));
    }
  }
}
