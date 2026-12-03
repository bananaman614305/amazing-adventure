// The Fourth Map's counter, as the journal shows it.
//
// Sable's errand asks the player to stand on the terrace in four readings and
// bring them back. Until now the only place that count existed was
// `api.mapReadings()`, a browser-test hook: a real player opening the journal
// saw one static how-to sentence and could not tell whether they held one sheet
// or three, or which hour was still owed without walking back to Sable. This
// module turns the errand's own bookkeeping into a sentence the journal can
// append to its existing entry, so the written panel and the spoken panel read
// the same count.
//
// It takes `entries` rather than calling `journalEntries` itself on purpose.
// `journalEntries` throws on a junk state, and `screenannounce.js` depends on
// that throw: it is how a hostile save degrades to the "nothing is written down"
// fallback instead of a half-built summary. Calling the view here would swallow
// the signal, so the caller keeps owning that decision and this module only
// decorates the array it is handed.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no randomness.
// Every export is total. `fourthmap.js` already guards its own reads, and this
// module reads `state.quests.maps` through the same guarded helper, so a
// hand-edited save or a throwing getter degrades to 'none' rather than an
// exception. Nothing here may emit 'NaN', 'undefined' or 'null'.

import { MAP_PHASES, drawnCount, missingReadings } from './fourthmap.js';

// The only statuses the errand can hold. Anything else a save claims is not a
// status this journal knows how to describe, so it is treated as 'none'.
const STATUSES = new Set(['none', 'started', 'drawn', 'done']);

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/**
 * The errand's status, read safely. Unlike `fourthmap.js`'s private helper this
 * narrows to the four known statuses: the journal is a written contract, and a
 * string it has never heard of must not leak into a sentence.
 */
function mapsStatus(state) {
  const quests = read(state, 'quests');
  if (!quests || typeof quests !== 'object') return 'none';
  const status = read(quests, 'maps');
  return typeof status === 'string' && STATUSES.has(status) ? status : 'none';
}

/** 'a', 'a and b', 'a, b and c', 'a, b, c and d' — the reading list as prose. */
function joinList(items) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The errand's state as the journal needs it: the quest status, how many sheets
 * are in hand, the total and the owed readings in sheet order. Total on every
 * input; junk reads as an untouched errand with all four sheets owed, because
 * `drawnCount` and `missingReadings` already refuse to invent progress.
 */
export function mapsProgress(state) {
  return {
    status: mapsStatus(state),
    drawn: drawnCount(state),
    total: MAP_PHASES.length,
    missing: missingReadings(state)
  };
}

/**
 * The sentence appended to The Fourth Map's journal entry, or '' when there is
 * nothing useful to add. It is blank unless the errand is open ('started'):
 * a drawn or finished map is already described by its own entry text, and a
 * player who never took the errand has no counter to read. The total is
 * interpolated from `MAP_PHASES`, never written as a literal 4, so the sentence
 * cannot disagree with the errand if a fifth reading is ever added.
 */
export function mapsProgressLine(state) {
  const progress = mapsProgress(state);
  if (progress.status !== 'started') return '';
  if (progress.drawn >= progress.total) {
    return `All ${progress.total} readings in hand. Bring them to Sable at her table in the plaza.`;
  }
  return `${progress.drawn} of ${progress.total} readings in hand. Still owed: ${joinList(progress.missing)}.`;
}

/**
 * Returns a new journal array with the counter appended to the open maps entry.
 *
 * Only the 'maps' entry, only while the errand is 'started', and only while it
 * is not yet done, gets its `text` extended. Every other entry is returned by
 * reference, untouched, and the input array and its objects are never mutated —
 * callers elsewhere may hold the same entries. Non-array input is [] so a bad
 * caller cannot make this throw. An entry whose `id` or `text` getter throws is
 * passed through unchanged: an entry the module cannot read is one it must not
 * rewrite.
 */
export function appendMapsProgress(entries, state) {
  if (!Array.isArray(entries)) return [];
  const progress = mapsProgress(state);
  if (progress.status !== 'started') return entries.slice();
  const line = mapsProgressLine(state);
  if (!line) return entries.slice();
  const out = [];
  for (const entry of entries) {
    const id = read(entry, 'id');
    if (id !== 'maps' || read(entry, 'done') !== false) {
      out.push(entry);
      continue;
    }
    const text = read(entry, 'text');
    if (typeof text !== 'string') {
      out.push(entry);
      continue;
    }
    // Spreading a hostile entry can itself throw (a Proxy ownKeys trap, a
    // throwing sibling getter). On failure the original is the only safe answer:
    // the counter is a convenience, never worth a broken journal.
    try {
      out.push({ ...entry, text: `${text} ${line}` });
    } catch (e) {
      out.push(entry);
    }
  }
  return out;
}
