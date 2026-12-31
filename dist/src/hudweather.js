// The weather as the HUD clock pill shows it, decided without a GPU.
//
// Rounds 247-249 gave the shower a voice (the rain bed), a wetter step, and a
// spoken sentence on the describe key. The one surface that still showed
// nothing was the HUD clock pill: it names the phase and the hour, so a sighted
// player standing under the dusk shower sees "DUSK 19:30" with no hint that
// it is raining. The spoken key, the sound and the ground all answer the
// question; the screen does not.
//
// This module owns the pill's two facts, derived from the same
// weatherSchedule(seconds) every other weather surface rides, so the HUD can
// never disagree with the streaks the player is looking at.
//
// 1. A label, not a number. The pill is read at a glance, so the intensity
//    becomes one of three words: HUD_WEATHER_LABELS.steady above
//    WEATHER_STEADY (only the dusk pulse reaches it), HUD_WEATHER_LABELS.light
//    from the visible-rain threshold up, and HUD_WEATHER_LABELS.dry below it.
//    The dry word is a real word ("Clear") rather than an empty string,
//    because an empty pill slot is indistinguishable from a broken one at a
//    glance -- but see weatherHUDVisible for the visibility rule.
//
// 2. The pill is honest about the roof. The market lane is a roofed corridor
//    (rainbed.js already halves what it hears there), so standing in the lane
//    and seeing "It is raining steadily" above your head would describe the
//    sky, not your spot. An area named 'lane' keeps the label -- the player
//    can still hear the shower on the roof -- but the pill says where that
//    rain is: "Rain on the roof". On open ground the label stands alone.
//
// Importless beyond weather.js (which is itself pure), no Three.js, no DOM, no
// clock reads, no Math.random. Every export is total: a non-finite clock
// reads as the dry pill, a junk area is open ground, and no call can produce
// NaN or undefined.

import { weatherSchedule } from './weather.js';
// Round 262: the pill's roof phrase follows the player's spot in the lane, so
// the open ends say the rain is falling rather than on a roof overhead.
import { laneCovered } from './laneends.js';

/** Labels the pill shows, exported so tests can pin the exact wording. */
export const HUD_WEATHER_LABELS = Object.freeze({
  dry: 'Clear',
  light: 'Rain',
  steady: 'Rain'
});

/** The covered-area phrase the pill shows inside the lane. */
export const HUD_WEATHER_COVERED = 'on the roof';

/** The open-ground phrase the pill shows under the same rain. */
export const HUD_WEATHER_OPEN = 'falling';

/** Reads a string field from a possibly hostile object. */
function readString(value) {
  return typeof value === 'string' ? value : '';
}

/**
 * The weather label the HUD pill shows at this clock second. Total: a junk
 * clock reads as dry, and the label is always one of HUD_WEATHER_LABELS.
 */
export function weatherHUDLabel(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return HUD_WEATHER_LABELS.dry;
  let intensity = 0;
  try {
    const schedule = weatherSchedule(seconds);
    intensity = schedule && Number.isFinite(schedule.intensity) ? schedule.intensity : 0;
  } catch (e) {
    intensity = 0;
  }
  if (intensity >= 0.45) return HUD_WEATHER_LABELS.steady;
  if (intensity >= 0.05) return HUD_WEATHER_LABELS.light;
  return HUD_WEATHER_LABELS.dry;
}

/**
 * Whether the weather slot should be shown at all: only while it rains. A dry
 * sky hides the slot, because a permanent "Clear" is noise next to the phase
 * name, which already says what kind of day it is. Total.
 */
export function weatherHUDVisible(seconds) {
  return weatherHUDLabel(seconds) !== HUD_WEATHER_LABELS.dry;
}

/**
 * Where the pill says the rain is: 'on the roof' in a covered area, 'falling'
 * on open ground. Junk areas are open ground. Total.
 */
export function weatherHUDPhrase(area, point) {
  try {
    if (laneCovered(area, point)) return HUD_WEATHER_COVERED;
  } catch (e) {
    // fall through to the open phrase
  }
  return HUD_WEATHER_OPEN;
}

/**
 * The full spoken-style string the pill shows, or '' when dry: e.g.
 * 'Rain falling' on open ground and 'Rain on the roof' in the lane. Junk
 * reads as ''. Total.
 */
export function weatherHUDText(seconds, area, point) {
  const label = weatherHUDLabel(seconds);
  if (label === HUD_WEATHER_LABELS.dry) return '';
  return `${label} ${weatherHUDPhrase(area, point)}`.trim();
}
