// The spoken sentences for four controls that previously changed the screen in silence.
//
// Tapping Pause on touch opens a sheet over the world, tapping Resume closes it,
// and the sound button (or the M key) flips audio between on and off. All four
// states are visible to a sighted player in the sheet heading or the button's
// title and pressed state, but none of them is sent to the screen-reader live
// region: a blind player can press Pause and keep listening to a world that is
// frozen, or mute the game and carry on waiting for a cue that will never come.
// This module decides the exact sentence each press speaks from the one fact the
// caller already has, so the visible control and the announcement cannot drift
// into two different accounts of the same state.
//
// The wording is deliberately short and complete: one clause with a full stop,
// naming the state rather than the button, so it reads naturally on its own in
// a live region and never repeats the control label the player just pressed.
// The sound lines match the button's existing 'Sound on (M)' / 'Sound off (M)'
// titles; the pause and resume lines say 'Game' because a bare 'Paused.' has no
// subject and could describe anything on the page.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. Every
// export is total. `on` is treated as boolean-ish (any truthy value means sound
// is on), matching the boolean the audio toggle returns. Payload reads go through
// guards, so a hostile getter or a hand-built payload cannot throw out of a UI
// event or interpolate 'undefined', NaN or '[object Object]' into speech. An
// unknown dispatcher kind is silent: saying nothing is better than inventing a
// state change the game did not report.

/** Spoken when the touch pause sheet covers the world and saves progress. */
const PAUSED = 'Game paused.';

/** Spoken when the touch pause sheet is dismissed. */
const RESUMED = 'Game resumed.';

/** Spoken when audio is enabled, matching the sound button's 'Sound on' title. */
const SOUND_ON = 'Sound on.';

/** Spoken when audio is muted, matching the sound button's 'Sound off' title. */
const SOUND_OFF = 'Sound off.';

/**
 * Reads a property without letting a hostile getter escape. A missing or throwing
 * property is indistinguishable from an absent one, which is the safe answer here:
 * an unreadable toggle state must not turn into a spoken lie or a thrown error.
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Coerces an unusable payload to an empty object before its fields are read. */
function safePayload(payload) {
  if (!payload || typeof payload !== 'object') return {};
  return payload;
}

/** The spoken sentence for showing the touch pause sheet. */
export function pauseAnnouncement() {
  return PAUSED;
}

/** The spoken sentence for dismissing the touch pause sheet. */
export function resumeAnnouncement() {
  return RESUMED;
}

/**
 * The spoken sentence for the sound toggle. `on` is boolean-ish: any truthy value
 * means audio was turned on, including the 1/0 a saved preference might supply,
 * and every falsy value (including NaN) means it was turned off.
 */
export function soundAnnouncement(on) {
  return on ? SOUND_ON : SOUND_OFF;
}

/**
 * Dispatcher used by callers that drive all four controls through one path.
 * The pause and resume kinds need no payload at all, while `sound` reads `on`
 * through the guarded helper. Unknown kinds return '' so the caller announces
 * nothing rather than speaking a guess.
 */
export function controlAnnouncement(kind, payload) {
  const p = safePayload(payload);
  if (kind === 'pause') return pauseAnnouncement();
  if (kind === 'resume') return resumeAnnouncement();
  if (kind === 'sound') return soundAnnouncement(read(p, 'on'));
  return '';
}
