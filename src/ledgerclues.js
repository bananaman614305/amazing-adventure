// The Missing Ledger's deduction half: Cob's and Oswin's three letters.
//
// Wren's quest already has its tell: the rumour choice books the spot and the
// player walks to the barrels and finds the ledger. That is the quest's "today"
// path — told, then found. The deduction path is the other half of the same
// story: while the hunt is started but before it is booked, Cob the Lane Porter
// and Oswin the Trader can hand over three letters that finger the culprit by
// name, and a player who collects all three never needs the rumour at all —
// the barrels open on their own and Wren notices.
//
// The letters are clue-shaped state, and clue-shaped state wants to live in
// exactly one place: the three ids, the one flag per letter, the deduction flag
// that opens the barrels, and the sentences the toast shows are all spelled out
// here so Cob's dialogue, Oswin's dialogue and Wren's reaction cannot drift
// into three different wordings of the same letter.
//
// Pure, like every decision module: no Three.js, no DOM, no randomness, no
// clock. The world reads these flags to open the barrels; the dialogue reads
// them to know what to say. Every export is total — junk state, unknown clue
// ids and throwing getters degrade to a refusal rather than an exception,
// because these are called from the frame loop.
//
// One deliberate exception to the "no state.js imports in a clue module" habit:
// the deduction must end in the ledger actually being picked up, and the quest
// only records 'recovered' through recoverLedger, which demands 'booked'. The
// search steps past 'booked' before the state.js call rather than importing the
// quest table, so the state machine still lives in state.js alone. (state.js
// does not import this module, so there is no cycle.)

import { setFlag, setQuestStep, recoverLedger } from './state.js';

/** The three letters, in ledger order: barrel, pledge, pattern. */
export const LEDGER_CLUE_IDS = ['ledger_clue_barrel', 'ledger_clue_pledge', 'ledger_clue_pattern'];

/**
 * The one flag recording that the deduction opened — the thing the world keys
 * the barrels' unlocked state on, and the thing Wren reacts to. It is a single
 * boolean rather than a re-derivation from the letter flags so that "Wren
 * notices" can fire exactly once, the moment the first letter lands, instead of
 * re-firing every frame the player stands near her.
 */
export const CLUE_FLAG = 'ledger_clues';

// One flag per letter, for the same reason the map sheets are separate
// booleans: a hand-edited save cannot claim a letter the player never took,
// and a partially finished deduction survives a reload exactly as it stood.
const CLUE_FLAGS = {
  ledger_clue_barrel: 'clueBarrelSeen',
  ledger_clue_pledge: 'cluePledgeSeen',
  ledger_clue_pattern: 'cluePatternSeen'
};

// The letter the player carries for each clue. Today the item id is the clue
// id — the letter you hold is the clue itself — but the mapping lives here so
// the two names stay decoupled if a letter is ever split from its clue.
const CLUE_ITEMS = {
  ledger_clue_barrel: 'ledger_clue_barrel',
  ledger_clue_pledge: 'ledger_clue_pledge',
  ledger_clue_pattern: 'ledger_clue_pattern'
};

// What every surface calls each letter, so the toast, Cob's reminder and Wren's
// reaction print the same name from one table.
const CLUE_LABELS = {
  ledger_clue_barrel: 'The barrel letter',
  ledger_clue_pledge: 'The pledge letter',
  ledger_clue_pattern: 'The pattern letter'
};

/** The refusal shape collectClue returns when nothing is taken. */
const refused = (count, message = '') => ({ changed: false, clueId: null, count, message });

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** True when the state carries the two tables every clue reads. */
function usable(state) {
  if (!state || typeof state !== 'object') return false;
  const flags = read(state, 'flags');
  const quests = read(state, 'quests');
  return Boolean(flags && typeof flags === 'object' && quests && typeof quests === 'object');
}

/** The flag a clue's letter records under, or null for an unknown clue id. */
export function clueFlagFor(clueId) {
  if (typeof clueId !== 'string') return null;
  return CLUE_FLAGS[clueId] ?? null;
}

/** The carried item for a clue, or null for an unknown clue id. */
export function clueItemFor(clueId) {
  if (typeof clueId !== 'string') return null;
  return CLUE_ITEMS[clueId] ?? null;
}

/** The toast's name for a letter; '' for anything unknown, so no line can print 'undefined'. */
export function clueLabel(clueId) {
  if (typeof clueId !== 'string') return '';
  return CLUE_LABELS[clueId] ?? '';
}

// Round 280: the three letter replies move here from the CLUE_LINES map in
// dialogue.js, where they were literals only a browser could read. The bank
// lives beside the letters themselves because the words are the letter: Cob's
// barrel letter moves like something heavy and unwilling, Oswin's pledge letter
// is the closest he comes to stillness, and Cob's pattern letter is where he
// names the signal. The first variant is the original line verbatim, so the
// dialogue tests that match on it keep holding; the second says the same facts
// in the same speaker's voice, so two readings of one letter do not always
// read alike. The quoting style is plain double quotes, as in the original.
const CLUE_REPLY_BANKS = {
  ledger_clue_barrel: [
    'Cob glances at the far wall. "Barrels. Far wall. Someone moved them Tuesday night — heavy, awkward, like they did not want to be seen."',
    'Cob jerks his chin at the far wall. "Barrels, by the far wall. Someone shifted them Tuesday night — heavy work, awkward, as if they hoped nobody would notice."'
  ],
  ledger_clue_pledge: [
    'Oswin goes very still. "The pledge is Oswin\'s own ink. A quarter, entered in advance, to keep the gate lit. Whoever holds the ledger holds my name."',
    'Oswin goes very still. "That pledge is Oswin\'s own hand. A quarter, paid in advance, to keep the gate lit. Whoever holds the ledger holds my name."'
  ],
  ledger_clue_pattern: [
    'Cob spits. "Every trader here suddenly cannot remember their own name. All of them. At once. That is not coincidence, that is a signal."',
    'Cob spits. "Every trader in this lane has suddenly forgotten their own name. Every one of them. All at once. That is no coincidence — that is a signal."'
  ]
};

/**
 * A single random draw in [0, 1) for the letter banks. A missing, throwing or
 * non-finite rng yields 0.5, the midpoint: a two-entry bank then picks its
 * second variant, which is deterministic and in range. The caller owns the
 * generator; this is the only place randomness is touched.
 */
function rollReply(rng) {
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
function pickReply(bank, rng) {
  const index = Math.floor(rollReply(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

/**
 * The reply for one of the ledger letters, drawn from that letter's bank. An
 * unknown or non-string clue id returns '' rather than throwing, so the
 * dialogue can never print 'undefined' for a stale id.
 */
export function clueReply(clueId, rng) {
  if (typeof clueId !== 'string' || !Object.hasOwn(CLUE_REPLY_BANKS, clueId)) return '';
  return pickReply(CLUE_REPLY_BANKS[clueId], rng);
}

/** The ledger hunt's own status, read safely: 'none' | step id | 'done'. */
export function ledgerStatus(state) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, 'ledger');
  return typeof status === 'string' && status.length ? status : 'none';
}

/** Whether the state holds a clue's letter flag. Total: false on junk or an unknown id. */
export function hasClue(state, clueId) {
  const flag = clueFlagFor(clueId);
  if (!flag) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  return read(flags, flag) === true;
}

/** How many of the letters the player holds. Total: 0 on junk. */
export function clueCount(state) {
  let count = 0;
  for (const clueId of LEDGER_CLUE_IDS) {
    if (hasClue(state, clueId)) count += 1;
  }
  return count;
}

/** The letters still owed, in ledger order — what Cob's and Oswin's reminders name. */
export function missingClues(state) {
  return LEDGER_CLUE_IDS.filter((clueId) => !hasClue(state, clueId));
}

/** True once every letter is in hand — the barrels' own rule, stated once. */
export function deduced(state) {
  return clueCount(state) === LEDGER_CLUE_IDS.length;
}

/**
 * The Sable-style counting line for the letter set, shared by the toast and
 * Wren's reaction. Junk state reads as the full set rather than throwing —
 * the same total rule as `mapsInHandLine`, so the line is safe from any surface.
 */
export function allCluesLine(state) {
  const count = usable(state) ? clueCount(state) : LEDGER_CLUE_IDS.length;
  return `All ${count} letters in hand.`;
}

/**
 * Takes one letter. Returns `{ changed, clueId, count, message }` where count
 * is the letters in hand after the call on success, and the current count on a
 * refusal, so the toast can always state a true number.
 *
 * The letters only record while the hunt is 'started': after the rumour books
 * the spot the player is meant to be walking to the barrels, not interviewing
 * the lane. The deduction flag is set by the first letter only — it is what
 * opens the barrels and what Wren reacts to, and it must fire once, at the
 * first letter, rather than on whichever letter happens to complete the set.
 * Totality: junk state, junk ids and a hostile flags table all refuse rather
 * than throw, and a silently dropped write is reported as not taken.
 */
export function collectClue(state, clueId) {
  if (!usable(state)) return refused(0);
  if (!LEDGER_CLUE_IDS.includes(clueId)) return refused(clueCount(state), 'That is not a ledger letter.');
  if (ledgerStatus(state) !== 'started') return refused(clueCount(state), 'You are not carrying the ledger hunt.');
  if (hasClue(state, clueId)) return refused(clueCount(state), 'You already have that letter.');
  const before = clueCount(state);
  try {
    setFlag(state, clueFlagFor(clueId), true);
  } catch (e) {
    // A frozen or hostile flags table cannot take the letter, so it must not
    // be reported as taken.
    return refused(before);
  }
  // A write can also fail silently: a Proxy with a no-op set trap, or a setter
  // that accepts and discards. Re-read rather than trusting the call, or the
  // player is told they hold a letter that never landed and the deduction is
  // short by one with no way to see why.
  if (!hasClue(state, clueId)) return refused(before);
  if (before === 0) {
    try {
      setFlag(state, CLUE_FLAG, true);
    } catch (e) {
      return refused(before);
    }
    if (read(read(state, 'flags'), CLUE_FLAG) !== true) return refused(before);
  }
  const count = clueCount(state);
  // The total is interpolated from the clue table, never written as a literal
  // three, so the sentence stays true if a fourth letter is ever added.
  return {
    changed: true,
    clueId,
    count,
    message: `You tuck ${clueLabel(clueId)} into your pack (${count} of ${LEDGER_CLUE_IDS.length} letters).`
  };
}

/**
 * Collects every letter the player does not already hold, in ledger order —
 * the batched path for surfaces that want the whole set without naming it.
 * Returns `{ changed, count, message }`; changed is true iff at least one new
 * letter landed, and the message states the letters in hand after the call.
 * Total: on junk or a refused quest every clue refuses in turn and the result
 * is a no-change with the count the state actually holds.
 */
export function collectAll(state) {
  let changed = false;
  for (const clueId of LEDGER_CLUE_IDS) {
    if (hasClue(state, clueId)) continue;
    if (collectClue(state, clueId).changed) changed = true;
  }
  const count = clueCount(state);
  return { changed, count, message: `You have all ${count} letters.` };
}

/**
 * The deduction's close. recoverLedger is the quest's only door to 'recovered'
 * and it demands 'booked'; a player who never asked Wren where to look never
 * passes through that door, so the deduction walks the quest to 'booked' first.
 * The ledger then recovers under the same message as the told path — the ledger
 * did not care which door the player used — and the barrel letter's promise
 * ("found without being told") is kept by the state that got the player there.
 *
 * Total: refuses (never throws) unless the state is usable and the deduction
 * actually landed, so a hostile quests table or a half-built deduction cannot
 * wedge the pickup. The refusal names the deduction because that is what the
 * player is holding: letters, not a booking.
 */
export function recoverViaDeduction(state) {
  const quests = read(state, 'quests');
  const flags = read(state, 'flags');
  if (!quests || typeof quests !== 'object' || !flags || typeof flags !== 'object') {
    return { changed: false, message: 'You need the three letters before the barrels will give up their secret.' };
  }
  if (ledgerStatus(state) !== 'started' || !deduced(state)) {
    return { changed: false, message: 'The three letters are not all in hand; keep asking the lane.' };
  }
  // The walk to 'booked' mirrors the rumour's own step (see dialogue.js's
  // ledger booking choice) so the two routes converge on the one state the
  // quest machine knows.
  setQuestStep(state, 'ledger', 'booked');
  return recoverLedger(state);
}
