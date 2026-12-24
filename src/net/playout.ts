/**
 * How a guest's screen follows the host's clock, in milliseconds.
 */
const RULES = {
  /** How long the messages it goes by are kept, how often they're weighed up, and how few are each time one comes */
  memory: 3000,
  weigh: 200,
  few: 20,
  /** The least and the most it stays behind */
  least: 90,
  most: 350,
  /** How much it stays behind past the messages that came latest, which is about the time between two */
  room: 60,
  /** The share of the messages that must come in time */
  share: 0.95,
  /** How fast it catches up or falls back, as a share of time passing, for each millisecond it's off, and the most */
  ease: 1 / 600,
  bend: 0.08,
  /** Farther off than this, it jumps there */
  jump: 500,
} as const;

/**
 * Tells what moment of the host's game a guest's screen shows: as late as it must be for what happened by then
 * to have come, and no later, passing as evenly as time does however unevenly the messages come.
 */
export class Playout {
  #heard: { readonly at: number; readonly offset: number }[] = [];
  #weighed = 0;
  /** How far the host's clock is ahead of the one here, by the message that took the least time on its way */
  #ahead = 0;
  /** How far the screen stays behind the messages that come quickest, so nearly all of them come in time */
  #delay: number = RULES.least;
  #shown: number | null = null;
  #ticked = 0;

  /**
   * Notes when a message came.
   *
   * @param sent The host's time as it was sent
   * @param now The time here
   */
  hear(sent: number, now: number): void {
    const offset = sent - now;

    this.#heard.push({ at: now, offset });

    // One more of many changes little, unless it's the quickest yet.
    if (now >= this.#weighed + RULES.weigh || this.#heard.length < RULES.few || offset > this.#ahead) {
      this.#weigh(now);
    }
  }

  /**
   * Works out how late the messages of late came.
   *
   * @param now The time here
   */
  #weigh(now: number): void {
    this.#weighed = now;
    this.#heard = this.#heard.filter(({ at }) => now - at < RULES.memory);

    const offsets = this.#heard.map(({ offset }) => offset).sort((a, b) => b - a);
    const [ahead = 0] = offsets;
    const slow = offsets[Math.min(offsets.length - 1, Math.floor(offsets.length * RULES.share))] ?? ahead;

    this.#ahead = ahead;
    this.#delay = Math.min(RULES.most, Math.max(RULES.least, ahead - slow + RULES.room));
  }

  /**
   * The moment on screen.
   *
   * @returns The host's time then
   */
  get shown(): number {
    return this.#shown ?? 0;
  }

  /**
   * Moves the screen on.
   *
   * @param now The time here
   * @returns The moment it shows, in the host's time
   */
  tick(now: number): number {
    const target = now + this.#ahead - this.#delay;
    const passed = now - this.#ticked;

    this.#ticked = now;

    if (this.#shown === null || Math.abs(target - this.#shown - passed) > RULES.jump) {
      this.#shown = target;

      return target;
    }

    const off = target - this.#shown - passed;
    const bend = Math.max(-RULES.bend, Math.min(RULES.bend, off * RULES.ease));

    this.#shown += passed * (1 + bend);

    return this.#shown;
  }
}
