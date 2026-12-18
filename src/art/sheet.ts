/**
 * Baked characters are drawn facing 8 directions, clockwise from right in screen space
 * (where y grows downward): right, down-right, down, down-left, left, up-left, up, up-right.
 */
export const DIRECTION_COUNT = 8;

/**
 * The widest a sheet may be, in pixels. 4096 is the largest texture many phones accept.
 */
export const MAX_SHEET_WIDTH = 4096;

/**
 * One animation in a baked sheet. Its frames are stored direction after direction, starting at
 * frame {@link start}; frames run left to right, wrapping to the next row of the sheet.
 */
export interface TSheetAnimation {
  /** The index of the animation's first frame in the sheet */
  readonly start: number;
  /** Frames per direction */
  readonly frames: number;
  readonly frameDurationMs: number;
  readonly loop: boolean;
}

/**
 * A point in a frame, in pixels from its top-left corner.
 */
export interface TFramePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The layout of a baked sprite sheet, saved next to its image as JSON.
 */
export interface TSheetData {
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly columns: number;
  readonly rows: number;
  /** The point in each frame that sits on the character's position: their feet */
  readonly origin: TFramePoint;
  /** The middle of the character's body in each frame, where they aim from and are hit */
  readonly body: TFramePoint;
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
 * Lays out a sheet: every animation's frames, direction after direction, packed into rows as
 * wide as fit within {@link MAX_SHEET_WIDTH}.
 *
 * @param animations The animations to bake
 * @param frameSize The width and height of a frame in pixels
 * @param origin The feet point in each frame
 * @param body The middle of the body in each frame
 * @returns The layout
 */
export function layoutSheet(animations: readonly TAnimationSpec[], frameSize: number, origin: TFramePoint, body: TFramePoint): TSheetData {
  const entries: Record<string, TSheetAnimation> = {};
  let start = 0;

  for (const animation of animations) {
    entries[animation.name] = {
      start,
      frames: animation.frames,
      frameDurationMs: Math.round(1000 / animation.fps),
      loop: animation.loop,
    };
    start += animation.frames * DIRECTION_COUNT;
  }

  const columns = Math.max(1, Math.min(start, Math.floor(MAX_SHEET_WIDTH / frameSize)));

  return {
    frameWidth: frameSize,
    frameHeight: frameSize,
    columns,
    rows: Math.max(1, Math.ceil(start / columns)),
    origin,
    body,
    animations: entries,
  };
}

/**
 * Picks the closest of the 8 directions for a screen-space angle.
 *
 * @param angle The angle in radians, 0 pointing right and growing clockwise (screen y down)
 * @returns The direction index, 0 to 7
 */
export function directionIndex(angle: number): number {
  const step = (Math.PI * 2) / DIRECTION_COUNT;
  const index = Math.round(angle / step) % DIRECTION_COUNT;

  return (index + DIRECTION_COUNT) % DIRECTION_COUNT;
}

/**
 * Gets the screen-space angle of a direction index.
 *
 * @param index The direction index, 0 to 7
 * @returns The angle in radians, 0 pointing right and growing clockwise
 */
export function directionAngle(index: number): number {
  return (index * Math.PI * 2) / DIRECTION_COUNT;
}

/**
 * Gets the sprite index of one frame, counting left to right, top to bottom.
 *
 * @param animation The animation
 * @param direction The direction index, 0 to 7
 * @param frame The frame within the animation
 * @returns The sprite index
 */
export function sheetFrame(animation: TSheetAnimation, direction: number, frame: number): number {
  return animation.start + direction * animation.frames + frame;
}

/**
 * Gets where a sprite sits in the sheet.
 *
 * @param sheet The sheet layout
 * @param index The sprite index
 * @returns The sprite's top-left corner, in pixels
 */
export function framePosition(sheet: TSheetData, index: number): TFramePoint {
  return { x: (index % sheet.columns) * sheet.frameWidth, y: Math.floor(index / sheet.columns) * sheet.frameHeight };
}
