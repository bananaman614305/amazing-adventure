// Whether the player can lend a hand at one of the market lane's working places,
// and what lending that hand honestly costs.
//
// The lane has had working places since round 87 -- a stall, paired crates, a
// barrel at the dark end -- and round 168 taught the overheard panel to name them
// when the player stands at one. But standing at them did nothing: the lane's
// props were scenery with a caption. The work board in the plaza sells odd jobs
// for standing, and the lane's lamp round pays once, so the lane itself had no
// small, honest thing to do with a spare stretch of day.
//
// This module is that thing, as pure numbers. It answers three questions without
// touching the clock or the scene: which working place the player is at (if any),
// whether they have already helped there (a hand lent once is not lent twice),
// and what the help costs and pays when it is new. The caller owns the clock and
// the state; it asks this module what is true, then applies the result.
//
// The economics are deliberately modest and one-directional. A hand costs the
// stretch of day up to the next phase -- the same currency the bench spends, and
// the same one the sweep and drill jobs cost -- and pays a little standing with
// one faction, never coins. It can be done once per place, ever: there is no dawn
// reset and no restock, so the lane cannot be farmed into reputation by walking
// between two props. The rival reaction is small and fixed, because helping one
// faction is noticed, unfavourably, by the other.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. The
// exported functions are total -- junk state, a hostile spot list or a throwing
// getter degrade to the safe answer rather than throwing or emitting NaN. The
// mutating exports go further: they refuse outright on a state they cannot
// safely write, so a place is never consumed for a payment that did not land.

import { LANE_WORKSPOTS } from './lanecarries.js';
import { hasItem, setFlag, addItem, removeItem, applyStanding } from './state.js';
import { reputation, REPUTATION_MAX } from './factions.js';

/**
 * The working places the lane offers a hand at, in the order the player meets
 * them walking in from the gate: the stall first, then the crates, then the
 * barrel at the far end. Each entry names the place, the faction that notices the
 * help, the small rival reaction, and the line spoken when the hand is lent.
 *
 * The entry carries no coordinates of its own. Its point is the `lanecarries.js`
 * workspot with the same `id`, resolved when the question is asked, so the help
 * action, the prompt and the overheard framing cannot disagree about where the
 * stall is. If that module ever drops or renames a spot, this help simply stops
 * being offered there -- the module will not invent a point to keep the feature
 * alive, and `laneHelpPoint` reports null so a caller can see why.
 */
export const LANE_HELP_SPOTS = [
  {
    id: 'stall',
    name: 'the stall',
    factionId: 'trade',
    rivals: [{ id: 'keepers', delta: -1 }],
    line: 'You lend a hand at the stall. Oswin notices, and the crates go up lighter.'
  },
  {
    id: 'crates',
    name: 'the crates',
    factionId: 'trade',
    rivals: [{ id: 'keepers', delta: -1 }],
    line: 'You stack the crates square against the wall. The stallholders will remember it.'
  },
  {
    id: 'barrel',
    name: 'the barrel',
    factionId: 'keepers',
    rivals: [{ id: 'trade', delta: -1 }],
    line: 'You set the barrel straight and clear the dark end of the lane. A Keeper sees it.'
  }
];

/** The item a hand at the stall leaves behind, and what it is called. */
export const LANE_HELP_ITEM = 'lane_favour';

/** How far beyond a workspot's own radius still counts as standing at it. */
export const LANE_HELP_RANGE = 0.9;

/** A finite number, or undefined. Guards a hostile getter as well as junk types. */
function finite(value) {
  let raw;
  try {
    raw = value;
  } catch (e) {
    return undefined;
  }
  if (raw === null || raw === undefined) return undefined;
  // Number() can itself throw -- a Symbol, or an object whose valueOf is a
  // hostile getter -- so the conversion is inside the guard.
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

/**
 * The options bag as a reach, or the shipped default.
 *
 * The options are read rather than destructured because `{ range = 0.9 } = {}`
 * only survives `undefined`: passing `null`, or a bag whose `range` getter
 * throws, would break the module's promise never to throw. A negative or
 * unusable reach means "at the prop itself", which is the conservative answer.
 */
function reachOf(options) {
  const range = read(options, 'range');
  const n = finite(range);
  if (n === undefined) return LANE_HELP_RANGE;
  return n < 0 ? 0 : n;
}

/** The lanecarries workspot for a help id, or null. */
function workspotFor(spotId) {
  if (typeof spotId !== 'string') return null;
  const spots = Array.isArray(LANE_WORKSPOTS) ? LANE_WORKSPOTS : [];
  return spots.find((candidate) => read(candidate, 'id') === spotId) || null;
}

/**
 * Where a place actually is: `{ x, z, reach }`, where `reach` is the workspot's
 * own radius plus the help slack, or null when lanecarries has no such spot.
 * Exposed so the UI and a browser check can name the point without duplicating
 * the resolution rule `laneHelpAt` uses.
 */
export function laneHelpPoint(spotId, options) {
  const spot = workspotFor(spotId);
  if (!spot) return null;
  const x = finite(read(spot, 'x'));
  const z = finite(read(spot, 'z'));
  if (x === undefined || z === undefined) return null;
  const base = finite(read(spot, 'range'));
  const radius = base === undefined || base < 0 ? 0 : base;
  return { x, z, reach: radius + reachOf(options) };
}

/** The flag that remembers a hand lent at a place, per place id, or null. */
export function laneHelpFlag(spotId) {
  if (typeof spotId !== 'string' || spotId.length === 0) return null;
  return `laneHelped_${spotId}`;
}

/** The shipped help spot with this id, or null. */
export function laneHelpSpot(spotId) {
  if (typeof spotId !== 'string') return null;
  return LANE_HELP_SPOTS.find((spot) => spot.id === spotId) || null;
}

/**
 * The working place the player is standing at, or null.
 *
 * A position is any { x, z }; the reach is each spot's own radius plus a little
 * slack, because standing "at the stall" means being within arm's reach of it,
 * not exactly on its centre point. Where two places' reaches overlap -- the stall
 * and the barrel are close enough in the shipped lane -- the nearer one wins, so
 * a player who walks to the barrel is told about the barrel rather than about
 * whichever prop happens to be listed first.
 */
export function laneHelpAt(position, options) {
  const px = finite(read(position, 'x'));
  const pz = finite(read(position, 'z'));
  if (px === undefined || pz === undefined) return null;
  let best = null;
  for (const help of LANE_HELP_SPOTS) {
    const point = laneHelpPoint(help.id, options);
    if (!point) continue;
    const distance = Math.hypot(point.x - px, point.z - pz);
    if (distance > point.reach) continue;
    if (!best || distance < best.distance) {
      best = { ...help, spot: help.id, x: point.x, z: point.z, radius: point.reach, distance };
    }
  }
  return best;
}

/**
 * Whether the state is safe to read and write. The mutating exports refuse a
 * state that is not a plain object with a flags object and an inventory array,
 * because paying a hand into such a state would either throw halfway through or
 * write the one-time flag nowhere -- both leave the place consumed for nothing.
 */
function usableState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return false;
  return Array.isArray(read(state, 'inventory'));
}

/** Whether the player has already lent a hand at this place, ever. */
export function laneHelpDone(state, spotId) {
  const flag = laneHelpFlag(spotId);
  if (!flag) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  return read(flags, flag) === true;
}

/**
 * A faction's score, or undefined when the table cannot be read. A hostile
 * reputation getter must not turn a refusal check into a throw.
 */
function scoreOf(state, factionId) {
  let score;
  try {
    score = reputation(state, factionId);
  } catch (e) {
    return undefined;
  }
  return finite(score);
}

/**
 * Whether a hand can be lent here right now, and if not, why. The reason is a
 * whole sentence the caller can show or speak unchanged.
 *
 * The reputation cap is checked here rather than discovered after the flag has
 * been written: at the maximum standing the act would pay nothing, and the house
 * rule (see repair.js) is to refuse honestly instead of spending a one-time place
 * and a stretch of the day for zero. The same applies to a state this module
 * cannot safely write.
 */
export function canLendHand(state, position, options) {
  const help = laneHelpAt(position, options);
  if (!help) return { ok: false, reason: 'There is nothing here that needs a hand.' };
  if (!usableState(state)) {
    return { ok: false, reason: 'You cannot lend a hand right now.' };
  }
  if (laneHelpDone(state, help.id)) {
    return { ok: false, reason: `You have already helped at ${help.name}.` };
  }
  const score = scoreOf(state, help.factionId);
  if (score === undefined) {
    return { ok: false, reason: 'You cannot lend a hand right now.' };
  }
  if (score >= REPUTATION_MAX) {
    return { ok: false, reason: `They could not think better of you than they already do.` };
  }
  return { ok: true, reason: '' };
}

/**
 * Lends the hand: pays the standing, leaves the small token, and marks the place
 * done. Returns what changed so the caller can report it honestly and decide
 * whether to move the clock (the caller owns the clock).
 *
 * The order is pay-then-consume. The standing is paid through the same helper the
 * chores and quests use, so the message wording matches the rest of the game, and
 * only a payment that actually moved a score consumes the place. The token is
 * added only when the player does not already carry one, because a second
 * identical favour is not a new thing to put in the pack; if the item table
 * refused it the help still stands, but the result says so rather than claiming a
 * token that is not there.
 */
export function lendHand(state, position, options) {
  const allowed = canLendHand(state, position, options);
  if (!allowed.ok) return { changed: false, message: allowed.reason, advanceTime: false };
  const help = laneHelpAt(position, options);
  if (!help) return { changed: false, message: allowed.reason, advanceTime: false };
  const standing = applyStanding(state, { factionId: help.factionId, delta: 2, rivals: help.rivals });
  if (!standing.changed) {
    // The cap check should have caught this; if the table moved under us, refuse
    // rather than eat the place for an announcement with no payment in it.
    return { changed: false, message: 'Nobody was watching, and nothing changed.', advanceTime: false };
  }
  let token = false;
  if (!hasItem(state, LANE_HELP_ITEM)) {
    try {
      token = addItem(state, LANE_HELP_ITEM) === true;
    } catch (e) {
      token = false;
    }
  }
  setFlag(state, laneHelpFlag(help.id), true);
  const parts = [help.line];
  if (standing.message) parts.push(standing.message);
  if (token) parts.push(`You keep the lane favour as a reminder.`);
  return {
    changed: true,
    message: parts.join(' '),
    spot: help.id,
    advanceTime: true,
    standing,
    token
  };
}

/**
 * Takes back the small token, for a caller that wants a use for it later. Kept
 * here beside the help so the item's whole life is in one module; removing an
 * item the player does not carry, or from a state that cannot be written, is a
 * quiet no-op rather than a throw.
 */
export function spendLaneFavour(state) {
  if (!usableState(state)) return false;
  try {
    return removeItem(state, LANE_HELP_ITEM) === true;
  } catch (e) {
    return false;
  }
}

/**
 * The hint line for the interaction prompt: what the player can do here, or what
 * they already did. Kept in the module rather than the UI so the prompt, the
 * screen-reader sentence and any browser check all quote one string, and a
 * returning player is told why the place has gone quiet instead of being shown an
 * action that will refuse them. An unusable state yields '' -- there is no honest
 * action to offer -- while a state at the reputation cap still offers the hand,
 * because the hotspot answering with its reason is the house pattern.
 */
export function laneHelpHint(state, position, options) {
  const help = laneHelpAt(position, options);
  if (!help) return '';
  if (!usableState(state)) return '';
  if (laneHelpDone(state, help.id)) return `${help.name} — already helped`;
  return `lend a hand at ${help.name}`;
}
