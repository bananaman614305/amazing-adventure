// Halden the Guard's idle small talk, kept as pure data.
//
// Why this exists: rounds 188 and 189 gave Wren and Pip the idle small-talk
// blocks the rest of the cast already had, and the round-200 survey found
// Halden the one cast member still without one. He is the guard the player
// talks to most in the early game -- the key, the tally and the toll all run
// through him -- so his idle node is also the one that would most often lie
// about the world if it guessed. This module gives him the block in the one
// place it can be tested without a browser. It knows Halden's lines and
// nothing else: no Three.js, no DOM, no clock, no Math.random.
// `dialogue.js` decides when to offer the node, and `applyChoice` remains the
// only code that writes NPC memory -- this module only labels each choice with
// the topic that should be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic, in the
// round-188 order: the key in the player's pack outranks the gate standing
// open, which outranks anything Halden remembers. Round 187 made the game
// stop claiming spent rewards were still held, and idle chatter obeys the
// same rule here: the key is only remarked on when the pack actually holds it
// and the key quest is still 'found' (or the quest table says nothing at
// all), so a player who has already handed the key back never hears Halden
// thank them for a key he no longer has. The pack check is re-derived
// defensively -- state.inventory first, then state.items and state.pack --
// rather than importing hasItem, because the module stays free of dialogue.js imports so it
// can be imported back into dialogue.js with no cycle to untangle. The quest
// status alone is not enough: 'found' with an empty pack is a hand-edited
// save, and Halden must not claim to see a key the player is not carrying.
// The gate reply reads the same live status, so idle chatter never claims the
// gate is open while the world has it locked. The tally and toll replies read
// their quest rows the same way -- the toll reply also reads the settled
// branch out of state.outcomes, because finishToll collapses the status to
// 'done' and a settled account must not be described as unpaid; the ledger
// and arrears replies read state.outcomes for the same reason. Round 230 adds
// the in-flight steps: while the errand is open the quest row carries the step
// (started/booked/recovered for the ledger, started/delivered for the arrears),
// and Halden reads it so the guard speaks to what the player is holding rather
// than the neutral line. The settled outcome stays first in the order, so a
// recorded branch is never demoted back to "you are carrying it". A reply always
// matches the status the world is actually in, never the status Halden might
// wish for.
//
// The recall line is the one place Halden reads memory
// (memory.halden.lastTopic), the memory read the round-188 survey found
// missing elsewhere. Unlike Wren and Pip, whose recalls are hand-written per
// topic, his is a single template -- "You asked about X the other day." --
// where X comes from the topic-label map so the six remembered subjects read
// alike. Round 229 added the ledger and arrears topics: both are late errands
// that finish through Halden's Watch, the quest rows collapse to 'done', and
// the branch lives in state.outcomes, so his replies read the outcome directly
// rather than guessing from a status that no longer carries it. A remembered 'gate' never triggers it: the gate is the one subject
// whose live state outranks a memory, so a stale gate memory falls through to
// the generic line instead of being said twice in one breath.
//
// Everything is total. Dialogue runs on the frame the player clicks, so a
// hand-edited save with a malformed quest table, a missing perks object or a
// null state must still produce a node rather than throw and wedge the
// conversation. Every field is read defensively, every read sits behind a
// try/catch, and every guard falls back to a plain, deterministic line. A
// null rng is not an error either: it just picks the first variant, so a
// caller without a seed still gets a stable answer.
//
// The node is plain data, not a closure tree. The local `node(...)` helper in
// dialogue.js is not exported, and embedding per-choice `do`/`next` functions
// would make two identical runs compare unequal (separately created functions
// are never `deepEqual`), which is exactly the determinism the tests pin. So
// the node carries `{ speaker, text, choices }` where each choice is
// `{ label, topic, reply }`, and dialogue.js wraps those into dialogue
// choices with its idleChoices helper when the idle block is wired in. Like
// the round-188 modules, the function returns `{ changed, node }`:
// `changed` says whether this is a real exchange (a usable state object)
// rather than the hostile-input fallback, so the caller knows whether the
// node is worth remembering.

const HALDEN = 'Halden the Guard';

import { lanternsAlight, lanternOpening } from './duskidle.js';

// The key in the pack is the strongest thing Halden could notice: it is his
// key, and he lost it. The quest must still be 'found' (or the table must say
// nothing) so a returned key is never thanked for twice.
const KEY_LINES = [
  'That is my key in your pack. Found it, did you. Most people walk right past the grass.',
  'You are carrying my brass key. I lost it on my rounds and you walked the ground. The Watch takes note of that.'
];

// Once the key is handed back the gate stands open, and Halden will say so to
// anyone who will stand still long enough. "The Watch remembers" is his idiom.
const GATE_LINES = [
  'The gate is open, and it will stay open. The Watch does not forget who made that so.',
  'Open gate. The Watch collects what it owes, and it owes you one.'
];

// The generic guard line, for a player Halden has nothing live to remark on.
const GENERIC_LINES = [
  'I keep the gate. Most days it keeps itself.',
  'Do not lean on the gate, do not climb the walls, and we will get along fine.'
];

// Round 269: the toll's settled branch is the one thing Halden would still be
// chewing on when the player comes back to the gate, so his opening names it.
// It is a live fact read from the quest row (in flight) or state.outcomes
// (finishToll collapses the row to 'done'), the same branch tollReply reads, so
// the two can never disagree. It sits below the key and the open gate, which
// are the stronger facts, and above a remembered topic.
const WAIVED_OPENING_LINES = [
  'That toll you waived on Oswin. I put it on my conscience, not my ledger, and it sits there still.',
  'Oswin has not paid in three weeks and I am the one who let it go. Do not remind me of it.'
];
const COLLECTED_OPENING_LINES = [
  'The toll is in. Oswin grumbled and paid, and the Watch has it logged.',
  'The toll is squared and the count is right. I keep it that way.'
];

/** The recorded toll branch ('collected' | 'waived') or null, read defensively. */
function tollBranch(state) {
  const status = safeQuestStatus(state, 'toll');
  if (status === 'collected' || status === 'waived') return status;
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.toll === 'string') {
      const outcome = state.outcomes.toll;
      if (outcome === 'collected' || outcome === 'waived') return outcome;
    }
  } catch {
    // A malformed outcomes table reads as unsettled.
  }
  return null;
}

// Topic key to the wording Halden uses for the subject. The recall line reads
// its X from this map so the four remembered subjects read alike, and the
// choice topics are the same four keys so a remembered topic always matches a
// choice the player could have picked.
const TOPIC_LABELS = {
  gate: 'the gate',
  tally: 'the tally',
  toll: 'the toll',
  ledger: 'the ledger',
  arrears: 'the arrears',
  walls: 'the walls'
};

const GATE_OPEN_REPLY = 'Open, and it will stay open. The Watch does not forget.';
const GATE_LOCKED_REPLY = 'Locked. The key is lost and I will not say where. Find it and the gate opens.';
// Round 245: the locked reply used to claim the key was simply lost whatever
// the errand was doing. Once Halden has asked for it back the "I will not say
// where" half is wrong (his own started node names the crates south-east), and
// once the player holds the key the "find it" half is wrong. The reply follows
// the step the way his toll and ledger answers follow theirs.
const GATE_STARTED_REPLY = 'Locked. It fell by the crates south-east, as I said. It is still out there somewhere.';
const GATE_FOUND_REPLY = 'Locked, but not for long if that is my key you are holding. Hand it here and the gate is done.';

// The tally answer reads the count quest: none, still walking, or counted.
const TALLY_NONE_REPLY = 'The gate wants a count. Walk out and back if you are bored.';
const TALLY_STARTED_REPLY = 'Still counting. Walk it and I will pay.';
const TALLY_DONE_REPLY = 'Counted. The Watch stands easier.';

// The toll answer reads Oswin's account with the Watch: unpaid, collected, or
// waived on Halden's own authority.
const TOLL_NONE_REPLY = 'Oswin has not paid in three weeks. The Watch keeps a count of that, same as any tally.';
const TOLL_COLLECTED_REPLY = 'Toll collected. Oswin grumbled but paid.';
const TOLL_WAIVED_REPLY = 'The Watch waived it. Do not tell Oswin that was my idea.';

// The ledger answer reads the recovered toll ledger: the Watch is the faction
// the ledger names, so whether the trader was named or covered is the one
// thing Halden would have an opinion about. Round 229 added it because the
// toll, tally and gate topics all predate the ledger errand, leaving the guard
// who keeps the Watch's books silent on its outcome.
const LEDGER_NAMED_REPLY = 'The ledger is back and the trader is named in it. The Watch will read that page twice.';
const LEDGER_COVERED_REPLY = 'The ledger is back and no names were sold. I am not sure the Watch can say the same.';
const LEDGER_NEUTRAL_REPLY = 'The ledger belongs to the Watch’s books. If it is back in the lane, the Watch will know before I do.';

// Round 230: while the errands are still in flight the quest row carries the
// step, and Halden should speak to the step he can see -- the player is
// carrying the ledger, or walking the pouch south -- rather than repeat the
// neutral line as if nothing had happened. A recorded outcome still outranks
// the step: once the trader is named, the answer does not go back to "you are
// carrying it".
const LEDGER_RECOVERED_REPLY = 'You have the toll ledger. Carry it to Wren; she has been waiting on that page.';
const LEDGER_BOOKED_REPLY = 'You promised Wren a name. Look where she said: the barrels. The lane hides nothing better than that.';
const LEDGER_STARTED_REPLY = 'The toll ledger is missing from Wren’s stall and nobody owns up. She has the story; I only have the gate.';

// The arrears answer reads the lane's debt to the Watch. The quest row
// collapses to 'done' once settled, so the paid/forgiven distinction comes
// from state.outcomes.arrears. A forgiving shortfall is the Watch's to
// question, and Halden is the Watch's voice at the gate.
const ARREARS_PAID_REPLY = 'The lane’s arrears are paid. The column balances and the Watch has nothing to ask.';
const ARREARS_FORGIVEN_REPLY = 'The lane’s arrears were written off. The Watch will have questions about that shortfall, and I will not enjoy the answers.';
const ARREARS_DELIVERED_REPLY = 'Mara has signed for the arrears. You carry her mark; Wren is waiting to close the column.';
const ARREARS_STARTED_REPLY = 'The lane’s pouch is on you and Mara is south by the fountain. That is the whole of it until the mark comes back north.';
const ARREARS_NEUTRAL_REPLY = 'The lane keeps its accounts with the Watch. I keep the gate and do not read the columns.';

// The walls answer is the one fixed line: a wall is a wall, whatever the
// Watch has been doing.
const WALLS_REPLY = 'Walls keep the weather out. Mostly.';

/** True for a plain object, rejecting null and arrays (both `typeof object`). */
function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Reads a quest status defensively: 'none' | step id | 'done', and 'none' for
 * anything missing, non-string or unreadable. Every live-fact read in this
 * module goes through here, so a malformed quest table reads as "no quest"
 * instead of throwing inside the frame the player clicked.
 */
function safeQuestStatus(state, questId) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests[questId];
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no quest at all.
  }
  return 'none';
}

/**
 * Whether the pack holds Halden's key, re-derived without importing hasItem.
 * Three witnesses, each read behind its own try/catch: state.inventory first
 * (the real shape in state.js), then state.items and state.pack for saves
 * from older or hand-edited builds.
 *
 * The quest status is deliberately *not* a witness. A hand-edited save can say
 * 'found' with an empty pack, and then Halden would claim to see a key the
 * player is not carrying -- the exact lie round 187 outlawed. The opening rule
 * below still refuses the key line once the quest is 'done', so a returned key
 * that somehow survives in the pack is not thanked for twice.
 */
function hasPackKey(state) {
  try {
    if (isObject(state) && Array.isArray(state.inventory) && state.inventory.includes('brass_key')) return true;
  } catch {
    // A hostile inventory table is just a pack without the key.
  }
  try {
    if (isObject(state) && Array.isArray(state.items) && state.items.includes('brass_key')) return true;
  } catch {
    // Same.
  }
  try {
    if (isObject(state) && Array.isArray(state.pack) && state.pack.includes('brass_key')) return true;
  } catch {
    // Same.
  }
  return false;
}

/**
 * The idle topic Halden remembers from last time, or null. Read through guards
 * so a malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.halden)) return null;
    const topic = state.memory.halden.lastTopic;
    // `topic in TOPIC_LABELS` would also accept inherited keys ('constructor',
    // 'toString', '__proto__'), and then the recall template would read an
    // undefined X -- a save with a hand-edited lastTopic could hand the
    // dialogue a non-string. Only an own key is a real remembered topic.
    return typeof topic === 'string' && Object.hasOwn(TOPIC_LABELS, topic) ? topic : null;
  } catch {
    return null;
  }
}

/**
 * A single random draw in [0, 1) from the caller's seeded rng. A missing or
 * throwing rng yields 0, which is deterministic, never out of range, and picks
 * the first variant -- exactly the fallback a caller without a seed should see.
 * A non-finite draw does the same. The module does not own the generator -- the
 * caller seeds it -- so this is the only place randomness is touched.
 */
function roll(rng) {
  if (typeof rng !== 'function') return 0;
  let value;
  try {
    value = rng();
  } catch {
    return 0;
  }
  return Number.isFinite(value) ? value : 0;
}

/** Picks a bank entry from one draw, clamped so a bad draw cannot index out. */
function pick(bank, rng) {
  const index = Math.floor(roll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

/** One idle choice: the memory key and Halden's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/** The gate answer, reading how far the key errand has got. */
function gateReply(keyState) {
  if (keyState === 'done') return GATE_OPEN_REPLY;
  if (keyState === 'found') return GATE_FOUND_REPLY;
  if (keyState === 'started') return GATE_STARTED_REPLY;
  return GATE_LOCKED_REPLY;
}

/** The tally answer, reading how far the count has got. */
function tallyReply(state) {
  const status = safeQuestStatus(state, 'tally');
  if (status === 'started') return TALLY_STARTED_REPLY;
  if (status === 'walked' || status === 'done') return TALLY_DONE_REPLY;
  return TALLY_NONE_REPLY;
}

/** The toll answer, reading Oswin's account with the Watch. */
function tollReply(state) {
  const status = safeQuestStatus(state, 'toll');
  if (status === 'collected') return TOLL_COLLECTED_REPLY;
  if (status === 'waived') return TOLL_WAIVED_REPLY;
  // finishToll collapses the settled status to 'done' but records the branch
  // in state.outcomes.toll first, so a done toll quest still reads settled.
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.toll === 'string') {
      const outcome = state.outcomes.toll;
      if (outcome === 'collected') return TOLL_COLLECTED_REPLY;
      if (outcome === 'waived') return TOLL_WAIVED_REPLY;
    }
  } catch {
    // A malformed outcomes table reads as unpaid.
  }
  return TOLL_NONE_REPLY;
}

/** The ledger answer, reading the settled outcome first, then the in-flight step. */
function ledgerReply(state) {
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.ledger === 'string') {
      const outcome = state.outcomes.ledger;
      if (outcome === 'name') return LEDGER_NAMED_REPLY;
      if (outcome === 'cover') return LEDGER_COVERED_REPLY;
    }
  } catch {
    // A malformed outcomes table reads as neutral.
  }
  const status = safeQuestStatus(state, 'ledger');
  if (status === 'recovered') return LEDGER_RECOVERED_REPLY;
  if (status === 'booked') return LEDGER_BOOKED_REPLY;
  if (status === 'started') return LEDGER_STARTED_REPLY;
  return LEDGER_NEUTRAL_REPLY;
}

/** The arrears answer, reading the settled outcome first, then the in-flight step. */
function arrearsReply(state) {
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.arrears === 'string') {
      const outcome = state.outcomes.arrears;
      if (outcome === 'pay') return ARREARS_PAID_REPLY;
      if (outcome === 'forgive') return ARREARS_FORGIVEN_REPLY;
    }
  } catch {
    // A malformed outcomes table reads as unsettled.
  }
  const status = safeQuestStatus(state, 'arrears');
  if (status === 'delivered') return ARREARS_DELIVERED_REPLY;
  if (status === 'started') return ARREARS_STARTED_REPLY;
  return ARREARS_NEUTRAL_REPLY;
}

/**
 * Builds Halden's idle node for the current world. Returns `{ changed, node }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 *
 * The opening rules are ordered and the first match wins: the key in the pack
 * (with the key quest 'found' or unknown), then the settled toll branch
 * ('collected' or 'waived') once the gate is open, then the open gate itself,
 * then a remembered topic other than the gate, then the generic guard line. The
 * toll has to outrank the open gate because it can only be raised after the
 * key is back, and it would otherwise never be said. One rng draw picks the
 * opening variant, so the draw order the tests pin is fixed.
 */
export function haldenIdle(state, rng, phase) {
  const usable = isObject(state);

  // The live key status is read once and drives both the opening and the gate
  // reply, so a hand-edited save can never make the two disagree.
  const keyState = safeQuestStatus(state, 'key');

  let opening;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = GENERIC_LINES[0];
  } else if (hasPackKey(state) && (keyState === 'found' || keyState === 'none')) {
    // The key in the pack outranks everything: Halden would notice his own
    // key before he noticed anything else about you.
    opening = pick(KEY_LINES, rng);
  } else if (keyState === 'done' && tollBranch(state) === 'waived') {
    // Round 269: the toll can only be raised once the key is back, so the
    // settled branch has to outrank the open-gate line or Halden could never
    // mention it. It is the newer, more specific fact about the same visit.
    opening = pick(WAIVED_OPENING_LINES, rng);
  } else if (keyState === 'done' && tollBranch(state) === 'collected') {
    opening = pick(COLLECTED_OPENING_LINES, rng);
  } else if (keyState === 'done') {
    opening = pick(GATE_LINES, rng);
  } else {
    const recalled = lastIdleTopic(state);
    if (recalled && recalled !== 'gate') {
      opening = `You asked about ${TOPIC_LABELS[recalled]} the other day.`;
    } else if (lanternsAlight(phase)) {
      // The dusk light is the plaza's one nightly event. When the phase says
      // the lanterns are lit and no live fact and no recall has won the
      // opening, Halden remarks on the light instead of the generic line.
      opening = lanternOpening(state, phase, rng);
    } else {
      opening = pick(GENERIC_LINES, rng);
    }
  }

  return {
    changed: usable,
    node: {
      speaker: HALDEN,
      text: opening,
      choices: [
        choice('The gate', 'gate', gateReply(keyState)),
        choice('The tally', 'tally', tallyReply(state)),
        choice('The toll', 'toll', tollReply(state)),
        choice('The ledger', 'ledger', ledgerReply(state)),
        choice('The arrears', 'arrears', arrearsReply(state)),
        choice('The walls', 'walls', WALLS_REPLY)
      ]
    }
  };
}
