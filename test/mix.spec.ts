import { describe, expect, it } from "vitest";

import { crossfade, falloff, loudness, musicMood, SILENT, strides, voiceAllowed } from "../src/core/mix";



describe("music", () => {
  it("plays tense music while fighting and calm music otherwise", () => {
    expect(musicMood(true)).toBe("tense");
    expect(musicMood(false)).toBe("calm");
  });

  it("fades the mood's track in and the other out over the fade's length", () => {
    const halfway = crossfade({ calm: 1, tense: 0 }, "tense", 1, 2);

    expect(halfway).toEqual({ calm: 0.5, tense: 0.5 });
    expect(crossfade(halfway, "tense", 5, 2)).toEqual({ calm: 0, tense: 1 });
  });

  it("starts from silence and cuts at once without a fade", () => {
    expect(crossfade(SILENT, "calm", 0.1, 0)).toEqual({ calm: 1, tense: 0 });
  });
});

describe("volume", () => {
  it("squares the volume into a gain, within 0 and 1", () => {
    expect(loudness(0.5)).toBe(0.25);
    expect(loudness(2)).toBe(1);
    expect(loudness(-1)).toBe(0);
  });
});

describe("voices", () => {
  const rules = { maxVoices: 2, minGap: 0.05 };

  it("lets a sound play while it has voices and enough time has passed", () => {
    expect(voiceAllowed(0, -Infinity, 0, rules)).toBe(true);
    expect(voiceAllowed(1, 1, 1.1, rules)).toBe(true);
  });

  it("refuses too many copies or starts too close together", () => {
    expect(voiceAllowed(2, 0, 5, rules)).toBe(false);
    expect(voiceAllowed(0, 1, 1.01, rules)).toBe(false);
  });
});

describe("footsteps", () => {
  it("steps once a stride, carrying the rest", () => {
    expect(strides(0, 25, 30)).toEqual({ steps: 0, carry: 25 });
    expect(strides(25, 40, 30)).toEqual({ steps: 2, carry: 5 });
    expect(strides(0, 10, 0)).toEqual({ steps: 0, carry: 10 });
  });

  it("fades with distance to silence at the edge of hearing", () => {
    expect(falloff(0, 200)).toBe(1);
    expect(falloff(100, 200)).toBe(0.25);
    expect(falloff(300, 200)).toBe(0);
  });
});
