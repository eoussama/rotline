/**
 * Tuning values for the game, in world units (pixels at 1× zoom) and seconds.
 */
export const SETTINGS = {
  /** The area of the world every screen shows at least, in world units; larger screens zoom in */
  resolution: { width: 960, height: 540 },
  tileSize: 32,
  player: {
    radius: 10,
    speed: 150,
    health: 100,
    regenDelay: 3,
    regenRate: 25,
    /** A hit at least this hard makes the player reel, for this many seconds */
    reelDamage: 8,
    reelSeconds: 0.22,
    /** Seconds the player's death plays, in slow motion, before the run ends */
    deathSeconds: 1.4,
    deathSlow: 0.4,
  },
  zombie: {
    /** How many of the active spawns nearest the player zombies come from, as the town sprawls */
    nearestSpawns: 6,
    /**
     * How far past the screen's edge a spawn must be, in tiles, for zombies to appear there: they
     * never pop up in sight, only creep in from its edges.
     */
    hiddenMargin: 1.5,
    /**
     * Zombies out of sight this many seconds, and farther than this many tiles' walk from the
     * player, move to a spawn nearer, still out of sight, so they never take long to arrive.
     */
    /** How long a walk to the player zombies find their way along, in tiles: those farther stand until they're moved nearer, out of sight */
    pathReach: 80,
    regroup: { seconds: 3, tiles: 36 },
    /** Seconds a zombie fades in over where it has to appear in sight, behind a window */
    emergeSeconds: 0.8,
    /** Body radius for crowding and walls */
    radius: 9,
    /** Radius bullets hit, matching the visible body, which is wider than the crowding radius */
    hitRadius: 13,
    /** Walking speed at round 1; rounds speed zombies up */
    speed: 55,
    speedVariance: 12,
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
     * How zombies break down under wounds: a walker hit under about half its health can burst into
     * the skeleton runner, a badly hurt runner into the crawler. One roll each, rare in round 1 and
     * likelier every round, capped well under the odds of simply dying.
     */
    breakdown: [
      { from: "walker", to: "runner", below: 0.55, chance: 0.04, perRound: 0.025, most: 0.3 },
      { from: "runner", to: "crawler", below: 0.5, chance: 0.04, perRound: 0.025, most: 0.3 },
    ],
  },
  /** How hits shove zombies */
  knockback: {
    /** A shove keeps `e^-1` of its speed after this many seconds */
    fade: 0.12,
    /** The fastest a zombie is shoved, however many hits stack up */
    most: 420,
    /** Shove of a blast at its center, against a zombie of mass 1 */
    blast: 520,
  },
  rounds: {
    /** Seconds before round 1 */
    firstBreak: 3,
    /** Seconds between rounds */
    breakSeconds: 8,
  },
  /** The endless testing mode, from `?zombies=N` in the page address */
  endless: {
    max: 400,
    spawnInterval: 0.25,
    /** Zombie health in pistol hits */
    zombieHealth: 2,
  },
  /** What a run starts with under the `?rich` testing switch */
  rich: {
    score: 1_000_000,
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
  /** A bloater's death: a blast, then a pool of acid */
  bloater: {
    blastRadius: 72,
    blastDamage: 35,
    acidRadius: 34,
    acidLife: 6,
    /** Damage per second to the player standing in acid */
    acidDamage: 15,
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
    /** Damage per second to the player standing on it */
    playerDamage: 40,
    /** Damage per second to zombies on it, in the round's walker health: walkers rarely make it across, brutes do, hurt */
    zombieDamage: 0.8,
    /** Seconds between the shocks that deal it */
    shock: 0.25,
  },
  barrels: {
    radius: 80,
    /** Damage to the player at the blast's center */
    playerDamage: 30,
    /** Damage to zombies at the blast's center, in pistol hits */
    zombieDamage: 12,
  },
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
     * thrown, how much it takes to break, in a walker's blows, and the color of its broken bits.
     * Light things mostly knock a zombie back and stagger it; heavy ones hurt. A zombie's health
     * and weight take their share, so a brute shrugs off what fells a walker.
     */
    things: {
      "cone-short": { name: "cone", damage: 0.2, knockback: 220, health: 1.5, chips: "#e0662e" },
      "cone": { name: "cone", damage: 0.4, knockback: 280, health: 2, chips: "#e0662e" },
      "wheel": { name: "tire", damage: 0.8, knockback: 340, health: 3, chips: "#2b2622" },
      "wheels": { name: "tires", damage: 1.5, knockback: 400, health: 6, chips: "#2b2622" },
      "barrel": { name: "barrel", damage: 2, knockback: 420, health: 8, chips: "#3d5f86" },
      // Building blocks: light plastic barriers, and cinder blocks that hold a wall a long while.
      "barrier-plastic-0": { name: "barrier", damage: 0.6, knockback: 320, health: 6, chips: "#d8d0c4" },
      "barrier-plastic-1": { name: "barrier", damage: 0.6, knockback: 320, health: 6, chips: "#d8d0c4" },
      "cinder-block": { name: "cinder block", damage: 1.8, knockback: 300, health: 14, chips: "#8d877e" },
    },
    /** An explosive barrel, which blows up where it hits instead, or once it's broken */
    barrel: { name: "explosive barrel", damage: 0, knockback: 0, health: 2, chips: "#6e2219" },
    /** How much a throw wears off what's thrown, once it comes to rest */
    wear: 1,
    /** How much a blast wears off things at its middle, less the farther they stand */
    blastWear: 6,
    /** How close to a thing a shooter stands, from the muzzle or the feet, to shoot over it rather than into it */
    shootOver: 24,
    setDown: 22,
    slow: 0.8,
    throwSpeed: 300,
    throwLift: 170,
  },
  /** The dash on Shift: how long it lasts, how much faster than walking, how long from its start nothing can hurt, and the wait before the next */
  dash: { seconds: 0.3, speed: 3, untouchable: 0.24, cooldown: 1.5 },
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
    /** The white flash over the screen on a blast: how bright, and how fast it fades per second */
    flash: { blast: 0.45, fade: 5 },
  },
  /** How the camera follows the player */
  camera: {
    /** Roughly how many seconds the camera takes to catch up with the player */
    smoothTime: 0.16,
    /** How far ahead the camera looks the way the player aims, in world units */
    aimLead: 40,
    /** Zooming with Ctrl and the wheel: how much each pixel scrolled zooms, the limits either way, and roughly how many seconds the camera takes to get there */
    zoom: { perPixel: 0.0015, least: 0.75, most: 1.6, smoothTime: 0.12 },
    /** How far in phones and tablets start, so the survivor isn't tiny on a small screen */
    touchZoom: 1.45,
  },
  /** Screen shake, hit-stop, damage numbers and blood */
  feel: {
    /**
     * How each gun's shots move the camera: how far a shot kicks it back against the aim, in world
     * units, and how much it punches in, as a share of the zoom, for the heavy hitters
     */
    guns: {
      pistol: { kick: 2.5, punch: 0 },
      smg: { kick: 1.6, punch: 0 },
      shotgun: { kick: 6, punch: 0.012 },
      rifle: { kick: 2.8, punch: 0 },
      revolver: { kick: 5, punch: 0.008 },
      sawedOff: { kick: 8, punch: 0.018 },
      nailGun: { kick: 0.8, punch: 0 },
      crossbow: { kick: 2, punch: 0.004 },
      machineGun: { kick: 1.8, punch: 0 },
      launcher: { kick: 4, punch: 0.008 },
      flamethrower: { kick: 0.3, punch: 0 },
      railGun: { kick: 12, punch: 0.03 },
    },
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
    /** Seconds of hit-stop for big moments */
    hold: { blast: 0.05, slam: 0, bigKill: 0.06, bossKill: 0.35, pulse: 0, thud: 0 },
    /** How fast the world runs during a hit-stop */
    holdSlow: 0.05,
    /** What a pistol hit shows as in damage numbers */
    damageScale: 10,
    /** Seconds a damage number floats */
    numberSeconds: 0.7,
    /** Seconds a zombie's name and health bar stay up after it's hurt or the mouse leaves it */
    tagSeconds: 2,
    /** Seconds after a hit that the next adds to its number */
    stackWindow: 0.3,
    maxNumbers: 48,
    /** Seconds a mark on the ground lasts before fading */
    decalLife: 30,
    /** Seconds a combo call stays on screen */
    callSeconds: 1.6,
  },
  /** Particles, debris, marks and corpses */
  fx: {
    /** How thrown pieces fall, bounce and slide, in world units and seconds */
    debris: { gravity: 950, bounce: 0.42, friction: 0.6, drag: 7, rest: 14 },
    /** How pickups hop out of a kill */
    pickupHop: { gravity: 1100, bounce: 0.38, friction: 0.55, drag: 7, rest: 14 },
    /** The most of each kind of effect at once, on full and lighter effects */
    most: {
      high: { debris: 260, decals: 220, corpses: 40 },
      low: { debris: 80, decals: 90, corpses: 10 },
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
  },
  aimAssist: {
    /** The widest correction, in radians, for touch aiming at full strength */
    angle: 0.44,
    range: 420,
  },
} as const;
