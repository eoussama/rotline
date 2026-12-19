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
    score: 50_000,
  },
  /** Big zombies' charges and slams */
  powers: {
    /** Seconds after appearing before a first move */
    firstCooldown: 2,
    /** How much faster than walking a charge goes */
    chargeSpeed: 4.5,
    /** Multiplies a zombie's hit when its charge lands */
    chargeDamage: 1.6,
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
    pointsPerSecond: 1,
  },
  drops: {
    coinValue: 10,
    coinValuePerRound: 2,
    ammoChance: 0.25,
    /** Seconds before an uncollected pickup disappears */
    life: 20,
    /** Pickups blink for this long before disappearing */
    blink: 4,
    magnetRadius: 72,
    magnetSpeed: 420,
    collectRadius: 14,
  },
  /** How guns aim and kick */
  aim: {
    /** The nearest point the mouse can aim a shot at, from the muzzle, in world units */
    closest: 24,
    /** How fast recoil settles once firing stops: higher is quicker */
    recoilSettle: 6,
  },
  /** How the camera follows the player */
  camera: {
    /** Roughly how many seconds the camera takes to catch up with the player */
    smoothTime: 0.16,
    /** How far ahead the camera looks the way the player aims, in world units */
    aimLead: 40,
  },
  /** Screen shake, hit-stop, damage numbers and blood */
  feel: {
    /** How far each shot kicks the camera back against the aim, in world units */
    kick: { pistol: 2.5, smg: 1.6, shotgun: 6, rifle: 2.8 },
    /** Roughly how many seconds a kick takes to spring back */
    kickReturn: 0.07,
    /** How much big moments punch the camera in, as a share of its zoom */
    punch: { shotgun: 0.012, blast: 0.035 },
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
    trauma: { blast: 0.8, slam: 0.85, bigKill: 0.55, bossKill: 1 },
    /** Seconds of hit-stop for big moments */
    hold: { blast: 0.05, slam: 0, bigKill: 0.06, bossKill: 0.35 },
    /** How fast the world runs during a hit-stop */
    holdSlow: 0.05,
    /** What a pistol hit shows as in damage numbers */
    damageScale: 10,
    /** Seconds a damage number floats */
    numberSeconds: 0.7,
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
