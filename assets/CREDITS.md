# Credits

The game's art is baked from public-domain (CC0 1.0) 3D packs. Credit isn't required, but it's given gladly.

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `baked/*.webp`, `baked/*.json`, `baked/icon-*.png` | [Zombie Apocalypse Kit](https://quaternius.com/packs/zombieapocalypsekit.html): `Characters_Sam` with its weapons, `Zombie_Basic`, `Zombie_Chubby`, `Zombie_Ribcage`, `Zombie_Arm`, `Characters_GermanShepherd`, rendered into trimmed sprite sheets and weapon icons by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/weapon-revolver.*`, `weapon-sawedOff.*`, `weapon-nailGun.*`, `weapon-machineGun.*`, `weapon-railGun.*` and their icons and stands | [Ultimate Gun Pack](https://quaternius.itch.io/50-lowpoly-guns): `Revolver_2`, `Shotgun_SawedOff`, `SubmachineGun_1` (repainted yellow as a nail gun), `Bullpup_3` and `SniperRifle_2` (its lens repainted as a rail gun), held in the kit survivor's hand by `tools/sprite-baker`. The crossbow, grenade launcher and flamethrower are built from simple shapes in the same style. | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/maps/art/` | The same kit's street pieces, containers, barriers, vehicles (armored ones too), street lights, traffic lights, its sign gantry, water tower and other props, rendered into map tiles and props by `tools/sprite-baker`. The weapon stands, upgrade bench, perk machines, windows, trap terminals, coins, power-up tokens, ammo crate, the parks' fountain and benches, and the low walls round blocks of buildings are built in `tools/sprite-baker/set-pieces.ts` from simple shapes and the kit's weapon models, and the slanted barricades from its `TrafficBarrier_1` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/maps/art/props/shop-*`, `house-*`, `factory-*`, `yard-fence-*` | [City Kit (Commercial)](https://kenney.nl/assets/city-kit-commercial) 2.1, [City Kit (Suburban)](https://kenney.nl/assets/city-kit-suburban) 2.0 and [City Kit (Industrial)](https://kenney.nl/assets/city-kit-industrial) 2.0: shops and offices, houses, factories and a wooden fence rendered into props by `tools/sprite-baker`, the shops also in the commercial kit's brick color variation, the houses and fence in the suburban kit's gray-roofed one and some factories in the industrial kit's gray one | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/maps/art/props/tree-*`, `pine-*`, `birch-bare-*`, `bush-*`, `stump`, `log`, `grass-*`, `flowers`, `plant`, `hedge-long` | [Ultimate Nature Pack](https://quaternius.itch.io/150-lowpoly-nature-models): common, autumn and pine trees, dead trees and birches, bushes, a stump, a log, grass, flowers and a plant, from its OBJ models, and three of its bushes grown into a hedge by `tools/sprite-baker/set-pieces.ts` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/gore.png`, `baked/gore.json` | The same kit's `Zombie_Basic`, `Zombie_Chubby`, `Zombie_Arm` and `Zombie_Ribcage`: heads, forearms and lower legs cut along their skeletons in Blender by `tools/gore-cutter`, the wounds capped with flesh and bone, plus flesh chunks and bone shards made there, then rendered by `tools/sprite-baker` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/icon-portrait.png`, and the app icons in `public/` made from it | The same kit's `Zombie_Basic` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `baked/portrait-survivor.png`, the HUD's portrait | The same kit's `Characters_Sam` | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `fx/*.png` | [Particle Pack](https://kenney.nl/assets/particle-pack) 1.1: `slash_02` (slashes), `trace_07` (stabs), `muzzle_01` to `05` (muzzle flashes), `smoke_01`, `smoke_04` (gunsmoke, blast clouds), `scorch_01` to `03` (blast marks), `flare_01` (glints), scaled, turned and colored for the game | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The Zombie Apocalypse Kit's `License.txt` is headed "Ultimate Platformer Pack", apparently copied from another Quaternius pack, but it states the CC0 1.0 dedication, as does the kit's [download page](https://quaternius.com/packs/zombieapocalypsekit.html).

## Interface

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `fonts/BlackOpsOne-Regular.ttf` | [Black Ops One](https://fonts.google.com/specimen/Black+Ops+One), the display face for titles, numbers and signs | The Black-Ops Project Authors | [SIL Open Font License 1.1](fonts/BlackOpsOne-OFL.txt) |
| `ui/*.svg` | The steel and rust plates, hazard tape, coin, touch-button icons and mouse cursors, drawn for this game | Rotline | MIT, with the rest of the project |

## Sound and music

Every sound and track is public domain (CC0 1.0), as stated on its download page. Credit isn't required, but it's given gladly. Sound effects are trimmed and mixed to mono WAV, at 44,100 Hz for gunshots, 11,025 Hz for the deep far-off thunder, blast and helicopter, and 22,050 Hz for the rest; the music and the wind are unchanged.

| Files | Source | Author | License |
| ----- | ------ | ------ | ------- |
| `../public/audio/guns/` | [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library): Bersa (`F_41P`, `F_47P`) and Ruger Mark III (`R_30P`, `R_35P`) for the pistol, PPSh (`P_32P`, `P_34P`) and Carl Gustav M45 (`G_22P`) for the SMG, Benelli Nova (`O_17P`, `O_21P`), Charles Daly (`H_16P`) and Winchester Model 12 (`K_17P`) for the shotgun, and AR-15 (`D_24P`, `D_32P`), AK-47 (`C_28P`, `C_31P`), Marlin 336 (`I_17P`), Arisaka (`E_25P`) and Mosin Nagant (`M_21P`) for the rifle, each cut to its first shot and kept at 44,100 Hz | Ben Jaszczak et al. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/guns/revolver-*`, `sawed-off-*`, `nail-gun-*`, `machine-gun-*`, `rail-gun-*` | [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library): Ruger Single-Six (`S_11P`, `S_14P`) and Smith & Wesson 642 (`V_22P`, `V_27P`) for the revolver, Mossberg (`N_26P`, `N_30P`), Charles Daly (`H_21P`) and Winchester Model 12 (`K_22P`) for the sawed-off, Walther PPQ (`X_31P`, `X_39P`) for the nail gun, AK-47 (`C_27P`, `C_29P`, `C_34P`, `C_36P`) for the machine gun, and Tikka (`W_24P`, `W_29P`) and Savage 10 (`T_17P`, `T_27P`) for the rail gun, each cut to its first shot | Ben Jaszczak et al. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/guns/launcher-*`, `flamethrower-*` | [150 Combat Sound Effects](https://opengameart.org/node/195932), compiled by untamedpixels: the low-frequency explosions `000` and `001` for the launcher's thump, and `BlastImpact_01` to `03`, cut short, for the flamethrower's roar | untamedpixels (Kenney, Kronbits, CoMiGo) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/hounds/bark-*`, `death-*` | [Dog sounds](https://opengameart.org/content/dog-sounds): `Dog Bark` and `Dog Bark 1` to `3` for barks, `Sad Dog` and `Sad Dog 1`, cut short, for deaths | pauliuw | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/hounds/hit-1.wav`, `hit-2.wav`, `bite-1.wav` | [Dog Snarl Grunt Grumble](https://opengameart.org/content/dog-snarl-grunt-grumble): the growl and grumble for hits, the snarl for bites | qubodup | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/hounds/hit-3.wav` | [Dog Growl](https://opengameart.org/content/dog-growl) | bonebrah | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/zombies/spit-*`, `scream-*`, `roar-*` | [80 CC0 creature SFX](https://opengameart.org/content/80-cc0-creature-sfx): `spit_01` and `02` for spitters, `scream_01` and `02` for screamers, and `roar_02`, `monster_04` and `monster_07`, played deeper, for bosses | rubberduck | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/zombies/splat-*` | [8 wet squish, slurp impacts](https://opengameart.org/content/8-wet-squish-slurp-impacts): `impactsplat01` and `04`, for acid landing | qubodup | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/zombies/` (hits, deaths, groans) | [Zombies sound pack](https://opengameart.org/content/zombies-sound-pack): `zombie-3`, `5`, `6`, `7`, `11` (hits), `16`, `17`, `18`, `21` (deaths) and `1`, `4`, `9`, `15`, `19`, `20` (groans) | artisticdude | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/swing-*` | [Swishes sound pack](https://opengameart.org/content/swishes-sound-pack): `swish-1`, `2`, `3`, `9` | artisticdude | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/dry-*` | [Equipment Clicks III](https://opengameart.org/content/equipment-clicks-iii): six single clicks cut from `equipment_clicks3` | LFA | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/reload-pistol-1.wav` | [Handgun Reload Sound Effect](https://opengameart.org/content/handgun-reload-sound-effect): `reload` | zer0_sol | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/reload-shotgun-*` | [Shotgun Reload Sound Effects](https://opengameart.org/content/shotgun-reload-sound-effects): `4 Shell Reload`, `5 Shell Reload` | zer0_sol | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/reload-smg-*` | [2 Gun Reloads](https://opengameart.org/content/2-gun-reloads): `gun_reload.1`, `gun_reload.2` | StarNinjas | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/reload-rifle-*` | [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds): `assaultriflereload1`, `gunreload1` | SpringySpringo | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/world/explosion-*`, `world/door-*` | [150 Combat Sound Effects](https://opengameart.org/node/195932), compiled by untamedpixels: `BlastImpact_01` to `03` (explosions) and `Break_01`, `02` (doors), all from [Bleeps and Bloops](https://comigo.itch.io/bleeps-n-bloops) | Cosmo Myzrail Gorynych (CoMiGo) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/weapons/melee-hit-*`, `weapons/casing-*`, `player/step-*`, `player/hurt-*`, `zombies/step-*`, `world/board-*`, `pickups/ammo-*` | [Impact Sounds](https://kenney.nl/assets/impact-sounds): `impactPunch_medium_000` to `002`, `004` and `impactSoft_medium_000`, `003` (melee hits), `impactPunch_heavy_000` to `002` (wounds), `footstep_concrete_000` to `004` (your steps), `footstep_snow_000` to `003` (zombie steps), `impactMetal_light_000`, `001` and `impactTin_medium_000` to `002` (casings), `impactWood_medium_001` to `003`, `impactWood_heavy_003` and `impactPlank_medium_000`, `001`, `004` (boards torn off), `impactPlank_medium_000` to `002` (boards nailed on), `impactMetal_light_003`, `004` (ammo) | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ui/`, `pickups/` (coins, power-ups) | [Interface Sounds](https://kenney.nl/assets/interface-sounds): `glass_001`, `002` (coins), `confirmation_001`, `002`, `004` (buying, power-ups, round cleared), `error_006` (refused), `bong_001` (round start), `select_001`, `click_001` (menus) | [Kenney](https://kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/music/ambient-horror-track-01.ogg` | [Ambient Horror Track 01](https://opengameart.org/content/ambient-horror-track-01), unchanged | [Cleyton Kauffman](https://soundcloud.com/cleytonkauffman) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/music/insistent.ogg` | [Insistent: background loop](https://opengameart.org/content/insistent-background-loop), unchanged | yd | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/wind.ogg` | [wind whoosh loop](https://opengameart.org/content/wind-whoosh-loop), unchanged | SketchMan3 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/crow-1.wav` | [Crow](https://opengameart.org/content/crow) | fvcalderan | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/crow-2.wav` | [Crow caw](https://opengameart.org/content/crow-caw) | zeroisnotnull | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/crow-3.wav` | [Crows singing](https://opengameart.org/content/crows-singing): its first few seconds | IgnasD | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/moan-*` | [Undead Moans](https://opengameart.org/content/undead-moans): `undead-1` and `undead-3` | AntumDeluge | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/creak-1.wav` | [Tree Creaking](https://opengameart.org/content/tree-creaking): its first seconds | AntumDeluge | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/thunder-1.wav` | [Rain + Long Thunder](https://opengameart.org/content/rain-long-thunder): the thunder, cut from the rain | WuxiaScrub | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/helicopter-1.wav` | [Helicopter SFX](https://opengameart.org/content/helicopter-sfx): the middle of its fly-by | WuxiaScrub | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/siren-1.wav` | [Sirens and Alarm Noise](https://opengameart.org/content/sirens-and-alarm-noise): its first wail | aquinn | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/siren-2.wav` | [Storm & Siren](https://opengameart.org/content/storm-siren): a stretch of the siren | TinyWorlds | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/ambience/blast-1.wav` | [Muffled Distant Explosion](https://opengameart.org/content/muffled-distant-explosion) | NenadSimic | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `../public/audio/player/voice-*` | [Hurt Sound Effects](https://opengameart.org/content/hurt-sound-effects): `hurt_01` to `hurt_06` (your grunts when hurt) | EZduzziteh | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Rebaking

The source packs aren't committed. To rebake:

1. Download the packs and unpack each into its own folder in `art-sources/`:
   - the Zombie Apocalypse Kit so its folders sit in `art-sources/quaternius-zombie-kit/` (for example `art-sources/quaternius-zombie-kit/Characters/glTF/Zombie_Basic.gltf`);
   - each Kenney City Kit into `art-sources/kenney-city-kit-commercial/unpacked/`, `art-sources/kenney-city-kit-suburban/unpacked/` and `art-sources/kenney-city-kit-industrial/unpacked/` (for example `art-sources/kenney-city-kit-commercial/unpacked/Models/GLB format/building-a.glb`);
   - the Ultimate Nature Pack into `art-sources/quaternius-ultimate-nature/unpacked/` (`.../unpacked/OBJ/CommonTree_1.obj`);
   - the Ultimate Gun Pack into `art-sources/Ultimate Gun Pack by Quaternius/` (`.../OBJ/Revolver_2.obj`).
2. Run `pnpm dev` and open `/tools/sprite-baker/`.
3. Press **Bake all** for the character sheets, weapon layers and icons, **Bake map art** for the street pieces, props and the tilesets that list them, or **Bake portraits** for the app icon's source image and the HUD's survivor portrait. Files are written to `assets/baked/` and `public/maps/`; reload the game afterwards. Add `?only=` and a pattern to the page address, such as `?only=^tree-`, to bake just the sheets, street pieces or props whose names match: everything else is kept as it is, and new props join the end of the tileset.

Gore is cut first, in [Blender](https://www.blender.org) (any recent version), from the command line:

```sh
blender --background --python tools/gore-cutter/cut-gore.py -- art-sources/quaternius-zombie-kit/Characters/glTF art-sources/gore
```

Then press **Bake gore** in the sprite baker, which writes `assets/baked/gore.png` and its layout.

What gets baked, and how, is set in `tools/sprite-baker/jobs.ts` and `tools/sprite-baker/map-jobs.ts`. Maps refer to tiles by position, so add new street pieces and props at the end of their lists; reordering them shifts what existing maps show.
