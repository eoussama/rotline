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
  pistol: {
    fireInterval: 0.2,
    bulletSpeed: 720,
    bulletLife: 0.9,
    damage: 1,
    magazine: 12,
    reserve: 72,
    maxReserve: 120,
    reloadTime: 1.3,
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
    /** Rounds in an ammo drop: one magazine */
    ammoRounds: 12,
    /** Seconds before an uncollected pickup disappears */
    life: 20,
    /** Pickups blink for this long before disappearing */
    blink: 4,
    magnetRadius: 72,
    magnetSpeed: 420,
    collectRadius: 14,
  },
  aimAssist: {
    /** The widest correction, in radians, for touch aiming */
    angle: 0.22,
    range: 420,
  },
} as const;
