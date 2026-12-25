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
 * Creates a span of text.
 *
 * @param className The class name
 * @param text The text
 * @returns The span
 */
export function chip(className: string, text: string): HTMLSpanElement {
  const created = element("span", className);

  created.textContent = text;

  return created;
}

/**
 * Creates a picture that says nothing by itself, such as an icon beside its name.
 *
 * @param className The class name
 * @param src Where it is, for one that never changes
 * @returns The picture
 */
export function icon(className: string, src?: string): HTMLImageElement {
  const created = element("img", className);

  created.alt = "";
  created.draggable = false;

  if (src !== undefined) {
    created.src = src;
  }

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
export function button(className: string, label: string, onPress: (click: MouseEvent) => void): HTMLButtonElement {
  const created = element("button", className);

  created.type = "button";
  created.setAttribute("aria-label", label);
  created.addEventListener("click", (event) => {
    created.blur();
    onPress(event);
  });

  return created;
}

/**
 * Creates a button for use while playing, which acts as it's pressed rather than once let go: a
 * browser sends no click for a finger while another is down, such as a thumb on a stick. While
 * it's down it carries `data-held`.
 *
 * @param className The class name
 * @param label The accessible name
 * @param onPress Called as it's pressed
 * @returns The button
 */
export function playButton(className: string, label: string, onPress: () => void): HTMLButtonElement {
  const created = button(className, label, (click) => {
    // A pointer has pressed it by now. A click of its own comes from the likes of a screen reader.
    if (click.detail === 0) {
      onPress();
    }
  });

  // With another mouse button already down, the left one comes and goes as a move.
  for (const change of ["pointerdown", "pointermove"] as const) {
    created.addEventListener(change, (event) => {
      if (event.button !== 0) {
        return;
      }

      const down = (event.buttons & 1) !== 0;

      created.toggleAttribute("data-held", down);

      if (down) {
        onPress();
      }
    });
  }

  for (const release of ["pointerup", "pointercancel", "pointerleave"] as const) {
    created.addEventListener(release, () => created.toggleAttribute("data-held", false));
  }

  // It never takes focus, or the next Space (fire) could press it again.
  created.addEventListener("mousedown", event => event.preventDefault());
  // A touch goes no further: no click on what the press opened under the finger, nor a long press's menu.
  created.addEventListener("touchstart", event => event.preventDefault(), { passive: false });

  return created;
}

/**
 * Sets an element's text only when it changes, to avoid needless page work every frame.
 *
 * @param target The element
 * @param text The text
 * @returns Whether it changed
 */
export function setText(target: HTMLElement, text: string): boolean {
  const changes = target.textContent !== text;

  if (changes) {
    target.textContent = text;
  }

  return changes;
}

/**
 * Sets an element's parts only when they change, for none of them to play its animation over again.
 *
 * @param target The element
 * @param parts The parts
 */
export function setParts(target: HTMLElement, parts: readonly HTMLElement[]): void {
  if (parts.length !== target.childNodes.length || parts.some((part, index) => !part.isEqualNode(target.childNodes[index] ?? null))) {
    target.replaceChildren(...parts);
  }
}

/**
 * Shows one of several parts, in room for the largest of them, so nothing around it moves from one to the next.
 *
 * @param target What holds them, on the `one-of` class
 * @param parts The parts
 * @param picked Which one shows
 */
export function setOneOf(target: HTMLElement, parts: readonly HTMLElement[], picked: number): void {
  // Compared without which one shows, for the same parts to stay and only trade that.
  [...target.children].forEach(part => part.removeAttribute("data-spare"));
  setParts(target, parts);
  [...target.children].forEach((part, index) => part.toggleAttribute("data-spare", index !== picked));
}

/**
 * Sets a text a clock runs down in, which keeps the room it started with, so nothing around it moves as ten turns
 * to nine.
 *
 * @param target The element
 * @param seconds What's left on the clock
 * @param say Words it
 */
export function setTicking(target: HTMLElement, seconds: number, say: (seconds: number) => string): void {
  const text = say(seconds);

  if (!setText(target, text)) {
    return;
  }

  // One that went up is another clock.
  if (seconds > Number(target.dataset.left ?? -1)) {
    target.dataset.room = text;
  }

  target.dataset.left = String(seconds);
}

/**
 * Hides an element or shows it, only when that changes, to avoid needless page work every frame.
 *
 * @param target The element
 * @param hidden Whether it's hidden
 */
export function setHidden(target: HTMLElement, hidden: boolean): void {
  if (target.hidden !== hidden) {
    target.hidden = hidden;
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
  // Reading its style makes the browser notice the class came off, so putting it back restarts. Reading where
  // it stands would too, but have everything on the page laid out for it, several times over in a busy frame.
  void getComputedStyle(target).animationName;
  target.classList.add(className);
}
