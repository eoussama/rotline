import type { TNullable } from "@eoussama/core";
import type { TSoundId } from "../content/sounds";
import type { TWeatherSpec } from "../content/weather";
import type { TMood, TMusicLevels } from "../core/mix";
import type { TRandom } from "../core/random";

import { isDefined, tryCatch } from "@eoussama/core";

import { BED, MUSIC, SOUNDS } from "../content/sounds";
import { decayTrauma } from "../core/feel";
import { crossfade, gustLevel, impulseResponse, loudness, SILENT, sweep, voiceStart } from "../core/mix";
import { pickOne } from "../core/random";
import { SETTINGS } from "../settings";
import { Synth } from "./synth";
import { WeatherBed } from "./weather-bed";



/**
 * Page events that count as the player's gesture, which browsers require before sound can start.
 */
const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchend"] as const;

/**
 * Where sound files live, relative to the page.
 */
const AUDIO_FOLDER = `${import.meta.env.BASE_URL}audio/`;

/**
 * How long a copy cut short takes to fade out, in seconds, so it stops without a click.
 */
const CUT_FADE = 0.03;

/**
 * How long everything takes to fall silent as the game is paused, in seconds, so it stops without a click.
 */
const HOLD_FADE = 0.06;

/**
 * How many steps of loudness a fire close by crackles in, so walking by one doesn't set it anew every frame.
 */
const HEARTH_STEPS = 12;

/**
 * How the effects are squeezed before the speakers, so a pile of shots and blasts hits hard
 * without clipping.
 */
const COMPRESSOR = { threshold: -14, knee: 10, ratio: 4, attack: 0.003, release: 0.15 } as const;

/**
 * One copy of a sound playing, with its own loudness so it can be faded out.
 */
interface TVoice {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

/**
 * Cuts a copy of a sound short, fading it out quickly so it stops without a click.
 *
 * @param voice The copy
 * @param now The time now, in seconds
 */
function cut(voice: TVoice, now: number): void {
  voice.gain.gain.setTargetAtTime(0, now, CUT_FADE / 3);
  voice.source.stop(now + CUT_FADE);
}

/**
 * A sound's copies playing now, oldest first, and when the last one started.
 */
interface TVoices {
  readonly playing: TVoice[];
  lastStarted: number;
  /** The file it played last, which isn't heard twice in a row while there are others */
  lastFile: TNullable<string>;
}

/**
 * A mood's music: its loudness in the crossfade, and the stream, once it is set up.
 */
interface TTrack {
  readonly gain: GainNode;
  readonly stream: TNullable<HTMLAudioElement>;
}

/**
 * The audio graph, built on the first gesture.
 */
interface TGraph {
  readonly context: AudioContext;
  /** Everything heard, faded out before it's all held */
  readonly whole: GainNode;
  /** What's heard from the town itself: its weather, the wind and what's far off, on the ambiance volume */
  readonly outdoors: GainNode;
  /** What the menu's own sounds play on while the rest is held, on a context of its own, and how loud */
  readonly front: AudioContext;
  readonly menu: GainNode;
  readonly effects: GainNode;
  readonly music: GainNode;
  /** Dulls everything the player hears, for a blast close by, a bad wound or slow motion */
  readonly muffle: BiquadFilterNode;
  /** Dips the ambiance under big moments */
  readonly duck: GainNode;
  /** The effects that stay clear past the muffle, such as the ring in the ears, on the effects volume */
  readonly clear: GainNode;
  /** Dulls the fight's track while the fight runs cold, opening up as it heats */
  readonly drive: BiquadFilterNode;
  readonly synth: Synth;
  /** The wind's loudness, swelling and dropping in gusts */
  readonly bed: GainNode;
  readonly weather: WeatherBed;
  /** Each sound's own loudness, feeding the effects, and the street's echo for those that echo */
  readonly sounds: ReadonlyMap<TSoundId, GainNode>;
  readonly tracks: Readonly<Record<TMood, TTrack>>;
}

/**
 * What drives the mix each frame, beyond the mood: how hot the fight runs, how badly the player
 * is hurt, and how deep slow motion holds the world.
 */
export interface TMixDrive {
  /** From 0 for cold to 1 for the thick of it */
  readonly heat: number;
  /** From 0 for healthy to 1 for near death */
  readonly wounded: number;
  /** From 0 for full speed to 1 for stopped */
  readonly slowed: number;
}

/**
 * A mix with nothing driving it.
 */
export const STILL: TMixDrive = { heat: 0, wounded: 0, slowed: 0 };

/**
 * How fast the mix's filters and dips glide to where they head, in seconds, so they never click.
 */
const GLIDE = 0.04;

/**
 * How fast the town falls quiet and comes back as the world stops and goes on, in seconds.
 */
const HUSH_GLIDE = 0.15;

/**
 * Plays sound effects and the ambiance: the music, the wind under it and far-off sounds of the
 * town. Effects and ambiance each have a volume; the music crossfades between a calm and a tense
 * track, the tense one opening up as the fight heats, and the wind gusts. A blast close by, a bad
 * wound or slow motion dulls everything, and big moments dip the ambiance. Sounds play only once
 * their files are loaded, and a sound without a file, or whose file fails to load, stays silent.
 */
export class Mixer {
  readonly #random: TRandom;
  readonly #buffers = new Map<string, AudioBuffer>();
  /** The voices each sound plays on: its own name's for the player's doings, and others for everyone else's */
  readonly #voices = new Map<string, TVoices>();
  #graph: TNullable<TGraph> = null;
  /** The weather whose sounds play under it all */
  #weather: TNullable<TWeatherSpec> = null;
  /** How loud a fire close by crackles, from 0 to 1 */
  #hearth = 0;
  #levels: TMusicLevels = SILENT;
  /** Seconds since sound started, which the wind's gusts follow */
  #clock = 0;
  #musicVolume = 0;
  #effectsVolume = 0;
  /** How dull a blast left everything, fading */
  #muffle = 0;
  /** How far big moments dip the ambiance, fading */
  #duck = 0;
  /** How deep slow motion holds the world, which deepens new sounds */
  #slowed = 0;
  /** How loud what's played now is, while it's someone else's doing, or `null` for the player's own */
  #faded: TNullable<{ readonly loudness: number }> = null;
  /** The synth for others' doings, and how loud it is, made with the first of them */
  #across: TNullable<{ readonly synth: Synth; readonly gain: GainNode }> = null;
  /** Whether everything but the menu is held silent, and whether the town is hushed */
  #held = false;
  #hushed = false;

  /**
   * Waits for the player's first gesture to start sound.
   *
   * @param random The random generator that picks among a sound's files and varies its pitch
   */
  constructor(random: TRandom) {
    this.#random = random;

    const unlock = (): void => {
      this.#unlock();

      for (const type of UNLOCK_EVENTS) {
        window.removeEventListener(type, unlock, true);
      }
    };

    for (const type of UNLOCK_EVENTS) {
      window.addEventListener(type, unlock, true);
    }
  }

  /**
   * Sets the volumes.
   *
   * @param music The music volume, from 0 to 1
   * @param effects The effects volume, from 0 to 1
   */
  setVolumes(music: number, effects: number): void {
    this.#musicVolume = music;
    this.#effectsVolume = effects;

    if (isDefined(this.#graph)) {
      this.#graph.music.gain.value = loudness(music);
      this.#graph.effects.gain.value = loudness(effects);
      this.#graph.clear.gain.value = loudness(effects);
      this.#graph.menu.gain.value = loudness(effects);
    }
  }

  /**
   * The synthesized voices, once sound has started and while effects can be heard.
   *
   * @returns The synth, or `null`
   */
  get synth(): TNullable<Synth> {
    const graph = this.#graph;

    if (this.#effectsVolume <= 0 || this.#held || !graph) {
      return null;
    }

    if (!this.#faded) {
      return graph.synth;
    }

    const { context, effects, clear } = graph;

    if (!this.#across) {
      const gain = new GainNode(context);

      gain.connect(effects);
      this.#across = { synth: new Synth(context, gain, clear, gain, this.#random), gain };
    }

    this.#across.gain.gain.value = this.#faded.loudness;

    return this.#across.synth;
  }

  /**
   * Holds everything where it is, music and all, such as while the game is paused, or has it go on from
   * there. Only what's played meanwhile is heard: the menu's own sounds.
   *
   * @param held Whether everything is held
   */
  hold(held: boolean): void {
    if (held !== this.#held) {
      this.#held = held;
      this.#breathe();
    }
  }

  /**
   * Hushes the town around, its weather, the wind and what's far off, while the world stands still, or
   * brings it back.
   *
   * @param hushed Whether it's hushed
   */
  hush(hushed: boolean): void {
    if (hushed !== this.#hushed) {
      this.#hushed = hushed;
      this.#graph?.outdoors.gain.setTargetAtTime(hushed ? 0 : 1, this.#graph.context.currentTime, HUSH_GLIDE);
    }
  }

  /**
   * Stops every sound where it is while they're held or the page can't be seen, once they've faded, and
   * starts them again from there otherwise.
   */
  #breathe(): void {
    const graph = this.#graph;

    if (!isDefined(graph)) {
      return;
    }

    const { context, front, whole } = graph;

    // The menu can be heard whenever the page can be seen.
    void (document.hidden ? front.suspend() : front.resume());

    if (this.#silent) {
      whole.gain.setTargetAtTime(0, context.currentTime, HOLD_FADE / 4);
      window.setTimeout(() => {
        // The music streams on its own clock, so it's stopped by itself.
        if (this.#silent) {
          Object.values(graph.tracks).forEach(track => track.stream?.pause());
          void context.suspend();
        }
      }, HOLD_FADE * 1000);
    }
    else {
      void context.resume();
      whole.gain.setTargetAtTime(1, context.currentTime, HOLD_FADE / 4);
      this.#stream();
    }
  }

  /**
   * Whether nothing but the menu may be heard now.
   *
   * @returns Whether it's so
   */
  get #silent(): boolean {
    return this.#held || document.hidden;
  }

  /**
   * Brings in a weather's sounds, on the ambiance volume.
   *
   * @param weather The weather
   */
  setWeather(weather: TWeatherSpec): void {
    if (weather !== this.#weather) {
      this.#weather = weather;
      this.#graph?.weather.play(this.#heard(weather));
    }
  }

  /**
   * Sets how loud a fire close by crackles, over the weather's own.
   *
   * @param level From 0, none near, to 1
   */
  hearth(level: number): void {
    const near = Math.round(level * HEARTH_STEPS) / HEARTH_STEPS;

    if (near !== this.#hearth && isDefined(this.#weather)) {
      this.#hearth = near;
      this.#graph?.weather.play(this.#heard(this.#weather));
    }
  }

  /**
   * Gets how loud each of a weather's sounds plays, with a fire close by.
   *
   * @param weather The weather
   * @returns Their levels
   */
  #heard(weather: TWeatherSpec): TWeatherSpec["sounds"] {
    return { ...weather.sounds, crackle: Math.max(weather.sounds.crackle, this.#hearth) };
  }

  /**
   * Dulls everything for a moment, as after a blast close by, easing back clear.
   *
   * @param amount How dull, from 0 to 1
   */
  muffle(amount: number): void {
    this.#muffle = Math.min(1, Math.max(this.#muffle, amount));
  }

  /**
   * Dips the ambiance under a big moment, easing back.
   *
   * @param amount How far, from 0 to 1
   */
  duck(amount: number): void {
    if (!this.#faded) {
      this.#duck = Math.min(1, Math.max(this.#duck, amount));
    }
  }

  /**
   * Plays a sound effect, unless it is playing too often already or has no file. A sound that
   * must never drop cuts its oldest copy short instead.
   *
   * @param id The sound
   * @param volume Scales its loudness, such as for far-off sounds
   * @param rate How fast it plays, as a share of its own rate: higher sounds higher
   */
  play(id: TSoundId, volume = 1, rate = 1): void {
    const { loudness } = this.#faded ?? { loudness: 1 };

    this.#start(id, volume * loudness, rate, this.#faded ? `${id}~` : id);
  }

  /**
   * Has everything asked for meanwhile sound fainter, as what someone else does across the street, on voices
   * of its own so none of it cuts what the player does short.
   *
   * @param loudness How loud, from 0 to 1
   * @param act What plays the sounds
   */
  fade(loudness: number, act: () => void): void {
    const was = this.#faded;

    this.#faded = { loudness };

    try {
      act();
    }
    finally {
      this.#faded = was;
    }
  }

  /**
   * Starts a sound effect.
   *
   * @param id The sound
   * @param volume Scales its loudness
   * @param rate How fast it plays, as a share of its own rate
   * @param voice Whose voices it plays on: those of the player's own doing, or of others'
   */
  #start(id: TSoundId, volume: number, rate: number, voice: string): void {
    const graph = this.#graph;
    const output = graph?.sounds.get(id);
    const sound = SOUNDS[id];
    // Far-off sounds belong to the ambiance, so its volume governs them rather than the effects'.
    const governing = sound.distant ? this.#musicVolume : this.#effectsVolume;

    if (!isDefined(graph) || !isDefined(output) || governing === 0 || volume <= 0) {
      return;
    }

    if (this.#held) {
      this.#click(graph.menu, id, volume);

      return;
    }

    const now = graph.context.currentTime;
    const voices = this.#voices.get(voice) ?? { playing: [], lastStarted: -Infinity, lastFile: null };
    const start = voiceStart(voices.playing.length, voices.lastStarted, now, sound);
    const others = sound.files.filter(file => file !== voices.lastFile);
    const file = start === "skip" ? null : pickOne(others.length > 0 ? others : sound.files, this.#random);
    const buffer = isDefined(file) ? this.#buffers.get(file) : undefined;

    if (!isDefined(buffer)) {
      return;
    }

    const oldest = start === "steal" ? voices.playing.shift() : undefined;

    if (oldest) {
      cut(oldest, now);
    }

    if (isDefined(sound.thump)) {
      graph.synth.thump(sound.thump * sound.volume * volume);
    }

    const source = graph.context.createBufferSource();
    const gain = graph.context.createGain();
    const playing: TVoice = { source, gain };

    source.buffer = buffer;
    // Slow motion deepens what's heard through it, as if the sound slowed with the world; the town
    // far off and the announcer go on as they are.
    const deepen = sound.distant === true || sound.voiceover === true ? 1 : 1 - SETTINGS.audio.slowedPitch * this.#slowed;

    source.playbackRate.value = (sound.rate ?? 1) * rate * deepen * (1 + (this.#random() * 2 - 1) * sound.pitchSpread);
    gain.gain.value = volume;
    source.connect(gain);

    // Each far-off sound comes from somewhere off to one side.
    if (sound.distant) {
      const { spread } = SETTINGS.audio.distant;

      gain.connect(new StereoPannerNode(graph.context, { pan: (this.#random() * 2 - 1) * spread })).connect(output);
    }
    else {
      gain.connect(output);
    }
    source.addEventListener("ended", () => {
      const index = voices.playing.indexOf(playing);

      if (index !== -1) {
        voices.playing.splice(index, 1);
      }

      gain.disconnect();
    });
    voices.playing.push(playing);
    voices.lastStarted = now;
    voices.lastFile = file;
    this.#voices.set(voice, voices);
    source.start();
  }

  /**
   * Plays one of the menu's sounds while everything else is held.
   *
   * @param menu What it plays on
   * @param id The sound
   * @param volume Scales its loudness
   */
  #click(menu: GainNode, id: TSoundId, volume: number): void {
    const { files, volume: loud, rate = 1 } = SOUNDS[id];
    const file = pickOne(files, this.#random);
    const buffer = isDefined(file) ? this.#buffers.get(file) : undefined;

    if (isDefined(buffer)) {
      const source = new AudioBufferSourceNode(menu.context, { buffer, playbackRate: rate });

      source.connect(new GainNode(menu.context, { gain: loud * volume })).connect(menu);
      source.start();
    }
  }

  /**
   * Stops every copy of a sound playing, fading each out quickly so it doesn't click.
   *
   * @param id The sound
   */
  stop(id: TSoundId): void {
    const voices = this.#voices.get(id);

    if (!isDefined(this.#graph) || !isDefined(voices)) {
      return;
    }

    for (const voice of voices.playing.splice(0)) {
      cut(voice, this.#graph.context.currentTime);
    }
  }

  /**
   * Crossfades the music toward a mood, streaming only the tracks that can be heard, opens the
   * fight's track up as it heats, dulls and dips the mix as it's driven, and gusts the wind. Runs
   * on real time, and waits while everything is held.
   *
   * @param mood The mood to play
   * @param seconds The real time passed
   * @param drive What drives the mix now
   */
  update(mood: TMood, seconds: number, drive: TMixDrive = STILL): void {
    if (this.#held) {
      return;
    }

    const graph = this.#graph;
    const levels = crossfade(this.#levels, mood, seconds, SETTINGS.audio.fadeSeconds);
    const { muffle, duck, heat } = SETTINGS.audio.mix;

    this.#muffle = decayTrauma(this.#muffle, seconds, muffle.recover);
    this.#duck = decayTrauma(this.#duck, seconds, duck.recover);
    this.#slowed = drive.slowed;

    if (!isDefined(graph)) {
      return;
    }

    const now = graph.context.currentTime;
    const dull = Math.max(this.#muffle, drive.wounded * muffle.wounded, drive.slowed * muffle.slowed);

    this.#clock += seconds;
    graph.bed.gain.value = gustLevel(this.#clock, SETTINGS.audio.bed);
    graph.muffle.frequency.setTargetAtTime(sweep(1 - dull, muffle.closed, muffle.open), now, GLIDE);
    graph.duck.gain.setTargetAtTime(1 - duck.depth * this.#duck, now, GLIDE);
    graph.drive.frequency.setTargetAtTime(sweep(drive.heat, heat.cold, muffle.open), now, GLIDE * 4);
    graph.tracks.tense.gain.gain.value = levels.tense * (heat.coldLevel + (1 - heat.coldLevel) * drive.heat);
    graph.tracks.calm.gain.gain.value = levels.calm;

    if (levels.calm === this.#levels.calm && levels.tense === this.#levels.tense) {
      return;
    }

    this.#levels = levels;
    this.#stream();
  }

  /**
   * Streams the tracks that can be heard now, and stops the others.
   */
  #stream(): void {
    for (const [name, track] of Object.entries(this.#graph?.tracks ?? {}) as [TMood, TTrack][]) {
      // A silent track stops streaming until its mood comes back.
      if (this.#levels[name] === 0) {
        track.stream?.pause();
      }
      else if (track.stream?.paused) {
        this.#resume(track.stream);
      }
    }
  }

  /**
   * Builds the audio graph and starts loading every file, on the player's first gesture.
   */
  #unlock(): void {
    if (isDefined(this.#graph)) {
      return;
    }

    const context = new AudioContext();
    const gain = (into: AudioNode, value: number): GainNode => {
      const node = context.createGain();

      node.gain.value = value;
      node.connect(into);

      return node;
    };
    const whole = gain(context.destination, 1);
    const compressor = new DynamicsCompressorNode(context, COMPRESSOR);
    const effects = gain(compressor, 1);
    const muffle = new BiquadFilterNode(context, { type: "lowpass", frequency: SETTINGS.audio.mix.muffle.open, Q: 0.7 });
    const duck = gain(muffle, 1);
    const music = gain(duck, 1);
    const clear = gain(whole, 1);
    const outdoors = gain(music, this.#hushed ? 0 : 1);
    // On a context of its own, since the other is stopped whole.
    const front = new AudioContext();
    const menu = new GainNode(front);
    const drive = new BiquadFilterNode(context, { type: "lowpass", frequency: SETTINGS.audio.mix.heat.cold, Q: 0.9 });
    // The street's echo comes back into the effects, so their volume governs it too.
    const echo = new ConvolverNode(context, { buffer: this.#echo(context) });
    // Far-off sounds come muffled, on the ambiance volume.
    const far = new BiquadFilterNode(context, { type: "lowpass", frequency: SETTINGS.audio.distant.muffle, Q: 0.5 });
    const sound = (id: TSoundId): GainNode => {
      const { volume, echo: send = 0, distant = false, voiceover = false } = SOUNDS[id];
      // The announcer speaks past the muffle, on the effects volume.
      const node = gain(distant ? far : voiceover ? clear : effects, volume);

      if (send > 0) {
        node.connect(gain(echo, send));
      }

      return node;
    };

    compressor.connect(muffle);
    muffle.connect(whole);
    drive.connect(music);
    far.connect(outdoors);
    menu.connect(front.destination);
    echo.connect(gain(effects, SETTINGS.audio.echoReturn));
    const track = (mood: TMood): TTrack => {
      const file = MUSIC[mood];
      // The fight's track passes through the drive, which opens it up as the fight heats.
      const node = gain(mood === "tense" ? drive : music, 0);

      if (!isDefined(file)) {
        return { gain: node, stream: null };
      }

      // Tracks are long, so they stream rather than decode whole into memory as effects do.
      const stream = new Audio(`${AUDIO_FOLDER}${file}`);

      stream.loop = true;
      context.createMediaElementSource(stream).connect(node);

      return { gain: node, stream };
    };

    this.#graph = {
      context,
      whole,
      outdoors,
      front,
      menu,
      effects,
      music,
      muffle,
      duck,
      clear,
      drive,
      synth: new Synth(context, effects, clear, echo, this.#random),
      bed: gain(outdoors, 0),
      weather: new WeatherBed(context, outdoors, this.#random),
      sounds: new Map((Object.keys(SOUNDS) as TSoundId[]).map(id => [id, sound(id)])),
      tracks: { calm: track("calm"), tense: track("tense") },
    };
    this.setVolumes(this.#musicVolume, this.#effectsVolume);

    if (isDefined(this.#weather)) {
      this.#graph.weather.play(this.#heard(this.#weather));
    }

    this.#breathe();
    // Fall silent while the game can't be seen, such as in another tab.
    document.addEventListener("visibilitychange", () => this.#breathe());

    for (const file of new Set(Object.values(SOUNDS).flatMap(sound => sound.files))) {
      void this.#load(context, file);
    }

    void this.#load(context, BED).then(() => this.#blow());
  }

  /**
   * Starts the wind, looping for good once its file has loaded. A file that failed leaves it still.
   */
  #blow(): void {
    const graph = this.#graph;
    const buffer = this.#buffers.get(BED);

    if (!isDefined(graph) || !isDefined(buffer)) {
      return;
    }

    const source = new AudioBufferSourceNode(graph.context, { buffer, loop: true });

    source.connect(graph.bed);
    source.start();
  }

  /**
   * Builds the street's echo, in stereo: each side's noise differs, so the tail feels wide.
   *
   * @param context The audio context
   * @returns The impulse response
   */
  #echo(context: AudioContext): AudioBuffer {
    const buffer = context.createBuffer(2, Math.round(SETTINGS.audio.echo.seconds * context.sampleRate), context.sampleRate);

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      buffer.copyToChannel(impulseResponse(SETTINGS.audio.echo, context.sampleRate, this.#random), channel);
    }

    return buffer;
  }

  /**
   * Streams a track again, warning if the browser can't play it, such as an OGG on an older iPhone.
   *
   * @param stream The track
   */
  #resume(stream: HTMLAudioElement): void {
    void tryCatch(stream.play()).then(([error]) => {
      if (error) {
        console.warn(`The music ${stream.src} could not be played.`, error);
      }
    });
  }

  /**
   * Loads and decodes a sound file. A file that fails to load is left out, and its sound stays silent.
   *
   * @param context The audio context
   * @param file The file, under the audio folder
   * @returns When it has loaded, or failed to
   */
  async #load(context: AudioContext, file: string): Promise<void> {
    const [error, buffer] = await tryCatch((async () => {
      const response = await fetch(`${AUDIO_FOLDER}${file}`);

      if (!response.ok) {
        throw new Error(`${file} answered ${response.status}`);
      }

      return context.decodeAudioData(await response.arrayBuffer());
    })());

    if (error || !isDefined(buffer)) {
      console.warn(`The sound ${file} could not be loaded.`, error);

      return;
    }

    this.#buffers.set(file, buffer);
  }
}
