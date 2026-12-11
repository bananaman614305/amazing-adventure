// What the market lane's favour is actually for.
//
// Round 169 gave the lane three working places and a hand lent at one of them
// pays a little standing and leaves a knot of dyed cord in the pack. That token
// was honest but useless: the item table said "someone there owes you a small
// kindness" and no one in the lane ever made good on it. An item that promises a
// favour and cannot be spent is worse than no item, because the pack becomes a
// list of things the game forgot about.
//
// This module is the consumer. Wren the toll clerk -- the one person in the lane
// who keeps a book on everybody -- takes the cord and speaks for you. Her word is
// worth real Market standing, and it is deliberately sized to matter where the
// token is actually earned: the ledger quest is refused below Warm Market
// standing (see LEDGER_MIN_TIER in state.js), and the lane's working places sit
// beyond the gate a player only reaches once the plaza's standing has already
// been spent on tolls and promises. So the vouch both adds its flat gain and
// lifts the Market to the Warm floor when that would be higher, which is exactly
// the gate Wren herself applies. Without that floor the token could be spent on
// a player standing at 20 and leave them still locked out, which would make the
// "small kindness" a lie.
//
// The economics stay modest and one-way. No coins change hands, no rival faction
// is slighted (a word to a toll clerk is not a favour to the Watch or the
// Keepers), and it can happen once, ever: Wren remembers that she spoke, by a
// flag that dawn never clears, because a reputation is a fact about the player
// and not a nightly offer. There is only ever one cord in the game anyway -- the
// hand that leaves it is a one-time place -- but the flag is what makes a
// hand-edited save or a duplicated item harmless instead of a standing faucet.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. The
// exports are total -- junk state, a throwing getter or a reputation table that
// cannot be written degrade to a refusal -- and the mutating export pays in the
// same order the rest of the game does, snapshotting the score and putting it
// back if any later step (the flag, the token) does not take. No state exists in
// which the cord is gone and the standing was not paid, or the standing was paid
// and the cord can be spent again.

import { setFlag, getFlag, addItem, LEDGER_MIN_TIER } from './state.js';
import { spendLaneFavour } from './lanehelp.js';
import {
  reputation,
  tierFor,
  TIERS,
  REPUTATION_MAX,
  FACTIONS
} from './factions.js';

/**
 * What Wren's word is worth, before the Warm floor is applied. Five is the same
 * order as the small chores' standing (the lane help itself pays two, the late
 * wick round four); the token is not a second quest reward, it is a favour
 * cashed in, so it should read as a good turn and not as a jackpot.
 */
export const LANE_VOUCH_REWARD = { factionId: 'trade', delta: 5 };

/** The flag that remembers Wren has spoken for the player. Dawn never clears it. */
export const LANE_VOUCH_FLAG = 'laneVouched';

/**
 * The score Wren's word lifts the Market to, at minimum. Derived from the tier
 * table and LEDGER_MIN_TIER rather than typed as 25, so the floor and the gate
 * cannot drift apart: if the ledger ever moves to a different tier, the vouch
 * moves with it. A mutated or unavailable table falls back to the shipped value,
 * because this module may not throw at import time.
 */
export const LANE_VOUCH_WARM_FLOOR = (() => {
  try {
    const wanted = Array.isArray(TIERS) ? TIERS.find((tier) => tier && tier.id === LEDGER_MIN_TIER) : null;
    const min = wanted ? Number(wanted.min) : NaN;
    return Number.isFinite(min) ? min : 25;
  } catch (e) {
    return 25;
  }
})();

/** A finite number, or undefined. Guards a hostile getter as well as junk types. */
function finite(value) {
  let raw;
  try {
    raw = value;
  } catch (e) {
    return undefined;
  }
  if (raw === null || raw === undefined) return undefined;
  let n;
  try {
    n = Number(raw);
  } catch (e) {
    return undefined;
  }
  return Number.isFinite(n) ? n : undefined;
}

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** A faction's score, or undefined when the table cannot be read. */
function scoreOf(state, factionId) {
  try {
    return finite(reputation(state, factionId));
  } catch (e) {
    return undefined;
  }
}

/**
 * Whether the state is safe to write at all. Same reasoning as lanehelp.js's
 * usableState: a missing flags table, a non-array inventory or a reputation that
 * is present but not an object would each let the payment land and then throw,
 * or land and be unwritable, which is a standing faucet rather than a favour.
 */
function usableState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return false;
  if (!Array.isArray(read(state, 'inventory'))) return false;
  const scores = read(state, 'reputation');
  if (scores !== undefined && scores !== null) {
    if (typeof scores !== 'object' || Array.isArray(scores)) return false;
  }
  return true;
}

/**
 * Whether writing the flag would stick. A frozen flags object or a non-writable
 * property accepts the assignment syntactically and drops it, and then the vouch
 * could be repeated for standing every time the token came back. Probing costs
 * nothing and lets the check and the action tell the player the same story; the
 * action still verifies the write afterwards, because a Proxy can lie.
 */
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

/**
 * Whether the pack holds the cord, read through the same guard as everything
 * else. state.js's hasItem is a single unguarded `inventory.includes`, which is
 * fine for the game's own save but not for the totality this module promises: an
 * inventory Proxy whose includes() throws would take the check down and, worse,
 * take the action down before its first restore. The shape check in usableState
 * already ran, so this only has to survive a hostile method.
 */
function holdsCord(state) {
  const inventory = read(state, 'inventory');
  if (!Array.isArray(inventory)) return false;
  try {
    return inventory.includes('lane_favour') === true;
  } catch (e) {
    return false;
  }
}

/** Has Wren already spoken for the player? */
export function vouchReached(state) {
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  return read(flags, LANE_VOUCH_FLAG) === true;
}

/**
 * What the vouch would pay from here, or undefined when the score cannot be
 * read: { current, gain }. The gain is the flat reward or whatever it takes to
 * reach the Warm floor, whichever is larger, never past the reputation ceiling.
 * Exported because the vouch's label must quote this exact number: choicelabel
 * only re-derives it if the two ever disagree, so the sentence is written from
 * the action's own preview, not from a copy of its arithmetic.
 */
export function vouchGain(state) {
  const current = scoreOf(state, LANE_VOUCH_REWARD.factionId);
  if (current === undefined) return undefined;
  const raised = current + LANE_VOUCH_REWARD.delta;
  const target = Math.min(REPUTATION_MAX, Math.max(raised, LANE_VOUCH_WARM_FLOOR));
  return { current, gain: target - current };
}

/**
 * Whether Wren can vouch for the player right now, and if not, why. The reason
 * is a whole sentence the dialogue can show unchanged, and the ordering matches
 * the action: unusable state, already spoken, no cord, cap, unwritable flag.
 */
export function canVouchForYou(state) {
  if (!usableState(state)) return { ok: false, reason: 'Wren cannot vouch for you right now.' };
  if (vouchReached(state)) return { ok: false, reason: 'Wren has already spoken for you.' };
  if (!holdsCord(state)) {
    return { ok: false, reason: 'You have no lane favour to hand over.' };
  }
  const gain = vouchGain(state);
  if (!gain) return { ok: false, reason: 'Wren cannot vouch for you right now.' };
  if (gain.gain <= 0) {
    return { ok: false, reason: 'The Market could not think better of you than it already does.' };
  }
  if (!canWriteFlag(read(state, 'flags'), LANE_VOUCH_FLAG)) {
    return { ok: false, reason: 'Wren cannot vouch for you right now.' };
  }
  return { ok: true, reason: '' };
}

/** Puts the Market score back exactly as it was. */
function restoreScore(state, score) {
  if (score === undefined) return;
  const scores = read(state, 'reputation');
  if (!scores || typeof scores !== 'object') return;
  try {
    scores[LANE_VOUCH_REWARD.factionId] = score;
  } catch (e) {
    // A table that refuses the restore leaves a paid vouch that was then
    // refused; nothing else can be done, and the refusal still says so.
  }
}

/** Puts the flag back to false after a vouch that did not complete. */
function clearFlag(state) {
  try {
    setFlag(state, LANE_VOUCH_FLAG, false);
  } catch (e) {
    // Best effort, same as restoreScore.
  }
}

/** Puts the cord back into the pack after a spend that turned out not to be final. */
function restoreToken(state) {
  try {
    addItem(state, 'lane_favour');
  } catch (e) {
    // Best effort. The flag is cleared by the caller, so the token cannot be
    // spent twice even if it never made it back into the pack.
  }
}

/**
 * Hands Wren the cord and lets her speak for the player. Returns what changed so
 * the caller can report it and re-render; the caller owns the clock, and a word
 * does not move it.
 *
 * The order is standard for this game: pay, record, consume. The score is
 * snapshotted first. If the flag does not stick (a Proxy that passed the
 * descriptor probe), the score is put back. If the cord cannot be taken from the
 * pack (a frozen inventory, a splice that throws), the flag is cleared and the
 * score is put back, so the player is exactly where they started and no attempt
 * can be repeated for standing. The one thing the refusal can never do is leave
 * the score paid twice.
 */
export function wrenVouchesForYou(state) {
  const check = canVouchForYou(state);
  if (!check.ok) return { changed: false, message: check.reason };

  const flags = read(state, 'flags');
  const gain = vouchGain(state);
  if (!gain) return { changed: false, message: 'Wren cannot vouch for you right now.' };

  const scores = read(state, 'reputation');
  if (!scores || typeof scores !== 'object') {
    return { changed: false, message: 'Wren cannot vouch for you right now.' };
  }
  const beforeTier = tierFor(gain.current).id;
  try {
    scores[LANE_VOUCH_REWARD.factionId] = Math.min(REPUTATION_MAX, gain.current + gain.gain);
  } catch (e) {
    restoreScore(state, gain.current);
    return { changed: false, message: 'Wren cannot vouch for you right now.' };
  }
  const after = scoreOf(state, LANE_VOUCH_REWARD.factionId);
  const paid = after !== undefined ? after - gain.current : 0;
  if (!paid || paid <= 0) {
    restoreScore(state, gain.current);
    return { changed: false, message: 'Wren cannot vouch for you right now.' };
  }

  if (!writeFlag(state, flags)) {
    restoreScore(state, gain.current);
    return { changed: false, message: 'Wren cannot vouch for you right now.' };
  }

  const consumed = (() => {
    try {
      return spendLaneFavour(state) === true;
    } catch (e) {
      return false;
    }
  })();
  if (!consumed) {
    clearFlag(state);
    restoreScore(state, gain.current);
    restoreToken(state);
    return { changed: false, message: 'Wren cannot vouch for you right now.' };
  }

  const parts = ['Wren knots the cord through her ledger and speaks your name up and down the lane.'];
  parts.push(`Reputation: ${FACTIONS[LANE_VOUCH_REWARD.factionId].name} +${paid}`);
  const afterTier = tierFor(gain.current + paid).id;
  const rank = { hostile: 0, cold: 1, neutral: 2, warm: 3, trusted: 4 };
  if (rank[afterTier] > rank[beforeTier] && (afterTier === 'warm' || afterTier === 'trusted')) {
    parts.push('The Market will deal with you now.');
  } else if (afterTier === 'trusted' && beforeTier === 'trusted') {
    parts.push('The lane has heard of you already, and this does not hurt.');
  }
  return {
    changed: true,
    message: parts.join(' '),
    topic: 'lane_vouched',
    opinion: 1,
    standing: { changed: true, message: `Reputation: ${FACTIONS[LANE_VOUCH_REWARD.factionId].name} +${paid}` }
  };
}

/** Writes the flag, reporting whether it stuck. */
function writeFlag(state, flags) {
  try {
    setFlag(state, LANE_VOUCH_FLAG, true);
  } catch (e) {
    return false;
  }
  return read(flags, LANE_VOUCH_FLAG) === true || getFlag(state, LANE_VOUCH_FLAG) === true;
}
