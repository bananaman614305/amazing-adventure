// The spoken line for a time-of-day change.
//
// When the clock crosses into dusk or dawn, the game changes the whole scene:
// the plaza lamps come up, the lane lanterns either burn or stay dark, and at
// dawn the previous night's lanterns and wick round reset for the coming night.
// A sighted player reads all of that from the toast that appears for three
// seconds, but the toast is never sent to the screen-reader live region, so a
// blind player crosses the day boundary in silence and has no idea the world
// changed around them.
//
// This module decides, purely from the transition facts the caller already has,
// the one sentence that says what changed. It never reads the clock, the DOM or
// the world: the caller passes in the phase it moved to and the two reset
// results, and gets back the sentence (or an empty string when nothing worth
// saying happened). Keeping the wording here, next to the reset messages it
// describes, is what lets a test hold it to the same words the toast shows.

/** The dusk sentence, phrased from whether the lane lanterns are alight. */
export function duskAnnouncement(laneLanternsShouldGlow) {
  return laneLanternsShouldGlow
    ? 'Dusk. The lane lanterns are burning.'
    : 'Dusk. The plaza lamps are lit; the lane lanterns are still dark.';
}

/** The two halves of the dawn sentence, kept together so both resets are heard. */
const LANE_DAWN = 'Dawn. The lane lanterns have burned out and want lighting again tonight.';
// Dawn reopens the round rather than closing it: wicksAtDawn clears the trim
// flag so tonight's round can be walked again. "Walked for tonight" read as
// "already done", the opposite of what the reset means, so it now says so.
const WICK_DAWN = 'The plaza lanterns are out; the wick round is open again tonight.';

/**
 * The dawn sentence, phrased from the two resets the transition applied.
 * Both resets are common: a player who lights the lane and walks the wick round
 * overnight expects to hear that both chores need doing again, so the two halves
 * are joined when both flags were cleared rather than the first shadowing the
 * second. Single resets keep their earlier wording.
 */
export function dawnAnnouncement(dawnReset, wicksReset) {
  if (dawnReset) return wicksReset ? `${LANE_DAWN} ${WICK_DAWN}` : LANE_DAWN;
  if (wicksReset) return `Dawn. ${WICK_DAWN}`;
  return 'Dawn.';
}

/**
 * The spoken line for a move into `toPhase`.
 *
 * Returns '' for any phase that is not dusk or dawn: a change into day, night
 * or any other phase carries no message of its own here, and inventing one
 * would put words in the world's mouth. Non-string phases are treated as
 * unknown and likewise return '', so the caller can pass whatever the phase
 * lookup produced without guarding first.
 */
export function phaseAnnouncement(toPhase, { laneLanternsShouldGlow = false, dawnReset = false, wicksReset = false } = {}) {
  if (toPhase === 'dusk') return duskAnnouncement(!!laneLanternsShouldGlow);
  if (toPhase === 'dawn') return dawnAnnouncement(!!dawnReset, !!wicksReset);
  return '';
}