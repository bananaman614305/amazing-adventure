// The plaza's centre answers back.
//
// The fountain is the middle of the map: it has a collider, a water footstep
// surface, a position-driven audio bed, a compass entry and Mara's own line
// about "the lanterns, the fountain, and the peace between them". Until round
// 219 it had no interactable at all, so walking up to it and pressing E told
// the player there was nothing to use. This module decides what looking into
// it says, purely from the state and the phase.
//
// The sentence has to stay truthful. The plaza lamps light by phase alone
// (src/lamps.js), so at dusk and night their flames are in the water whatever
// the player has done; the trimmed-wick glow is the same rule world.js applies
// to the lights, read from wickGlow rather than restated here. It deliberately
// never mentions the lane lanterns, which stay dark until the lamp round is
// walked -- a fountain cannot be allowed to claim a lit lane.
//
// Round 255: the view also names the live rain. A player at the rim in a
// shower was told about the lamps in the water but nothing about the sky over
// their head, while the describe key and the HUD pill already spoke it. The
// optional third argument is the clock second from the call site in
// src/main.js; weatherSentence gives the one truth about the shower, asked for
// open ground so the fountain never claims a roof. A dry, missing or junk
// clock adds nothing, and a two-argument call is byte-identical to before.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- a hostile state is swallowed rather than thrown on,
// and no result ever contains NaN.

import { wickGlow } from './lamps.js';
import { weatherSentence } from './weatherannounce.js';

/**
 * Whether a coin lies in the basin, read the same way the rest of the module
 * reads hostile state: a throwing getter answers "no". Round 288: the fountain
 * look has to mention the coin the player tossed in round 287, so the line
 * branches on the one flag the coin module writes and nothing else.
 */
function wishTossed(state) {
  try {
    return state?.flags?.fountainWish === true;
  } catch (e) {
    return false;
  }
}

/**
 * Where the fountain is and how far its answer reaches. The collider keeps the
 * player at 2.15 m from the centre, so the reach has to clear the plinth the
 * player stands against: 4.2 m covers arm's reach around the rim without
 * swallowing the bench or the work board.
 */
export const FOUNTAIN_LOOK = Object.freeze({ x: 0, z: 0, range: 4.2 });

const LABEL = 'the fountain';
const HINT = 'look into the fountain';

const DAY_LINE = 'You look into the fountain. Your face looks back from the water, and the daylight with it.';
const DUSK_LINE = 'You look into the fountain. The four plaza lamps float upside down in the water, their flames turning slowly.';
const DUSK_TRIMMED_LINE = 'You look into the fountain. The four plaza lamps float upside down in the water, their trimmed flames burning steady and bright.';
// Round 288: once a coin lies in the basin (round 287's one-time toss), the
// look says so. It reads only that flag -- the water knows nothing of the
// wicks and the wicks nothing of the coin -- and the line is the same the
// fountain's own keeper would give it, so the basin and Mara never tell two
// stories about the same water.
const WISHED_DAY_LINE = 'You look into the fountain. A brass coin lies in the water among your face and the daylight, one side turned up.';
const WISHED_DUSK_LINE = 'You look into the fountain. A brass coin lies among the floating flames, catching the lantern light.';

/** The clock phase, or 'day' when it cannot be read. */
function safePhase(phase) {
  return phase === 'dusk' || phase === 'night' || phase === 'day' ? phase : 'day';
}

/** The trimmed-wick glow for this state, or the untrimmed answer if the state is hostile. */
function safeGlow(state, phase) {
  try {
    return wickGlow(state, phase);
  } catch (e) {
    return { trimmed: false, lightScale: 1, emissiveScale: 1 };
  }
}

/** The spoken rain sentence for this clock second, or '' when dry or junk. */
function safeWeather(clockSeconds) {
  if (typeof clockSeconds !== 'number' || !Number.isFinite(clockSeconds)) return '';
  try {
    const sentence = weatherSentence(clockSeconds);
    return typeof sentence === 'string' ? sentence : '';
  } catch (e) {
    return '';
  }
}

/** The hint the E prompt shows beside the fountain. Always a string. */
export function fountainHint(state, phase) {
  return HINT;
}

/**
 * What looking into the fountain says: `{ label, line }`. The line is the exact
 * toast and the exact announcement, so the two cannot drift apart. The
 * optional clock second adds the live rain as the last sentence when the sky
 * is wet; omitting it leaves the line exactly as it was before round 255.
 */
export function fountainLook(state, phase, clockSeconds) {
  const p = safePhase(phase);
  let line;
  if (p === 'day') {
    line = wishTossed(state) ? WISHED_DAY_LINE : DAY_LINE;
  } else {
    // The wished dusk line does not read the wick glow: the coin catches the
    // light either way, and a water that can show trimmed flames need not
    // choose between two truths.
    if (wishTossed(state)) {
      line = WISHED_DUSK_LINE;
    } else {
      const glow = safeGlow(state, p);
      const lit = glow && Number.isFinite(glow.lightScale) && glow.lightScale > 1;
      line = lit ? DUSK_TRIMMED_LINE : DUSK_LINE;
    }
  }
  const rain = safeWeather(clockSeconds);
  return { label: LABEL, line: rain ? `${line} ${rain}` : line };
}
