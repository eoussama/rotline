/**
 * What tells one thing in a section of the ledger from the others.
 */
export type TLedgerKey = number | string;

/**
 * One thing in a section: which it is, what's true of it, and what changes by itself all the time, such as how
 * long it has left, which goes along whenever the rest changes but never has it sent by itself.
 */
export type TLedgerEntry<TWhat = unknown, TWhen = unknown> = readonly [key: TLedgerKey, what: TWhat, when?: TWhen];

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
  /** Tells whether one thing that's so here can be undone, should it turn out not to be so anywhere else */
  readonly undoes: (key: TLedgerKey) => boolean;
}

/**
 * The sections of a ledger, by name. They're made so in this order, so what others lean on comes first.
 */
export type TLedger = ReadonlyMap<string, TLedgerSection>;

/**
 * How a section whose things all look alike lists them, makes one so and takes one away.
 */
export interface TSectionSpec<TWhat, TWhen> {
  readonly list: () => Iterable<TLedgerEntry<TWhat, TWhen>>;
  readonly put: (key: TLedgerKey, what: TWhat, when: TWhen) => boolean;
  readonly drop?: (key: TLedgerKey) => void;
  /** Tells whether one thing can be undone, where that isn't simply whether it can be taken away */
  readonly undoes?: (key: TLedgerKey) => boolean;
}

/**
 * Makes a section whose things all look alike, from what lists them and makes them so. What comes in was written
 * by the same section on another device, so it's taken to look like what this one lists.
 *
 * @param spec How it lists them, makes one so and takes one away
 * @returns The section
 */
export function ledgerSection<TWhat, TWhen = null>(spec: TSectionSpec<TWhat, TWhen>): TLedgerSection {
  return {
    list: spec.list,
    put: (key, what, when) => spec.put(key, what as TWhat, when as TWhen),
    drop: key => spec.drop?.(key),
    undoes: key => spec.undoes?.(key) ?? spec.drop !== undefined,
  };
}

/**
 * Checks whether two plain values are the same, however deep.
 *
 * @param a One
 * @param b The other
 * @returns Whether they are
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }

  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return Number.isNaN(a) && Number.isNaN(b);
  }

  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  }

  const [ours, theirs] = [a, b] as Readonly<Record<string, unknown>>[];
  const names = Object.keys(a);

  return names.length === Object.keys(b).length && names.every(name => sameValue(ours?.[name], theirs?.[name]));
}
