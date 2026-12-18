<p align="center">
  <img width="100" src="./public/icon.svg" alt="Rotline logo">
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

| Key        | Action               |
| ---------- | -------------------- |
| Arrow keys | Walk                 |
| Space      | Attack (placeholder) |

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
