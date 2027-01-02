// The ending. This module composes the epilogue from what the player actually did,
// so that finishing the story does not end in silence but in a deliberate close.
//
// The epilogue is deliberately composed from what the player actually did, using
// the same `outcomes` record the journal uses, plus their standing. There is no
// single "you win" text: two players who finish the same seven quests can read
// materially different endings, and the ending never claims something that did
// not happen.

import { QUEST_ORDER, CHORE_ORDER, QUESTS, questStatus, hasPerk } from './state.js';
import { reputation, tierFor, FACTIONS } from './factions.js';
import { lanternClause, exitLightClause } from './endingtime.js';
import { WICK_WINDOW_PHRASE } from './wickwindow.js';
import { FOUNTAIN_WISH_FLAG } from './fountainwish.js';
// Round 291: the bunting hitch is the second memento flag, so the epilogue has
// to know the id it is written under instead of guessing at a hand-copied string
// that could drift from the one the repair actually sets.
import { BUNTING_REPAIR_FLAG } from './buntingrepair.js';
// Round 293: Wren's vouch is the third memento flag. It is read from the module
// that sets it (src/lanevouch.js imports only state, lanehelp and factions, so
// this adds no cycle and the epilogue cannot drift from the flag's real name).
import { LANE_VOUCH_FLAG } from './lanevouch.js';

/** True when every branching quest has a recorded outcome. */
export function hasAllOutcomes(state) {
  return Object.keys(BRANCH_LINES).every((questId) => Boolean(state.outcomes?.[questId]));
}

/** True when every quest in QUEST_ORDER has been completed. */
export function storyComplete(state) {
  return QUEST_ORDER.every((questId) => questStatus(state, questId) === 'done');
}

/** How many quests are finished, for progress display. */
export function storyProgress(state) {
  const done = QUEST_ORDER.filter((questId) => questStatus(state, questId) === 'done').length;
  return { done, total: QUEST_ORDER.length, complete: done === QUEST_ORDER.length };
}

/**
 * One line per branch choice the player made. Only branching quests appear here,
 * because those are the ones where two players' games genuinely differ.
 */
const BRANCH_LINES = {
  ledger: {
    name: 'You wrote the trader’s name in Wren’s ledger. The Watch got its culprit and the lane got its accounts back.',
    cover: 'You kept the trader’s name out of Wren’s ledger. The lane never forgot that you could have sold him and did not.'
  },
  toll: {
    collected: 'You paid Oswin’s toll out of your own purse rather than argue, and Halden has the coin to show for it.',
    waived: 'You talked Halden into waiving the toll. Oswin kept his money and owes you a favour he will not enjoy repaying.'
  },
  arrears: {
    pay: 'The lane’s arrears went south in full and Mara signed for them.',
    forgive: 'You carried the lane’s arrears to Mara and she wrote them off, which the Watch will have questions about come winter.'
  }
};

export function branchLines(state) {
  const lines = [];
  for (const questId of Object.keys(BRANCH_LINES)) {
    const outcome = state.outcomes?.[questId];
    let text = outcome && BRANCH_LINES[questId]?.[outcome];
    // The waived toll bought a favour, and the epilogue claims it is still owed
    // — but the favour is one-time and can be called in before the story ends.
    // The ending never claims something that did not happen, so once the perk
    // is gone the line pastes the repayment instead of a debt that no longer
    // exists.
    if (questId === 'toll' && outcome === 'waived' && text) {
      text = hasPerk(state, 'oswin_favour')
        ? text
        : 'You talked Halden into waiving the toll. Oswin kept his money and paid the favour back grudgingly.';
    }
    if (text) lines.push({ questId, outcome, text });
  }
  return lines;
}

/**
 * The late faction chores live outside QUEST_ORDER, so the spine can finish
 * without ever touching them. They exist to make the Keepers and the Watch
 * matter in the final third, which only works if the ending remembers them: an
 * ending that stays silent about a walked wick round makes that work invisible.
 * A chore that was never taken, or is half-finished, gets no line at all.
 */
const SIDE_WORK_LINES = {
  wicks: `You walked Mara’s wick round ${WICK_WINDOW_PHRASE}, and the plaza lanterns have burned steadier for it.`,
  tally: 'You gave Halden his gate count, and the open gate has a tally behind it now.',
  maps: 'You brought Sable the fourth map: the plaza at dawn, at day, at dusk and at night, seen through your own eyes from the terrace.',
  pipnote: 'You carried Pip’s note to Mara by the fountain, and brought her laughing reply back to its author.',
  laneWake: 'You walked Wren’s dawn wake and found the lane stalls opening on time, and the Market had its thanks for it.',
  porterRound: 'You walked Cob’s porter round and found his crates standing along the lane, and the Watch had its thanks for it.'
};

/** One line per late chore actually finished, in CHORE_ORDER. */
export function sideWorkLines(state) {
  return CHORE_ORDER
    .filter((choreId) => SIDE_WORK_LINES[choreId] && questStatus(state, choreId) === 'done')
    .map((choreId) => ({ choreId, text: SIDE_WORK_LINES[choreId] }));
}

/**
 * Small things the player did that are neither an errand nor a chore: there is
 * no quest row behind them, only a save flag. Round 287's fountain wish is the
 * first, round 291's bunting hitch the second and round 293's vouch the third —
 * all things the ending used to be silent about, which made a finished story
 * forget the coin in the basin, the strand it left square and the word Wren
 * spoke for the player in the lane. They sit after the side work in the panel,
 * and a memento is spoken only when its flag is strictly `true`, so a
 * hand-edited or throwing save cannot make the ending claim a coin that was
 * never tossed, a rope that was never hitched or a vouch that was never given.
 * The vouch is here and not among the branch lines because it has no quest row
 * and leaves no outcome — only the flag and a standing gain the ledger already
 * reports — so nothing else in the ending would ever mention it.
 */
export const FOUNTAIN_COIN_MEMENTO = 'fountainCoin';
export const BUNTING_MEMENTO = 'buntingTaut';
export const VOUCH_MEMENTO = 'laneVouched';

const MEMENTO_LINES = {
  fountainCoin: 'You tossed a coin into the plaza fountain. It still lies under the water, and the fountain keeps whatever you asked of it.',
  buntingTaut: 'You hitched Oswin’s rope across the lane’s bunting. The strand hangs square now, and the lane looks like it was meant to.',
  laneVouched: 'You handed Wren the lane’s favour, and she spoke your name up and down the lane. The cord is knotted through her ledger now, and the Market remembers.'
};

/** A guarded property read: a throwing getter reads as absent. */
function safeRead(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** True only when the save's flag is strictly `true`; junk reads as not set. */
function flagIsSet(state, flag) {
  const flags = safeRead(state, 'flags');
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return false;
  return safeRead(flags, flag) === true;
}

/**
 * One line per memento whose flag is set, in a fixed order: the coin first, the
 * hitch second, the vouch third. That is the order the rounds grew them, so a
 * player who did all three reads the mementos in the order the game came to
 * know them, and the order never depends on which flag happens to sit first in
 * a hand-edited save. The hitch and the vouch are not chores — neither has a
 * quest row and neither appears in the side work — they are a spent coil of
 * rope and a spoken word, which is exactly why each needs a memento to be
 * remembered at all.
 */
export function mementoLines(state) {
  const lines = [];
  if (flagIsSet(state, FOUNTAIN_WISH_FLAG)) {
    lines.push({ mementoId: FOUNTAIN_COIN_MEMENTO, text: MEMENTO_LINES[FOUNTAIN_COIN_MEMENTO] });
  }
  if (flagIsSet(state, BUNTING_REPAIR_FLAG)) {
    lines.push({ mementoId: BUNTING_MEMENTO, text: MEMENTO_LINES[BUNTING_MEMENTO] });
  }
  if (flagIsSet(state, LANE_VOUCH_FLAG)) {
    lines.push({ mementoId: VOUCH_MEMENTO, text: MEMENTO_LINES[VOUCH_MEMENTO] });
  }
  return lines;
}

/** The faction the player stands best and worst with, at the end. */
export function standingSummary(state) {
  const ranked = Object.keys(FACTIONS)
    .map((factionId) => ({
      factionId,
      name: FACTIONS[factionId].name,
      score: reputation(state, factionId),
      tier: tierFor(reputation(state, factionId)).id,
      tierName: tierFor(reputation(state, factionId)).name
    }))
    .sort((a, b) => b.score - a.score);
  return { best: ranked[0], worst: ranked[ranked.length - 1], all: ranked };
}

/**
 * A closing paragraph on where the player ended up with each faction. Written
 * per tier so it is honest about hostility as well as gratitude — an ending that
 * congratulates a player the Watch hates would be a lie.
 */
const FACTION_CLOSERS = {
  keepers: {
    trusted: 'Mara leaves the north lantern to you now, and does not check it after.',
    warm: 'Mara nods when you pass, which from her is a speech.',
    neutral: 'Mara keeps her distance, polite and no more.',
    cold: 'Mara keeps the fountain between you when she can.',
    hostile: 'Mara will not look at you, and the lanterns burn a little later every night.'
  },
  trade: {
    trusted: 'Oswin sets aside a crate for you and refuses to take payment for it.',
    warm: 'Oswin calls you by name and means it.',
    neutral: 'Oswin will sell to you, and watch you while he does.',
    cold: 'Oswin quotes you prices he knows you will refuse.',
    hostile: 'Oswin’s stall closes as you approach, and stays closed.'
  },
  watch: {
    trusted: 'Halden salutes you at the gate, and the gate stands open.',
    warm: 'Halden gives you a nod instead of a challenge.',
    neutral: 'Halden counts you in and out and says nothing.',
    cold: 'Halden searches you every time you pass the gate.',
    hostile: 'Halden has written your description in the gate ledger, underlined.'
  }
};

export function factionClosers(state) {
  return Object.keys(FACTIONS).map((factionId) => {
    const tier = tierFor(reputation(state, factionId)).id;
    return {
      factionId,
      name: FACTIONS[factionId].name,
      tier,
      text: FACTION_CLOSERS[factionId]?.[tier] || ''
    };
  }).filter((entry) => entry.text);
}

/**
 * The closing clause about the lane's books. Round 228: the opening used to
 * claim the books were "as straight as they have been in a month" whoever
 * took the arrears south, but the forgive branch says the Watch will have
 * questions about the shortfall — the two sentences contradicted each other.
 * The clause now reads the recorded arrears outcome: paid keeps the straight
 * wording, forgiven admits the shortfall, and a save with no record says only
 * that the books are closed for the season.
 */
export function booksClause(state) {
  let outcome;
  try {
    outcome = state?.outcomes?.arrears;
  } catch (e) {
    outcome = undefined;
  }
  if (outcome === 'pay') return 'the lane’s books are as straight as they have been in a month';
  if (outcome === 'forgive') return 'the lane’s books are closed with a shortfall written off and noted for the Watch';
  return 'the lane’s books are closed for the season';
}

/**
 * The full epilogue. Returns null until the story is actually complete, so the
 * game cannot show an ending to someone who has not finished it.
 *
 * `phase` is the current phase id (or a phase object, or a clock reading). Both
 * time claims in the ending are composed from it rather than written in, so a
 * finish at noon does not read about lanterns that are unlit and a finish at
 * midnight does not offer to walk out "while the light is still good".
 */
export function buildEpilogue(state, phase = null) {
  if (!storyComplete(state)) return null;
  const branches = branchLines(state);
  const standing = standingSummary(state);
  const closers = factionClosers(state);
  return {
    title: 'The plaza at closing',
    opening: `Seven errands, and none of them were only errands. ${lanternClause(state, phase)}, the gate is open, and ${booksClause(state)}.`,
    branches,
    // A save finished before branches were recorded (or a hand-edited one) has no
    // outcomes. Saying nothing about what the player chose would be a quiet lie,
    // so the ending admits the record is incomplete instead of implying it is not.
    branchesUnrecorded: !hasAllOutcomes(state),
    sidework: sideWorkLines(state),
    mementos: mementoLines(state),
    closers,
    standing,
    closing: `The plaza does not need you any more. It is a strange thing to be given. You could stay, and the market would keep, and someone would find you a crate to sit on. Or you could walk out through the north gate ${exitLightClause(state, phase)}.`
  };
}
