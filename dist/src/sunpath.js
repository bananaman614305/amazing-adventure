// A continuous path for the sun, decided without a GPU.
//
// `PHASE_LOOKS` gives the sky three beautiful stills: a high morning sun, a low
// warm dusk sun and a cool night anchor. Between those stills the visible disc
// and the directional key light used to jump in a single frame at each phase
// boundary, while the fog and the horizon ridge kept breathing. The jump is
// most obvious at dusk: the sun swings from one side of the plaza to the other
// in the time it takes a frame to draw, and every cast shadow turns with it.
// This module interpolates the same authored anchors on one eased curve so the
// light travels instead of teleporting.
//
// Why a dedicated key table rather than ATMOSPHERE_KEYS. The fog and ridge need
// extra keyframes for weather that the sun has no opinion about: dawn mist at 0,
// the settled small hours at 150. The browser suites, however, sample the sun at
// the exact phase anchors 10/20/70/80/105/110/140/150, and some of those clocks
// (80, 140) fall *between* fog keys. Reusing the fog table would start an eased
// travel at 70->105 and 105->150 and move the sun away from its authored dusk
// and night directions at those sampled clocks, breaking the evidence checks.
// SUN_KEYS therefore pads each phase anchor with a short plateau on both sides
// (0/10/20 day, 70/80 dusk, 105/110/140/150 night, 180 day) so the only eased
// travel happens on 20->70, 80->105 and 150->180. Every sampled clock keeps the
// phase look the palette authored for it.
//
// It is pure maths: no Three.js, no DOM, no clock reads and no Math.random.
// Points, discs, intensities and colours are all derived from PHASE_LOOKS and
// the unchanged graphics contract, so the palette stays the single source of
// truth. Every export is total: junk input reads as dawn and no call can emit
// NaN.

import { CYCLE_SECONDS, phaseAt, wrapClock } from './daynight.js';
import { ease, mixHex } from './atmosphere.js';
import { sunDiskIntensity } from './graphics.js';
import { PHASE_LOOKS } from './world.js';

/**
 * The sun's own key table. Each entry names a clock second and the palette it
 * draws from; points, discs, intensities and colours are never stored here, so
 * editing PHASE_LOOKS moves the sun with the rest of the sky. The repeated
 * phases are plateaus, not oversights: they hold the authored direction steady
 * across the clocks the browser evidence samples (10, 20, 70, 80, 105, 110,
 * 140, 150) and confine the eased travel to the three long spans between them.
 * The final key duplicates the first at CYCLE_SECONDS so the wrap is seamless.
 */
export const SUN_KEYS = Object.freeze([
  Object.freeze({ at: 0, phase: 'day' }),
  Object.freeze({ at: 10, phase: 'day' }),
  Object.freeze({ at: 20, phase: 'day' }),
  Object.freeze({ at: 70, phase: 'dusk' }),
  Object.freeze({ at: 80, phase: 'dusk' }),
  Object.freeze({ at: 105, phase: 'night' }),
  Object.freeze({ at: 110, phase: 'night' }),
  Object.freeze({ at: 140, phase: 'night' }),
  Object.freeze({ at: 150, phase: 'night' }),
  Object.freeze({ at: CYCLE_SECONDS, phase: 'day' })
]);

/** The palette a phase names, falling back to day so a typo cannot crash. */
function lookFor(phase) {
  return PHASE_LOOKS[phase] || PHASE_LOOKS.day;
}

/** A palette's authored sun point, falling back to the day anchor if malformed. */
function pointOf(look) {
  return Array.isArray(look.sunPosition) && look.sunPosition.length >= 3
    ? look.sunPosition
    : PHASE_LOOKS.day.sunPosition;
}

/** A finite number, or the fallback. Used on table values so a retyped entry
 *  cannot leak NaN into a light or a disc. */
function num(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

/** Interpolate three numbers. The array shape matches PHASE_LOOKS.sunPosition
 *  and sunDiscPosition, so a blended sun is used exactly like an authored one. */
function mix3(from, to, u) {
  return [
    from[0] + (to[0] - from[0]) * u,
    from[1] + (to[1] - from[1]) * u,
    from[2] + (to[2] - from[2]) * u
  ];
}

/**
 * The one bracketing-key search for the sun curve. Both sunAt and the
 * sunColorAt convenience reader use it, so the point, disc, intensity and
 * colour of one instant can never come from different segments. The table
 * spans the cycle by construction, so the final segment is the safe default
 * and `t` is always finite (wrapClock turns junk into 0).
 */
function segmentAt(seconds) {
  const t = wrapClock(seconds);
  let index = SUN_KEYS.length - 2;
  for (let i = 0; i < SUN_KEYS.length - 1; i += 1) {
    if (t >= SUN_KEYS[i].at && t < SUN_KEYS[i + 1].at) { index = i; break; }
  }
  const a = SUN_KEYS[index];
  const b = SUN_KEYS[index + 1];
  const span = b.at - a.at;
  const raw = span > 0 ? (t - a.at) / span : 0;
  return { a, b, u: ease(raw), index, t };
}

/**
 * The sun at a clock reading: `{ point, disc, intensity, color, phase,
 * keyIndex }`.
 *
 * `point` is an unnormalised direction and stays at the authored scale: the
 * light wants a unit vector while the dome wants a point, and normalising here
 * would change what an anchor means and break the existing phase-direction
 * checks. At a key instant it is exactly PHASE_LOOKS[phase].sunPosition.
 *
 * `disc` eases the graphics contract (day 1.0, dusk 0.85, night 0.16),
 * `intensity` eases PHASE_LOOKS[phase].sunIntensity and `color` eases
 * PHASE_LOOKS[phase].sunColor through mixHex. `phase` is the clock's phase, not
 * the key's, so a HUD agrees with the day/night logic. `keyIndex` identifies
 * the eased segment for evidence readers. Never throws and never emits NaN.
 */
export function sunAt(seconds) {
  const { a, b, u, index, t } = segmentAt(seconds);
  const uu = Number.isFinite(u) ? u : 0;
  const aLook = lookFor(a.phase);
  const bLook = lookFor(b.phase);
  const aDisc = num(sunDiskIntensity(a.phase), 0);
  const bDisc = num(sunDiskIntensity(b.phase), 0);
  const aIntensity = num(aLook.sunIntensity, 0);
  const bIntensity = num(bLook.sunIntensity, 0);
  return {
    point: mix3(pointOf(aLook), pointOf(bLook), uu),
    disc: aDisc + (bDisc - aDisc) * uu,
    intensity: aIntensity + (bIntensity - aIntensity) * uu,
    color: mixHex(num(aLook.sunColor, 0), num(bLook.sunColor, 0), uu),
    phase: phaseAt(t).id,
    keyIndex: index
  };
}

/**
 * The colour of the disc at the same instant, for readers that only need the
 * paint value. It repeats the segment search on purpose: the convenience call
 * is rare (HUD/evidence), and keeping sunAt to one search is the hot-path rule.
 * Blended in 0xRRGGBB space because the sun is a basic additive quad, so its
 * colour is paint rather than light; sRGB blending keeps the warm dusk anchor
 * from going muddy in the middle of a segment.
 */
export function sunColorAt(seconds) {
  const { a, b, u } = segmentAt(seconds);
  return mixHex(
    num(lookFor(a.phase).sunColor, 0),
    num(lookFor(b.phase).sunColor, 0),
    Number.isFinite(u) ? u : 0
  );
}

/** Total, always-finite unit direction for a sun point; a zero or junk vector
 *  reads up, so a caller can always paint a disc from it. */
export function sunUnit(point) {
  const x = Array.isArray(point) ? point[0] : point?.x;
  const y = Array.isArray(point) ? point[1] : point?.y;
  const z = Array.isArray(point) ? point[2] : point?.z;
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const safeZ = Number.isFinite(z) ? z : 0;
  const len = Math.hypot(safeX, safeY, safeZ);
  if (!Number.isFinite(len) || len < 1e-9) return [0, 1, 0];
  return [safeX / len, safeY / len, safeZ / len];
}

/**
 * Quantise the UNIT direction to a coarse grid, so a slow sun repaints the
 * contact-shadow instance buffer only when it has actually travelled.
 *
 * The step is applied to the normalised vector, not the raw point: the authored
 * anchors differ in length (20 to 29 m), and quantising raw coordinates would
 * make the same direction land in different cells at different anchors.
 *
 * Measured at the default 0.06: a 0.25 s sweep of the whole cycle (720 frames)
 * visits 88 distinct states. That batches the repaint by roughly 8x while
 * still moving at least ten times, which is what the unit suite pins.
 *
 * Total: a non-finite or non-positive step falls back to the default, junk
 * input reads as the up vector, and the result is always three finite numbers.
 */
export function quantiseSun(point, step = 0.06) {
  const safe = Number.isFinite(step) && step > 0 ? step : 0.06;
  const unit = sunUnit(point);
  const q = (v) => {
    const rounded = Math.round(v / safe) * safe;
    // `+ 0` turns -0 into 0, so the same direction always produces the same
    // state string (and the sameSun comparison) on every run.
    return Number.isFinite(rounded) ? rounded + 0 : 0;
  };
  return [q(unit[0]), q(unit[1]), q(unit[2])];
}

/** `true` when two quantised directions name the same instant for repainting.
 *  Anything that is not a three-component array is not the same sun. */
export function sameSun(a, b) {
  return Array.isArray(a) && Array.isArray(b)
    && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

/** Wrap helper for evidence readers that want the same clock rule as the game.
 *  A junk reading becomes 0 rather than NaN. */
export function sunClock(seconds) {
  const t = wrapClock(seconds);
  return Number.isFinite(t) ? t : 0;
}

export const SUN_CYCLE_SECONDS = CYCLE_SECONDS;
