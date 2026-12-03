// The sky's cloud layer.
//
// A small band of soft discs on the inside of the 120 m dome, above the
// horizon haze and below the zenith, drifting slowly and fading with the day
// cycle. They are the daylight counterpart to the star field: where stars are
// points that glow at night, clouds are broad translucent patches that read
// best at noon and all but vanish once it is dark.
//
// Everything decision-shaped is pure here so it can be unit-tested without a
// GPU: how many clouds, where they sit, how opaque and what colour they are per
// phase, how big each one is, and how it drifts. `world.js` only turns these
// numbers into meshes and applies them each frame.
//
// Positions are deterministic (seeded) so a screenshot taken twice looks the
// same and a save never changes the sky. There is no Math.random in the sim.

import { phaseAt, wrapClock } from './daynight.js';
import { mixHex } from './atmosphere.js';

/** How many cloud discs the layer carries. A dozen or so is enough to break up
 *  the dome without turning the sky into soup on a phone. */
export const CLOUD_COUNT = 14;

/** Radius the clouds sit at, just inside the 120 m dome so they never clip. */
export const CLOUD_FIELD_RADIUS = 118;

/** Elevation band in dome space (y / radius). Below the minimum the horizon
 *  haze would swallow a cloud; above the maximum it would crowd the zenith. */
export const CLOUD_MIN_ELEVATION = 0.05;
export const CLOUD_MAX_ELEVATION = 0.6;

/** Seed for the position generator. Fixed so the layer is identical every run. */
export const CLOUD_SEED = 0x7c3aed;

/**
 * Half-width of a cloud fade window, in seconds. Clouds do not step at a phase
 * boundary any more than stars do; they blend across the window so the dome
 * never pops between day, dusk and night. Twelve seconds out of a 180-second
 * cycle is long enough to read as a fade and short enough to stay imperceptible
 * in play. Matches STAR_BLEND_WINDOW so the two layers cross their boundaries in
 * step.
 */
export const CLOUD_BLEND_WINDOW = 12;

/**
 * A small deterministic PRNG (mulberry32). Returns a function yielding 0..1.
 * Identical to the one in src/stars.js so the whole sky shares one generator
 * and nothing here touches Math.random.
 */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic cloud positions on the dome. Returns an array of {x, y, z}
 * already scaled to CLOUD_FIELD_RADIUS. Every entry sits above the horizon and
 * within the authored elevation band, so none hugs the ground or the zenith.
 */
export function cloudPositions(count = CLOUD_COUNT, seed = CLOUD_SEED) {
  const rng = mulberry32(seed);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    // Elevation straight from the band; the azimuth is uniform around the dome.
    const elev = CLOUD_MIN_ELEVATION +
      rng() * (CLOUD_MAX_ELEVATION - CLOUD_MIN_ELEVATION);
    const phi = rng() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, 1 - elev * elev));
    out.push({
      x: ring * Math.cos(phi) * CLOUD_FIELD_RADIUS,
      y: elev * CLOUD_FIELD_RADIUS,
      z: ring * Math.sin(phi) * CLOUD_FIELD_RADIUS
    });
  }
  return out;
}

/**
 * Per-phase opacity (0..1) for the whole layer. Clouds are a daylight feature:
 * bold at noon, softened at dusk, a faint ghost at night. Unknown phases fall
 * back to 0 so a bad id never leaves clouds hanging in the dark.
 */
export const CLOUD_PHASE_OPACITY = Object.freeze({
  day: 0.55,
  dusk: 0.4,
  night: 0.12
});

export function cloudOpacity(phaseId) {
  const v = CLOUD_PHASE_OPACITY[phaseId];
  return typeof v === 'number' ? v : 0;
}

/** Base white the day clouds are painted with. */
export const CLOUD_BASE_COLOR = 0xffffff;

/**
 * Per-phase tint as a hex number. Day clouds are neutral white, dusk catches
 * the low sun's warmth, and night clouds take a cold blue so they read as
 * moonlit rather than grubby. Unknown phases fall back to the day white.
 */
export function cloudColor(phaseId) {
  if (phaseId === 'day') return 0xffffff;
  if (phaseId === 'dusk') return 0xffd9b0;
  if (phaseId === 'night') return 0x6b7a9a;
  return 0xffffff;
}

/**
 * Whether the sky-cloud deck draws at a given quality tier. The layer is 14
 * broad translucent discs spanning much of the dome, so it is full-screen-scale
 * overdraw -- exactly the kind of cost the low tier exists to drop. Only the
 * exact string 'low' disables it; every other value (including junk) counts as
 * enabled, so a bad tier can never silently blank the sky. The mesh stays built
 * either way, so a flip back to full simply shows it again.
 */
export function cloudsEnabled(tier) {
  return tier !== 'low';
}

/**
 * Per-cloud base size in world units (on the dome). Deterministic from index,
 * spread across [6, 14] so the layer is not a uniform grid of identical discs.
 */
export function cloudSize(index) {
  const rng = mulberry32((index + 1) * 0x9e3779b1 + 0x1234abcd);
  return 6 + rng() * 8;
}

/**
 * Per-cloud drift in radians, smooth and deterministic. A slow shared sway,
 * phase-offset per cloud so the layer does not move as one rigid sheet. Kept
 * within +/-0.1 rad so clouds never wander far from where they were placed.
 */
export function cloudDrift(index, time) {
  return 0.1 * Math.sin(time * 0.05 + index * 1.7);
}

/**
 * Which phase boundary (if any) the clock is currently crossing, and how far
 * through the crossing it is. The boundary at 180 wraps around to 0, so early-
 * morning clocks are mapped forward into the window before measuring progress.
 * Returns {from, to, u} with u eased 0..1 across the window, or null outside
 * every window so callers can fall back to the plain phase value. This mirrors
 * the star field's transition so both layers fade on the same schedule.
 */
function cloudTransition(seconds, window = CLOUD_BLEND_WINDOW) {
  const t = wrapClock(seconds);
  const half = window / 2;
  const trans = [
    { at: 70, from: 'day', to: 'dusk' },
    { at: 105, from: 'dusk', to: 'night' },
    { at: 180, from: 'night', to: 'day' },
  ];
  for (const tr of trans) {
    let dist = Math.abs(t - tr.at);
    if (tr.at === 180) dist = Math.min(Math.abs(t - 180), t);
    if (dist < half) {
      let pos = t;
      if (tr.at === 180 && t < half) pos = t + 180;
      const start = tr.at - half;
      const end = tr.at + half;
      const raw = (pos - start) / (end - start);
      const u = Math.min(1, Math.max(0, raw));
      const eased = u * u * (3 - 2 * u);
      return { from: tr.from, to: tr.to, u: eased };
    }
  }
  return null;
}

/**
 * Layer opacity for an absolute clock time, blending across phase boundaries
 * instead of stepping. Halfway through a boundary window the value is eased
 * from the outgoing phase's opacity to the incoming one; outside windows it is
 * exactly the current phase's opacity. A non-finite clock reads as day (the
 * brightest clouds), so this never returns NaN.
 */
export function cloudOpacityAt(seconds, window = CLOUD_BLEND_WINDOW) {
  if (!Number.isFinite(seconds)) {
    // A junk clock reads as day, so the layer is at its authored daylight
    // opacity rather than NaN or stuck mid-fade at the wrap boundary.
    return cloudOpacity('day');
  }
  const tr = cloudTransition(seconds, window);
  if (tr === null) {
    return cloudOpacity(phaseAt(wrapClock(seconds)).id);
  }
  const a = cloudOpacity(tr.from);
  const b = cloudOpacity(tr.to);
  return a + (b - a) * tr.u;
}

/**
 * Layer tint for an absolute clock time, blending across phase boundaries as a
 * 0xRRGGBB int. Outside a window it is exactly the current phase's colour; inside
 * one it is mixHex() from the outgoing phase to the incoming one by the eased u.
 * A non-finite clock reads as day white, so this never returns NaN.
 */
export function cloudColorAt(seconds, window = CLOUD_BLEND_WINDOW) {
  if (!Number.isFinite(seconds)) {
    return cloudColor('day');
  }
  const tr = cloudTransition(seconds, window);
  if (tr === null) {
    return cloudColor(phaseAt(wrapClock(seconds)).id);
  }
  return mixHex(cloudColor(tr.from), cloudColor(tr.to), tr.u);
}
