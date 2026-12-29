// The sound of walking on wet stone: how a footstep's filter and gain shift
// once the shower has soaked the ground.
//
// Round 247 gave the rain a voice. The ground under it already carries the
// weather visually -- the wetness look and puddles come from surfaceWetness()
// in wetness.js -- and the footsteps already change colour by surface (stone,
// lane, terrace, grass in audio.js's FOOTSTEP_SURFACES). What is missing is the
// third piece: a step on wet paving should read as a brighter, wetter slap
// than a step on dry paving of the same area, so a blind player hears the
// shower arrive underfoot and a sighted player's ears agree with the glossy
// stone their eyes see.
//
// Three decisions.
//
// 1. It is a multiplier over the surface entry, not a new table. audio.js owns
//    the per-surface filter values; this module takes that entry as its `base`
//    and returns the adjusted copy, so the wet shift applies identically to
//    every surface and nothing here has to know what a "lane" is.
//
// 2. Wet steps are brighter and a touch louder, never resonant. Water films
//    the stone, so the transient reads higher: the cutoff rises by
//    WET_STEP_CUTOFF_RISE * wetness, the Q drops by WET_STEP_Q_DROP * wetness
//    (damp stone rings less), and the gain rises by WET_STEP_GAIN_RISE *
//    wetness (the splash adds a little level). The gain rise stays under the
//    MAX_CUE_GAIN ceiling audio.js applies after this module.
//
// 3. Importless, so audio.js can import it without a cycle. Pure by
//    construction: no Three.js, no DOM, no clock reads, no Math.random. Every
//    export is total -- a non-finite wetness reads as dry (0), a non-finite
//    base field is passed through untouched rather than turned into NaN, and
//    wetness is clamped to [0, 1].

/** Cutoff multiplier rise at full wetness (cutoff * (1 + 0.45)). */
export const WET_STEP_CUTOFF_RISE = 0.45;

/** Q drop at full wetness (q * (1 - 0.25)), floored at WET_STEP_MIN_Q. */
export const WET_STEP_Q_DROP = 0.25;

/** Gain multiplier rise at full wetness (gain * (1 + 0.18)). */
export const WET_STEP_GAIN_RISE = 0.18;

/** The Q never falls below this, so a wet step keeps some shape. */
export const WET_STEP_MIN_Q = 0.2;

/** Wetness at or below this is dry: the ground has not been soaked yet. */
export const WET_STEP_DRY_FLOOR = 0.05;

const finite = (value) => typeof value === 'number' && Number.isFinite(value);

/** Reads one base field through a guard so a throwing getter cannot escape. */
function readBase(base, key) {
  try {
    if (!base || typeof base !== 'object') return undefined;
    return base[key];
  } catch (e) {
    return undefined;
  }
}

/** Multiplies a finite field, passing anything else through untouched. */
function shifted(value, factor) {
  return finite(value) ? value * factor : value;
}

/**
 * Apply the wetness shift to a surface entry `{ cutoff, q, gain }`.
 * Returns a new plain object `{ cutoff, q, gain, wet }` where `wet` is the
 * clamped wetness actually applied (0 when dry or on junk). Total: junk
 * wetness is dry, junk base fields are returned unchanged.
 */
export function wetFootstep(base, wetness) {
  const raw = finite(wetness) ? Math.min(1, Math.max(0, wetness)) : 0;
  const wet = raw <= WET_STEP_DRY_FLOOR ? 0 : raw;
  const cutoff = shifted(readBase(base, 'cutoff'), 1 + WET_STEP_CUTOFF_RISE * wet);
  const qRaw = readBase(base, 'q');
  const q = finite(qRaw) ? Math.max(WET_STEP_MIN_Q, qRaw * (1 - WET_STEP_Q_DROP * wet)) : qRaw;
  const gain = shifted(readBase(base, 'gain'), 1 + WET_STEP_GAIN_RISE * wet);
  return { cutoff, q, gain, wet };
}

/**
 * Whether a step at this wetness should be treated as wet at all. Same input
 * rule as wetFootstep.
 */
export function wetStepActive(wetness) {
  return wetFootstep(null, wetness).wet > 0;
}
