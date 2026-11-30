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
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- the functions take no required input, guard what
// they are handed, and never throw or produce NaN. The arrays are freshly built
// on each call so a caller that pushes onto one cannot corrupt the next
// caller's copy.

/** Desktop line 1: moving through the world and looking around. */
const DESKTOP_LINES = [
  'W A S D walk · mouse look · Shift run',
  'E talk / interact · J journal · C describe · L nearby',
  'G guided travel (press again to stop) · M mute · P adaptive resolution · Esc pause',
  'At a bench, E rests until the next hour'
];

/** Touch line 1: the left thumb stick. */
const TOUCH_LINES = [
  'Left thumb to walk',
  'Drag the right side to look',
  'Tap Talk, Journal or Pause at the bottom right · Where am I, Nearby and Take me sit alongside them'
];

/**
 * One sentence for a README paragraph or an aria-label. It repeats every key
 * label the desktop overlay lists, because a summary that omits a shortcut is
 * exactly how that shortcut stays hidden.
 */
const SUMMARY =
  'W A S D walk · mouse look · Shift run · E talk / interact · J journal · ' +
  'C describe · L nearby · G guided travel · M mute · P adaptive resolution · ' +
  'Esc pause · at a bench, E rests until the next hour';

/**
 * The four desktop help lines, in the order a player reads them: move, then
 * the things a key asks the world, then the settings, then the bench. A copy is
 * returned each time so callers own their array.
 */
export function desktopHelpLines() {
  return DESKTOP_LINES.slice();
}

/**
 * The three touch help lines: the two thumbs, then the buttons on the screen.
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