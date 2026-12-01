// The audible cue for an ambient exchange, decided without a GPU.
//
// Round 151 made the overheard conversations speakable to a screen reader, and
// the plaza hears them as typed words in the live region. A hearing player
// gets nothing: two NPCs carry on a whole exchange and the courtyard stays
// silent. Round 151 could not fix that — the audio system speaks in a closed
// set of named cues (talk, choose, close, pickup, quest, refuse, work), and an
// ambient pair needed its own thing.
//
// The problem is small enough to be one export: a cue is just "a short sound,
// played when an exchange starts or advances, loud enough to say something is
// happening and quiet enough to never startle." The cue should not be a voice —
// the pair already has words on screen — so it is a warm, soft little tone that
// belongs to the evening rather than to any one speaker. And it should only
// play when the player can actually hear the exchange, because a cue that fires
// while the pair is out of earshot is the same bug as a sound that starts on its
// own.
//
// So this module owns three tiny decisions and nothing else: which cue the
// ambience speaks, how loud it is, and whether a spot is close enough for the
// cue to be fair. Everything is pure (no Three.js, no DOM, no clock, no
// Math.random) and seeded, so two runs cue the same pair at the same moment, and
// a screenshot or a test compares the numbers, not the timing.

/** Which cue the ambient exchange plays. Warm and soft so it sits under a
 *  conversation rather than shouting over it; it is a marker, not a voice. */
export const AMBIENT_CUE = 'work';

/**
 * Loudness for the ambient cue. Kept at the quiet end of the cue table so an
 * overheard pair never competes with the dialogue cues; the same fixed value on
 * every exchange is what makes it read as "the same kind of thing" each time.
 */
export const AMBIENT_CUE_GAIN = 0.05;

/**
 * Distance within which the cue is fair. The pair's words only appear when the
 * player is inside the same earshot, so the cue and the text must fire on the
 * same radius or one of them is a lie: a cue heard with nothing on screen, or
 * words on screen with no sound. 5 m matches ambient.js's own canOverhear.
 */
export const AMBIENT_CUE_RANGE = 5;

/**
 * True when the player is close enough for the exchange to cue, i.e. inside the
 * same earshot the words use. Junk input (missing or non-finite coordinates)
 * answers false rather than throwing, so a broken player position never cues a
 * conversation across the plaza.
 */
export function canAmbientCue(position, playerPosition, range = AMBIENT_CUE_RANGE) {
  if (!position || typeof position !== 'object'
    || !Number.isFinite(Number(position.x)) || !Number.isFinite(Number(position.z))) {
    return false;
  }
  if (!playerPosition || typeof playerPosition !== 'object'
    || !Number.isFinite(Number(playerPosition.x)) || !Number.isFinite(Number(playerPosition.z))) {
    return false;
  }
  const r = Number.isFinite(Number(range)) && Number(range) > 0 ? Number(range) : AMBIENT_CUE_RANGE;
  return Math.hypot(position.x - playerPosition.x, position.z - playerPosition.z) <= r;
}
