// What the game wants from the player next, in one sentence.
//
// Two gaps motivated this module. The quest tracker narrated what had already
// happened but never said what to do about it, so a player mid-quest had to
// re-read prose and infer the next move. And before the first quest starts the
// tracker held a dead sentence while the use key did nothing at all when no
// talk target was in range — a silent no-op the player could not tell from a
// broken control.
//
// The guidance is a pure function of the save and of the controls the device
// actually has, so main.js only places strings and the screen reader hears the
// same sentence. Every export is total: junk input yields the fresh-start line,
// never a throw and never NaN/undefined in the output. This module has no DOM,
// no Three.js and no clock reads.

import { QUEST_ORDER, CHORE_ORDER } from './state.js';
// The device rule has one owner. Re-imported rather than re-written so the
// tracker and the use-key answer say "tap Use" on exactly the same devices the
// keyboard hint says E on.
import { useAction } from './controlwording.js';
import { WICK_WINDOW_PHRASE } from './wickwindow.js';

/**
 * The next concrete move for every active quest step, keyed by the step id the
 * save already carries. This table deliberately does not repeat the journal
 * prose: the journal narrates what happened, the objective says what to do
 * about it. A unit test walks QUESTS and fails if any step id is missing here,
 * so a new step cannot ship without guidance.
 */
export const STEP_OBJECTIVES = {
  lanterns: {
    started: 'Ask Oswin at the market stall for the only oil in the plaza.',
    oil_bought: 'Take the oil to Mara by the fountain.',
    delivered: 'Hand the oil to Mara.'
  },
  key: {
    started: 'Look for the brass key in the grass by the crates south-east of the fountain.',
    found: 'Return the brass key to Halden.'
  },
  cheer: {
    started: 'Stand on the north wall at dusk and watch the lanterns light the plaza.',
    watched: 'Tell Pip what you saw from the wall.'
  },
  toll: {
    started: 'Settle Oswin’s toll at his stall, or talk Halden round.',
    collected: 'Take Oswin’s toll money to Halden.',
    waived: 'Talk to Halden to close the toll.'
  },
  ledger: {
    started: 'Ask Wren what she knows about the missing toll ledger.',
    booked: 'Search the market lane for the ledger. Wren pointed you to the barrels.',
    recovered: 'Take the toll ledger back to Wren at her stall.'
  },
  arrears: {
    started: 'Carry Wren’s pouch of arrears south through the gate to Mara.',
    delivered: 'Take Mara’s mark back north to Wren in the market lane.'
  },
  nightlight: {
    started: 'Walk the lane’s lamp round after sundown. The post is at the far end, near the barrels.',
    walked: 'Take Oswin’s word back to his stall in the plaza.'
  },
  wicks: {
    // The one phrase, so the tracker cannot tell a night-phase player the
    // round has closed when trimWicks still accepts it.
    started: `Walk the plaza’s wick round ${WICK_WINDOW_PHRASE} and trim every lantern.`,
    trimmed: 'Tell Mara by the fountain that the round is done.'
  },
  tally: {
    started: 'Step out through the north gate and back so the watch has a tally.',
    walked: 'Report the gate tally to Halden.'
  },
  maps: {
    started: 'Watch the plaza from the north terrace at dawn, day, dusk and night.',
    drawn: 'Take your four readings back down to Sable at her table.'
  },
  // The note is the cheer quest's follow-up, so its start line is the only one
  // a tracker would ever show before Pip has handed it over; the tracker cannot
  // say "take the note" before the note exists.
  pipnote: {
    started: 'Ask Pip if there is anything small for you to carry.',
    note_carried: 'Take Pip’s note to Mara by the fountain.',
    delivered: 'Tell Pip how Mara took the note.'
  },
  // The last chore, Wren's dawn round. The started line names the place and the
  // hour because the walk only counts in the lane at first light, after a night;
  // the walked line sends the player back to the stall that handed the round out.
  laneWake: {
    started: 'Walk the market lane at dawn, after a night, to see the stalls open.',
    walked: 'Report the dawn walk to Wren at her toll stall.'
  },
  // Round 286: Cob the porter's crate round. The started line names the hour
  // and the place because the check only counts in the lane in the first day
  // after a dawn; the checked line sends the player back to Cob's post.
  porterRound: {
    started: 'Walk the market lane in the first full day after a dawn and check Cob’s crates against his slip.',
    checked: 'Take Cob’s slip back to him at his post in the lane.'
  }
};

/** Every quest id the guidance understands, in spine-then-chores order. */
const ALL_IDS = [...QUEST_ORDER, ...CHORE_ORDER];

/**
 * A property read that cannot be sprung by a throwing getter or a revoked
 * proxy. The header's totality promise is about every argument shape, and an
 * object with a getter that throws is a shape a caller can hand in; the live
 * save never contains one, but the promise has to be true rather than nearly
 * true.
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/**
 * An own-property check, so 'constructor' and friends never count as steps and
 * a status inherited from a prototype is not a status this save recorded.
 * hasOwnProperty itself can throw on a revoked proxy, which is why this is
 * guarded too.
 */
function own(map, key) {
  try {
    return Boolean(map) && Object.prototype.hasOwnProperty.call(map, key);
  } catch (e) {
    return false;
  }
}

/**
 * The one-sentence next move for a quest, or '' when the quest is not active.
 * Total: a junk quest id, an unknown step or a quest table of any shape reads
 * as "no guidance" rather than throwing into the HUD render.
 */
export function stepObjective(state, questId) {
  const id = typeof questId === 'string' ? questId : '';
  if (!own(STEP_OBJECTIVES, id)) return '';
  const goals = STEP_OBJECTIVES[id];
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return '';
  // Own-property only: a status the save inherited from a prototype is not a
  // step the game recorded, so it earns no sentence.
  if (!own(quests, id)) return '';
  const status = read(quests, id);
  if (typeof status !== 'string' || !own(goals, status)) return '';
  return goals[status];
}

/** Reads a quest status without letting a hostile save break the HUD render. */
function statusOf(state, id) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return '';
  if (!own(quests, id)) return '';
  const status = read(quests, id);
  return typeof status === 'string' ? status : '';
}

/** Whether every spine quest is closed, so the ending is in reach. */
function spineClosed(state) {
  return QUEST_ORDER.every((id) => statusOf(state, id) === 'done');
}

/** Whether any quest, spine or chore, is still in progress right now. */
function anyActive(state) {
  return ALL_IDS.some((id) => {
    const status = statusOf(state, id);
    return status !== '' && status !== 'none' && status !== 'done';
  });
}

/**
 * The tracker's sentence when it has no quest entries to show: an invitation
 * for a new player, or the ending for a player who has closed the spine. An
 * empty tracker with work still open should not happen (journalEntries would
 * list the work), so a save that somehow reaches it reads as the invitation.
 */
export function objectiveLine(state, options = {}) {
  // A default parameter only covers `undefined`, not `null`, and a caller can
  // hand this function either. Reading through a guard keeps the totality
  // promise true for every argument shape, not just the ones a careful caller
  // sends.
  const device = read(options, 'device');
  if (spineClosed(state) && !anyActive(state)) {
    return `Every errand in the plaza is closed. Walk where you like, or ${useAction(device)} on anyone who catches your eye.`;
  }
  return `Walk up to one of the people in the plaza and ${useAction(device)} to talk.`;
}

/**
 * The answer to pressing use with nothing in reach. The hint strip hides when
 * no interactable is close, so without this the key was silent: a miss looked
 * exactly like a broken control. If someone is visible but out of range the
 * sentence names them, because walking closer is the actual fix.
 */
export function useMissed(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const action = useAction(read(source, 'device'));
  const raw = read(source, 'nearbyName');
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name) return `Too far from ${name}. Walk closer, then ${action}.`;
  return `Nothing close enough to use. Walk up to someone or something, then ${action}.`;
}