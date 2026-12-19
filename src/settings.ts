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
  },
  stations: {
    /** How close the player's feet must be to a station's tile center to use it */
    range: 40,
  },
  scoring: {
    killPoints: 10,
    comboWindow: 3,
    comboStep: 0.1,
    maxMultiplier: 5,
    roundBonus: 50,
    pointsPerSecond: 1,
    boardPoints: 10,
    boardPointsPerRound: 100,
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
  /** Screen shake, hit-stop, damage numbers and blood */
  feel: {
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
    /** Blood decals on the ground, oldest replaced first, and the seconds each lasts */
    maxDecals: 160,
    decalLife: 30,
    /** Seconds a combo call stays on screen */
    callSeconds: 1.6,
  },
  audio: {
    /** Seconds the music takes to crossfade between moods */
    fadeSeconds: 2.5,
    /** Seconds between groans from the horde, at random up to twice this */
    groanEvery: 4,
  },
  aimAssist: {
    /** The widest correction, in radians, for touch aiming at full strength */
    angle: 0.44,
    range: 420,
  },
} as const;
