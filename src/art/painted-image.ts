import type { ImageSourceOptions } from "excalibur";

import { ImageSource, ImageSourceAttributeConstants } from "excalibur";



/**
 * Makes a picture to draw of a painted canvas. The engine counts it as loaded, and sends it to the
 * graphics card, before the browser has it ready, and keeps the blank it sent: so it's sent again once
 * it's there.
 *
 * @param canvas The canvas
 * @param options How it's sampled, as for any other picture
 * @returns The picture
 */
export function paintedImage(canvas: HTMLCanvasElement, options?: ImageSourceOptions): ImageSource {
  const source = ImageSource.fromHtmlCanvasElement(canvas, options);

  void source.ready.then(() => source.image.setAttribute(ImageSourceAttributeConstants.ForceUpload, "true"));

  return source;
}
