/**
 * A gun's ammunition: what's loaded, what's carried, and any reload in progress.
 */
export interface TAmmo {
  readonly magazine: number;
  readonly magazineSize: number;
  readonly reserve: number;
  readonly maxReserve: number;
  readonly reloadTime: number;
  /** Seconds left on the reload in progress, or 0 */
  readonly reloading: number;
}

/**
 * A full gun.
 *
 * @param magazineSize Rounds per magazine
 * @param reserve Rounds carried besides the magazine
 * @param maxReserve The most rounds that can be carried
 * @param reloadTime Seconds a reload takes
 * @returns The ammunition
 */
export function createAmmo(magazineSize: number, reserve: number, maxReserve: number, reloadTime: number): TAmmo {
  return { magazine: magazineSize, magazineSize, reserve, maxReserve, reloadTime, reloading: 0 };
}

/**
 * Checks whether a reload would do anything: the magazine isn't full and rounds are carried.
 *
 * @param ammo The ammunition
 * @returns Whether the gun can reload
 */
export function canReload(ammo: TAmmo): boolean {
  return ammo.reloading === 0 && ammo.magazine < ammo.magazineSize && ammo.reserve > 0;
}

/**
 * Starts a reload, if one would do anything.
 *
 * @param ammo The ammunition
 * @returns The new ammunition
 */
export function startReload(ammo: TAmmo): TAmmo {
  return canReload(ammo) ? { ...ammo, reloading: ammo.reloadTime } : ammo;
}

/**
 * Tries to fire one round. An empty magazine starts a reload instead, and a gun that holds a single
 * round loads the next by itself.
 *
 * @param ammo The ammunition
 * @returns The new ammunition and whether a round was fired
 */
export function fire(ammo: TAmmo): { ammo: TAmmo; fired: boolean } {
  if (ammo.reloading > 0) {
    return { ammo, fired: false };
  }

  if (ammo.magazine < 1) {
    return { ammo: startReload(ammo), fired: false };
  }

  const spent = { ...ammo, magazine: ammo.magazine - 1 };

  return { ammo: ammo.magazineSize === 1 ? startReload(spent) : spent, fired: true };
}

/**
 * Advances a reload, filling the magazine from the reserve when it finishes.
 *
 * @param ammo The ammunition
 * @param seconds The time passed
 * @returns The new ammunition
 */
export function tickAmmo(ammo: TAmmo, seconds: number): TAmmo {
  if (ammo.reloading === 0) {
    return ammo;
  }

  const reloading = Math.max(0, ammo.reloading - seconds);

  if (reloading > 0) {
    return { ...ammo, reloading };
  }

  const loaded = Math.min(ammo.magazineSize - ammo.magazine, ammo.reserve);

  return { ...ammo, reloading: 0, magazine: ammo.magazine + loaded, reserve: ammo.reserve - loaded };
}

/**
 * Adds carried rounds, whole ones, up to the most that can be carried.
 *
 * @param ammo The ammunition
 * @param rounds The rounds picked up
 * @returns The new ammunition
 */
export function addAmmo(ammo: TAmmo, rounds: number): TAmmo {
  return { ...ammo, reserve: Math.min(ammo.reserve + Math.round(rounds), ammo.maxReserve) };
}

/**
 * Checks whether the gun is out of rounds altogether.
 *
 * @param ammo The ammunition
 * @returns Whether both the magazine and the reserve are empty
 */
export function isDry(ammo: TAmmo): boolean {
  return ammo.magazine < 1 && ammo.reserve < 1;
}

/**
 * Checks whether the gun is running low: less than one magazine carried.
 *
 * @param ammo The ammunition
 * @returns Whether the reserve is below a magazine
 */
export function isLow(ammo: TAmmo): boolean {
  return ammo.reserve < ammo.magazineSize;
}
