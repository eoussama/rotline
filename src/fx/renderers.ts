import type { ExcaliburGraphicsContext } from "excalibur";

import { ExcaliburGraphicsContextWebGL, Plugin } from "excalibur";

import { MATERIALS, RoomyMaterials } from "./roomy-materials";
import { shareShaders } from "./shared-shaders";
import { shelf } from "./shelf";
import { IMAGES, SmoothImages } from "./smooth-images";



/**
 * Has the engine draw images and materials with the game's own renderers, which look the same and take
 * a fraction of the time, from the game's own shelf of pictures and with shaders shared: from the start,
 * and again whenever the browser takes the graphics card away and gives it back.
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

    shelf.attach(context);
    shareShaders(context);

    // The engine only readies these once something draws with them, which would stop the game then.
    context.get("ex.rectangle");
    context.get("ex.particle");

    const materials = context.get(MATERIALS);

    context.get(IMAGES)?.dispose();
    context.register(new SmoothImages());

    if (materials) {
      context.register(new RoomyMaterials(context, materials));
    }
  }
}
