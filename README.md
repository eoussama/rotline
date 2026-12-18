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

| Action | Keyboard and mouse   | Gamepad     | Touch                     |
| ------ | -------------------- | ----------- | ------------------------- |
| Move   | WASD or arrow keys   | Left stick  | Drag on the left half     |
| Aim    | Mouse                | Right stick | Drag on the right half    |
| Shoot  | Left click or Space  | RT or RB    | Push the right stick far  |
| Reload | R                    | X           | Reload button             |
| Pause  | Esc or P             | Start       | Pause button              |
| Retry  | Enter                | A           | Try again button          |

## How to play

Survive rounds of zombies. Each round brings more of them, and tougher ones, with a short break in between.

- **Score:** points for every kill, a combo multiplier that grows with quick kills and resets when you stop, a bonus for clearing a round, and points for every second alive.
- **Coins:** every kill drops coins; walk near them to collect. Coins will buy weapons and more in a later version.
- **Ammo:** the pistol holds 12 rounds and carries a reserve. Kills sometimes drop ammo boxes, and always do while you carry less than a magazine.

### Testing switches

Add these to the page address to test the game, such as `?zombies=200&invincible`:

| Switch        | Effect                                             |
| ------------- | -------------------------------------------------- |
| `zombies=N`   | Endless mode: no rounds, `N` zombies kept alive     |
| `invincible`  | The player takes no damage                         |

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
