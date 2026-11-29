// One continuous path for the moon, shared by disc and key light.
//
// Round 132 gave the sun a continuous path: src/sunpath.js returns one
// bracketing-key sample per clock read, and world.js applies that value to the
// disc, the key light and the contact shadows together, so the three can never
// drift apart. The moon had no such treatment: src/moon.js pinned the disc to a
// fixed position on the dome while src/moonlight.js gave the key light a fixed
// direction of its own. A probe measured the result directly: at every clock
// inside the night window the disc direction and the key direction sit 12.49
// degrees apart, and neither one travels as the clock advances. Every other
// light and disc in the game shares one authorable direction; the moon was the
// odd one out.
//
// This module does for the moon what sunpath does for the sun: it holds one
// frozen key table around the cycle and one total sampler, moonAt(), that
// returns the same point, direction and elevation for both the disc (which
// writes its own mesh) and the key light (which writes its own target). The
// night plateau elevation is derived from the authored MOON_POSITION in
// src/moon.js - the point the disc always used - so the full moon sits exactly
// where players already know it, and the disc and the key cannot drift apart
// the way the probe measured (a constant 12.49 deg offset at every clock).
//
// The sampler is deliberately pure maths with no Three.js dependency, so the
// path - the thing the player actually sees - can be pinned by unit tests
// without a GPU.

import { phaseAt, wrapClock } from './daynight.js';
import { ease } from './atmosphere.js';
import {
  MOON_COLOR,
  MOON_DISTANCE,
  MOON_POSITION,
  MOON_GLOW_OPACITY,
  moonVisibility
} from './moon.js';
import { MOONLIGHT_COLOR, MOONLIGHT_INTENSITY } from './moonlight.js';

// The elevation (degrees) of the authored night position. MOON_POSITION is
// the point the disc has always been pushed out from, so its polar angle is
// the night plateau the full moon must hold; deriving it keeps the two in
// lock-step if the authored point is ever tweaked.
const MOON_NIGHT_ELEVATION = Math.atan2(
  MOON_POSITION[1],
  Math.hypot(MOON_POSITION[0], MOON_POSITION[2]) || 1
) * 180 / Math.PI;

// The night anchor clock (105s): the key light and the glow halo derive their
// boot-time numbers from this so a freshly built world already agrees with the
// curve before the first frame runs.
export const MOON_KEYS_NIGHT = 105;

// How far out along its direction the key light sits. A directional light has
// no real distance, but the position vector fixes which way it travels; 40 m
// keeps it well inside the shadow range yet clearly "from the moon".
export const MOON_KEY_DISTANCE = 40;

/**
 * Full width, in seconds, of the disc-opacity fade window around each phase
 * boundary. Round 136: the disc opacity used to step between the authored
 * phase anchors (0 by day, a fixed 0.3 hint at dusk, 1 at night), so the disc
 * popped at 70/105/180 the way the star field used to. Twelve seconds out of
 * the 180-second cycle mirrors STAR_BLEND_WINDOW - long enough to read as a
 * fade, short enough to stay imperceptible in play.
 */
export const MOON_DISC_BLEND_WINDOW = 12;

/**
 * The moon path keys around the cycle. `elevation` is the eased angle in
 * degrees that the disc and the key light both climb to. Plateaus sit at the
 * clocks the browser checks sample - the dusk anchor at 80 and the night
 * anchors at 105/110/150 - so those reads land on exact authored values, and
 * the wrap key returns to the day floor so the path closes with no dawn step.
 *
 * The authored azimuth comes from MOON_POSITION in src/moon.js (the disc's
 * dome point), which moonlight.js had approximated with its own fixed
 * [-0.4, 0.7, 0.3] direction. Both now derive from the same point so the
 * disc and the key cannot drift apart the way the probe measured.
 */
export const MOON_KEYS = [
  { at: 0, phase: 'day', elevation: 0 },
  { at: 70, phase: 'dusk', elevation: 20 },
  { at: 80, phase: 'dusk', elevation: 20 },
  { at: 105, phase: 'night', elevation: MOON_NIGHT_ELEVATION },
  { at: 110, phase: 'night', elevation: MOON_NIGHT_ELEVATION },
  { at: 150, phase: 'night', elevation: MOON_NIGHT_ELEVATION },
  { at: 180, phase: 'day', elevation: 0 }
];

/** Easing factor inside a key segment: the moon climbs fast enough that the
 *  disc is recognisably on its way up inside the first seconds of the night,
 *  without teleporting from the horizon to its peak. */
const MOON_EASE = 0.9;

/**
 * The sampled point on the dome for a clock second, in world metres. The
 * disc group and the key light both derive their numbers from the same
 * { point, direction } pair so they can never disagree.
 */
export function moonPoint(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return moonAt(MOON_KEYS[3].at).point;
  return moonAt(t).point;
}

/**
 * The unit vector from the world origin toward the moon for a clock second.
 * The key light stores the negated direction (light travel), so world.js
 * negates this the same way it negates the sun's disc vector.
 */
export function moonDirection(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return moonAt(MOON_KEYS[3].at).direction;
  return moonAt(t).direction;
}

/**
 * The eased elevation angle (degrees) of the moon for a clock second. The
 * disc's rise is eased into the night plateau so the disc does not jump from
 * the horizon at 105 to its peak one frame later.
 */
export function moonElevation(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return MOON_KEYS[3].elevation;
  return moonAt(t).elevation;
}

export function moonAt(seconds) {
  const t = wrapClock(seconds);
  const keyCount = MOON_KEYS.length;
  let keyIndex = 0;
  // Half-open segments [k0.at, k1.at): an exact anchor reads as the start of
  // the next segment, which is the authored value for every plateau key, so
  // the clocks the browser checks sample land on exact authored elevations.
  for (let i = 0; i < keyCount - 1; i += 1) {
    if (t >= MOON_KEYS[i].at && t < MOON_KEYS[i + 1].at) {
      keyIndex = i;
      break;
    }
  }
  const k0 = MOON_KEYS[keyIndex];
  const k1 = MOON_KEYS[keyIndex + 1];
  const span = k1.at - k0.at;
  const raw = span > 0 ? (t - k0.at) / span : 0;
  const u = ease(Math.min(1, Math.max(0, raw)) * MOON_EASE);

  const elevation = ease(u) * (k1.elevation - k0.elevation) + k0.elevation;

  // Azimuth comes from the authored point's horizontal (x,z) only, normalised
  // on the ground plane; the authored y is a dome height, not a direction
  // component, and folding it in would skew the azimuth.
  const [bx, , bz] = MOON_POSITION;
  const groundLen = Math.hypot(bx, bz) || 1;
  const hx = bx / groundLen;
  const hz = bz / groundLen;
  const horizontal = Math.cos(elevation * Math.PI / 180);
  const vertical = Math.sin(elevation * Math.PI / 180);
  const direction = [hx * horizontal, vertical, hz * horizontal];
  const norm = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const unit = [direction[0] / norm, direction[1] / norm, direction[2] / norm];
  const point = [unit[0] * MOON_DISTANCE, unit[1] * MOON_DISTANCE, unit[2] * MOON_DISTANCE];

  const intensity = MOON_NIGHT_ELEVATION > 0 ? elevation / MOON_NIGHT_ELEVATION : 0;
  const color = MOON_COLOR;

  return Object.freeze({
    point,
    direction: unit,
    elevation,
    phase: phaseAt(t).id,
    intensity,
    color,
    keyIndex
  });
}

/**
 * The glow halo opacity multiplier for a clock second, eased so the halo
 * breathes with the moon's climb instead of snapping in at 105.
 */
export function moonGlowOpacity(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return 0;
  return moonAt(t).intensity * MOON_GLOW_OPACITY;
}

/**
 * Whether the disc is above the horizon enough to be visible at a clock
 * second. The key light is dimmer than the disc because it is the night
 * version of the sun key, but it uses the same direction.
 */
export function moonVisible(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return false;
  return t >= MOON_KEYS[3].at;
}

/**
 * The key light's intensity for a clock second. During the night plateau the
 * moon light holds the authored 0.32 from moonlight.js; during the dusk
 * climb and the dawn fade the eased path scales it so the key brightens as
 * the disc climbs instead of stepping in at 105. Total: unknown phases fall
 * back to the night value, never NaN.
 */
export function moonLightIntensity(seconds) {
  const t = wrapClock(seconds);
  const phase = moonAt(t).phase;
  const base = MOONLIGHT_INTENSITY[phase] ?? 0;
  const eased = moonAt(t).intensity;
  return base * eased;
}

/**
 * The key light's colour for a clock second. The moon has no warm or cool
 * ramp of its own; it holds the authored cool tint from moonlight.js so the
 * key and the disc stay one colour family apart.
 */
export function moonLightColor(seconds) {
  return MOONLIGHT_COLOR;
}

/**
 * Whether the key light is on at a clock second. Any clock inside the night
 * plateau (from the 105 anchor to the wrap) keeps the key lit; the dusk
 * climb leaves it dark until the disc clears the horizon.
 */
export function moonLightEnabled(seconds) {
  const t = wrapClock(seconds);
  if (!Number.isFinite(t)) return false;
  return t >= MOON_KEYS[3].at;
}

/**
 * Which phase boundary (if any) the clock is crossing for the disc, and how
 * far through the crossing it is. Round 136 added this because the disc opacity
 * used to read straight from the phase anchor, leaving the dusk hint stuck at a
 * fixed 0.3 and popping at every boundary. The boundary at 180 wraps around to
 * 0, so early-morning clocks are mapped forward into the window before
 * measuring progress. Returns {from, to, u} with u eased 0..1 across the
 * window, or null outside every window so callers can fall back to the plain
 * phase value. Mirrors starTransition in src/stars.js so both sky layers fade
 * on the same schedule.
 */
function moonDiscTransition(seconds, window = MOON_DISC_BLEND_WINDOW) {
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
 * Disc opacity for an absolute clock time, blending across phase boundaries
 * instead of stepping between the authored anchors. Halfway through a boundary
 * window the value is eased from the outgoing anchor to the incoming one; the
 * window edges exactly reproduce the authored anchor, so a clock just outside
 * the fade is indistinguishable from the old step. A non-finite clock reads as
 * day (0), so this never returns NaN. Total: no input throws.
 */
export function moonDiscOpacityAt(seconds, window = MOON_DISC_BLEND_WINDOW) {
  if (!Number.isFinite(seconds)) return moonVisibility('day');
  const tr = moonDiscTransition(seconds, window);
  if (tr === null) return moonVisibility(phaseAt(wrapClock(seconds)).id);
  const a = moonVisibility(tr.from);
  const b = moonVisibility(tr.to);
  return a + (b - a) * tr.u;
}
