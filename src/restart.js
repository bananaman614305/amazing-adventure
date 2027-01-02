// "Begin again" — the way back to the first morning.
//
// Once a player has done something in the plaza, the journal's ending section
// offers them a way to begin the story again from the beginning, clearing the
// saved progress. The wording, the two-press arming rule and the "does this
// state have any progress to lose" decision all live here, so the overlay, the
// journal ending section and the unit tests cannot drift apart. Nothing about
// the decision needs a GPU, a DOM or a clock, so the module is pure and total:
// a hand-edited or half-loaded state gets an answer, never a throw.

export const RESTART_LABEL = 'Begin again';
// The second press is the confirmation. A single click that wipes a save is too
// easy to make by accident, so the same control arms itself first.
export const RESTART_ARMED_LABEL = 'Begin again? Press again to clear your progress';
export const RESTART_TOAST = 'You begin again. The plaza is as you first found it.';
// The spoken form names what was lost, because a screen-reader user does not
// see the toast that fades.
export const RESTART_SPOKEN = 'You begin again. Everything you did here has been cleared.';
// Where a fresh story starts: the south end of the plaza, facing the fountain
// (yaw 0), on the first morning's clock reading.
export const RESTART_WORLD = Object.freeze({ x: 0, z: 13, yaw: 0, clock: 8 });

// The coin count a `createInitialState()` starts with. A change in either
// direction (spent or earned) means the player has touched the purse.
const FRESH_COINS = 6;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasKeys(value) {
  return isRecord(value) && Object.keys(value).length > 0;
}

/**
 * True when the state shows the player has done anything at all: any quest
 * moved off 'none', anything in the pack, a perk, a recorded outcome, a memory
 * of an NPC, or a coin count that has moved from the fresh six. A fresh
 * `createInitialState()` returns false; anything hostile — null, a number, a
 * string — returns false rather than throwing.
 */
export function hasProgress(state) {
  try {
    if (!isRecord(state)) return false;

    const quests = state.quests;
    if (isRecord(quests) && Object.values(quests).some((status) => status !== 'none')) {
      return true;
    }
    if (Array.isArray(state.inventory) && state.inventory.length > 0) return true;
    if (hasKeys(state.perks)) return true;
    if (hasKeys(state.outcomes)) return true;
    if (hasKeys(state.memory)) return true;

    const flags = state.flags;
    if (isRecord(flags)) {
      const coins = flags.coins;
      if (typeof coins === 'number' && Number.isFinite(coins) && coins !== FRESH_COINS) return true;
    }
    return false;
  } catch {
    // A throwing getter on a hostile object is still "no progress", never a crash.
    return false;
  }
}

/**
 * The state of the "Begin again" control. Idle it shows a plain label; once
 * armed (and only when there is progress to clear) it asks for the second
 * press. Arming without progress is ignored: there is nothing to wipe.
 */
export function restartOffer(state, armed = false) {
  const show = hasProgress(state);
  const isArmed = Boolean(armed) && show;
  return {
    show,
    armed: isArmed,
    label: isArmed ? RESTART_ARMED_LABEL : RESTART_LABEL
  };
}
