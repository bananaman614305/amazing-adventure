// The Porter's Round: Cob's crate check, the lane's last small errand.
//
// Once Wren's lane wake is walked the lane has its answer about the shutters,
// and the porter who keeps the crates along it has one question left that only
// a pair of fresh eyes can settle: after the first dawn since the stalls opened,
// are the boxes still standing where he stacked them? Cob carries the ladder and
// cannot walk the whole lane and watch the lane both. He hands out a slip of
// stall paper to tally the crates against and pays two coins from the Watch's
// pocket when the count comes back.
//
// The shape is deliberately the wick round's and the lane wake's: pay at the
// close, not at the act, because Cob counts the coins out himself when the
// report reaches him. The act in the middle has to be real and has to be
// distinct: the crates are checked in the `day` reading whose previous reading
// was `dawn` — the first full daylight after the dawn window Sable's fourth map
// defines. That is not the boot clock (which starts in `day` with no previous
// reading) and not a day after a day, so the errand cannot be finished by
// standing still. Sharing the map readings keeps one definition of dawn in the
// game; a second spelling would drift from the map the moment the window moved.
//
// Everything here is pure: no Three.js, no DOM, no clock reads. The caller owns
// the clock and passes both readings in. Every export is total — junk state, a
// throwing getter, a hostile reading all degrade to a refusal rather than an
// exception, because the dialogue and the frame loop call these on the way to
// the screen.

import { QUESTS, setQuestStep, setFlag, getFlag, addCoins, applyStanding, hasItem, addItem, removeItem } from './state.js';

/** The same purse shape as the earlier chores: a few coins, a little standing. */
export const PORTERROUND_REWARD = { coins: 2, factionId: 'watch', delta: 4 };

/** The reading the check has to happen in, and the one that must precede it. */
export const PORTERROUND_READING = 'day';
export const PORTERROUND_PREVIOUS = 'dawn';

/** The slip of stall paper Cob hands over when the round is taken. */
export const PORTERROUND_ITEM = 'porter_slip';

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
  const inventory = read(state, 'inventory');
  return Boolean(quests && typeof quests === 'object'
    && flags && typeof flags === 'object'
    && Array.isArray(inventory));
}

/** A quest status read safely, 'none' on junk. */
function statusOf(state, questId) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, questId);
  return typeof status === 'string' && status.length ? status : 'none';
}

/** A flag read that cannot be sprung by a throwing getter or a bad state. */
function flagOf(state, key) {
  try {
    return getFlag(state, key);
  } catch (e) {
    return undefined;
  }
}

/** Whether the slip is in the pack, guarded against a throwing inventory. */
function holdsSlip(state) {
  try {
    return hasItem(state, PORTERROUND_ITEM) === true;
  } catch (e) {
    return false;
  }
}

/**
 * Whether Cob will offer the porter's round right now: Wren's lane wake — the
 * end of the lane's story — is finished, and the round is not yet taken.
 */
export function porterroundEligible(state) {
  try {
    if (!usable(state)) return false;
    if (statusOf(state, 'laneWake') !== 'done') return false;
    // The raw row, not the tolerant statusOf: a row holding something that is
    // not a step id ('none' or absent is the only "untaken" shape) is a corrupt
    // save, and offering the errand over it could strand the round.
    const row = read(read(state, 'quests'), 'porterRound');
    if (row !== undefined && row !== 'none') return false;
    return true;
  } catch (e) {
    return false;
  }
}

/** Takes Cob's round: the slip of stall paper to tally the lane's crates against. */
export function startPorterround(state) {
  if (!usable(state)) return noChange();
  if (!QUESTS.porterRound) return noChange();
  try {
    const row = read(read(state, 'quests'), 'porterRound');
    if (row !== undefined && row !== 'none') {
      return noChange('Cob has already given you the porter’s round.');
    }
    if (statusOf(state, 'laneWake') !== 'done') {
      return noChange('The lane is not awake yet. Cob has no round for you until Wren’s wake is walked.');
    }
    setQuestStep(state, 'porterRound', 'started');
    if (statusOf(state, 'porterRound') !== 'started') return noChange();
    // The slip is the tally, not a token to spend: without it the round is only
    // a promise, so the inventory write is guarded and a failure leaves the
    // round open rather than half-started.
    try {
      if (!hasItem(state, PORTERROUND_ITEM)) addItem(state, PORTERROUND_ITEM);
    } catch (e) {
      return noChange();
    }
    if (!holdsSlip(state)) {
      setQuestStep(state, 'porterRound', 'none');
      return noChange();
    }
    return { changed: true, message: 'Quest started: The Porter’s Round', topic: 'porter_round_started' };
  } catch (e) {
    return noChange();
  }
}

/**
 * The act: walking the lane in the first day after a dawn and finding the crates
 * standing. Refused in every other reading, and refused in the day reading
 * unless the reading before it was dawn — the boot clock starts in `day` with
 * no previous reading and must not count, and neither may a second day. The
 * caller owns both readings; the frame loop passes `lastMapReading` as
 * `previous`, the same marker the lane wake reads.
 */
export function checkPorterround(state, reading, previous = null) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'porterRound') !== 'started') {
      return noChange('You are not carrying Cob’s porter’s round.');
    }
    if (!holdsSlip(state)) {
      return noChange('You have lost Cob’s slip. He will write you another.');
    }
    if (reading !== PORTERROUND_READING) {
      return noChange('Cob’s crates are counted in full daylight. Come back when the day is properly up.');
    }
    if (previous !== PORTERROUND_PREVIOUS) {
      return noChange('This is not the first day after a dawn. Cob wants the lane counted once the dawn has broken into day.');
    }
    setQuestStep(state, 'porterRound', 'checked');
    if (statusOf(state, 'porterRound') !== 'checked') return noChange();
    return { changed: true, message: 'You walk Cob’s round and count the crates along the lane. Every stack is standing.', topic: 'porter_round_checked' };
  } catch (e) {
    return noChange();
  }
}

/** Closes the round with Cob. Pays once, keyed on a flag so no clock trick farms it. */
export function finishPorterround(state) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'porterRound') !== 'checked') {
      return noChange('Cob is waiting on a counted round, not a promise.');
    }
    if (!holdsSlip(state)) {
      return noChange('Cob’s slip is the tally. Without it there is nothing to count against.');
    }
    if (flagOf(state, 'porterroundPaid') === true) return noChange('Cob has already paid for this round.');
    // Close the step before burning the one-time flag: if the table silently
    // discards the write, the round is still open and the flag is still unset.
    setQuestStep(state, 'porterRound', 'done');
    if (statusOf(state, 'porterRound') !== 'done') return noChange();
    setFlag(state, 'porterroundPaid', true);
    try {
      removeItem(state, PORTERROUND_ITEM);
    } catch (e) { /* the round is closed; a stuck slip must not undo the pay */ }
    addCoins(state, PORTERROUND_REWARD.coins);
    const standing = applyStanding(state, { factionId: PORTERROUND_REWARD.factionId, delta: PORTERROUND_REWARD.delta });
    const parts = [`Quest complete: The Porter’s Round (+${PORTERROUND_REWARD.coins} coins). The crates are standing along the lane, and Cob has the count.`];
    if (standing.message) parts.push(standing.message);
    return { changed: true, message: parts.join(' '), topic: 'porter_round_done', opinion: 2, reward: PORTERROUND_REWARD.coins };
  } catch (e) {
    return noChange();
  }
}

/**
 * Cob writes out another slip if the first one somehow left the pack (a dropped
 * save, a bug, a hand-edited file). Without this a checked round whose slip went
 * missing could never be handed in. Only while the round is live: an untaken or
 * finished round gains nothing, so an ungated call cannot conjure a free slip.
 */
export function reissuePorterSlip(state) {
  try {
    if (!usable(state) || !QUESTS.porterRound) return noChange();
    const step = statusOf(state, 'porterRound');
    if (step !== 'started' && step !== 'checked') return noChange('Cob has no slip to re-issue.');
    if (holdsSlip(state)) return noChange('You still have Cob’s slip.');
    addItem(state, PORTERROUND_ITEM);
    return { changed: true, message: 'Cob writes out another slip of stall paper and taps the tally.', topic: 'porter_round_reissued' };
  } catch (e) {
    return noChange();
  }
}
