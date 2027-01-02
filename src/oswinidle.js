// Oswin the Trader's idle small talk, kept as pure data.
//
// Why this exists: rounds 188, 189, 200 and 201 gave Wren, Pip, Halden and
// Mara the idle small-talk blocks the rest of the cast already had, and the
// round-201 survey found Oswin the one cast member still without one. He is
// the trader the player deals with most (the oil, the night round, the
// marker, the favour all run through his stall), so his idle node is also the
// one that would most often lie about the world if it guessed. This module
// gives him the block in the one place it can be tested without a browser. It
// knows Oswin's lines and nothing else: no Three.js, no DOM, no clock, no
// Math.random. `dialogue.js` decides when to offer the node,
// and `applyChoice` remains the only code that writes NPC memory -- this
// module only labels each choice with the topic that should be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic, in the
// round-188 order: the debt Oswin is owed outranks the favour he owes, which
// outranks the lane's lamps, which outranks anything Oswin remembers. Round
// 187 made the game stop claiming spent rewards were still held, and idle
// chatter obeys the same rule here: a debt is only remarked on while
// state.perks.oswin_debt is actually set (the spend action clears it, so a
// settled debt is never described as owed), and a favour only while
// oswin_favour is set. The perks check is re-derived defensively -- both
// reads behind their own try/catch -- rather than importing hasPerk, because
// the module stays free of dialogue.js imports so it can be imported back into dialogue.js
// with no cycle to untangle. The lantern and lane facts read the quest rows
// and flags the same way the rest of the cast does: a lit lane is claimed
// only while nightLightUnlocked would open the stall to it, which is the
// same gate the night-order offer uses, so the idle line and the offer never
// disagree about whether Oswin has work. The "what do you sell" reply reads
// the rope in the pack, so a bought coil is remarked on only while carried;
// round 268 adds a third answer for once the coil has gone to the lane bunting
// (`laneBuntingHitched`), which outranks the pack check because the hitch is
// what consumed the rope.
// A reply always matches the state the world is actually in, never the state
// Oswin might wish for.
//
// The recall line is the one place Oswin reads memory
// (memory.oswin.lastTopic), the memory read the round-188 survey found
// missing elsewhere. Unlike Halden's, which suppresses the gate memory, his
// template reads every remembered subject alike -- "You asked about X the
// other day." -- with X from the topic-label map, and the one subject whose
// live state outranks a memory (the debt) falls through to its live line
// instead of being said twice in one breath. The goods subject is the one
// gap: every Oswin node already carries a standing "What do you sell?"
// choice, and the wiring drops the idle block's duplicate, so the goods
// topic is never remembered and its recall line never fires. That is the
// price of not offering the same question twice on one node. The guard
// subject is the opposite case: a standing "Ask about Halden." line used to
// guess the key quest and always guess wrong, so the pure block owns the
// subject outright and Halden's key quest is the fifth choice's read. Round 227
// added the night round as the sixth choice: his own endgame errand, read from
// the nightlight quest row, because the lane lines always spoke of the oil and
// never of the order he hands out. Round 232 added the gate toll as the
// seventh choice: the one errand Halden raises and the player collects from
// this stall, which Oswin's block had stayed silent on while Halden's own
// toll choice read the row. Its reply takes the same settled-branch-first
// order as Halden's, because finishToll collapses the row to 'done' and keeps
// the branch in state.outcomes.toll.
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

import { lanternsAlight, lanternOpening } from './duskidle.js';

const OSWIN = 'Oswin the Trader';

// The debt Oswin is owed is the strongest thing he could notice: it is money
// on his ledger, and he never forgets a column. Only while the perk is set --
// settleDebtChoice clears it, so a paid debt is never described as owed.
const DEBT_LINES = [
  'My ledger still has your name in it. Four coins, or the promise stands. You know how I like a settled column.',
  'You owe me a promise and I have not forgotten it. Four coins and the column closes, or I will find a use for you instead.'
];

// The favour Oswin owes is the second-strongest: he does not like owing, and
// he likes less the player who reminds him. Only while the perk is set --
// redeemOswinFavour clears it.
const FAVOUR_LINES = [
  'I owe you a favour and I intend to pay it the day I can make it cost you least.',
  'The ledger says I owe you. I am waiting for the moment it costs me nothing to settle.'
];

// The lane's lamps are Oswin's business twice over: he sells the oil and he
// pays for the walk. A lane that has been lit once is a fact he keeps (the
// laneEverLit flag), and a lane lit right now is the one the night-order
// gate opens on -- the same condition nightLightUnlocked tests, so the idle
// line and the offer never disagree.
const LANE_LINES = [
  'A lit lane is a trading lane. I make coin off every lamp you keep burning.',
  'You walk the round and the lane pays me. That is the best trade in the plaza.'
];

// The generic trader line, for a player Oswin has nothing live to remark on.
const GENERIC_LINES = [
  'Everything worth having is worth haggling for. You know my prices.',
  'The stall is open. Bring me a problem and I will sell you the solution twice over.'
];

// Topic key to the wording Oswin uses for the subject. The recall line reads
// its X from this map so the six remembered subjects read alike, and the
// choice topics are the same six keys so a remembered topic always matches a
// choice the player could have picked.
const TOPIC_LABELS = {
  debt: 'the debt',
  favour: 'the favour',
  lane: 'the lane',
  goods: 'the goods',
  halden: 'the guard',
  // Round 227: the night round is Oswin's own endgame errand and the player
  // can now ask about it, so a remembered night turn reads like the rest.
  night: 'the night round',
  // Round 232: the toll is asked about at the stall that owes it.
  toll: 'the toll'
};

const DEBT_OPEN_REPLY = 'Four coins, or the promise. I am in no hurry -- but the Watch is not the only one who keeps a ledger.';
const DEBT_SETTLED_REPLY = 'Settled. The column closes and I will not mention it again.';
const FAVOUR_OPEN_REPLY = 'I owe you one, and I pay my debts. Name the price and we will see if the Market lets me afford it.';
const FAVOUR_SPENT_REPLY = 'Spent. You got your price out of me; do not expect a second one.';
const LANE_LIT_REPLY = 'Lit tonight and counting every flame. A dark lane is a short book, and I keep both.';
const LANE_DARK_REPLY = 'Dark, so far. Light it and I will have work for you -- a lit lane is a trading lane.';
const GOODS_ROPE_REPLY = 'Rope, oil, and the odd thing worth more than it looks. The rope coil is the honest one: it holds, and it does not argue.';
const GOODS_EMPTY_REPLY = 'Rope, oil, and the odd thing worth more than it looks. Nothing you need tonight, I think.';
// Round 268: the rope went to the lane's middle bunting (the round-267 hitch,
// `laneBuntingHitched`). Once the flag is set the coil is no longer in the
// pack, so the goods answer says where it went instead of pretending a rope
// is still for sale that the player is already wearing in the lane.
const GOODS_HITCHED_REPLY = 'Rope, oil, and the odd thing worth more than it looks. My last coil is strung across the lane bunting now, holding it square -- money well tied.';

// Round 227: the night round answer reads the night-light quest row. While the
// order has not been given, the lane's own flag decides the words: a dark lane
// has to be lit first, a lit lane is already the standing offer. 'walked' means
// the lamps are burning and Oswin still owes the payout; only 'done' may say
// the round was paid.
const NIGHT_DARK_REPLY = 'No night round yet. Light the lane first, and then we will talk about the night trade.';
const NIGHT_OFFER_REPLY = 'The night round is there for the asking. Walk my lamps after sundown and I will make it worth the oil.';
const NIGHT_STARTED_REPLY = 'The night order is in your pack and unpaid. Walk the lane lanterns after sundown and bring back word of it.';
const NIGHT_WALKED_REPLY = 'The round is walked and I owe you for it. Come back and we will settle up — six coins, and the Market remembers.';
const NIGHT_DONE_REPLY = 'The night round is walked and paid. The lane burns on my oil and your feet.';

// Round 232: the gate toll is Oswin's own account with the Watch -- the one
// errand Halden raises and the player collects from this very stall -- and
// until now the trader said nothing about it while Halden's own block read
// the row. These answers read the toll quest row (and the recorded outcome
// once finishToll collapses it to 'done') in the same order Halden's toll
// reply does: the settled branch first, the in-flight step next, and the
// unpaid line for a fresh game or a done row whose outcome was lost.
const TOLL_OWED_REPLY = 'The gate toll? Halden keeps that count, and he counts louder every week.';
const TOLL_STARTED_REPLY = 'Halden has put the toll in your hands, has he? Three weeks of it. Bring it, or talk him round -- I will not be hurried.';
const TOLL_COLLECTED_REPLY = 'Paid at last. My column with the Watch is closed -- though I notice the coins came out of your purse and not mine.';
const TOLL_WAIVED_REPLY = 'Waived. I owe you a favour for that, and I do not say so twice.';

/** True for a plain object, rejecting null and arrays (both `typeof object`). */
function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Whether a perk is set truthy, read behind a try/catch so a hostile perks table reads as unset. */
function hasPerk(state, perkId) {
  try {
    return isObject(state) && isObject(state.perks) && Boolean(state.perks[perkId]);
  } catch {
    return false;
  }
}

/** Whether the lane is lit, the same condition the night-order gate tests, so the idle line and the offer never disagree. */
function laneIsLit(state) {
  try {
    if (!isObject(state)) return false;
    const flags = state.flags;
    return isObject(flags) && Boolean(flags.laneEverLit || flags.laneLanternsLit);
  } catch {
    return false;
  }
}

/** Whether the pack holds the rope coil, reading the pack defensively. */
function hasRope(state) {
  try {
    if (isObject(state) && Array.isArray(state.inventory) && state.inventory.includes('rope')) return true;
  } catch {
    // A hostile inventory table is just a pack without the rope.
  }
  try {
    if (isObject(state) && Array.isArray(state.items) && state.items.includes('rope')) return true;
  } catch {
    // Same.
  }
  try {
    if (isObject(state) && Array.isArray(state.pack) && state.pack.includes('rope')) return true;
  } catch {
    // Same.
  }
  return false;
}

/**
 * The idle topic Oswin remembers from last time, or null. Read through guards
 * so a malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.oswin)) return null;
    const topic = state.memory.oswin.lastTopic;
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

/** One idle choice: the memory key and Oswin's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/** The debt answer, reading whether Oswin is still owed. */
function debtReply(state) {
  return hasPerk(state, 'oswin_debt') ? DEBT_OPEN_REPLY : DEBT_SETTLED_REPLY;
}

/** The favour answer, reading whether Oswin still owes. */
function favourReply(state) {
  return hasPerk(state, 'oswin_favour') ? FAVOUR_OPEN_REPLY : FAVOUR_SPENT_REPLY;
}

/** The lane answer, reading whether the lamps are burning. */
function laneReply(state) {
  return laneIsLit(state) ? LANE_LIT_REPLY : LANE_DARK_REPLY;
}

/**
 * The guard answer, reading Halden's key quest: the key is his, the player is
 * carrying it, or the gate stands open with Halden's thanks in Oswin's pocket.
 * The key states read the same quest table Halden's own idle block reads, so
 * the trader's small talk and the guard's never disagree about the north gate.
 * The 'none'/'started' line keeps the words Oswin has always used for a lost
 * key, so a fresh game hears the trader he has always been.
 */
const HALDEN_LOST_REPLY = 'The guard? Lost his gate key again, I hear. Careless man for someone who watches doors.';
const HALDEN_CARRIED_REPLY = 'The guard? Walking around with one pocket lighter than it should be, I hear. Careful, careful — he watches his door and his key with the same eye.';
const HALDEN_RETURNED_REPLY = 'The guard? Found his key and his manners at the same time, I hear. The gate is open and he is in a forgiving mood.';

/** Reads the key quest defensively: 'none' | step id | 'done', and 'none' for anything missing, non-string or unreadable. */
function keyStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests['key'];
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no quest at all.
  }
  return 'none';
}

/** The guard answer, reading how far Halden's key quest has got. */
export function haldenReply(state) {
  const status = keyStatus(state);
  if (status === 'found') return HALDEN_CARRIED_REPLY;
  if (status === 'done') return HALDEN_RETURNED_REPLY;
  return HALDEN_LOST_REPLY;
}

/** Reads the night-light quest defensively: 'none' | step id | 'done'; anything malformed reads as 'none'. */
function nightStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests['nightlight'];
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no night order at all.
  }
  return 'none';
}

/** The night round answer, reading how far the night-light order has got. */
function nightReply(state) {
  const status = nightStatus(state);
  if (status === 'started') return NIGHT_STARTED_REPLY;
  if (status === 'walked') return NIGHT_WALKED_REPLY;
  if (status === 'done') return NIGHT_DONE_REPLY;
  return laneIsLit(state) ? NIGHT_OFFER_REPLY : NIGHT_DARK_REPLY;
}

/** Reads the toll quest row defensively: 'none' | step id | 'done'; anything malformed reads as 'none'. */
function tollStatus(state) {
  try {
    if (isObject(state) && isObject(state.quests)) {
      const status = state.quests['toll'];
      return typeof status === 'string' ? status : 'none';
    }
  } catch {
    // A hostile quests table reads as no toll at all.
  }
  return 'none';
}

/**
 * The toll answer, reading Oswin's account with the Watch. The row first
 * reports the two in-flight steps (collected / waived); finishToll then
 * collapses the row to 'done' and records the branch in state.outcomes.toll,
 * so a done row reads its outcome before falling back to the unpaid line.
 */
function tollReply(state) {
  const status = tollStatus(state);
  if (status === 'started') return TOLL_STARTED_REPLY;
  if (status === 'collected') return TOLL_COLLECTED_REPLY;
  if (status === 'waived') return TOLL_WAIVED_REPLY;
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.toll === 'string') {
      const outcome = state.outcomes.toll;
      if (outcome === 'collected') return TOLL_COLLECTED_REPLY;
      if (outcome === 'waived') return TOLL_WAIVED_REPLY;
    }
  } catch {
    // A malformed outcomes table reads as unpaid.
  }
  return TOLL_OWED_REPLY;
}

/** True when the lane bunting has been hitched taut, read behind a try/catch like hasRope. */
function buntingHitched(state) {
  try {
    return isObject(state) && isObject(state.flags) && state.flags.laneBuntingHitched === true;
  } catch {
    return false;
  }
}

/** The goods answer, reading whether the rope coil is in the pack or already on the bunting. */
function goodsReply(state) {
  if (buntingHitched(state)) return GOODS_HITCHED_REPLY;
  return hasRope(state) ? GOODS_ROPE_REPLY : GOODS_EMPTY_REPLY;
}

// Round 275: Oswin's six hand-built opening lines in dialogue.js move here.
// dialogue.js used to write each of these as a literal string, so the wording
// was only testable through the browser; the banks below put every line Oswin
// opens with in the pure module, next to the idle block. dialogue.js keeps the
// branch order and appends standingGreeting itself (the greeting depends on
// standing, which this module does not read). Each bank keeps the original
// line verbatim as its first variant; the second is an alternate phrasing, so
// two talks in the same state do not always read alike. Every variant keeps
// the words the dialogue tests and the round-216/275 checks match on: the
// no-debt oil line has "Four coins" and never "another promise", and the paid
// night-done line always starts "Paid in full.".
const OIL_TRADE_LINES = [
  'Lantern oil? The good stuff. Four coins — or a promise I can call in later.',
  'Lantern oil, then? The good stuff. Four coins, or your word on it.'
];
const OIL_TRADE_DEBT_LINES = [
  'Lantern oil? The good stuff. Four coins, or another promise.',
  'Lantern oil? The good stuff. Four coins, or another promise I can add to the column.'
];
const OIL_CARRIED_LINES = [
  'The oil is yours to carry. You are paying for it one way or another.',
  'The oil is yours to carry, and you will pay for it one way or another.'
];
const NIGHT_LIT_LINES = [
  'Oswin nods at the lit lane. “Go on then — the post is at the far end. Light them and the round is yours to finish.”',
  'Oswin glances down the lit lane. “The post is at the far end. Light them and the round is yours to finish.”'
];
const NIGHT_DARK_LINES = [
  '“Dawn put your lanterns out. The night order stands — walk the round again after sundown.”',
  '“Dawn put your lanterns out, but the night order stands. Walk the round again after sundown.”'
];
const WALKED_LINES = [
  '“You walked the round and the lane is lit. A deal is a deal.”',
  '“You walked the round and the lane is lit. A deal is a deal — I always honour one.”'
];
const NIGHT_TRADE_LINES = [
  'The night trade is good this week. You made it good.',
  'The night trade is good this week — and you are why. You made it good.'
];
const NIGHT_DONE_PAID_LINES = [
  'Paid in full. Mara’s lanterns and my purse both thank you.',
  'Paid in full. The lane is lit and my purse thanks you.'
];
const NIGHT_DONE_DEBT_LINES = [
  'There you are. My ledger still has your name in it. One favour, whenever I ask.',
  'There you are. My ledger still has your name in it. You will owe me one favour, whenever I ask.'
];

/**
 * Opening for the oil trade (lanterns 'started'): the debt arm appends the
 * "another promise" clause; the no-debt arm closes with the period. One rng
 * draw picks a variant; junk state reads as no debt.
 */
export function oswinOilTradeOpening(state, rng) {
  return pick(hasPerk(state, 'oswin_debt') ? OIL_TRADE_DEBT_LINES : OIL_TRADE_LINES, rng);
}

/** Opening for the carried-oil node (lanterns 'oil_bought'). */
export function oswinOilCarriedOpening(state, rng) {
  return pick(OIL_CARRIED_LINES, rng);
}

/** Opening for the night order taken and the lane lit: points at the post. */
export function oswinNightLitOpening(state, rng) {
  return pick(NIGHT_LIT_LINES, rng);
}

/** Opening for the night order taken but the lane dark again after dawn. */
export function oswinNightDarkOpening(state, rng) {
  return pick(NIGHT_DARK_LINES, rng);
}

/** Opening for the walked night round awaiting its payout. */
export function oswinWalkedOpening(state, rng) {
  return pick(WALKED_LINES, rng);
}

/** Opening for the nightlight-done node: the night trade remark, one draw picks a variant. */
export function oswinNightDoneOpening(state, rng) {
  return pick(NIGHT_TRADE_LINES, rng);
}

/** Opening for the lanterns-done node: the promise debt still open, or paid in full. */
export function oswinLanternDoneOpening(state, rng) {
  return pick(hasPerk(state, 'oswin_debt') ? NIGHT_DONE_DEBT_LINES : NIGHT_DONE_PAID_LINES, rng);
}

// Round 276: the sell node's wording (the stall's opening pitch and the
// three answers after a purchase attempt) moves here from dialogue.js for the
// same reason as the round-275 openings: a literal string could only be read
// through the browser. The first variant of every bank is the original line
// verbatim, so the dialogue tests that match /No refunds/ and /Coins first/
// keep holding; the second is an alternate phrasing. The bought line carries
// the price as a number, and a non-finite price falls back to the rope's own
// three coins rather than printing NaN into the stall's answer.
const SELL_OPENING_LINES = [
  'Oil, rope, old keys, other people’s stories. The stories sell best. The rope is three coins — real rope, not a promise.',
  'Oil, rope, old keys, other people’s stories. Stories sell best. The rope is three coins — real rope, not a promise.'
];
const ALREADY_OWNED_LINES = [
  'Oswin taps the coil. “You already bought that one. I am not a chandler with a back room.”',
  'Oswin taps the coil and shakes his head. “You already bought that one. I am not a chandler with a back room.”'
];
const CANNOT_AFFORD_LINES = [
  'Oswin shakes his head. “Coins first. Stories are free, rope is not.”',
  'Oswin shakes his head. “Coins first, friend. Stories are free, rope is not.”'
];
const ROPE_PRICE = 3;

/** Opening pitch for the stall node. */
export function oswinSellOpening(rng) {
  return pick(SELL_OPENING_LINES, rng);
}

/** Answer to a second attempt at a ware already in the pack. */
export function oswinAlreadyOwnedReply(rng) {
  return pick(ALREADY_OWNED_LINES, rng);
}

/** Answer after a satisfied purchase; the price is interpolated, guarded. */
export function oswinBoughtReply(price, rng) {
  const paid = Number.isFinite(price) ? price : ROPE_PRICE;
  const lines = [
    `Oswin cuts a length and coils it. “${paid} coins, and it is yours. No refunds, no returns, no stories.”`,
    `Oswin cuts a length and coils it. “${paid} coins, and it is yours. No refunds, no returns, no stories — and no bargaining.”`
  ];
  return pick(lines, rng);
}

/** Answer to a purchase the purse cannot cover. */
export function oswinCannotAffordReply(rng) {
  return pick(CANNOT_AFFORD_LINES, rng);
}

// Round 280: the last hand-built Oswin literals in dialogue.js move here — the
// oil pitch, the post location, and the night-round offer/settle lines. Same
// reason as rounds 275/276: a literal could only be read through the browser.
// The first variant of each bank is the original line verbatim, so the
// existing checks keep holding; the second restates the same facts. The
// marker spend and favour spend replies stay in dialogue.js because a browser
// check (scripts/test-round185.mjs) pins their text exactly, and a bank was not
// asked for there.
const WHERE_POST_LINES = [
  'Far end of the lane, past the barrels. You cannot miss it.',
  'Down at the far end of the lane, beyond the barrels. You cannot miss it.'
];
const OIL_PITCH_LINES = [
  'Always. Bring Mara’s name and I will even be polite about the price.',
  'Always. Bring Mara’s name and I will even be civil about the price.'
];
const NIGHT_OFFER_OPENING_LINES = [
  'Oswin looks past you at the glowing lane and smiles. “There it is. A lit lane is a trading lane. I have work for someone who can keep it lit.”',
  'Oswin looks past you at the glowing lane and smiles. “There it is. A lit lane is a trading lane, and I have work for someone who can keep it burning.”'
];
const NIGHT_OFFER_REPLY_LINES = [
  '“Walk my lamp round after sundown. Light the lane lanterns, then come back and tell me it is done. Six coins, and the Market remembers.”',
  '“Walk my lamps round after sundown. Light the lane lanterns, then come back and tell me it is done. Six coins, and the Market remembers.”'
];
const NIGHT_AGAIN_LINES = [
  '“Now that the lane is lit, yes. Come back when you want the night round.”',
  '“Now that the lane is lit, yes. Come back whenever you want the night round.”'
];
const NIGHT_SETTLED_LINES = [
  'Oswin counts six coins onto the counter. “Same time tomorrow, and the lane stays lit.”',
  'Oswin counts six coins onto the counter. “Same time tomorrow, and the lane stays lit. That is the bargain.”'
];
const NIGHT_NOT_YET_LINES = [
  'Oswin taps his chit. “Not yet. Walk the round first, then we settle.”',
  'Oswin taps his chit. “Not yet. Walk the round first — then we settle.”'
];

/** Answer to “Where was the post again?” on the night-order nodes. */
export function oswinWherePostReply(rng) {
  return pick(WHERE_POST_LINES, rng);
}

/** The stall’s answer to “Do you have lantern oil?” */
export function oswinOilPitchReply(rng) {
  return pick(OIL_PITCH_LINES, rng);
}

/** Opening for the night-order offer once the lane is lit. */
export function oswinNightOfferOpening(rng) {
  return pick(NIGHT_OFFER_OPENING_LINES, rng);
}

/** The terms of the night round once the player accepts. */
export function oswinNightOfferReply(rng) {
  return pick(NIGHT_OFFER_REPLY_LINES, rng);
}

/** Answer to “Anything else need doing?” while the night round is available. */
export function oswinNightAgainReply(rng) {
  return pick(NIGHT_AGAIN_LINES, rng);
}

/** Opening when the night round has been walked and the payout is due. */
export function oswinNightSettledReply(rng) {
  return pick(NIGHT_SETTLED_LINES, rng);
}

/** Reply when the player asks for the payout before walking the round. */
export function oswinNightNotYetReply(rng) {
  return pick(NIGHT_NOT_YET_LINES, rng);
}

/**
 * Builds Oswin's idle node for the current world. Returns `{ changed, node }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 *
 * The opening rules are ordered and the first match wins: the debt owed
 * (oswin_debt set), then the favour owed (oswin_favour set), then the lit
 * lane (laneEverLit or laneLanternsLit), then a remembered topic other than
 * the debt, then the generic trader line. One rng draw picks the opening
 * variant, so the draw order the tests pin is fixed.
 */
export function oswinIdle(state, rng, phase) {
  const usable = isObject(state);

  let opening;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = GENERIC_LINES[0];
  } else if (hasPerk(state, 'oswin_debt')) {
    opening = pick(DEBT_LINES, rng);
  } else if (hasPerk(state, 'oswin_favour')) {
    opening = pick(FAVOUR_LINES, rng);
  } else if (laneIsLit(state)) {
    opening = pick(LANE_LINES, rng);
  } else {
    const recalled = lastIdleTopic(state);
    if (recalled && recalled !== 'debt') {
      opening = `You asked about ${TOPIC_LABELS[recalled]} the other day.`;
    } else if (lanternsAlight(phase)) {
      // The dusk light is the plaza's one nightly event. When the phase says
      // the lanterns are lit and no live fact and no recall has won the
      // opening, Oswin remarks on the light instead of the generic line.
      opening = lanternOpening(state, phase, rng);
    } else {
      opening = pick(GENERIC_LINES, rng);
    }
  }

  return {
    changed: usable,
    node: {
      speaker: OSWIN,
      text: opening,
      choices: [
        choice('The debt', 'debt', debtReply(state)),
        choice('The favour', 'favour', favourReply(state)),
        choice('The lane', 'lane', laneReply(state)),
        choice('The toll', 'toll', tollReply(state)),
        choice('The guard', 'halden', haldenReply(state)),
        choice('The night round', 'night', nightReply(state)),
        choice('What do you sell?', 'goods', goodsReply(state))
      ]
    }
  };
}

// The flavour sentence the refusal node prefixes to the standing hint when
// Oswin will not deal with the player. First entry is the original literal.
const REFUSAL_FLAVOUR_LINES = [
  'Oswin looks up, recognises you, and goes back to folding cloth. “I have nothing for you.”',
  'Oswin glances up, knows your face, and turns back to his folded cloth. “I have nothing for you.”'
];

/** Oswin's refusal flavour line, chosen by one seeded draw. */
export function oswinRefusalFlavour(rng) {
  return pick(REFUSAL_FLAVOUR_LINES, rng);
}
