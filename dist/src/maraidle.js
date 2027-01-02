// Mara the Keeper's idle small talk, kept as pure data.
//
// Why this exists: rounds 188, 189 and 200 gave Wren, Pip and Halden idle
// small-talk blocks, and the plaza's own keeper is now the only cast member
// whose every line is either the lantern errand or a fixed answer. Mara is also
// the NPC most players come back to: the wick round, the promise, the arrears
// and the debt all pass through her door, so she is the one voice that can
// truthfully reflect most of the plaza's story back at the player. This module
// gives her the block in the one place it can be tested without a browser. It
// knows Mara's lines and nothing else: no Three.js, no DOM, no clock, no
// Math.random. `dialogue.js` decides when to offer the node, and
// `applyChoice` remains the only code that writes NPC memory -- this module only
// labels each choice with the topic that should be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, in the round-188 order, and every
// fact it reads is a thing the player is actually carrying or has actually
// done. Mara's promise in the pack outranks the lane's arrears being settled,
// which outranks the lanterns burning steady, which outranks anything she
// remembers. Round 187 made the game stop claiming spent rewards were still
// held, and idle chatter obeys the same rule here: the promise is only remarked
// on while it is still in the pack, and a promise already called in is never
// described as held. The arrears opening reads the settled branch from
// `state.outcomes.arrears`, because Mara's own branch collapses to 'done' once
// Wren closes the loop and the quest table no longer says whether the lane paid
// or was forgiven. With no recorded branch she says only that the matter is
// settled, never that it was paid. The lanterns opening waits for the lantern
// quest to be 'done', so she never calls the plaza lit while it is still
// guttering.
//
// The recall line is the one place Mara reads memory (memory.mara.lastTopic).
// Like Halden's it is a single template -- "You asked about X last time." --
// rather than four hand-written recalls, so her four remembered subjects read
// alike and there is one string to keep true. A remembered topic that a live
// fact already speaks to is suppressed, so she never says the same subject
// twice in one breath.
//
// Everything is total. Dialogue runs on the frame the player clicks, so a
// hand-edited save with a malformed quest table, a missing outcomes table or a
// null state must still produce a node rather than throw and wedge the
// conversation. Every field is read defensively, every read sits behind a
// try/catch, and every guard falls back to a plain, deterministic line. A null
// rng is not an error either: it just picks the middle variant, so a caller
// without a seed still gets a stable answer.
//
// The node is plain data, not a closure tree, for the same reason as the other
// idle modules: two identical runs must compare equal under deepEqual, and
// separately created functions never do. So the node carries `{ speaker, text,
// choices }` where each choice is `{ label, topic, reply }`, and dialogue.js
// wraps those into dialogue choices with its idleChoices helper. The function
// returns `{ changed, node }`: `changed` says whether this is a real exchange
// (a usable state object) rather than the hostile-input fallback, so the caller
// knows whether the node is worth remembering.

const MARA = 'Mara the Keeper';

import { lanternsAlight, lanternOpening } from './duskidle.js';
import { WICK_WINDOW_PHRASE } from './wickwindow.js';

// The promise is the token she hands over with the oil. Seeing it still in the
// pack is the strongest thing Mara could notice: most people spend a promise
// the same week. A promise already called in is gone from the pack, so the check
// is on the pack, never on the quest row.
const PROMISE_LINES = [
  'You still carry my word? Most people spend a promise before the ink dries. You have not, and I notice.',
  'That promise in your pack is not paper to me. Keep it as long as you like.'
];

// The lane's arrears are settled by the time Mara's own branch has collapsed to
// 'done', so the settled wording comes from the recorded branch, never from a
// guess. A missing or malformed outcome gets the neutral line, not "paid".
const ARREARS_PAID_LINES = [
  'The lane paid its arrears and Wren’s books balance. That was your walk, not mine, and the Watch knows it.',
  'The lane is square with me. Books balance, and nobody has to ask why.'
];
const ARREARS_FORGIVEN_LINES = [
  'I wrote the lane’s arrears off. Wren has my note, and the Watch will have questions. Let them.',
  'Forgiven, not paid. The plaza is short this quarter, and I will answer for it.'
];
const ARREARS_SETTLED_LINES = [
  'The lane’s arrears are settled, one way or another. The books know the rest.'
];

// The lanterns burning steady is her own errand, and she has been tending them
// for twenty years. This opening waits for the quest to be 'done', so she never
// calls the plaza lit while it still gutters.
const LIT_LINES = [
  'The north lantern burns steady. Twenty years of wicks and that is the one I will remember.',
  'The plaza is lit and it will stay lit. You had a hand in that, whatever Wren writes in her book.'
];

// The generic line, for a player with nothing live to show her. Someone she has
// met before gets the back-again line instead, the way the rest of the cast
// greets a familiar face.
const BACK_LINES = [
  'Back again. The plaza keeps the same hours, and so do I.',
  'You walk the north road more than most. The lanterns notice.'
];
const GENERIC_LINES = [
  'You came on foot? Nobody walks the north road this late.',
  'The fountain, the lanterns, and the peace between them. That is the whole of my work.'
];

// Round 274: the oil-carried opening -- the player is back at her fountain with
// Oswin's flask in the pack and the lantern errand still waiting to be paid.
// dialogue.js used to choose this pair by hand from `memory.mara.talks`, the
// one Mara opening still doing so; the wording moves here so the pure module
// owns every line she opens with. A returning visitor gets the back-again bank
// because the old node read `talks > 0` the same way. Each variant keeps the
// words "Hand it over", which the dialogue tests match on.
const OIL_BACK_LINES = [
  'You came back. Good. Hand it over, then.',
  'Back again, and still carrying that flask. Hand it over, then.'
];
const OIL_FIRST_LINES = [
  'That flask is Oswin’s, no mistake. You have the oil. Hand it over?',
  'Oswin’s flask, and the north wick still guttering. Hand it over?'
];

// Topic key to the wording Mara uses for the subject. The recall template reads
// its X from this map, and the five choice topics are the same keys, so a
// remembered topic always matches a choice the player could have picked.
// Round 227 added Pip's note: the child's letter is handed to Mara at her own
// fountain and the player had no way to ask her about it afterwards.
const TOPIC_LABELS = {
  lanterns: 'the lanterns',
  arrears: 'the arrears',
  wicks: 'the wicks',
  fountain: 'the fountain',
  note: 'Pip’s note'
};

// The lantern answer reads the lantern quest: still failing, oil promised,
// or burning steady.
const LANTERNS_GUTTER_REPLY = 'The north one is old. It will want a flask of good oil before the weather turns.';
const LANTERNS_OIL_REPLY = 'You know where Oswin’s oil is. The wick will wait, but not long.';
const LANTERNS_LIT_REPLY = 'Steady, and trimmed. The plaza has not had a dark night since.';

// The wick round answer reads the wick quest.
const WICKS_NONE_REPLY = 'When the lanterns burn steady I walk the wicks myself. Twenty years, and I still check every flame.';
const WICKS_STARTED_REPLY = 'Walk the wicks when the lanterns are lit. Every flame, not the ones that suit you.';
const WICKS_TRIMMED_REPLY = 'You have walked them. Come to me and it is logged, and paid.';
const WICKS_DONE_REPLY = 'Walked, logged, paid. The square burns steady and I am not checking twice.';

// The fountain does not change with anybody's errand -- no quest outcome moves
// this line. But the wick trim is not an errand outcome; it is the plaza's
// nightly care, and round 219 made the water show it. So the reply reads one
// flag, the same wicksTrimmed the lamps' own glow reads, and says what the
// basin actually shows: the fixed line until the wicks are trimmed, and the
// reflection line after. It never mentions the lane.
const FOUNTAIN_REPLY = 'The fountain was here before the lanterns, and the lanterns before me. I keep the peace between them.';
const FOUNTAIN_TRIMMED_REPLY = 'The fountain was here before the lanterns, and the lanterns before me. Since you trimmed the wicks, the four lamps float in its water all night, burning steady.';
// Round 288: the one thing that moves this answer besides the wicks. A coin
// tossed into the basin in round 287 stays there, so the keeper speaks of it
// the morning it lies there -- the trimmed wicks stay her line, and the coin
// is only ever the coin.
const FOUNTAIN_WISHED_REPLY = 'The fountain was here before the lanterns, and the lanterns before me. There is a brass coin in its water now. I saw it settle.';

// Pip's note answer, reading the pipnote chore row. Nothing is claimed read or
// laughed at until Mara has actually been handed it: the carried and delivered
// steps are the walk, and the done step is the laugh.
const NOTE_NONE_REPLY = 'Pip’s notes do not reach me. Pip runs messages for half the plaza and trusts me with none of them.';
const NOTE_CARRIED_REPLY = 'A folded note for me? Then hand it over, child. I do not bite, and I have had letters from stranger runners.';
const NOTE_DELIVERED_REPLY = 'I have read Pip’s note twice and I am still smiling. Tell Pip it arrived exactly as written.';
const NOTE_DONE_REPLY = 'Pip’s note made me laugh, and Pip will be insufferable about it for a week. Two coins well spent, if Pip asked you.';

/** Mara's note reply: Pip's letter, read from the pipnote row. */
function noteReply(state) {
  const status = safeQuestStatus(state, 'pipnote');
  if (status === 'started' || status === 'note_carried') return NOTE_CARRIED_REPLY;
  if (status === 'delivered') return NOTE_DELIVERED_REPLY;
  if (status === 'done') return NOTE_DONE_REPLY;
  return NOTE_NONE_REPLY;
}

/** True when the plaza's wicks are trimmed tonight; hostile state reads as no. */
function wicksTrimmed(state) {
  try {
    return isObject(state) && isObject(state.flags) && state.flags.wicksTrimmed === true;
  } catch {
    // A hostile flags table cannot claim a trimmed wick.
    return false;
  }
}

/** Mara's fountain reply: the fixed line, the trimmed reflection, or the wished coin. */
function fountainReply(state) {
  if (wicksTrimmed(state)) return FOUNTAIN_TRIMMED_REPLY;
  try {
    if (state?.flags?.fountainWish === true) return FOUNTAIN_WISHED_REPLY;
  } catch (e) {
    // A hostile flags table cannot claim a tossed coin.
  }
  return FOUNTAIN_REPLY;
}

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
 * Whether the pack holds an item, re-derived without importing hasItem: the
 * real shape is state.inventory, but saves from older or hand-edited builds may
 * say state.items or state.pack. Each witness is read behind its own guard, and
 * the quest status is never a witness -- only the pack is.
 */
function holdsItem(state, itemId) {
  for (const key of ['inventory', 'items', 'pack']) {
    try {
      if (isObject(state) && Array.isArray(state[key]) && state[key].includes(itemId)) return true;
    } catch {
      // A hostile pack table is just a pack without the item.
    }
  }
  return false;
}

/**
 * The idle topic Mara remembers from last time, or null. Read through guards so
 * a malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.mara)) return null;
    const topic = state.memory.mara.lastTopic;
    // `topic in TOPIC_LABELS` would also accept inherited keys ('constructor',
    // 'toString', '__proto__'), and then the recall template would read an
    // undefined X. Only an own key is a real remembered topic.
    return typeof topic === 'string' && Object.hasOwn(TOPIC_LABELS, topic) ? topic : null;
  } catch {
    return null;
  }
}

/** Whether the player has talked to Mara before, treating a bad memory as no. */
function hasTalked(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.mara)) return false;
    const talks = state.memory.mara.talks;
    return Number.isFinite(talks) && talks > 0;
  } catch {
    return false;
  }
}

/**
 * A single random draw in [0, 1) from the caller's seeded rng. A missing or
 * throwing rng yields 0.5, which is deterministic, never out of range, and picks
 * the middle variant; a non-finite draw does the same. The module does not own
 * the generator -- the caller seeds it -- so this is the only place randomness
 * is touched.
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

/** Picks a bank entry from one draw, clamped so a bad draw cannot index out. */
function pick(bank, rng) {
  const index = Math.floor(roll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

/** One idle choice: the memory key and Mara's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/** The lantern answer, reading the lantern quest. */
function lanternsReply(state) {
  const status = safeQuestStatus(state, 'lanterns');
  if (status === 'done') return LANTERNS_LIT_REPLY;
  if (status === 'started' || status === 'oil_bought') return LANTERNS_OIL_REPLY;
  return LANTERNS_GUTTER_REPLY;
}

/**
 * The arrears answer. The quest row collapses to 'done' once Wren closes the
 * loop, so the paid/forgiven distinction is read from state.outcomes.arrears,
 * written by deliverArrears before the collapse. An unknown outcome says only
 * that the matter is settled.
 */
function arrearsReply(state) {
  const status = safeQuestStatus(state, 'arrears');
  if (status === 'started') return 'The pouch is the lane’s money. I will take it when you have it.';
  if (status === 'delivered') return 'Give Wren my mark. The rest is her book.';
  let outcome = null;
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.arrears === 'string') {
      outcome = state.outcomes.arrears;
    }
  } catch {
    // A malformed outcomes table reads as unsettled-unknown.
  }
  if (status === 'done') {
    if (outcome === 'pay') return ARREARS_PAID_LINES[0];
    if (outcome === 'forgive') return ARREARS_FORGIVEN_LINES[0];
    return ARREARS_SETTLED_LINES[0];
  }
  return 'No arrears from the lane this quarter. The books are quiet.';
}

/** The wick round answer, reading how far the round has got. */
function wicksReply(state) {
  const status = safeQuestStatus(state, 'wicks');
  if (status === 'started') return WICKS_STARTED_REPLY;
  if (status === 'trimmed') return WICKS_TRIMMED_REPLY;
  if (status === 'done') return WICKS_DONE_REPLY;
  return WICKS_NONE_REPLY;
}

/**
 * The opening line for the oil-carried node: the player holds Oswin's flask
 * and has not handed it over yet. One rng draw picks a variant; a familiar
 * face gets the back-again bank (memory.mara.talks > 0, the rule the old
 * hand-built line used), everyone else the first-visit bank. Total: a junk
 * state reads as a first visit rather than throwing, like the rest of the
 * module's guards.
 */
export function maraOilOpening(state, rng) {
  return pick(hasTalked(state) ? OIL_BACK_LINES : OIL_FIRST_LINES, rng);
}

/**
 * Builds Mara's idle node for the current world. Returns `{ changed, node }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 *
 * The opening rules are ordered and the first match wins: her promise in the
 * pack, then the lane's arrears settled (paid or forgiven, from the recorded
 * outcome), then the lanterns burning steady, then a remembered topic that no
 * live fact already covers, then the generic or back-again line. One rng draw
 * picks the opening variant, so the draw order the tests pin is fixed.
 */
export function maraIdle(state, rng, phase) {
  const usable = isObject(state);

  // One ordered chain, first match wins. Because every live fact is its own
  // branch, a recall can only ever fire when no live fact outranks it -- the
  // suppression is structural and needs no extra topic comparison.
  let opening;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = GENERIC_LINES[0];
  } else if (holdsItem(state, 'keeper_promise')) {
    // Her promise in the pack outranks everything: it is the token she gave
    // you and it is still being carried.
    opening = pick(PROMISE_LINES, rng);
  } else if (safeQuestStatus(state, 'arrears') === 'done') {
    const outcome = readArrearsOutcome(state);
    opening = pick(
      outcome === 'pay' ? ARREARS_PAID_LINES : outcome === 'forgive' ? ARREARS_FORGIVEN_LINES : ARREARS_SETTLED_LINES,
      rng
    );
  } else if (safeQuestStatus(state, 'lanterns') === 'done') {
    opening = pick(LIT_LINES, rng);
  } else {
    const recalled = lastIdleTopic(state);
    if (recalled) {
      opening = `You asked about ${TOPIC_LABELS[recalled]} last time.`;
    } else if (lanternsAlight(phase)) {
      // The dusk light is the plaza's one nightly event. When the phase says
      // the lanterns are lit and no live fact and no recall has won the
      // opening, Mara remarks on the light instead of the generic line.
      opening = lanternOpening(state, phase, rng);
    } else {
      opening = pick(hasTalked(state) ? BACK_LINES : GENERIC_LINES, rng);
    }
  }

  return {
    changed: usable,
    node: {
      speaker: MARA,
      text: opening,
      choices: [
        choice('The lanterns', 'lanterns', lanternsReply(state)),
        choice('The arrears', 'arrears', arrearsReply(state)),
        choice('The wicks', 'wicks', wicksReply(state)),
        choice('The fountain', 'fountain', fountainReply(state)),
        choice('Pip’s note', 'note', noteReply(state))
      ]
    }
  };
}

/** The recorded arrears branch ('pay' | 'forgive') or null, read defensively. */
function readArrearsOutcome(state) {
  try {
    if (isObject(state) && isObject(state.outcomes) && typeof state.outcomes.arrears === 'string') {
      const outcome = state.outcomes.arrears;
      return outcome === 'pay' || outcome === 'forgive' ? outcome : null;
    }
  } catch {
    // A malformed outcomes table records no branch.
  }
  return null;
}

// --- Round 279: Mara's reply banks ------------------------------------------
// The hand-built reply literals that sat in dialogue.js live here now so the
// unit suite can hold them to a contract. Each bank's first entry is the
// original line verbatim; the second is a small alternate with the same facts.
// The wick templates take the window phrase from wickwindow.js so the phrase
// is never duplicated for the banks to drift from.

const MARA_ARREARS_POUCH_OPENING_LINES = [
  'Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late and carried by a stranger. Did Wren send you?”',
  'Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late, and carried up here by a stranger. Did Wren send you?”'
];
const MARA_ARREARS_PAID_REPLY_LINES = [
  'She counts it twice, then signs her mark on the slip and presses it into your hand. “Then we are square, and the books will say so. Take this back to her.”',
  'She counts it twice, then signs her mark on the slip and presses it into your hand. “Then we are square, and the books will say so. Carry this back to her.”'
];
const MARA_ARREARS_FORGIVEN_REPLY_LINES = [
  'Mara is quiet for a while. “Then I will write it off, and the Watch can ask me why the lanterns are short this quarter.” She hands you a folded note. “Give her this. She will not like it.”',
  'Mara is quiet for a while. “Then I will write it off, and the Watch can ask me why the lanterns are short this quarter.” She hands you a folded note. “Give her this. She will like it even less.”'
];
const MARA_MARK_LOST_OPENING_LINES = [
  'Mara looks at your empty hands. “You have lost my mark. Very well. I will write it out again — do not lose this one.”',
  'Mara looks at your empty hands. “You have lost my mark. Very well. I will write it out once more — do not lose this one.”'
];
const MARA_MARK_NOTE_OPENING_LINES = [
  '“Give Wren the note. She will argue. Let her.”',
  '“Give Wren the note. She will argue. Let her say her piece.”'
];
const MARA_MARK_RECEIPT_OPENING_LINES = [
  '“Take my mark back to Wren. She will want it in her own hand, not my word.”',
  '“Take my mark back to Wren. She will want it in her own hand, not my word for it.”'
];
const MARA_FRESH_MARK_REPLY_LINES = [
  'She presses it into your hand and closes her fingers around it. “North. Past the gate.”',
  'She presses it into your hand and closes her fingers around it. “North with you. Past the gate.”'
];
const MARA_PIP_NOTE_OPENING_LINES = [
  'Mara squints at the paper. “In the middle of the day? Pip said it was for me. Let me see it.” She unfolds it and reads it twice, and is still smiling when she folds it back.',
  'Mara squints at the paper. “In the middle of the day? Pip said it was for me. Let me see it.” She unfolds it and reads it twice, and is still smiling when she folds it away.'
];
const MARA_PIP_NOTE_REPLY_LINES = [
  'She tucks the note into her sleeve. “Tell Pip their message arrived exactly as written, and a day early, which Pip will be insufferable about. Two coins for the walk.”',
  'She tucks the note into her sleeve. “Tell Pip their message arrived exactly as written, and a day early, which Pip will be insufferable about. Two coins for your trouble.”'
];
const MARA_OIL_REPLY_LINES = [
  'Mara holds the flask up to the lamplight and smiles for the first time. “The plaza will be bright tonight. Take this — and my word.”',
  'Mara holds the flask up to the lamplight and smiles for the first time. “The plaza will be bright tonight. Take this — and my word on it.”'
];
const MARA_PROMISE_REPLY_LINES = [
  'Mara nods once. “A word given is a word kept. Take this, and the plaza remembers.”',
  'Mara nods once. “A word given is a word kept. Take this, and the plaza will remember.”'
];
const MARA_WICKS_DONE_REPLY_LINES = [
  '“Good. The square burns steady, and I will not have to check it twice.”',
  '“Good. The square burns steady, and I will not need to check it twice.”'
];
const MARA_WHO_KEEPS_REPLY_LINES = [
  'I do. Twenty years of trimming wicks. My hands know the work better than my eyes do.',
  'I do. Twenty years of trimming wicks. My hands know the work better than my eyes do now.'
];
const MARA_LANTERNS_STARTED_OPENING_LINES = [
  'Oswin sells the only good oil in the plaza. Go on — before the wick gives out.',
  'Oswin sells the only good oil in the plaza. Go on — go to him before the wick gives out.'
];
const MARA_WHERE_OSWIN_REPLY_LINES = [
  'East side, past the fountain. You cannot miss the red awning.',
  'East side, past the fountain. You will see the red awning from the square.'
];
const MARA_LANTERNS_HOOK_REPLY_LINES = [
  'The north one has been guttering for three nights. One flask of good oil would hold it until the weather turns.',
  'The north one has been guttering for three nights. One flask of good oil would hold it until the weather changes.'
];
const MARA_WHY_NOBODY_REPLY_LINES = [
  'I noticed. I have been carrying the whole plaza’s light on my own shoulders.',
  'I noticed. I have been carrying the whole plaza’s light on my own back.'
];
const MARA_WHO_ARE_YOU_REPLY_LINES = [
  'Mara. Keeper of this plaza: the lanterns, the fountain, and the peace between them.',
  'Mara. Keeper of this plaza: its lanterns, its fountain, and the peace between them.'
];

/** Opening on the lane's arrears pouch before it is handed over. */
export function maraArrearsPouchOpening(rng) {
  return pick(MARA_ARREARS_POUCH_OPENING_LINES, rng);
}/** Mara's reply when the lane pays in full. */
export function maraArrearsPaidReply(rng) {
  return pick(MARA_ARREARS_PAID_REPLY_LINES, rng);
}/** Mara's reply when the lane is forgiven. */
export function maraArrearsForgivenReply(rng) {
  return pick(MARA_ARREARS_FORGIVEN_REPLY_LINES, rng);
}/** Opening when the player has lost Mara's mark. */
export function maraMarkLostOpening(rng) {
  return pick(MARA_MARK_LOST_OPENING_LINES, rng);
}/** Opening while walking the forgiven note back. */
export function maraMarkNoteOpening(rng) {
  return pick(MARA_MARK_NOTE_OPENING_LINES, rng);
}/** Opening while walking the paid receipt back. */
export function maraMarkReceiptOpening(rng) {
  return pick(MARA_MARK_RECEIPT_OPENING_LINES, rng);
}/** Reply when Mara writes out a fresh mark. */
export function maraFreshMarkReply(rng) {
  return pick(MARA_FRESH_MARK_REPLY_LINES, rng);
}/** Opening while carrying Pip's note. */
export function maraPipNoteOpening(rng) {
  return pick(MARA_PIP_NOTE_OPENING_LINES, rng);
}/** Mara's reply when Pip's note is handed over. */
export function maraPipNoteReply(rng) {
  return pick(MARA_PIP_NOTE_REPLY_LINES, rng);
}/** Mara's reply when the lantern oil is handed over. */
export function maraOilReply(rng) {
  return pick(MARA_OIL_REPLY_LINES, rng);
}/** Mara's reply when her promise is called in. */
export function maraPromiseReply(rng) {
  return pick(MARA_PROMISE_REPLY_LINES, rng);
}/** Mara's reply when the wick round is accepted. */
export function maraWicksDoneReply(rng) {
  return pick(MARA_WICKS_DONE_REPLY_LINES, rng);
}/** Answer to “Who keeps the lanterns usually?” */
export function maraWhoKeepsReply(rng) {
  return pick(MARA_WHO_KEEPS_REPLY_LINES, rng);
}/** Opening while the lantern oil errand is started. */
export function maraLanternsStartedOpening(rng) {
  return pick(MARA_LANTERNS_STARTED_OPENING_LINES, rng);
}/** Answer to “Where is Oswin's stall?” */
export function maraWhereOswinReply(rng) {
  return pick(MARA_WHERE_OSWIN_REPLY_LINES, rng);
}/** The lantern errand hook on the fresh node. */
export function maraLanternsHookReply(rng) {
  return pick(MARA_LANTERNS_HOOK_REPLY_LINES, rng);
}/** Answer to “Four nights of guttering and nobody noticed?” */
export function maraWhyNobodyReply(rng) {
  return pick(MARA_WHY_NOBODY_REPLY_LINES, rng);
}/** Answer to “Who are you?” */
export function maraWhoAreYouReply(rng) {
  return pick(MARA_WHO_ARE_YOU_REPLY_LINES, rng);
}
/** The wick-round start reply: the window phrase is interpolated, as before. */
export function maraWicksStartReply(rng) {
  return pick([
    `“The plaza lanterns want trimming ${WICK_WINDOW_PHRASE}. Walk the wick round, check every flame, and come back to me. Two coins, and the Keepers remember.”`,
    `“The plaza lanterns want trimming ${WICK_WINDOW_PHRASE}. Walk the wick round, check every flame, then come back to me. Two coins, and the Keepers remember it.”`
  ], rng);
}

/** The wick-round reminder while it is started. */
export function maraWicksStartedReply(rng) {
  return pick([
    `Trim them ${WICK_WINDOW_PHRASE}, when the lanterns are lit. Come back when you have checked every one.`,
    `Trim them ${WICK_WINDOW_PHRASE}, when the lanterns are lit. Come back once you have checked every one.`
  ], rng);
}

/** The wick-round refusal when it is not yet walked. */
export function maraWicksNotYetReply(rng) {
  return pick([
    `“Not yet. Trim the lanterns ${WICK_WINDOW_PHRASE} first.”`,
    `“Not yet. Trim the lanterns ${WICK_WINDOW_PHRASE} first, then come back.”`
  ], rng);
}

/** Mara's answer about Oswin, reading whether the player owes him. */
export function maraAskOswinReply(owe, rng) {
  return pick(owe
    ? ['Oswin tells me you owe him. Settle it when you can — he remembers every debt.',
       'Oswin tells me you owe him. Settle it when you can — he keeps every debt in his book.']
    : ['Oswin is honest enough, for a trader. He just never lets a favour go.',
       'Oswin is honest enough, for a trader. He just never lets a favour go unremembered.'], rng);
}
