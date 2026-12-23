import type { TVec } from "../core/vec";



/**
 * Baked characters are drawn facing a set number of directions, evenly spaced clockwise from
 * right in screen space (where y grows downward). Sheets that don't say face 8: right,
 * down-right, down, down-left, left, up-left, up, up-right.
 */
export const DEFAULT_DIRECTIONS = 8;

/**
 * The widest and tallest a sheet may be, in pixels. 4096 is the largest texture many phones accept.
 */
export const MAX_SHEET_SIZE = 4096;

/**
 * Empty pixels kept between packed frames, so smooth scaling never samples a neighbor.
 */
export const FRAME_PADDING = 2;

/**
 * One animation in a baked sheet. Its frames are listed direction after direction, starting at
 * frame {@link start} of the sheet's frame list.
 */
export interface TSheetAnimation {
  /** The index of the animation's first frame in the sheet's frame list */
  readonly start: number;
  /** Frames per direction */
  readonly frames: number;
  readonly frameDurationMs: number;
  readonly loop: boolean;
}

/**
 * A point, in pixels.
 */
export interface TFramePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * A width and height, in pixels.
 */
export interface TFrameSize {
  readonly width: number;
  readonly height: number;
}

/**
 * One baked frame, trimmed to its visible pixels.
 */
export interface TSheetFrame extends TFrameSize {
  /** Where the frame sits in the sheet image */
  readonly x: number;
  readonly y: number;
  /** Where the frame's top-left corner is drawn, relative to the character's feet */
  readonly left: number;
  readonly top: number;
}

/**
 * The layout of a baked sprite sheet, saved next to its image as JSON. Frames are trimmed to
 * what they show and packed tightly, so each one carries where it is drawn relative to the feet.
 */
export interface TSheetData {
  /** The sheet image's size */
  readonly width: number;
  readonly height: number;
  /** The middle of the character's body relative to its feet, where they aim from and are hit */
  readonly body: TFramePoint;
  /** How many directions it faces; {@link DEFAULT_DIRECTIONS} when absent */
  readonly directions?: number;
  /** For a gun, where its barrel ends as it's held still, relative to the feet, in each direction */
  readonly tips?: readonly TFramePoint[];
  /** For a survivor, the top of the hands they raise to carry something, in each direction */
  readonly hands?: readonly TFramePoint[];
  readonly frames: readonly TSheetFrame[];
  readonly animations: Readonly<Record<string, TSheetAnimation>>;
}

/**
 * An animation to bake.
 */
export interface TAnimationSpec {
  readonly name: string;
  /** Frames per direction */
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
}

/**
 * Lays out the animations in a sheet's frame list: every animation's frames, direction after
 * direction, one animation after another.
 *
 * @param animations The animations to bake
 * @param directions How many directions each is baked in
 * @returns Each animation's place in the list, and how many frames the list holds
 */
export function layoutAnimations(animations: readonly TAnimationSpec[], directions: number): { animations: Record<string, TSheetAnimation>; frameCount: number } {
  const entries: Record<string, TSheetAnimation> = {};
  let start = 0;

  for (const animation of animations) {
    entries[animation.name] = {
      start,
      frames: animation.frames,
      frameDurationMs: Math.round(1000 / animation.fps),
      loop: animation.loop,
    };
    start += animation.frames * directions;
  }

  return { animations: entries, frameCount: start };
}

/**
 * Packs frames into rows ("shelves"), tallest first, each row as wide as fits.
 *
 * @param sizes Every frame's size
 * @param maxWidth The widest the sheet may be
 * @param padding Empty pixels around each frame
 * @returns Each frame's position, in the order given, and the sheet's size
 */
export function packFrames(sizes: readonly TFrameSize[], maxWidth: number, padding: number): { positions: TFramePoint[]; width: number; height: number } {
  const positions: TFramePoint[] = Array.from({ length: sizes.length }, () => ({ x: 0, y: 0 }));
  const order = sizes.map((_, index) => index).sort((a, b) => (sizes[b]?.height ?? 0) - (sizes[a]?.height ?? 0));
  let x = padding;
  let y = padding;
  let shelf = 0;
  let width = 0;

  for (const index of order) {
    const size = sizes[index] ?? { width: 0, height: 0 };

    if (x + size.width + padding > maxWidth && x > padding) {
      x = padding;
      y += shelf + padding;
      shelf = 0;
    }

    positions[index] = { x, y };
    x += size.width + padding;
    shelf = Math.max(shelf, size.height);
    width = Math.max(width, x);
  }

  return { positions, width, height: y + shelf + padding };
}

/**
 * Picks the closest direction for a screen-space angle.
 *
 * @param angle The angle in radians, 0 pointing right and growing clockwise (screen y down)
 * @param directions How many directions there are
 * @returns The direction index, from 0
 */
export function directionIndex(angle: number, directions: number): number {
  const step = (Math.PI * 2) / directions;
  const index = Math.round(angle / step) % directions;

  return (index + directions) % directions;
}

/**
 * Gets the screen-space angle of a direction index.
 *
 * @param index The direction index, from 0
 * @param directions How many directions there are
 * @returns The angle in radians, 0 pointing right and growing clockwise
 */
export function directionAngle(index: number, directions: number): number {
  return (index * Math.PI * 2) / directions;
}

/**
 * Gets the index of one frame in a sheet's frame list.
 *
 * @param animation The animation
 * @param direction The direction index, from 0
 * @param frame The frame within the animation
 * @returns The frame's index
 */
export function sheetFrame(animation: TSheetAnimation, direction: number, frame: number): number {
  return animation.start + direction * animation.frames + frame;
}

/**
 * Picks the closest direction for a facing vector.
 *
 * @param facing The way a character faces, in screen space
 * @param directions How many directions there are
 * @returns The direction index, from 0
 */
export function facingIndex(facing: TVec, directions: number): number {
  return directionIndex(Math.atan2(facing.y, facing.x), directions);
}
