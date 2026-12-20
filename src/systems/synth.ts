import type { TRandom } from "../core/random";

import { SETTINGS } from "../settings";



/**
 * How a stinger sounds: the root of its chord, how hard its boom lands, how loud its grit is, how
 * bright it starts and how dull it rings out, and the chord itself: each note's ratio to the root,
 * its waveform and its loudness.
 */
const STING = {
  root: 110,
  boom: 0.8,
  grit: 0.3,
  bright: 3400,
  dull: 420,
  chord: [
    { ratio: 1, type: "sawtooth", level: 0.16 },
    { ratio: 1.5, type: "triangle", level: 0.22 },
    { ratio: 2, type: "square", level: 0.07 },
    { ratio: 3.01, type: "triangle", level: 0.1 },
  ],
} as const satisfies { readonly chord: readonly { readonly ratio: number; readonly type: OscillatorType; readonly level: number }[]; readonly [key: string]: unknown };

/**
 * The quietest a fade reaches before a voice stops, since exponential ramps can't reach zero.
 */
const FLOOR = 0.0001;

/**
 * An envelope: rises to a level, then dies away.
 */
interface TEnvelope {
  /** The loudest it gets */
  readonly level: number;
  /** Seconds to rise */
  readonly attack: number;
  /** Seconds to die away after */
  readonly decay: number;
}

/**
 * Makes the game's synthesized sounds, which samples can't give: the weight under heavy sounds,
 * stingers for big moments, the tick of a hit and the crunch of a kill, the sweep of time slowing,
 * a heartbeat, and the ring in the ears after a blast close by. Each voice builds its own nodes and
 * lets them go once it has played.
 */
export class Synth {
  readonly #context: AudioContext;
  /** Where voices play: the effects, before they're squeezed and muffled */
  readonly #output: AudioNode;
  /** Where voices that must stay clear play, past the muffling, such as the ring in the ears */
  readonly #clear: AudioNode;
  readonly #random: TRandom;
  /** Noise for grit, crunches and sweeps, made on first use */
  #noise: AudioBuffer | undefined;
  /** The curve that drives gritty voices into distortion, made on first use */
  #drive: Float32Array<ArrayBuffer> | undefined;

  /**
   * Creates the synth.
   *
   * @param context The audio context
   * @param output Where voices play
   * @param clear Where voices that must stay clear play
   * @param random The random generator for noise
   */
  constructor(context: AudioContext, output: AudioNode, clear: AudioNode, random: TRandom) {
    this.#context = context;
    this.#output = output;
    this.#clear = clear;
    this.#random = random;
  }

  /**
   * Hits a low thump under a heavy sound: a sine that drops in pitch and dies fast, felt more
   * than heard.
   *
   * @param strength How hard, from 0 to 1
   * @param shape The pitch it drops from and to, in hertz, and its length
   * @param shape.from The pitch it starts at
   * @param shape.to The pitch it drops to
   * @param shape.seconds How long it lasts
   * @param delay Seconds from now it lands
   */
  thump(strength: number, shape: { readonly from: number; readonly to: number; readonly seconds: number } = SETTINGS.audio.thump, delay = 0): void {
    const now = this.#context.currentTime + delay;
    const oscillator = new OscillatorNode(this.#context, { frequency: shape.from });

    // Ramps need a starting point to ramp from, or some browsers jump straight to the end.
    oscillator.frequency.setValueAtTime(shape.from, now);
    oscillator.frequency.exponentialRampToValueAtTime(shape.to, now + shape.seconds);
    this.#voice(oscillator, { level: strength, attack: 0.005, decay: shape.seconds }, now);
  }

  /**
   * A deep boom under a big moment: a sub that sinks for a long while, under a low rumble.
   *
   * @param strength How hard, from 0 to 1
   */
  boom(strength: number): void {
    const { from, to, seconds, rumble } = SETTINGS.audio.synth.boom;
    const now = this.#context.currentTime;

    this.thump(strength, { from, to, seconds });

    const noise = this.#noiseSource(0.5);
    const low = new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 160, Q: 0.7 });

    this.#voice(noise, { level: strength * rumble, attack: 0.01, decay: seconds }, now, low);
  }

  /**
   * The tick of a hit landing: a crisp click with a little ring to it, rising with the combo.
   *
   * @param pitch How high it rings, as a share of its own pitch
   */
  tick(pitch: number): void {
    const { level, tone } = SETTINGS.audio.synth.tick;
    const now = this.#context.currentTime;
    const click = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 4600, Q: 2.5 });
    const ring = new OscillatorNode(this.#context, { type: "triangle", frequency: tone * pitch });

    this.#voice(this.#noiseSource(1), { level, attack: 0.001, decay: 0.018 }, now, click);
    ring.frequency.setValueAtTime(tone * pitch, now);
    ring.frequency.exponentialRampToValueAtTime(tone * pitch * 0.7, now + 0.04);
    this.#voice(ring, { level: level * 0.45, attack: 0.001, decay: 0.04 }, now);
  }

  /**
   * The crunch of a kill: a wet, meaty burst with a thump under it, and a bright ping on top that
   * rises with the combo, so a streak of kills rings out higher and higher.
   *
   * @param weight How heavy the kill, from 0 to 1: heavier crunches harder
   * @param pitch How high its ping rings, as a share of its own pitch
   */
  crunch(weight: number, pitch: number): void {
    const { level, ping, thump } = SETTINGS.audio.synth.crunch;
    const now = this.#context.currentTime;
    const body = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 700 + this.#random() * 300, Q: 0.9 });
    const tone = new OscillatorNode(this.#context, { type: "sine", frequency: ping * pitch });

    this.#voice(this.#noiseSource(0.8 + this.#random() * 0.3), { level: level * (0.6 + 0.4 * weight), attack: 0.002, decay: 0.07 + 0.07 * weight }, now, body);
    this.thump(thump * (0.5 + 0.5 * weight), { from: 150, to: 48, seconds: 0.12 + 0.06 * weight });
    tone.frequency.setValueAtTime(ping * pitch, now);
    this.#voice(tone, { level: level * 0.22, attack: 0.002, decay: 0.09 }, now);
  }

  /**
   * The sweep of time slowing or picking up again: air rushing down as the world slows, or up as
   * it comes back.
   *
   * @param rising Whether time is picking up, rather than slowing
   * @param seconds How long the sweep lasts
   * @param strength How loud, from 0 to 1
   */
  whoosh(rising: boolean, seconds: number, strength: number): void {
    const { level, low, high } = SETTINGS.audio.synth.whoosh;
    const now = this.#context.currentTime;
    const band = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: rising ? low : high, Q: 1.6 });
    const source = this.#noiseSource(1);

    source.loop = true;
    band.frequency.setValueAtTime(rising ? low : high, now);
    band.frequency.exponentialRampToValueAtTime(rising ? high : low, now + seconds);
    // A sweep swells through its middle rather than striking at its start.
    this.#voice(source, { level: level * strength, attack: seconds * 0.45, decay: seconds * 0.55 }, now, band);
  }

  /**
   * One beat of the heart: the first of a pair lands harder and lower than the second.
   *
   * @param second Whether it's the second of the pair
   * @param strength How hard, from 0 to 1
   */
  heartbeat(second: boolean, strength: number): void {
    const { level, pitch } = SETTINGS.audio.synth.heartbeat;
    const from = second ? pitch * 0.85 : pitch;

    this.thump(strength * level * (second ? 0.7 : 1), { from, to: from * 0.55, seconds: 0.14 });
  }

  /**
   * The ring in the ears after a blast close by: a thin, high whine that fades slowly, past the
   * muffle that dulls everything else.
   *
   * @param strength How loud, from 0 to 1
   */
  ring(strength: number): void {
    const { level, pitch, seconds } = SETTINGS.audio.synth.ring;
    const now = this.#context.currentTime;

    // Two tones a little apart beat against each other, as a real ringing wavers.
    for (const ratio of [1, 1.035]) {
      const tone = new OscillatorNode(this.#context, { type: "sine", frequency: pitch * ratio });

      this.#voice(tone, { level: level * strength * 0.5, attack: 0.05, decay: seconds }, now, null, this.#clear);
    }
  }

  /**
   * One hit of a war drum: a deep skin that drops in pitch and booms, with the slap of the stick
   * on top.
   *
   * @param strength How hard, from 0 to 1
   * @param delay Seconds from now it lands
   */
  drum(strength: number, delay = 0): void {
    const { from, to, seconds, slap } = SETTINGS.audio.synth.drum;
    const at = this.#context.currentTime + delay;
    const skin = new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 900, Q: 0.8 });

    this.thump(strength, { from, to, seconds }, delay);
    this.#voice(this.#noiseSource(0.6), { level: strength * slap, attack: 0.002, decay: 0.09 }, at, skin);
  }

  /**
   * The drums that beat a round in: two hits, then two more on top of each other, harder, as the
   * horde comes.
   */
  warDrums(): void {
    for (const { at, strength } of SETTINGS.audio.synth.warDrums) {
      this.drum(strength, at);
    }
  }

  /**
   * The hit under a call for a big burst of kills or a long streak: a power chord on gritty saws,
   * struck steel ringing over it, a crack of noise and a sub that drops away, all pitched up a step
   * for every step of the moment.
   *
   * @param step How big the moment is: each step pitches it up a whole tone
   */
  hype(step: number): void {
    const { root, level, ring, clang } = SETTINGS.audio.synth.hype;
    const context = this.#context;
    const now = context.currentTime;
    const pitch = root * 2 ** ((step * 2) / 12);
    const drive = new WaveShaperNode(context, { curve: this.#curve(), oversample: "2x" });
    const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: 4200, Q: 1.2 });
    const gain = new GainNode(context, { gain: 0 });
    const end = now + ring;

    // The chord darkens as it rings, like a guitar stab through a cranked amp.
    tone.frequency.setValueAtTime(4200, now);
    tone.frequency.exponentialRampToValueAtTime(500, end);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(FLOOR, end);
    drive.connect(tone).connect(gain).connect(this.#output);

    const notes = [1, 1.5, 2].flatMap(ratio => [-9, 9].map(cents => new OscillatorNode(context, { type: "sawtooth", frequency: pitch * ratio, detune: cents })));

    notes.at(-1)?.addEventListener("ended", () => gain.disconnect());

    for (const note of notes) {
      note.connect(drive);
      note.start(now);
      note.stop(end + 0.02);
    }

    // Struck steel: partials that don't line up as a chord's would, the higher dying sooner.
    for (const [ratio, share] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]] as const) {
      this.#voice(new OscillatorNode(context, { frequency: pitch * 4 * ratio }), { level: clang * share, attack: 0.002, decay: ring * 1.2 / Math.sqrt(ratio) }, now);
    }

    this.#voice(this.#noiseSource(1.3), { level: level * 1.4, attack: 0.001, decay: 0.12 }, now, new BiquadFilterNode(context, { type: "highpass", frequency: 1800 }));
    this.boom(0.55);
  }

  /**
   * The chime of healing: two soft bells rising a fifth, a shimmer over them, and for a syringe the
   * hiss of its plunger going in.
   *
   * @param strength How full, from 0 to 1: a medkit rings out more than a syringe
   * @param hiss Whether the plunger hisses
   */
  heal(strength: number, hiss: boolean): void {
    const { level, root } = SETTINGS.audio.synth.heal;
    const now = this.#context.currentTime;

    for (const [ratio, delay] of [[1, 0], [1.5, 0.08]] as const) {
      const bell = new OscillatorNode(this.#context, { type: "sine", frequency: root * ratio });

      this.#voice(bell, { level: level * strength, attack: 0.012, decay: 0.55 + 0.3 * strength }, now + delay);
    }

    this.#voice(this.#noiseSource(1.8), { level: level * 0.25 * strength, attack: 0.05, decay: 0.3 }, now, new BiquadFilterNode(this.#context, { type: "highpass", frequency: 6000 }));

    if (hiss) {
      this.#voice(this.#noiseSource(1.2), { level: level * 0.6, attack: 0.02, decay: 0.16 }, now, new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 5200, Q: 1.2 }));
    }
  }

  /**
   * Plays an electric crackle, such as a hit arcing on: a short burst of bright grit.
   */
  zap(): void {
    const now = this.#context.currentTime;
    const crackle = this.#noiseSource(1.6);
    const band = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 3200, Q: 1.4 });

    this.#voice(crackle, { level: 0.35, attack: 0.001, decay: 0.09 }, now, band);
  }

  /**
   * Plays a stinger for a big moment: a sub boom, a burst of grit, and a struck metal chord that
   * rings out as its brightness fades, pitched up a step for each step of the moment, or bending
   * down for a fall.
   *
   * @param step How big the moment is: each step pitches it up a minor third
   * @param fall Whether the chord bends down instead, such as when the run is lost
   */
  sting(step: number, fall = false): void {
    const context = this.#context;
    const now = context.currentTime;
    const ring = fall ? 1.8 : 1.1;
    const root = STING.root * 2 ** ((step * 3) / 12);

    this.thump(STING.boom);

    for (const { ratio, type, level } of STING.chord) {
      const oscillator = new OscillatorNode(context, { type, frequency: root * ratio });
      const filter = new BiquadFilterNode(context, { type: "lowpass", frequency: STING.bright, Q: 2 });

      if (fall) {
        oscillator.frequency.setValueAtTime(root * ratio, now);
        oscillator.frequency.exponentialRampToValueAtTime(root * ratio * 0.5, now + ring);
      }

      filter.frequency.setValueAtTime(STING.bright, now);
      filter.frequency.exponentialRampToValueAtTime(STING.dull, now + ring);
      this.#voice(oscillator, { level, attack: 0.008, decay: ring }, now, filter);
    }

    const grit = new BiquadFilterNode(context, { type: "highpass", frequency: 1400 });

    this.#voice(this.#noiseSource(1), { level: STING.grit, attack: 0.001, decay: 0.22 }, now, grit);
  }

  /**
   * Plays a source once through an envelope, and an optional filter, then lets its nodes go.
   *
   * @param source What sounds
   * @param envelope How it rises and dies away
   * @param now The time now, in seconds
   * @param filter A filter it passes through first, if any
   * @param output Where it plays, the effects unless given
   */
  #voice(source: AudioScheduledSourceNode, envelope: TEnvelope, now: number, filter: BiquadFilterNode | null = null, output: AudioNode = this.#output): void {
    const gain = new GainNode(this.#context, { gain: 0 });
    const end = now + envelope.attack + envelope.decay;

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(Math.max(envelope.level, FLOOR), now + envelope.attack);
    gain.gain.exponentialRampToValueAtTime(FLOOR, end);
    (filter ? source.connect(filter) : source).connect(gain).connect(output);
    source.addEventListener("ended", () => gain.disconnect());
    source.start(now);
    source.stop(end + 0.02);
  }

  /**
   * Gets the curve that drives a voice into warm distortion, made the first time it's needed.
   *
   * @returns The curve
   */
  #curve(): Float32Array<ArrayBuffer> {
    if (!this.#drive) {
      const samples = 1024;
      const curve = new Float32Array(samples);

      for (let index = 0; index < samples; index++) {
        const x = (index / (samples - 1)) * 2 - 1;

        curve[index] = Math.tanh(x * 4) / Math.tanh(4);
      }

      this.#drive = curve;
    }

    return this.#drive;
  }

  /**
   * A source of noise, played at a rate: faster is brighter.
   *
   * @param rate How fast it plays
   * @returns The source
   */
  #noiseSource(rate: number): AudioBufferSourceNode {
    return new AudioBufferSourceNode(this.#context, { buffer: this.#grit(), playbackRate: rate });
  }

  /**
   * Gets half a second of white noise, made the first time it's needed.
   *
   * @returns The noise
   */
  #grit(): AudioBuffer {
    if (!this.#noise) {
      const noise = this.#context.createBuffer(1, Math.round(this.#context.sampleRate * 0.5), this.#context.sampleRate);
      const samples = noise.getChannelData(0);

      for (let index = 0; index < samples.length; index++) {
        samples[index] = this.#random() * 2 - 1;
      }

      this.#noise = noise;
    }

    return this.#noise;
  }
}
