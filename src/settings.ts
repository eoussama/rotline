import { t } from "./core/words";



/**
 * Tuning values for the game, in world units (pixels at 1× zoom) and seconds.
 */
export const SETTINGS = {
  /** The area of the world every screen shows at least, in world units, turned on its side on an upright one; larger screens zoom in */
  resolution: { width: 960, height: 540 },
  tileSize: 32,
  player: {
    radius: 10,
    speed: 150,
    health: 100,
    /** A hit at least this hard makes the player reel, for this many seconds */
    reelDamage: 8,
    reelSeconds: 0.22,
    /** Seconds the player's death plays, in slow motion, before the run ends */
    deathSeconds: 1.4,
    deathSlow: 0.4,
  },
  /** Playing with others */
  crew: {
    /** Going down with a teammate still standing: seconds to bleed out, seconds they hold use to help you up, the share of health you get up with, and seconds nothing touches you then */
    downs: { bleed: 30, help: 3, keep: 0.5, guard: 2 },
    /** How many times faster those who are down bleed once no one stands, and all they can do is pay their own way back up */
    fading: 2,
    /** How near a teammate must stand to help */
    reach: 44,
    /** Seconds someone down holds use to pay their own way back up, with Blood Money */
    pay: 0.8,
    /** Seconds nothing touches someone looking at a fresh hand of the bench's cards, as nothing stops for them, and at most that long once they're done */
    cards: { looking: 6, after: 1 },
    /** What someone who comes into a run that's on starts out with: a share of what the others made so far on average, up to so many points */
    late: { share: 0.4, most: 10_000 },
  },
  zombie: {
    /** How many of the active spawns nearest the player zombies come from, as the town sprawls */
    nearestSpawns: 6,
    /**
     * How far past the screen's edge a spawn must be, in tiles, for zombies to appear there: they
     * never pop up in sight, only creep in from its edges.
     */
    hiddenMargin: 1.5,
    /** How long a walk to the player zombies find their way along, in tiles: those farther stand until they're moved nearer, out of sight */
    pathReach: 80,
    /**
     * Zombies out of sight this many seconds, and farther than this many tiles' walk from the
     * player, move to a spawn nearer, still out of sight, so they never take long to arrive.
     */
    regroup: { seconds: 3, tiles: 36 },
    /**
     * How a zombie digs itself out of the ground where it has to appear in sight, such as behind a window: for how many
     * seconds, or a boss for longer, and how wide the hole it leaves is, as times its body's radius.
     */
    dig: { seconds: 1, boss: 1.4, hole: 1.28 },
    /** Body radius for crowding and walls */
    radius: 9,
    /** Radius bullets hit, matching the visible body, which is wider than the crowding radius */
    hitRadius: 13,
    /** Walking speed at round 1; rounds speed zombies up */
    speed: 55,
    speedVariance: 12,
    /**
     * The fastest a zombie walks, as a share of the player's own speed, however late the round:
     * every regular kind, and hounds
     */
    fastest: { regular: 0.92, hound: 1.12 },
    damage: 10,
    /** Seconds of contact before a zombie's first hit */
    windUp: 0.5,
    attackCooldown: 1,
    /** Seconds a zombie reels after a hit, and how fast it moves meanwhile */
    flinch: 0.18,
    flinchSpeed: 0.35,
    /** Seconds a zombie flashes white when hit */
    hitFlash: 0.06,
    /**
     * How zombies break through props the player set down in their way: stalled this many seconds,
     * getting under this share of their stride the way they head, pressed this close against one
     * ahead, they strike it once per blow for their kind's damage.
     */
    smash: { stallSeconds: 0.3, stallShare: 0.4, reach: 2, blowSeconds: 0.8 },
    /**
     * How zombies get round a small prop that holds them up, such as a barrel or a street light: they
     * look for a way over cells this wide, this far either way, wide and coarse first, then close and
     * fine for a tight gap, and with none, look again after so many seconds.
     */
    detour: { looks: [{ cell: 8, reach: 160 }, { cell: 4, reach: 80 }], retrySeconds: 2 },
    /**
     * How zombies turn on the machines the player set down: one standing within this reach, and
     * nearer than the player, up to so many zombies at a time, a blow at a time. A charge runs a
     * machine over for as many blows at once.
     */
    batter: { reach: 60, attackers: 3, blowSeconds: 1, chargeBlows: 4 },
    /**
     * How zombies break down under wounds: a walker hit under about half its health can burst into
     * the skeleton runner, a badly hurt runner into the crawler. One roll each, rare in round 1 and
     * likelier every round, capped well under the odds of simply dying.
     */
    breakdown: [
      { from: "walker", to: "runner", below: 0.55, chance: 0.04, perRound: 0.025, most: 0.3 },
      { from: "runner", to: "crawler", below: 0.5, chance: 0.04, perRound: 0.025, most: 0.3 },
    ],
  },
  /** Every hit's odds of being critical before any gun, mod or perk adds to them, and how many times as hard one lands */
  crit: { chance: 0.05, times: 2 },
  /** How hits shove zombies */
  knockback: {
    /** A shove keeps `e^-1` of its speed after this many seconds */
    fade: 0.12,
    /** The fastest a zombie is shoved, however many hits stack up */
    most: 420,
    /** Shove of a blast at its center, against a zombie of mass 1 */
    blast: 520,
    /** How fast a blast throws back a player it hurts, for each world unit they stand inside its reach */
    player: 3.4,
  },
  rounds: {
    /** Seconds before round 1 */
    firstBreak: 3,
    /** Seconds between rounds */
    breakSeconds: 8,
  },
  /** Dev mode's zombies without end */
  endless: {
    max: 400,
    spawnInterval: 0.25,
    /** Zombie health in pistol hits */
    zombieHealth: 2,
  },
  /** Big zombies' charges and slams */
  powers: {
    /** Seconds after appearing before a first move */
    firstCooldown: 2,
    /** How much faster than walking a charge goes */
    chargeSpeed: 4.5,
    /** Multiplies a zombie's hit when its charge lands */
    chargeDamage: 1.6,
    /** How much farther than touching a charge still lands, in world units */
    chargeGrace: 4,
    /** How hard a landed charge throws the player back, in world units per second */
    chargeShove: 520,
    slamRadius: 90,
    slamDamage: 45,
  },
  /** A bloater's death: a blast, and what it does to the player */
  bloater: {
    blastRadius: 72,
    blastDamage: 35,
  },
  /**
   * What lies on the ground: how wide what zombies leave is and for how long, and what each does to
   * whoever stands in it. Damage is each second, to the player in health and to zombies as a share
   * of a walker's; `burns` is how zombies catch fire, hit as hard a second; `grip` is the share of
   * their pace the player and their companion keep, and zombies in glue; `chill` how zombies freeze.
   */
  pools: {
    acid: { radius: 34, life: 6, damage: 15, bites: 0.4, grip: 1 },
    fire: { radius: 28, life: 3.5, damage: 14, burns: { seconds: 2, perSecond: 0.2 }, grip: 1 },
    glue: { damage: 0, grip: 0.42 },
    frost: { damage: 0, grip: 0.6, chill: { seconds: 1.6, slow: 0.16, brittle: 1.5 } },
    /**
     * A burst hydrant's water: how it shoots up and runs dry, in seconds; how hard it drives a zombie of
     * mass 1 back at its middle, in world units per second a second, less toward its edge; the share of
     * its pace a boss keeps wading through it; and how hard it still has to shoot to hold anyone back
     */
    water: { damage: 0, grip: 1, rises: 0.3, sinks: 1.5, drains: 1.3, drive: 1300, wade: 0.4, holds: 0.2 },
    /** Seconds between the bites acid takes out of zombies */
    every: 0.25,
  },
  /**
   * What burns around town: how far its flames reach, in world units, and how thick smoke chokes the
   * player: the seconds a breath lasts in it, how many times as fast it comes back, and the damage
   * each cough does and the seconds between them once it's gone.
   */
  fires: {
    reach: 30,
    smoke: { breath: 2.5, recovers: 2, damage: 4, every: 0.7 },
  },
  /**
   * How the cars about town take damage: the share of their health left at which they smoke, and at which they
   * catch fire, how many seconds one on fire has before it blows up, and how many times harder than a zombie a blast
   * hits one. A blown up one leaps off the ground, leaves a fire around it, and burns out by itself.
   */
  cars: {
    smokes: 0.62,
    burns: 0.3,
    fuse: 5,
    blastWear: 1.6,
    /** What a boss's slam and a bloater's death do to one right by them, in pistol hits */
    slamWear: 12,
    bloaterWear: 8,
    /** What a walker's blow does to one in its way, in pistol hits, and how much of what a car takes its wreck does before it falls apart */
    clawed: 0.6,
    scrap: 0.35,
    /** Seconds a blast takes to set off a car it was too much for, and more for each world unit between them */
    chain: { least: 0.12, perUnit: 0.0016 },
    leap: { height: 16, seconds: 0.42 },
    fire: { radius: 78, life: 7 },
    embers: 9,
    /** How close to a car's side to get in, in world units */
    reach: 26,
    /** How empty its tank is once the HUD warns of it, from 0 to 1 */
    low: 0.15,
    /** How well its tires hold on a wet street, as a share of a dry one */
    wetHold: 0.66,
    /**
     * How fast one runs into something, over the ground in world units a second, before it wears for it, how much, in
     * pistol hits for each unit faster, how fast it sounds and feels its worst, and seconds before one that was too much
     * for goes up, for whoever's in or by it to get away
     */
    crash: { from: 150, wear: 0.016, worst: 430, fuse: 1.1 },
    /**
     * Two cars that run into each other: how fast they must meet to be heard, and how much each wears for its own doing
     * and for the other's, as a share of what a wall would do to it, for two as heavy as each other
     */
    ram: { heard: 70, doing: 0.6, done: 3 },
    /** How much speed it loses at once to what gives in its way before that wears it, and is felt */
    felt: 24,
    /**
     * How it runs zombies over: how fast a pickup must go into a walker to fell it, over the ground, how hard that
     * throws it for how fast it went, seconds before it can strike the same one again, how much each wears it, in
     * pistol hits for a walker's weight, and how hard it throws a teammate aside instead, for how fast it went
     */
    runOver: { fells: 220, shove: 1.15, again: 0.5, wear: 0.6, aside: 0.8 },
    /** How fast one goes, over the ground, before jumping off hurts, how much for each unit faster, and how much of its speed whoever jumps keeps */
    jump: { safe: 170, harm: 0.075, keeps: 0.85 },
  },
  powerUps: {
    /** The chance a kill drops one */
    chance: 0.03,
    /** The most that drop in a round */
    perRound: 4,
    /** Points a nuke earns */
    nukePoints: 400,
  },
  traps: {
    /** Seconds a trap runs once switched on */
    seconds: 20,
    /** Seconds it rests before it can run again */
    cooldown: 40,
    /** Seconds between the shocks that deal it */
    shock: 0.25,
  },
  /**
   * A hydrant's burst: how far it reaches, and its damage to zombies at its middle, in pistol hits; and
   * what it takes to burst one: its health, in the same hits, and how much a blast wears off it at its
   * middle, enough to burst it within half its reach
   */
  hydrants: { radius: 96, zombieDamage: 6, wear: { damage: 0, knockback: 0, health: 6, blastWear: 12, rammed: { holds: 130, costs: 0.28, crumbles: true } } },
  box: {
    /** Seconds the box spins before showing its prize */
    spinSeconds: 2.5,
    /** Seconds the prize waits to be taken */
    offerSeconds: 8,
    /** Seconds the box is gone while it moves */
    awaySeconds: 3,
  },
  windows: {
    /** Seconds a zombie takes to tear one board off */
    tearSeconds: 1.2,
    /** Seconds the player takes to nail one board back on */
    rebuildSeconds: 0.6,
    /** Points each board nailed back on costs */
    boardPrice: 10,
  },
  stations: {
    /** How close the player's feet must be to a station's tile center to use it */
    range: 40,
    /** How near the middle of a repair station's bay a car's side must be, over the ground, and how slow the car, to be worked on */
    bay: { reach: 14, speed: 40 },
  },
  labels: {
    /** Labels over stations, machines and the box show fully this close to the player */
    near: 64,
    /** …and hide beyond this, fading between */
    far: 128,
  },
  scoring: {
    killPoints: 10,
    comboWindow: 3,
    comboStep: 0.1,
    maxMultiplier: 5,
    roundBonus: 50,
    /** How many times the usual bonus clearing each special round pays: they have fewer zombies to earn from */
    specialBonus: { hounds: 3, butcher: 2, boss: 2 },
    earlyBonus: 5,
  },
  drops: {
    /**
     * Coins come in tiers worth 1, 10, 100 and 1000, tinted like the gun tiers from bronze to
     * rot. Weak zombies only drop 1s and 10s, the 10s growing commoner each round; bloaters and up
     * can drop 100s, and brutes and the boss 1000s, more often the tougher they are.
     */
    coins: [
      { value: 1, weight: 0.4, perRound: -0.015, minWorth: 0, perWorth: 0 },
      { value: 10, weight: 0.6, perRound: 0.03, minWorth: 0, perWorth: 0 },
      { value: 100, weight: 0, perRound: 0, minWorth: 1.5, perWorth: 0.15 },
      { value: 1000, weight: 0, perRound: 0, minWorth: 4, perWorth: 0.02 },
    ],
    ammoChance: 0.25,
    /**
     * Healing drops: the chance any kill drops a syringe, the chance a medkit drops for each point
     * a zombie is worth from bloaters up, so a brute drops one now and then and a boss always does,
     * and how many times likelier both are while the player is badly hurt
     */
    heals: { syringe: 0.03, medkit: { from: 1.5, perWorth: 0.04 }, wounded: 2 },
    /** How much of the player's most health each heals, and the share of it under which they count as badly hurt */
    healing: { syringe: 0.25, medkit: 0.6, wounded: 0.35 },
    /** Seconds before an uncollected pickup disappears, and a Butcher's cache, which lasts longer */
    life: 20,
    cacheLife: 60,
    /** Pickups blink for this long before disappearing */
    blink: 4,
    magnetRadius: 72,
    magnetSpeed: 420,
    collectRadius: 14,
  },
  /** Carrying small props: how far ahead they're set down, how much they slow the player, and how a throw flies */
  carry: {
    /**
     * How a held thing is drawn: how far its drawn bottom sinks below the top of the player's
     * raised hands, so its base sits in their grip rather than floating over them, and how opaque
     * it is, so the player shows through it.
     */
    held: { sink: 4, opacity: 0.55 },
    /**
     * What can be picked up, by prop: what the prompt calls it, how hard it hits a zombie when
     * thrown, how much it takes to break, in a walker's blows, the color of its broken bits, and how
     * it takes a car running into it: how fast a pickup must go for it to give, and what share of
     * its speed that costs it. Light things mostly knock a zombie back and stagger it; heavy ones
     * hurt. A zombie's health and weight take their share, so a brute shrugs off what fells a walker.
     */
    things: {
      "cone-short": { name: t("cone"), damage: 0.2, knockback: 220, health: 1.5, chips: "#e0662e", rammed: { holds: 0, costs: 0.015 } },
      "cone": { name: t("cone"), damage: 0.4, knockback: 280, health: 2, chips: "#e0662e", rammed: { holds: 0, costs: 0.02 } },
      "wheel": { name: t("tire"), damage: 0.8, knockback: 340, health: 3, chips: "#2b2622", rammed: { holds: 0, costs: 0.04 }, supplies: { part: "tire", count: 1 } },
      "wheels": { name: t("tires"), damage: 1.5, knockback: 400, health: 6, chips: "#2b2622", rammed: { holds: 0, costs: 0.1 }, supplies: { part: "tire", count: 2 } },
      "car-engine": { name: t("engine"), damage: 3, knockback: 440, health: 14, chips: "#565a5e", rammed: { holds: 90, costs: 0.18 }, supplies: { part: "engine", count: 1 }, burden: 0.72 },
      "barrel-plain": { name: t("empty barrel"), damage: 2, knockback: 420, health: 8, chips: "#8b8884", rammed: { holds: 0, costs: 0.08 } },
      // Building blocks: light plastic barriers, and cinder blocks that hold a wall a long while.
      "barrier-plastic-0": { name: t("barrier"), damage: 0.6, knockback: 320, health: 6, chips: "#d8d0c4", rammed: { holds: 0, costs: 0.06 } },
      "barrier-plastic-1": { name: t("barrier"), damage: 0.6, knockback: 320, health: 6, chips: "#d8d0c4", rammed: { holds: 0, costs: 0.06 } },
      "cinder-block": { name: t("cinder block"), damage: 1.8, knockback: 300, health: 14, chips: "#8d877e", rammed: { holds: 130, costs: 0.2, crumbles: true } },
    },
    /** A barrel with something in it, which bursts where it hits instead, or once it's broken */
    barrel: { damage: 0, knockback: 0, health: 2, rammed: { holds: 90, costs: 0.12, crumbles: true } },
    /** How much a throw wears off what's thrown, once it comes to rest */
    wear: 1,
    /** How much a blast wears off things at its middle, less the farther they stand */
    blastWear: 6,
    /** How close to a thing a shooter stands, from the muzzle or the feet, to shoot over it rather than into it */
    shootOver: 24,
    setDown: 22,
    /**
     * How strongly the tile a carried thing is set down on is drawn into line, against how far it
     * is from the tile ahead, in tiles: onto a tile beside what the player set down before, more
     * when it carries their row on, and a tile against a wall holds
     */
    magnet: { placed: 1.25, row: 0.35, wall: 0.9 },
    slow: 0.8,
    throwSpeed: 300,
    throwLift: 170,
    /** How high what a car runs into is sent flying: at least, for how fast it's sent off, and at most, and how fast it tumbles */
    rammedLift: { least: 70, perSpeed: 0.32, most: 230 },
    rammedSpin: 0.03,
  },
  /** The dash on Shift: how long it lasts, how much faster than walking, how long from its start nothing can hurt, and the wait before the next */
  dash: { seconds: 0.3, speed: 3, untouchable: 0.24, cooldown: 1.5 },
  /** The burst every zombie gives as it dies in a volatile round: how far it reaches, its damage to zombies, in pistol hits, and none to the player */
  volatile: { radius: 56, damage: 1.5, playerDamage: 0, sparesCars: true },
  /** How gory kills and wounds are */
  gore: {
    /** Chunks thrown by a kill, at least and at most: heavier hits throw more */
    gibs: { least: 3, most: 9 },
    /** How many times harder than it needed a killing hit must be to burst the body, leaving no corpse */
    overkill: 3,
    /** The chance a kill knocks the head off, and else a limb */
    headChance: 0.22,
    limbChance: 0.2,
    /** Seconds torn-off pieces lie before fading */
    linger: 8,
    /** Zombies hurt below this share of their health drip blood as they walk */
    bleedingBelow: 0.6,
    /**
     * How the killing blow throws a body: its shove times `boost`, at most `most` world units a
     * second. It slides to a stop, keeping `e^-1` of its speed after `fade` seconds, its edge
     * `radius` from its middle; it slams into a wall at `slam` or faster, coming back off it with
     * `bounce` of its speed, and smears the ground every `smearEvery` world units it slides.
     */
    fling: { boost: 1.25, most: 640, fade: 0.18, radius: 6, bounce: 0.18, slam: 110, smearEvery: 14 },
    /** A body slamming into a wall this fast or faster shakes the screen */
    hardSlam: 360,
  },
  /** How guns aim and kick */
  aim: {
    /** The nearest point the mouse can aim a shot at, from the muzzle, in world units */
    closest: 24,
    /** How fast recoil settles once firing stops: higher is quicker */
    recoilSettle: 6,
  },
  /** Full-screen effects over the game */
  post: {
    /** Bloom, with High effects only: how bright a pixel must be to glow, how strongly, and how far the glow spreads (each level twice as wide) */
    bloom: { threshold: 0.86, intensity: 0.8, levels: 4 },
    /** The red flash at the screen's edges on a wound: the least, how much more per point of damage, and how fast it fades per second */
    hurt: { base: 0.35, perPoint: 0.02, fade: 2.2 },
    /** The share of health where the screen starts draining of color and pulsing red, and where it does fully */
    wounded: { from: 0.45, to: 0.15 },
    /**
     * The heartbeat the screen pulses to and the speakers beat with while badly hurt: cycles a
     * second, and where each beat falls in the cycle
     */
    heartbeat: { rate: 1.1, beats: [0, 0.18] },
    /** The white flash over the screen on a blast: how bright, and how fast it fades per second */
    flash: { blast: 0.45, fade: 5 },
    /** How far colors split apart at the screen's edges at most, as a share of the screen, and how fast a split fades per second */
    aberration: { most: 0.012, fade: 2.4 },
    /**
     * Shockwaves rippling out over the screen from blasts: seconds one takes to spread and fade,
     * and as shares of the screen's short side, how far it spreads, how wide its ring is, and how
     * far it bends what's under it at most
     */
    wave: { seconds: 0.6, reach: 0.55, width: 0.06, bend: 0.035 },
    /** The black bars over the top and bottom for cinematic moments: how tall each is at full, as a share of the screen's short side, and how fast they slide, in full slides a second */
    bars: { size: 0.085, speed: 3.5 },
    /**
     * The player's light when the town goes dark, as shares of the screen's short side from
     * the player: where it starts to fall off, where the dark is deepest, and where zombies start to
     * fade from sight, gone by the deepest dark.
     */
    light: { lit: 0.17, dark: 0.42, sight: 0.26 },
  },
  /** How the camera follows the player */
  camera: {
    /** Roughly how many seconds the camera takes to catch up with the player */
    smoothTime: 0.16,
    /** How far ahead the camera looks the way the player aims, in world units */
    aimLead: 40,
    /** How far over the middle the survivor stands on an upright screen, as a share of its height, clear of the thumbs and buttons along the bottom */
    uprightLift: 0.07,
    /** At the wheel: how many seconds ahead of the car the camera looks, how far out it zooms at top speed, and roughly how many seconds it takes to */
    drive: { ahead: 0.36, out: 0.84, smoothTime: 0.6 },
    /** Zooming with Ctrl and the wheel: how much each pixel scrolled zooms, the limits either way, and roughly how many seconds the camera takes to get there */
    zoom: { perPixel: 0.0015, least: 0.75, most: 2, smoothTime: 0.12 },
    /** Looking around once a run is over: how much of the longer side of the screen it moves in a second, how many times closer the stick brings it in one, how far out it zooms, and roughly how many seconds it takes to catch up with a finger */
    look: { speed: 0.6, closer: 2.4, least: 0.55, smoothTime: 0.05 },
    /** How far in tablets and phones start, so the survivor isn't tiny on a small screen: phones, the smallest, the closest */
    touchZoom: { tablet: 1.45, phone: 1.9 },
  },
  /** How what's called out in the middle of the screen takes turns, one at a time, in seconds */
  calls: {
    /** How long each stays up: the least, more for every letter to read, and the most */
    least: 1.3,
    letter: 0.032,
    most: 3.6,
    /** How long a kill streak stays up, and how soon what matters more takes over from it */
    hype: 1.4,
    glance: 0.7,
    /** The rest between two */
    rest: 0.4,
    /** Before a kill streak or burst no bigger than the last is called again */
    repeat: 12,
    /** How long each kind may wait before it's too late to say: an alarm, long enough for two titles and another alarm to pass */
    fresh: { hype: 0.5, news: 90, word: 14, reply: 4, alarm: 8 },
    /** The heat of the fight from which news waits for it to cool */
    hot: 0.35,
  },
  /** Screen shake, hit-stop, damage numbers and blood */
  feel: {
    /**
     * How each gun kicks. The camera: how far a shot throws it back against the aim, in world units,
     * and how much it punches in, as a share of the zoom, for the heavy hitters. The gun: how far back
     * it jumps in the hands, in world units, and how hard it shoves whoever fires it, in world units a
     * second. The shot: how heavy it sounds, from 0 to 1. And how its
     * kills land: how heavy their crunch is, from 0 to 1, and the hit-stop each brings, in seconds,
     * for the guns that hit hard enough to deserve one
     */
    guns: {
      pistol: { kick: 3.6, punch: 0.002, back: 3.4, shove: 0, report: 0.45, weight: 0.45, stop: 0.012 },
      smg: { kick: 2.3, punch: 0, back: 2.2, shove: 0, report: 0.25, weight: 0.3, stop: 0 },
      shotgun: { kick: 9, punch: 0.018, back: 7.5, shove: 70, report: 0.85, weight: 0.85, stop: 0.03 },
      rifle: { kick: 4, punch: 0.002, back: 3.2, shove: 0, report: 0.5, weight: 0.5, stop: 0.012 },
      revolver: { kick: 7.5, punch: 0.012, back: 6.5, shove: 30, report: 0.8, weight: 0.8, stop: 0.035 },
      sawedOff: { kick: 12, punch: 0.026, back: 8.5, shove: 130, report: 1, weight: 1, stop: 0.04 },
      nailGun: { kick: 1.2, punch: 0, back: 1.4, shove: 0, report: 0, weight: 0.3, stop: 0 },
      crossbow: { kick: 3, punch: 0.006, back: 3.4, shove: 0, report: 0, weight: 0.7, stop: 0.025 },
      machineGun: { kick: 2.7, punch: 0, back: 2.4, shove: 12, report: 0.35, weight: 0.4, stop: 0 },
      launcher: { kick: 6, punch: 0.012, back: 7, shove: 50, report: 0.6, weight: 0.7, stop: 0 },
      flamethrower: { kick: 0.4, punch: 0, back: 0.7, shove: 0, report: 0, weight: 0.35, stop: 0 },
      railGun: { kick: 17, punch: 0.04, back: 10, shove: 150, report: 1, weight: 1, stop: 0.05 },
      burstRifle: { kick: 3.4, punch: 0.002, back: 3, shove: 0, report: 0.5, weight: 0.5, stop: 0.012 },
      sweeper: { kick: 7, punch: 0.012, back: 5.5, shove: 40, report: 0.75, weight: 0.75, stop: 0.02 },
      sniper: { kick: 15, punch: 0.032, back: 9.5, shove: 110, report: 1, weight: 1, stop: 0.05 },
      ripper: { kick: 5, punch: 0.008, back: 5.5, shove: 0, report: 0.2, weight: 0.8, stop: 0.02 },
      cryoGun: { kick: 0.4, punch: 0, back: 0.7, shove: 0, report: 0, weight: 0.35, stop: 0 },
      arcCaster: { kick: 1.4, punch: 0, back: 1.3, shove: 0, report: 0, weight: 0.45, stop: 0 },
      vortex: { kick: 9, punch: 0.02, back: 8.5, shove: 80, report: 0.8, weight: 0.9, stop: 0 },
      rocketLauncher: { kick: 11, punch: 0.024, back: 9, shove: 90, report: 0.9, weight: 1, stop: 0.03 },
      minigun: { kick: 1.9, punch: 0, back: 1.8, shove: 9, report: 0.25, weight: 0.4, stop: 0 },
    },
    /**
     * How the gun moves in the hands as it kicks: how much of the kick the body takes with it, as a
     * share, how far up the muzzle climbs with it, as a share, the most shots pile it up to, as times
     * one shot's, and roughly how many seconds it takes to come back
     */
    recoil: { body: 0.32, climb: 0.35, most: 1.7, settle: 0.055 },
    /** Roughly how many seconds a kick takes to spring back */
    kickReturn: 0.07,
    /** How much explosions punch the camera in, as a share of its zoom */
    punch: { blast: 0.035 },
    /** Roughly how many seconds a punch takes to settle */
    punchReturn: 0.12,
    /** The camera's farthest shake at full trauma, in world units */
    maxShake: 12,
    /** How fast shake wanders */
    shakeFrequency: 28,
    /** Trauma drained per second */
    traumaDecay: 1.8,
    /** A shot's kick per point of damage it deals, and the most one shot kicks */
    shotTrauma: 0.2,
    maxShotTrauma: 0.4,
    /** Trauma the player's wounds add per point of damage */
    hurtTrauma: 0.035,
    /** Trauma explosions and big moments add */
    trauma: { blast: 0.8, slam: 0.85, bigKill: 0.55, bossKill: 1, pulse: 0.3, thud: 0.14 },
    /**
     * What the player feels in their hands: how hard something shakes for a phone or gamepad to, at the
     * least, how hard any blow and anything bought do, and how many milliseconds each lasts, from the lightest to the hardest
     */
    rumble: { least: 0.1, hurt: 0.4, buy: 0.15, phone: { least: 12, most: 110 }, pad: { least: 60, most: 280 }, kick: { least: 40, most: 90 } },
    /** Seconds of hit-stop for big moments */
    hold: { blast: 0.05, slam: 0, bigKill: 0.06, bossKill: 0.35, pulse: 0, thud: 0 },
    /** How fast the world runs during a hit-stop */
    holdSlow: 0.05,
    /**
     * Blows that land in person: a melee swing's hit-stop and trauma, and a kill that bursts the
     * whole body's
     */
    strike: { stop: 0.045, trauma: 0.14 },
    overkill: { stop: 0.035, trauma: 0.12 },
    /** The hit-stop as a chainsaw's teeth bite, a cut at a time, and the shudder it keeps up */
    sawing: { stop: 0.012, trauma: 0.24 },
    /** The least seconds between two ticks of hits landing, and between two kills' crunches */
    tickGap: 0.05,
    crunchGap: 0.025,
    /** How a hit squashes a zombie: seconds it springs for, and how far, the least and the most, as a share of its size */
    squash: { seconds: 0.2, least: 0.06, most: 0.2 },
    /**
     * Slow motion for the run's big moments: how fast the world runs at its deepest, how many real
     * seconds it holds there, and how long it takes to ease back. The last kill of a round, a boss
     * felled, a second wind, a nuke.
     */
    slowMotion: {
      lastKill: { speed: 0.15, hold: 0.55, ease: 0.5 },
      bossKill: { speed: 0.1, hold: 1, ease: 0.8 },
      secondWind: { speed: 0.2, hold: 0.45, ease: 0.5 },
      nuke: { speed: 0.2, hold: 0.4, ease: 0.45 },
    },
    /** Seconds the black bars stay over the screen for cinematic moments: the last kill, a boss felled, a boss arriving */
    bars: { lastKill: 1.1, bossKill: 1.8, arrival: 2.4 },
    /** Seconds kills count toward a burst: those this close together make a multi-kill */
    multiKillWindow: 0.5,
    /**
     * How hot the fight runs, which drives the music and the screen: seconds a kill takes to fade
     * from the count of kills lately, the count and the zombies close by (within `nearRadius`) that
     * count as all of it, each signal's share, and how fast heat rises and cools, per second
     */
    heat: {
      memory: 2.5,
      fullKills: 7,
      fullNear: 12,
      nearRadius: 160,
      weights: { kills: 0.55, combo: 0.3, near: 0.3, danger: 0.25, boss: 0.25 },
      rise: 1.6,
      fall: 0.22,
    },
    /**
     * Blasts near the player: how far out, in blast radii, they still ring the ears and dull the
     * sound, and how close, as a share of that, they must be to ring
     */
    blastNear: { radii: 2.5, ring: 0.45 },
    /** What a pistol hit shows as in damage numbers */
    damageScale: 10,
    /** Seconds a damage number floats */
    numberSeconds: 0.7,
    /** Seconds a zombie's name and health bar stay up after it's hurt or the mouse leaves it */
    tagSeconds: 2,
    /** How much of a zombie the dark must leave showing for a hit on it to show its number */
    litNumbers: 0.35,
    /** Seconds after a hit that the next adds to its number */
    stackWindow: 0.3,
    maxNumbers: 48,
    /** Seconds a mark on the ground lasts before fading */
    decalLife: 30,
    /** Seconds the marks tires leave last before they fade */
    treadLife: 9,
    /** Trauma each drum beating a round in adds, at full strength */
    drumTrauma: 0.28,
  },
  /** Particles, debris, marks and corpses */
  fx: {
    /** How thrown pieces fall, bounce and slide, in world units and seconds */
    debris: { gravity: 950, bounce: 0.42, friction: 0.6, drag: 7, rest: 14 },
    /** How pickups hop out of a kill */
    pickupHop: { gravity: 1100, bounce: 0.38, friction: 0.55, drag: 7, rest: 14 },
    /** The most of each kind of effect at once, on full and lighter effects */
    most: {
      high: { debris: 260, decals: 220, treads: 420, corpses: 40 },
      low: { debris: 80, decals: 90, treads: 140, corpses: 10 },
    },
    /** How many particles lighter effects draw, as a share of full */
    lowParticles: 0.45,
  },
  audio: {
    /** Seconds the music takes to crossfade between moods */
    fadeSeconds: 2.5,
    /** The wind under everything: how loud it blows, how much of that it swells and drops in gusts, and over how many seconds */
    bed: { level: 0.55, gust: 0.45, gustSeconds: 11 },
    /**
     * Far-off sounds of the town: seconds between them, at random up to twice this; how muffled
     * they come, as the highest pitch let through, in hertz; and how far to either side they can
     * sound, from 0 for straight ahead to 1 for all the way
     */
    distant: { every: 9, muffle: 1800, spread: 0.85 },
    /**
     * The weather: how loud each of its sounds is at its loudest, how long thunder takes to follow a
     * bolt from the far side of town, in seconds, and how loud it is from there and from overhead
     */
    weather: { rain: 0.34, crickets: 0.05, crackle: 0.3, drone: 0.2, thunder: { late: 2.2, far: 0.6, near: 1.7 } },
    /** Seconds between groans from the horde, at random up to twice this */
    groanEvery: 4,
    /** How far apart footsteps fall, for the player and for zombies */
    playerStride: 34,
    zombieStride: 30,
    /** How far away the player hears zombies' footsteps and landing casings */
    hearing: 240,
    /** The street's echo: a short tail with slaps off the walls around, and how loud it comes back */
    echo: { seconds: 1.3, decay: 4.2, reflections: [{ at: 0.045, gain: 0.35 }, { at: 0.083, gain: 0.22 }, { at: 0.131, gain: 0.12 }] },
    echoReturn: 0.5,
    /** The low thump under heavy sounds: the pitch it drops from and to, in hertz, and its length */
    thump: { from: 120, to: 42, seconds: 0.18 },
    /** How much slow motion at its deepest lowers the pitch of what's heard through it, as a share */
    slowedPitch: 0.4,
    /** The announcer: about how many seconds a line takes to say, and how far the ambiance dips under it */
    voice: { seconds: 1.6, duck: 0.6 },
    /**
     * How the mix is driven. The muffle: the highest pitch let through when everything's dull and
     * when it's clear, in hertz, how fast it clears per second after a blast, and how dull a bad
     * wound and slow motion leave it at their worst. The duck: how far big moments dip the ambiance
     * at most, and how fast it comes back per second. The fight's track while the fight runs cold:
     * the highest pitch let through, and how loud it plays, as a share of hot.
     */
    mix: {
      muffle: { closed: 280, open: 20000, recover: 0.9, wounded: 0.55, slowed: 0.75 },
      duck: { depth: 0.65, recover: 0.8 },
      heat: { cold: 2200, coldLevel: 0.72 },
    },
    /**
     * The synthesized voices. A boom: its sub's pitch from and to, in hertz, its length, and how
     * loud the rumble under it is. A hit's tick: how loud, and its ring's pitch. A kill's crunch: how
     * loud, its ping's pitch, and how hard its thump. A whoosh: how loud, and the lowest and highest
     * of its sweep. A heartbeat: how hard, and its pitch. The ring in the ears: how loud, its pitch,
     * and how long it takes to fade.
     */
    synth: {
      boom: { from: 78, to: 26, seconds: 1.1, rumble: 0.5 },
      tick: { level: 0.16, tone: 2300 },
      crunch: { level: 0.32, ping: 1760, thump: 0.45 },
      whoosh: { level: 0.32, low: 160, high: 3200 },
      heartbeat: { level: 0.85, pitch: 62 },
      ring: { level: 0.05, pitch: 3900, seconds: 2.2 },
      /**
       * A war drum: its skin's pitch from and to, in hertz, how long it booms, and how loud the
       * stick's slap is. The drums that beat a round in: when each hit lands, in seconds, and how hard.
       */
      drum: { from: 150, to: 44, seconds: 0.5, slap: 0.35 },
      warDrums: [{ at: 0, strength: 0.75 }, { at: 0.42, strength: 0.8 }, { at: 0.84, strength: 0.95 }, { at: 0.98, strength: 1 }],
      /**
       * A shot's weight, under its recording: how loud, the pitch its low punch falls from and to, in
       * hertz, and how loud the air it throws and the crack ahead of it are, as shares
       */
      gunshot: { level: 0.62, from: 190, to: 40, body: 0.5, crack: 0.22 },
      /** A critical hit's bell: how loud, and its pitch, in hertz */
      crit: { level: 0.17, pitch: 2640 },
      /** A chainsaw's motor: how loud, and its pitch idling and cutting, in hertz */
      motor: { level: 0.13, idle: 62, cutting: 94 },
      /** A spinning gun's barrels: how loud at full speed, and their pitch as they start and at full speed, in hertz */
      whir: { level: 0.05, from: 70, to: 310 },
      /** A boat's diesel, and a car's engine: how loud up close, from barely turning over to flat out, its pitch and its strokes, and how bright it sounds, in hertz, and how many seconds it takes to pick up */
      engines: {
        boat: { level: 0.34, pitch: [44, 62], beat: [5.5, 12], tone: [260, 620], lag: 0.3 },
        car: { level: 0.24, pitch: [38, 132], beat: [12, 44], tone: [300, 1250], lag: 0.06 },
      },
      /** Tires sliding over the street: how loud up close, the two notes they sing, and the scrub under them, in hertz */
      squeal: { level: 0.5, low: 880, high: 1340, scrub: 2100 },
      /** A burst hydrant's water: how loud up close, and its rush and its splash, in hertz */
      gush: { level: 0.3, rush: 520, splash: 2600 },
      /** The least time between two zaps, in seconds, so a held stream of lightning crackles rather than screams */
      zapGap: 0.045,
      /** A call's hit: its chord's root, in hertz, how loud the chord is, and how long it rings */
      hype: { root: 82, level: 0.2, ring: 0.85 },
      /** Healing's chime: how loud, and its first bell's pitch, in hertz */
      heal: { level: 0.16, root: 784 },
      /** A call to the team: its first note, how far apart and how long its notes are, in seconds, and what's kept of their edge */
      call: { level: 0.2, root: 392, beat: 0.12, seconds: 0.24, bright: 1500 },
      /**
       * A beast's growl as it readies to strike: how loud, how much of it is the rasp of its throat, how fast
       * that flutters as it starts and as it lunges, in hertz, and how bright it gets
       */
      growl: { level: 0.3, rasp: 0.5, flutter: [21, 34], bright: [260, 900] },
      /** A saw revved up to strike: how loud, and its pitch from idling to flat out, in hertz */
      rev: { level: 0.2, from: 58, to: 132 },
      /** Acid welling up a throat: how loud, how many bubbles a second, their pitch, in hertz, and how loud the wet under them is */
      gurgle: { level: 0.24, bubbles: 17, pitch: [130, 340], wet: 0.7 },
      /** Earth stirring: how loud, and what's kept of it, in hertz */
      rumble: { level: 0.85, tone: 135 },
      /** Stone breaking: how loud, in how many pieces, and over how many seconds */
      crumble: { level: 1.1, pieces: 9, seconds: 0.5 },
      /** The dread before a scream: how loud, and the two notes that climb against each other, in hertz */
      dread: { level: 0.07, notes: [[311, 587], [330, 659]] },
      /** The gravecaller's dirge: how loud, how bright, and its notes, in hertz, two of them too close for comfort */
      dirge: { level: 0.1, bright: 620, notes: [55, 58.3, 82.4] },
    },
  },
  aimAssist: {
    /** The widest correction, in radians, for touch aiming at full strength */
    angle: 0.44,
    range: 420,
  },
} as const;
