// The spoken sentences for the two panels that were previously only visible.
//
// The journal and the epilogue are rendered as DOM text when the player opens
// them. A sighted player sees the quest list or the ending; a screen-reader user
// opens the same panel and hears nothing, because a text node added to the page
// is not sent to the live region. This module decides what each panel says from
// the same pure views the panels are built from: `journalEntries` (plus the
// Fourth Map counter from `appendMapsProgress`) and `questCounts` for the
// journal, and the object `buildEpilogue` returns for the
// ending. Keeping the wording here means the spoken panel and the written panel
// cannot slowly drift apart in two different call sites.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total. Reads go through guarded helpers because a hand-edited
// save or a caller supplying the wrong shape can make a getter throw; a bad
// field is skipped rather than interpolated as 'undefined' or 'NaN'. The one
// deliberate silence is an unknown dispatcher kind or a blank epilogue, where
// saying nothing is better than inventing a story the game did not record.

import { journalEntries, questCounts } from './state.js';
import { appendMapsProgress } from './mapjournal.js';
import { appendWicksNight } from './wicksnight.js';
import { stepObjective } from './objective.js';
// The written journal now names the favours the player holds, so the spoken one
// must name them with the same sentence.
import { owedPerks } from './perks.js';

/** Spoken when there is no journal to read at all. */
const JOURNAL_EMPTY = 'Journal. No quests yet. Talk to the people in the plaza.';

/** Spoken when the state cannot be read as a journal. */
const JOURNAL_UNREADABLE = 'Journal. Nothing is written down yet.';

/** The first sentence of the ending, also the title shown in the panel. */
const EPILOGUE_HEADER = 'The plaza at closing.';

/** The ending's admission that an older save has no record of its choices. */
const UNRECORDED = 'Some of what you did here was not written down, and the record of it is gone.';

/** Used for a closer whose own name is missing from a hand-built epilogue. */
const CLOSER_FALLBACK_NAME = 'Keepers';

/**
 * Reads a property without letting a hostile getter escape. A missing or
 * throwing property is indistinguishable from an absent one, which is the safe
 * answer here: a panel line we cannot read is a line we must not invent.
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Trims a usable line, and turns everything else into silence. */
function line(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

/**
 * The sentences derived from a list of `{ text }` lines. Only real arrays are
 * walked, so a string is never iterated character by character, and an element
 * whose getter throws simply contributes nothing.
 */
function listLines(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    const text = line(read(entry, 'text'));
    if (text) out.push(text);
  }
  return out;
}

/**
 * The journal's spoken summary. The first line matches the empty panel's text;
 * a populated panel is announced as its counts followed by one sentence per
 * entry, with completed quests shortened to 'done.' so the spoken version does
 * not repeat the full resolution paragraph the player already sees.
 *
 * Both views are called inside one guard: either one can throw on a malformed
 * state, and half a summary would be worse than the neutral fallback. Non-finite
 * counts and unusable entries take the same fallback rather than leaking 'NaN'.
 */
export function journalAnnouncement(state, phase = '') {
  try {
    // Both calls stay inside the guard on purpose: `journalEntries` throws on a
    // junk state and that throw is the unreadable-fallback contract. Appending
    // the Fourth Map counter here keeps the spoken journal and the written one
    // saying the same sentence. An entry whose getters throw is passed through
    // by `appendMapsProgress` unchanged, so it still contributes its own title
    // and text (or none if they are unreadable) rather than this summary.
    // The trimmed-lamp night (round 223) appends its sentence to the wick
    // round's entry only while the trim is burning: the phase comes from the
    // caller, and wicksnight re-checks the window and the flag itself.
    const entries = appendWicksNight(appendMapsProgress(journalEntries(state), state), state, phase);
    if (!Array.isArray(entries) || entries.length === 0) return JOURNAL_EMPTY;
    const counts = questCounts(state);
    if (!counts || !Number.isInteger(counts.active) || counts.active < 0
      || !Number.isInteger(counts.done) || counts.done < 0) return JOURNAL_UNREADABLE;
    const lines = [];
    for (const entry of entries) {
      const title = line(read(entry, 'title'));
      const text = line(read(entry, 'text'));
      if (!title || !text) return JOURNAL_UNREADABLE;
      if (read(entry, 'done')) {
        lines.push(`${title}: done.`);
        continue;
      }
      // The panel now prints each open quest's next move under its prose, so the
      // spoken journal must say the same thing. Without this a screen-reader
      // player hears what happened but never what to do about it, and the two
      // views of one journal disagree. The id comes from the entry, and
      // stepObjective is total, so an unreadable step is silent, not a throw.
      const objective = stepObjective(state, read(entry, 'id'));
      lines.push(objective ? `${title}: ${text} Next: ${objective}` : `${title}: ${text}`);
    }
    if (lines.length === 0) return JOURNAL_UNREADABLE;
    // The panel lists favours under their own heading below the quest entries, so
    // the spoken summary appends the same sentence after the entries. `owedPerks`
    // is total: a malformed perk table returns '' rather than throwing, which is
    // why this is not allowed to turn the whole journal unreadable.
    const favours = owedPerks(state);
    const active = counts.active === 1 ? '1 active quest' : `${counts.active} active quests`;
    const summary = `Journal. ${active}, ${counts.done} completed. ${lines.join(' ')}`;
    return typeof favours === 'string' && favours.length > 0 ? `${summary} ${favours}` : summary;
  } catch (e) {
    return JOURNAL_UNREADABLE;
  }
}

/** The spoken sentence for closing the journal panel. */
export function journalClosedAnnouncement() {
  return 'Journal closed.';
}

/**
 * The ending read aloud in the order the panel draws it: opening, branch
 * choices, side work, mementos, faction closers, closing paragraph, and finally the
 * admission of unrecorded choices when an old save has none. A closer is
 * introduced by its own name, because the visible panel prints that name in
 * bold; a hand-built epilogue without a name falls back to 'Keepers' so the
 * line still has a speaker. With no usable text at all, the announcement is ''
 * rather than a lone title.
 */
export function epilogueAnnouncement(epilogue) {
  if (!epilogue || typeof epilogue !== 'object' || Array.isArray(epilogue)) return '';
  const parts = [];
  const opening = line(read(epilogue, 'opening'));
  if (opening) parts.push(opening);
  parts.push(...listLines(read(epilogue, 'branches')));
  parts.push(...listLines(read(epilogue, 'sidework')));
  parts.push(...listLines(read(epilogue, 'mementos')));
  const closers = read(epilogue, 'closers');
  if (Array.isArray(closers)) {
    for (const closer of closers) {
      const text = line(read(closer, 'text'));
      if (!text) continue;
      const name = line(read(closer, 'name')) || CLOSER_FALLBACK_NAME;
      parts.push(`${name}. ${text}`);
    }
  }
  const closing = line(read(epilogue, 'closing'));
  if (closing) parts.push(closing);
  if (read(epilogue, 'branchesUnrecorded')) parts.push(UNRECORDED);
  if (parts.length === 0) return '';
  return `${EPILOGUE_HEADER} ${parts.join(' ')}`;
}

/** The spoken sentence for closing the epilogue overlay. */
export function epilogueClosedAnnouncement() {
  return 'Back to the plaza.';
}

/**
 * Dispatcher for callers that open and close both panels through one path.
 * Non-object payloads are coerced to an empty object and each property read is
 * guarded, so a bad payload never throws in the middle of a UI event. Unknown
 * kinds return '' and announce nothing.
 */
export function screenAnnouncement(kind, payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  if (kind === 'journal') return journalAnnouncement(read(p, 'state'), read(p, 'phase'));
  if (kind === 'journal-closed') return journalClosedAnnouncement();
  if (kind === 'epilogue') return epilogueAnnouncement(read(p, 'epilogue'));
  if (kind === 'epilogue-closed') return epilogueClosedAnnouncement();
  return '';
}
