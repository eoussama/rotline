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

| Action        | Keyboard and mouse           | Gamepad     | Touch                    |
| ------------- | ---------------------------- | ----------- | ------------------------ |
| Move          | WASD or arrow keys           | Left stick  | Drag on the left half    |
| Aim           | Mouse                        | Right stick | Drag on the right half   |
| Shoot         | Left click or Space          | RT          | Push the right stick far |
| Melee         | Right click or V             | RB          | Blade button             |
| Swap guns     | Q or mouse wheel             | Y           | Swap button              |
| Reload        | R                            | X           | Reload button            |
| Use a station | E                            | A           | Tap the prompt           |
| Pick upgrade  | 1, 2, 3, or arrows and Enter | D-pad and A | Tap a card               |
| Pause         | Esc or P                     | Start       | Pause button             |
| Retry         | Enter                        | A           | Try again button         |

## How to play

Survive rounds of zombies. Each round brings more of them, and tougher ones, with a short break in between.

- **Score:** points for every kill, a combo multiplier that grows with quick kills and resets when you stop, a bonus for clearing a round, and points for every second alive.
- **Coins:** every kill drops coins; walk near them to collect. Spend them at the stations on the walls.
- **Weapons:** you start with a pistol and a knife, and carry up to two guns and one melee weapon. Each gun has its own ammo.
- **Wall stations:** each sells a gun or a melee weapon, and opens once your score this run reaches the number on it. Buying a gun with both slots full replaces the one in hand. At a gun you already carry, the same station refills its ammo.
- **Upgrade bench:** pay to upgrade the gun in hand, then pick one of three upgrades, such as more damage, a faster trigger or bullets that pass through zombies. Each gun takes four upgrades, and each one changes its color: bronze, silver, gold, then rot green.
- **Ammo:** kills sometimes drop a magazine for the gun in hand, and always do while that gun carries less than a magazine.

### Testing switches

Add these to the page address to test the game, such as `?zombies=200&invincible&rich`:

| Switch       | Effect                                                         |
| ------------ | -------------------------------------------------------------- |
| `zombies=N`  | Endless mode: no rounds, `N` zombies kept alive                |
| `invincible` | The player takes no damage                                     |
| `rich`       | Start with 50,000 coins and enough score to open every station |

In endless mode, the `+` and `-` keys add or remove 25 zombies.

### Art

Characters are 3D models from a public-domain pack, rendered into three-quarter, 8-direction sprites. See [assets/CREDITS.md](assets/CREDITS.md), which also explains how to rebake them.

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

Sprites are drawn in [Aseprite](https://www.aseprite.org). Each `.ase` source sits next to the `.png` the game loads, under `assets/`.

For contributing guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
