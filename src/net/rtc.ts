import type { TLink, TLinkEars } from "./link";
import type { TIceServer } from "./rooms-protocol";



/**
 * How long two players may take to connect, and how long a connection that broke may take to come back, in
 * milliseconds. And how many bytes may wait to be sent before what's sent the quick way is left out, as it
 * would be old by the time it left.
 */
const RULES = { connect: 25_000, heal: 12_000, jam: 0x10000 } as const;

/**
 * Leaves the address a player is known by to the relay out of what's said about reaching them through it. Nothing needs
 * it to connect, and not every browser is sure to leave it out by itself.
 *
 * @param text What a browser says about how it may be reached
 * @returns The same, with the placeholders there are for it
 */
export function veiled(text: string): string {
  return text.replaceAll(/ raddr \S+ rport \d+/g, " raddr 0.0.0.0 rport 9");
}

/**
 * What it takes to connect to another player.
 */
export interface TRtcNeeds {
  /** What helps the two find a way to each other */
  readonly ice: readonly TIceServer[];
  /** Whether they're strangers, who never learn each other's addresses: everything goes through the relay */
  readonly strangers: boolean;
  /** Whether this end calls, and the other answers */
  readonly calls: boolean;
  /** Says something to the other end by the service, about how to connect */
  readonly signal: (data: unknown) => void;
  /** They're connected */
  readonly opened: () => void;
  /** They aren't, and won't be */
  readonly failed: () => void;
}

/**
 * What one end tells the other about how to connect: what it offers or answers, or a way it may be reached.
 */
interface TSignal {
  readonly offer?: RTCSessionDescriptionInit;
  readonly way?: RTCIceCandidateInit | null;
}

/**
 * A connection straight from one player's browser to another's. What's said quickly goes one way, where it's
 * dropped rather than sent again, and what's said for sure another, in order.
 */
export class RtcLink implements TLink {
  readonly #needs: TRtcNeeds;
  readonly #peer: RTCPeerConnection;
  readonly #quick: RTCDataChannel;
  readonly #sure: RTCDataChannel;
  #ears: TLinkEars | null = null;
  #held: { readonly way: "quick" | "sure"; readonly bytes: Uint8Array }[] = [];
  /** The ways the other end may be reached that came before what they go with */
  #ways: (RTCIceCandidateInit | null)[] = [];
  #doing: Promise<void> = Promise.resolve();
  #opened = false;
  #closed = false;
  #timer = 0;

  /**
   * Starts to connect.
   *
   * @param needs What it takes
   */
  constructor(needs: TRtcNeeds) {
    const { ice, strangers, calls } = needs;

    this.#needs = needs;
    this.#peer = new RTCPeerConnection({
      iceServers: ice.map(({ urls, ...server }) => ({ ...server, urls: typeof urls === "string" ? urls : [...urls] })),
      iceTransportPolicy: strangers ? "relay" : "all",
    });
    // Both ends set these up the same, so neither has to tell the other of them.
    this.#quick = this.#peer.createDataChannel("quick", { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    this.#sure = this.#peer.createDataChannel("sure", { negotiated: true, id: 1 });
    this.#wait(RULES.connect);

    for (const [way, channel] of [["quick", this.#quick], ["sure", this.#sure]] as const) {
      channel.binaryType = "arraybuffer";
      channel.addEventListener("open", () => this.#open());
      channel.addEventListener("close", () => this.close());
      channel.addEventListener("message", ({ data }) => data instanceof ArrayBuffer && this.#come(way, new Uint8Array(data)));
    }

    this.#peer.addEventListener("icecandidate", ({ candidate }) => this.#tell({ way: candidate?.toJSON() ?? null }));
    this.#peer.addEventListener("connectionstatechange", () => this.#changed());

    if (calls) {
      this.#do(async () => this.#call());
    }
  }

  /**
   * How many bytes still wait to be sent.
   *
   * @returns How many
   */
  get waiting(): number {
    return this.#quick.bufferedAmount + this.#sure.bufferedAmount;
  }

  /**
   * Gives up unless they're connected before long.
   *
   * @param time How long, in milliseconds
   */
  #wait(time: number): void {
    window.clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => this.close(), time);
  }

  /**
   * Does something about connecting once what's being done is, as each step needs the last.
   *
   * @param step What to do
   */
  #do(step: () => Promise<void>): void {
    this.#doing = this.#doing.then(step).catch((error: unknown) => {
      if (!this.#closed) {
        console.warn("A step toward another player went wrong.", error);
      }
    });
  }

  /**
   * Offers the other end a connection.
   *
   * @returns When it's on its way
   */
  async #call(): Promise<void> {
    await this.#peer.setLocalDescription();
    this.#tell({ offer: this.#peer.localDescription?.toJSON() });
  }

  /**
   * Tells the other end something about how to connect, and a stranger nothing of where this player is.
   *
   * @param said What
   */
  #tell(said: TSignal): void {
    const { signal, strangers } = this.#needs;

    if (!strangers) {
      signal(said);

      return;
    }

    const { offer, way } = said;

    signal({
      offer: offer?.sdp ? { ...offer, sdp: veiled(offer.sdp) } : offer,
      way: way?.candidate ? { ...way, candidate: veiled(way.candidate) } : way,
    } satisfies TSignal);
  }

  /**
   * Takes what the other end says about how to connect.
   *
   * @param data What it says
   */
  hear(data: unknown): void {
    if (typeof data !== "object" || data === null || this.#closed) {
      return;
    }

    const { offer, way } = data as TSignal;

    this.#do(async () => {
      if (offer) {
        await this.#peer.setRemoteDescription(offer);

        for (const early of this.#ways.splice(0)) {
          await this.#peer.addIceCandidate(early);
        }

        if (offer.type === "offer") {
          await this.#call();
        }
      }
      else if (way !== undefined) {
        if (this.#peer.remoteDescription) {
          await this.#peer.addIceCandidate(way);
        }
        else {
          this.#ways.push(way);
        }
      }
    });
  }

  /**
   * Heals a connection that broke, such as with a phone going from one network to another, or gives up on it.
   */
  #changed(): void {
    const { connectionState } = this.#peer;

    if (connectionState === "connected") {
      window.clearTimeout(this.#timer);
    }
    else if (connectionState === "disconnected" && this.#opened) {
      this.#wait(RULES.heal);
    }
    else if (connectionState === "failed") {
      if (!this.#opened) {
        this.close();
      }
      else if (this.#needs.calls) {
        this.#peer.restartIce();
        this.#do(async () => this.#call());
      }
    }
  }

  /**
   * Lets it be known that they're connected, once both ways are open.
   */
  #open(): void {
    if (!this.#opened && this.#quick.readyState === "open" && this.#sure.readyState === "open") {
      this.#opened = true;
      window.clearTimeout(this.#timer);
      this.#needs.opened();
    }
  }

  /**
   * Passes on what came, or keeps it until someone listens.
   *
   * @param way The way it came
   * @param bytes The message
   */
  #come(way: "quick" | "sure", bytes: Uint8Array): void {
    if (this.#ears) {
      this.#ears[way](bytes);
    }
    else {
      this.#held.push({ way, bytes });
    }
  }

  /**
   * Has someone listen to what comes.
   *
   * @param ears Who
   */
  listen(ears: TLinkEars): void {
    this.#ears = ears;
    this.#held.splice(0).forEach(({ way, bytes }) => ears[way](bytes));
  }

  /**
   * Sends something that may never come, or leaves it out with too much waiting.
   *
   * @param bytes The message
   */
  quick(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.#quick.readyState === "open" && this.#quick.bufferedAmount < RULES.jam) {
      this.#quick.send(bytes);
    }
  }

  /**
   * Sends something that comes for sure.
   *
   * @param bytes The message
   */
  sure(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.#sure.readyState === "open") {
      this.#sure.send(bytes);
    }
  }

  /**
   * Hangs up.
   */
  close(): void {
    if (this.#closed) {
      return;
    }

    this.#closed = true;
    window.clearTimeout(this.#timer);
    this.#peer.close();

    if (this.#opened) {
      this.#ears?.closed();
    }
    else {
      this.#needs.failed();
    }
  }
}
