import type { TNullable } from "@eoussama/core";
import type { ExcaliburGraphicsContextWebGL, HTMLImageSource, ImageSource } from "excalibur";

import { tryCatch } from "@eoussama/core";



/**
 * Whether the browser is Safari, or any other on an iPhone. It sends an image it has unpacked to the
 * graphics card right away, but takes long over a bitmap; every other browser is the other way round.
 */
const SAFARI = "GestureEvent" in globalThis;

/**
 * Unpacks an image away from the page, which goes on meanwhile.
 *
 * @param image The image
 * @returns What to send to the graphics card for it
 */
async function unpack(image: HTMLImageElement): Promise<HTMLImageElement | ImageBitmap> {
  if (SAFARI) {
    await tryCatch(image.decode());

    return image;
  }

  // From its file, which is still there: an image is unpacked on the spot, a file on the side.
  const [, bitmap] = await tryCatch(fetch(image.src).then(async file => createImageBitmap(await file.blob(), { premultiplyAlpha: "premultiply" })));

  return bitmap ?? image;
}

/**
 * The large pictures a run needs, kept on the graphics card. The engine sends a picture there the
 * moment it's first drawn, which freezes the game while a large one unpacks, and lets go of it once it
 * hasn't been drawn for a minute, so it freezes again. What's put here is sent ahead of time, unpacked
 * on the side and one a frame, and stays until it's cleared away.
 */
class Shelf {
  /** The engine's context, or `null` before there is one, or without a graphics card */
  #context: TNullable<ExcaliburGraphicsContextWebGL> = null;
  readonly #kept = new Map<HTMLImageSource, WebGLTexture>();
  /** The pictures painted away from the page, by the blank canvas that stands for each, until they're forgotten */
  readonly #hung = new Map<HTMLImageSource, WebGLTexture>();
  /** The images on their way, so asking for one again waits on the same trip */
  readonly #coming = new Map<ImageSource, Promise<void>>();
  /** When the last of those on their way is there, since they go one at a time */
  #last: Promise<void> = Promise.resolve();

  /**
   * Has the engine draw from the shelf whatever is on it.
   *
   * @param context The engine's context, just readied
   */
  attach(context: ExcaliburGraphicsContextWebGL): void {
    const { textureLoader } = context;
    const load = textureLoader.load.bind(textureLoader);
    const drop = textureLoader.delete.bind(textureLoader);

    textureLoader.load = (image, options, fresh) => this.#kept.get(image) ?? this.#hung.get(image) ?? load(image, options, fresh);
    textureLoader.delete = (image) => {
      if (!this.#kept.has(image) && !this.#hung.has(image)) {
        drop(image);
      }
    };
    this.#context = context;
  }

  /**
   * Checks whether an image can be drawn without a wait.
   *
   * @param source The image
   * @returns Whether it's on the graphics card, or there is none to put it on
   */
  has(source: ImageSource): boolean {
    return !this.#context || this.#kept.has(source.image);
  }

  /**
   * Puts an image on the graphics card, to stay, once those asked for before it are there.
   *
   * @param source The image, already loaded
   * @returns When it's there
   */
  async put(source: ImageSource): Promise<void> {
    if (this.has(source) || !source.isLoaded || this.#adopt(source.image)) {
      return;
    }

    let coming = this.#coming.get(source);

    if (!coming) {
      coming = this.#last.then(async () => this.#send(source.image)).finally(() => this.#coming.delete(source));
      this.#coming.set(source, coming);
      this.#last = coming;
    }

    await coming;
  }

  /**
   * Asks for an image that's about to be drawn, any number of times, such as every frame until it's there.
   *
   * @param source The image
   * @returns Whether it's there already
   */
  want(source: ImageSource): boolean {
    const ready = this.has(source);

    if (!ready) {
      void this.put(source);
    }

    return ready;
  }

  /**
   * Clears an image away, to make room.
   *
   * @param source The image, on the shelf or not
   */
  clear(source: ImageSource): void {
    this.#drop(source.image);
  }

  /**
   * Whether pictures painted away from the page can be hung up, which takes a graphics card.
   *
   * @returns Whether they can
   */
  get hangs(): boolean {
    return this.#context !== null;
  }

  /**
   * Puts a picture that was painted away from the page on the graphics card, for a canvas that stays blank itself and
   * so takes up nothing, until it's forgotten.
   *
   * @param canvas The canvas, which is made as large as the picture is wide and tall
   * @param pixels The picture's pixels, none of them see-through
   * @param size How wide and tall it is, in pixels
   * @returns Whether it's there
   */
  hang(canvas: HTMLCanvasElement, pixels: Uint8ClampedArray, size: number): boolean {
    const gl = this.#context?.__gl;
    const texture = gl?.createTexture();

    if (!gl || !texture) {
      return false;
    }

    canvas.width = size;
    canvas.height = size;
    this.#ready(gl, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    this.#hung.set(canvas, texture);

    return true;
  }

  /**
   * Has a picture's copy on the graphics card go now: one that was hung up, or the engine's own, rather than once it
   * hasn't been drawn for a minute.
   *
   * @param image The picture, on the shelf or not
   */
  forget(image: HTMLImageSource): void {
    const hung = this.#hung.get(image);

    if (hung) {
      this.#hung.delete(image);
      this.#context?.__gl.deleteTexture(hung);
    }
    else {
      this.#context?.textureLoader.delete(image);
    }
  }

  /**
   * Clears away all but some images.
   *
   * @param sources The images to keep, on the shelf or not
   */
  keepOnly(sources: readonly ImageSource[]): void {
    const wanted = new Set<HTMLImageSource>(sources.map(({ image }) => image));

    for (const image of this.#kept.keys()) {
      if (!wanted.has(image)) {
        this.#drop(image);
      }
    }
  }

  /**
   * Takes an image off the shelf and off the graphics card.
   *
   * @param image The image, on the shelf or not
   */
  #drop(image: HTMLImageSource): void {
    const texture = this.#kept.get(image);

    if (texture) {
      this.#kept.delete(image);
      // The engine forgets it too, if it was the one to send it.
      this.#context?.textureLoader.delete(image);
      this.#context?.__gl.deleteTexture(texture);
    }
  }

  /**
   * Keeps an image the engine has sent to the graphics card already, such as one drawn behind the title,
   * so it isn't sent twice.
   *
   * @param image The image
   * @returns Whether it had
   */
  #adopt(image: HTMLImageSource): boolean {
    const texture = this.#context?.textureLoader.get(image);

    if (texture) {
      this.#kept.set(image, texture);
    }

    return texture !== undefined;
  }

  /**
   * Readies a new picture on the graphics card for its pixels.
   *
   * @param gl The graphics card
   * @param texture The picture
   */
  #ready(gl: WebGL2RenderingContext, texture: WebGLTexture): void {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  /**
   * Sends an image to the graphics card.
   *
   * @param image The image
   * @returns When it's there
   */
  async #send(image: HTMLImageElement): Promise<void> {
    const unpacked = await unpack(image);

    await new Promise(requestAnimationFrame);

    const gl = this.#context?.__gl;
    // The engine may have drawn it in the meantime.
    const texture = this.#adopt(image) ? null : gl?.createTexture();

    if (gl && texture) {
      this.#ready(gl, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, unpacked);
      this.#kept.set(image, texture);
    }

    if (unpacked instanceof ImageBitmap) {
      unpacked.close();
    }
  }
}

/**
 * The shelf the whole game puts its pictures on.
 */
export const shelf = new Shelf();
