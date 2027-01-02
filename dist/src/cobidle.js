// Cob the Lane Porter's idle small talk, kept as pure data.
//
// Why this exists: round 206 gave Wren a neighbour at the ledger so the ambient
// system could stage her an overheard exchange; the survey's other finding about
// Wren stood too — the lane's second resident had no idle block at all, so
// talking to Wren at the gate would never surface a porter's side of the lane.
// This module gives Cob the small-talk block the rest of the cast has, in the
// one place it can be tested without a browser. It knows Cob's lines and nothing
// else: no Three.js, no DOM, no clock, no Math.random. `dialogue.js` decides
// when to offer the node, and `applyChoice` remains the only code that writes
// NPC memory -- this module only labels each choice with the topic that should
// be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic. Round 187
// made the game stop claiming spent rewards were still held, and idle chatter has
// to obey the same rule: a lane the porter has seen lit is remarked on, and a
// lane still dark is not claimed as burning. The live checks are deliberately
// narrow -- laneEverLit in flags -- because that is the one fact the porter's
// rounds would actually make him notice. The gate lanterns are a choice rather
// than the opening, since a player can ask about them from any state; its reply
// is the thing that reads the flag.
//
// Round 235: the "How is Wren’s book?" answer reads the missing-ledger errand
// the way Wren's own accounts answer and Halden's ledger answer do, because the
// porter walks past her stall every morning and a fixed "the ledger balances"
// line would be a lie while her book is in the barrels. The recorded branch
// comes first, then the in-flight step, then a neutral closed line, then the
// old line for a fresh game. The recall line for Wren no longer claims the
// book balances either.
//
// Round 236: the "What does the gate toll actually pay for?" answer reads the
// toll errand the way the Wren answer reads the ledger and Wren's own trader
// answer reads the toll. The toll pays for the porter's own rounds, so a fixed
// line would be wrong while Oswin is three weeks short and silent on how the
// count was settled once Halden closed it. The recorded branch
// (state.outcomes.toll 'collected' | 'waived', which finishToll writes before
// the row collapses to 'done') comes first, then the in-flight step, then a
// neutral closed line, then the old GATE_REPLY for a fresh game. Only a settled
// branch may say the toll was paid or waived.
//
// Round 238: the "Are the crates for the Watch really?" answer reads the key
// errand. The crates by the east wall are where Halden dropped his brass key,
// and the porter stacks them, so a fixed "stacked to stay" line rang wrong
// while the key was in the grass beside them or still out of Halden's hand.
// The reply reads state.quests.key (none / started / found / done — the key
// errand has no recorded branch, so no outcomes read): started and found name
// the key without claiming the player's pack, done says the key is back and
// the gate open, and a fresh game keeps the original CRATES_REPLY.
//
// If no live fact outranks the generic line, and he remembers the idle topic the
// player asked about last (memory.cob.lastTopic), he opens on that instead. This
// is the memory read the survey found missing: an idle block that consults no
// remembered field would open on the same generic line forever. The recall is
// suppressed when the live opening is already about that topic, so he never says
// the same thing twice in one breath.
//
// Everything is total. Dialogue runs on the frame the player clicks, so a
// hand-edited save with a malformed quest table, a missing perks object or a
// null state must still produce a node rather than throw and wedge the
// conversation. Every field is read defensively and every guard falls back to a
// plain, deterministic line. A null rng is not an error either: it just picks the
// first variant, so a caller without a seed still gets a stable answer.
//
// The node is plain data, not a closure tree. The local `node(...)` helper in
// dialogue.js is not exported, and embedding per-choice `do`/`next` functions
// would make two identical runs compare unequal (separately created functions
// are never `deepEqual`), which is exactly the determinism the tests pin. So the
// node carries `{ speaker, text, choices }` where each choice is
// `{ label, topic, reply }`; Part C wraps those into dialogue choices. That keeps
// this module free of dialogue.js imports so it can be imported back into dialogue.js when the idle
// block is wired in, with no import cycle to untangle.

const COB = 'Cob the Lane Porter';

import { lanternsAlight, lanternOpening } from './duskidle.js';

// The lane the porter walks is the lane he lights: the bunting lanterns are
// his rounds, so the flag that says they have burned once is the only live
// fact he opens on. Only the lit bank may claim a burning light.
const LANE_LIT_LINES = [
  'The lane lanterns are burning steady tonight. I walked the round myself — both flames, both wicks trimmed.',
  'Steady light in the lane again. Somebody walked the round, and it was not the traders — they never carry a ladder.'
];

// A lane never lit is the porter's short book: he carried the ladder and nobody
// paid the oil. Both lines must avoid burning/steady/lit-again wording, because
// the scene behind him has none of it.
const LANE_DARK_LINES = [
  'The lane lanterns are still dark. I have carried the ladder twice and the oil has not moved — somebody owes a walk.',
  'A dark lane is a short book, and I carry the short end of it. Light them and I will count it in the book.'
];

const DEFAULT_LINES = [
  'Toll’s toll and porter’s work — somebody has to move what the traders will not.',
  'Mind the crates by the east wall. They are stacked for the Watch, not for you.',
  'Another face through the gate. Wren will want a name for the book.'
];

// What he says when you come back to the one idle question you asked last. The
// recall is keyed off `memory.cob.lastTopic`, which applyChoice writes when an
// idle choice is taken, so the topic travels through the same single `remember`
// site as the rest of the cast's memory. The recall is suppressed when the live
// opening is already about the same topic, so he never says the lane is lit
// twice in one breath.
const RECALL = {
  lane_lanterns: 'You asked me about the lane lanterns. I still count every flame I light.',
  gate_toll: 'You asked what the toll pays for. The gate, still — and the porter who carries the ladder.',
  crates: 'You asked after the crates. Still stacked for the Watch.',
  // Round 235: the old recall claimed the book balances, which the porter
  // cannot know while the ledger is missing; the recall now makes no claim.
  wren: 'You asked about Wren. She keeps the book straight, or she will say so loudly.'
};

// The gate-lanterns reply is the only line that has to change with a flag, so
// the two readings live as constants rather than a bank. A lane that has been
// lit once is a fact the porter keeps; a dark lane is the short book he
// complains about.
const LANE_LIT_REPLY = 'Not since the last walk. Every flame is in the book and every flame is accounted for — I keep the count.';
const LANE_DARK_REPLY = 'Every night, until somebody walks the round. A dark lane is a short book, and a short book is a trader’s excuse.';

const GATE_REPLY = 'The gate, the oil, the ladder. The toll is how the lane stays lit, and a lit lane is how the porter keeps his rounds.';
// Round 236: the toll readings. Only a settled branch may say the toll is paid
// or waived; the started line names the short count without settling it, and a
// done row with no recorded outcome says the column closed without saying how.
const GATE_STARTED_REPLY = 'The gate, the oil, the ladder — and right now none of it is paid. Oswin is three weeks short, and Halden has set the count on you. Until it is in hand, the porter carries the ladder and waits.';
const GATE_COLLECTED_REPLY = 'Paid at last. Oswin’s three weeks are counted into the Watch’s hand, and the oil for the ladder is in the book where it belongs.';
const GATE_WAIVED_REPLY = 'Waived, not paid. Halden crossed the count out, so the gate stays open and the oil comes from somewhere else. I carry the ladder either way — I just do not ask who pays for it.';
const GATE_DONE_REPLY = 'The toll column has closed, one way or another. The gate and the ladder are still mine to carry; I do not ask how the count was settled.';
const CRATES_REPLY = 'Stacked for the Watch and stacked to stay. Touch one and Wren will have your name for more than the book.';
// Round 238: the key errand readings. The crates by the east wall are where
// Halden dropped his key, so the crates answer is the one place the porter
// would mention it. No branch is recorded for the key errand, so these are the
// only lines; done says the key is back (the gate-standing-open fact belongs to
// the key quest's done text), and the fresh game keeps CRATES_REPLY.
const CRATES_STARTED_REPLY = 'Stacked for the Watch and stacked to stay — except the grass by the east wall, where Halden dropped his key this morning. Look there before you look in a crate.';
const CRATES_FOUND_REPLY = 'Stacked for the Watch and stacked to stay. Halden’s key is off the grass by now — get it back to his post and he will stop eyeing every crate on the lane.';
const CRATES_DONE_REPLY = 'Stacked for the Watch and stacked to stay. Halden has his key back and the gate is open, so the crates are just crates again — touch one and Wren will still have your name.';
// Round 235: "How is Wren’s book?" used to be one fixed line claiming the
// ledger balances -- untrue while the missing-ledger errand is open, and
// silent on which way it was closed once it is. The porter carries the ladder
// past her stall every morning, so he notices; the reply reads the ledger
// errand in the order Wren's own accounts answer and Halden's ledger answer
// use: the recorded branch first (name/cover survive in state.outcomes once
// the quest row collapses to 'done'), then the in-flight step, then a neutral
// closed line for a done row whose branch was lost, then the old line.
const WREN_REPLY = 'She keeps the book straight, even when the traders will not. The ledger balances on her watch, or it does not balance.';
const WREN_NAMED_REPLY = 'Back where it belongs, and the trader is named in it. I carried the ladder past her stall this morning and she was even smiling.';
const WREN_COVERED_REPLY = 'The ledger is back, and no names were sold to get it there. The lane can live with that, and Wren keeps her book straight either way.';
const WREN_RECOVERED_REPLY = 'She is short one book and you are holding it. Carry it back to her stall before the lanes in it forget each other.';
const WREN_BOOKED_REPLY = 'Short one book, and you promised her a name for it. Try the barrels by the far wall — I would have seen a ledger anywhere else.';
const WREN_STARTED_REPLY = 'Short one book. It walked off her stall and nobody in the lane owns up to it, which is not how a column should end.';
const WREN_DONE_REPLY = 'The ledger column has closed, one way or another. I do not ask how; I only carry what is written.';

/** True for a plain object, rejecting null and arrays (both `typeof object`). */
function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Whether a flag is truthy, without trusting the flags’ shape. The read sits
 * behind a try/catch because a hand-edited save can carry a throwing getter,
 * and the module runs on the frame the player clicks.
 */
function flagOn(state, flag) {
  try {
    return isObject(state) && isObject(state.flags) && Boolean(state.flags[flag]);
  } catch {
    return false;
  }
}

/** Whether a quest is done, treating any malformed or unreadable table as not-done. */
function questIsDone(state, questId) {
  try {
    return isObject(state) && isObject(state.quests) && state.quests[questId] === 'done';
  } catch {
    return false;
  }
}

/** Reads the ledger quest row defensively: 'none' | step id | 'done'. */
function safeLedgerStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests.ledger;
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no ledger errand at all.
  }
  return 'none';
}

/** The recorded ledger branch ('name' | 'cover') or null, read defensively. */
function ledgerOutcome(state) {
  try {
    if (isObject(state) && isObject(state.outcomes)) {
      const outcome = state.outcomes.ledger;
      return outcome === 'name' || outcome === 'cover' ? outcome : null;
    }
  } catch {
    // A malformed outcomes table records no branch.
  }
  return null;
}

/** Reads the toll quest row defensively: 'none' | step id | 'done'. */
function safeTollStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests.toll;
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no toll errand at all.
  }
  return 'none';
}

/** The recorded toll branch ('collected' | 'waived') or null, read defensively. */
function tollOutcome(state) {
  try {
    if (isObject(state) && isObject(state.outcomes)) {
      const outcome = state.outcomes.toll;
      return outcome === 'collected' || outcome === 'waived' ? outcome : null;
    }
  } catch {
    // A malformed outcomes table records no branch.
  }
  return null;
}

/** Reads the key quest row defensively: 'none' | 'started' | 'found' | 'done'. */
function safeKeyStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests.key;
      if (status === 'started' || status === 'found' || status === 'done') return status;
    }
  } catch {
    // A hostile quests table reads as no key errand at all.
  }
  return 'none';
}

/** The crates answer: the key row reads the crates' own tale, then the old line. */
function cratesReply(state) {
  const status = safeKeyStatus(state);
  if (status === 'started') return CRATES_STARTED_REPLY;
  if (status === 'found') return CRATES_FOUND_REPLY;
  if (status === 'done') return CRATES_DONE_REPLY;
  return CRATES_REPLY;
}

/** The gate-toll answer: the settled branch first, then the in-flight step, then the old line. */
function gateReply(state) {
  const outcome = tollOutcome(state);
  if (outcome === 'collected') return GATE_COLLECTED_REPLY;
  if (outcome === 'waived') return GATE_WAIVED_REPLY;
  const status = safeTollStatus(state);
  if (status === 'collected') return GATE_COLLECTED_REPLY;
  if (status === 'waived') return GATE_WAIVED_REPLY;
  if (status === 'started') return GATE_STARTED_REPLY;
  if (status === 'done') return GATE_DONE_REPLY;
  return GATE_REPLY;
}

/** The Wren answer: the settled branch first, then the in-flight step, then the old line. */
function wrenReply(state) {
  const outcome = ledgerOutcome(state);
  if (outcome === 'name') return WREN_NAMED_REPLY;
  if (outcome === 'cover') return WREN_COVERED_REPLY;
  const status = safeLedgerStatus(state);
  if (status === 'recovered') return WREN_RECOVERED_REPLY;
  if (status === 'booked') return WREN_BOOKED_REPLY;
  if (status === 'started') return WREN_STARTED_REPLY;
  if (status === 'done') return WREN_DONE_REPLY;
  return WREN_REPLY;
}

/**
 * The idle topic Cob remembers from last time, or null. Read through guards so a
 * malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.cob)) return null;
  const topic = state.memory.cob.lastTopic;
  // `topic in RECALL` would also accept inherited keys ('constructor',
  // 'toString', '__proto__'), and then RECALL[recalled] would be a function or an
  // object instead of a line -- a save with a hand-edited lastTopic could hand
  // the dialogue a non-string. Only an own key is a real remembered topic.
  return typeof topic === 'string' && Object.hasOwn(RECALL, topic) ? topic : null;
}

/**
 * A single random draw in [0, 1). A missing or throwing rng yields 0.5, which is
 * deterministic and never out of range; a non-finite draw does the same. The
 * module does not own the generator -- the caller seeds it -- so this is the only
 * place randomness is touched.
 */
function roll(rng) {
  if (typeof rng !== 'function') return 0.5;
  let value;
  try {
    value = rng();
  } catch {
    return 0.5;
  }
  return Number.isFinite(value) ? value : 0.5;
}

/** Picks a bank entry from one draw, clamped so a bad rng cannot index out. */
function pick(bank, rng) {
  const index = Math.floor(roll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

/** One idle choice: the memory key and Cob's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/**
 * Builds Cob's idle node for the current world. Returns `{ node, changed }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 */
export function cobIdle(state, rng, phase) {
  const usable = isObject(state);

  // The live opening is the primary hint of what he notices now. The lane is
  // the only live fact the porter's rounds would make him remark on; the topic
  // is tracked so the recall line below can avoid repeating it.
  let opening;
  let liveTopic = null;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = DEFAULT_LINES[0];
  } else if (flagOn(state, 'laneEverLit')) {
    // A lane lit once is a fact he keeps: the rounds he walked are in the book.
    opening = pick(LANE_LIT_LINES, rng);
    liveTopic = 'lane_lanterns';
  } else if (questIsDone(state, 'lanterns')) {
    // The lantern errand done but laneEverLit not set is the one contradictory
    // save a hand-edit could make; the porter reports what the book says.
    opening = pick(LANE_DARK_LINES, rng);
    liveTopic = 'lane_lanterns';
  } else {
    opening = pick(DEFAULT_LINES, rng);
  }

  // If he remembers what the player last asked about, and the live opening is
  // not already about it, open on the recall instead of the generic line. This
  // is the one place Cob reads a remembered field, closing the survey's gap.
  const recalled = usable ? lastIdleTopic(state) : null;
  if (recalled && recalled !== liveTopic) {
    opening = RECALL[recalled];
  }

  // The dusk light is the plaza's one nightly event. When the phase says the
  // lanterns are lit and no live fact and no recall has won the opening, Cob
  // remarks on the light instead of the generic line. It is not a memory
  // topic: the recall can repeat it honestly, and it sets no liveTopic.
  if (usable && !liveTopic && !recalled && lanternsAlight(phase)) {
    opening = lanternOpening(state, phase, rng);
  }

  const laneReply = flagOn(state, 'laneEverLit') ? LANE_LIT_REPLY : LANE_DARK_REPLY;

  return {
    changed: usable,
    node: {
      speaker: COB,
      text: opening,
      choices: [
        choice('The lane lanterns — do they ever go out?', 'lane_lanterns', laneReply),
        choice('What does the gate toll actually pay for?', 'gate_toll', gateReply(state)),
        choice('Are the crates for the Watch really?', 'crates', cratesReply(state)),
        choice('How is Wren’s book?', 'wren', wrenReply(state))
      ]
    }
  };
}

// --- Round 286: Cob's porter round -----------------------------------------
// The crate round's spoken lines live here beside the idle banks, because the
// offer, the reminder and the thanks are the same kind of pure text the unit
// suite can hold to a contract. Each bank has a canonical line and a close
// variant that keeps every fact the player has to act on: the offer and the
// reminder both name the hour (the first full day after a dawn) and the place
// (the lane), because the check only counts there.
const COB_PORTER_OFFER_OPENING_LINES = [
  'Cob sets the crate down and wipes his hands. “The crates along the lane need counting at first full light — the first day after a dawn, once the market is back to trade. I have the ladder to carry. Take this slip and tally them for me?”',
  'Cob sets the crate down and wipes his hands. “I stack the crates along the lane every dusk, and I never see them at first full light, not with the ladder on my back. Take this slip, walk the lane in the first day after a dawn, and tally every stack for me?”'
];
const COB_PORTER_REPLY_LINES = [
  '“Good. Check them in the first day after a dawn, once the night is properly gone. Mind the stack at the east wall; it leans.”',
  '“Good. The first day after a dawn is the hour. Walk the lane then, slip in hand, and mind the east wall stack.”'
];
const COB_PORTER_STARTED_OPENING_LINES = [
  'Cob glances at the lane. “The crates want counting in the first day after a dawn. Not before, and not by a lamp. Have you the slip still?”',
  'Cob glances down the lane. “First day after a dawn, that is when I need the tally. The lane is not back to trade until then.”'
];
const COB_PORTER_CHECKED_OPENING_LINES = [
  'Cob straightens, looking down the lane. “You have been down the crates? Then they are counted or they are not. What does the slip say?”',
  'Cob straightens, looking down the lane. “You walked it? Then let us have the tally. Were they all still standing?”'
];
const COB_PORTER_DONE_REPLY_LINES = [
  'Cob takes the slip back and reads it twice. “Standing, every stack of them, and in a line still. Two coins for the round — the Watch pays, and I have stopped carrying the tally in my head alone.”',
  'Cob takes the slip and taps it flat against the crate. “All standing. That is a weight off my shoulders. Two coins for the round; the Watch pays for a tidy lane.”'
];

/** Cob's offer of the porter's round, once Wren's wake is walked. */
export function cobPorterOfferOpening(rng) {
  return pick(COB_PORTER_OFFER_OPENING_LINES, rng);
}
/** Cob's reply when the player accepts the crate round. */
export function cobPorterReply(rng) {
  return pick(COB_PORTER_REPLY_LINES, rng);
}
/** Reminder while the crate round is started but not yet walked. */
export function cobPorterStartedOpening(rng) {
  return pick(COB_PORTER_STARTED_OPENING_LINES, rng);
}
/** Opening once the lane has been walked and the tally is due. */
export function cobPorterCheckedOpening(rng) {
  return pick(COB_PORTER_CHECKED_OPENING_LINES, rng);
}
/** Cob's thanks after the round is handed in. */
export function cobPorterDoneReply(rng) {
  return pick(COB_PORTER_DONE_REPLY_LINES, rng);
}
