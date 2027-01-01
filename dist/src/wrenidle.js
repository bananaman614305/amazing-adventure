// Wren the Toll Clerk's idle small talk, kept as pure data.
//
// Why this exists: the round-188 NPC survey found Wren the thinnest of the six.
// Her dialogue is almost entirely quest-gated, she has a single idle question,
// and nothing she says reads the world back to the player. This module gives her
// the small-talk block the others already have, in the one place it can be
// tested without a browser. It knows Wren's lines and nothing else: no Three.js,
// no DOM, no clock, no Math.random. `dialogue.js` decides when to offer the node,
// and `applyChoice` remains the only code that writes NPC memory -- this module
// only labels each choice with the topic that should be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic. Round 187
// made the game stop claiming spent rewards were still held, and idle chatter has
// to obey the same rule: a promise Wren can see in your pack is remarked on, and
// one already called in is not. The live checks are deliberately narrow --
// keeper_promise in the pack, oswin_debt in perks, laneEverLit in flags --
// because those are the facts her job would actually make her notice. The gate
// lanterns are a choice rather than the opening, since a player can ask about them
// from any state; its reply is the thing that reads the flag.
//
// Round 198 split the keeper branch in two for the same truthfulness reason. The
// promise in the pack proves Mara's plaza word was kept; it does NOT prove the
// lane was lit, because the lane is lit by a separate errand that sets
// `laneEverLit`. The round-188 opening said "the lane lanterns are burning
// steady" to everyone holding the promise, which told a player who had never lit
// the lane the opposite of the scene. Now the lit bank is used only when
// `laneEverLit` is set, and a dark-lane player gets a line that mentions the
// lane without claiming a light that is not there. One rng draw either way, so
// determinism and the draw order the tests pin are unchanged.
//
// If no live fact outranks the generic line, and she remembers the idle topic the
// player asked about last (memory.wren.lastTopic), she opens on that instead.
// This is the memory read the survey found missing: every other NPC consults a
// remembered field, and Wren consulted none. The recall is suppressed when the
// live opening is already about that topic, so she never says the same thing twice
// in one breath.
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
//
// Round 231: the accounts answer reads the ledger errand (its recorded
// outcome, then its in-flight steps) because a fixed "Balanced." claimed the
// books were square while her own ledger was missing -- the one lie a toll
// clerk cannot tell. The settled outcome stays first in the order, so a closed
// ledger is never demoted back to "you are holding it".
//
// Round 233: the "Is Oswin short again?" answer now reads the gate toll row.
// That was the last fixed line in her block that described a fact the world
// can change: the toll is Oswin's own debt, the player settles it at his stall
// and Halden's gate, and Wren as the toll clerk would notice before anyone.
// The order matches Oswin's and Halden's toll replies: the in-flight step
// (started), then the settled rows, then a done row reading the branch out of
// state.outcomes.toll (finishToll collapses the row to 'done'), then the old
// unpaid line -- which stays the neutral fallback for a fresh game.
//
// Round 237: the "What does the gate toll actually pay for?" answer now reads
// the toll errand too. The toll clerk should not describe a fixed tariff while
// the toll is in flight or settled, so the answer follows the order of her own
// trader answer: the in-flight and settled rows first, then a done row reading
// the branch out of state.outcomes.toll (finishToll collapses the row to
// 'done'), then a neutral closed line when the branch was lost, then the old
// GATE_REPLY for a fresh game. Only a settled branch may say the toll was paid
// or waived; the started line names Oswin's short count without settling it.

const WREN = 'Wren the Toll Clerk';

import { lanternsAlight, lanternOpening } from './duskidle.js';

// Held promises are visible in the pack, so Wren can see Mara's word is kept —
// but the promise is from the plaza quest, not the lane errand, so the opener
// is split by laneEverLit: one bank for a lane she has seen lit, one for a lane
// still dark. Only the lit bank may claim a burning light.
const LANE_LIT_KEEPER_LINES = [
  'The lane lanterns are burning steady tonight. I have them in the book beside the tolls — both are promises somebody kept.',
  'Steady light in the lane again. Mara’s word carries further north than she thinks, and I enter it the same as coin.'
];

// The promise is held but the lane has never been lit: she has entered the
// promise, not a light. Both lines must avoid burning/steady/lit-again wording,
// because the scene behind her has none of it.
const LANE_DARK_KEEPER_LINES = [
  'Mara’s word is in your pack, and I have entered it beside the tolls. The lane is dark yet — light it, and I will count that too.',
  'You carry a keeper’s promise. The lane will want lighting before the book is square, but a promise is a promise, and I have written it down.'
];

// Oswin’s debt lives in perks, not the pack; Wren hears about it from the lane.
const DEBT_LINES = [
  'Your name is still in Oswin’s ledger, not mine. Has he settled with you yet, or is he letting it run?',
  'I hear Oswin is carrying a promise of yours. He is patient right up until he is not. Settled yet?'
];

// Her own ledger, once closed, is the one thing she will boast about.
const LEDGER_LINES = [
  'The book balances this week. I do not say that often, and I will not say it twice.',
  'The columns add up, for once. Do not tell the traders — they will think I have gone soft.'
];

const DEFAULT_LINES = [
  'Mind the ledger. It is the only thing in this lane that does not lie.',
  'Toll’s toll. You can argue with it, but the book will not move.',
  'Another face through the gate. I will need a name for the book.'
];

// Round 274: the opening for Wren's fresh ledger-missing node (ledger row
// 'none', unlocked). dialogue.js used to hand-build three variants from
// memory.wren.talks and flags.dues_paid; the wording moves here so the pure
// module owns every line she opens with. Order matches the old node: a
// returning visitor gets the back-again bank, then a player who settled
// Oswin's dues gets the entry-tapping bank, then the plain column line.
// Every variant names the missing ledger; none may mention lanterns, because
// the fresh node is tested to stay off the dusk wording.
const NOTES_BACK_LINES = [
  'Wren marks her page. “Back again. Still nobody has owned up.”',
  'Wren marks her page. “Back again. My toll ledger is still missing, and still nobody has owned up.”'
];
const DUES_MISSING_LEDGER_LINES = [
  'Wren taps her book, where Oswin’s dues are now entered. “Your doing, that. So I will ask you: my toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”',
  'Wren taps the line where Oswin’s dues are entered. “Paid at last. Now my toll ledger is missing — a quarter of the lane’s takings, and every trader has lost their memory of it.”'
];
const MISSING_LEDGER_LINES = [
  'Wren runs a finger down a column of numbers. “My toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”',
  'Wren frowns at the gap in her columns. “My toll ledger is missing. A quarter of the lane’s takings, gone, and nobody here seems to remember a thing.”'
];

// What she says when you come back to the one idle question you asked last. This
// is the memory read the NPC survey found missing: every other NPC consults a
// remembered field, and Wren consulted none. The recall is keyed off
// `memory.wren.lastTopic`, which applyChoice writes when an idle choice is taken,
// so the topic travels through the same single `remember` site as the rest of the
// cast's memory. The recall is suppressed when the live opening is already about
// the same topic, so she never says the accounts are balanced twice in one breath.
const RECALL = {
  lane_lanterns: 'You asked me about the lane lanterns. I still count every flame.',
  gate_toll: 'You asked what the toll pays for. The gate, still — and the light over it.',
  trader_short: 'You were asking after Oswin. He is short of something, as ever.',
  accounts: 'You wanted the accounts. They are as tidy as they were when you asked.',
  // Round 227: Wren sends the arrears pouch south and closes the books when
  // the mark comes back; the idle block had no question about the errand.
  arrears: 'You asked me about the arrears. The pouch and the papers are where they should be.'
};

// The gate-lanterns reply is the only line that has to change with a flag, so
// the two readings live as constants rather than a bank. A lane that has been
// lit once is a fact the toll clerk keeps; a dark lane is the short book she
// complains about.
const LANE_LIT_REPLY = 'Not since you walked the round. I count every flame in the book, and every flame is accounted for.';
const LANE_DARK_REPLY = 'Every night, until someone walks the round. A dark lane is a short book, and a short book is a trader’s excuse.';

const GATE_REPLY = 'The gate, the oil, the wick round. The toll is how the lane stays lit, and a lit lane is how the gate stays worth having.';
// Round 237: the toll readings for the gate-toll question. Only a settled
// branch may say the toll was paid or waived; the started line names Oswin's
// short count without settling it, and a done row with no recorded outcome
// says the column closed without saying how.
const GATE_STARTED_REPLY = 'The gate, the oil, the wick round — and right now Oswin’s three weeks of it are still short. Halden has set the count on you. Until it is in hand, the ledger shows a gap where the toll should be.';
const GATE_COLLECTED_REPLY = 'Paid at last. Oswin’s three weeks are in the book, and the oil for the wick round is entered against the gate.';
const GATE_WAIVED_REPLY = 'Waived, not paid. Halden crossed the count out and the book shows the gap he made; I write what the guard signs, not what I would have done.';
const GATE_DONE_REPLY = 'The toll column has closed, one way or another. I do not ask how the count was settled; I only enter it.';
const TRADER_REPLY = 'Oswin is always short of something. Coins, patience, or the truth about a debt. He pays his toll late and his compliments never.';
// Round 233: the toll readings. Only a settled row (or a recorded outcome)
// may say the toll is paid or waived; the started line must not settle it, and
// a done row with no recorded outcome says the column closed without claiming
// which way. The unpaid line above still never claims a payment.
const TRADER_STARTED_REPLY = 'Oswin is short of the gate toll, and Halden has put the count in your hands. Three weeks of it — bring it, or talk the guard round.';
const TRADER_COLLECTED_REPLY = 'Short no longer. The gate toll is paid, and I have entered it beside his name in a hand that is not his.';
const TRADER_WAIVED_REPLY = 'Waived, not paid. Halden crossed the toll out, and I am not to ask who talked him into it.';
const TRADER_DONE_REPLY = 'The toll column has closed, one way or another. I do not ask how it was settled; I only enter it.';
// Round 231: the accounts answer used to be one fixed line -- "Balanced." --
// which was a lie while her own toll ledger was out of the stall, and silent on
// the branch once it was back. It reads the ledger errand in the round-230
// order: the recorded outcome first (name/cover survive on state.outcomes once
// the row collapses to done), then the in-flight step (started/booked/recovered),
// then the old line as the neutral fallback. Only a closed ledger may say the
// books balance.
const ACCOUNTS_REPLY = 'Balanced. Do not tell anyone, they might expect it more often.';
const ACCOUNTS_NAMED_REPLY = 'Balanced, and the trader is named in the book where he belongs. The Watch has its culprit.';
const ACCOUNTS_COVERED_REPLY = 'Balanced, and no names were sold to get it there. The lane can live with that.';
const ACCOUNTS_RECOVERED_REPLY = 'Short one book, and you are holding it. Bring it here before the columns forget each other.';
const ACCOUNTS_BOOKED_REPLY = 'Short one book, and you owe me a name for it. Try the barrels where I said.';
const ACCOUNTS_STARTED_REPLY = 'Short one book. It walked off my stall and nobody in the lane owns up to it.';

// The arrears answer reads the arrears quest row and the recorded outcome.
// Only 'done' may say the books balance, and a forgiven arrears is never
// described as paid: the Watch has questions about the shortfall.
const ARREARS_NONE_REPLY = 'The lane owes the plaza three weeks. I have not sent the pouch yet — the ledger has to close first.';
const ARREARS_STARTED_REPLY = 'The pouch is with you and Mara is south by the fountain. She signs for it or she does not.';
const ARREARS_DELIVERED_REPLY = 'You carry Mara’s mark back north. Put it in my hand and the column closes.';
const ARREARS_PAID_REPLY = 'Paid in full, and signed. The lane’s books balance for the first time this quarter.';
const ARREARS_FORGIVEN_REPLY = 'Forgiven, not paid. Mara wrote it off and the Watch will have questions, but the column is closed.';
const ARREARS_SETTLED_REPLY = 'Settled, one way or another. The books know the rest.';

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

/** Reads the toll quest row defensively: 'none' | step id | 'done'; anything malformed reads as 'none'. */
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

/**
 * The gate-toll answer: the in-flight and settled rows first, then the recorded
 * branch on a done row, then the old line. The order matches traderReply in the
 * same block, so Wren never gives two different accounts of one contradictory
 * hand-edited save.
 */
function gateReply(state) {
  const status = safeTollStatus(state);
  if (status === 'started') return GATE_STARTED_REPLY;
  if (status === 'collected') return GATE_COLLECTED_REPLY;
  if (status === 'waived') return GATE_WAIVED_REPLY;
  if (status === 'done') {
    const outcome = tollOutcome(state);
    if (outcome === 'collected') return GATE_COLLECTED_REPLY;
    if (outcome === 'waived') return GATE_WAIVED_REPLY;
    return GATE_DONE_REPLY;
  }
  return GATE_REPLY;
}

/** The Oswin-trader answer: the toll row first, then the recorded branch on a done row. */
function traderReply(state) {
  const status = safeTollStatus(state);
  if (status === 'started') return TRADER_STARTED_REPLY;
  if (status === 'collected') return TRADER_COLLECTED_REPLY;
  if (status === 'waived') return TRADER_WAIVED_REPLY;
  if (status === 'done') {
    const outcome = tollOutcome(state);
    if (outcome === 'collected') return TRADER_COLLECTED_REPLY;
    if (outcome === 'waived') return TRADER_WAIVED_REPLY;
    return TRADER_DONE_REPLY;
  }
  return TRADER_REPLY;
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

/** The accounts answer: the ledger errand's outcome first, then its in-flight step. */
function accountsReply(state) {
  const outcome = ledgerOutcome(state);
  if (outcome === 'name') return ACCOUNTS_NAMED_REPLY;
  if (outcome === 'cover') return ACCOUNTS_COVERED_REPLY;
  const status = safeLedgerStatus(state);
  if (status === 'recovered') return ACCOUNTS_RECOVERED_REPLY;
  if (status === 'booked') return ACCOUNTS_BOOKED_REPLY;
  if (status === 'started') return ACCOUNTS_STARTED_REPLY;
  return ACCOUNTS_REPLY;
}

/** Reads the arrears quest row defensively: 'none' | step id | 'done'. */
function safeArrearsStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests.arrears;
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no arrears errand at all.
  }
  return 'none';
}

/** The recorded arrears branch ('pay' | 'forgive') or null, read defensively. */
function arrearsOutcome(state) {
  try {
    if (isObject(state) && isObject(state.outcomes)) {
      const outcome = state.outcomes.arrears;
      return outcome === 'pay' || outcome === 'forgive' ? outcome : null;
    }
  } catch {
    // A malformed outcomes table records no branch.
  }
  return null;
}

/** The arrears answer, reading the arrears quest and its recorded outcome. */
function arrearsReply(state) {
  const status = safeArrearsStatus(state);
  if (status === 'started') return ARREARS_STARTED_REPLY;
  if (status === 'delivered') return ARREARS_DELIVERED_REPLY;
  if (status === 'done') {
    const outcome = arrearsOutcome(state);
    if (outcome === 'pay') return ARREARS_PAID_REPLY;
    if (outcome === 'forgive') return ARREARS_FORGIVEN_REPLY;
    return ARREARS_SETTLED_REPLY;
  }
  return ARREARS_NONE_REPLY;
}

/** True for a plain object, rejecting null and arrays (both `typeof object`). */
function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Whether the pack holds an item, without trusting the inventory’s shape. */
function holdsItem(state, itemId) {
  return isObject(state) && Array.isArray(state.inventory) && state.inventory.includes(itemId);
}

/** Whether a perk is set truthy, without trusting the perks’ shape. */
function holdsPerk(state, perkId) {
  return isObject(state) && isObject(state.perks) && Boolean(state.perks[perkId]);
}

/** Whether a flag is truthy, without trusting the flags’ shape. */
function flagOn(state, flag) {
  return isObject(state) && isObject(state.flags) && Boolean(state.flags[flag]);
}

/** Whether a quest is done, treating any malformed table as not-done. */
function questIsDone(state, questId) {
  try {
    return isObject(state) && isObject(state.quests) && state.quests[questId] === 'done';
  } catch {
    // A throwing quests getter reads as not-done, never as a throw inside the frame.
    return false;
  }
}

/**
 * The idle topic Wren remembers from last time, or null. Read through guards so a
 * malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.wren)) return null;
  const topic = state.memory.wren.lastTopic;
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

/** One idle choice: the memory key and Wren's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/** Whether Wren has talked to this player before, read behind guards. */
function hasTalked(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.wren)) return false;
    const talks = state.memory.wren.talks;
    return Number.isFinite(talks) && talks > 0;
  } catch {
    return false;
  }
}

/**
 * The opening line for Wren's fresh ledger-missing node (the ledger row is
 * 'none' and she has unlocked the offer). Back-again first when she has talked
 * to the player before, then the dues-settled bank when flags.dues_paid is
 * true, then the plain column line. One rng draw picks a variant; junk state
 * reads as a first visit and a bad rng picks the middle variant, like the rest
 * of the module.
 */
export function wrenMissingLedger(state, rng) {
  if (hasTalked(state)) return pick(NOTES_BACK_LINES, rng);
  // flagOn trusts a well-formed flags object; a hand-edited save with a
  // throwing getter there must read as "not settled" rather than throw inside
  // the frame the player clicked.
  let duesPaid = false;
  try {
    duesPaid = flagOn(state, 'dues_paid');
  } catch {
    duesPaid = false;
  }
  if (duesPaid) return pick(DUES_MISSING_LEDGER_LINES, rng);
  return pick(MISSING_LEDGER_LINES, rng);
}

/**
 * Builds Wren's idle node for the current world. Returns `{ node, changed }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 */
export function wrenIdle(state, rng, phase) {
  const usable = isObject(state);

  // The live opening is the primary hint of what she notices now. The topic
  // whose live state produced it, if any, is tracked so the recall line below can
  // avoid repeating it.
  let opening;
  let liveTopic = null;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = DEFAULT_LINES[0];
  } else if (holdsItem(state, 'keeper_promise')) {
    // The promise only proves the plaza word; the lane is lit by its own
    // errand, so the opener bank follows the laneEverLit flag.
    const bank = flagOn(state, 'laneEverLit') ? LANE_LIT_KEEPER_LINES : LANE_DARK_KEEPER_LINES;
    opening = pick(bank, rng);
    liveTopic = 'lane_lanterns';
  } else if (holdsPerk(state, 'oswin_debt')) {
    opening = pick(DEBT_LINES, rng);
    liveTopic = 'trader_short';
  } else if (questIsDone(state, 'ledger')) {
    opening = pick(LEDGER_LINES, rng);
    liveTopic = 'accounts';
  } else {
    opening = pick(DEFAULT_LINES, rng);
  }

  // If she remembers what the player last asked about, and the live opening is
  // not already about it, open on the recall instead of the generic line. This is
  // the one place Wren reads a remembered field, closing the survey's gap.
  const recalled = usable ? lastIdleTopic(state) : null;
  if (recalled && recalled !== liveTopic) {
    opening = RECALL[recalled];
  }

  // The dusk light is the plaza's one nightly event. When the phase says the
  // lanterns are lit and nothing above has won the opening, Wren remarks on the
  // light instead of the generic line. It is not a memory topic: the recall can
  // repeat it honestly, and it sets no liveTopic.
  if (usable && !liveTopic && !recalled && lanternsAlight(phase)) {
    opening = lanternOpening(state, phase, rng);
  }

  const laneReply = flagOn(state, 'laneEverLit') ? LANE_LIT_REPLY : LANE_DARK_REPLY;

  return {
    changed: usable,
    node: {
      speaker: WREN,
      text: opening,
      choices: [
        choice('The lane lanterns — do they ever go out?', 'lane_lanterns', laneReply),
        choice('What does the gate toll actually pay for?', 'gate_toll', gateReply(state)),
        choice('Is Oswin short again?', 'trader_short', traderReply(state)),
        choice('How are the accounts?', 'accounts', accountsReply(state)),
        choice('The arrears', 'arrears', arrearsReply(state))
      ]
    }
  };
}
