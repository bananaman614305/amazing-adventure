// A journal line for the trimmed-lamp night.
//
// The wick round (round 221) trims the plaza lanterns so they burn steady
// through dusk and night. The cast remark on it (ambient `wicks_trimmed`) and
// the describe key names it, but the written journal never mentioned tonight's
// trim: a player who trimmed the lamps and then opened the journal read the
// same entry all night. This module appends one sentence to the wick round's
// journal entry while the trim is actually burning, so the written and spoken
// journals say it together.
//
// The trim is per-night: `flags.wicksTrimmed` is cleared at dawn by
// `wicksAtDawn` in src/state.js, and `wickGlow` in src/lamps.js only scales the
// lamp light in the open window (dusk and night). The sentence is therefore
// guarded twice: the flag must be the literal true, and the phase the caller
// passes must be in the one window owner (`wickWindowOpen` in
// src/wickwindow.js). A stale flag after a missed dawn edge cannot produce a
// night claim by day.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total — junk state, junk phase, junk entries and throwing
// getters degrade to '' or an untouched copy, never a throw and never NaN.

import { wickWindowOpen } from './wickwindow.js';

/** The sentence the journal adds while tonight's trim is burning. */
export const WICKS_NIGHT_LINE = 'The plaza lanterns are trimmed and burning steady tonight.';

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
 * The sentence for the written journal, or '' when the trim is not burning
 * right now. Only the literal boolean true counts for the flag, and only the
 * two open phases count for the phase: read through the one window owner so a
 * change to the lit window changes the journal with it.
 */
export function wicksNightLine(state, phase) {
  if (!wickWindowOpen(phase)) return '';
  const flags = read(state, 'flags');
  if (read(flags, 'wicksTrimmed') !== true) return '';
  return WICKS_NIGHT_LINE;
}

/** True for a real array (Array.isArray throws on a revoked proxy). */
function isUsableArray(value) {
  try { return Array.isArray(value); } catch (e) { return false; }
}

/** A fresh copy of the first `length` entries, tolerating hostile slots. */
function copyEntries(entries, length) {
  const out = [];
  for (let i = 0; i < length; i += 1) {
    let entry;
    try { entry = entries[i]; } catch (e) { break; }
    out.push(entry);
  }
  return out;
}

/**
 * The journal entries with the trimmed-night sentence appended to the wick
 * round's own entry (id 'wicks'), or a fresh copy of the input when the trim
 * is not burning (or the input is unusable). The input array and its objects
 * are never mutated. The append is idempotent: a second call, or an entry that
 * already carries the sentence, is left as it is.
 */
export function appendWicksNight(entries, state, phase) {
  // Walk the array only after it is known to be a real array, via a guarded
  // snapshot, the same shape as src/mapjournal.js: a hostile proxy throws on
  // length and iteration, and an unreadable input decorates nothing.
  if (!isUsableArray(entries)) return [];
  let length;
  try {
    length = entries.length;
  } catch (e) { return []; }
  if (typeof length !== 'number' || !Number.isFinite(length) || length < 0 || length > 100000) return [];
  let out;
  try {
    out = copyEntries(entries, length);
  } catch (e) {
    return [];
  }
  const line = wicksNightLine(state, phase);
  if (!line) return out;
  for (let i = 0; i < out.length; i += 1) {
    const entry = out[i];
    if (!entry || typeof entry !== 'object') continue;
    let id;
    let text;
    try {
      id = entry.id;
      text = entry.text;
    } catch (e) { continue; }
    if (id !== 'wicks' || typeof text !== 'string') continue;
    if (text.endsWith(line)) continue;
    try {
      out[i] = { ...entry, text: `${text} ${line}` };
    } catch (e) { /* an unreadable entry is passed through unchanged */ }
  }
  return out;
}
