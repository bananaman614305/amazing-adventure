// The north terrace: the game never recorded that the player reached it, even
// though the terrace is the whole point of Sable's map — the one spot in the
// plaza where all four lanterns, the whole ring, is visible at once — and even
// though several quests visibly change what a watcher up there sees: the oil
// quest saves the north lantern's light, the key opens the gate Wren paces,
// the toll and ledger move the lane's money, the night light and the wick round
// are walks the terrace overlooks. Sable is the character who would notice all
// of this; these lines are what he says when you come back up with a task in
// your pocket. The reactions are mostly keyed to quests rather than to steps,
// so the same line holds whether the task is new or already done — the terrace
// view is the framing, the quest is the point. Two errands outgrow that rule:
// their fresh lines make claims about where the errand's object is, and those
// claims stop being true once the object moves. The key (round 240) goes from
// the grass to Halden's belt; the arrears (round 242) go from Wren's pouch to
// Mara's hand to Wren's column, and the recorded pay-or-forgive branch decides
// what the closed books look like from up here.
import { setFlag, QUEST_ORDER } from './state.js';
import { CHORE_ORDER } from './state.js';
import { WICK_WINDOW_PHRASE } from './wickwindow.js';
import { BUNTING_REPAIR_FLAG } from './buntingrepair.js';

export const REACTIONS = {
  // The two opening quests, so a player who has just spoken to Mara or Halden
  // and hasn't yet been up the ramp still finds Sable has something to say
  // about the work in their pocket. Without these the very earliest errands —
  // and the only ones active before any later quest unlocks — had no line.
  lanterns: 'Mara’s spark lantern is the north one. From up here you can see the whole ring it has to light, and why she keeps such careful count of the oil.',
  key: 'Halden’s brass key is a small thing to hold a gate. Look down at the grass south-east of him, by the crates: that is where a dropped thing would fall and not be seen.',
  // Round 240: the key line is the one reaction that is about a live errand
  // with its own steps, and the fresh line — "look down at the grass" — is
  // wrong the moment the key is off the grass or already back with Halden.
  // The started line stays REACTIONS.key because Halden's own hint names the
  // crates south-east, so the terrace line still fits once he has spoken.
  // Only the found and done states replace it; the key errand records no
  // state.outcomes row, so none is read here.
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
  // Round 242: arrears was the last spine errand with no terrace line, so a
  // player carrying Wren's pouch south — or Mara's mark back north — climbed
  // the ramp and the mapmaker had nothing to say about the one errand whose
  // whole shape is a walk the terrace overlooks. This is the started line: it
  // points at what the terrace can actually see of the errand (the gate below
  // the east end of the terrace wall, the plaza and Mara's fountain south) and
  // claims nothing about the mark, which does not exist yet, or the books,
  // which are still short. The delivered and done lines live below with the
  // recorded pay/forgive branch deliverArrears writes before the row
  // collapses to 'done'.
  arrears: 'Wren’s pouch is three weeks of the lane’s toll in one bag. From up here you can see the whole walk before you start it: out through the gate below the east end of this wall, then south across the plaza to Mara at the fountain.',
  wicks: `The wick round is best done from up here, where you can see all four lantern flames at once. Trim them ${WICK_WINDOW_PHRASE} and the whole ring will burn steady, and Mara will know it.`,
  tally: 'The tally is a walk out through the gate and back, past the barrels and into the lane. From up here you can see both ends of that walk before you start it, which is more than Halden gets from his post.',
  maps: 'You are standing in one of the four sheets I draw. Watch the plaza from here at dawn, at day, at dusk and at night, and you will see the lanterns redraw it each time.',
  // Round 284: Wren's dawn round. The terrace cannot see the shutters go up
  // through the market's own roofs, but it can see the lane's first light and
  // the line of stalls at the bottom of the ramp, which is what the walk is for.
  laneWake: 'Wren wants the lane seen at first light. From up here the dawn reaches the market stalls before it reaches you — walk the lane then and you will see them opening one by one.',
  // Round 286: Cob's crate round. The terrace cannot see the crates under the
  // lane's awnings, but it can see the lane's length and the first day after a
  // dawn breaking over it, which is the hour the count has to be made in.
  porterRound: 'Cob wants his crates counted once the dawn has broken into day. From up here you can see the whole lane he stacked them along, and the sun coming up over its far end.',
  // Round 289: the wished fountain coin. This is the one reaction not keyed to
  // a quest: the wish leaves no quest row, only the fountainWish flag the coin
  // module writes, and the plaza pair already talk about it by day (round 288).
  // The terrace is the spot that can see the basin from above at every hour,
  // so Sable's line is about what he sees from up here — the coin in the
  // water — and claims nothing about who threw it or what was asked.
  fountainCoin: 'There is a brass coin in the fountain now, one side turned up. From up here the basin catches it at every hour, and the water keeps whatever was asked of it.',
  // Round 292: the second flag-keyed reaction. The middle of the lane bunting
  // hangs square now that Oswin's rope strings it taut (round 267's one-time
  // hitch), and like the coin it leaves no quest row, only a save flag. The
  // line claims what the terrace can see — the strand is tied up and straight —
  // and not who tied it or what it paid (nothing).
  buntingTaut: 'The middle of the lane bunting hangs square now. Someone tied it up with a good length of rope, and the pennants lie straight instead of flapping.'
};

// The flag-keyed reaction's key. It lives beside REACTIONS rather than in
// QUEST_ORDER or CHORE_ORDER because there is no quest row to advance: the
// reaction is active exactly while the fountain holds a coin.
export const FOUNTAIN_COIN_REACTION = 'fountainCoin';

// Round 292: the bunting hitch's key, beside the coin's and for the same
// reason: no quest row, only the round-267 flag BUNTING_REPAIR_FLAG.
export const BUNTING_REACTION = 'buntingTaut';

/** Whether the fountain holds the round-287 wish coin, read defensively. */
function fountainCoinTossed(state) {
  const flags = flagsTable(state);
  if (!flags) return false;
  return read(flags, 'fountainWish') === true;
}

/** Whether the player hitched the lane bunting taut, read defensively like the coin. */
function buntingHitched(state) {
  const flags = flagsTable(state);
  if (!flags) return false;
  return read(flags, BUNTING_REPAIR_FLAG) === true;
}

// The two later key lines: the found line never says the key is still on the
// grass and never claims the pack holds it (the player may have dropped it
// again), and the done line never tells the player to go looking for a key
// that is already back in Halden's hand.
export const KEY_FOUND_LINE = 'Still shut for now. The key is off the grass by the east wall — carry it to Halden at his post and he will open the gate.';
export const KEY_DONE_LINE = 'Halden has his key back and the gate stands open. From up here you can watch the whole lane come and go through it.';

// The later arrears lines, one per live state of the walk. The delivered line
// never claims the mark is in the pack (a dropped or hand-edited save can lose
// it — reissueArrearsMark exists for exactly that) and never says the books
// balance, because Wren has not read the mark yet: the column stays open until
// finishArrears runs. The done lines read the branch deliverArrears records in
// state.outcomes.arrears, which survives the row's collapse to 'done'; when the
// recorded branch is lost, the neutral settled line closes the subject without
// guessing which way the money went.
export const ARREARS_DELIVERED_LINE = 'Mara has answered for the pouch. Her mark goes back north through the gate to Wren, and until Wren reads it the column is still open. From up here you can see both ends of the walk.';
export const ARREARS_DONE_PAY_LINE = 'The arrears went south in one pouch and came back as Mara’s signed receipt. Wren’s books balance for the first time in a month, and both the lane and the plaza look easier for it from up here.';
export const ARREARS_DONE_FORGIVE_LINE = 'Mara forgave the arrears rather than take them, so the books stay short. Wren has her note and the Watch will have questions; from up here you can watch whichever side of the wall ends up paying.';
export const ARREARS_SETTLED_LINE = 'The arrears are closed, one way or another. Wren has whatever Mara gave her, and the books know the rest.';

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
  arrears: 'The arrears, from up here?',
  wicks: 'The wick round, from up here?',
  tally: 'How does the tally look?',
  maps: 'What am I looking at?',
  pipnote: 'What does the note say?',
  laneWake: 'The dawn wake, from up here?',
  porterRound: 'The crates, from up here?',
  fountainCoin: 'What is that in the fountain?',
  buntingTaut: 'Who fixed the bunting?'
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

/** Reads the key quest row defensively: 'none' | 'started' | 'found' | 'done'. */
function safeKeyStatus(state) {
  const quests = questsTable(state);
  if (!quests) return 'none';
  const status = read(quests, 'key');
  if (status === 'started' || status === 'found' || status === 'done') return status;
  return 'none';
}

/** Reads the arrears quest row defensively: 'none' | 'started' | 'delivered' | 'done'. */
function safeArrearsStatus(state) {
  const quests = questsTable(state);
  if (!quests) return 'none';
  const status = read(quests, 'arrears');
  if (status === 'started' || status === 'delivered' || status === 'done') return status;
  return 'none';
}

/**
 * The recorded arrears branch ('pay' | 'forgive') or null, read defensively.
 * deliverArrears writes it before the quest row collapses to 'done', so it is
 * the only place the settled branch survives; a hostile or missing outcomes
 * table records nothing rather than throwing out of a dialogue click.
 */
function arrearsOutcome(state) {
  const outcomes = read(state, 'outcomes');
  if (!outcomes || typeof outcomes !== 'object') return null;
  const outcome = read(outcomes, 'arrears');
  if (outcome === 'pay' || outcome === 'forgive') return outcome;
  return null;
}

// Round 245: the toll line's fresh half ("the lane is still counting") stops
// being true the moment finishToll runs, because the row collapses to 'done'
// and the branch is recorded in state.outcomes.toll. The three settled lines
// follow the same shape as the arrears ones: the branch decides what the
// closed column looks like from up here, and a lost record reads as settled
// without guessing which way the money went.
export const TOLL_DONE_COLLECTED_LINE = 'The toll went south to the Watch in the end. The lane paid what it owed, and from up here the column and the gate both look quiet for it.';
export const TOLL_DONE_WAIVED_LINE = 'The Watch let the toll go. From up here you can see the lane still counting its coin, and Oswin owing Halden a very long pause.';
export const TOLL_SETTLED_LINE = 'The toll business is closed, one way or another. The books down there know which, and I only draw what I can see.';

/** The recorded toll branch, read the same guarded way the arrears one is. */
function tollOutcome(state) {
  const outcomes = read(state, 'outcomes');
  if (!outcomes || typeof outcomes !== 'object') return null;
  const outcome = read(outcomes, 'toll');
  if (outcome === 'collected' || outcome === 'waived') return outcome;
  return null;
}

/**
 * The line Sable speaks for one quest. The key and the arrears follow their
 * errands because their fresh lines say where the errand's object is; the
 * toll (round 245) follows its recorded branch once the errand is handed in.
 * Every other quest keeps its one line whatever the step.
 */
function reactionLine(state, questId) {
  if (questId === 'key') {
    const status = safeKeyStatus(state);
    if (status === 'found') return KEY_FOUND_LINE;
    if (status === 'done') return KEY_DONE_LINE;
  }
  if (questId === 'arrears') {
    const status = safeArrearsStatus(state);
    if (status === 'delivered') return ARREARS_DELIVERED_LINE;
    if (status === 'done') {
      const outcome = arrearsOutcome(state);
      if (outcome === 'pay') return ARREARS_DONE_PAY_LINE;
      if (outcome === 'forgive') return ARREARS_DONE_FORGIVE_LINE;
      return ARREARS_SETTLED_LINE;
    }
  }
  if (questId === 'toll') {
    const status = activeStatus(state, 'toll');
    if (status === 'done') {
      const outcome = tollOutcome(state);
      if (outcome === 'collected') return TOLL_DONE_COLLECTED_LINE;
      if (outcome === 'waived') return TOLL_DONE_WAIVED_LINE;
      return TOLL_SETTLED_LINE;
    }
  }
  return REACTIONS[questId];
}

/**
 * The quest row read the same guarded way the key row is: a throwing getter
 * on the quests table is hostile, so the quest reads as untouched and Sable
 * says nothing rather than the module throwing out of a dialogue click.
 */
function activeStatus(state, questId) {
  const quests = questsTable(state);
  if (!quests) return 'none';
  const status = read(quests, questId);
  return status == null ? 'none' : status;
}

/** Sable's line for one quest at the terrace, or '' when he has nothing to say. */
export function terraceReaction(state, questId) {
  if (!usableState(state)) return '';
  if (typeof questId !== 'string' || !REACTIONS[questId]) return '';
  if (!getSeen(state)) return '';
  // The coin reaction is flag-keyed: the wish writes no quest row, so it is
  // live exactly while the basin holds the coin.
  if (questId === FOUNTAIN_COIN_REACTION) {
    return fountainCoinTossed(state) ? reactionLine(state, questId) : '';
  }
  if (questId === BUNTING_REACTION) {
    return buntingHitched(state) ? reactionLine(state, questId) : '';
  }
  if (activeStatus(state, questId) === 'none') return '';
  return reactionLine(state, questId);
}

/**
 * Every quest Sable will talk about from the terrace, in the order the quests
 * live in state, so the choices read like a story and not like a list. The
 * wished coin joins at the end: it has no quest row to order it, it can
 * happen at any point in the story, and the menu is read, not scanned.
 * Array, possibly empty. Total: [] on junk.
 */
export function terraceReactions(state) {
  if (!usableState(state)) return [];
  if (!getSeen(state)) return [];
  const questIds = [...QUEST_ORDER, ...CHORE_ORDER];
  const active = [];
  for (const questId of questIds) {
    if (!REACTIONS[questId]) continue;
    if (activeStatus(state, questId) !== 'none') active.push(questId);
  }
  const entries = active.map((questId) => ({
    quest: questId,
    label: REACTION_LABELS[questId] || 'What do you see?',
    line: reactionLine(state, questId)
  }));
  if (fountainCoinTossed(state)) {
    entries.push({
      quest: FOUNTAIN_COIN_REACTION,
      label: REACTION_LABELS[FOUNTAIN_COIN_REACTION] || 'What do you see?',
      line: reactionLine(state, FOUNTAIN_COIN_REACTION)
    });
  }
  if (buntingHitched(state)) {
    entries.push({
      quest: BUNTING_REACTION,
      label: REACTION_LABELS[BUNTING_REACTION] || 'What do you see?',
      line: reactionLine(state, BUNTING_REACTION)
    });
  }
  return entries;
}
