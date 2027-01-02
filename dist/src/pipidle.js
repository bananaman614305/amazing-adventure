// Pip's idle small talk, kept as pure data.
//
// Why this exists: the round-188 survey left Pip the thinnest NPC in the plaza.
// After Wren's round-188 idle block, Pip's dialogue is the one that reads least
// of the world back to the player: it only consults Pip's own quest and
// `memory.pip.talks`/`opinion`, and Pip hands over the pip_ribbon keepsake that
// no line of dialogue ever mentions again. This module gives Pip the same
// small-talk block the rest of the cast has, in the one place it can be tested
// without a browser. It knows Pip's lines and nothing else: no Three.js, no DOM,
// no clock, no Math.random. `dialogue.js` decides when to offer
// the node, and `applyChoice` remains the only code that writes NPC memory --
// this module only labels each choice with the topic that should be remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic. Round 187
// made the game stop claiming spent rewards were still held, and idle chatter
// obeys the same rule: a ribbon Pip can see in your pack is remarked on, and a
// ribbon already spent or given away is not claimed. The live checks are narrow
// and ordered -- the ribbon in the pack outranks the lanterns having been
// watched, which outranks the gate standing open -- because a child would notice
// the thing you are carrying before the thing that happened last week. The other
// two subjects (the wall, the gate) are choices rather than openings, since a
// player can ask about them from any state; their replies are what read the live
// facts.
//
// If no live fact outranks the generic line, and Pip remembers the idle topic the
// player asked about last (`memory.pip.lastTopic`), the opening is the recall
// line instead. The recall is suppressed when the live opening is already about
// that topic, so Pip never says the same thing twice in one breath. This is the
// memory read the survey found missing; the topic travels through the same
// single `remember` site as the rest of the cast.
//
// Everything is total. Dialogue runs on the frame the player clicks, so a
// hand-edited save with a malformed quest table, a missing perks object or a null
// state must still produce a node rather than throw and wedge the conversation.
// Every field is read defensively and every guard falls back to a plain,
// deterministic line. A null rng is not an error either: it just picks the first
// variant, so a caller without a seed still gets a stable answer.
//
// The node is plain data, not a closure tree. The local `node(...)` helper in
// dialogue.js is not exported, and embedding per-choice `do`/`next` functions
// would make two identical runs compare unequal (separately created functions
// are never `deepEqual`), which is exactly the determinism the tests pin. So the
// node carries `{ speaker, text, choices }` where each choice is
// `{ label, topic, reply }`; dialogue.js wraps those into dialogue choices. That
// keeps this module free of dialogue.js imports so it can be imported back into
// dialogue.js when the idle block is wired in, with no import cycle to untangle.
// The one import, duskidle.js, owns the phase-aware beat shared by all seven
// idle modules -- one event, one observation, seven NPCs.

import { lanternsAlight, lanternOpening } from './duskidle.js';

const PIP = 'Pip';

// The ribbon is the keepsake Pip gives away when the lanterns have been watched.
// Seeing it in the pack is the strongest thing Pip could notice, so it outranks
// every other opening.
const RIBBON_LINES = [
  'My ribbon! You still have it. I can see the green of it from here, which means you kept your word and I was right to give it.',
  'You kept my ribbon. Most people lose things. I notice when they do not, and I am very pleased about this one.'
];

// Cheer done means the player stood on the wall and told Pip what the lanterns
// looked like. Pip has been waiting to hear it and will not let it go.
const WATCHED_LINES = [
  'You went up and looked. I knew the lanterns were real — I just needed somebody else to see it too.',
  'I have been telling everyone what you said about the wall. They think I made it up, so you may have to tell them again.'
];

// The gate opening is the last live fact: once Halden has his key back the gate
// stands open, and that is worth remarking on to anyone who will listen.
const GATE_LINES = [
  'The gate is open now. Halden says that is because of you, though he says it in his very serious voice.',
  'You can walk straight out through the gate and nobody stops you. I tried it once. Nobody stops me now either, which is less exciting than I hoped.'
];

const DEFAULT_LINES = [
  'I run messages, mostly. Nobody tells me the important ones, but I hear them anyway.',
  'Have you seen the lanterns at dusk? That is the whole reason to live here.',
  'I notice things. Nobody asks me about them, so I have got very good at noticing quietly.'
];

// A player Pip has already met gets a different generic line, the way a child
// greets someone they know. This keeps the fresh-conversation greeting from
// being repeated word for word on every return visit, and it gives the recall
// below something to outrank when no live fact does. It is a default, not a
// live opening: it sets no `liveTopic`, so a remembered subject still wins.
const BACK_LINES = [
  'Back again! You never come when there is anything to see.',
  'You again. Good. I have been collecting things to tell you and nobody else would listen.',
  'I knew you would come back. People always come back to the lanterns, and I am usually standing here when they do.'
];

// What Pip says when you come back to the one idle question you asked last. This
// is the memory read the survey found missing. The recall is keyed off
// `memory.pip.lastTopic`, which applyChoice writes when an idle choice is taken,
// and it is suppressed when the live opening is already about the same topic, so
// Pip never repeats a subject in one breath.
const RECALL = {
  ribbon: 'You asked about my ribbon. It is still yours — I gave it to you and I do not take things back.',
  wall: 'You asked what I see from the wall. All four lanterns, when they light. I still count them, every dusk.',
  gate: 'You asked what is beyond the gate. The lane, and more lane, and Oswin’s cart coming back late with his lamp still lit.',
  trader: 'You asked whether Oswin pays me. He pays in coppers and in news, and the news is worth more than the coppers.',
  aroundHere: 'You asked what I do around here. Messages between the fountain and the stall, and watching. I am very good at watching.',
  // The note errand is Pip's own errand — they asked for the errand, so its
  // reminder has to sound like them and not like another favour you owe Mara.
  'pip_note_carried': 'You asked about the note for Mara. It is still in your hands, folded square. Do not open it — that part is not for you.',
  'pip_note_delivered': 'You asked about the note for Mara. It reached her by the fountain, and she smiled reading it. Tell Pip exactly how she took it.',
  'pip_note_done': 'You asked about the note for Mara. It made her laugh, which means Pip is insufferable, which means the plan worked exactly.'
};

// The wall answer is the one that reads two facts at once: whether the player
// watched the lanterns from the north wall, and whether the lane has ever been
// lit. A child who watches from the stair sees a different plaza from one who has
// been up on the wall, so all four combinations get their own line rather than a
// single flag check.
const WALL_SEEN_LIT_REPLY = 'All four, and the lane kept its light. You saw the best of it: the wall, the lanterns, and a lane still burning after.';
const WALL_SEEN_DARK_REPLY = 'The four lanterns, gold across the plaza. The lane below stayed dark that night, which I do not tell people.';
const WALL_UNSEEN_LIT_REPLY = 'The lane is burning and the wall is quiet. I watch the wicks from the stair and pretend I am allowed up there.';
const WALL_UNSEEN_DARK_REPLY = 'Dark roofs and a dark lane. From the wall you can see the whole plaza waiting to be lit.';

const GATE_OPEN_REPLY = 'Open. You can walk out and back and nobody asks why. Halden pretends he is still guarding it, which is funny.';
// The gate answer follows the key errand the way Halden's own does, because a
// fixed "will not say where" line is a lie the moment Halden has told the player
// where he dropped it (started) or the key is off the grass (found). Only the
// fresh gate is described as locked with the key unspoken for: Pip repeats what
// Halden says before the errand begins, never claims where the key is.
const GATE_LOCKED_REPLY = 'A locked gate and a very serious guard. Halden says the key is somewhere and will not say where.';
const GATE_STARTED_REPLY = 'Still locked. Halden dropped the key this morning, south-east by the crates — he says so himself, and then pretends he did not. Look there before you ask him again.';
const GATE_FOUND_REPLY = 'Still locked for now. The key is off the grass by the east wall; get it back to Halden at his post and he will stop watching the crates.';

// The stairs answer reads the same two live facts the around-here reply reads:
// whether the player watched the lanterns from the wall (the cheer quest) and
// whether the gate stands open (the key quest). A player who never went up is
// still a child on those stairs, so they get Halden's rule; a player who
// stood at the top gets the acknowledgement, and the open gate adds they can
// go again whenever they like.
const STAIR_RULE_REPLY = 'The stairs to the north wall are not for children. Halden says so, and Halden is very serious.';
const STAIR_GONE_REPLY = 'The stairs to the north wall are for people who have been up them once. You have. Halden knows, and he says nothing — that is his way of smiling.';
const STAIR_GONE_GATE_REPLY = 'You already went up once and the sky turned and the gate stands open behind you. The stairs are yours to walk whenever you like, and Halden says nothing at all.';

/**
 * Pip's "why not go up and look" answer: the north-wall stairs as Pip sees
 * them. Exported so the done node in dialogue.js can offer the same state
 * read instead of a fixed line that denies the climb the node itself
 * celebrated. Mirrors aroundHereReply's two-fact read.
 */
export function whyNotGoUpReply(state) {
  const seen = questIsDone(state, 'cheer');
  const open = questIsDone(state, 'key');
  if (seen && open) return STAIR_GONE_GATE_REPLY;
  if (seen) return STAIR_GONE_REPLY;
  return STAIR_RULE_REPLY;
}

// The trader answer reads both halves of Oswin's ledger: the debt the player owes
// him and the favour he owes the player. They can be true together, so the four
// combinations are spelled out.
const TRADER_BOTH_REPLY = 'He owes you and you owe him. Oswin calls that a balanced ledger, and he is the only one who does.';
const TRADER_DEBT_REPLY = 'He pays me in coppers when he remembers, and he does not remember often. He is holding a promise of yours, so ask him nicely.';
const TRADER_FAVOUR_REPLY = 'He pays me in coppers, and lately in complaints about a favour he owes. You would know about that.';
const TRADER_NEITHER_REPLY = 'He pays in coppers, and in news. The news is usually about who owes him, so keep your name out of his book.';

// The ribbon answer has to be honest about possession: holding the keepsake is a
// different conversation from having given it away or lost it.
const RIBBON_HELD_REPLY = 'You have it on you now. I can see the green. That means you kept your word about the lanterns, and I was right to give it.';
const RIBBON_SPENT_REPLY = 'I gave it away once and I would give it again. A ribbon is no use sitting in a drawer — did you keep it, or did you lose it?';

// What Pip actually does around the plaza: runs messages between the fountain
// and the stall, hangs near the lanterns, watches the gate. This topic exists
// because dialogue.js had a dead "What do you do around here?" hook that read no
// state at all -- a fixed line claiming Pip "notices things nobody asks about",
// which the round-189 survey flagged as unused. A fixed answer would also be a
// lie the moment it described a gate that is locked or lanterns nobody has
// watched, so the reply reads the two live facts Pip keeps score of: whether the
// player watched the lanterns with Pip (the cheer quest) and whether the gate
// stands open (the key quest). All four combinations get their own line, the
// same way wallReply reads cheer and laneEverLit together.
const AROUND_HERE_SEEN_OPEN_REPLY = 'I run messages between the fountain and the stall, and I watch the gate, which stands open because of you. And I watch the lanterns with you — you went up and saw them, so they are real and nobody can say I made them up.';
const AROUND_HERE_SEEN_LOCKED_REPLY = 'I run messages between the fountain and the stall, and I watch the lanterns from the stair. You went up and saw them, which means they are real; the gate is still locked, but Halden is very serious about that and I am very good at watching.';
const AROUND_HERE_UNSEEN_OPEN_REPLY = 'I run messages between the fountain and the stall, and I watch the gate, which stands open now — you can walk straight out, and so can I, though I try not to make a game of it. The lanterns still wait for somebody to watch them properly.';
const AROUND_HERE_UNSEEN_LOCKED_REPLY = 'I run messages between the fountain and the stall, and nobody tells me the important ones, but I hear them anyway. I also watch the gate and the lanterns, which is most of my day.';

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

/** Whether the player has talked to Pip before, treating a bad memory as no. */
function hasTalked(state) {
  if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.pip)) return false;
  const talks = state.memory.pip.talks;
  return Number.isFinite(talks) && talks > 0;
}

/** Whether a quest is done, treating any malformed table as not-done. */
function questIsDone(state, questId) {
  try {
    return isObject(state) && isObject(state.quests) && state.quests[questId] === 'done';
  } catch {
    // A hostile quests table reads as no quest at all.
  }
  return false;
}

/**
 * The idle topic Pip remembers from last time, or null. Read through guards so a
 * malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.pip)) return null;
  const topic = state.memory.pip.lastTopic;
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

/** One idle choice: the memory key and Pip's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/** The wall answer, reading both whether the lanterns were watched and the lane flag. */
function wallReply(state) {
  const seen = questIsDone(state, 'cheer');
  const lit = flagOn(state, 'laneEverLit');
  if (seen && lit) return WALL_SEEN_LIT_REPLY;
  if (seen) return WALL_SEEN_DARK_REPLY;
  if (lit) return WALL_UNSEEN_LIT_REPLY;
  return WALL_UNSEEN_DARK_REPLY;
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

/** The gate answer, reading where the key errand stands: fresh, started, found or done. */
function gateReply(state) {
  const status = safeKeyStatus(state);
  if (status === 'started') return GATE_STARTED_REPLY;
  if (status === 'found') return GATE_FOUND_REPLY;
  if (status === 'done') return GATE_OPEN_REPLY;
  return GATE_LOCKED_REPLY;
}

/** The trader answer, reading both halves of Oswin's ledger. */
function traderReply(state) {
  const debt = holdsPerk(state, 'oswin_debt');
  const favour = holdsPerk(state, 'oswin_favour');
  if (debt && favour) return TRADER_BOTH_REPLY;
  if (debt) return TRADER_DEBT_REPLY;
  if (favour) return TRADER_FAVOUR_REPLY;
  return TRADER_NEITHER_REPLY;
}

/** The ribbon answer, reading whether the keepsake is still in the pack. */
function ribbonReply(state) {
  return holdsItem(state, 'pip_ribbon') ? RIBBON_HELD_REPLY : RIBBON_SPENT_REPLY;
}

/**
 * The "what do you do around here" answer, reading two live facts in combination:
 * whether the player watched the lanterns with Pip (the cheer quest) and whether
 * the gate stands open (the key quest). Mirrors wallReply, which reads
 * `cheer`+`laneEverLit` the same way, and it is honest by construction: a
 * watched lantern is never claimed for a player who has not gone up, and an open
 * gate is never claimed while Halden still lacks his key. Malformed state reads
 * as seen:false/locked:false and lands on the plain default line, never a throw
 * and never a NaN or null in the string.
 */
export function aroundHereReply(state) {
  const seen = questIsDone(state, 'cheer');
  const open = questIsDone(state, 'key');
  if (seen && open) return AROUND_HERE_SEEN_OPEN_REPLY;
  if (seen) return AROUND_HERE_SEEN_LOCKED_REPLY;
  if (open) return AROUND_HERE_UNSEEN_OPEN_REPLY;
  return AROUND_HERE_UNSEEN_LOCKED_REPLY;
}

/**
 * Builds Pip's idle node for the current world. Returns `{ node, changed }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 */
export function pipIdle(state, rng, phase) {
  const usable = isObject(state);

  // The live opening is the primary hint of what Pip notices now. The topic
  // whose live state produced it, if any, is tracked so the recall line below can
  // avoid repeating it.
  let opening;
  let liveTopic = null;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = DEFAULT_LINES[0];
  } else if (holdsItem(state, 'pip_ribbon')) {
    opening = pick(RIBBON_LINES, rng);
    liveTopic = 'ribbon';
  } else if (questIsDone(state, 'cheer')) {
    opening = pick(WATCHED_LINES, rng);
    liveTopic = 'wall';
  } else if (questIsDone(state, 'key')) {
    opening = pick(GATE_LINES, rng);
    liveTopic = 'gate';
  } else if (hasTalked(state)) {
    // Talking to Pip writes `memory.pip.talks`, so this is precisely "a player
    // Pip has met before". It comes last among live facts because the ribbon and
    // the two finished quests are things Pip would notice before merely
    // recognising a face.
    opening = pick(BACK_LINES, rng);
  } else {
    opening = pick(DEFAULT_LINES, rng);
  }

  // If Pip remembers what the player last asked about, and the live opening is
  // not already about it, open on the recall instead of the generic line. This is
  // the one place Pip reads a remembered field, closing the survey's gap.
  const recalled = usable ? lastIdleTopic(state) : null;
  if (recalled && recalled !== liveTopic) {
    opening = RECALL[recalled];
  }

  // The dusk light is the plaza's one nightly event. When the phase says the
  // lanterns are lit and no live fact and no recall has won the opening, Pip
  // remarks on the light instead of the generic line. It is not a memory
  // topic: the recall can repeat it honestly, and it sets no liveTopic.
  const liveFired = liveTopic !== null || hasTalked(state);
  if (usable && !liveFired && !recalled && lanternsAlight(phase)) {
    opening = lanternOpening(state, phase, rng);
  }

  return {
    changed: usable,
    node: {
      speaker: PIP,
      text: opening,
      choices: [
        choice('Do you still have my ribbon?', 'ribbon', ribbonReply(state)),
        choice('What do you see from the wall?', 'wall', wallReply(state)),
        choice('What is beyond the gate?', 'gate', gateReply(state)),
        choice('Does Oswin ever pay you for messages?', 'trader', traderReply(state)),
        choice('What do you do around here?', 'aroundHere', aroundHereReply(state))
      ]
    }
  };
}

// Round 276: Pip's errand-reply wording moves here from dialogue.js for the
// same reason as the round-275 Oswin openings — a literal string could only
// be read through a booted browser. The first variant of each bank is the
// original line verbatim, so the existing dialogue tests (which match /Did
// you see it/, /ribbon/i and the note replies) keep holding; the second is an
// alternate phrasing. Each bank is drawn with the caller's seeded rng.
const WATCHED_OPENING_LINES = [
  'Well? Did you see it? Did you stand on the wall when they lit?',
  'Well? Did you see it? Were you up on the wall when they lit?'
];
const RIBBON_GIVEN_LINES = [
  'I knew it. Nobody ever goes and looks. Here — take my ribbon. It is the only thing I have that is worth anything.',
  'I knew it. Nobody ever goes and looks. Here — take my ribbon. It is the only thing I have worth anything.'
];
const NOTE_CARRIED_LINES = [
  'A note. For Mara, by the fountain. Folded square, round handwriting, very important. Take it south and hand it over — and come back and tell me exactly how she took it.',
  'A note, for Mara by the fountain. Folded square, round handwriting, very important. Take it south and hand it over — and come back and tell me exactly how she took it.'
];
const NOTE_REMINDER_LINES = [
  'Folded square, round handwriting, fountain. You cannot miss her, and do not open it — that part is not for you.',
  'Folded square, round handwriting, by the fountain. You cannot miss her, and do not open it — that part is not for you.'
];
const NOTE_DONE_LINES = [
  'I KNEW it. She laughed, did she? Read it twice? A day early, perfectly on time. Pip’s secrets are safe and Mara is insufferable, and both of those are exactly as planned.',
  'I KNEW it. She laughed, did she? Read it twice, a day early and perfectly on time? Pip’s secrets are safe and Mara is insufferable, and both of those are exactly as planned.'
];
const WHO_LIGHTS_LINES = [
  'Mara. Every evening, exact as a bell. She will not let anyone else touch the wicks.',
  'Mara. Every evening, exact as a bell. She will not let anyone else near the wicks.'
];
const STARTED_OPENING_LINES = [
  'You have to be on the wall when the sky turns. Not before, not after.',
  'You have to be on the wall when the sky turns. Not before it, not after.'
];
const WHY_WALL_LINES = [
  'Because from the wall you see all four lanterns light at once. From down here you only see one.',
  'Because from the wall you see all four lanterns light at once. From down here it is only ever one.'
];
const HOOK_LINES = [
  'They all light at once. If you stood on the north wall when the sky turns, you would see it properly. Will you?',
  'They all light at once. If you stood on the north wall when the sky turns, you would see it properly. Would you?'
];
const HOOK_PLEASE_LINES = [
  'It is only a few. Please?',
  'It is only a few stairs. Please?'
];

/** Opening when Pip has watched and is waiting for the player’s word. */
export function pipWatchedOpening(rng) {
  return pick(WATCHED_OPENING_LINES, rng);
}

/** Pip’s handover of the ribbon after the lanterns are seen. */
export function pipRibbonReply(rng) {
  return pick(RIBBON_GIVEN_LINES, rng);
}

/** Pip sets the note errand: the note for Mara. */
export function pipNoteCarriedReply(rng) {
  return pick(NOTE_CARRIED_LINES, rng);
}

/** The reminder while the note is still in the player’s pocket. */
export function pipNoteReminderReply(rng) {
  return pick(NOTE_REMINDER_LINES, rng);
}

/** Pip’s delight once Mara has the note. */
export function pipNoteDoneReply(rng) {
  return pick(NOTE_DONE_LINES, rng);
}

/** Answer to “Who lights them?” */
export function pipWhoLightsReply(rng) {
  return pick(WHO_LIGHTS_LINES, rng);
}

/** Opening while the errand is started but not yet seen. */
export function pipStartedOpening(rng) {
  return pick(STARTED_OPENING_LINES, rng);
}

/** Answer to “Why the wall?” */
export function pipWhyWallReply(rng) {
  return pick(WHY_WALL_LINES, rng);
}

/** The hook that starts the lantern errand. */
export function pipHookReply(rng) {
  return pick(HOOK_LINES, rng);
}

/** The small plea under the hook. */
export function pipHookPleaseReply(rng) {
  return pick(HOOK_PLEASE_LINES, rng);
}
