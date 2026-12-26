// The one place that owns the words describing the controls.
//
// Those words used to live in three unconnected spots: the overlay block in
// index.html, the "Desktop controls are unchanged" note in README.md, and the
// aria-labels on the touch buttons. Nothing tied them together, so every round
// that added a shortcut (C to describe, L for nearby, G for guided travel) had
// to remember to edit each copy, and the copies drifted. Worse, a shortcut that
// only exists in a key handler is invisible: a player who never reads the
// source has no way to discover it. Keeping the wording in one pure module lets
// the overlay, the README and any aria-label all render the same strings, so a
// key that works is a key that is written down.
//
// Two of those strings were still copies that had drifted from the code that
// enforces them, so this module now derives them as well:
//
// * The dialogue footnote claimed "1–5 pick" while the key handler takes any
//   digit 1–9 and several nodes offer more than five choices, so a live "6"
//   went unadvertised. `dialogueKeyLine` builds the footnote from the node's
//   real choice count, clamped to the digits the handler accepts.
// * The bench line said "rests until the next hour" while `restOnBench` jumps
//   to the start of the next phase (src/daynight.js `nextPhaseStart`), which
//   can be several in-world hours away. The wording now says phase, and the
//   in-world hint names the phase that is actually next.
//
// The mobile and dialogue footnotes also follow the *device*, not the window
// width. A narrow desktop window is still a keyboard, and a phone in landscape
// is wider than 760px; CSS that keyed on width got both backwards.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- the functions guard what they are handed, and never
// throw or produce NaN. The arrays are freshly built on each call so a caller
// that pushes onto one cannot corrupt the next caller's copy.

import { nextPhaseStart, phaseAt } from './daynight.js';

/** A property read that cannot be sprung by a throwing getter or proxy. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Desktop line 1: moving through the world and looking around. */
const DESKTOP_LINES = [
  'W A S D walk · mouse look · Shift run',
  'E talk / interact · J journal · C describe · L nearby',
  'G guided travel (press again to stop) · M mute · P adaptive resolution',
  'Esc closes a conversation · outside one it releases the mouse to pause',
  'At a bench, E rests to the start of the next phase'
];

/**
 * The example list names the verbs `interactLabel` in src/touch.js can put on
 * the action button; the order follows the interactable kind table, not how
 * often each verb comes up.
 */
const TOUCH_LINES = [
  'Left thumb to walk',
  'Drag the right side to look',
  'The button at the bottom right names the action: Talk, Pick up, Rest, Read, Trim',
  'Journal and Pause sit under it · Where am I, Nearby and Take me below them · ♪ at the top right mutes sound'
];

/**
 * One sentence for a README paragraph or an aria-label. It repeats every key
 * label the desktop overlay lists, because a summary that omits a shortcut is
 * exactly how that shortcut stays hidden.
 */
const SUMMARY =
  'W A S D walk · mouse look · Shift run · E talk / interact · J journal · ' +
  'C describe · L nearby · G guided travel · M mute · P adaptive resolution · ' +
  'Esc closes a conversation · at a bench, E rests to the start of the next phase';

/**
 * The five desktop help lines, in the order a player reads them: move, then
 * the things a key asks the world, then the settings, then the ways out, then
 * the bench. A copy is returned each time so callers own their array.
 */
export function desktopHelpLines() {
  return DESKTOP_LINES.slice();
}

/**
 * The four touch help lines: the two thumbs, the action button, then the row
 * of buttons and the sound toggle.
 */
export function touchHelpLines() {
  return TOUCH_LINES.slice();
}

/**
 * Pick the help lines for a named mode. Anything that is not exactly 'touch'
 * -- 'desktop', a missing value, a non-string, a typo -- falls back to the
 * desktop lines, because a physical keyboard is still the common case and the
 * desktop wording is the more complete of the two.
 */
export function helpForMode(mode) {
  if (typeof mode === 'string' && mode === 'touch') return touchHelpLines();
  return desktopHelpLines();
}

/**
 * The desktop controls condensed into one string, for a README sentence or an
 * aria-label on the overlay.
 */
export function helpSummary() {
  return SUMMARY;
}

/**
 * Which phase the bench rest lands in, as the word to put in a sentence
 * ('dusk', 'night', 'day'). Reads the same `nextPhaseStart` the bench uses, so
 * the hint cannot claim a different destination from the jump. Junk reads as
 * the day cycle's own default rather than throwing.
 */
export function restTargetLabel(seconds) {
  const raw = seconds;
  const safe = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
  return phaseAt(nextPhaseStart(safe)).label.toLowerCase();
}

/**
 * The bench interactable's label: "rest until dusk" and the like. The old
 * "rest until the next hour" was off by up to seven in-world hours.
 */
export function restLabel(seconds) {
  return `rest until ${restTargetLabel(seconds)}`;
}

/** True when the device is driven by a thumb rather than a keyboard. */
export function isTouchDevice(device) {
  return device === 'touch';
}

/**
 * The keys that actually act on an open dialogue node, as `{ key, label }`
 * pairs. The pick clause is derived from the node's real choice count and
 * clamped to the digits `src/main.js` accepts (`/^Digit[1-9]$/`), so the
 * footnote cannot advertise a number that does nothing or omit one that works.
 *
 * A node with one choice gets no pick clause: a lone "Leave" needs no digit.
 * Touch gets an empty array -- the choices are tapped, and the close button is
 * the way out.
 */
export function dialogueKeys(options) {
  const device = read(options, 'device');
  if (device === 'touch') return [];
  const raw = read(options, 'choiceCount');
  const count = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : 0;
  const keys = [
    { key: 'W / S', label: 'select' },
    { key: 'E or Enter', label: 'confirm' }
  ];
  if (count > 1) {
    keys.push({ key: `1–${Math.min(count, 9)}`, label: 'pick' });
  }
  keys.push({ key: 'Esc', label: 'close' });
  return keys;
}

/**
 * The dialogue panel's footnote, built from `dialogueKeys`. An empty string
 * means "render no footnote": the caller hides the element, which is what the
 * touch sheet wants and what a keyboard player sees only when there is truly
 * nothing to press.
 */
export function dialogueKeyLine(options) {
  const keys = dialogueKeys(options);
  if (keys.length === 0) return '';
  return keys.map((entry) => `${entry.key} ${entry.label}`).join(' · ');
}
