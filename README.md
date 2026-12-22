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

| Action       | Keyboard and mouse                       | Gamepad     | Touch                      |
| ------------ | ---------------------------------------- | ----------- | -------------------------- |
| Move         | WASD or arrow keys                       | Left stick  | Drag on the left half      |
| Aim          | Mouse                                    | Right stick | Drag on the right half     |
| Shoot        | Left click or Space                      | RT          | Push the right stick far   |
| Melee        | Right click or V (hold to keep swinging) | RB (hold)   | Blade button               |
| Dash         | Shift                                    | B           | Dash button                |
| Grenade      | G                                        | LB          | Grenade button             |
| Sensor bomb  | F                                        | LT          | Bomb button                |
| Start early  | N, during a break                        | View        | Start now, over the prompt |
| Swap guns    | Q or mouse wheel                         | Y           | Swap button                |
| Zoom         | Ctrl + wheel, or pinch a trackpad        | —           | —                          |
| Reload       | R (turns what you carry)                 | X           | Reload button              |
| Use          | E (also picks up and sets down props)    | A           | Tap the prompt             |
| Rebuild      | Hold E                                   | Hold A      | Hold the prompt            |
| Pick upgrade | 1, 2, 3, or arrows and Enter             | D-pad and A | Tap a card                 |
| Pause        | Esc or P                                 | Start       | Pause button               |
| Menus        | Arrows or WASD, Enter, Space             | D-pad and A | Tap                        |
| Menu back    | Esc or Backspace                         | B or Start  | Back button                |
| Game over    | Arrows and Enter                         | D-pad and A | Tap a button               |

In settings, left and right turn the highlighted volume or aim assist down or up.

Phones and tablets play either way up, and turning one mid-run carries on where it was. Held upright, the thumbs have the bottom corners, with the gun between them and three buttons over each. The buttons show the grenades, bombs, other gun and melee weapon you carry, and how many are left; one with nothing to use goes away.

## How to play

Before a run, pick who to play and how:

- **Survivors:** Sam starts with 500 points and an extra grenade; Lis moves 15% faster and starts with an SMG; Matt has 40% more health, swings 50% harder and starts with a bat; Shaun reloads 30% faster and starts with a shotgun. Perks build on what a survivor has.
- **Modes:** Survival, holding the line as long as you can; Against the clock, scoring all you can in 12 minutes; and Target round, clearing round 15 to win. The round line shows the time left or the round to reach.

Survive rounds of zombies in a walled-off town. Each round brings more of them, and tougher ones, with a short break in between. The first rounds come quickly, and you can cut any break short to start the next round now, for a bonus that grows with the time skipped and the round.

- **The town:** you start at the central crossing. Barricades close off the four roads and the four container lots around it; pay to open them (500 points a road, 750 a lot, dearer farther out), but zombies then come from those parts too. Past the start, the town is generated as you go, a long way out, and walled off where it finally ends: open downtown blocks where streets loop round squares and parking lots, roadworks and wreck-strewn strips, and slums and industrial yards whose streets close into alleys, bends and dead ends. Lamp posts, traffic lights, sign gantries and water towers mark the districts. Lots come walled or fenced, small or as wide yards, with one way in or several: barricades to pay for, or gaps left open, the first always on the side you come from. Some blocks are built up instead, shops and offices downtown, houses with fenced backyards, factories by the yards, fronting the street with every gap fenced off; and some squares are parks of lawns, trees, hedges, benches and a dry fountain. Perk machines, upgrade benches, supply crates, box spots and weapon stands turn up all over the town, every few crossings, at crossings and inside lots, so there's always something worth finding farther out; the perks that change how you fight start a ring or two out.
- **Seeds:** every town grows from a seed. Play builds a random one; Load seed replays a town by its seed, and Try again keeps it. The seed shows on the pause and game-over screens; click it to copy.
- **Windows:** zombies climb in through boarded gaps in the walls, stopping to tear the boards off first. They climb over the window's low sill, which stops you: only doors open new ground. Stand at a broken window and hold Use to nail boards back on, for 10 points a board; you can't while a zombie is climbing through.

- **Zombies:** they arrive from out of sight, from lots behind windows, and stragglers left far behind catch up unseen. Walkers from the start; then runners (fast and fragile, round 2), crawlers (low to the ground and hard to hit, round 3), bloaters (they burst when killed and leave acid that burns, round 4), spitters (bloated green, they hang back once they see you and spit acid that burns where it lands, round 6), brutes (armored in front, and they charge in a straight line after a red warning, throwing you back if it lands; never through a boarded window, round 8) and screamers (pale and fragile, their scream sends every zombie around into a red-glowing frenzy, round 9). From round 8 on, a zombie now and then comes as an elite, tougher and worth three times the points, glowing in its color: armored (blue-gray, takes half damage), fast (yellow), explosive (orange, bursts when it dies) or splitting (violet, splits in two when it dies); more of them the later the round.
- **Special rounds:** every 5th round is a hound round, a fast pack of dogs, bigger each time; clearing it refills all your ammo. The 7th of every ten brings the Butcher, a mini-boss with a health bar that charges and slams, along with most of a wave; it drops a gilded cache that opens the upgrade picker where you stand, for free. Every 10th round brings a boss with a health bar, with a red warning before each move, taking turns: the Hulk, blood-red, charges, slams the ground and hurls rubble in a fan; the Matriarch, a vast green spitter, sprays acid in fans and calls bloaters to her. Hounds bark, growl when hit and whine as they fall. With fewer zombies to earn from, clearing a special round pays more: three times the usual bonus for hounds, twice for the Butcher and the boss.
- **Round modifiers:** from round 4, a regular round now and then comes with a twist, never two in a row, named under the banner in its color during the break before it, so you can get ready, and beside the round while it lasts. Each makes the round harder one way and pays for it another: Blood Moon (a third or more of the horde comes as elites, every coin doubled, under a red sky), Rush Hour (half again as many, coming twice as fast, for a triple clear bonus), Stampede (nothing but runners, and more of them, for half again the points) and Heavyweights (fewer zombies, twice as tough, every coin doubled). Milestones unlock more: Volatile (every zombie bursts as it dies, setting off those around it but never hurting you, for half again the points), Bounty (one zombie glows gold; fell it for 1,000 points and a medkit), Golden Hour (every coin tripled, zombies a quarter tougher) and Lights Out (the town falls dark past arm's reach and hides every zombie out there, name tag and all, until it comes close, for double points).
- **Milestones:** some feats unlock something for every run after, called out the moment you reach them: reaching round 5 (Deep Pockets: start with 250 more points), felling the Butcher (Field Kit: a grenade and a sensor bomb more), reaching round 10 (Volatile rounds), felling the Hulk (Bounty rounds), evolving a gun (Steady Hands: reload 10% faster), a 100 kill streak (Golden Hour rounds), reaching round 20 (Lights Out rounds) and felling the Matriarch (Hardened: 10% more health). The boons are kept small: each helps, none decides a run. Records on the title screen lists every milestone, and the ones reached.
- **Pace:** the first rounds come quick and full, ten zombies to start; each round sends more, tougher and faster ones, and past round 15 they toughen more slowly while elites grow more common, so late rounds stay fights rather than turning zombies into sponges. New kinds of zombie come one a round at most, never on top of a hound pack or a boss. Past round 10, by when perks and upgrades have toughened you too, their blows land a little harder each round, up to three quarters more; charges, slams and acid, which hit hard already, never do. However late the round, no zombie but a hound walks as fast as you, and a hound only a little faster.
- **Score:** points for every kill (more for tougher zombies), a combo multiplier that grows with quick kills and resets when you stop (shown on the score), and a bonus for clearing a round that grows with every round. Time alone earns nothing.
- **Coins:** every kill drops a coin; walk near it to collect, and coins picked up in a quick run climb in pitch. Everything left lying about flies to you when a round is cleared. Coins come in tiers, colored like the gun tiers: bronze (1 point), silver (10), gold (100) and rot (1,000). Weak zombies only drop bronze and silver; bloaters can drop gold, and brutes and the boss rot, more often the tougher they are.
- **Spending:** your score is also your money, rolling up as points come in, with what came in lately shown under it. Spend it on weapons, ammo, upgrades and doors; stations open once you've earned enough this run, and stay open after you spend. Walk up to one and its prompt shows what it sells, the key to press and the price; short of points, the price turns red with how many more you need, and a station not open yet shows how near you are to opening it. What you pay floats up off the price.
- **Weapons:** you start with a pistol and a knife, and carry up to two guns and one melee weapon. Each gun has its own ammo. Shots fly from the muzzle to the point under the mouse, marked by a crosshair whose gap shows how far shots can stray there and which flashes on hits (red on kills); held fire widens each gun's spread with recoil (the SMG most, the shotgun not at all), which settles once you let go. Melee swings show their reach and width as a slash or a thrust.
- **Guns:** walls sell the pistol, SMG, shotgun and assault rifle near the start, then farther out a revolver (heavy single shots that pass through), a sawed-off (two shells of wide buckshot), a nail gun (fast nails that glance off walls), a crossbow (a bolt through a whole line), a machine gun (spins up to a storm of fire and slows your walk while you fire) and a grenade launcher (shells lobbed to the point you aim at that burst, and hurt you too). Only the mystery box gives the flamethrower (a short stream that sets zombies burning) and the rail gun (hold to charge, then a beam through everything in line). Each gun kicks, flashes and sounds its own way.
- **Grenades and sensor bombs:** G throws a grenade toward your aim: it arcs there, lands and goes off a moment later. F plants a sensor bomb at your feet: it arms after a second, blinks, and blows when a zombie steps near. You start with 2 grenades and a bomb and carry up to 4 and 3. Max ammo and clearing a hound round top both up, stands sell full loads (350 points for grenades, 450 for bombs), and the mystery box can hand you either. Blasts set off other explosives in reach.
- **Dash:** dash a short way the way you move, or the way you aim while standing still; nothing can hurt you mid-dash. It recharges in 1.5 seconds, shown by the bar under your health. With the Footwork perk you can dash three times in a row, the bar split in three, each spent dash coming back in turn.
- **Carrying:** walk up to a traffic cone, a tire or a stack of them, a plastic barrier, a cinder block, a blue barrel or a red explosive barrel and press Use to lift it over your head. You walk slower and can't fight or dash while carrying. Reload turns a plastic barrier a quarter turn, to lie along a row or across it. While you carry it, a faint copy shows on the tile it would be set down on, with the tile marked on the ground, and a sight on the ground shows where a throw would land, red for an explosive barrel. The tile is drawn into line with what you set down before, so a wall goes up in a clean row without lining each piece up by hand; the mark turns yellow when it lines up with your wall or stands against the town's. Use again sets it down on that tile, and Shoot throws it at the first zombie in its way: a cone only knocks it back and staggers it, tires and barrels hurt, and an explosive barrel blows up where it hits or lands. Tougher zombies take less from a throw, and heavier ones are knocked back less. A prop you set down takes its whole tile, so a row of them walls off a gap with nothing to slip through; zombies held up by your wall stop and smash through it, a brute much faster. They leave the town's own clutter be. Every throw, blow, shot, swing and nearby blast wears a prop down, cracking, darkening and chipping it as it goes, until it breaks for good: a cone lasts a couple of throws or pistol shots, a barrel holds a crowd off a while, and a cinder block longest of all. Shots fly over the props you stand right at, so you can fire over your own wall, and a swing that catches a zombie spares the props around it. Props go back where they stood on a new run.
- **Wounds:** zombies bleed as they weaken, and kills burst into blood and torn chunks, sometimes a head or a limb; a kill three times harder than it needed bursts the whole body, leaving no corpse. The killing blow throws the body the way it went, the lighter the farther: it slides, smearing blood, and slams into a wall with a thud and a splash, pooling where it comes to rest. Blasts light the screen white for an instant and send a shockwave rippling over it, unless Screen shake is off; one close by dulls every sound for a moment and leaves your ears ringing. Hits squash a zombie for an instant, your own hits tick and your kills crunch, rising in pitch with the combo, and heavy guns, melee blows and kills that burst a body hold the world still for a beat. A badly hurt walker can lose its flesh and keep coming as a runner, and a hurt runner can lose its legs and crawl on.
- **Knockback:** shots and swings shove zombies back, the heavier ones less: a hound flies, a brute barely budges, and the boss stands firm. Hit zombies also reel for a moment.
- **Name tags:** point the mouse at a zombie to see its name over its head, an elite's in its own color, with a health bar that shows what a hit just took. A zombie you hurt shows its tag too; it slips away two seconds after.
- **Cover:** low props such as hydrants, low barriers and couches block your way but not your bullets; the props you can carry take your shots instead. Tall ones such as containers and cars also hide the ground behind them from your shots, unless you stand behind them yourself; they turn see-through while they hide you.
- **Wall stations:** each sells a gun, a melee weapon, or a full load of grenades or sensor bombs, and opens once you've earned the points shown on it this run. The first grenade stand is in the lower right lot by the start; more stands of both turn up around town. Buying a gun with both slots full replaces the one in hand. At a gun you already carry, the same station refills its ammo.
- **Upgrade bench:** pay to level up the gun in hand, then pick one of three upgrades, such as more damage, a faster trigger, bullets that pass through zombies or stopping power (more knockback). The cards deal out under the gun and the level it reaches; each shows the stat it changes, before and after and by how much, and the ranks taken. Pick with the number keys, the arrows and Enter, a gamepad, or a click or tap. Changed your mind? Cancel (Esc, or B on a gamepad) gives back what the bench took; a pick from the Butcher's cache is free, so it can't be cancelled. Guns level up without end, each level dearer than the last, and change color as they climb, each new tier making every hit land 18% harder on top of its upgrades: bronze from level 1, silver from 5, gold from 10, rot green from 15, blood red from 25, then void violet from 40. Reaching silver, and every tier after, the bench offers mods instead: rules the gun's shots follow for good, such as ricochet rounds, burning hits, explosive tips, splinter shots that split on a kill, hits that arc to the zombies nearby, frost that slows, a heavy last round in each magazine, kills that put a round back, cluster or heavy shells, wildfire that spreads from the burning dead, or a longer nozzle. Each gun is offered the mods that fit how it fires, and a gun that skipped past a tier is still owed its mod. A gun with the right mod, carried by a survivor with the right perk, can evolve at the bench into a stronger form that glows cyan whatever its level; the picker always shows what the gun evolves into and what it still needs: the pistol's explosive tips and Heavy Hitter make a Hand Cannon, the SMG's arc rounds and Quick Hands a Stormcaller, the shotgun's dragon's breath and Afterburner a Dragon's Maw, the rifle's splinter shot and Fleet Foot a Hydra, the revolver's hammer round and Bloodthirst a Widowmaker, the sawed-off's frost rounds and Kickback a Blizzard, the nail gun's ricochet rounds and Pack Mule a Pinball, the crossbow's explosive tips and Second Wind a Siege Bow, the machine gun's scavenger and Tough Skin a Bottomless, the launcher's cluster shells and Kickback a Carpet Bomber, the flamethrower's wildfire and Afterburner an Inferno, and the rail gun's arc rounds and Second Wind a Godspear.
- **Perk machines:** lit dispenser cabinets, each in its perk's color with its emblem on the screen, that sell lasting boosts for the run: Quick Hands (reload 40% faster), Tough Skin (75% more health), Fleet Foot (move 20% faster), Pack Mule (carry a third gun), Heavy Hitter (double knockback) and Lifeline (after a few seconds unhurt, slowly heal back up to 40% of your health; a Lifeline machine is always near the start). Farther out, machines sell perks that change how you fight: Bloodthirst (kills heal you), Afterburner (your dash sets the zombies it passes alight), Kickback (reloading blasts the zombies around you back), Footwork (dash three times in a row) and Second Wind (once a round, a killing blow leaves you standing with a third of your health, untouchable a moment, as a blast throws the zombies back). Once you own a perk, its machine sells its second rank, stronger and dearer: Quick Hands II reloads 55% faster, Tough Skin II gives 150% more health, Fleet Foot II moves you 30% faster, Heavy Hitter II triples knockback, Bloodthirst II heals twice as much, Afterburner II and Kickback II reach wider and hit harder, Second Wind II leaves you more health and guards you longer, Footwork II gives four dashes in a row, and Lifeline II heals sooner and faster, up to 70%. Pack Mule has one rank.
- **Mystery box:** pay 950 points to spin, 50 more each round, for a random prize: a gun that comes already upgraded, one or two upgrades in the first rounds and one more every five rounds, a melee weapon no wall sells (a spiked guitar or a saw bat), or a full load of grenades or sensor bombs, never ones you're already full of. Its reel slows down until it lands on the prize with a burst, and a countdown shows how long you have to take it before it vanishes. After a few spins the box moves somewhere else in town.
- **Healing:** health doesn't come back on its own; Lifeline brings some back, and zombies now and then drop something that heals: a syringe (a quarter of your health) from any of them, and a medkit (more than half) from the tougher ones, more often the tougher they are, and always from a boss. Both come likelier while you're badly hurt. At full health they wait on the ground, faded, instead of being wasted, until you're hurt or they fade away.
- **Power-ups:** kills now and then drop a glowing disc, drawn to you like coins once you're near: double points and instakill (30 seconds each), max ammo (refills every gun) and nuke (every zombie but a boss drops dead).
- **Defenses:** olive supply crates around the town, one of spike strips near the start and one of sentry turrets a little farther, sell defenses that come straight into your hands: a sentry turret (shoots the nearest zombie it sees), a spike strip (shreds and slows what crosses it), a flame vent (bursts into flame, setting alight everything around, when a zombie steps on it) and a blade trap (spinning blades shred all around and throw zombies back). Carry it where you want it, with its outline shown faintly in the nearest clear spot ahead, turn a spike strip or a flame vent a quarter turn with Reload, and press Use to set it down; while you hold it you can't fight or dash. Walk up to one you've set down and press Use to pick it up and move it. Each works on its own, wearing down with what it deals (every shot, every burst, every zombie shredded), looking more battered as it goes until it breaks apart. They hit harder the later the round you set them down in. Each one bought makes the next of its kind dearer by two fifths for the rest of the run. Zombies fight back: up to three at once turn on a turret or a blade trap nearer to them than you are and beat on it, a brute's or a boss's charge runs over any defense in its way, and zombies' blasts, acid and slams wear down those they reach. Your own explosives never harm them.
- **Traps and barrels:** pay at a roadside terminal to make the cut power cables across a road live; they shock zombies that cross them, burning the weak ones down while brutes stagger through hurt, and burn you too. Shoot or hit a red explosive barrel to blow up the zombies around it; a charging brute or a bursting bloater sets one off too, and one barrel's blast sets off the next. A barrel that blows up is gone for the rest of the run.
- **Ammo:** kills sometimes drop a magazine for the gun in hand, and always do while that gun carries less than a magazine. The weapon panel shows each round in the magazine under the count (a bar for the biggest magazines), emptying as you fire and filling back up as you reload; the count kicks with every shot, warms to orange when the magazine runs low, and turns red once it's empty. The slots over it show your grenades, sensor bombs, other gun and melee weapon, each with its key.
- **Combos:** long kill streaks are called out on screen with a heavy hit that climbs with them, hotter and bigger the longer the streak, from Rampage at 10 kills through Dominating, Unstoppable and Final stand up to Last man standing at 200, each said aloud by an announcer; a fuse under the multiplier burns down to show how long the combo has left. Bursts of kills almost at once are called out too, each slowing the world for a beat: Elimination at 4, Annihilation at 7 and Eradication at 12. The announcer also calls a run's start and its first kill, a boss arriving and falling, a second wind, and how the run ends. Gun levels, new tiers, boss kills and your fall each have their own sting.
- **Heat:** the fight heats up with quick kills, a long combo, zombies pressing close, low health and a boss on the field. The hotter it runs, the more the fight's music opens up and swells, the richer the colors, and in the thick of it the screen's edges and the multiplier burn. Badly hurt, the world dulls and drains of color as your heart pounds.
- **Big moments:** a round's last kill plays out in slow motion under black bars as the round is cleared; a boss felled, a second wind and a nuke slow the world too, and a boss arriving to lead its round brings the bars down as it roars. Each round opens with a war horn over the town as drums beat the horde in.
- **Game over:** how the run ended (you died, time ran out, or you held the target round), where it placed among the mode's best runs, and what it unlocked; then its round, score earned, kills, best combo and time survived, and how it went in detail: accuracy, bullets fired, favorite gun, melee hits, elites and bosses felled, grenades thrown and bombs set, damage taken and health restored, upgrades, mods, evolutions and best gun level, perks bought, doors opened, box spins, points spent and modifier rounds cleared. Try again as the same survivor in the same mode, or quit to the title.
- **Records:** the title screen's Records lists each mode's five best runs, by score earned, with the round, survivor and day, and every milestone. The browser keeps them, ten a mode, on this device only; runs with a testing switch on count toward neither.

### Settings

The title screen and the pause menu open the settings, which the browser remembers between visits:

- **Ambiance and effects volume:** the ambiance is the town around you: a calm or tense track, the wind gusting through the streets, and now and then something far off (crows, the dead moaning, thunder, a siren, a blast, a helicopter that never lands).
- **Touch aim assist:** how hard aiming with a thumb is pulled onto zombies, or off.
- **Screen shake:** shake, each shot's kick, the camera's punch on big blasts, the white flash, shockwaves rippling over the screen and colors splitting at its edges; off by default when the device asks for reduced motion.
- **Damage numbers:** the numbers that float up from zombies as they are hit.
- **High effects:** the full load of particles, debris, blood and corpses, and bloom on bright light; off by default on phones and tablets, for a lighter load.
- **Show FPS:** the frame rate in the top corner, over the count of kills and zombies still up; off by default.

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
| `modifier=ID` | Every regular round comes with a modifier, such as `modifier=lightsOut` or `modifier=bounty` |
| `seed=TEXT`  | Build the town from a seed, such as `seed=K3F9QZ`                          |

In endless mode, the `+` and `-` keys add or remove 25 zombies. A run with any switch but `seed` on reaches no milestones and isn't kept among the records.

### Art

Characters and the town are 3D models from public-domain packs, rendered into three-quarter, 8-direction sprites and map tiles. See [assets/CREDITS.md](assets/CREDITS.md), which also explains how to rebake them and lists where the sounds and music come from. The sounds and music are public domain too, except the announcer's voice, by VoiceBosch, which is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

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
