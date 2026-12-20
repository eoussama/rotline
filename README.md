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
| Grenade      | G                                        | LB          | Grenade button           |
| Sensor bomb  | F                                        | LT          | Bomb button              |
| Start early  | N, during a break                        | View        | Start now, on the banner |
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

Before a run, pick who to play and how:

- **Survivors:** Sam starts with 500 points and an extra grenade; Lis moves 15% faster and starts with an SMG; Matt has 40% more health, swings 50% harder and starts with a bat; Shaun reloads 30% faster and starts with a shotgun. Perks build on what a survivor has.
- **Modes:** Survival, holding the line as long as you can; Against the clock, scoring all you can in 12 minutes; and Target round, clearing round 15 to win. The round line shows the time left or the round to reach.

Survive rounds of zombies in a walled-off town. Each round brings more of them, and tougher ones, with a short break in between. The first rounds come quickly, and you can cut any break short to start the next round now, for a bonus that grows with the time skipped and the round.

- **The town:** you start at the central crossing. Barricades close off the four roads and the four container lots around it; pay to open them, but zombies then come from those parts too. Past the start, the town is generated as you go, a long way out, and walled off where it finally ends: open downtown blocks where streets loop round squares and parking lots, roadworks and wreck-strewn strips, and slums and industrial yards whose streets close into alleys, bends and dead ends. Lamp posts, traffic lights, sign gantries and water towers mark the districts. Lots come walled or fenced, small or as wide yards, with one way in or several: barricades to pay for, or gaps left open, the first always on the side you come from. Some blocks are built up instead, shops and offices downtown, houses with fenced backyards, factories by the yards, fronting the street with every gap fenced off; and some squares are parks of lawns, trees, hedges, benches and a dry fountain. Perk machines, upgrade benches, supply crates, box spots and weapon stands turn up all over the town, every few crossings, at crossings and inside lots, so there's always something worth finding farther out; the perks that change how you fight start a ring or two out.
- **Seeds:** every town grows from a seed. Play builds a random one; Load seed replays a town by its seed, and Try again keeps it. The seed shows on the pause and game-over screens; click it to copy.
- **Windows:** zombies climb in through boarded gaps in the walls, stopping to tear the boards off first. They climb over the window's low sill, which stops you: only doors open new ground. Stand at a broken window and hold Use to nail boards back on, for 10 points a board; you can't while a zombie is climbing through.

- **Zombies:** they arrive from out of sight, from lots behind windows, and stragglers left far behind catch up unseen. Walkers from the start; then runners (fast and fragile, round 3), crawlers (low to the ground and hard to hit, round 4), bloaters (they burst when killed and leave acid that burns, round 5) and brutes (armored in front, and they charge in a straight line after a red warning, throwing you back if it lands; never through a boarded window, round 7), spitters (bloated green, they hang back once they see you and spit acid that burns where it lands, round 6) and screamers (pale and fragile, their scream sends every zombie around into a red-glowing frenzy, round 8). From round 6 on, a zombie now and then comes as an elite, tougher and worth three times the points, glowing in its color: armored (blue-gray, takes half damage), fast (yellow), explosive (orange, bursts when it dies) or splitting (violet, splits in two when it dies); more of them the later the round.
- **Special rounds:** every 5th round is a hound round, a fast pack of dogs; clearing it refills all your ammo. The 7th of every ten brings the Butcher, a mini-boss with a health bar that charges and slams, along with a full wave; it drops a gilded cache that opens the upgrade picker where you stand, for free. Every 10th round brings a boss with a health bar, with a red warning before each move, taking turns: the Hulk, blood-red, charges, slams the ground and hurls rubble in a fan; the Matriarch, a vast green spitter, sprays acid in fans and calls bloaters to her. Hounds bark, growl when hit and whine as they fall.
- **Score:** points for every kill (more for tougher zombies), a combo multiplier that grows with quick kills and resets when you stop (shown on the score), and a bonus for clearing a round that grows with every round. Time alone earns nothing.
- **Coins:** every kill drops a coin; walk near it to collect, and coins picked up in a quick run climb in pitch. Everything left lying about flies to you when a round is cleared. Coins come in tiers, colored like the gun tiers: bronze (1 point), silver (10), gold (100) and rot (1,000). Weak zombies only drop bronze and silver; bloaters can drop gold, and brutes and the boss rot, more often the tougher they are.
- **Spending:** your score is also your money. Spend it on weapons, ammo, upgrades and doors; stations open once you've earned enough this run, and stay open after you spend.
- **Weapons:** you start with a pistol and a knife, and carry up to two guns and one melee weapon. Each gun has its own ammo. Shots fly from the muzzle to the point under the mouse, marked by a crosshair whose gap shows how far shots can stray there and which flashes on hits (red on kills); held fire widens each gun's spread with recoil (the SMG most, the shotgun not at all), which settles once you let go. Melee swings show their reach and width as a slash or a thrust.
- **Guns:** walls sell the pistol, SMG, shotgun and assault rifle near the start, then farther out a revolver (heavy single shots that pass through), a sawed-off (two shells of wide buckshot), a nail gun (fast nails that glance off walls), a crossbow (a bolt through a whole line), a machine gun (spins up to a storm of fire and slows your walk while you fire) and a grenade launcher (shells lobbed to the point you aim at that burst, and hurt you too). Only the mystery box gives the flamethrower (a short stream that sets zombies burning) and the rail gun (hold to charge, then a beam through everything in line). Each gun kicks, flashes and sounds its own way.
- **Grenades and sensor bombs:** G throws a grenade toward your aim: it arcs there, lands and goes off a moment later. F plants a sensor bomb at your feet: it arms after a second, blinks, and blows when a zombie steps near. You start with 2 grenades and a bomb, carry up to 4 and 3, and max ammo tops both up. Blasts set off other explosives in reach.
- **Dash:** dash a short way the way you move, or the way you aim while standing still; nothing can hurt you mid-dash. It recharges in 1.5 seconds, shown by the bar under your health. With the Footwork perk you can dash three times in a row, the bar split in three, each spent dash coming back in turn.
- **Carrying:** walk up to a traffic cone, a tire or a stack of them, a plastic barrier, a cinder block, a blue barrel or a red explosive barrel and press Use to lift it over your head. You walk slower and can't fight or dash while carrying. Use again sets it down in the nearest clear spot ahead, and Shoot throws it at the first zombie in its way: a cone only knocks it back and staggers it, tires and barrels hurt, and an explosive barrel blows up where it hits or lands. Tougher zombies take less from a throw, and heavier ones are knocked back less. A prop you set down takes its whole tile, so a row of them walls off a gap with nothing to slip through; zombies held up by your wall stop and smash through it, a brute much faster. They leave the town's own clutter be. Every throw, blow, shot, swing and nearby blast wears a prop down, cracking, darkening and chipping it as it goes, until it breaks for good: a cone lasts a couple of throws or pistol shots, a barrel holds a crowd off a while, and a cinder block longest of all. Shots fly over the props you stand right at, so you can fire over your own wall, and a swing that catches a zombie spares the props around it. Props go back where they stood on a new run.
- **Wounds:** zombies bleed as they weaken, and kills burst into blood and torn chunks, sometimes a head or a limb; a kill three times harder than it needed bursts the whole body, leaving no corpse. The killing blow throws the body the way it went, the lighter the farther: it slides, smearing blood, and slams into a wall with a thud and a splash, pooling where it comes to rest. Blasts light the screen white for an instant, unless Screen shake is off. A badly hurt walker can lose its flesh and keep coming as a runner, and a hurt runner can lose its legs and crawl on.
- **Knockback:** shots and swings shove zombies back, the heavier ones less: a hound flies, a brute barely budges, and the boss stands firm. Hit zombies also reel for a moment.
- **Name tags:** point the mouse at a zombie to see its name over its head, an elite's in its own color, with a health bar that shows what a hit just took. A zombie you hurt shows its tag too; it slips away two seconds after.
- **Cover:** low props such as hydrants, low barriers and couches block your way but not your bullets; the props you can carry take your shots instead. Tall ones such as containers and cars also hide the ground behind them from your shots, unless you stand behind them yourself; they turn see-through while they hide you.
- **Wall stations:** each sells a gun or a melee weapon, and opens once you've earned the points shown on it this run. Buying a gun with both slots full replaces the one in hand. At a gun you already carry, the same station refills its ammo.
- **Upgrade bench:** pay to level up the gun in hand, then pick one of three upgrades, such as more damage, a faster trigger, bullets that pass through zombies or stopping power (more knockback). Each card shows the stat it changes, before and after, and the ranks taken. Guns level up without end, each level dearer than the last, and change color as they climb: bronze from level 1, silver from 5, gold from 10, rot green from 15, blood red from 25, then void violet from 40. Reaching silver, and every tier after, the bench offers mods instead: rules the gun's shots follow for good, such as ricochet rounds, burning hits, explosive tips, splinter shots that split on a kill, hits that arc to the zombies nearby, frost that slows, a heavy last round in each magazine, kills that put a round back, cluster or heavy shells, wildfire that spreads from the burning dead, or a longer nozzle. Each gun is offered the mods that fit how it fires, and a gun that skipped past a tier is still owed its mod. A gun with the right mod, carried by a survivor with the right perk, can evolve at the bench into a stronger form that glows cyan whatever its level; the picker always shows what the gun evolves into and what it still needs: the pistol's explosive tips and Heavy Hitter make a Hand Cannon, the SMG's arc rounds and Quick Hands a Stormcaller, the shotgun's dragon's breath and Afterburner a Dragon's Maw, the rifle's splinter shot and Fleet Foot a Hydra, the revolver's hammer round and Bloodthirst a Widowmaker, the sawed-off's frost rounds and Kickback a Blizzard, the nail gun's ricochet rounds and Pack Mule a Pinball, the crossbow's explosive tips and Second Wind a Siege Bow, the machine gun's scavenger and Tough Skin a Bottomless, the launcher's cluster shells and Kickback a Carpet Bomber, the flamethrower's wildfire and Afterburner an Inferno, and the rail gun's arc rounds and Second Wind a Godspear.
- **Perk machines:** lit dispenser cabinets, each in its perk's color with its emblem on the screen, that sell lasting boosts for the run: Quick Hands (reload 40% faster), Tough Skin (75% more health), Fleet Foot (move 20% faster), Pack Mule (carry a third gun) and Heavy Hitter (double knockback). Farther out, machines sell perks that change how you fight: Bloodthirst (kills heal you), Afterburner (your dash sets the zombies it passes alight), Kickback (reloading blasts the zombies around you back), Footwork (dash three times in a row) and Second Wind (once a round, a killing blow leaves you standing with a third of your health, untouchable a moment, as a blast throws the zombies back).
- **Mystery box:** pay 950 points to spin for a random prize: a gun that comes already upgraded, or a melee weapon no wall sells (a spiked guitar or a saw bat). Its reel slows down until it lands on the prize with a burst, and a countdown shows how long you have to take it before it vanishes. After a few spins the box moves somewhere else in town.
- **Power-ups:** kills now and then drop a glowing disc, drawn to you like coins once you're near: double points and instakill (30 seconds each), max ammo (refills every gun) and nuke (every zombie but a boss drops dead).
- **Defenses:** olive supply crates around the town, one of spike strips near the start and one of sentry turrets a little farther, sell defenses that come straight into your hands: a sentry turret (shoots the nearest zombie it sees), a spike strip (shreds and slows what crosses it), a flame vent (bursts into flame, setting alight everything around, when a zombie steps on it) and a blade trap (spinning blades shred all around and throw zombies back). Carry it where you want it, with its outline shown faintly in the nearest clear spot ahead, and press Use to set it down; while you hold it you can't fight or dash. Walk up to one you've set down and press Use to pick it up and move it. Each works on its own, wearing down with what it deals (every shot, every burst, every zombie shredded), looking more battered as it goes until it breaks apart. They hit harder the later the round you set them down in.
- **Traps and barrels:** pay at a roadside terminal to make the cut power cables across a road live; they shock zombies that cross them, burning the weak ones down while brutes stagger through hurt, and burn you too. Shoot or hit a red explosive barrel to blow up the zombies around it; a charging brute or a bursting bloater sets one off too, and one barrel's blast sets off the next. A barrel that blows up is gone for the rest of the run.
- **Ammo:** kills sometimes drop a magazine for the gun in hand, and always do while that gun carries less than a magazine.
- **Combos:** long kill streaks are called out on screen with a stinger that climbs with them, from Rampage at 10 kills up to Rotline legend at 200; four kills almost at once call a multi-kill. Gun levels, new tiers, boss kills and your fall each have their own sting.
- **Game over:** how the run ended (you died, time ran out, or you held the target round), then its round, score earned, kills, best combo and time survived; try again as the same survivor in the same mode, or quit to the title.

### Settings

The title screen and the pause menu open the settings, which the browser remembers between visits:

- **Ambiance and effects volume:** the ambiance is the town around you: a calm or tense track, the wind gusting through the streets, and now and then something far off (crows, the dead moaning, thunder, a siren, a blast, a helicopter that never lands).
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
| `rich`       | Start with 1,000,000 points: enough to open every station and buy everything |
| `round=N`    | Start at round `N`, such as 5 for the first hound round or 10 for the boss |
| `gun=ID`     | Start every run with a gun in hand, such as `gun=railGun` or `gun=launcher` |
| `mods=IDS`   | Fit mods to that gun, such as `mods=explosive,chain`                        |
| `perks=IDS`  | Start every run with perks, such as `perks=kickback,secondWind`             |
| `defenses=IDS` | Set defenses down around the start, such as `defenses=turret,spikes`      |
| `hold=ID`    | Start every run with a defense in hand, such as `hold=spikes`               |
| `seed=TEXT`  | Build the town from a seed, such as `seed=K3F9QZ`                          |

In endless mode, the `+` and `-` keys add or remove 25 zombies.

### Art

Characters and the town are 3D models from public-domain packs, rendered into three-quarter, 8-direction sprites and map tiles. See [assets/CREDITS.md](assets/CREDITS.md), which also explains how to rebake them and lists where the sounds and music come from.

### The town

The town is built in code, in `src/world/`, from the map art the sprite baker writes to `public/maps/`: `props.tsj` (each prop's image, the base it stands on, whether it's solid or low, and its shadow) and `streets.tsj` (the ground, a street piece per 6 by 6 tile cell).

- `src/world/lattice.ts` is the town's layout: a crossing every 3 cells across and 2 down, with a block of lots between each four.
- `src/world/streets.ts` decides, from the seed and the coordinates alone, how each street runs: gated by a barricade, free (no barricade, inside a quarter of four crossings), or closed into the lot beside it. Every crossing keeps its street toward the start, so the town stays connected. `src/world/districts.ts` picks each quarter's district from smooth noise, which sets those odds and what's left lying around.
- `src/world/lots.ts`, `src/world/plazas.ts`, `src/world/buildings.ts` and `src/world/roads.ts` build each block's lot, square or row of buildings and each crossing's area; `src/world/start.ts` builds the start by hand. A lot's open gaps all face one area, so they never join two areas a barricade keeps apart, and a block of buildings is walled off whole.
- `src/world/plan.ts` grows the town a crossing at a time, the same whatever order it's built in, and places the seed's finds: perk machines, box spots, crates, benches and stands in the rings around the start, then two finds in every sector of the town beyond, at crossings or inside lots.
- `src/world/builder.ts` builds a piece of the town (a *fragment*): street pieces, props placed by their base, walls of containers, and the things the game reads: the player's start, zombie spawns, stands, doors, windows, perk machines, box spots, traps with their terminals and barrels.
- `src/core/fragment.ts` adds fragments to the level one after another: solid props wall off the tiles their base stands on, small ones block with their base alone, and tall ones hide the ground behind them from shots.
- `src/systems/world.ts` builds the town a crossing past what the camera shows, a few pieces a frame, fading each in. `src/art/stage.ts` keeps only the stretch of town near the camera in the scene, so a town grown large costs the engine no more each frame than a small one.

Keep solid props off door and window tiles, and give a stand the ground it's used from in the same fragment or an earlier one. A spawn is active when it's in the player's area, or in a pocket with a window straight into it; spawns behind closed doors wait until those doors open. `pnpm test` checks the town against these rules.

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
