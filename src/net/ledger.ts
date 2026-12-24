import type { TNullable } from "@eoussama/core";
import type { TLedger, TLedgerKey, TLedgerSection } from "../core/ledger";

import { sameValue } from "../core/ledger";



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

    const latest = new Map(all.map(([name, key], index) => [`${name} ${key}`, index]));

    // Something newer about the same thing makes what waited stale.
    this.#early = all.filter((change, index) => {
      const [name, key, ...what] = change;

      return latest.get(`${name} ${key}`) === index && !this.#make(this.#ledger.get(name) ?? null, key, what);
    });
  }

  /**
   * Makes everything just as it's told, here where it may have come apart from that for lack of word: what
   * isn't told of goes.
   *
   * @param whole All that's so
   * @returns Whether it could. A door that's open here and nowhere else can't be closed again
   */
  settle(whole: readonly TLedgerNews[]): boolean {
    const told = new Set(whole.map(([name, key]) => `${name} ${key}`));
    const astray = [...this.#ledger].flatMap(([name, section]) => [...section.list()].flatMap(([key]) => (told.has(`${name} ${key}`) ? [] : [{ section, key }])));

    if (!astray.every(({ section, key }) => section.undoes(key))) {
      return false;
    }

    astray.forEach(({ section, key }) => section.drop(key));
    this.#early = [];
    this.take(whole);

    return true;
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
