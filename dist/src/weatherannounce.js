// The weather as a spoken sentence, for the screen-reader describe key.
//
// Rounds 247 and 248 gave the shower a voice (the rain bed) and a wet step
// underfoot, and the world has shown live rain on a rough 60-second pulse for
// many rounds (weather.js: rainIntensityAt / weatherSchedule). The describe key
// in announce.js still reported only the hour and the day phase, so a blind
// player was never told that it is raining at all -- the one live fact about
// the sky that the describe key could not name.
//
// The sentence is derived from the same weatherSchedule(seconds) the streak
// field and the rain bed ride, so there is only one truth about when it rains.
// Two thresholds, both matching what the world shows:
//
//   - WEATHER_RAIN_SPOKEN is weather.js's own WEATHER_RAIN_THRESHOLD (0.05): the
//     intensity at which the visible field starts to rain. Below it the sky is
//     dry and the sentence is empty, so the describe key says nothing about
//     weather rather than "no rain", which would be noise on every dry press.
//   - WEATHER_STEADY (0.45) is the point where "light rain" would undersell the
//     field. Only the dusk pulse (peak 0.55) reaches it; the day (0.25) and
//     night (0.35) peaks stay under it, so they always read as light rain.
//
// Importless beyond weather.js (which is itself pure), no Three.js, no DOM, no
// clock reads, no Math.random. Every export is total: a non-finite clock reads
// as no weather at all, and no call can produce NaN or undefined.

import { weatherSchedule } from './weather.js';

/** Intensity at which the spoken weather starts; matches weather.js. */
export const WEATHER_RAIN_SPOKEN = 0.05;

/** Intensity at which the rain is called steady rather than light. */
export const WEATHER_STEADY = 0.45;

/**
 * One spoken sentence describing the rain at this clock second, or '' when
 * the sky is dry (or the clock is junk). Total.
 */
export function weatherSentence(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '';
  let intensity = 0;
  try {
    const schedule = weatherSchedule(seconds);
    intensity = schedule && Number.isFinite(schedule.intensity) ? schedule.intensity : 0;
  } catch (e) {
    intensity = 0;
  }
  if (intensity >= WEATHER_STEADY) return 'It is raining steadily.';
  if (intensity >= WEATHER_RAIN_SPOKEN) return 'Light rain is falling.';
  return '';
}

/**
 * Whether the describe key would speak rain at this clock second. Same input
 * rule as weatherSentence: junk reads as no rain.
 */
export function rainFalling(seconds) {
  return weatherSentence(seconds) !== '';
}
