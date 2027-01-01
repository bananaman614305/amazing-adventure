// Sable the Cartographer's idle small talk, kept as pure data.
//
// Why this exists: rounds 188, 189 and 200 gave Wren, Pip and Halden idle
// small-talk blocks, round 201 gave Mara one and round 202 gave Oswin one, and
// Sable is now the last cast member whose whole node is the fourth-map errand
// plus fixed answers. She is also the character most likely to lie about the
// world if her chatter guessed: the fourth map is the game's longest errand,
// and its state moves four times — offered, started, drawn, paid — before it
// settles. This module gives her the block in the one place it can be tested
// without a browser. It knows Sable's lines and nothing else: no Three.js, no
// DOM, no clock, no Math.random. `dialogue.js` decides when to
// offer the node, and `applyChoice` remains the only code that writes NPC
// memory -- this module only labels each choice with the topic that should be
// remembered.
//
// Two decisions are load-bearing.
//
// The opening line reads live state first, then a remembered topic, in the
// round-188 order. Sable's strongest live fact is the fourth-map errand, and
// which sentence she says depends on exactly where it stands: with every sheet
// in hand she says so plainly; partway through she names the readings still
// owed, joined with the same `and` rule the journal and the recording toast use
// (round 181 pinned that agreement), because the player who came back down
// wants to know what is left and should not have to open the journal; with the errand not yet
// taken but the terrace visited she offers the four sheets; and with the errand
// paid she says the sheet is going well. The flags that say which readings are
// in hand are re-derived defensively from `state.flags` (`mapSeenDay`,
// `mapSeenDusk`, `mapSeenNight`, `mapSeenDawn`), and the quest status from
// `state.quests.maps`, rather than importing `missingReadings` or `mapsStatus`,
// because the module stays free of dialogue.js imports so it can be imported back into
// dialogue.js with no cycle to untangle. The consequence is that this module
// carries its own copy of the sheet order and the flag names; the unit tests
// pin them against fourthmap.js's exports so the two can never drift apart in
// silence.
//
// The second live fact is the terrace itself (`flags.seen_terrace`). Before the
// player has climbed the ramp, Sable explains the terrace and the map in the
// same words her pre-terrace node always used; after the visit, the errand
// sentence carries that knowledge and the terrace fact is not said twice.
// Round 187 made the game stop claiming spent rewards were still held, and idle
// chatter obeys the same rule here: the errand opening is gated strictly on the
// quest row, so a paid errand is never described as owed, and an errand the
// player has not taken is never described as begun.
//
// The recall line is the one place Sable reads memory (memory.sable.lastTopic).
// Like Halden's it is a single template -- "You asked about X the other day." --
// rather than four hand-written recalls, so her four remembered subjects read
// alike and there is one string to keep true. A remembered topic that a live
// fact already speaks to is suppressed, so she never says the same subject
// twice in one breath: the errand outranks a memory (its stage is said live
// whenever the quest row holds one), and a topic that is not one of the four
// keys -- a hand-edited save, or the standing 'maps' choice -- simply reads as
// nothing remembered.
//
// Everything is total. Dialogue runs on the frame the player clicks, so a
// hand-edited save with a malformed quest table, a missing flags object or a
// null state must still produce a node rather than throw and wedge the
// conversation. Every field is read defensively, every read sits behind a
// try/catch, and every guard falls back to a plain, deterministic line. A null
// rng is not an error either: it just picks the first variant, so a caller
// without a seed still gets a stable answer.
//
// The node is plain data, not a closure tree, for the same reason as the other
// idle modules: two identical runs must compare equal under deepEqual, and
// separately created functions never do. So the node carries
// `{ speaker, text, choices }` where each choice is `{ label, topic, reply }`,
// and dialogue.js wraps those into dialogue choices with its idleChoices helper.
// The function returns `{ changed, node }`: `changed` says whether this is a
// real exchange (a usable state object) rather than the hostile-input fallback,
// so the caller knows whether the node is worth remembering.

const SABLE = 'Sable the Cartographer';

import { lanternsAlight, lanternOpening } from './duskidle.js';
import { joinList } from './fourthmap.js';

// The sheet order is fourthmap.js's MAP_PHASES, copied here only because this
// module must stay free of dialogue.js imports. tests/sableidle.test.mjs imports both and pins
// the two lists equal, so a renamed reading fails a test instead of quietly
// printing a reading Sable never draws.
export const SHEET_ORDER = ['day', 'dusk', 'night', 'dawn'];

// One flag per reading, matching fourthmap.js's READING_FLAGS. Pinned by the
// same test. Separate booleans, not a count, so a hand-edited save cannot claim
// an order the player did not actually stand through.
const READING_FLAGS = {
  day: 'mapSeenDay',
  dusk: 'mapSeenDusk',
  night: 'mapSeenNight',
  dawn: 'mapSeenDawn'
};

// Every sheet in hand. The wording matches fourthmap.js's mapsInHandLine ("All
// four readings in hand") without repeating the "bring them to Sable" clause,
// which makes no sense spoken by Sable herself.
const ALL_READINGS_LINES = [
  'You have all four readings. Dawn, day, dusk and night — and you saw the difference. Most people watch this plaza for years and never once look up.',
  'Four sheets in your head, four hours of the same square. Hand them over whenever you are ready and the fourth map is done.'
];

// Partway through the errand. The owed list is named with the same `and` join
// the journal and the recording toast use, because a player who has read one
// should not have to work out whether the other agrees.
const owedReadingLines = (owed) => {
  const joined = listJoin(owed);
  const plural = owed.length === 1 ? '' : 's';
  return [
    `You still owe me the ${joined} reading${plural}. Up on the terrace, at the hour, and stay until you have actually seen it.`,
    `The ${joined} reading${plural} ${owed.length === 1 ? 'is' : 'are'} still missing. I will not draw a map from a guess.`
  ];
};

// The errand is taken and every sheet is drawn but not yet handed in.
const DRAWN_LINES = [
  'You have all four, and you have not handed them over. Come down and tell me what changed between them — the telling is half the drawing.',
  'The four sheets are ready to be drawn from. Bring them to the table and I will close the map.'
];

// The errand is paid. The sheet, not the player, is now the subject, so the
// line stays true forever: finishMaps never resets to 'none'.
const DONE_LINES = [
  'The fourth map is coming out better than the last three. You watched the light change; most people only look at it.',
  'I am inking the last sheet now. Your readings are in the margins, and I am keeping them.'
];

// The errand is offered but not taken: the player has stood on the terrace.
// Deliberately a question rather than an instruction, because the errand is
// genuinely optional and a player who declines must not be nagged at every
// idle visit — the offer itself lives on the node as its own button.
const OFFER_LINES = [
  'You have stood up there and seen the whole ring. There is one more thing I could use: the same plaza at each hour, and what changed between them.',
  'You came down from the terrace with the ring in your head. That is the only place to watch the four hours from. Worth a fourth map? I think so.'
];

// Before the terrace visit. This is the sentence the pre-terrace node has
// always opened with, kept because it is the player's first hint that the ramp
// exists; the idle block replaces a standing question, not the hint.
const TERRACE_LINES = [
  'Mind the ink. This is the fourth map of this plaza I have drawn, and the only one that is right.',
  'You have been busy, but you have not been up the terrace yet. That is where the plaza shows you all four lanterns at once.'
];

// Round 270: before the terrace visit Sable's opening used to be two hand-built
// sentences in dialogue.js — "You have been busy. <note>" once the player had a
// lantern or key errand under way, and the "Mind the ink" / "You again" pair on
// a fresh save. Those notes are live facts the player has actually learned, so
// they belong in the one ladder that decides the opening; otherwise rewiring
// the node to open on this module's text would drop the very hints the old
// opening carried. The wording is the old wording verbatim.
export const LANTERN_NOTE = 'Mara’s lantern is the north one. You can see the whole ring from up on the terrace.';

// One key note per live state of the key errand (round 241). The started line
// never claims the key is off the grass; the found line never claims the pack
// holds it or that the gate is open; the done line never sends the player back
// to the grass for a key Halden already holds.
export const KEY_NOTE_STARTED = 'Halden’s key will be in the grass. Small brass things always are.';
export const KEY_NOTE_FOUND = 'Halden’s key is off the grass now — carry it to his post and he will open the gate.';
export const KEY_NOTE_DONE = 'Halden has his key back and the gate stands open. The lane comes and goes through it.';

/**
 * Sable's pre-terrace notes, in the order the old opening spoke them: the
 * lantern note first when the lantern errand is known, then the key note when
 * the key errand is known. Empty when the player knows neither, or has already
 * stood on the terrace (the terrace branches say their own lines). Read behind
 * guards so a malformed quests table reads as "knows nothing".
 */
export function sableNotes(state) {
  const notes = [];
  if (!isObject(state)) return notes;
  if (safeQuestStatus(state, 'lanterns') !== 'none') notes.push(LANTERN_NOTE);
  // The key row is read raw and a non-null, non-empty value of any type counts
  // as "she knows", exactly as round 241's helper did: a hand-edited save
  // holding a number or a word in the row falls back to the started note.
  let key;
  try {
    const quests = read(state, 'quests');
    key = isObject(quests) ? read(quests, 'key') : undefined;
  } catch {
    key = undefined;
  }
  if (key != null && key !== '' && key !== 'none') {
    if (key === 'found') notes.push(KEY_NOTE_FOUND);
    else if (key === 'done') notes.push(KEY_NOTE_DONE);
    else notes.push(KEY_NOTE_STARTED);
  }
  return notes;
}

// The generic cartographer line, for a player Sable has nothing live to say
// about: the map, its four hours, and the ink.
const GENERIC_LINES = [
  'The plaza is the same place four times a day, and I have drawn each of them.',
  'Dusk is the hardest. Everything goes gold for about a minute and then it is over.'
];

// Topic key to the wording Sable uses for the subject. The recall line reads
// its X from this map, so the four remembered subjects read alike, and the
// choice topics are the same four keys so a remembered topic always matches a
// choice the player could have picked.
const TOPIC_LABELS = {
  errand: 'the fourth-map errand',
  hours: 'the four hours',
  craft: 'her craft',
  oldmaps: 'the old maps'
};

// The errand question's fallback for a status this module has never heard of
// stays the neutral craft answer. The three small-talk replies are new ground
// Sable's standing menu does not already cover — her nodes already carry "Why
// four maps?", the terrace directions and the cast rundown as standing
// choices — so the idle block never shows a second button for a question the
// node already asks, the exact duplication round 202 removed on Oswin.
const MAPS_REPLY = 'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening.';
const HOURS_REPLY = 'Dusk. Everything goes gold for about a minute and then it is over, and the whole sheet has to come out of that minute.';
const CRAFT_REPLY = 'I have never met another. The other three maps of this plaza were drawn by people who only ever saw it at noon.';
const OLDMAPS_REPLY = 'Rolled in the chest under the table. Three plazas before this one, and none of them right either.';

/** True for a plain object, rejecting null and arrays (both `typeof object`). */
function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch {
    return undefined;
  }
}

/** Sable's quest status, read safely: any non-string reads as 'none'. */
function safeQuestStatus(state, questId) {
  try {
    const quests = read(state, 'quests');
    if (!isObject(quests)) return 'none';
    const status = read(quests, questId);
    return typeof status === 'string' && status.length ? status : 'none';
  } catch {
    return 'none';
  }
}

/** Whether the seen_terrace flag holds, read defensively. */
function hasSeenTerrace(state) {
  try {
    const flags = read(state, 'flags');
    if (!isObject(flags)) return false;
    return read(flags, 'seen_terrace') === true;
  } catch {
    return false;
  }
}

/** Whether one reading's flag holds, read defensively. */
function readingSeen(state, reading) {
  try {
    const flags = read(state, 'flags');
    if (!isObject(flags)) return false;
    const flag = READING_FLAGS[reading];
    if (!flag) return false;
    return read(flags, flag) === true;
  } catch {
    return false;
  }
}

/** The readings still owed, in sheet order. Always an array. */
function missingReadingsLocal(state) {
  const owed = [];
  for (const reading of SHEET_ORDER) {
    if (!readingSeen(state, reading)) owed.push(reading);
  }
  return owed;
}

/**
 * The same `and`-join rule as fourthmap.js's joinList, written out here because
 * a module that must not import cannot call it. Sheet names are short and
 * plain, so the three shapes (one, two, more) are all this copy needs.
 */
function listJoin(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  if (items.length === 1) return `${items[0]}`;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The idle topic Sable remembers from last time, or null. Read through guards
 * so a malformed memory table on a hand-edited save simply reads as "nothing
 * remembered" rather than throwing inside the frame the player clicked.
 */
function lastIdleTopic(state) {
  try {
    if (!isObject(state) || !isObject(state.memory) || !isObject(state.memory.sable)) return null;
    const topic = state.memory.sable.lastTopic;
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

/** One idle choice: the memory key and Sable's answer, as plain data. */
function choice(label, topic, reply) {
  return { label, topic, reply };
}

/**
 * The errand answer, reading exactly where the quest row stands. The offer and
 * the hand-in live on Sable's node as their own buttons; this is the spoken
 * state of the errand, never a second offer.
 */
function errandReply(state) {
  const status = safeQuestStatus(state, 'maps');
  if (status === 'started') {
    const owed = missingReadingsLocal(state);
    if (owed.length === 0) return DRAWN_LINES[0];
    const joined = listJoin(owed);
    const plural = owed.length === 1 ? '' : 's';
    return `You still owe me the ${joined} reading${plural}. Watch it from the terrace and I will draw what you saw.`;
  }
  if (status === 'drawn') return DRAWN_LINES[0];
  if (status === 'done') return DONE_LINES[0];
  if (status === 'none' && hasSeenTerrace(state)) return OFFER_LINES[0];
  if (status === 'none') return 'The errand needs the terrace: climb the ramp in the middle of the terrace wall, from the plaza side, and look at the whole ring.';
  // A status this module has never heard of is not described as any stage of
  // the errand; the player gets the neutral craft answer instead of a claim.
  return MAPS_REPLY;
}

/**
 * Builds Sable's idle node for the current world. Returns `{ changed, node }`:
 * `node` is a dialogue-shaped `{ speaker, text, choices }` whose choices each
 * carry a `topic` for `remember`, and `changed` says whether this is a real
 * exchange (a usable state object) rather than the hostile-input fallback.
 *
 * The module never calls `remember`; it only labels what should be remembered.
 *
 * The opening rules are ordered and the first match wins: the errand's live
 * stage (all readings in hand, partway through, drawn, paid, or offered after
 * the terrace), then the terrace visit itself, then a remembered topic other
 * than the errand and the terrace, then the generic cartographer line. One rng
 * draw picks the opening variant, so the draw order the tests pin is fixed.
 */
export function sableIdle(state, rng, phase) {
  const usable = isObject(state);
  const mapStatus = safeQuestStatus(state, 'maps');
  const seenTerrace = hasSeenTerrace(state);

  let opening;
  if (!usable) {
    // A null or non-object state is not an exchange: fall back to one fixed
    // line, ignore the rng, and report changed: false so nothing is remembered.
    opening = GENERIC_LINES[0];
  } else if (mapStatus === 'started') {
    const owed = missingReadingsLocal(state);
    // Every sheet in hand is the one 'started' state worth its own sentence:
    // the player is standing at the hand-in and should hear that they are.
    opening = owed.length === 0 ? pick(ALL_READINGS_LINES, rng) : pick(owedReadingLines(owed), rng);
  } else if (mapStatus === 'drawn') {
    opening = pick(DRAWN_LINES, rng);
  } else if (mapStatus === 'done') {
    opening = pick(DONE_LINES, rng);
  } else if (mapStatus === 'none' && seenTerrace) {
    opening = pick(OFFER_LINES, rng);
  } else if (seenTerrace) {
    // A status this module does not recognise, with the terrace seen: describe
    // the terrace, not the errand, so an unknown row is never mislabelled.
    opening = pick(TERRACE_LINES, rng);
  } else {
    const notes = sableNotes(state);
    const recalled = lastIdleTopic(state);
    if (notes.length > 0) {
      // Round 270: pre-terrace with a lantern or key errand under way. The old
      // hand-built opening said the first note in this exact sentence; the
      // second note (the key) stays reachable as its own question, which is
      // dialogue.js's job, not this module's.
      opening = `You have been busy. ${notes[0]}`;
    } else if (recalled && recalled !== 'errand' && recalled !== 'terrace') {
      opening = `You asked about ${TOPIC_LABELS[recalled]} the other day.`;
    } else if (lanternsAlight(phase)) {
      // The dusk light is the plaza's one nightly event. When the phase says
      // the lanterns are lit and no live fact and no recall has won the
      // opening, Sable remarks on the light instead of the generic line.
      opening = lanternOpening(state, phase, rng);
    } else {
      opening = pick(GENERIC_LINES, rng);
    }
  }

  return {
    changed: usable,
    node: {
      speaker: SABLE,
      text: opening,
      choices: [
        choice('How stands the fourth map?', 'errand', errandReply(state)),
        choice('Which hour do you draw best?', 'hours', HOURS_REPLY),
        choice('Anyone else draw maps?', 'craft', CRAFT_REPLY),
        choice('What happens to the old maps?', 'oldmaps', OLDMAPS_REPLY)
      ]
    }
  };
}
// Round 277: Sable's hand-built reply wording moves here from dialogue.js for
// the same reason as the round-275/276 Oswin and Pip banks — a literal string
// in the talk block could only be read through a booted browser. The first
// variant of every bank is the original line verbatim, so the dialogue tests
// that match on these replies keep holding; the second is an alternate.
const MAPS_OFFER_LINES = [
  'Sable sets her pen down. “You have been up on the terrace. Then you can do something no one else here has: watch the plaza at dawn, at day, at dusk and at night, and come back and tell me what changed. Four readings, and I will draw the fourth map from them.”',
  'Sable sets her pen down. “You have been up on the terrace. Then you can do something no one else here has: watch the plaza at dawn, at day, at dusk and at night, then come back and tell me what changed. Four readings, and I will draw the fourth map from them.”'
];
const MAPS_STARTED_LINES = [
  '“Then go up at each hour. Dawn is the one you will have to wait for — the sky has to come up while you are watching it, or it does not count.”',
  '“Then go up at each hour. Dawn is the one you must wait for — the sky has to come up while you are watching it, or it does not count.”'
];
const MAPS_DONE_LINES = [
  '“Dawn, day, dusk, night — and you saw the difference. Here. Two coins and the Keepers’ thanks. The fourth map is yours as much as mine.”',
  '“Dawn, day, dusk, night — and you saw the difference. Here. Two coins and the Keepers’ thanks. The fourth map is as much yours as mine.”'
];
const MAPS_NOT_YET_LINES = [
  '“Not yet. Watch the plaza through every reading first.”',
  '“Not yet. Watch the plaza through every reading first, then come back.”'
];
const MAPS_ALL_IN_LINES = [
  '“You have all four readings. Come down and tell me what changed between them.”',
  '“You have all four readings. Come down and tell me what changed from one to the next.”'
];
const MAPS_PROGRESS_LINES = [
  '“Better than the last three. You watched the light change; most people only look at it.”',
  '“Better than the last three. You watched the light change; most people only ever look at it.”'
];
const TERRACE_LINES_REPLY = [
  'Ramp in the middle of the terrace wall, on the plaza side. Steep, but the view is worth the climb.',
  'The ramp in the middle of the terrace wall, on the plaza side. Steep, but the view is worth the climb.'
];
const DRAWING_LINES_REPLY = [
  'The plaza, four times over. One for each hour the light changes. The dusk sheet is the one I keep redrawing.',
  'The plaza, four times over — one for each hour the light changes. The dusk sheet is the one I keep redrawing.'
];
const WHY_FOUR_LINES = [
  'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening.',
  'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening, every night.'
];
const WHERE_ALL_LINES = [
  'The north terrace. Climb the ramp in the middle of the terrace wall, from the plaza side, and you will see all four lanterns together when they light.',
  'The north terrace. Climb the ramp in the middle of the terrace wall, from the plaza side, and you will see all four lanterns light together.'
];
const FAVOURITE_HOUR_LINES = [
  'Dusk. Always dusk. Everything goes gold for about a minute and then it is over.',
  'Dusk. Always dusk. Everything goes gold for a minute and then it is over.'
];
const PEOPLE_LINES = [
  'Mara keeps the light. Halden keeps the gate. Oswin keeps accounts of everyone. Pip keeps secrets badly.',
  'Mara keeps the light. Halden keeps the gate. Oswin keeps everyone’s accounts. Pip keeps secrets badly.'
];

/** The fourth-map offer after the terrace visit. */
export function sableMapsOfferOpening(rng) {
  return pick(MAPS_OFFER_LINES, rng);
}
/** Sable accepts the fourth-map errand. */
export function sableMapsStartedReply(rng) {
  return pick(MAPS_STARTED_LINES, rng);
}
/** Sable pays out the fourth map. */
export function sableMapsDoneReply(rng) {
  return pick(MAPS_DONE_LINES, rng);
}
/** Sable refuses the hand-in while readings are owed. */
export function sableMapsNotYetReply(rng) {
  return pick(MAPS_NOT_YET_LINES, rng);
}
/** Sable names the readings still owed; a hostile owed list reads as none. */
export function sableMapsOwedReply(owed, rng) {
  const list = Array.isArray(owed) ? owed : [];
  if (list.length === 0) return sableMapsAllInReply(rng);
  const joined = joinList(list);
  const lines = [
    `“You still owe me the ${joined} reading${list.length === 1 ? '' : 's'}. Watch it from the terrace and bring it back.”`,
    `“You still owe me the ${joined} reading${list.length === 1 ? '' : 's'}. Watch from the terrace and bring it back.”`
  ];
  return pick(lines, rng);
}
/** Sable has all four readings in hand. */
export function sableMapsAllInReply(rng) {
  return pick(MAPS_ALL_IN_LINES, rng);
}
/** Sable on the fourth map as it is coming along. */
export function sableMapsProgressReply(rng) {
  return pick(MAPS_PROGRESS_LINES, rng);
}
/** How to get up on the terrace. */
export function sableTerraceReply(rng) {
  return pick(TERRACE_LINES_REPLY, rng);
}
/** What Sable is drawing. */
export function sableDrawingReply(rng) {
  return pick(DRAWING_LINES_REPLY, rng);
}
/** Why four maps. */
export function sableWhyFourMapsReply(rng) {
  return pick(WHY_FOUR_LINES, rng);
}
/** Where all four readings can be seen at once. */
export function sableWhereSeeAllReply(rng) {
  return pick(WHERE_ALL_LINES, rng);
}
/** Sable's favourite hour. */
export function sableFavouriteHourReply(rng) {
  return pick(FAVOURITE_HOUR_LINES, rng);
}
/** The cast, in one line each. */
export function sablePeopleReply(rng) {
  return pick(PEOPLE_LINES, rng);
}
