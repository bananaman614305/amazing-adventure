// The north terrace: the game never recorded that the player reached it, even
// though the terrace is the whole point of Sable's map — the one spot in the
// plaza where all four lanterns, the whole ring, is visible at once — and even
// though several quests visibly change what a watcher up there sees: the oil
// quest saves the north lantern's light, the key opens the gate Wren paces,
// the toll and ledger move the lane's money, the night light and the wick round
// are walks the terrace overlooks. Sable is the character who would notice all
// of this; these lines are what he says when you come back up with a task in
// your pocket. The reactions are keyed to quests, not to steps, so the same
// line holds whether the task is new or already done — the terrace view is the
// framing, the quest is the point.
import { setFlag, questStatus, QUEST_ORDER } from './state.js';
import { CHORE_ORDER } from './state.js';
import { WICK_WINDOW_PHRASE } from './wickwindow.js';

export const REACTIONS = {
  // The two opening quests, so a player who has just spoken to Mara or Halden
  // and hasn't yet been up the ramp still finds Sable has something to say
  // about the work in their pocket. Without these the very earliest errands —
  // and the only ones active before any later quest unlocks — had no line.
  lanterns: 'Mara’s spark lantern is the north one. From up here you can see the whole ring it has to light, and why she keeps such careful count of the oil.',
  key: 'Halden’s brass key is a small thing to hold a gate. Look down at the grass south-east of him, by the crates: that is where a dropped thing would fall and not be seen.',
  // Round 226: Pip's lantern favour and Pip's note were the last two errands
  // with no terrace line, so a player carrying either one up the ramp got
  // nothing from Sable. Both lines point at what the terrace can actually see
  // of the errand: the ring coming on at dusk, and the whole walk down to
  // Mara's fountain.
  cheer: 'Pip wants the lanterns watched from the north wall at dusk. From up here you see the whole ring come on at once; from the wall you see the minute each lantern takes. Give Pip that minute and the ribbon is yours.',
  pipnote: 'Pip’s folded note goes down to Mara by the fountain. From up here you can see the whole walk before you start it, and the look on Mara’s face when she reads it.',
  nightlight: 'The terrace has the best seat for the lane lamps, but you will still have to walk the post at the far end, past the barrels. The lamp does not carry itself.',
  ledger: 'From up here the lane reads like a ledger: every stall a column, every light a figure. Wren’s book is somewhere down there, and the north end of the lane, past the barrels, is where the numbers stop adding up.',
  toll: 'Look south past the gate. That is the toll house where the Watch sits, and Oswin’s debt is written in the lane’s ledgers. The plaza is bright; the lane is still counting.',
  wicks: `The wick round is best done from up here, where you can see all four lantern flames at once. Trim them ${WICK_WINDOW_PHRASE} and the whole ring will burn steady, and Mara will know it.`,
  tally: 'The tally is a walk out through the gate and back, past the barrels and into the lane. From up here you can see both ends of that walk before you start it, which is more than Halden gets from his post.',
  maps: 'You are standing in one of the four sheets I draw. Watch the plaza from here at dawn, at day, at dusk and at night, and you will see the lanterns redraw it each time.'
};

// The menu labels are deliberately short: a dialogue choice is a button, and a
// two-hundred-character sentence rendered as a button is unreadable on a phone
// and untabbable on a keyboard. The full sentence stays the reply text.
export const REACTION_LABELS = {
  lanterns: 'About Mara’s lantern?',
  key: 'Where did Halden drop it?',
  cheer: 'Watching from the wall?',
  nightlight: 'About the lane lamps…',
  ledger: 'What do you see from here?',
  toll: 'What about the toll house?',
  wicks: 'The wick round, from up here?',
  tally: 'How does the tally look?',
  maps: 'What am I looking at?',
  pipnote: 'What does the note say?'
};

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** A flags table that is an object, or undefined when the state is unusable. */
function flagsTable(state) {
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return undefined;
  return flags;
}

/** A quests table that is an object, or undefined when the state is unusable. */
function questsTable(state) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return undefined;
  return quests;
}

/**
 * Whether the state can be read safely. The game state always has both a flags
 * and a quests table, so a state without them is hostile (junk, a Proxy that
 * throws) and every export must degrade to a refusal rather than throw.
 */
function usableState(state) {
  if (!state || typeof state !== 'object') return false;
  if (!flagsTable(state)) return false;
  if (!questsTable(state)) return false;
  return true;
}

/** Does the seen_terrace flag already hold? Total on hostile state. */
function getSeen(state) {
  const flags = flagsTable(state);
  if (!flags) return false;
  return flags.seen_terrace === true;
}

/** Marks the terrace as visited. Returns true only on the first visit. */
export function visitTerrace(state) {
  if (!usableState(state)) return false;
  if (getSeen(state)) return false;
  try {
    setFlag(state, 'seen_terrace', true);
  } catch (e) {
    // A frozen flags table is hostile: the flag cannot stick, so the visit
    // must not be reported as done.
    return false;
  }
  return true;
}

/** True once the player has been up on the terrace. Total: false on junk. */
export function seenTerrace(state) {
  if (!usableState(state)) return false;
  return Boolean(getSeen(state));
}

/** Sable's line for one quest at the terrace, or '' when he has nothing to say. */
export function terraceReaction(state, questId) {
  if (!usableState(state)) return '';
  if (typeof questId !== 'string' || !REACTIONS[questId]) return '';
  if (!getSeen(state)) return '';
  if (questStatus(state, questId) === 'none') return '';
  return REACTIONS[questId];
}

/**
 * Every quest Sable will talk about from the terrace, in the order the quests
 * live in state, so the choices read like a story and not like a list.
 * Array, possibly empty. Total: [] on junk.
 */
export function terraceReactions(state) {
  if (!usableState(state)) return [];
  if (!getSeen(state)) return [];
  const questIds = [...QUEST_ORDER, ...CHORE_ORDER];
  const active = [];
  for (const questId of questIds) {
    if (!REACTIONS[questId]) continue;
    if (questStatus(state, questId) !== 'none') active.push(questId);
  }
  return active.map((questId) => ({
    quest: questId,
    label: REACTION_LABELS[questId] || 'What do you see?',
    line: REACTIONS[questId]
  }));
}
