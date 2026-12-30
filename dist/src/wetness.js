// How rain wets the stone ground and then dries, decided without a GPU.
//
// Round 122 added live rain, but the plaza and lane stone never looked wetter
// for having been rained on: puddles, wet streaks and mist all read as "it
// rained earlier" and never respond to the shower that is falling right now.
// This module turns the recent rain history into a single wetness number, so
// `world.js` can darken and gloss the plaza and lane floors in place -- no
// extra draw calls, just a roughness and tint write on the two materials that
// already exist.
//
// Three decisions are worth the words.
//
// 1. Wetness is a recent-rain average, not an instantaneous value. A single
//    frame of rain should not flash the stone glossy; the ground only looks wet
//    once a shower has been falling for a while. So surfaceWetness() averages
//    rainIntensityAt() over the last WETNESS_LOOKBACK_SECONDS seconds, weighting
//    recent rain more than old rain with an exponential decay (WETNESS_DRY_TAU).
//    The averaging window is short enough that the ground dries within a minute
//    of the rain stopping, which is what reads as "damp stone" rather than "a
//    lake".
//
// 2. It is analytic in the clock, with no mutable state. The wetness for a given
//    second is a pure function of the seconds around it, so a harness that calls
//    setClock() and ordinary play that advances the clock frame by frame derive
//    the same number. There is no separate "wetness accumulator" to drift or to
//    reset on a tier flip; re-deriving from the clock is the whole mechanism.
//
// 3. It is cheap and always on. Wetting two existing materials costs one
//    roughness and one tint write per paint, no geometry and no draw call, so
//    wetnessEnabled() returns true on every tier including low. The rain itself
//    is what drops on low; the damp ground it left behind stays, which is the
//    honest reading of a shower that already passed.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no Math.random.
// It imports only from `./weather.js` (rainIntensityAt and its cycle). Every
// export is total -- it guards junk input and never yields NaN or Infinity.
import { rainIntensityAt } from './weather.js';

/** How far back the wetness lookback reaches, in seconds. */
export const WETNESS_LOOKBACK_SECONDS = 24;

/** How many rain samples the lookback takes. */
export const WETNESS_SAMPLES = 16;

/** Exponential decay time constant for the lookback weights, in seconds. */
export const WETNESS_DRY_TAU = 6;

/** Multiplier turning the weighted rain average into a wetness fraction. */
export const WETNESS_GAIN = 2.2;

/** Floor on the wet roughness, so a soaked stone never reads as a mirror. */
export const WETNESS_MIN_ROUGHNESS = 0.16;

/** How much of the base roughness the wetness can remove. */
export const WETNESS_ROUGHNESS_DROP = 0.45;

/** How much the stone tint darkens at full wetness. */
export const WETNESS_TINT_DROP = 0.14;

/** Wetness below which the ground counts as dry. */
export const WETNESS_THRESHOLD = 0.02;

/** Opacity a puddle wears when the ground is fully soaked. */
export const PUDDLE_WET_OPACITY = 0.85;

/** Opacity a puddle wears when the ground is dry. */
export const PUDDLE_DRY_OPACITY = 0.0;

/** Scale factor a puddle wears when the ground is fully soaked. */
export const PUDDLE_WET_SCALE = 1.0;

/** Scale factor a puddle wears when the ground is dry. */
export const PUDDLE_DRY_SCALE = 0.55;

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampNumber(value, lo, hi) {
  if (!finiteNumber(value)) return lo;
  return Math.min(hi, Math.max(lo, value));
}

/**
 * The wetness fraction for the ground at this clock second, in [0, 1].
 *
 * It is the WETNESS_GAIN-scaled, clamped weighted average of
 * rainIntensityAt(seconds - age) over WETNESS_SAMPLES ages spread evenly
 * across the open interval (0, WETNESS_LOOKBACK_SECONDS), each weighted by
 * exp(-age / WETNESS_DRY_TAU). Recent rain weighs more than old rain, so the
 * number rises while it is showering and falls once it stops.
 *
 * A non-finite second reads as 0 (dry), so a junk clock can never paint the
 * plaza glossy. rainIntensityAt() wraps the cycle internally, so an arbitrarily
 * large finite second cannot produce NaN here.
 */
export function surfaceWetness(seconds) {
  if (!finiteNumber(seconds)) return 0;
  let weightedRain = 0;
  let totalWeight = 0;
  const n = WETNESS_SAMPLES;
  const lookback = WETNESS_LOOKBACK_SECONDS;
  for (let i = 0; i < n; i += 1) {
    // N points spread evenly across the open interval (0, lookback): i/(n+1)
    // would skip the endpoints, which is what "in (0, lookback)" asks for.
    const age = ((i + 1) / (n + 1)) * lookback;
    const weight = Math.exp(-age / WETNESS_DRY_TAU);
    if (!Number.isFinite(weight)) continue;
    const rain = rainIntensityAt(seconds - age);
    if (!Number.isFinite(rain)) continue;
    weightedRain += rain * weight;
    totalWeight += weight;
  }
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) return 0;
  const average = weightedRain / totalWeight;
  if (!Number.isFinite(average)) return 0;
  const wetness = average * WETNESS_GAIN;
  if (!Number.isFinite(wetness)) return 0;
  return Math.min(1, Math.max(0, wetness));
}

/**
 * The finish the plaza and lane floors should wear at this clock second.
 *
 * Returns `{ wetness, roughness, tint }`:
 *   - `wetness` is surfaceWetness(seconds);
 *   - `roughness` is the base roughness pulled toward WETNESS_MIN_ROUGHNESS by
 *     the wetness, clamped into [WETNESS_MIN_ROUGHNESS, 1]. A non-finite base
 *     roughness reads as 0.8 so a junk material never goes mirror-flat or
 *     mirror-glossy;
 *   - `tint` is 1 - WETNESS_TINT_DROP * wetness, a darkening factor in
 *     [0.86, 1] for the stone colour.
 *
 * The object is a plain value; callers write its fields onto their materials.
 */
export function wetFloorFinish(seconds, baseRoughness) {
  return floorFinishForWetness(surfaceWetness(seconds), baseRoughness);
}

/**
 * The same finish from an already-chosen wetness rather than a clock second.
 *
 * Round 256: a floor does not have to take the open-sky wetness. The roofed
 * lane floor (src/raincover.js) hands this its own covered wetness, so both
 * floors share one recipe and cannot drift apart. The wetness is clamped into
 * [0, 1] and junk reads as dry (wetness 0) with the base roughness fallback.
 */
export function floorFinishForWetness(rawWetness, baseRoughness) {
  const wetness = finiteNumber(rawWetness) ? Math.min(1, Math.max(0, rawWetness)) : 0;
  const base = finiteNumber(baseRoughness) ? baseRoughness : 0.8;
  let roughness = base * (1 - WETNESS_ROUGHNESS_DROP * wetness);
  if (!Number.isFinite(roughness)) roughness = 0.8;
  roughness = clampNumber(roughness, WETNESS_MIN_ROUGHNESS, 1);
  let tint = 1 - WETNESS_TINT_DROP * wetness;
  if (!Number.isFinite(tint)) tint = 1;
  tint = Math.min(1, Math.max(1 - WETNESS_TINT_DROP, tint));
  return { wetness, roughness, tint };
}

/**
 * Whether the wet-floor finish runs at this quality tier.
 *
 * The finish is a material property write with no geometry and no draw call, so
 * it costs nothing to keep on the low tier. Dropping it would leave the stone
 * glossy-dry under a shower that just passed, which reads as a bug rather than
 * a performance saving, so it stays on.
 */
/**
 * The opacity a rain puddle should wear at this wetness, in [0, 1].
 */
export function puddleOpacity(wetness) {
  const w = finiteNumber(wetness) ? Math.min(1, Math.max(0, wetness)) : 0;
  const value = PUDDLE_DRY_OPACITY + (PUDDLE_WET_OPACITY - PUDDLE_DRY_OPACITY) * w;
  if (!Number.isFinite(value)) return PUDDLE_DRY_OPACITY;
  return Math.min(1, Math.max(0, value));
}

/**
 * The scale factor a rain puddle should wear at this wetness, in [0, 1].
 */
export function puddleSizeFactor(wetness) {
  const w = finiteNumber(wetness) ? Math.min(1, Math.max(0, wetness)) : 0;
  const value = PUDDLE_DRY_SCALE + (PUDDLE_WET_SCALE - PUDDLE_DRY_SCALE) * w;
  if (!Number.isFinite(value)) return PUDDLE_DRY_SCALE;
  return Math.min(1, Math.max(0, value));
}

/**
 * Whether a rain puddle field should be visible at this wetness and tier.
 */
export function puddleRainActive(wetness, tier) {
  const w = finiteNumber(wetness) ? wetness : 0;
  return tier !== 'low' && w >= WETNESS_THRESHOLD;
}

export function wetnessEnabled(tier) {
  return true;
}

// The plaza lamp streaks are a mirror on the stone: a dry slab scatters the
// lamp light in every direction and shows no long reflection at all, while rain
// leaves a slick film that lets the lamp smear along the paving. Round 125 ties
// the streak to the same recent-rain wetness the floors and puddles use, so the
// reflection fades in as a shower soaks the stone and fades out as it dries.
// Two pure decisions keep that story testable without a GPU.

/**
 * The opacity a lamp streak should wear for a given wetness and phase strength.
 *
 * The authored phase strength sets how bright a lit lamp's streak may be; the
 * wetness scales it because the stone, not the lamp, decides whether there is
 * anything to reflect. Dry ground gives exactly zero. Junk input reads as dry,
 * and the result is always finite and inside [0, 1].
 */
export function wetStreakOpacity(wetness, phaseStrength) {
  if (!finiteNumber(wetness) || !finiteNumber(phaseStrength)) return 0;
  const w = Math.min(1, Math.max(0, wetness));
  const value = phaseStrength * w;
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Whether a lamp streak field should draw at this wetness and tier.
 *
 * It is an extra additive quad per lamp, so the low tier drops it: there the
 * floors still darken for the rain, but the mirroring slabs do not cost a draw
 * call. The threshold also hides the field on the first trace of damp, before
 * the stone is slick enough to mirror anything. Junk wetness reads as dry.
 */
export function wetStreakVisible(wetness, tier) {
  return tier !== 'low' && Number.isFinite(wetness) && wetness >= WETNESS_THRESHOLD;
}
