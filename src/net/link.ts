/**
 * What a connection tells whoever holds it.
 */
export interface TLinkEars {
  /** Bytes came, on the quick way, where some never come and others come late, or on the sure one, where all come in turn */
  readonly quick: (bytes: Uint8Array) => void;
  readonly sure: (bytes: Uint8Array) => void;
  /** It's gone for good */
  readonly closed: () => void;
}

/**
 * A connection to one other player, whatever it runs over. Everything about playing together goes through these,
 * so what they run over can change without the rest knowing.
 */
export interface TLink {
  /** Says who listens, and hands them whatever came before */
  readonly listen: (ears: TLinkEars) => void;
  /** Sends bytes the quick way: at most about 1,100 at once, which may never come */
  readonly quick: (bytes: Uint8Array<ArrayBuffer>) => void;
  /** Sends bytes the sure way: they come, whole and in turn */
  readonly sure: (bytes: Uint8Array<ArrayBuffer>) => void;
  /** Bytes still waiting to be sent the sure way, of which too many mean it can't keep up */
  readonly waiting: number;
  readonly close: () => void;
}
