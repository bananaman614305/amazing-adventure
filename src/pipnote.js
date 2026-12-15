// Pip's Note: the lantern errand's follow-up, carrying a folded square of
// paper from Pip to Mara by the fountain.
//
// Cheering Pip up at dusk was the thinnest thread in the game: a favour done,
// a ribbon given, and then nothing — Pip, who runs messages for a living, never
// asked for a second one. This chore is that second ask. Once the lantern
// favour is finished, Pip trusts the player with a note for Mara, and the walk
// south to the fountain and back closes the errand the way the other chores
// close: the act in the middle, the word to the giver at the end.
//
// The shape is deliberately the wick round's, because the two errands are the
// same shape of thing: pay at the act, close at the report. Mara hands over the
// two coins when the note changes hands — her line in dialogue says so, and a
// spoken promise of coins the purse never sees would read as a lie — and the
// quest only finishes when the player carries Mara's reaction back to Pip and
// hears it out. The note itself is removed from the pack at delivery, so the
// errand cannot be handed in twice, and the pay is keyed on a flag for the same
// reason the wick round's is: no clock trick should farm it.
//
// Everything here is pure: no Three.js, no DOM, no clock reads. Every export is
// total — junk state, a throwing getter, a frozen table all degrade to a
// refusal rather than an exception, because the dialogue calls these from the
// interaction path and a hostile save must not wedge a conversation.

import {
  QUESTS, setQuestStep, setFlag, getFlag, addCoins, applyStanding,
  addItem, removeItem, hasItem
} from './state.js';

/** The same purse shape as the earlier chores: a few coins, a little standing. */
export const PIPNOTE_REWARD = { coins: 2, factionId: 'keepers', delta: 4 };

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

/**
 * True when the state carries the three tables this errand reads and writes.
 * The inventory is required because hasItem/addItem/removeItem assume it
 * exists; a state without one is junk to this module even if its quest table
 * looks fine, and refusing is better than half-applying the errand.
 */
function usable(state) {
  if (!state || typeof state !== 'object') return false;
  const quests = read(state, 'quests');
  const flags = read(state, 'flags');
  const inventory = read(state, 'inventory');
  return Boolean(
    quests && typeof quests === 'object'
    && flags && typeof flags === 'object'
    && Array.isArray(inventory)
  );
}

/** A quest status read safely, 'none' on junk. */
function statusOf(state, questId) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, questId);
  return typeof status === 'string' && status.length ? status : 'none';
}

/** Whether the pack holds the note, read without trusting the helpers' shape. */
function holdsNote(state) {
  const inventory = read(state, 'inventory');
  return Array.isArray(inventory) && inventory.includes('pip_note');
}

/**
 * Whether Pip will offer the note errand right now: the lantern favour is
 * finished, the errand not yet taken, and no note already in the pack. The
 * last clause matters for a hand-edited save that holds the paper without the
 * errand — offering a second copy would strand the first one forever.
 */
export function pipnoteEligible(state) {
  try {
    if (!usable(state)) return false;
    if (statusOf(state, 'cheer') !== 'done') return false;
    if (statusOf(state, 'pipnote') !== 'none') return false;
    return !holdsNote(state);
  } catch (e) {
    return false;
  }
}

/**
 * Takes Pip's errand: the folded note goes into the pack and the quest steps
 * straight to carrying it. The `started` step remains in the quest table for
 * saves that record the promise before the paper changes hands, and this
 * function accepts it, but the dialogue hands the note over in the same breath
 * as the promise, so the normal path never rests there.
 */
export function startPipnote(state) {
  if (!usable(state)) return noChange();
  if (!QUESTS.pipnote) return noChange();
  try {
    const status = statusOf(state, 'pipnote');
    if (status !== 'none' && status !== 'started') {
      return noChange('Pip has already trusted you with the note.');
    }
    if (statusOf(state, 'cheer') !== 'done') {
      return noChange('Pip is still waiting to hear about the lanterns. The note can wait until then.');
    }
    if (holdsNote(state)) return noChange('You already have Pip’s note folded in your pack.');
    addItem(state, 'pip_note');
    setQuestStep(state, 'pipnote', 'note_carried');
    // Verify the writes landed rather than trusting the calls: a table that
    // silently discards a set must not produce an errand the player is told
    // they hold but the save does not.
    if (!holdsNote(state) || statusOf(state, 'pipnote') !== 'note_carried') return noChange();
    return { changed: true, message: 'Quest started: Pip’s Note', topic: 'pip_note_carried' };
  } catch (e) {
    return noChange();
  }
}

/**
 * The act: handing Mara the note. Requires the step and the paper together, so
 * a save that lost one cannot collect on the other, and removes the note as it
 * pays — Mara's two coins for the walk, paid once, keyed on `pipnotePaid`.
 */
export function deliverPipnote(state) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'pipnote') !== 'note_carried') {
      return noChange('You have no note for Mara.');
    }
    if (!holdsNote(state)) return noChange('The note is not in your pack.');
    if (!hasItem(state, 'pip_note')) return noChange('The note is not in your pack.');
    removeItem(state, 'pip_note');
    setQuestStep(state, 'pipnote', 'delivered');
    if (holdsNote(state) || statusOf(state, 'pipnote') !== 'delivered') return noChange();
    const paid = !getFlag(state, 'pipnotePaid');
    if (paid) setFlag(state, 'pipnotePaid', true);
    const parts = ['You hand Mara Pip’s folded note. She reads it twice, smiling.'];
    if (paid) {
      addCoins(state, PIPNOTE_REWARD.coins);
      parts[0] = `You hand Mara Pip’s folded note. She reads it twice, smiling. +${PIPNOTE_REWARD.coins} coins.`;
      const standing = applyStanding(state, { factionId: PIPNOTE_REWARD.factionId, delta: PIPNOTE_REWARD.delta });
      if (standing?.message) parts.push(standing.message);
    }
    return {
      changed: true,
      message: parts.join(' '),
      topic: 'pip_note_delivered',
      opinion: 1,
      reward: paid ? PIPNOTE_REWARD.coins : 0
    };
  } catch (e) {
    return noChange();
  }
}

/**
 * Closes the errand with Pip: carrying Mara's reaction back. Pays nothing —
 * Mara already paid for the walk — but the quest is not done until Pip hears
 * how the note landed, because Pip is the giver and a report undelivered is an
 * errand unfinished.
 */
export function finishPipnote(state) {
  if (!usable(state)) return noChange();
  try {
    if (statusOf(state, 'pipnote') !== 'delivered') {
      return noChange('Pip is waiting to hear how Mara took the note.');
    }
    setQuestStep(state, 'pipnote', 'done');
    if (statusOf(state, 'pipnote') !== 'done') return noChange();
    return {
      changed: true,
      message: 'Quest complete: Pip’s Note. Pip beams like the lanterns at dusk.',
      topic: 'pip_note_done',
      opinion: 2,
      reward: 0
    };
  } catch (e) {
    return noChange();
  }
}
