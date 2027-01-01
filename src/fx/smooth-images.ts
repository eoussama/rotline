import type { TNullable } from "@eoussama/core";
import type { AffineMatrix, Color, ExcaliburGraphicsContextWebGL, HTMLImageSource, ImageSourceOptions, RendererPlugin } from "excalibur";

import { ImageSourceAttributeConstants, parseImageFiltering, parseImageWrapping, Shader, VertexBuffer } from "excalibur";



/**
 * The engine's renderer for plain images, whose place this one takes.
 */
const IMAGES = "ex.image-v2";

/**
 * How many images are drawn at once at most, before a new batch starts.
 */
const MOST = 8192;

/**
 * What each image tells the shader, and how many numbers each takes: where it goes and how the world
 * turns it, how solid it is, its size, its picture among those bound, where it lies on it, and its tint.
 */
const PARTS = { a_offset: 2, a_across: 2, a_down: 2, a_origin: 2, a_opacity: 1, a_size: 2, a_picture: 1, a_from: 2, a_to: 2, a_tint: 4 } as const;

/**
 * How many numbers an image takes in all.
 */
const STRIDE = Object.values(PARTS).reduce((sum: number, count) => sum + count, 0);

/**
 * Stands for no picture: plain color all over.
 */
const PLAIN = -1;

/**
 * Places each image, half a drawn pixel larger on every side, so the pixels its edges only partly
 * cover are drawn too.
 */
const VERTEX = `#version 300 es
in vec2 a_corner;
${Object.entries(PARTS).map(([name, count]) => `in ${count === 1 ? "float" : `vec${count}`} ${name};`).join("\n")}
uniform mat4 u_matrix;
// How many pixels are drawn for each of the page's.
uniform float u_ratio;
out highp vec2 v_uv;
// How far in from the left and top edges, then from the right and bottom, in drawn pixels.
out highp vec4 v_inside;
flat out highp vec4 v_within;
flat out lowp float v_picture;
flat out mediump vec4 v_tint;

void main() {
  vec2 pixels = max(vec2(length(a_across), length(a_down)) * u_ratio, vec2(0.0001));
  vec2 room = 0.5 / pixels;
  vec2 at = mix(-room, a_size + room, a_corner);
  vec2 world = a_across * (a_offset.x + at.x) + a_down * (a_offset.y + at.y) + a_origin;

  gl_Position = u_matrix * vec4(world, 0.0, 1.0);
  v_uv = mix(a_from, a_to, at / a_size);
  v_inside = vec4(at, a_size - at) * pixels.xyxy;
  v_within = vec4(a_from, a_to);
  v_picture = a_picture;
  v_tint = a_tint * a_opacity;
}`;

/**
 * Colors each image from its picture, or plainly without one, its edges by how much of each pixel it
 * covers.
 *
 * @param pictures How many pictures are bound at once
 * @returns The shader
 */
function fragment(pictures: number): string {
  const picks = Array.from({ length: pictures }, (_, index) => `else if (v_picture < ${index}.5) {
    color = texture(u_pictures[${index}], uv);
  }`).join("\n  ");

  return `#version 300 es
precision mediump float;
uniform sampler2D u_pictures[${pictures}];
in highp vec2 v_uv;
in highp vec4 v_inside;
flat in highp vec4 v_within;
flat in lowp float v_picture;
flat in mediump vec4 v_tint;
out vec4 fragColor;

void main() {
  highp vec2 uv = clamp(v_uv, v_within.xy, v_within.zw);
  vec4 color = vec4(0.0);

  // Plain color leaves out pixels whose middle it misses, as the engine does, so thin bars stay crisp.
  if (v_picture < -0.5) {
    color = vec4(all(greaterThanEqual(v_inside, vec4(0.0))) ? 1.0 : 0.0);
  }
  ${picks}

  highp vec2 covered = clamp(min(v_inside.xy, 0.5) + min(v_inside.zw, 0.5), 0.0, 1.0);

  fragColor = color * v_tint * covered.x * covered.y;
}`;
}

/**
 * An image in the batch: its picture on the graphics card, which of the bound ones that is, and its size,
 * read once a batch since asking the browser takes a while.
 */
interface TBound {
  readonly texture: TNullable<WebGLTexture>;
  readonly slot: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Draws plain images in batches as the engine's own renderer does, and softens their edges by itself:
 * a pixel an edge crosses is colored by how much of it the image covers. The engine does that by
 * drawing the whole screen in eight samples a pixel, which takes hundreds of megabytes and most of a
 * frame's time.
 */
export class SmoothImages implements RendererPlugin {
  readonly type = IMAGES;
  readonly priority = 0;
  #gl!: WebGL2RenderingContext;
  #context!: ExcaliburGraphicsContextWebGL;
  #shader!: Shader;
  #numbers!: VertexBuffer;
  #corners!: VertexBuffer;
  #layout: TNullable<WebGLVertexArrayObject> = null;
  /** How many pictures are bound at once at most, and the images in this batch they're of */
  #most = 0;
  readonly #images = new Map<HTMLImageSource, TBound>();
  /** How each image is to be drawn, as it says itself */
  readonly #looks = new WeakMap<HTMLImageSource, ImageSourceOptions>();
  #count = 0;

  /**
   * Whether anything waits to be drawn.
   *
   * @returns Whether it does
   */
  get hasPendingDraws(): boolean {
    return this.#count > 0;
  }

  /**
   * Readies the shader and the numbers it takes.
   *
   * @param gl The graphics card
   * @param context The engine's context
   */
  initialize(gl: WebGL2RenderingContext, context: ExcaliburGraphicsContextWebGL): void {
    this.#gl = gl;
    this.#context = context;
    // More than 16 makes a shader some phones take long to build.
    this.#most = Math.min(16, gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number);
    this.#shader = new Shader({ graphicsContext: context, name: "smooth images", vertexSource: VERTEX, fragmentSource: fragment(this.#most) });

    const program = this.#shader.compile();

    this.#shader.use();
    this.#shader.setUniformIntArray("u_pictures", Array.from({ length: this.#most }, (_, index) => index));

    this.#layout = gl.createVertexArray();
    gl.bindVertexArray(this.#layout);

    this.#corners = new VertexBuffer({ gl, type: "static", data: new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]) });
    this.#corners.bind();

    const corner = gl.getAttribLocation(program, "a_corner");

    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    this.#numbers = new VertexBuffer({ gl, size: STRIDE * MOST, type: "dynamic" });
    this.#numbers.bind();

    let offset = 0;

    for (const [name, count] of Object.entries(PARTS)) {
      const place = gl.getAttribLocation(program, name);

      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, count, gl.FLOAT, false, STRIDE * Float32Array.BYTES_PER_ELEMENT, offset);
      gl.vertexAttribDivisor(place, 1);
      offset += count * Float32Array.BYTES_PER_ELEMENT;
    }

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Adds an image to the batch.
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
    if (this.#count >= MOST || (this.#images.size >= this.#most && !this.#images.has(image))) {
      this.flush();
    }

    const bound = this.#images.get(image) ?? this.#bind(image);
    const width = sw ?? bound.width;
    const height = sh ?? bound.height;

    // Given only a place, the whole image is drawn there as it is.
    if (dx === undefined || dy === undefined || dw === undefined || dh === undefined) {
      this.draw(image, 0, 0, width, height, sx, sy, bound.width, bound.height);

      return;
    }

    const { tint, uvPadding } = this.#context;
    const numbers = this.#numbers.bufferData;
    let index = this.#place(this.#context.getTransform(), dx, dy, dw, dh, bound.slot);

    numbers[index++] = (sx + uvPadding) / bound.width;
    numbers[index++] = (sy + uvPadding) / bound.height;
    numbers[index++] = (sx + width - uvPadding) / bound.width;
    numbers[index++] = (sy + height - uvPadding) / bound.height;
    numbers[index++] = tint ? tint.r / 255 : 1;
    numbers[index++] = tint ? tint.g / 255 : 1;
    numbers[index++] = tint ? tint.b / 255 : 1;
    numbers[index] = tint ? tint.a : 1;
  }

  /**
   * Adds a rectangle of plain color to the batch.
   *
   * @param turn How the world turns it
   * @param x Where to draw it, across
   * @param y Where to draw it, down
   * @param width How wide to draw it
   * @param height How tall to draw it
   * @param color Its color
   */
  fill(turn: AffineMatrix, x: number, y: number, width: number, height: number, color: Color): void {
    if (this.#count >= MOST) {
      this.flush();
    }

    const numbers = this.#numbers.bufferData;
    // Without a picture, where it lies on one is never read.
    let index = this.#place(turn, x, y, width, height, PLAIN) + PARTS.a_from + PARTS.a_to;

    numbers[index++] = (color.r / 255) * color.a;
    numbers[index++] = (color.g / 255) * color.a;
    numbers[index++] = (color.b / 255) * color.a;
    numbers[index] = color.a;
  }

  /**
   * Draws the batch.
   */
  flush(): void {
    if (this.#count === 0) {
      return;
    }

    const gl = this.#gl;

    this.#shader.use();
    this.#shader.setUniformMatrix("u_matrix", this.#context.ortho);
    this.#shader.setUniformFloat("u_ratio", this.#context.width / this.#context.resolutionWidth);

    for (const { slot, texture } of this.#images.values()) {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }

    this.#numbers.bind();
    this.#numbers.upload(STRIDE * this.#count);
    gl.bindVertexArray(this.#layout);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#count);
    gl.bindVertexArray(null);
    this.#count = 0;
    this.#images.clear();
  }

  /**
   * Lets go of everything on the graphics card.
   */
  dispose(): void {
    this.#numbers.dispose();
    this.#shader.dispose();
    this.#corners.dispose();
    this.#gl.deleteVertexArray(this.#layout);
    this.#images.clear();
  }

  /**
   * Starts the next image in the batch, with every number up to where it lies on its picture.
   *
   * @param turn How the world turns it
   * @param x Where to draw it, across
   * @param y Where to draw it, down
   * @param width How wide to draw it
   * @param height How tall to draw it
   * @param slot Its picture among those bound, or `PLAIN`
   * @returns Where its next number goes
   */
  #place(turn: AffineMatrix, x: number, y: number, width: number, height: number, slot: number): number {
    const numbers = this.#numbers.bufferData;
    let index = this.#count * STRIDE;

    numbers[index++] = x;
    numbers[index++] = y;

    for (let part = 0; part < 6; part++) {
      numbers[index++] = turn.data[part] ?? 0;
    }

    numbers[index++] = this.#context.opacity;
    numbers[index++] = width;
    numbers[index++] = height;
    numbers[index++] = slot;
    this.#count++;

    return index;
  }

  /**
   * Binds an image's picture for the batch, sending it to the graphics card the first time.
   *
   * @param image The image
   * @returns The picture, which one it is among those bound, and its size
   */
  #bind(image: HTMLImageSource): TBound {
    const { ForceUpload } = ImageSourceAttributeConstants;
    const fresh = image.getAttribute(ForceUpload) === "true";
    const texture = this.#context.textureLoader.load(image, this.#looks.get(image) ?? this.#read(image), fresh);

    if (fresh) {
      image.removeAttribute(ForceUpload);
    }

    const bound = { texture, slot: this.#images.size, width: image.width, height: image.height };

    this.#images.set(image, bound);

    return bound;
  }

  /**
   * Reads off an image how it's to be drawn, just once, since asking the page about every picture of every batch adds up.
   *
   * @param image The image
   * @returns How
   */
  #read(image: HTMLImageSource): ImageSourceOptions {
    const { Filtering, WrappingX, WrappingY } = ImageSourceAttributeConstants;
    const look = {
      filtering: parseImageFiltering(image.getAttribute(Filtering) ?? "") ?? undefined,
      wrapping: { x: parseImageWrapping(image.getAttribute(WrappingX) ?? ""), y: parseImageWrapping(image.getAttribute(WrappingY) ?? "") },
    };

    this.#looks.set(image, look);

    return look;
  }
}
