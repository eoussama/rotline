import type { ExcaliburGraphicsContext, RendererPlugin } from "excalibur";

import { ExcaliburGraphicsContextWebGL, Plugin } from "excalibur";

import { MATERIALS, RoomyMaterials } from "./roomy-materials";
import { shareShaders } from "./shared-shaders";
import { shelf } from "./shelf";
import { SmoothImages } from "./smooth-images";
import { SmoothShapes } from "./smooth-shapes";



/**
 * Has the engine draw images, shapes and materials the game's own way, which looks the same and takes a
 * fraction of the time, from the game's own shelf of pictures and with shaders shared.
 */
export class Renderers extends Plugin {
  /**
   * Names the plugin.
   */
  constructor() {
    super("rotline.renderers");
  }

  /**
   * Has the engine take the game's renderers for images and shapes in place of its own, before it
   * readies those for nothing.
   *
   * @param context The context, about to be readied
   */
  override onGraphicsPreInitialize(context: ExcaliburGraphicsContext): void {
    if (context instanceof ExcaliburGraphicsContextWebGL) {
      const images = new SmoothImages();
      const own = new Map<string, RendererPlugin>([images, new SmoothShapes(images)].map(renderer => [renderer.type, renderer]));

      context.register = renderer => ExcaliburGraphicsContextWebGL.prototype.register.call(context, own.get(renderer.type) ?? renderer);
    }
  }

  /**
   * Has the engine draw the rest the game's way.
   *
   * @param context The context, just readied
   */
  override onGraphicsPostInitialize(context: ExcaliburGraphicsContext): void {
    if (context instanceof ExcaliburGraphicsContextWebGL) {
      shelf.attach(context);
      shareShaders(context);
      // The engine only readies its particles once something draws them, which would stop the game then.
      context.get("ex.particle");

      const materials = context.get(MATERIALS);

      if (materials) {
        context.register(new RoomyMaterials(context, materials));
      }
    }
  }

  /**
   * Loads the page afresh once the browser gives the graphics card back after taking it away, as the
   * engine asks the player to do: every picture and shader on it is gone. What the run earned is banked
   * as the page goes.
   */
  override onGraphicsContextRestored(): void {
    window.location.reload();
  }
}
