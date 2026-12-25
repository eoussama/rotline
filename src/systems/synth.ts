import type { TRandom } from "../core/random";

import { SETTINGS } from "../settings";



/**
 * How a dark moment's stab sounds: its lowest note, in hertz, and the notes over it, as ratios to it
 * and how loud each is; how hard the drum under it lands; how bright it opens; and how long it rings,
 * and rings as it falls.
 */
const STAB = {
  root: 73.4,
  notes: [{ ratio: 1, level: 0.2 }, { ratio: 1.5, level: 0.13 }, { ratio: 2, level: 0.1 }, { ratio: 2.4, level: 0.07 }],
  drum: 0.75,
  bright: 1100,
  seconds: 1.3,
  falling: 2,
} as const;

/**
 * How good news sounds: three muted notes climbing to an open chord over a soft drum. The scale its
 * lowest note climbs as the news gets bigger, in semitones over its root, in hertz; the notes, as
 * ratios to the lowest, each a beat after the last; how loud they are and how bright they open; and how
 * long the last rings.
 */
const CHEER = {
  root: 146.8,
  scale: [0, 3, 5, 7, 10, 12, 15],
  notes: [1, 1.5, 2],
  beat: 0.09,
  level: 0.2,
  drum: 0.45,
  bright: 3200,
  seconds: 1.9,
} as const;

/**
 * How a run's start sounds: air rushing in under a swell for a moment, then a deep hit under a wide
 * chord, and two notes lifting over it a little later; and how loud, bright and long
 * they are. Notes and brightness are in hertz, times in seconds.
 */
const DEPLOY = {
  land: 0.44,
  swell: 73.4,
  chord: [73.4, 110, 146.8, 220],
  lift: [220, 293.7],
  liftAfter: 0.3,
  level: 0.2,
  bright: 2400,
  seconds: 2.8,
} as const;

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
 * Something that hums on until it's hushed: its tones, and how loud it is.
 */
interface THum {
  readonly tones: readonly OscillatorNode[];
  readonly gain: GainNode;
}

/**
 * An engine that runs on until it's hushed: the beat of its strokes and how bright it sounds, too.
 */
interface TEngine extends THum {
  readonly beat: OscillatorNode;
  readonly tone: BiquadFilterNode;
}

/**
 * What rushes on until it's hushed, such as water: its noises, and how loud it is.
 */
interface TRush {
  readonly tones: readonly AudioBufferSourceNode[];
  readonly gain: GainNode;
}

/**
 * The engines that can run at once: the boat's, that of the car the player is in, and the loudest of the others'.
 */
export type TEngineId = "boat" | "own" | "near";

/**
 * How an engine runs: how loud it is from here, from 0 to 1, how hard it runs, from 0, still, to 1, and how high it
 * sounds next to others of its kind.
 */
export interface TEngineRun {
  readonly loud: number;
  readonly power: number;
  readonly note?: number;
}

/**
 * A motor's tones, each by how its pitch compares to the first's: a rough one, one an octave up, and
 * a slow beat that chops them.
 */
const PISTONS = [{ type: "sawtooth", ratio: 1 }, { type: "square", ratio: 2.02 }, { type: "triangle", ratio: 0.25 }] as const;

/**
 * A brass note's tones: two saws a hair apart, in cents, and a rounder one that carries it, each as a
 * share of the note's loudness.
 */
const REEDS = [{ type: "sawtooth", detune: -7, share: 0.5 }, { type: "sawtooth", detune: 7, share: 0.5 }, { type: "triangle", detune: 0, share: 1 }] as const;

/**
 * How much of a brass note echoes off the street, from 0 to 1.
 */
const HALL_ECHO = 0.55;

/**
 * Makes the game's synthesized sounds, which samples can't give: the weight under heavy sounds, the
 * run's start, warm chords for good news and dark ones for bad, the tick of a hit and the crunch of a kill, the sweep of time slowing,
 * a heartbeat, and the ring in the ears after a blast close by. Each voice builds its own nodes and
 * lets them go once it has played.
 */
export class Synth {
  readonly #context: AudioContext;
  /** Where voices play: the effects, before they're squeezed and muffled */
  readonly #output: AudioNode;
  /** Where voices that must stay clear play, past the muffling, such as the ring in the ears */
  readonly #clear: AudioNode;
  /** Where voices with the street's echo behind them play */
  readonly #hall: GainNode;
  readonly #random: TRandom;
  /** Noise for grit, crunches and sweeps, made on first use */
  #noise: AudioBuffer | undefined;
  /** The curve that drives gritty voices into distortion, made on first use */
  #drive: Float32Array<ArrayBuffer> | undefined;
  /** A spinning gun's whir, for as long as its barrels turn */
  #whir: THum | undefined;
  /** The engines, each for as long as it runs */
  readonly #engines = new Map<TEngineId, TEngine>();
  /** The water of a burst hydrant, for as long as it shoots out, and the tires of cars, for as long as they slide */
  readonly #rushes = new Map<"gush" | "squeal", TRush>();
  /** The chainsaw's motor, for as long as it runs */
  #motor: (THum & { cutting: boolean | null }) | undefined;
  /** When it last zapped, on the audio clock */
  #zapped = -Infinity;

  /**
   * Creates the synth.
   *
   * @param context The audio context
   * @param output Where voices play
   * @param clear Where voices that must stay clear play
   * @param echo The street's echo
   * @param random The random generator for noise
   */
  constructor(context: AudioContext, output: AudioNode, clear: AudioNode, echo: AudioNode, random: TRandom) {
    this.#context = context;
    this.#output = output;
    this.#clear = clear;
    this.#hall = new GainNode(context);
    this.#hall.connect(output);
    this.#hall.connect(new GainNode(context, { gain: HALL_ECHO })).connect(echo);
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
   * The weight under a gun's recording: a punch in the chest, the air it throws, and a sharp crack
   * ahead of them, so a heavy gun is felt as much as heard.
   *
   * @param weight How heavy the gun is, from 0 to 1
   */
  gunshot(weight: number): void {
    const { level, from, to, body, crack } = SETTINGS.audio.synth.gunshot;
    const now = this.#context.currentTime;
    const air = new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 1500, Q: 0.6 });
    const snap = new BiquadFilterNode(this.#context, { type: "highpass", frequency: 4200, Q: 0.7 });

    air.frequency.setValueAtTime(1500 - 600 * weight, now);
    air.frequency.exponentialRampToValueAtTime(180, now + 0.1 + 0.12 * weight);
    this.thump(level * weight, { from, to, seconds: 0.07 + 0.1 * weight });
    this.#voice(this.#noiseSource(0.55 + this.#random() * 0.1), { level: level * body * weight, attack: 0.002, decay: 0.08 + 0.14 * weight }, now, air);
    this.#voice(this.#noiseSource(1.4), { level: level * crack * (0.4 + 0.6 * weight), attack: 0.001, decay: 0.022 }, now, snap);
  }

  /**
   * A critical hit: two glassy bells struck together, bright over the fight.
   */
  crit(): void {
    const { level, pitch } = SETTINGS.audio.synth.crit;
    const now = this.#context.currentTime;

    for (const [ratio, share] of [[1, 1], [1.5, 0.6], [2.76, 0.3]] as const) {
      this.#voice(new OscillatorNode(this.#context, { type: "sine", frequency: pitch * ratio }), { level: level * share, attack: 0.001, decay: 0.16 / ratio }, now);
    }

    this.#voice(this.#noiseSource(1.7), { level: level * 0.9, attack: 0.001, decay: 0.025 }, now, new BiquadFilterNode(this.#context, { type: "highpass", frequency: 5200 }));
  }

  /**
   * A shot ringing off armor, or a blow off a hydrant: struck steel, dull and short.
   *
   * @param loud How loud it is from here, from 0 to 1
   */
  clang(loud = 1): void {
    const { level, pitch } = SETTINGS.audio.synth.crit;
    const now = this.#context.currentTime;

    for (const [ratio, share] of [[0.27, 1], [0.43, 0.7], [0.81, 0.5]] as const) {
      this.#voice(new OscillatorNode(this.#context, { type: "triangle", frequency: pitch * ratio * (0.97 + this.#random() * 0.06) }), { level: level * 0.7 * share * loud, attack: 0.001, decay: 0.09 }, now);
    }
  }

  /**
   * Runs a chainsaw's motor, or stops it: it sputters while it idles, and screams as it cuts.
   *
   * @param running Whether it runs
   * @param cutting Whether its teeth are in something
   */
  motor(running: boolean, cutting: boolean): void {
    const { level, idle, cutting: high } = SETTINGS.audio.synth.motor;
    const now = this.#context.currentTime;

    if (!running) {
      this.#hush(this.#motor, 0.05, 0.35);
      this.#motor = undefined;

      return;
    }

    this.#motor ??= { ...this.#startMotor(now), cutting: null };

    // It only changes its tune as it starts or stops cutting.
    if (this.#motor.cutting === cutting) {
      return;
    }

    const pitch = cutting ? high : idle;

    this.#motor.cutting = cutting;
    this.#motor.gain.gain.setTargetAtTime(level * (cutting ? 1.25 : 1), now, 0.04);
    this.#motor.tones.forEach((piston, index) => piston.frequency.setTargetAtTime(pitch * (PISTONS[index]?.ratio ?? 1), now, 0.05));
  }

  /**
   * Whirs as a spinning gun's barrels turn, higher and louder the faster they go, and dies away as they
   * stop.
   *
   * @param speed How fast they turn, from 0, still, to 1
   */
  whir(speed: number): void {
    const { level, from, to } = SETTINGS.audio.synth.whir;
    const context = this.#context;
    const now = context.currentTime;

    if (speed <= 0) {
      this.#hush(this.#whir, 0.05, 0.35);
      this.#whir = undefined;

      return;
    }

    if (!this.#whir) {
      const gain = new GainNode(context, { gain: 0 });
      const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: 1500, Q: 0.8 });
      const tones = ([["sawtooth", 0], ["triangle", 1200]] as const).map(([type, detune]) => new OscillatorNode(context, { type, frequency: from, detune }));

      tones.forEach(source => source.connect(tone));
      tone.connect(gain).connect(this.#output);
      tones[0]?.addEventListener("ended", () => gain.disconnect());
      tones.forEach(source => source.start(now));
      this.#whir = { tones, gain };
    }

    this.#whir.gain.gain.setTargetAtTime(level * (0.3 + 0.7 * speed), now, 0.04);
    this.#whir.tones.forEach(source => source.frequency.setTargetAtTime(from + (to - from) * speed, now, 0.04));
  }

  /**
   * Has an engine run, faster and brighter the harder it does: a boat's old diesel, which chugs along, or a car's. Or
   * has it fall silent.
   *
   * @param id Whose engine
   * @param kind What kind
   * @param run How it runs, or `null` for not at all
   */
  engine(id: TEngineId, kind: keyof typeof SETTINGS.audio.synth.engines, run: TEngineRun | null): void {
    const { level, pitch, beat, tone: open, lag } = SETTINGS.audio.synth.engines[kind];
    const { loud, power, note = 1 } = run ?? { loud: 0, power: 0 };
    const context = this.#context;
    const now = context.currentTime;
    let engine = this.#engines.get(id);

    if (power <= 0 || loud <= 0) {
      this.#hush(engine && { tones: [...engine.tones, engine.beat], gain: engine.gain }, 0.15, 0.9);
      this.#engines.delete(id);

      return;
    }

    const at = ([from, to]: readonly [number, number]): number => (from + (to - from) * power) * note;

    if (!engine) {
      const gain = new GainNode(context, { gain: 0 });
      const chop = new GainNode(context, { gain: 0.45 });
      const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: at(open), Q: 1.1 });
      const tones = ([["sawtooth", 0], ["triangle", -1190]] as const).map(([type, detune]) => new OscillatorNode(context, { type, frequency: at(pitch), detune }));
      const strokes = new OscillatorNode(context, { type: "sawtooth", frequency: at(beat) });

      tones.forEach(source => source.connect(chop));
      // Each stroke of its cylinders swells and drops.
      strokes.connect(new GainNode(context, { gain: 0.45 })).connect(chop.gain);
      chop.connect(tone).connect(gain).connect(this.#output);
      strokes.addEventListener("ended", () => gain.disconnect());
      [...tones, strokes].forEach(source => source.start(now));
      engine = { tones, beat: strokes, tone, gain };
      this.#engines.set(id, engine);
    }

    engine.gain.gain.setTargetAtTime(level * loud * (0.6 + 0.4 * power), now, 0.12);
    engine.tone.frequency.setTargetAtTime(at(open), now, lag);
    engine.beat.frequency.setTargetAtTime(at(beat), now, lag);
    engine.tones.forEach(source => source.frequency.setTargetAtTime(at(pitch), now, lag));
  }

  /**
   * Rushes on as water under pressure does, or falls silent.
   *
   * @param loud How loud it is from here, from 0 to 1
   */
  gush(loud: number): void {
    const { level, rush, splash } = SETTINGS.audio.synth.gush;

    // The rush up the pipe, and the splash of what comes down, each looping out of step with the other.
    this.#rush("gush", loud * level, [[rush, 0.7, 0.9, 0.43], [splash, 0.5, 0.35, 0.79]], 0.25, 0.12);
  }

  /**
   * Squeals as tires do as they slide over the street, or falls silent.
   *
   * @param loud How loud it is from here, from 0 to 1
   */
  squeal(loud: number): void {
    const { level, low, high, scrub } = SETTINGS.audio.synth.squeal;

    // Two narrow bands of rubber singing, over the scrub of it on the ground.
    this.#rush("squeal", loud * level, [[low, 14, 1, 0.83], [high, 18, 0.6, 1.07], [scrub, 0.8, 0.22, 0.57]], 0.05, 0.04);
  }

  /**
   * Has something rush on, or fall silent.
   *
   * @param id What
   * @param loud How loud
   * @param bands The bands of noise it's made of: where each is, in hertz, how narrow, how loud next to the others, and how fast it loops
   * @param fade How quickly it fades once it's over, in seconds
   * @param lag How quickly it gets louder and quieter as it goes, in seconds
   */
  #rush(id: "gush" | "squeal", loud: number, bands: readonly (readonly [frequency: number, Q: number, share: number, rate: number])[], fade: number, lag: number): void {
    const context = this.#context;
    const now = context.currentTime;
    let voice = this.#rushes.get(id);

    if (loud <= 0) {
      this.#hush(voice, fade, fade * 6);
      this.#rushes.delete(id);

      return;
    }

    if (!voice) {
      const gain = new GainNode(context, { gain: 0 });
      const tones = bands.map(([frequency, Q, share, rate]) => {
        const source = this.#noiseSource(rate);

        source.loop = true;
        source.connect(new BiquadFilterNode(context, { type: "bandpass", frequency, Q })).connect(new GainNode(context, { gain: share })).connect(gain);
        source.start(now);

        return source;
      });

      gain.connect(this.#output);
      tones[0]?.addEventListener("ended", () => gain.disconnect());
      voice = { tones, gain };
      this.#rushes.set(id, voice);
    }

    voice.gain.gain.setTargetAtTime(loud, now, lag);
  }

  /**
   * Lets something that hums on die away.
   *
   * @param voice Its tones and how loud it is, if it's running
   * @param fade How quickly it fades, in seconds
   * @param after When its tones stop, once they can't be heard, in seconds
   */
  #hush(voice: { readonly tones: readonly AudioScheduledSourceNode[]; readonly gain: GainNode } | undefined, fade: number, after: number): void {
    const now = this.#context.currentTime;

    voice?.gain.gain.setTargetAtTime(0, now, fade);
    voice?.tones.forEach(tone => tone.stop(now + after));
  }

  /**
   * Starts a motor: two rough tones and a slow beat that chops them, driven hard.
   *
   * @param now When, on the audio clock
   * @returns Its tones, the beat last, and how loud it is
   */
  #startMotor(now: number): THum {
    const context = this.#context;
    const { idle } = SETTINGS.audio.synth.motor;
    const gain = new GainNode(context, { gain: 0 });
    const chop = new GainNode(context, { gain: 0.65 });
    const drive = new WaveShaperNode(context, { curve: this.#curve() });
    const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: 1900, Q: 1.4 });
    const pistons = PISTONS.map(({ type, ratio }) => new OscillatorNode(context, { type, frequency: idle * ratio }));
    const [low, high, beat] = pistons;

    low?.connect(chop);
    high?.connect(new GainNode(context, { gain: 0.35 })).connect(chop);
    beat?.connect(new GainNode(context, { gain: 0.35 })).connect(chop.gain);
    chop.connect(drive).connect(tone).connect(gain).connect(this.#output);
    low?.addEventListener("ended", () => gain.disconnect());
    pistons.forEach(piston => piston.start(now));

    return { tones: pistons, gain };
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
   * The hit under a call for a big burst of kills or a long streak: a power chord on gritty saws, a
   * slap and a sub that drops away, all pitched up a step for every step of the moment.
   *
   * @param step How big the moment is: each step pitches it up a whole tone
   */
  hype(step: number): void {
    const { root, level, ring } = SETTINGS.audio.synth.hype;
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

    this.#voice(this.#noiseSource(0.7), { level: level * 1.4, attack: 0.001, decay: 0.1 }, now, new BiquadFilterNode(context, { type: "bandpass", frequency: 750, Q: 0.7 }));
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
   * Plays a call to the team: a few soft, round notes, like a whistle across the street.
   *
   * @param notes The notes, in semitones from the first one's pitch
   */
  call(notes: readonly number[]): void {
    const { level, root, beat, seconds, bright } = SETTINGS.audio.synth.call;
    const now = this.#context.currentTime;

    for (const [index, note] of notes.entries()) {
      const pitch = root * 2 ** (note / 12);
      const at = now + index * beat;
      const tone = new OscillatorNode(this.#context, { type: "triangle", frequency: pitch });

      // Each slides up into its pitch, as a whistle does.
      tone.frequency.setValueAtTime(pitch * 0.94, at);
      tone.frequency.exponentialRampToValueAtTime(pitch, at + 0.04);
      this.#voice(tone, { level, attack: 0.02, decay: seconds }, at, new BiquadFilterNode(this.#context, { type: "lowpass", frequency: bright, Q: 0.5 }));
    }
  }

  /**
   * A beast growls as it readies to strike: a low throat that flutters faster and opens up the closer it gets.
   *
   * @param strength How loud, from 0 to 1
   * @param from Its pitch as it starts, in hertz
   * @param to Its pitch as it strikes, in hertz
   * @param seconds How long it lasts
   */
  growl(strength: number, from: number, to: number, seconds: number): void {
    const { level, rasp, flutter, bright } = SETTINGS.audio.synth.growl;
    const context = this.#context;
    const now = context.currentTime;
    const end = now + seconds;
    const throat = new GainNode(context, { gain: 0.55 });
    const mouth = new BiquadFilterNode(context, { type: "lowpass", frequency: bright[0], Q: 1.3 });
    const tremble = new OscillatorNode(context, { type: "sawtooth", frequency: flutter[0] });
    const rough = this.#noiseSource(0.45);

    mouth.frequency.setValueAtTime(bright[0], now);
    mouth.frequency.exponentialRampToValueAtTime(bright[1], end);
    tremble.frequency.setValueAtTime(flutter[0], now);
    tremble.frequency.linearRampToValueAtTime(flutter[1], end);
    tremble.connect(new GainNode(context, { gain: 0.45 })).connect(throat.gain);
    throat.connect(mouth);
    rough.loop = true;
    this.#voice(rough, { level: level * rasp * strength, attack: seconds * 0.6, decay: seconds * 0.4 + 0.12 }, now, null, throat);

    for (const [ratio, share] of [[1, 1], [1.02, 0.8], [0.5, 0.9]] as const) {
      const fold = new OscillatorNode(context, { type: "sawtooth", frequency: from * ratio });

      fold.frequency.setValueAtTime(from * ratio, now);
      fold.frequency.exponentialRampToValueAtTime(to * ratio, end);
      this.#voice(fold, { level: level * share * strength, attack: seconds * 0.6, decay: seconds * 0.4 + 0.12 }, now, null, throat);
    }

    mouth.connect(this.#output);
    tremble.addEventListener("ended", () => mouth.disconnect());
    tremble.start(now);
    tremble.stop(end + 0.2);
  }

  /**
   * A saw is revved to strike: two pulls that climb as it readies, or flat out for as long as it holds.
   *
   * @param strength How loud, from 0 to 1
   * @param seconds How long it lasts
   * @param held Whether it runs flat out rather than revving up
   */
  rev(strength: number, seconds: number, held = false): void {
    const { level, from, to } = SETTINGS.audio.synth.rev;
    const now = this.#context.currentTime;
    const end = now + seconds;
    const { tones, gain } = this.#startMotor(now);
    // Shares of its way from idling to flat out, and when it gets there, as shares of how long it lasts.
    const climb = held ? [[0, 1], [0.85, 1.06], [1, 0.7]] as const : [[0, 0], [0.28, 0.75], [0.42, 0.2], [1, 1]] as const;

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level * strength * (held ? 1 : 0.7), now + 0.05);
    gain.gain.setValueAtTime(level * strength * (held ? 1 : 0.7), end - 0.05);
    gain.gain.linearRampToValueAtTime(0, end + 0.12);
    tones.forEach((tone, index) => {
      for (const [when, share] of climb) {
        const pitch = (from + (to - from) * share) * (PISTONS[index]?.ratio ?? 1);

        if (when === 0) {
          tone.frequency.setValueAtTime(pitch, now);
        }
        else {
          tone.frequency.linearRampToValueAtTime(pitch, now + seconds * when);
        }
      }

      tone.stop(end + 0.15);
    });
  }

  /**
   * Acid wells up a throat: bubbles that come thicker, over something wet.
   *
   * @param strength How loud, from 0 to 1
   * @param seconds How long it lasts
   * @param depth Multiplies its pitch: a bigger throat is deeper
   */
  gurgle(strength: number, seconds: number, depth: number): void {
    const { level, bubbles, pitch: [low, high], wet } = SETTINGS.audio.synth.gurgle;
    const now = this.#context.currentTime;
    const count = Math.max(3, Math.round(bubbles * seconds));
    const slosh = this.#noiseSource(0.4);

    slosh.loop = true;
    this.#voice(slosh, { level: level * wet * strength, attack: seconds * 0.8, decay: seconds * 0.2 + 0.08 }, now, new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 520 * depth, Q: 1.8 }));

    for (let index = 0; index < count; index++) {
      // Closer together toward the end, each popping up in pitch as a bubble does.
      const at = now + seconds * Math.sqrt((index + this.#random()) / count);
      const pitch = (low + (high - low) * this.#random()) * depth;
      const bubble = new OscillatorNode(this.#context, { type: "sine", frequency: pitch });
      const length = 0.05 + 0.05 * this.#random();

      bubble.frequency.setValueAtTime(pitch, at);
      bubble.frequency.exponentialRampToValueAtTime(pitch * (1.8 + this.#random() * 0.7), at + length);
      this.#voice(bubble, { level: level * strength * (0.5 + 0.5 * this.#random()), attack: 0.008, decay: length }, at);
    }
  }

  /**
   * The earth stirs: a low roll that swells until whatever stirs it breaks through.
   *
   * @param strength How loud, from 0 to 1
   * @param seconds How long it swells
   */
  rumble(strength: number, seconds: number): void {
    const { level, tone } = SETTINGS.audio.synth.rumble;
    const earth = this.#noiseSource(0.35);

    earth.loop = true;
    this.#voice(earth, { level: level * strength, attack: seconds * 0.9, decay: 0.45 }, this.#context.currentTime, new BiquadFilterNode(this.#context, { type: "lowpass", frequency: tone, Q: 0.9 }));
  }

  /**
   * Stone breaks: a crack, and the pieces that come down after it.
   *
   * @param strength How loud, from 0 to 1
   */
  crumble(strength: number): void {
    const { level, pieces, seconds } = SETTINGS.audio.synth.crumble;
    const now = this.#context.currentTime;

    for (let piece = 0; piece < pieces; piece++) {
      const share = piece / pieces;
      const at = now + seconds * share * (0.7 + 0.6 * this.#random());
      const tone = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 260 + 700 * this.#random(), Q: 1.1 });

      this.#voice(this.#noiseSource(0.5 + this.#random() * 0.4), { level: level * strength * (1 - 0.75 * share), attack: 0.002, decay: 0.05 + 0.07 * this.#random() }, at, tone);
    }
  }

  /**
   * Dread climbs before a scream: two notes that rub against each other, rising until it breaks.
   *
   * @param strength How loud, from 0 to 1
   * @param seconds How long it climbs
   */
  dread(strength: number, seconds: number): void {
    const { level, notes } = SETTINGS.audio.synth.dread;
    const now = this.#context.currentTime;

    for (const [from, to] of notes) {
      const note = new OscillatorNode(this.#context, { type: "triangle", frequency: from });

      note.frequency.setValueAtTime(from, now);
      note.frequency.exponentialRampToValueAtTime(to, now + seconds);
      this.#voice(note, { level: level * strength, attack: seconds * 0.9, decay: seconds * 0.1 + 0.06 }, now, new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 1700, Q: 0.6 }), this.#hall);
    }
  }

  /**
   * A dirge calls the dead: a dark chord that swells, two of its notes grinding against each other.
   *
   * @param strength How loud, from 0 to 1
   * @param seconds How long it swells
   */
  dirge(strength: number, seconds: number): void {
    const { level, bright, notes } = SETTINGS.audio.synth.dirge;

    for (const note of notes) {
      this.#brass(note, { level: level * strength, attack: seconds * 0.8, decay: 0.9 }, bright, this.#context.currentTime);
    }
  }

  /**
   * Plays an electric crackle, such as a hit arcing on: a short burst of bright grit.
   */
  zap(): void {
    const now = this.#context.currentTime;

    if (now - this.#zapped < SETTINGS.audio.synth.zapGap) {
      return;
    }

    this.#zapped = now;

    const crackle = this.#noiseSource(1.6);
    const band = new BiquadFilterNode(this.#context, { type: "bandpass", frequency: 3200, Q: 1.4 });

    this.#voice(crackle, { level: 0.35, attack: 0.001, decay: 0.09 }, now, band);
  }

  /**
   * Plays the stab under a dark moment, such as a new threat or the run lost: low brass over a drum,
   * a minor chord that closes up as it rings, bending down for a fall.
   *
   * @param step How big the moment is: each step pitches it up a tone
   * @param fall Whether the chord bends down as it rings
   */
  sting(step: number, fall = false): void {
    const now = this.#context.currentTime;
    const { root, notes, drum, bright, seconds, falling } = STAB;
    const pitch = root * 2 ** ((step * 2) / 12);

    this.drum(drum);

    for (const { ratio, level } of notes) {
      this.#brass(pitch * ratio, { level, attack: 0.03, decay: fall ? falling : seconds }, bright, now, fall ? 0.6 : 1);
    }
  }

  /**
   * Plays good news, such as a goal met or the mystery box's prize: three muted, warm notes climbing to
   * an open chord over a soft drum, echoing off the street.
   *
   * @param step How big the news is, from 0: each step starts it higher up the scale
   */
  cheer(step: number): void {
    const now = this.#context.currentTime;
    const { root, scale, notes, beat, level, drum, bright, seconds } = CHEER;
    const pitch = root * 2 ** ((scale[Math.min(step, scale.length - 1)] ?? 0) / 12);

    this.thump(drum, { from: 120, to: 46, seconds: 0.3 });

    notes.forEach((ratio, index) => {
      const last = index === notes.length - 1;

      // The first two hold on quietly under the last, so they end as a chord.
      this.#brass(pitch * ratio, { level: last ? level * 1.15 : level * 0.8, attack: 0.018, decay: last ? seconds : seconds * 0.7 }, bright, now + index * beat);
    });
  }

  /**
   * Plays a run's start, as the player drops in: air rushing in under a swell, then a deep hit under a
   * wide chord, and two notes lifting over it.
   */
  deploy(): void {
    const now = this.#context.currentTime;
    const { land, swell, chord, lift, liftAfter, level, bright, seconds } = DEPLOY;
    const { rumble } = SETTINGS.audio.synth.boom;

    this.whoosh(true, land, 0.8);
    this.#brass(swell, { level: level * 1.2, attack: land, decay: 0.12 }, 700, now);
    this.thump(0.8, { from: 92, to: 28, seconds: 0.95 }, land);
    this.drum(0.5, land);
    this.#voice(this.#noiseSource(0.5), { level: rumble * 0.8, attack: 0.01, decay: 0.8 }, now + land, new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 160, Q: 0.7 }));

    for (const note of chord) {
      this.#brass(note, { level, attack: 0.02, decay: seconds }, bright, now + land);
    }

    lift.forEach((note, index) => this.#brass(note, { level: level * 0.8, attack: 0.09, decay: seconds * 0.8 }, bright, now + land + liftAfter * (1 + index * 0.5)));
  }

  /**
   * Plays one muted brass note: two saws a hair apart and a rounder tone under them, opening up as it's
   * blown and closing as it dies, with the street's echo behind it.
   *
   * @param pitch Its pitch, in hertz
   * @param envelope How it rises and dies away
   * @param bright How bright it opens, in hertz
   * @param at When it's blown, on the audio clock
   * @param bend What its pitch ends at, as a share of where it starts
   */
  #brass(pitch: number, envelope: TEnvelope, bright: number, at: number, bend = 1): void {
    const context = this.#context;
    const end = at + envelope.attack + envelope.decay;

    for (const { type, detune, share } of REEDS) {
      const reed = new OscillatorNode(context, { type, frequency: pitch, detune });
      const mute = new BiquadFilterNode(context, { type: "lowpass", frequency: 220, Q: 0.8 });

      if (bend !== 1) {
        reed.frequency.setValueAtTime(pitch, at);
        reed.frequency.exponentialRampToValueAtTime(pitch * bend, end);
      }

      mute.frequency.setValueAtTime(220, at);
      mute.frequency.exponentialRampToValueAtTime(bright, at + envelope.attack * 1.5);
      mute.frequency.exponentialRampToValueAtTime(bright * 0.2, end);
      this.#voice(reed, { ...envelope, level: envelope.level * share }, at, mute, this.#hall);
    }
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
