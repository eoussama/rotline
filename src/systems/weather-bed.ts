import type { TWeatherSound } from "../content/weather";
import type { TRandom } from "../core/random";

import { SETTINGS } from "../settings";



/**
 * How long the looped noise under the rain and the fire is, in seconds: long enough that the ear
 * doesn't catch it coming round.
 */
const LOOP = 5;

/**
 * How many pops of a fire are in that loop.
 */
const POPS = 70;

/**
 * How long each sound takes to come and go, in seconds.
 */
const GLIDE = 1.2;

/**
 * How many times that long a sound takes to fade past hearing.
 */
const FADED = 6;

/**
 * One of the weather's sounds as it plays: its volume, and everything that makes it.
 */
interface TBedSound {
  readonly gain: GainNode;
  readonly sources: readonly AudioScheduledSourceNode[];
}

/**
 * Builds one of the weather's sounds, playing into a node until its sources are stopped.
 */
type TSoundBuilder = (into: GainNode) => readonly AudioScheduledSourceNode[];

/**
 * The weather's sounds under everything else, all made on the spot: rain, crickets, a crackling
 * fire and a hollow drone. Each is built as it's first heard, and put away once it has faded out.
 */
export class WeatherBed {
  readonly #context: AudioContext;
  readonly #output: AudioNode;
  readonly #random: TRandom;
  readonly #playing = new Map<TWeatherSound, TBedSound>();
  /** The recording of plain noise under the rain and the fire, made once */
  #hush: AudioBuffer | undefined;
  readonly #builders: Readonly<Record<TWeatherSound, TSoundBuilder>> = {
    rain: into => this.#rain(into),
    crickets: into => this.#crickets(into),
    crackle: into => this.#crackle(into),
    drone: into => this.#drone(into),
  };

  /**
   * Creates the bed, silent.
   *
   * @param context The audio context
   * @param output Where it plays
   * @param random The random generator
   */
  constructor(context: AudioContext, output: AudioNode, random: TRandom) {
    this.#context = context;
    this.#output = output;
    this.#random = random;
  }

  /**
   * Brings each sound to how loud a weather has it.
   *
   * @param sounds How loud each plays, from 0 to 1
   */
  play(sounds: Readonly<Record<TWeatherSound, number>>): void {
    const now = this.#context.currentTime;

    for (const [sound, level] of Object.entries(sounds) as [TWeatherSound, number][]) {
      if (level > 0) {
        this.#start(sound).gain.gain.setTargetAtTime(level * SETTINGS.audio.weather[sound], now, GLIDE);
      }
      else {
        this.#stop(sound, now);
      }
    }
  }

  /**
   * Gets a sound playing, building it unless it is already.
   *
   * @param sound The sound
   * @returns It
   */
  #start(sound: TWeatherSound): TBedSound {
    let playing = this.#playing.get(sound);

    if (!playing) {
      const gain = new GainNode(this.#context, { gain: 0 });

      gain.connect(this.#output);
      playing = { gain, sources: this.#builders[sound](gain) };
      this.#playing.set(sound, playing);
    }

    return playing;
  }

  /**
   * Fades a sound out and puts it away, if it's playing.
   *
   * @param sound The sound
   * @param now The time on the audio clock
   */
  #stop(sound: TWeatherSound, now: number): void {
    const playing = this.#playing.get(sound);

    if (!playing) {
      return;
    }

    const { gain, sources } = playing;

    this.#playing.delete(sound);
    gain.gain.setTargetAtTime(0, now, GLIDE);
    sources[0]?.addEventListener("ended", () => gain.disconnect());
    sources.forEach(source => source.stop(now + GLIDE * FADED));
  }

  /**
   * Makes a stereo recording up a sample at a time.
   *
   * @param next Makes each sample, from 0 through the loop
   * @returns The recording
   */
  #record(next: (index: number) => number): AudioBuffer {
    const { sampleRate } = this.#context;
    const buffer = this.#context.createBuffer(2, LOOP * sampleRate, sampleRate);

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);

      for (let index = 0; index < samples.length; index++) {
        samples[index] = next(index);
      }
    }

    return buffer;
  }

  /**
   * Loops a recording.
   *
   * @param buffer The recording
   * @returns The source, playing
   */
  #loop(buffer: AudioBuffer): AudioBufferSourceNode {
    const source = new AudioBufferSourceNode(this.#context, { buffer, loop: true });

    source.start();

    return source;
  }

  /**
   * Makes noise.
   *
   * @returns A sample, from -1 to 1
   */
  #noise(): number {
    return this.#random() * 2 - 1;
  }

  /**
   * Loops plain noise.
   *
   * @returns The source, playing
   */
  #hiss(): AudioBufferSourceNode {
    this.#hush ??= this.#record(() => this.#noise());

    return this.#loop(this.#hush);
  }

  /**
   * Rain: a hiss on the asphalt over a duller roar on the roofs, rising and falling.
   *
   * @param into Where it plays
   * @returns What makes it
   */
  #rain(into: GainNode): readonly AudioScheduledSourceNode[] {
    const noise = this.#hiss();
    const { gain: swell, sway } = this.#swaying(0.5, 0.16, 0.09);
    const hiss = new BiquadFilterNode(this.#context, { type: "highpass", frequency: 3200, Q: 0.4 });
    const roar = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 620, Q: 0.35 });

    noise.connect(hiss).connect(new GainNode(this.#context, { gain: 0.22 })).connect(into);
    noise.connect(roar).connect(swell).connect(into);

    return [noise, sway];
  }

  /**
   * A volume that rises and falls slowly on its own.
   *
   * @param level Its middle
   * @param depth How far either way it goes
   * @param rate How often, in hertz
   * @returns The volume, and what sways it
   */
  #swaying(level: number, depth: number, rate: number): { readonly gain: GainNode; readonly sway: OscillatorNode } {
    const gain = new GainNode(this.#context, { gain: level });
    const sway = new OscillatorNode(this.#context, { frequency: rate });

    sway.connect(new GainNode(this.#context, { gain: depth })).connect(gain.gain);
    sway.start();

    return { gain, sway };
  }

  /**
   * Crickets: two of them, off to either side, each chirping in bursts at its own pace.
   *
   * @param into Where they play
   * @returns What makes them
   */
  #crickets(into: GainNode): readonly AudioScheduledSourceNode[] {
    return [{ pitch: 4350, trill: 31, burst: 0.62, pan: -0.6 }, { pitch: 4720, trill: 27, burst: 0.47, pan: 0.5 }].flatMap(({ pitch, trill, burst, pan }) => {
      const voice = new OscillatorNode(this.#context, { frequency: pitch });
      // The wing's trill, let through only half the time.
      const { gain: trilled, sway } = this.#swaying(0.5, 0.5, trill);
      const bursts = new GainNode(this.#context, { gain: 0 });
      const pace = new OscillatorNode(this.#context, { type: "sine", frequency: burst });
      const gate = new WaveShaperNode(this.#context, { curve: new Float32Array([0, 0, 0, 0.6, 1]) });

      pace.connect(gate).connect(bursts.gain);
      voice.connect(trilled).connect(bursts).connect(new StereoPannerNode(this.#context, { pan })).connect(into);
      pace.start();
      voice.start();

      return [voice, sway, pace];
    });
  }

  /**
   * A fire somewhere near: a low rush, with pops and snaps over it.
   *
   * @param into Where it plays
   * @returns What makes it
   */
  #crackle(into: GainNode): readonly AudioScheduledSourceNode[] {
    const { sampleRate } = this.#context;
    // Each pop is a click that dies in a few milliseconds, at random through the loop.
    const pops = Array.from({ length: POPS }, () => ({ at: Math.floor(this.#random() * LOOP * sampleRate), loud: 0.2 + 0.8 * this.#random() ** 3, dies: 0.002 + 0.006 * this.#random() })).toSorted((a, b) => a.at - b.at);
    let next = 0;
    let level = 0;
    let fall = 0;

    const snaps = this.#loop(this.#record((index) => {
      // Each channel starts the loop over.
      if (index === 0) {
        next = 0;
        level = 0;
      }

      const pop = pops[next];

      if (pop && index >= pop.at) {
        level = pop.loud;
        fall = Math.exp(-1 / (pop.dies * sampleRate));
        next += 1;
      }

      level *= fall;

      return this.#noise() * level;
    }));
    const rush = this.#hiss();
    const { gain: swell, sway } = this.#swaying(0.35, 0.15, 0.23);

    snaps.connect(new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 2400, Q: 0.6 })).connect(new GainNode(this.#context, { gain: 1.4 })).connect(into);
    rush.connect(new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 260, Q: 0.5 })).connect(swell).connect(into);

    return [snaps, rush, sway];
  }

  /**
   * A hollow drone: low tones a little apart, beating against each other, breathing in and out.
   *
   * @param into Where it plays
   * @returns What makes it
   */
  #drone(into: GainNode): readonly AudioScheduledSourceNode[] {
    const { gain: breath, sway } = this.#swaying(0.6, 0.35, 0.06);
    const dull = new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 240, Q: 1.5 });

    const tones = ([[54, 0.5], [54.6, 0.5], [81.2, 0.25], [108.9, 0.12]] as const).map(([frequency, gain]) => {
      const tone = new OscillatorNode(this.#context, { type: "sawtooth", frequency });

      tone.connect(new GainNode(this.#context, { gain })).connect(dull);
      tone.start();

      return tone;
    });

    dull.connect(breath).connect(into);

    return [...tones, sway];
  }
}
