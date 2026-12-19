import type { TSoundId } from "../../src/content/sounds";

import { invariant, isDefined, tryCatchSync } from "@eoussama/core";

import { SOUNDS } from "../../src/content/sounds";



/**
 * A processed candidate sound, as listed in the candidates manifest.
 */
interface TCandidate {
  readonly name: string;
  /** Its file, under the candidates folder */
  readonly file: string;
  /** Which source it came from */
  readonly source: string;
  readonly seconds: number;
  /** The source file it was cut from */
  readonly original?: string;
}

/**
 * The candidates manifest, written by the candidate builder.
 */
interface TManifest {
  readonly sources: Readonly<Record<string, { readonly author: string; readonly page: string }>>;
  readonly pools: Readonly<Record<string, readonly TCandidate[]>>;
}

/**
 * A sound to choose: what it is for, which pool of candidates it draws from, and how the game
 * plays it.
 */
interface TSlot {
  readonly id: string;
  readonly label: string;
  readonly purpose: string;
  readonly pool: string;
  /** The game sound it replaces, if any, to play what it uses now */
  readonly current?: TSoundId;
  /** How fast the game plays it, as a share of normal */
  readonly rate?: number;
  /** How loud the game plays it, as a share of full */
  readonly volume?: number;
}

/**
 * Where candidates and the game's sounds are served from in development.
 */
const CANDIDATES = "/art-sources/sound-candidates";
const GAME_AUDIO = "/audio";

/**
 * Where picks are remembered between visits.
 */
const STORAGE_KEY = "rotline.soundBoard";

/**
 * Every sound to choose.
 */
const SLOTS: readonly TSlot[] = [
  { id: "pistol", label: "Pistol shot", purpose: "Fires about four times a second; heard most of all.", pool: "pistols", current: "pistol" },
  { id: "smg", label: "SMG shot", purpose: "Fires about twelve times a second, so short, tight shots work best.", pool: "smgs", current: "smg" },
  { id: "shotgun", label: "Shotgun shot", purpose: "A heavy blast, a little over once a second.", pool: "shotguns", current: "shotgun" },
  { id: "rifle", label: "Assault rifle shot", purpose: "Fires about eight times a second, harder than the SMG.", pool: "rifles", current: "rifle" },
  { id: "dryFire", label: "Empty gun", purpose: "Pulling the trigger with no ammo left at all.", pool: "clicks", current: "dryFire" },
  { id: "reloadPistol", label: "Pistol reload", purpose: "Plays as a reload starts; the pistol reloads in 1.3 seconds.", pool: "reloads", current: "reloadPistol" },
  { id: "reloadSmg", label: "SMG reload", purpose: "The SMG reloads in 1.8 seconds.", pool: "reloads", current: "reloadSmg" },
  { id: "reloadRifle", label: "Assault rifle reload", purpose: "The rifle reloads in 2 seconds.", pool: "reloads", current: "reloadRifle" },
  { id: "reloadShotgun", label: "Shotgun reload", purpose: "The shotgun reloads in 2.2 seconds.", pool: "shotgunReloads", current: "reloadShotgun" },
  { id: "explosion", label: "Explosion", purpose: "Barrels, bursting bloaters and the nuke.", pool: "explosions", current: "explosion" },
  { id: "swing", label: "Melee swing", purpose: "Every swing of the knife, bat, spear, axe, guitar or saw bat.", pool: "swings", current: "swing" },
  { id: "meleeHit", label: "Melee hit", purpose: "A swing landing on a zombie.", pool: "meleeHits" },
  { id: "step", label: "Your footsteps", purpose: "Faint, one per stride while you move.", pool: "steps", volume: 0.5 },
  { id: "zombieStep", label: "Zombie footsteps", purpose: "Fainter and lower, from the few zombies nearest you.", pool: "steps", rate: 0.8, volume: 0.35 },
  { id: "casing", label: "Casing landing", purpose: "A spent casing hitting the street.", pool: "casings", volume: 0.4 },
  { id: "boardTear", label: "Board torn off", purpose: "A zombie ripping a board off a window.", pool: "wood" },
  { id: "doorOpen", label: "Door opening", purpose: "A barricade bought open and thrown aside.", pool: "wood" },
  { id: "playerVoice", label: "Your hurt voice", purpose: "A grunt when a zombie hurts you, at most about twice a second. Pick several so repeats vary.", pool: "voices", current: "playerVoice" },
];

/**
 * Creates an element with a class name and text.
 *
 * @param tag The tag name
 * @param className The class name
 * @param text Its text
 * @returns The element
 */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);

  created.className = className;
  created.textContent = text;

  return created;
}

/**
 * Plays a sound the way the game would.
 *
 * @param url Its file
 * @param slot The slot it's for, which sets speed and loudness
 */
function play(url: string, slot: TSlot): void {
  const audio = new Audio(url);

  audio.preservesPitch = false;
  audio.playbackRate = slot.rate ?? 1;
  audio.volume = slot.volume ?? 1;
  void audio.play();
}

/**
 * Loads the picks made on an earlier visit.
 *
 * @returns The picked candidate names, by slot
 */
function loadPicks(): Map<string, Set<string>> {
  const [, saved] = tryCatchSync(() => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string[]>);

  return new Map(Object.entries(saved ?? {}).map(([slot, names]) => [slot, new Set(names)]));
}

/**
 * Builds the board.
 *
 * @returns When it is built
 */
async function main(): Promise<void> {
  const slots = document.getElementById("slots");
  const output = document.getElementById("picks");
  const copy = document.getElementById("copy");
  const clear = document.getElementById("clear");

  invariant(slots && output instanceof HTMLTextAreaElement && copy && clear, "The sound board page is missing its parts");

  const response = await fetch(`${CANDIDATES}/candidates.json`);

  invariant(response.ok, "No candidates yet: run the candidate builder first");

  const manifest = await response.json() as TManifest;
  const picks = loadPicks();
  const show = (): void => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries([...picks].map(([slot, names]) => [slot, [...names]]))));
    output.value = SLOTS.map(slot => `${slot.id}: ${[...(picks.get(slot.id) ?? [])].join(", ") || "(keep current)"}`).join("\n");
  };

  for (const slot of SLOTS) {
    const section = element("section");
    const current = element("div", "row");
    const candidates = element("div", "row");

    section.append(element("h2", "", slot.label), element("p", "purpose", slot.purpose));

    if (isDefined(slot.current)) {
      current.append(element("span", "tag", "In the game"));

      for (const file of SOUNDS[slot.current].files) {
        const chip = element("span", "sound");
        const button = element("button", "", "▶");

        button.addEventListener("click", () => play(`${GAME_AUDIO}/${file}`, slot));
        chip.append(button, element("span", "", file.split("/").pop() ?? file));
        current.append(chip);
      }

      section.append(current);
    }

    candidates.append(element("span", "tag", "Candidates"));

    for (const candidate of manifest.pools[slot.pool] ?? []) {
      const chosen = picks.get(slot.id) ?? new Set<string>();
      const chip = element("label", chosen.has(candidate.name) ? "sound sound--picked" : "sound");
      const button = element("button", "", "▶");
      const box = element("input");
      const author = manifest.sources[candidate.source]?.author ?? candidate.source;

      box.type = "checkbox";
      box.checked = chosen.has(candidate.name);
      box.addEventListener("change", () => {
        const set = picks.get(slot.id) ?? new Set<string>();

        if (box.checked) {
          set.add(candidate.name);
        }
        else {
          set.delete(candidate.name);
        }

        picks.set(slot.id, set);
        chip.classList.toggle("sound--picked", box.checked);
        show();
      });
      button.addEventListener("click", (event) => {
        event.preventDefault();
        play(`${CANDIDATES}/${candidate.file}`, slot);
      });
      chip.title = `${author}, ${candidate.original ?? ""}`;
      chip.append(button, box, element("span", "", candidate.name), element("small", "", `${candidate.seconds}s`));
      candidates.append(chip);
    }

    section.append(candidates);
    slots.append(section);
  }

  copy.addEventListener("click", () => void navigator.clipboard.writeText(output.value));
  clear.addEventListener("click", () => {
    picks.clear();
    show();

    for (const box of slots.querySelectorAll<HTMLInputElement>("input[type=checkbox]")) {
      box.checked = false;
      box.closest(".sound")?.classList.remove("sound--picked");
    }
  });
  show();
}

void main();
