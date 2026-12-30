// The north terrace answers back.
//
// The terrace is the game's one landmark viewpoint: the first climb toasts the
// whole ring, Pip's dusk watch happens up here, and Sable's fourth map is
// watched from this slab. Until round 243 standing on it and pressing the use
// key answered "Nothing close enough to use" — the same dead end the fountain
// had before round 219 — because nothing on the slab had an interactable.
// This module decides what looking out over the plaza says, purely from the
// state and the phase, as the sibling of src/fountain.js.
//
// The sentence has to stay truthful, and the fountain's honesty rules carry
// over. The four plaza lamps light by phase alone (src/lamps.js), so at dusk
// and night they burn in the view whatever the player has done, and the
// trimmed-wick glow is the same rule world.js applies to the lamps, read from
// wickGlow rather than restated here. The lane lanterns stay dark until the
// lamp round is walked, so the lane is mentioned only when
// laneLanternsShouldGlow says they are burning tonight. The gate is said to be
// open only once the key quest is done, the same fact isGateOpen reads; the
// railing never claims a locked gate is open or a dark lane is lit.
//
// Round 255: the view also names the live rain. A player stood on the terrace
// in a shower was told about the lamps and the gate but nothing about the sky
// over their head, while the describe key and the HUD pill already spoke it.
// The optional third argument is the clock second from the call site in
// src/main.js; weatherSentence gives the one truth about the shower,
// asked for open ground so the terrace never claims a roof. A dry, missing or
// junk clock adds nothing, and a two-argument call is byte-identical to before.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- a hostile state is swallowed rather than thrown on,
// and no result ever contains NaN.

import { wickGlow } from './lamps.js';
import { isGateOpen, laneLanternsShouldGlow } from './areas.js';
import { weatherSentence } from './weatherannounce.js';

/**
 * Where the terrace answers and how far its reach goes.
 *
 * The spot is the middle of the slab: TERRACE runs x -6..6 and z -16.5..-13.2
 * (src/terrain.js), so (0, -14.85) is dead centre. The reach of 4.6 m covers
 * the middle of the gallery and the top of the ramp that climbs onto it, and
 * stops short of the plaza floor at the ramp's foot (z -8.6, 6.25 m away), so
 * a player who has not climbed yet is not offered a view. A player hugging the
 * far corner of the parapet is outside the reach; the prompt returns as they
 * step back into the middle, which is where the view actually is.
 */
export const TERRACE_LOOK = Object.freeze({ x: 0, z: -14.85, range: 4.6 });

const LABEL = 'the terrace railing';
const HINT = 'look out over the plaza';

const OPENING = 'You look out over the plaza from the terrace.';
const DAY_LINE = `${OPENING} Below you the fountain and the stalls lie plain in the daylight.`;
const LAMPS_LINE = `${OPENING} Below you the four plaza lamps are burning, their light lying in the fountain.`;
const LAMPS_TRIMMED_LINE = `${OPENING} Below you the four plaza lamps are burning, their trimmed flames steady and bright, their light lying in the fountain.`;
const LANE_CLAUSE = 'The lane’s lanterns are burning past the gate.';
const GATE_CLAUSE = 'The north gate stands open below.';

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

/** Whether the lane lanterns are burning tonight, false for a hostile state. */
function safeLaneLit(state, phase) {
  try {
    return laneLanternsShouldGlow(state, phase) === true;
  } catch (e) {
    return false;
  }
}

/** Whether Halden's key is back and the gate is open, false for a hostile state. */
function safeGateOpen(state) {
  try {
    return isGateOpen(state) === true;
  } catch (e) {
    return false;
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

/** The hint the E prompt shows beside the terrace railing. Always a string. */
export function terraceHint(state, phase) {
  return HINT;
}

/**
 * What looking out over the plaza says: `{ label, line }`. The line is the
 * exact toast and the exact announcement, so the two cannot drift apart. The
 * optional clock second adds the live rain as the last clause when the sky is
 * wet; omitting it leaves the line exactly as it was before round 255.
 */
export function terraceLook(state, phase, clockSeconds) {
  const p = safePhase(phase);
  let line;
  if (p === 'day') {
    line = DAY_LINE;
  } else {
    const glow = safeGlow(state, p);
    const lit = glow && Number.isFinite(glow.lightScale) && glow.lightScale > 1;
    line = lit ? LAMPS_TRIMMED_LINE : LAMPS_LINE;
  }
  const parts = [line];
  if (p !== 'day' && safeLaneLit(state, p)) parts.push(LANE_CLAUSE);
  if (safeGateOpen(state)) parts.push(GATE_CLAUSE);
  const rain = safeWeather(clockSeconds);
  if (rain) parts.push(rain);
  return { label: LABEL, line: parts.join(' ') };
}
