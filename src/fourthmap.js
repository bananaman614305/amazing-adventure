// The Fourth Map: Sable's four-phase terrace errand.
//
// Sable the Cartographer's whole character is that she draws the same plaza four
// times, once for each hour the light changes — and until now nothing in the
// game asked the player to look. The terrace is the one spot where all four
// lanterns and the whole ring are visible at once, so this chore turns her line
// into an errand: stand up there in each of the four readings, then come back
// down and tell her what changed between them.
//
// The interesting decision is where "dawn" comes from. A clock-only rule would
// make the wrapped clock below DAWN_WINDOW the dawn reading, but the game boots
// at clock 8 — inside that window — so a player standing on the terrace at spawn
// would collect dawn for free without ever having watched a night end. Dawn
// therefore only counts when the reading before it was night: the player has to
// actually see the sky come up. Every other reading stands on its own.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no randomness.
// The clock is passed in from main.js, and the phase tables come from daynight.js
// so the errand can never disagree with the sky. Every export is total — junk
// state, junk readings and throwing property getters degrade to a refusal rather
// than an exception, because these functions are called from the frame loop.

import { phaseAt, wrapClock } from './daynight.js';
import { QUESTS, setQuestStep, setFlag, addCoins, applyStanding } from './state.js';
import { seenTerrace } from './terrace.js';

/**
 * A list as prose: 'a', 'a and b', 'a, b and c', 'a, b, c and d'. Both the
 * spoken toast below and the journal's written counter name the readings still
 * owed, and two copies of this rule would drift the moment one was reworded.
 * It lives here rather than in `mapjournal.js` because that module already
 * imports from this one; the other direction would close the pair into a cycle.
 *
 * The total rule on junk: anything that is not an array is '', and within an
 * array only string entries are kept, in order, so a null, a number or a
 * throwing getter is skipped rather than stringified into 'null' or 'undefined'
 * on a line the player reads. Every read is guarded, so no input can throw.
 */
export function joinList(items) {
  let list;
  try {
    list = Array.isArray(items) ? items : [];
  } catch (e) {
    return '';
  }
  const parts = [];
  let length;
  try {
    length = list.length;
  } catch (e) {
    return '';
  }
  if (typeof length !== 'number' || !Number.isFinite(length) || length < 0) return '';
  for (let i = 0; i < length && parts.length < 100000; i += 1) {
    let item;
    try { item = list[i]; } catch (e) { break; }
    if (typeof item === 'string' && item.length) parts.push(item);
  }
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The four readings Sable draws, in the order her sheets are stacked. */
export const MAP_PHASES = ['day', 'dusk', 'night', 'dawn'];

/**
 * The closing sentence for a map whose four readings are all in hand, used by
 * *both* the recording toast here and the journal's written counter in
 * `mapjournal.js`. It lives here for the same reason `joinList` does — the
 * journal already imports this module — and because the completion sentence must
 * not exist in two spellings. Round 179 shipped it as two: the toast said
 * "in hand — bring them" and the journal "in hand. Bring them", so the same
 * finished map was described two ways and a reword of one would have left the
 * other behind. The total is interpolated from the caller's own count, never
 * written as a literal four.
 */
export function mapsInHandLine(total) {
  const count = Number.isFinite(total) ? total : MAP_PHASES.length;
  return `All ${count} readings in hand. Bring them to Sable at her table in the plaza.`;
}

/**
 * Wrapped clock seconds after midnight that still read as dawn. The day phase
 * runs 0..70; the first twenty seconds of it are the light coming up, which is
 * the sheet Sable redraws least often because it lasts about a minute.
 */
export const DAWN_WINDOW = 20;

/** The same purse shape as the two earlier chores: a few coins, a little standing. */
export const MAPS_REWARD = { coins: 2, factionId: 'keepers', delta: 4 };

// One flag per reading. The names are deliberately separate booleans rather than
// a list, so a hand-edited save cannot claim an order the player did not act out,
// and so a partially finished errand survives a reload exactly as it stood.
const READING_FLAGS = {
  day: 'mapSeenDay',
  dusk: 'mapSeenDusk',
  night: 'mapSeenNight',
  dawn: 'mapSeenDawn'
};

const noChange = (message = '') => ({ changed: false, newlySeen: [], message });

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** True when the state carries the two tables every chore reads. */
function usable(state) {
  if (!state || typeof state !== 'object') return false;
  const flags = read(state, 'flags');
  const quests = read(state, 'quests');
  return Boolean(flags && typeof flags === 'object' && quests && typeof quests === 'object');
}

/** The chore's own status, read safely: 'none' | 'started' | 'drawn' | 'done'. */
function mapsStatus(state) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, 'maps');
  return typeof status === 'string' && status.length ? status : 'none';
}

/** Whether one reading's flag already holds. Total: false on junk. */
function readingSeen(state, reading) {
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  const flag = READING_FLAGS[reading];
  if (!flag) return false;
  return read(flags, flag) === true;
}

/**
 * The reading a clock time belongs to, or null when the input is not a finite
 * number. `phaseAt` already wraps and guards, but a null here lets callers tell
 * "no reading" from "the day reading" instead of silently counting a NaN as noon.
 */
export function mapReadingAt(seconds) {
  if (!Number.isFinite(seconds)) return null;
  const phase = phaseAt(seconds).id;
  // An explicit table rather than a fallthrough to night: a phase this module
  // has never heard of is not a reading, and silently filing it under "night"
  // would let a renamed or future phase gift a sheet the player never watched.
  if (phase === 'day') return wrapClock(seconds) < DAWN_WINDOW ? 'dawn' : 'day';
  if (phase === 'dusk') return 'dusk';
  if (phase === 'night') return 'night';
  return null;
}

/** How many of the four readings the player has recorded. Total: 0 on junk. */
export function drawnCount(state) {
  let count = 0;
  for (const reading of MAP_PHASES) {
    if (readingSeen(state, reading)) count += 1;
  }
  return count;
}

/** True once every reading is recorded. Total: false on junk. */
export function allReadingsSeen(state) {
  return drawnCount(state) === MAP_PHASES.length;
}

/** The readings still owed, in sheet order. Handy for Sable's reminder line. */
export function missingReadings(state) {
  return MAP_PHASES.filter((reading) => !readingSeen(state, reading));
}

/**
 * The flag the one-time terrace hint sets, so it is offered once and never
 * again. It is deliberately not part of the reachability `stateKey`: the hint
 * has no gameplay effect, and keying it would explode the proof graph.
 */
export const MAP_HINT_FLAG = 'mapHintShown';

/** Whether the one-time terrace hint has already been offered. Total: false on junk. */
export function mapHintShown(state) {
  try {
    const flags = read(state, 'flags');
    if (!flags || typeof flags !== 'object') return false;
    return read(flags, MAP_HINT_FLAG) === true;
  } catch (e) {
    return false;
  }
}

/**
 * Offers the one-time terrace hint: sets the flag the first time. Total: a
 * junk state or a hostile flags table is a no-op that returns false.
 */
export function offerMapHint(state) {
  if (mapHintShown(state)) return false;
  try {
    if (!usable(state)) return false;
    if (!setFlag(state, MAP_HINT_FLAG, true)) return false;
  } catch (e) {
    return false;
  }
  return true;
}

/**
 * The sentence naming the readings the player still owes, for the terrace
 * hint. The owed list is read from the same source as the count, so the hint
 * and the toasts can never disagree about what is missing.
 */
export function nextReadingHint(state) {
  const owed = missingReadings(state);
  if (owed.length === 0) return mapsInHandLine(MAP_PHASES.length);
  return `Still owed: ${joinList(owed)}.`;
}

/**
 * Records one reading. `previous` is the last reading the player stood in
 * (whether or not they were on the terrace); it exists only so dawn can tell a
 * real night-to-day edge from the game's mid-morning boot clock.
 *
 * Returns `{ changed, newlySeen, message }`. `newlySeen` is a one-element array
 * on the frame that records something new, empty otherwise, so the caller can
 * toast once and autosave once without re-deriving the diff. Totality: junk
 * state, junk reading and junk previous all return the no-change shape; a frozen
 * flags table refuses rather than throws.
 */
export function recordMapReading(state, reading, previous = null) {
  if (!usable(state)) return noChange();
  if (typeof reading !== 'string' || !MAP_PHASES.includes(reading)) return noChange();
  // Read the quest before touching anything: a player who has not taken the
  // errand is not collecting sheets, and the journal must not claim they were.
  if (mapsStatus(state) !== 'started') return noChange();
  // Dawn is the one reading that needs evidence of the night before it. The
  // boot clock sits inside the window, so without this guard the errand's own
  // opening minute would hand the player the edge they never watched.
  if (reading === 'dawn' && previous !== 'night') return noChange();
  if (readingSeen(state, reading)) return noChange();

  try {
    setFlag(state, READING_FLAGS[reading], true);
  } catch (e) {
    // A frozen or hostile flags table cannot take the record, so it must not be
    // reported as taken.
    return noChange();
  }
  // A write can also fail silently: a Proxy with a no-op set trap, or a setter
  // that accepts and discards. Re-read rather than trusting the call, or the
  // player is told they hold a sheet that never landed and Sable's count is
  // short by one with no way to see why.
  if (!readingSeen(state, reading)) return noChange();
  // The toast names the count and, more usefully, what is still owed: a player
  // who has just climbed down from the terrace should not have to walk back to
  // Sable to learn which hour they are missing. `missingReadings` is total, so
  // the owed list and the count can never contradict each other here.
  const count = drawnCount(state);
  const owed = missingReadings(state);
  const label = reading.charAt(0).toUpperCase() + reading.slice(1);
  const head = `Sable's ${label} sheet is in your head (${count} of ${MAP_PHASES.length}).`;
  // The total is interpolated from the phase table, never written as a literal
  // four, so the sentence stays true if a fifth reading is ever drawn.
  const message = owed.length
    ? `${head} Still owed: ${joinList(owed)}.`
    : `${head} ${mapsInHandLine(MAP_PHASES.length)}`;
  return {
    changed: true,
    newlySeen: [reading],
    message
  };
}

/** Sable only offers the errand once the player has actually reached the terrace. */
export function mapsUnlocked(state) {
  try {
    return seenTerrace(state);
  } catch (e) {
    return false;
  }
}

/** Takes Sable's errand: the promise to watch the plaza through all four readings. */
export function startMaps(state) {
  if (!usable(state)) return noChange();
  if (!QUESTS.maps) return noChange();
  try {
    if (mapsStatus(state) !== 'none') return noChange('Sable has already given you the fourth map.');
    if (!mapsUnlocked(state)) return noChange('Sable is still drawing. Come back when you have seen the plaza from the terrace.');
    setQuestStep(state, 'maps', 'started');
    return {
      changed: true,
      newlySeen: [],
      message: 'Quest started: The Fourth Map',
      topic: 'maps_started'
    };
  } catch (e) {
    return noChange();
  }
}

/**
 * The act: bringing Sable the four readings. Only allowed once all four are in
 * hand, so the sheet Sable draws last is genuinely the player's own observation
 * rather than a promissory note.
 */
export function drawMaps(state) {
  if (!usable(state)) return noChange();
  if (mapsStatus(state) !== 'started') return noChange('You are not carrying the fourth map.');
  if (!allReadingsSeen(state)) {
    // `joinList`, not a bare join: this refusal and Sable's spoken reminder
    // used to name the owed readings with a comma and no "and", so the same
    // sentence read two ways. Every other owed-list surface (the toast, the
    // hint, the journal) already goes through joinList.
    const owed = missingReadings(state);
    return noChange(`You still owe Sable the ${joinList(owed)} reading${owed.length === 1 ? '' : 's'}.`);
  }
  try {
    setQuestStep(state, 'maps', 'drawn');
  } catch (e) {
    return noChange();
  }
  return {
    changed: true,
    newlySeen: [],
    message: 'You bring Sable all four readings. The fourth map is drawn from your eyes.',
    topic: 'maps_drawn'
  };
}

/** Closes the errand with Sable. Pays once, keyed on `mapsPaid`. */
export function finishMaps(state) {
  if (!usable(state)) return noChange();
  if (mapsStatus(state) !== 'drawn') return noChange('Sable is waiting on the four readings, not a promise.');
  if (read(state, 'flags')?.mapsPaid === true) return noChange('Sable has already paid for this map.');
  try {
    setFlag(state, 'mapsPaid', true);
    setQuestStep(state, 'maps', 'done');
    addCoins(state, MAPS_REWARD.coins);
  } catch (e) {
    // Nothing below this point runs if the purse or the quest table refused:
    // the errand stays open rather than half-closed.
    return noChange();
  }
  // Standings are the least essential part of the reward, so a failure there
  // must not turn a paid, completed quest into "nothing happened". Report the
  // completion and leave the reputation sentence out.
  let standing = { changed: false, message: '' };
  try {
    standing = applyStanding(state, { factionId: MAPS_REWARD.factionId, delta: MAPS_REWARD.delta })
      || standing;
  } catch (e) {
    standing = { changed: false, message: '' };
  }
  const parts = [`Quest complete: The Fourth Map (+${MAPS_REWARD.coins} coins). Sable sets her pen down.`];
  if (standing.message) parts.push(standing.message);
  return {
    changed: true,
    newlySeen: [],
    message: parts.join(' '),
    topic: 'maps_done',
    opinion: 2,
    reward: MAPS_REWARD.coins
  };
}
