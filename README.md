<p align="center">
  <img width="100" src="./public/icon-512.png" alt="Rotline logo">
</p>

<h1 align="center">Rotline</h1>
<p align="center">Top-down zombie survival in the browser.</p>

<p align="center">
    <img src="https://img.shields.io/github/v/tag/eoussama/rotline" alt="Latest tag" />
    <img src="https://img.shields.io/github/license/eoussama/rotline" alt="License" />
    <img src="https://img.shields.io/github/languages/code-size/eoussama/rotline" alt="Code size" />
    <a href="https://github.com/eoussama/rotline/actions/workflows/deploy.yml"><img src="https://github.com/eoussama/rotline/actions/workflows/deploy.yml/badge.svg" alt="Deploy workflow status" /></a>
</p>

## Description

Hold the line against the rot. A browser game built with [Excalibur](https://excaliburjs.com) for desktop, mobile and tablet. It builds to a static site, which every push to `master` deploys to GitHub Pages.

**Play it at [rotline.ouss.es](https://rotline.ouss.es).**

## Controls

| Action       | Keyboard and mouse                       | Gamepad     | Touch                    |
| ------------ | ---------------------------------------- | ----------- | ------------------------ |
| Move         | WASD or arrow keys                       | Left stick  | Drag on the left half    |
| Aim          | Mouse                                    | Right stick | Drag on the right half   |
| Shoot        | Left click or Space                      | RT          | Push the right stick far |
| Melee        | Right click or V (hold to keep swinging) | RB (hold)   | Blade button             |
| Dash         | Shift                                    | B           | Dash button              |
| Swap guns    | Q or mouse wheel                         | Y           | Swap button              |
| Zoom         | Ctrl + wheel, or pinch a trackpad        | —           | —                        |
| Reload       | R                                        | X           | Reload button            |
| Use          | E (also picks up and sets down props)    | A           | Tap the prompt           |
| Rebuild      | Hold E                                   | Hold A      | Hold the prompt          |
| Pick upgrade | 1, 2, 3, or arrows and Enter             | D-pad and A | Tap a card               |
| Pause        | Esc or P                                 | Start       | Pause button             |
| Menus        | Arrows or WASD, Enter, Space             | D-pad and A | Tap                      |
| Menu back    | Esc or Backspace                         | B or Start  | Back button              |
| Game over    | Arrows and Enter                         | D-pad and A | Tap a button             |

In settings, left and right turn the highlighted volume or aim assist down or up.

## How to play

Survive rounds of zombies in a walled-off town. Each round brings more of them, and tougher ones, with a short break in between.

- **The town:** you start at the central crossing. Barricades close off the four roads and the four container lots around it; pay to open them and the town grows, but zombies then come from those parts too.
- **Windows:** zombies climb in through boarded gaps in the walls, stopping to tear the boards off first. They climb over the window's low sill, which stops you: only doors open new ground. Stand at a broken window and hold Use to nail boards back on, for 10 points a board; you can't while a zombie is climbing through.

- **Zombies:** walkers from the start; then runners (fast and fragile, round 3), crawlers (low to the ground and hard to hit, round 4), bloaters (they burst when killed and leave acid that burns, round 5) and brutes (armored in front, and they charge in a straight line after a red warning, throwing you back if it lands; never through a boarded window, round 7).
- **Special rounds:** every 5th round is a hound round, a fast pack of dogs; clearing it refills all your ammo. Every 10th round brings the Hulk, a boss with a health bar that charges and slams the ground, with a red warning before each move.
- **Score:** points for every kill (more for tougher zombies), a combo multiplier that grows with quick kills and resets when you stop (shown on the score), and a bonus for clearing a round that grows with every round. Time alone earns nothing.
- **Coins:** every kill drops a coin; walk near it to collect. Coins come in tiers, colored like the gun tiers: bronze (1 point), silver (10), gold (100) and rot (1,000). Weak zombies only drop bronze and silver; bloaters can drop gold, and brutes and the boss rot, more often the tougher they are.
- **Spending:** your score is also your money. Spend it on weapons, ammo, upgrades and doors; stations open once you've earned enough this run, and stay open after you spend.
- **Weapons:** you start with a pistol and a knife, and carry up to two guns and one melee weapon. Each gun has its own ammo. Shots fly from the muzzle to the point under the mouse, marked by a crosshair whose gap shows how far shots can stray there and which flashes on hits (red on kills); held fire widens each gun's spread with recoil (the SMG most, the shotgun not at all), which settles once you let go. Melee swings show their reach and width as a slash or a thrust.
- **Dash:** dash a short way the way you move, or the way you aim while standing still; nothing can hurt you mid-dash. It recharges in 1.5 seconds, shown by the bar under your health, which will split into a part for each cooldown once perks bring more.
- **Carrying:** walk up to a traffic cone, a tire stack, a blue barrel or a red explosive barrel and press Use to lift it over your head. You walk slower and can't fight or dash while carrying. Use again sets it down in the nearest clear spot ahead, and Shoot throws it: it knocks back the first zombie it hits, and an explosive barrel blows up where it hits or lands. Props go back where they stood on a new run.
- **Wounds:** zombies bleed as they weaken, and kills burst into blood and torn chunks, sometimes a head or a limb. A badly hurt walker can lose its flesh and keep coming as a runner, and a hurt runner can lose its legs and crawl on.
- **Knockback:** shots and swings shove zombies back, the heavier ones less: a hound flies, a brute barely budges, and the boss stands firm. Hit zombies also reel for a moment.
- **Cover:** low props such as traffic cones, hydrants, low barriers and couches block your way but not your bullets. Tall ones such as containers and cars also hide the ground behind them from your shots, unless you stand behind them yourself; they turn see-through while they hide you.
- **Wall stations:** each sells a gun or a melee weapon, and opens once you've earned the points shown on it this run. Buying a gun with both slots full replaces the one in hand. At a gun you already carry, the same station refills its ammo.
- **Upgrade bench:** pay to upgrade the gun in hand, then pick one of three upgrades, such as more damage, a faster trigger, bullets that pass through zombies or stopping power (more knockback). Each gun takes four upgrades, and each one changes its color: bronze, silver, gold, then rot green.
- **Perk machines:** lit dispenser cabinets, each in its perk's color with its emblem on the screen, that sell lasting boosts for the run: Quick Hands (reload 40% faster), Tough Skin (75% more health), Fleet Foot (move 20% faster), Pack Mule (carry a third gun) and Heavy Hitter (double knockback).
- **Mystery box:** pay 950 points to spin for a random prize: a gun that comes already upgraded, or a melee weapon no wall sells (a spiked guitar or a saw bat). Take it before it vanishes. After a few spins the box moves somewhere else in town.
- **Power-ups:** kills now and then drop a glowing disc, drawn to you like coins once you're near: double points and instakill (30 seconds each), max ammo (refills every gun) and nuke (every zombie but a boss drops dead).
- **Traps and barrels:** pay at a roadside terminal to make the cut power cables across a road live; they shock zombies that cross them, burning the weak ones down while brutes stagger through hurt, and burn you too. Shoot or hit a red explosive barrel to blow up the zombies around it; a charging brute or a bursting bloater sets one off too, and one barrel's blast sets off the next. Barrels stand again each time a round is cleared.
- **Ammo:** kills sometimes drop a magazine for the gun in hand, and always do while that gun carries less than a magazine.
- **Combos:** long kill streaks are called out on screen, from Rampage at 10 kills up to Rotline legend at 200.
- **Game over:** the run's round, score earned, kills, best combo and time survived, then try again or quit to the title.

### Settings

The title screen and the pause menu open the settings, which the browser remembers between visits:

- **Music and effects volume.**
- **Touch aim assist:** how hard aiming with a thumb is pulled onto zombies, or off.
- **Screen shake:** shake, each shot's kick and the camera's punch on big blasts; off by default when the device asks for reduced motion.
- **Damage numbers:** the numbers that float up from zombies as they are hit.
- **High effects:** the full load of particles, debris, blood and corpses, and bloom on bright light; off by default on phones and tablets, for a lighter load.
- **Show FPS:** the frame rate in the top corner; off by default.

### Testing switches

Add these to the page address to test the game, such as `?zombies=200&invincible&rich` or `?round=10`:

| Switch       | Effect                                                                     |
| ------------ | -------------------------------------------------------------------------- |
| `zombies=N`  | Endless mode: no rounds, `N` zombies of every regular kind kept alive      |
| `invincible` | The player takes no damage                                                 |
| `rich`       | Start with 50,000 points: enough to open every station and buy everything  |
| `round=N`    | Start at round `N`, such as 5 for the first hound round or 10 for the boss |

In endless mode, the `+` and `-` keys add or remove 25 zombies.

### Art

Characters and the town are 3D models from a public-domain pack, rendered into three-quarter, 8-direction sprites and map tiles. See [assets/CREDITS.md](assets/CREDITS.md), which also explains how to rebake them and lists where the sounds and music come from.

### Editing maps

Maps are made in [Tiled](https://www.mapeditor.org) and live in `public/maps/`. Open `public/maps/town.tmj` in Tiled, edit, and save; reload the game to play it. A map needs these layers:

| Layer       | Kind                 | What it holds                                                                                                                                                         |
| ----------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ground`    | Tile layer           | Street tiles, from `streets.tsj`                                                                                                                                      |
| `props`     | Object layer         | Containers, cars, barriers and clutter, from `props.tsj`. Solid props are walls where their base stands, so walls are built from props; moving a prop moves its wall. |
| `logic`     | Object layer         | The objects below, by class                                                                                                                                           |
| `collision` | Tile layer, optional | Extra walls where no prop stands: any tile from `collision.tsj`. Hidden in the game; keep it saved as CSV.                                                            |

| Class      | Shape     | Properties                                                                                         |
| ---------- | --------- | -------------------------------------------------------------------------------------------------- |
| `player`   | Point     | Where the player starts; exactly one                                                               |
| `spawn`    | Point     | Where zombies appear                                                                               |
| `station`  | Point     | `kind` (`gun`, `melee` or `bench`) and `item` (such as `smg`); on a wall tile                      |
| `door`     | Rectangle | `cost`; its name finishes the prompt "Open …". Leave its tiles open on `collision`.                |
| `window`   | Rectangle | `boards` (5 if unset). Leave its tiles open on `collision`.                                        |
| `perk`     | Point     | `perk`: `quickHands`, `toughSkin`, `fleetFoot`, `packMule` or `heavyHitter`; blocks with its base  |
| `box`      | Point     | A spot the mystery box can stand on; it starts on the first; the box blocks with its base          |
| `trap`     | Rectangle | Live wires across a road; `cost`                                                                   |
| `terminal` | Point     | Where a trap is switched on; each trap needs its own, paired by distance                           |
| `barrel`   | Point     | An explosive barrel; blocks with its base until shot                                               |

Snap doors and windows to whole tiles, and keep solid props off their tiles. A spawn is active when it's in the player's area, or in a pocket with a window straight into it; spawns behind closed doors wait until those doors open. `pnpm test` checks the town map against these rules.

## Development

Requires Node.js `^22.18.0 || ^24.11.0 || >=26` and pnpm 12.

```bash
pnpm install
pnpm dev
```

| Script           | Description                                                |
| ---------------- | ---------------------------------------------------------- |
| `pnpm dev`       | Start the development server                               |
| `pnpm build`     | Build the static site into `dist/`                         |
| `pnpm preview`   | Serve the built site locally                               |
| `pnpm audit`     | Check dependencies for known vulnerabilities               |
| `pnpm typecheck` | Type check the project                                     |
| `pnpm lint`      | Lint the project                                           |
| `pnpm lint:fix`  | Lint the project and apply automatic fixes                 |
| `pnpm test`      | Run the tests                                              |
| `pnpm check`     | Run the audit, type check, lint, tests and build, in order |

Two development pages run alongside the game while `pnpm dev` is up:

- **Sprite baker**, at `/tools/sprite-baker/`, renders the 3D models into the game's sprites; see [assets/CREDITS.md](assets/CREDITS.md).
- **Sound board**, at `/tools/sound-board/`, plays every sound the game uses beside candidate replacements, to pick by ear. Candidates are processed WAV files in `art-sources/sound-candidates/<pool>/`, listed in a `candidates.json` there (`{ sources, pools }`); the folder isn't committed.

For contributing guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
