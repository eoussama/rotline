/**
 * An RGBA color, each channel from 0 to 255.
 */
export interface TRgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/**
 * Draws an outline around the solid parts of an RGBA image, in place: every pixel within
 * `thickness` of a solid pixel, but not solid itself, takes the outline color. Faint pixels, such
 * as a baked shadow, don't count as solid and get no outline.
 *
 * @param pixels The image's pixels, 4 bytes each, row by row (as from `getImageData`)
 * @param width The image width
 * @param height The image height
 * @param thickness The outline width, in pixels
 * @param color The outline color
 * @param solidAlpha The alpha from which a pixel counts as solid
 */
export function outline(pixels: Uint8ClampedArray, width: number, height: number, thickness: number, color: TRgba, solidAlpha = 160): void {
  const solid = new Uint8Array(width * height);

  for (let index = 0; index < solid.length; index++) {
    solid[index] = (pixels[index * 4 + 3] ?? 0) >= solidAlpha ? 1 : 0;
  }

  const reach = Math.ceil(thickness);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (solid[y * width + x] === 1 || !nearSolid(solid, width, height, x, y, reach, thickness)) {
        continue;
      }

      const offset = (y * width + x) * 4;

      pixels[offset] = color.r;
      pixels[offset + 1] = color.g;
      pixels[offset + 2] = color.b;
      pixels[offset + 3] = Math.max(pixels[offset + 3] ?? 0, color.a);
    }
  }
}

/**
 * Checks whether a solid pixel lies within a distance of a pixel.
 *
 * @param solid The solid mask, 1 for solid
 * @param width The image width
 * @param height The image height
 * @param x The pixel column
 * @param y The pixel row
 * @param reach The search radius, rounded up
 * @param distance The largest distance that counts
 * @returns Whether a solid pixel is near
 */
function nearSolid(solid: Uint8Array, width: number, height: number, x: number, y: number, reach: number, distance: number): boolean {
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const nx = x + dx;
      const ny = y + dy;

      if (nx >= 0 && ny >= 0 && nx < width && ny < height && dx * dx + dy * dy <= distance * distance && solid[ny * width + nx] === 1) {
        return true;
      }
    }
  }

  return false;
}
