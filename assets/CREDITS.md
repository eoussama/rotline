# Credits

The game's art is baked from a public-domain (CC0 1.0) 3D pack. Credit isn't required, but it's given gladly.

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `baked/*.webp`, `baked/*.json`, `baked/icon-*.png` | [Zombie Apocalypse Kit](https://quaternius.com/packs/zombieapocalypsekit.html): `Characters_Sam` with its weapons, `Zombie_Basic`, `Zombie_Chubby`, `Zombie_Ribcage`, `Zombie_Arm`, `Characters_GermanShepherd`, rendered into trimmed sprite sheets and weapon icons by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/maps/art/` | The same kit's street pieces, containers, barriers, vehicles and props, rendered into map tiles and props by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/icon-portrait.png`, and the app icons in `public/` made from it | The same kit's `Zombie_Basic` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The Zombie Apocalypse Kit's `License.txt` is headed "Ultimate Platformer Pack", apparently copied from another Quaternius pack, but it states the CC0 1.0 dedication, as does the kit's [download page](https://quaternius.com/packs/zombieapocalypsekit.html).

## Sound and music

Every sound and track is public domain (CC0 1.0), as stated on its download page. Credit isn't required, but it's given gladly.

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `../public/audio/guns/` | [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library): Walther PPQ (`X_31P`, `X_39P`), PPSh (`P_30P`), Carl Gustav M45 (`G_31P`), Benelli Nova (`O_17P`, `O_21P`) and AR-15 (`D_32P`), each cut to its first shot, mixed to mono and resampled to 22,050 Hz | Ben Jaszczak et al. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/zombies/` | [Zombies sound pack](https://opengameart.org/content/zombies-sound-pack): `zombie-3`, `5`, `6`, `7`, `11` (hits), `16`, `17`, `18`, `21` (deaths) and `1`, `4`, `9`, `15`, `19`, `20` (groans), mixed to mono and resampled to 22,050 Hz | artisticdude | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/`, `player/`, `world/`, `pickups/` (ammo) | [Impact Sounds](https://kenney.nl/assets/impact-sounds): `impactMetal_light_000`, `001`, `003`, `004` (reloads, ammo), `impactPunch_heavy_000` to `002` (wounds), `impactPlank_medium_000` to `002` (boards), and `impactSoft_heavy_000`, `001` played at half speed (explosions), converted to mono 22,050 Hz WAV | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ui/`, `pickups/` (coins, power-ups), `weapons/dry-1.wav` | [Interface Sounds](https://kenney.nl/assets/interface-sounds): `glass_001`, `002` (coins), `confirmation_001`, `002`, `004` (buying, power-ups, round cleared), `error_006` (refused), `bong_001` (round start), `select_001`, `click_001` (menus) and `switch_002` (dry fire), converted to mono 22,050 Hz WAV | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/music/ambient-horror-track-01.ogg` | [Ambient Horror Track 01](https://opengameart.org/content/ambient-horror-track-01), unchanged | [Cleyton Kauffman](https://soundcloud.com/cleytonkauffman) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/music/insistent.ogg` | [Insistent: background loop](https://opengameart.org/content/insistent-background-loop), unchanged | yd | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Rebaking

The source pack isn't committed. To rebake:

1. Download the Zombie Apocalypse Kit and unpack it so its folders sit in `art-sources/quaternius-zombie-kit/` (for example `art-sources/quaternius-zombie-kit/Characters/glTF/Zombie_Basic.gltf`).
2. Run `pnpm dev` and open `/tools/sprite-baker/`.
3. Press **Bake all** for the character sheets, weapon layers and icons, **Bake map art** for the street tiles, props and their Tiled tilesets, or **Bake icon portrait** for the icon's source image. Files are written to `assets/baked/` and `public/maps/`; reload the game afterwards.

What gets baked, and how, is set in `tools/sprite-baker/jobs.ts` and `tools/sprite-baker/map-jobs.ts`. Maps refer to tiles by position, so add new street pieces and props at the end of their lists; reordering them shifts what existing maps show.
