/**
 * The stencil face the interface uses, and what fills in letters it lacks, once read from the theme's
 * stylesheet, which picks them by the language spoken.
 */
let family = "";

/**
 * Gets the display face as canvases take it.
 *
 * @param size How large, in pixels
 * @returns The CSS font
 */
export function displayFont(size: number): string {
  family ||= getComputedStyle(document.documentElement).getPropertyValue("--display").trim() || "system-ui";

  return `${size}px ${family}`;
}

/**
 * Loads the display face, with the letters of the language spoken. Going without only means a plainer
 * face, so it never fails.
 *
 * @returns When it's there, or can't be
 */
export async function loadDisplayFont(): Promise<void> {
  await document.fonts.load(displayFont(16)).catch(() => []);
}
