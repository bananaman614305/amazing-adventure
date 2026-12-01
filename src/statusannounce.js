// The spoken line for four status updates that previously only showed a toast.
//
// WebGL context restoration, the toll-ledger pickup, the touch 'Save now' button
// and the P key that flips adaptive resolution all surface their result through a
// toast that fades after three seconds. A toast is never sent to the screen-reader
// live region, so a blind player acts and hears nothing: the graphics come back
// unseen, a save looks like nothing happened, and the quality tier changes in
// silence. This module decides the exact sentence each one speaks, purely from the
// facts the caller already has, so the toast and the announcement stay one string
// rather than two copies that can drift apart.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. Every
// export is total -- bad input is guarded rather than thrown, and no result ever
// contains NaN. The ledger line forwards the message the caller was already going
// to toast instead of inventing one, and falls back to a neutral sentence rather
// than claiming anything about game state it cannot see.

/** The exact toast the game shows once the WebGL context is restored. */
const RESTORED = 'The graphics are back.';

/** The exact toast the save path shows after a successful write. */
const SAVE = 'Progress saved.';

/** The exact toasts the P key shows for each adaptive-resolution state. */
const ADAPTIVE_ON = 'Adaptive resolution on.';
const ADAPTIVE_OFF = 'Adaptive resolution off — fixed at native.';

/** The neutral sentence used when no usable ledger message was supplied. */
const LEDGER_FALLBACK = 'The toll ledger is tucked away.';

/**
 * The spoken sentence for a restored WebGL context. The caller only announces this
 * after the context actually comes back, so there is nothing to decide here beyond
 * the wording itself.
 */
export function restoredAnnouncement() {
  return RESTORED;
}

/** The spoken sentence for a completed save. */
export function saveAnnouncement() {
  return SAVE;
}

/**
 * The spoken sentence for the adaptive-resolution toggle. `on` is treated as
 * boolean-ish: any truthy value means adaptive resolution is on, matching the
 * boolean the caller passes in.
 */
export function adaptiveAnnouncement(on) {
  return on ? ADAPTIVE_ON : ADAPTIVE_OFF;
}

/**
 * The spoken sentence for picking up the toll ledger. The caller already has the
 * message it is about to toast, so we forward that sentence trimmed of surrounding
 * whitespace rather than inventing a second account of what happened. Anything
 * that is not a nonempty string (null, a number, an empty or blank string) falls
 * back to a neutral line that claims nothing about quest or inventory state, so the
 * announcement path never emits 'undefined' or an empty live-region update.
 */
export function ledgerAnnouncement(message) {
  if (typeof message === 'string') {
    const trimmed = message.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return LEDGER_FALLBACK;
}

/**
 * Convenience dispatcher used by callers that handle several status updates through
 * one path. Unknown kinds yield '' so the caller can announce nothing rather than
 * throw, and a malformed payload (null, a non-object, or wrong-typed fields) is
 * coerced to a safe object so no branch ever reads through undefined.
 */
export function statusAnnouncement(kind, payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  if (kind === 'restored') return restoredAnnouncement();
  if (kind === 'save') return saveAnnouncement();
  if (kind === 'adaptive') return adaptiveAnnouncement(p.on);
  if (kind === 'ledger') return ledgerAnnouncement(p.message);
  return '';
}