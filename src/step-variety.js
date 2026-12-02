// Pure footstep timbre variety: decides how one step should sound from how fast
// the walker is moving and how long their stride is.
//
// Today every footstep is the same filtered-noise thud. The only variation is a
// +/-180 Hz lowpass nudge driven by a 0/1 `variant` flag, so a walk and a run
// sound identical, the player and a distant villager sound identical, and the ear
// gets no information at all about pace. This module derives the *timbre* of a
// single step from the walker's pace and stride, and derives it with no random
// numbers whatsoever: the same walker at the same pace always gets the same step.
// That is what makes the result unit-testable, and it is also what makes it
// reproducible in a browser check, where a hidden `Math.random` would make the
// evidence object differ from run to run.
//
// Pace is a plain ratio, speed over the reference walk speed, optionally scaled by
// the ratio of the reference stride to the walker's actual stride. A walker who
// takes longer strides at the same speed has a lower cadence, which is the whole
// point of passing a stride length in. The ratio is returned unclamped so a caller
// can see that someone was genuinely running at 1.67; clamping happens only where
// a scale is derived from it, because a scale must stay inside its documented
// range while the raw pace must stay honest.
//
// The `rateScale` contract: metadata only, consumed by nothing. `createStepClock`
// in audio.js advances by distance, not by time, so the game's cadence already
// follows ground covered — a walker covering twice the ground fires twice the
// steps, and pushing into a wall fires none. A time-based steps-per-second layer
// would count the very same pace twice, so the contract is that NO consumer may
// derive timing from `rateScale`: it exists so the step report can show the full
// pace picture in one object (browser checks read it as evidence variety was
// computed), and because the step clock's `stride` argument is the natural place
// a future caller would express cadence — by passing a different stride, never by
// multiplying this scale into the clock. If someone changes the clock's meaning
// or wires `rateScale` into it, the guard tests in tests/step-variety.test.mjs
// and tests/audio.test.mjs fail loudly. This module deliberately does not import
// audio.js; that would be a cycle.
//
// No Three.js, no DOM, no clock reads, no imports. Every export is total: junk,
// missing, NaN and Infinity inputs return finite, sensible values and never throw.
// "Missing" includes an explicit `null`, or any other non-object (a number, string,
// boolean, array or function) handed to `stepVariety` where its options object
// belongs: each is treated exactly like calling it with no argument at all.

/** Pace ratio at or below which a step is a "plod" (t = 0). */
export const STEP_PACE_FLOOR = 0.7;

/** Pace ratio at or above which a step is a "sprint" (t = 1). */
export const STEP_PACE_CEIL = 1.3;

/** Shortest runner's stride multiplier. */
export const STRIDE_SCALE_MIN = 0.9;

/** Longest walker's stride multiplier. */
export const STRIDE_SCALE_MAX = 1.12;

/** Darkest timbre multiplier (heavy, slow). */
export const STEP_CUTOFF_MIN_SCALE = 0.85;

/** Brightest timbre multiplier (fast, long). */
export const STEP_CUTOFF_MAX_SCALE = 1.25;

/** Quietest step multiplier. */
export const STEP_GAIN_MIN_SCALE = 0.92;

/** Loudest step multiplier. */
export const STEP_GAIN_MAX_SCALE = 1.08;

/** Slowest cadence multiplier. */
export const STEP_RATE_MIN_SCALE = 0.9;

/** Fastest cadence multiplier. */
export const STEP_RATE_MAX_SCALE = 1.1;

/** One place to read the reference walk speed and stride so the audio and NPC
 *  callers cannot drift apart. */
export const STEP_REFERENCE = Object.freeze({ walkSpeed: 4.2, stride: 1.35 });

// Every normalisation goes through here. A non-finite value maps to 0 rather than
// propagating NaN into a scale, and the result is clamped to the unit interval so
// t is always a usable 0..1 mix factor.
function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

// Linear mix between two documented endpoints. Kept private so no caller can ask
// for a scale outside the range the constants promise.
function mix(min, max, t) {
  return min + t * (max - min);
}

/**
 * Total. speed/walkSpeed in m/s, strideLength in metres. Returns
 * `{ pace, source }` where pace is the unclamped ratio and source is `'stride'`
 * when a usable stride was applied, `'speed'` otherwise. A missing, non-finite or
 * non-positive walkSpeed falls back to STEP_REFERENCE.walkSpeed; a missing,
 * non-finite or non-positive speed is treated as the reference walk speed (pace
 * exactly 1); a junk strideLength is simply ignored.
 */
export function stepPace(speed, walkSpeed, strideLength) {
  const ref = STEP_REFERENCE.walkSpeed;
  const w = Number(walkSpeed);
  const base = Number.isFinite(w) && w > 0 ? w : ref;
  const s = Number(speed);
  const actual = Number.isFinite(s) && s > 0 ? s : base;
  const stride = Number(strideLength);
  if (Number.isFinite(stride) && stride > 0) {
    return { pace: (actual / base) * (STEP_REFERENCE.stride / stride), source: 'stride' };
  }
  return { pace: actual / base, source: 'speed' };
}

/**
 * Total. Derives one step's timbre from `{ speed, walkSpeed, strideLength,
 * variant }`. Returns a frozen `{ pace, strideScale, cutoffScale, gainScale,
 * rateScale, variant, source }`. A walker at the reference speed with the
 * reference stride lands on pace exactly 1, which is the midpoint of every scale
 * range; the ranges are deliberately not all centred on 1 (the cut-off sits at
 * 1.05 there, the stride at 1.01), so pace 1 means "the neutral walk", not "all
 * scales equal 1". Only `gainScale` and `rateScale` are exactly 1 at that pace.
 * `variant` is normalised to exactly 0 or 1.
 *
 * When no stride is passed, the pace is simply speed over walkSpeed, and any pace
 * other than 1 moves every scale away from its midpoint — `gainScale` included.
 * So a no-stride call with speed different from walkSpeed is NOT a
 * loudness-preserving identity: it ramps `gainScale` linearly from
 * STEP_GAIN_MIN_SCALE at or below the pace floor to STEP_GAIN_MAX_SCALE at or
 * above the pace ceil, just as it ramps the other scales. Only pace exactly 1
 * restores the neutral walk, and only `gainScale` and `rateScale` are literally
 * 1 there; the other two keep their documented midpoint offsets.
 *
 * `rateScale` is metadata only: it is computed, frozen and returned so the step
 * report shows the full pace picture and a browser check can prove variety was
 * derived, but nothing in the game consumes it (see the header for why cadence
 * must stay distance-driven). Treat it as evidence, never as an input.
 */
export function stepVariety(options = {}) {
  // `= {}` only covers `undefined`, so an explicit `null` (or a number, string,
  // boolean, array or function) would otherwise throw on destructuring. The header
  // promises totality, so anything that is not a usable object is treated exactly
  // like the missing-argument case: fall back to an empty options object. Arrays
  // and functions can be destructured, but reading properties off them is not the
  // caller's contract, so they are junk here too.
  const opts = options !== null && typeof options === 'object' && !Array.isArray(options)
    ? options
    : {};
  const { speed, walkSpeed, strideLength, variant } = opts;
  const { pace, source } = stepPace(speed, walkSpeed, strideLength);
  // Clamp the pace into the documented floor..ceil window before normalising, so
  // a plod pins to t = 0 and a sprint pins to t = 1 while `pace` above still
  // reports the honest ratio.
  const clamped = Math.min(STEP_PACE_CEIL, Math.max(STEP_PACE_FLOOR, pace));
  const t = clamp01((clamped - STEP_PACE_FLOOR) / (STEP_PACE_CEIL - STEP_PACE_FLOOR));
  return Object.freeze({
    pace,
    strideScale: mix(STRIDE_SCALE_MIN, STRIDE_SCALE_MAX, t),
    cutoffScale: mix(STEP_CUTOFF_MIN_SCALE, STEP_CUTOFF_MAX_SCALE, t),
    gainScale: mix(STEP_GAIN_MIN_SCALE, STEP_GAIN_MAX_SCALE, t),
    rateScale: mix(STEP_RATE_MIN_SCALE, STEP_RATE_MAX_SCALE, t),
    variant: variant === 1 ? 1 : 0,
    source
  });
}