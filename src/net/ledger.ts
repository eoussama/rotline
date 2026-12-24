import type { TNullable } from "@eoussama/core";

import { sameValue } from "./values";



/**
 * What tells one thing in a section of the ledger from the others.
 */
export type TLedgerKey = number | string;

/**
 * One thing in a section: which it is, what's true of it, and what changes by itself all the time, such as how
 * long it has left, which goes along whenever the rest changes but never has it sent by itself.
 */
export type TLedgerEntry = readonly [key: TLedgerKey, what: unknown, when?: unknown];

/**
 * A part of what's true in a run, such as which doors are open, that everyone must agree on: whoever runs the
 * game lists it, and everyone else makes it so on their end.
 */
export interface TLedgerSection {
  /** Lists all there is */
  readonly list: () => Iterable<TLedgerEntry>;
  /** Makes one thing so, whether it's new or changed, and tells whether it could: what it's about may not be there yet */
  readonly put: (key: TLedgerKey, what: unknown, when: unknown) => boolean;
  /** Takes one thing away */
  readonly drop: (key: TLedgerKey) => void;
}

/**
 * The sections of a ledger, by name. They're made so in this order, so what others lean on comes first.
 */
export type TLedger = ReadonlyMap<string, TLedgerSection>;

/**
 * Something that changed: in which section, and which thing, then what's true of it now, or nothing once it's gone.
 */
export type TLedgerNews = readonly [section: string, key: TLedgerKey] | readonly [section: string, key: TLedgerKey, what: unknown, when: unknown];

/**
 * Keeps track of what others were told of a ledger, to tell them only what changed.
 */
export class LedgerTeller {
  readonly #ledger: TLedger;
  readonly #told = new Map<string, Map<TLedgerKey, unknown>>();

  /**
   * Starts with nothing told.
   *
   * @param ledger The ledger
   */
  constructor(ledger: TLedger) {
    this.#ledger = ledger;
  }

  /**
   * Finds what changed in some sections since it was last asked.
   *
   * @param names Which sections, or all of them
   * @returns What changed
   */
  news(names: Iterable<string> = this.#ledger.keys()): TLedgerNews[] {
    return [...names].flatMap((name) => {
      const section = this.#ledger.get(name);

      return section ? this.#changed(name, section) : [];
    });
  }

  /**
   * Finds what changed in one section.
   *
   * @param name Its name
   * @param section The section
   * @returns What changed
   */
  #changed(name: string, section: TLedgerSection): TLedgerNews[] {
    const told = this.#told.get(name) ?? new Map<TLedgerKey, unknown>();
    const gone = new Set(told.keys());
    const news: TLedgerNews[] = [];

    for (const [key, what, when = null] of section.list()) {
      gone.delete(key);

      if (!told.has(key) || !sameValue(told.get(key), what)) {
        told.set(key, what);
        news.push([name, key, what, when]);
      }
    }

    for (const key of gone) {
      told.delete(key);
      news.push([name, key]);
    }

    this.#told.set(name, told);

    return news;
  }

  /**
   * Lists everything there is, for someone who was told nothing yet.
   *
   * @returns It all
   */
  whole(): TLedgerNews[] {
    return [...this.#ledger].flatMap(([name, section]) => [...section.list()].map(([key, what, when = null]): TLedgerNews => [name, key, what, when]));
  }

  /**
   * Forgets what was told, as for another run.
   */
  reset(): void {
    this.#told.clear();
  }
}

/**
 * Makes a ledger so on this end, as whoever runs the game tells of it.
 */
export class LedgerKeeper {
  readonly #ledger: TLedger;
  #early: TLedgerNews[] = [];

  /**
   * Starts with nothing early.
   *
   * @param ledger The ledger
   */
  constructor(ledger: TLedger) {
    this.#ledger = ledger;
  }

  /**
   * How much is still waiting for what it's about.
   *
   * @returns The count
   */
  get early(): number {
    return this.#early.length;
  }

  /**
   * Makes what changed so. What can't be yet, such as a door of a street that isn't built, waits, and is tried
   * again each time.
   *
   * @param news What changed, in the order it did
   */
  take(news: readonly TLedgerNews[]): void {
    const all = [...this.#early, ...news];

    // Something newer about the same thing makes what waited stale.
    this.#early = all.filter((change, index) => {
      const [name, key, ...what] = change;
      const newer = all.slice(index + 1).some(([other, about]) => other === name && about === key);

      return !newer && !this.#make(this.#ledger.get(name) ?? null, key, what);
    });
  }

  /**
   * Makes one change so.
   *
   * @param section The section it's in, or `null` for one nobody here knows, which is let go of
   * @param key Which thing
   * @param what What's true of it, and what changes by itself, or nothing once it's gone
   * @returns Whether it's done with
   */
  #make(section: TNullable<TLedgerSection>, key: TLedgerKey, what: readonly unknown[]): boolean {
    if (!section) {
      return true;
    }

    if (what.length === 0) {
      section.drop(key);

      return true;
    }

    return section.put(key, what[0], what[1] ?? null);
  }

  /**
   * Lets go of what waited, as for another run.
   */
  reset(): void {
    this.#early = [];
  }
}
