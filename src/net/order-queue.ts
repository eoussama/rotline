import type { TSentOrder } from "./orders";



/**
 * How a player's orders are spent, in seconds of their own time.
 */
const RULES = {
  /** What's kept waiting so the next late packet doesn't leave a gap */
  spare: 0.02,
  /** How much faster they're spent for each second waiting past that, and the fastest */
  hurry: 12,
  fastest: 2.5,
  /** The most kept waiting: past it the oldest are let go of, but for what was pressed */
  most: 0.5,
  /** How far ahead of the clock anyone's time may run, and how much faster than ours their clock may tick */
  ahead: 0.35,
  drift: 1.02,
  /** How long nothing is heard before they stop going on with what they were doing */
  silence: 0.3,
} as const;

/**
 * Has an order do what one let go of before it was to do at once: a press is given only once, so going without
 * it would be noticed, unlike a step or a shot in a hold.
 *
 * @param gone The one let go of
 * @param next The one after it
 * @returns The one after it, with both
 */
function withPresses(gone: TSentOrder, next: TSentOrder): TSentOrder {
  if (gone.order.pressed.size === 0) {
    return next;
  }

  const pressed = new Set([...gone.order.pressed, ...next.order.pressed]);

  return { ...next, order: { ...next.order, input: { ...next.order.input, pressed }, pressed } };
}

/**
 * Tells how much time has to be saved up for an order to be carried out.
 *
 * @param sent The order, if there is one
 * @returns Half of what it lasts, in seconds, so what comes evenly goes evenly
 */
function dueAt(sent: TSentOrder | undefined): number {
  return (sent?.order.own ?? 0) / 2;
}

/**
 * The orders of someone playing over the network, on their way to being carried out. They come in bunches, or
 * late, or twice, or not at all, and this hands them out as evenly as they were given. Nobody gets more time
 * than has passed: orders that claim to last longer wait, and are dropped in the end.
 */
export class OrderQueue {
  readonly #waiting: TSentOrder[] = [];
  #last = 0;
  #newest = 0;
  #owed = 0;
  #allowed = RULES.ahead as number;
  #silent = 0;

  /**
   * The last order handed out.
   *
   * @returns Which it is, or 0 before the first
   */
  get last(): number {
    return this.#last;
  }

  /**
   * The newest order had, handed out or not.
   *
   * @returns Which it is, or 0 before the first
   */
  get newest(): number {
    return this.#newest;
  }

  /**
   * Whether nothing has been heard for so long they're taken to have let go of everything.
   *
   * @returns Whether it has
   */
  get silent(): boolean {
    return this.#silent >= RULES.silence;
  }

  /**
   * How much of their time is waiting.
   *
   * @returns The seconds
   */
  get #backlog(): number {
    return this.#waiting.reduce((sum, { order }) => sum + order.own, 0);
  }

  /**
   * Takes in orders as they come, in any order, leaving out those it had already.
   *
   * @param orders The orders
   */
  add(orders: readonly TSentOrder[]): void {
    for (const sent of orders) {
      const known = sent.seq <= this.#last || this.#waiting.some(({ seq }) => seq === sent.seq);

      if (known) {
        continue;
      }

      const after = this.#waiting.findIndex(({ seq }) => seq > sent.seq);

      this.#waiting.splice(after < 0 ? this.#waiting.length : after, 0, sent);
      this.#newest = Math.max(this.#newest, sent.seq);
      this.#silent = 0;
    }
  }

  /**
   * Hands out what to carry out this frame.
   *
   * @param seconds The time passed, by the players' own clocks
   * @returns The orders, oldest first
   */
  take(seconds: number): readonly TSentOrder[] {
    const taken: TSentOrder[] = [];
    const backlog = this.#backlog;
    const hurry = Math.min(RULES.fastest, 1 + Math.max(0, backlog - RULES.spare) * RULES.hurry);

    this.#silent += seconds;
    this.#allowed = Math.min(RULES.ahead, this.#allowed + seconds * RULES.drift);
    // With none waiting, time isn't saved up: whatever comes next is spent as it comes. One that lasts for many of
    // this device's frames takes as many to save up for.
    this.#owed = Math.min(this.#owed, Math.max(seconds, dueAt(this.#waiting[0]))) + seconds * hurry;

    for (let next = this.#waiting[0]; next && dueAt(next) <= this.#owed && next.order.own <= this.#allowed; next = this.#waiting[0]) {
      this.#waiting.shift();
      this.#owed -= next.order.own;
      this.#allowed -= next.order.own;
      this.#last = next.seq;
      taken.push(next);
    }

    let left = this.#backlog;

    for (let oldest = this.#waiting[0]; oldest && left > RULES.most; oldest = this.#waiting[0]) {
      this.#waiting.shift();
      this.#last = oldest.seq;
      left -= oldest.order.own;

      if (this.#waiting[0]) {
        this.#waiting[0] = withPresses(oldest, this.#waiting[0]);
      }
    }

    return taken;
  }
}
