# Art credits

The game's art is baked from a public-domain (CC0 1.0) 3D pack. Credit isn't required, but it's given gladly.

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `baked/*.webp`, `baked/*.json`, `baked/icon-*.png` | [Zombie Apocalypse Kit](https://quaternius.com/packs/zombieapocalypsekit.html): `Characters_Sam` with its weapons, `Zombie_Basic`, `Zombie_Chubby`, `Zombie_Ribcage`, `Zombie_Arm`, `Characters_GermanShepherd`, rendered into trimmed sprite sheets and weapon icons by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/maps/art/` | The same kit's street pieces, containers, barriers, vehicles and props, rendered into map tiles and props by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/icon-portrait.png`, and the app icons in `public/` made from it | The same kit's `Zombie_Basic` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The Zombie Apocalypse Kit's `License.txt` is headed "Ultimate Platformer Pack", apparently copied from another Quaternius pack, but it states the CC0 1.0 dedication, as does the kit's [download page](https://quaternius.com/packs/zombieapocalypsekit.html).

## Rebaking

The source pack isn't committed. To rebake:

1. Download the Zombie Apocalypse Kit and unpack it so its folders sit in `art-sources/quaternius-zombie-kit/` (for example `art-sources/quaternius-zombie-kit/Characters/glTF/Zombie_Basic.gltf`).
2. Run `pnpm dev` and open `/tools/sprite-baker/`.
3. Press **Bake all** for the character sheets, weapon layers and icons, **Bake map art** for the street tiles, props and their Tiled tilesets, or **Bake icon portrait** for the icon's source image. Files are written to `assets/baked/` and `public/maps/`; reload the game afterwards.

What gets baked, and how, is set in `tools/sprite-baker/jobs.ts` and `tools/sprite-baker/map-jobs.ts`. Maps refer to tiles by position, so add new street pieces and props at the end of their lists; reordering them shifts what existing maps show.
