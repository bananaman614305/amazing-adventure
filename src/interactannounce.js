// The spoken line for three interactables that previously only showed a toast.
//
// The north gate (open or locked), the notice board, and resting on the bench
// (which jumps the clock to the next phase) all surface their result through a
// toast that fades after three seconds. A toast is never sent to the screen-reader
// live region, so a blind player triggers the interaction and hears nothing. This
// module decides the exact sentence each one speaks, purely from the facts the
// caller already has, so the toast and the announcement are one string rather than
// two copies that can drift apart.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. Every
// export is total -- bad input is guarded rather than thrown, and no result ever
// contains NaN. The only imports are the two pure helpers whose words this module
// reuses: noticeText for the board's standing-dependent sentence and clockLabel
// for the resting line's time.

import { noticeText } from './areas.js';
import { clockLabel } from './daynight.js';

/** The exact toast the gate shows when it stands open. */
const GATE_OPEN = 'The north gate stands open. The market lane is beyond.';

/** The exact toast the gate shows when it is locked. */
const GATE_LOCKED = 'Locked. Halden keeps the brass key — and he tends to lose it.';

// Round 245: while the key errand is under way the shut gate is not "Halden
// keeps the key" any more — he has lost it, or the player has it in hand.
// Same rule as the hint: the old sentence stays for a fresh save.
const GATE_LOCKED_STARTED = 'Locked. Halden has lost his brass key — he says it fell by the crates south-east.';
const GATE_LOCKED_FOUND = 'Locked. You have the brass key; Halden is at his post to take it back.';

/**
 * The spoken sentence for the north gate. `open` is treated as boolean-ish: any
 * truthy value means the gate is open, matching the `isGateOpen` result the
 * caller passes in. `keyStatus` is the optional quests.key step ('started' or
 * 'found' while shut); anything else keeps the original locked sentence.
 */
export function gateAnnouncement(open, keyStatus) {
  if (open) return GATE_OPEN;
  if (keyStatus === 'found') return GATE_LOCKED_FOUND;
  if (keyStatus === 'started') return GATE_LOCKED_STARTED;
  return GATE_LOCKED;
}

/**
 * The spoken sentence for the notice board. Its text already is the full
 * sentence, so this just forwards to `noticeText` unchanged. Guarded because
 * noticeText reads quest state and can throw on a malformed state; in that case
 * we return a safe empty-ish fallback rather than letting the announcement path
 * crash mid-interaction. Real results are never altered or swallowed.
 */
export function noticeAnnouncement(state, standing) {
  try {
    return noticeText(state, standing);
  } catch (e) {
    return '';
  }
}

/**
 * The spoken sentence for resting on the bench. The clock has already jumped to
 * the next phase by the time this is called, so `clockSeconds` is the new time.
 * Non-finite input (NaN, Infinity, undefined) falls back to 0 so the label never
 * contains 'NaN'.
 */
export function restAnnouncement(clockSeconds) {
  const safe = Number.isFinite(clockSeconds) ? clockSeconds : 0;
  return `You rest a while. It is now ${clockLabel(safe)}.`;
}

/**
 * Convenience dispatcher used by callers that handle several interactables through
 * one path. Unknown kinds (and missing payloads) yield '' so the caller can
 * announce nothing rather than throw.
 */
export function interactAnnouncement(kind, payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  if (kind === 'gate') return gateAnnouncement(p.open, p.keyStatus);
  if (kind === 'notice') return noticeAnnouncement(p.state, p.standing);
  if (kind === 'rest') return restAnnouncement(p.clockSeconds);
  return '';
}
