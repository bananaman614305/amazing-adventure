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
// Round 262: the lane's open ends are open sky, so the roof phrase follows the
// player's spot (via laneends.js) rather than the area name alone.
import { laneCovered } from './laneends.js';

/** Intensity at which the spoken weather starts; matches weather.js. */
export const WEATHER_RAIN_SPOKEN = 0.05;

/** Intensity at which the rain is called steady rather than light. */
export const WEATHER_STEADY = 0.45;

// Round 254: the describe key was the last weather surface that ignored the
// roof. The HUD pill (hudweather.js) already says "Rain on the roof" inside the
// market lane and the rain bed (rainbed.js) already muffles the shower there,
// but the spoken sentence still said "Light rain is falling." while the player
// stood under a canopy, as if the rain were on their head. The sentence now
// takes the same area name `areaAt` gives the describe key: in the covered
// lane it names the roof, and on open ground it is byte-identical to before.
// Only the literal area string 'lane' is covered, the same map hudweather and
// rainbed keep, so a junk or hostile area is open ground and never throws.

/** The covered-area phrase appended to the spoken rain sentence. */
export const WEATHER_ON_ROOF = ' on the roof.';

/**
 * One spoken sentence describing the rain at this clock second, or '' when
 * the sky is dry (or the clock is junk). `area` names the player's area as the
 * describe key passes it; inside the covered lane the sentence says the rain
 * is on the roof. Total: a junk or throwing area is open ground.
 */
export function weatherSentence(seconds, area, point) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '';
  let intensity = 0;
  try {
    const schedule = weatherSchedule(seconds);
    intensity = schedule && Number.isFinite(schedule.intensity) ? schedule.intensity : 0;
  } catch (e) {
    intensity = 0;
  }
  let covered = false;
  try {
    covered = laneCovered(area, point);
  } catch (e) {
    covered = false;
  }
  const roof = covered ? WEATHER_ON_ROOF : '';
  if (intensity >= WEATHER_STEADY) return `It is raining steadily${roof || '.'}`;
  if (intensity >= WEATHER_RAIN_SPOKEN) return `Light rain is falling${roof || '.'}`;
  return '';
}

/**
 * Whether the describe key would speak rain at this clock second. Same input
 * rule as weatherSentence: junk reads as no rain.
 */
export function rainFalling(seconds, area, point) {
  return weatherSentence(seconds, area, point) !== '';
}
