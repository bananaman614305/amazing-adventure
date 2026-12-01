// Dialogue announcements as a pure module, mirroring controlannounce.js and
// friends. The node announcement string was previously composed inline in
// src/main.js (renderNode). The dialogue panel is a role=dialog that a screen
// reader reads on focus, but the choice buttons are rebuilt every node and are
// not otherwise announced. This module decides the exact sentence the live
// region receives for a node and for moving the choice highlight, purely from
// the facts the caller already has, so the written panel and the spoken line
// cannot drift.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- hostile getters are guarded, non-finite input is
// coerced, and no result ever contains 'undefined', 'NaN', or a lone separator.

/** The phrase used when the dialogue has no speaker name. */
const ANONYMOUS = '';

/** Reads a property without letting a hostile getter escape. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Trims a usable string, and turns everything else into ''. */
function line(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

/** Formats the choices as a spoken list, guarding a malformed array. */
function choiceList(value) {
  if (!Array.isArray(value)) return '';
  const parts = [];
  for (let i = 0; i < value.length; i++) {
    const label = line(read(value[i], 'label'));
    if (!label) return '';
    parts.push(`${i + 1}. ${label}`);
  }
  return parts.join('. ');
}

/**
 * The sentence sent to the live region for a dialogue node. `speaker` is the
 * NPC's name; `text` is the node's own line; `choices` is the array of choice
 * objects, each with a `label`. A missing speaker omits the prefix rather than
 * reading 'undefined:'. A missing or malformed choice list contributes no
 * trailing options, so the announcement never ends with a bare separator.
 */
export function dialogueNodeAnnouncement(node) {
  const speaker = line(read(node, 'speaker'));
  const text = line(read(node, 'text'));
  const options = choiceList(read(node, 'choices'));
  const parts = [];
  if (speaker) parts.push(`${speaker}:`);
  if (text) parts.push(text);
  if (options) parts.push(options);
  return parts.join(' ');
}

/**
 * The sentence sent when the keyboard highlight moves to another choice.
 * `index` is zero-based; non-finite or negative values are clamped to the
 * first choice so the spoken ordinal never reads 'NaN'. Returns '' when the
 * label is missing, so a malformed choice says nothing rather than 'Choice 1
 * of : undefined'.
 */
export function dialogueChoiceFocusAnnouncement(choices, index) {
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const safeIndex = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  if (safeIndex >= choices.length) return '';
  const label = line(read(choices[safeIndex], 'label'));
  if (!label) return '';
  const ordinal = safeIndex + 1;
  const total = choices.length;
  return `Choice ${ordinal} of ${total}: ${label}`;
}

/**
 * Dispatcher for callers that route several dialogue events through one path.
 * Unknown kinds yield '' so the caller announces nothing rather than throwing.
 */
export function dialogueAnnouncement(kind, payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  if (kind === 'node') return dialogueNodeAnnouncement(p);
  if (kind === 'choice-focus') return dialogueChoiceFocusAnnouncement(read(p, 'choices'), read(p, 'index'));
  return '';
}