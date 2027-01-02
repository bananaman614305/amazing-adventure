// A coin for the fountain: the plaza's centre answers back a second time.
//
// Since round 219 the fountain could be looked into (src/fountain.js), and
// that was the whole of it: a player with a purse full of coins from Oswin's
// wares, the wick round and the lane's chores had nothing to spend them on at
// the middle of the map, and the bench-side wish never had a wish. Round 287
// lets the player toss one coin into the basin, once and only once, and the
// coin stays in the water from then on (world.js draws it from this flag).
//
// It is deliberately a one-time, one-way toss. There is no dawn reset and no
// restock: the coin is spent, the flag says it lies in the water, and every
// later attempt answers that the coin is already there. The cost is one coin,
// small enough that a player who has just started can afford it and large
// enough that it is still a choice; the reward is the marker on the water and
// the line, not coins or standing.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// The exported functions are total -- junk state, hostile getters and a flags
// table that refuses writes degrade to the safe answer rather than throwing or
// emitting NaN.
//
// The mutating export follows the house rule in lanehelp.js and
// buntingrepair.js: pay-then-consume, guarded both ways round. The coin is
// taken first, and only a flag that really stuck keeps it spent; if writing
// the flag fails, the coin is put back and the toss is refused, so there is no
// state in which a refusal still cost the player their coin.

import { setFlag, coins, addCoins } from './state.js';

/** The one-time flag that remembers a coin lies in the basin. */
export const FOUNTAIN_WISH_FLAG = 'fountainWish';

/** What the toss costs. One coin, no more. */
export const FOUNTAIN_WISH_COST = 1;

/** The line spoken when the coin is tossed. */
export const FOUNTAIN_WISH_LINE =
  'You flick a coin into the basin. It spins once, catches the light, and settles under the water. Whatever you wished for, the fountain keeps it.';

/** The refusal once the coin is already lying in the water. */
export const FOUNTAIN_WISH_ALREADY_LINE = 'Your coin is already lying in the water.';

/** The refusal when the purse cannot spare a coin. */
export const FOUNTAIN_WISH_BROKE_LINE = 'You have no coins to spare for a wish.';

/** The refusal when the state cannot be read or written. */
const UNUSABLE_LINE = 'You cannot toss a coin right now.';

/** The refusal when the flag write would not stick (advisory probe). */
const WONT_STICK_LINE = 'You cannot toss a coin right now.';

/** The line when the coin is gone but the flag did not take (flag write failed). */
const LOST_LINE = 'The coin slips from your fingers, and nothing changes.';

/** The prompt shown beside the fountain while a toss is still possible. */
const HINT = 'toss a coin into the fountain';

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Whether the state is safe to read and write. Same rule as lanehelp.js. */
function usableState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return false;
  return true;
}

/** Whether writing the one-time flag would actually stick (advisory probe). */
function canWriteFlag(flags, flag) {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(flags, flag);
    if (descriptor) {
      return descriptor.writable === true || typeof descriptor.set === 'function';
    }
    return Object.isExtensible(flags) !== false;
  } catch (e) {
    return false;
  }
}

/** The purse, read safely; a hostile or junk state answers 0. */
function safeCoins(state) {
  try {
    const n = Number(coins(state));
    return Number.isFinite(n) ? n : 0;
  } catch (e) {
    return 0;
  }
}

/** Whether a coin already lies in the basin. A hostile state answers "no". */
export function fountainWishDone(state) {
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  return read(flags, FOUNTAIN_WISH_FLAG) === true;
}

/**
 * Whether a coin can be tossed right now, and if not, why. The reason is a
 * whole sentence the caller can show or speak unchanged, and the order of the
 * refusals is the order a player would meet them: a state that cannot be used,
 * the coin already in the water, an empty purse, and a flags table that would
 * not keep the wish.
 */
export function canTossCoin(state) {
  if (!usableState(state)) return { ok: false, reason: UNUSABLE_LINE };
  const flags = read(state, 'flags');
  if (read(flags, FOUNTAIN_WISH_FLAG) === true) return { ok: false, reason: FOUNTAIN_WISH_ALREADY_LINE };
  if (safeCoins(state) < FOUNTAIN_WISH_COST) return { ok: false, reason: FOUNTAIN_WISH_BROKE_LINE };
  if (!canWriteFlag(flags, FOUNTAIN_WISH_FLAG)) return { ok: false, reason: WONT_STICK_LINE };
  return { ok: true, reason: '' };
}

/**
 * Tosses the coin: spends it and sets the one-time flag, returning what
 * changed. On a refusal it returns the same owning sentence canTossCoin would.
 * If the flag write does not stick after the coin is gone, the coin is put
 * back and the toss is refused, so the player never pays for a wish that did
 * not happen. The caller owns the clock, and the toss costs no time.
 */
export function tossCoin(state) {
  const check = canTossCoin(state);
  if (!check.ok) return { changed: false, message: check.reason };
  const before = safeCoins(state);
  let paid = false;
  try {
    const after = Number(addCoins(state, -FOUNTAIN_WISH_COST));
    paid = Number.isFinite(after) && after === before - FOUNTAIN_WISH_COST;
  } catch (e) {
    paid = false;
  }
  if (!paid) return { changed: false, message: UNUSABLE_LINE };
  let stuck = false;
  try {
    setFlag(state, FOUNTAIN_WISH_FLAG, true);
    stuck = read(read(state, 'flags'), FOUNTAIN_WISH_FLAG) === true;
  } catch (e) {
    stuck = false;
  }
  if (!stuck) {
    try {
      addCoins(state, FOUNTAIN_WISH_COST);
    } catch (e) {
      // A table that throws on the restore too leaves the purse short; the
      // refusal still tells the truth about what happened.
    }
    return { changed: false, message: LOST_LINE };
  }
  return { changed: true, message: FOUNTAIN_WISH_LINE };
}

/**
 * The prompt line: what the player can do here, or '' once the coin is in the
 * water, when the purse cannot spare one, or for an unusable state.
 */
export function fountainWishHint(state) {
  const check = canTossCoin(state);
  return check.ok ? HINT : '';
}
