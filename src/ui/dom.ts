/**
 * Small helpers for building the HTML interface drawn over the game canvas.
 */

/**
 * Creates an element with a class name.
 *
 * @param tag The tag name
 * @param className The class name
 * @returns The element
 */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);

  created.className = className;

  return created;
}

/**
 * Creates a button that drops focus after a click, so Space (fire) can't press it again.
 *
 * @param className The class name
 * @param label The accessible name
 * @param onPress Called when pressed
 * @returns The button
 */
export function button(className: string, label: string, onPress: () => void): HTMLButtonElement {
  const created = element("button", className);

  created.type = "button";
  created.setAttribute("aria-label", label);
  created.addEventListener("click", () => {
    created.blur();
    onPress();
  });

  return created;
}

/**
 * Sets an element's text only when it changes, to avoid needless page work every frame.
 *
 * @param target The element
 * @param text The text
 */
export function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) {
    target.textContent = text;
  }
}

/**
 * Plays a class's animation from the start, even if it's still playing.
 *
 * @param target The element
 * @param className The class whose animation plays
 * @param others Classes with other animations, taken off first so only this one plays
 */
export function replay(target: HTMLElement, className: string, others: readonly string[] = []): void {
  target.classList.remove(className, ...others);
  // Reading the layout makes the browser notice the class came off, so putting it back restarts.
  void target.offsetWidth;
  target.classList.add(className);
}
