// The wick round's time window, in one place.
//
// Round 60 gave Mara a chore that src/state.js only accepts at dusk or night:
// trimWicks refuses every other phase id. But every player-facing sentence
// written for the round said only "at dusk". A player who reached the plaza
// after dark therefore read that the window had closed, when in fact the night
// phase was still open and the chore could be walked. The guard and the prose
// had quietly drifted apart.
//
// The fix is to make the set of open phases, the predicate over it and the
// phrase the dialogue, journal and objective all quote live here together. A
// future round changes the window once and every sentence follows; no caller
// can re-type "at dusk" and fork the truth again.
//
// This module is pure: no DOM, no Three.js, no clock reads, no Math.random.
// Every export is total — a junk phase is answered with false, never a throw
// and never a NaN.

/**
 * The phase ids in which the wick round may be walked, in clock order. Frozen
 * so a caller cannot mutate the window out from under a later read, and kept to
 * exactly the two ids state.js already accepts, so the two can never disagree
 * without a test noticing.
 */
export const WICK_WINDOW_PHASES = Object.freeze(['dusk', 'night']);

/**
 * The prepositional phrase every sentence about the window shares: the only
 * wording for the window in the whole game. It is deliberately "at dusk or
 * later in the night" rather than "at dusk" so a player already in the night
 * phase knows the round is still open. Frozen for the same reason as the
 * phases: one owner, no copies.
 */
export const WICK_WINDOW_PHRASE = 'at dusk or later in the night';

/**
 * Whether the wick round is open in the given phase.
 *
 * Strict equality on purpose: the phase always arrives as one of the lowercase
 * ids the clock emits, and coercing anything (a String object, a proxy with a
 * valueOf that lies, ' DUSK ') would let a non-phase in. A value that is not
 * one of the exact ids — undefined, null, a number, an object, 'DUSK', 'Dawn',
 * NaN — is simply not an open phase. Because strict equality never coerces, a
 * hostile object handed in here cannot even run a trap, so the predicate cannot
 * throw.
 */
export function wickWindowOpen(phase) {
  return phase === 'dusk' || phase === 'night';
}

/**
 * A standalone sentence for a refusal or toast, built from the one phrase so it
 * cannot drift from the guard. The caller drops this straight into a message.
 * "when the lanterns are lit" is the wording the dialogue's reminder line uses,
 * so the refusal and the reminder agree on the reason the window is lit.
 */
export function wickWindowSentence() {
  return `The wick round is walked ${WICK_WINDOW_PHRASE}, when the lanterns are lit.`;
}
