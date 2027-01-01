// The Lane Wake: Wren's dawn round, the last errand in the lane.
//
// The ledger is closed, the arrears are signed, and the books balance — so the
// toll clerk has nothing left to chase except the question she cannot answer
// from a book: do the stalls actually open at dawn? The notice board says they
// do. Wren wants it seen, and only a walk in the first light can see it.
//
// The shape is deliberately the wick round's: pay at the close, not at the act,
// because Wren hands the coins over herself when the report reaches her stall.
// The act in the middle has to be real: the walk only counts in the lane, in
// the dawn reading Sable's fourth map already defines (the first twenty seconds
// of daylight after a night). Sharing `mapReadingAt` keeps one definition of
// dawn in the game; a second spelling would drift from the map the moment the
// window moved.
//
// Everything here is pure: no Three.js, no DOM, no clock reads. The caller owns
// the clock and passes the reading in. Every export is total — junk state, a
// throwing getter, a hostile reading all degrade to a refusal rather than an
// exception, because the dialogue and the frame loop call these on the way to
// the screen.

import { QUESTS, setQuestStep, setFlag, getFlag, addCoins, applyStanding } from './state.js';

/** The same purse shape as the earlier chores: a few coins, a little standing. */
export const LANEWAKE_REWARD = { coins: 2, factionId: 'trade', delta: 4 };

/** The reading the walk has to happen in. One word, from fourthmap's table. */
export const LANEWAKE_READING = 'dawn';

const noChange = (message = '') => ({ changed: false, message });

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** True when the state carries the tables this errand reads and writes. */
function usable(state) {
  if (!state || typeof state !== 'object') return false;
  const quests = read(state, 'quests');
  const flags = read(state, 'flags');
  return Boolean(quests && typeof quests === 'object' && flags && typeof flags === 'object');
}

/** A quest status read safely, 'none' on junk. */
function statusOf(state, questId) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, questId);
  return typeof status === 'string' && status.length ? status : 'none';
}

/**
 * Whether Wren will offer the dawn round right now: the arrears errand, which
 * is the end of the lane's story, is finished, and the round is not yet taken.
 */
export function lanewakeEligible(state) {
  try {
    if (!usable(state)) return false;
    if (statusOf(state, 'arrears') !== 'done') return false;
    // The raw row, not the tolerant statusOf: a row holding something that is
    // not a step id ('none' or absent is the only "untaken" shape) is a corrupt
    // save, and offering the errand over it could strand the round.
    const row = read(read(state, 'quests'), 'laneWake');
    if (row !== undefined && row !== 'none') return false;
    return true;
  } catch (e) {
    return false;
  }
}

/** Takes Wren's round: the promise to walk the lane at dawn. */
export function startLanewake(state) {
  if (!usable(state)) return noChange();
  if (!QUESTS.laneWake) return noChange();
  try {
    const row = read(read(state, 'quests'), 'laneWake');
    if (row !== undefined && row !== 'none') {
      return noChange('Wren has already given you the dawn round.');
    }
    if (statusOf(state, 'arrears') !== 'done') {
      return noChange('The lane’s books are not closed yet. Wren has no round for you until they are.');
    }
    setQuestStep(state, 'laneWake', 'started');
    if (statusOf(state, 'laneWake') !== 'started') return noChange();
    return { changed: true, message: 'Quest started: The Lane Wake', topic: 'lane_wake_started' };
  } catch (e) {
    return noChange();
  }
}

/**
 * The act: walking the lane in the dawn reading. Refused in every other
 * reading, and refused at dawn unless the reading before it was night — the
 * same rule `recordMapReading` applies to Sable's dawn sheet, because the game
 * boots at clock 8 (inside the dawn window) and a player who has not seen a
 * night end has not seen the lane wake, only its leftover light. The caller
 * owns both readings; the frame loop passes `lastMapReading` as `previous`.
 */
export function walkLanewake(state, reading, previous = null) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'laneWake') !== 'started') {
      return noChange('You are not carrying Wren’s dawn round.');
    }
    if (reading !== LANEWAKE_READING) {
      return noChange('The lane wakes at dawn. Come back when the first light is in it.');
    }
    if (previous !== 'night') {
      return noChange('This light is not the first light. The lane wakes at dawn, after a night.');
    }
    setQuestStep(state, 'laneWake', 'walked');
    if (statusOf(state, 'laneWake') !== 'walked') return noChange();
    return { changed: true, message: 'You walk Wren’s dawn round. The stalls are opening, shutter by shutter.', topic: 'lane_wake_walked' };
  } catch (e) {
    return noChange();
  }
}

/** Closes the round with Wren. Pays once, keyed on a flag so no clock trick farms it. */
export function finishLanewake(state) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'laneWake') !== 'walked') {
      return noChange('Wren is waiting on a walked dawn round, not a promise.');
    }
    if (getFlag(state, 'lanewakePaid')) return noChange('Wren has already paid for this round.');
    // Close the step before burning the one-time flag: if the table silently
    // discards the write, the round is still open and the flag is still unset.
    setQuestStep(state, 'laneWake', 'done');
    if (statusOf(state, 'laneWake') !== 'done') return noChange();
    setFlag(state, 'lanewakePaid', true);
    addCoins(state, LANEWAKE_REWARD.coins);
    const standing = applyStanding(state, { factionId: LANEWAKE_REWARD.factionId, delta: LANEWAKE_REWARD.delta });
    const parts = [`Quest complete: The Lane Wake (+${LANEWAKE_REWARD.coins} coins). The lane opens on time, and Wren has the word for it.`];
    if (standing.message) parts.push(standing.message);
    return { changed: true, message: parts.join(' '), topic: 'lane_wake_done', opinion: 2, reward: LANEWAKE_REWARD.coins };
  } catch (e) {
    return noChange();
  }
}
