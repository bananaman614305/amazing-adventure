// The spoken sentence for pickups that currently only show a fading toast.
//
// The brass key uses `toast(result.message)` where the ledger uses
// `toastAndSpeak`. Because the key goes through `withAnnouncements`, a blind
// player hears only the generic item diff ("You found ...") and never the
// pickup's own sentence -- the one that says the key is now in the pack. The
// ledger already has its own voice; this module gives the key the same, so a
// caller can drive the visible toast and the live region from one fact instead
// of keeping two copies of the wording that may drift apart.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total, so a malformed payload yields a safe fallback rather
// than a throw in the middle of an interaction, and no result contains NaN.

/** Used when the caller has no usable message to speak. */
const KEY_FALLBACK = 'The brass key is in your pack.';

/** The exact toast the brass key pickup shows. */
const KEY_TOAST = 'Found the Brass Key.';

/**
 * The spoken sentence for the brass key. A real message is trimmed and passed
 * through: the toast text is already a full sentence ("Found the Brass Key."),
 * so the live region says exactly what the sighted player read. Anything that is
 * not a non-blank string falls back to a fixed sentence rather than
 * interpolating a bad value into 'undefined is in your pack'.
 */
export function keyPickupAnnouncement(message) {
  if (typeof message !== 'string') return KEY_FALLBACK;
  const trimmed = message.trim();
  return trimmed.length > 0 ? trimmed : KEY_FALLBACK;
}

/**
 * Coerce an unusable payload to an empty object before reading it. Objects (and
 * only objects, including arrays) are safe property sources; primitives such as
 * 0, 'x', true and Symbol have no message, and reading through them must not
 * throw. Getters can still throw, so the read itself is guarded.
 */
function safePayload(payload) {
  if (!payload || typeof payload !== 'object') return {};
  return payload;
}

/**
 * Dispatch a pickup to its spoken sentence. Unknown kinds return '' so a caller
 * that announces nothing is never made to speak a guess. `payload?.message` is
 * read through the coercion above, so every malformed payload is treated the
 * same as a missing one.
 */
export function pickupAnnouncement(kind, payload) {
  const p = safePayload(payload);
  if (kind === 'key') {
    let message;
    try {
      message = p.message;
    } catch (e) {
      message = undefined;
    }
    return keyPickupAnnouncement(message);
  }
  return '';
}

/**
 * The visible toast and the spoken sentence for one pickup, derived together.
 * The toast is pinned to the exact string the game shows, so this helper lets
 * main.js replace a bare `toast` call without risking a wording change. Unknown
 * kinds produce an empty pair rather than a half-announced result.
 */
export function pickupToastPair(kind, payload) {
  if (kind === 'key') {
    return { toast: KEY_TOAST, spoken: pickupAnnouncement('key', payload) };
  }
  return { toast: '', spoken: '' };
}
