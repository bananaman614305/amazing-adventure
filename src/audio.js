// Sound. There are no audio files: everything here is synthesised with the Web
// Audio API, so the game stays fully self-contained with no downloads and no
// licensing questions.
//
// The module is split in two on purpose:
//   - the pure half below (frequencies, envelopes, mix rules, preference
//     handling) holds no browser objects and is unit-tested in Node;
//   - createSoundscape() binds that to a real AudioContext and is only touched
//     in a browser, behind a user gesture, because browsers block audio that
//     starts on its own.

import { crowdMurmurGain, MURMUR_MAX_HEAR_DISTANCE, murmurPhaseGain } from './crowd-murmur.js';
import {
  fountainWaterGain, fountainWaterPhaseGain, FOUNTAIN_MAX_GAIN,
  FOUNTAIN_MAX_HEAR_DISTANCE as FOUNTAIN_WATER_MAX_HEAR_DISTANCE
} from './fountain-water.js';
import { murmurOcclusion, MURMUR_OCCLUDED_GAIN } from './occlusion.js';
import { LANE } from './areas.js';
import { stepVariety } from './step-variety.js';
import { stepPan } from './step-pan.js';
import { rainBedGain as rainGainFor, RAIN_BED_MAX_GAIN } from './rainbed.js';
// Round 248: the wet-step shift, so a step on soaked stone reads wetter.
import { wetFootstep } from './wetstep.js';
export { RAIN_BED_MAX_GAIN };

// The murmur rule lives in src/crowd-murmur.js (the pure decision module): how
// loud the lane crowd is from where the player stands, fading with distance.
// audio.js drives the bed with it when it knows the listener position, and
// re-exports the horizon so tests and callers can read it without a second
// import.
export { MURMUR_MAX_HEAR_DISTANCE };
export { FOUNTAIN_WATER_MAX_HEAR_DISTANCE };

// Round 159: the plaza's north wall sits between most of the plaza and the lane,
// so straight-line distance alone overstates the crowd bed behind it. occlusion.js
// answers what fraction survives the wall; it is a plain multiplier, so it
// composes with the distance gain by multiplication and needs no extra node.
export { MURMUR_OCCLUDED_GAIN };

/** Equal-temperament frequency for a MIDI note number. */
export function noteFrequency(midi) {
  return 440 * Math.pow(2, (Number(midi) - 69) / 12);
}

// A small pentatonic set. Pentatonic because every interval in it sounds
// consonant, so randomly chosen interaction blips never clash with each other
// or with the drone underneath.
export const PENTATONIC = [0, 2, 4, 7, 9];

/** A pentatonic note at or above a base MIDI note, for the nth degree step. */
export function pentatonicNote(base, degree) {
  const octave = Math.floor(degree / PENTATONIC.length);
  const index = ((degree % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length;
  return base + octave * 12 + PENTATONIC[index];
}

/**
 * Day phase -> the drone's root note and how present it is. Dusk is the warmest
 * moment in the game, so it sits highest; night is low and sparse.
 */
export const PHASE_TONES = {
  day: { root: 48, gain: 0.05, detune: 0 },
  dusk: { root: 53, gain: 0.065, detune: 4 },
  night: { root: 43, gain: 0.04, detune: -3 }
};

export function phaseTone(phase) {
  return PHASE_TONES[phase] || PHASE_TONES.day;
}

/**
 * The short sounds the game makes. `partials` are [multipleOfRoot, gain] pairs,
 * which is what makes a blip sound like a small struck thing rather than a sine
 * beep. `length` is in seconds.
 */
export const CUES = {
  talk: { degree: 2, length: 0.16, gain: 0.10, partials: [[1, 1], [2, 0.3]] },
  choose: { degree: 3, length: 0.12, gain: 0.09, partials: [[1, 1], [2, 0.2]] },
  close: { degree: 0, length: 0.14, gain: 0.07, partials: [[1, 1], [3, 0.15]] },
  pickup: { degree: 4, length: 0.30, gain: 0.11, partials: [[1, 1], [2, 0.45], [3, 0.2]] },
  quest: { degree: 5, length: 0.55, gain: 0.10, partials: [[1, 1], [2, 0.5], [4, 0.25]] },
  refuse: { degree: -3, length: 0.22, gain: 0.08, partials: [[1, 1], [1.5, 0.2]] },
  work: { degree: 1, length: 0.26, gain: 0.09, partials: [[1, 1], [2, 0.25]] },
  // Round 220: the fountain's look interaction (round 219) was the only
  // interactable without a cue. A low, soft, slower figure for standing still
  // and looking, distinct from every act cue above.
  look: { degree: -5, length: 0.20, gain: 0.08, partials: [[1, 1], [2, 0.3], [3, 0.12]] }
};

/**
 * An envelope that starts and ends at silence, so a cue can never click. Uses a
 * short attack, a decay to a sustain, then a release.
 */
export function envelope(peak, attack = 0.008, hold = 0.02, release = 0.12) {
  return { peak: Math.max(0.0001, Number(peak) || 0), attack, hold, release };
}

/** Total time an enveloped cue occupies. */
export function cueDuration(cue) {
  const env = envelope(cue.gain);
  return env.attack + env.hold + cue.length + env.release;
}

/**
 * Gain for a cue, clamped to a safe maximum. The whole game is quiet on purpose:
 * a first-person ambient scene should never be startling when the dialogue opens.
 */
export const MAX_CUE_GAIN = 0.14;
export const MAX_AMBIENCE_GAIN = 0.08;

export function clampGain(value, max = MAX_CUE_GAIN) {
  const n = Number(value);
  // NaN and Infinity are treated as silence rather than as maximum volume: a
  // broken value must never be able to make the game loud.
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, n));
}

export function cueGain(cue) {
  return clampGain(cue?.gain ?? 0, MAX_CUE_GAIN);
}

export function ambienceGain(phase, muted, volume = 1) {
  if (muted) return 0;
  const tone = phaseTone(phase);
  return clampGain(tone.gain * clampGain(volume, 1), MAX_AMBIENCE_GAIN);
}

// --- Lane market ambience ---------------------------------------------------
// A second, optional bed that plays only while the player is in the lane. It is
// synthesised (filtered noise + a slow LFO) so there are no files to download,
// and it sits well under the drone so feedback cues stay on top.
export const LANE_BED_GAIN = 0.03;
export const LANE_BED_CUTOFF = 260;

export function laneBedGain(area, muted, volume = 1) {
  if (muted || area !== 'lane') return 0;
  return clampGain(LANE_BED_GAIN * clampGain(volume, 1), MAX_AMBIENCE_GAIN);
}

/**
 * The lane bed gain for a listener at a world position, using the crowd-murmur
 * rule so the bed fades out as the player walks away from the lane rather than
 * switching off at the boundary, then scaled by the north wall's occlusion
 * (round 159) so the plaza behind the wall hears a muffled lane rather than the
 * same level as the gateway. The lane rectangle is the real LANE, and the gain
 * ceiling is the same ambience cap laneBedGain uses, so position-driven and
 * area-driven bed levels agree inside the lane. Total: a missing listener
 * (null/undefined) or a non-finite coordinate falls back to the old area rule so
 * an unset position never silences the bed by accident.
 */
export function laneBedGainAt(listener, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const { muted = false, volume = 1, area = 'lane', phase = 'day' } = o;
  if (!listener || !Number.isFinite(Number(listener.x)) || !Number.isFinite(Number(listener.z))) {
    return clampGain(laneBedGain(area, muted, volume) * murmurPhaseGain(phase), MAX_AMBIENCE_GAIN);
  }
  const distanceGain = crowdMurmurGain(listener.x, listener.z, {
    muted,
    volume,
    lane: LANE,
    maxGain: MAX_AMBIENCE_GAIN,
    phase
  });
  // Occlusion multiplies the already-clamped distance gain, so the result can
  // only get quieter. Both factors are totals, so this stays finite for every
  // listener the caller can report.
  return clampGain(distanceGain * murmurOcclusion(listener.x, listener.z, { lane: LANE }), MAX_AMBIENCE_GAIN);
}

// --- Footsteps ------------------------------------------------------------

/**
 * A footstep is a short filtered noise burst, not a pitched cue: shoes on stone
 * read as a thud with a scrape, and keeping them out of the pentatonic set means
 * walking never sounds like playing an instrument.
 */
export const FOOTSTEP = {
  length: 0.09,
  attack: 0.004,
  release: 0.07,
  gain: 0.05,
  cutoff: 750,
  // The hand-set ±alternation between left and right feet. Round 160 replaced its
  // use in the filter with the pace-derived cutoffScale (see step() below), so a
  // sprint now reads brighter than a plod instead of both steps only differing by
  // a fixed 180 Hz. The value is kept exported because other code and tests still
  // read it as the "how much the old alternation moved the cut-off" constant.
  cutoffJitter: 180,
  q: 0.8
};

/**
 * Round 253: one tick of the canopy's eave drips. A very short, high sine plink
 * -- not a pentatonic cue, like the footsteps, so a drip never sounds like the
 * player doing something. `length` is in seconds; the gain is the caller's
 * (eavedripsound.js folds distance, wall, phase and intensity into it), so this
 * table is only the shape of the sound, not its loudness.
 */
export const DRIP = Object.freeze({
  length: 0.07,
  attack: 0.002,
  release: 0.06,
  minHz: 900,
  maxHz: 1700,
  defaultHz: 1200
});

/**
 * What the ground underfoot sounds like. Stone rings and scrapes, wood thuds and
 * warms, grass muffles: the same footstep impulse reads differently through each
 * surface, so a blind player and a sighted player both get a clearer sense of where
 * they stand. These are filter/gain multipliers over FOOTSTEP, not separate cues,
 * so footsteps stay quiet and out of the pentatonic set. Every surface name the
 * ground system can return must have an entry here; unknown names fall back to the
 * plaza stone so an unexpected value never silences or breaks a step.
 */
export const FOOTSTEP_SURFACES = Object.freeze({
  plaza: Object.freeze({ cutoff: FOOTSTEP.cutoff, q: FOOTSTEP.q, gain: 1 }),
  lane: Object.freeze({ cutoff: 520, q: 0.85, gain: 0.9 }),
  terrace: Object.freeze({ cutoff: 680, q: 0.85, gain: 0.95 }),
  grass: Object.freeze({ cutoff: 420, q: 0.75, gain: 0.85 }),
  // The player cannot walk on water, but near the basin edge the stone reads damp.
  water: Object.freeze({ cutoff: 620, q: 0.8, gain: 0.9 }),
  outside: Object.freeze({ cutoff: FOOTSTEP.cutoff, q: FOOTSTEP.q, gain: 1 })
});

/**
 * Surface override for a footstep, total. Known names return their entry; anything
 * else - undefined, junk, non-strings - returns the plaza stone default so a step
 * always has a sane filter and never throws.
 */
export function footstepSurface(surface) {
  if (typeof surface === 'string' && Object.prototype.hasOwnProperty.call(FOOTSTEP_SURFACES, surface)) {
    return FOOTSTEP_SURFACES[surface];
  }
  return FOOTSTEP_SURFACES.plaza;
}

// Cadence is distance-driven (see createStepClock below), so there is no
// separate steps-per-second table here: a time-based rate layer would count the
// same pace twice, once through the clock and once through the rate. Removed
// STEP_RATE on that audit; nothing in the game or its tests consumed it.
/** Speeds under this are the damping tail, not walking: no steps for them. */
export const STEP_MIN_SPEED = 0.6;

/**
 * Pure step timing. Accumulates *distance*, not time, so the cadence follows
 * actual ground covered: pushing into a wall makes no sound, and a half-pushed
 * stick walks with half the steps. Returns how many steps fell due this frame.
 */
export function createStepClock({ stride = 1.35, minSpeed = STEP_MIN_SPEED } = {}) {
  let travelled = 0;
  return {
    get travelled() { return travelled; },
    /** speed in m/s, dt in seconds. 0 unless a stride boundary was crossed. */
    advance(speed, dt) {
      const s = Number(speed);
      const d = Number(dt);
      if (!Number.isFinite(s) || !Number.isFinite(d) || s < minSpeed || d <= 0) return 0;
      travelled += s * d;
      const steps = Math.floor(travelled / stride);
      travelled -= steps * stride;
      return steps;
    },
    reset() { travelled = 0; }
  };
}

// A log entry shows what was actually heard, so a non-finite number is
// recorded as null ("not meaningful") rather than a fabricated 0 that would
// read as a real measurement.
function finiteOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

/** Footstep loudness scales gently with speed but never exceeds the ceiling. */
export function footstepGain(speed, walkSpeed) {
  const s = Number(speed);
  const w = Number(walkSpeed);
  if (!Number.isFinite(s) || !Number.isFinite(w) || w <= 0 || s <= 0) return 0;
  const ratio = Math.min(1, s / w);
  return clampGain(FOOTSTEP.gain * (0.6 + 0.4 * ratio), MAX_CUE_GAIN);
}

// --- NPC footsteps ---------------------------------------------------------
// The rule lives in src/npc-footsteps.js (the pure decision module) so there is
// a single source of truth; audio.js only re-exports it for callers that already
// import the soundscape module, and multiplies a step's gain by the result.
export {
  NPC_STEP_FULL_GAIN_DISTANCE,
  NPC_STEP_MAX_HEAR_DISTANCE,
  npcStepGainScale
} from './npc-footsteps.js';

// --- Preferences ----------------------------------------------------------

export const AUDIO_KEY = 'amazing-adventure:audio';

/**
 * Reads the saved preference. Sound defaults ON, because a silent adventure game
 * is the surprising case, but the choice is remembered once made.
 */
export function readPreference(getItem) {
  try {
    const raw = getItem?.(AUDIO_KEY);
    if (raw === 'off') return { enabled: false, volume: 0.7 };
    if (raw === 'on') return { enabled: true, volume: 0.7 };
  } catch {
    // Private mode can throw on read; fall through to the default.
  }
  return { enabled: true, volume: 0.7 };
}

export function writePreference(setItem, enabled) {
  // No writer means nothing was stored, so this must report failure rather than
  // claim the preference was saved.
  if (typeof setItem !== 'function') return false;
  try {
    setItem(AUDIO_KEY, enabled ? 'on' : 'off');
    return true;
  } catch {
    return false;
  }
}

// --- Browser binding ------------------------------------------------------

/**
 * Creates the soundscape. Nothing is started until `start()` is called from a
 * real user gesture, and every method is a no-op when sound is off or when the
 * platform has no Web Audio at all, so audio can never break the game.
 */
export function createSoundscape({ AudioContextClass, preference, persist = null } = {}) {
  let ctx = null;
  let master = null;
  let drone = null;
  let bed = null;
  let fountainBed = null;
  // Round 247: the rain bed, a third looping noise source beside the lane and
  // fountain beds. Its level rides the weather pulse, so it is the one bed that
  // changes without the player moving or the phase turning.
  let rainBed = null;
  let rainClock = 0;
  // Round 248: the ground's wetness at the last reported clock second, 0 dry.
  let stepWetness = 0;
  let enabled = preference?.enabled ?? true;
  let volume = preference?.volume ?? 0.7;
  let currentPhase = 'day';
  let currentArea = 'plaza';
  let started = false;
  // Where the player stands, once anything tells us. Null until then, so the
  // bed falls back to the area rule and an early start() does not silence it.
  let listener = null;

  /**
   * The bed gain for the current state: position-driven when we know where the
   * listener is (the murmur fades with distance from the lane), otherwise the
   * old area rule. Centralised so start/setArea/setEnabled/setVolume cannot
   * disagree about which rule is in force.
   */
  function bedGain() {
    return laneBedGainAt(listener, { muted: !enabled, volume, area: currentArea, phase: currentPhase });
  }

  /**
   * The fountain water bed gain for the current state. Position-driven when we
   * know the listener (full near the fountain at (0,0), fading with distance),
   * otherwise the area rule: audible in the plaza, silent in the lane. Phase
   * scaling is inside the pure module.
   */
  function fountainBedGain() {
    if (!listener || !Number.isFinite(Number(listener.x)) || !Number.isFinite(Number(listener.z))) {
      if (currentArea !== 'plaza') return 0;
      return clampGain(FOUNTAIN_MAX_GAIN * clampGain(volume, 1) * fountainWaterPhaseGain(currentPhase), MAX_AMBIENCE_GAIN);
    }
    return clampGain(fountainWaterGain(listener.x, listener.z, {
      muted: !enabled,
      volume,
      phase: currentPhase
    }), MAX_AMBIENCE_GAIN);
  }

  /**
   * The rain bed gain for the current state: the weather pulse at the last
   * reported clock second, scaled by volume and muffled inside the lane. The
   * pure rule in rainbed.js owns every clamp, so this stays finite.
   */
  function rainGain() {
    // Round 263: the listener position lets the covered factor follow the
    // lane's open ends; without one the area rule stands.
    return rainGainFor(rainClock, { muted: !enabled, volume, area: currentArea, point: listener });
  }

  /**
   * Stores the player's world position and, once the bed is running, fades it to
   * the distance-driven gain. A non-finite coordinate is ignored so a broken
   * player position never silences the bed or hands NaN to a ramp.
   */
  function applyListener(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) return listener;
    const rainBefore = rainGain();
    listener = { x: nx, z: nz };
    if (ctx && bed && started) fade(bed.gain, bedGain(), 0.3);
    if (ctx && fountainBed && started) fade(fountainBed.gain, fountainBedGain(), 0.3);
    // Only fade the rain bed when the spot actually changes its cover (the
    // canopy edge), so walking in the open never schedules a ramp per step.
    const rainAfter = rainGain();
    if (ctx && rainBed && started && rainAfter !== rainBefore) fade(rainBed.gain, rainAfter, 0.4);
    return listener;
  }

  function ensureContext() {
    if (ctx || !AudioContextClass) return ctx;
    try {
      ctx = new AudioContextClass();
      master = ctx.createGain();
      master.gain.value = enabled ? clampGain(volume, 1) : 0;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** Two detuned oscillators plus a lowpass: a soft, warm pad. */
  function buildDrone(phase) {
    const tone = phaseTone(phase);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = noteFrequency(tone.root);
    oscB.frequency.value = noteFrequency(tone.root + 12);
    oscA.detune.value = tone.detune;
    oscB.detune.value = -tone.detune;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.18;
    oscA.connect(filter);
    oscB.connect(bGain);
    bGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    oscA.start();
    oscB.start();
    return { gain, oscA, oscB, filter, phase };
  }

  /** A low, filtered noise bed for the market lane: chatter and clatter. */
  function buildBed() {
    if (!ctx || typeof ctx.createBufferSource !== 'function') return null;
    const buffer = getNoiseBuffer();
    if (!buffer) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = LANE_BED_CUTOFF;
    filter.Q.value = 0.7;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    try { source.start(); } catch { return null; }
    return { gain, source, filter };
  }

  /** A gentle, brighter filtered-noise bed for the plaza fountain's running water. */
  function buildFountainBed() {
    if (!ctx || typeof ctx.createBufferSource !== 'function') return null;
    const buffer = getNoiseBuffer();
    if (!buffer) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    // Higher and wider than the lane bed so the water reads as splashing
    // rather than the low market rumble.
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    try { source.start(); } catch { return null; }
    return { gain, source, filter };
  }

  /**
   * A light shower on stone: white noise through a bandpass well above the
   * lane's low rumble and the fountain's 900 Hz splash, so all three beds sit
   * in their own band and can play together without turning to mud. The gain
   * starts at zero and setRain() fades it to the pulse.
   */
  function buildRainBed() {
    if (!ctx || typeof ctx.createBufferSource !== 'function') return null;
    const buffer = getNoiseBuffer();
    if (!buffer) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 0.45;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    try { source.start(); } catch { return null; }
    return { gain, source, filter };
  }

  function fade(node, to, seconds = 1.2) {
    if (!ctx) return;
    const now = ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), now);
    node.gain.linearRampToValueAtTime(Math.max(0.0001, to), now + seconds);
  }

  /**
   * One second of white noise, built once and reused by every footstep. A
   * context without createBuffer (a fake, an ancient browser) simply gets no
   * footsteps; nothing else in the soundscape depends on it.
   */
  let noiseBuffer = null;
  function getNoiseBuffer() {
    if (noiseBuffer || !ctx || typeof ctx.createBuffer !== 'function') return noiseBuffer;
    try {
      const length = Math.floor(ctx.sampleRate || 44100);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate || 44100);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      noiseBuffer = null;
    }
    return noiseBuffer;
  }

  // A small recorded trace of the steps actually scheduled, so a browser check
  // can read back what a real step chose rather than trusting the maths in the
  // abstract. A ring buffer (cap 32) keeps it cheap and allocation-free between
  // steps; `count` rises for every scheduled step and is never reset by the ring,
  // so a caller can tell "cleared the visible entries" from "never stepped". The
  // entries are only written on the scheduled path (the `return true` at the end
  // of step()), never on a silent no-op, and a timestamp comes from ctx.currentTime
  // when a context exists.
  const STEP_LOG_CAP = 32;
  const stepEntries = [];
  let stepCount = 0;
  // A small trace of the cue names actually requested through play(), so a
  // browser check can read back which cue a dialogue path played rather than
  // trusting the code that chose it. Only the real play() path records (a
  // missing cue, muted or unstarted is a silent no-op), mirroring stepLog.
  const CUE_LOG_CAP = 64;
  const cueEntries = [];
  let cueCount = 0;
  // Round 253: the eave drip ticks actually scheduled, same ring reason as the
  // step and cue logs. Only the real scheduled path records.
  const DRIP_LOG_CAP = 32;
  const dripEntries = [];
  let dripCount = 0;

  /**
   * Stops the drone oscillators and both looping bed sources, and drops every
   * node reference so nothing keeps scheduling onto a "stopped" world. The
   * AudioContext itself is not closed: start() can still resume from where it
   * left off, so this is a guest gesture to silence the world, not a browser
   * reset. Internal so the return-object stop() is a thin guard.
   */
  function audioStop() {
    if (drone) {
      try { drone.oscA.stop(); drone.oscB.stop(); } catch { /* already stopped */ }
    }
    if (bed) {
      try { bed.source.stop(); } catch { /* already stopped */ }
    }
    if (fountainBed) {
      try { fountainBed.source.stop(); } catch { /* already stopped */ }
    }
    if (rainBed) {
      try { rainBed.source.stop(); } catch { /* already stopped */ }
    }
    drone = null;
    bed = null;
    fountainBed = null;
    rainBed = null;
    started = false;
  }

  return {
    get enabled() { return enabled; },
    get started() { return started; },
    get phase() { return currentPhase; },
    get area() { return currentArea; },

    /** Must be called from a user gesture. Safe to call repeatedly. */
    start() {
      if (started) return true;
      if (!ensureContext()) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      drone = buildDrone(currentPhase);
      fade(drone.gain, enabled ? phaseTone(currentPhase).gain : 0, 1.6);
      bed = buildBed();
      if (bed) fade(bed.gain, bedGain(), 1.6);
      fountainBed = buildFountainBed();
      if (fountainBed) fade(fountainBed.gain, fountainBedGain(), 1.6);
      rainBed = buildRainBed();
      if (rainBed) fade(rainBed.gain, rainGain(), 1.6);
      started = true;
      return true;
    },

    stop() {
      if (!ctx) return;
      audioStop();
    },

    setEnabled(on) {
      enabled = Boolean(on);
      // Persisting is the caller's business: this module must not reach into
      // storage itself, so it takes a writer or nothing.
      if (persist) writePreference(persist, enabled);
      if (!ctx || !master) return enabled;
      master.gain.setTargetAtTime(enabled ? clampGain(volume, 1) : 0, ctx.currentTime, 0.08);
      if (bed) fade(bed.gain, bedGain(), 0.3);
      if (fountainBed) fade(fountainBed.gain, fountainBedGain(), 0.3);
      if (rainBed) fade(rainBed.gain, rainGain(), 0.3);
      return enabled;
    },

    toggle() { return this.setEnabled(!enabled); },

    setVolume(next) {
      volume = clampGain(next, 1);
      if (ctx && master && enabled) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.08);
      if (ctx && bed && enabled) fade(bed.gain, bedGain(), 0.3);
      if (ctx && fountainBed && enabled) fade(fountainBed.gain, fountainBedGain(), 0.3);
      if (ctx && rainBed && enabled) fade(rainBed.gain, rainGain(), 0.3);
      return volume;
    },

    /** Follows the day cycle: the drone shifts root and level with the phase,
     *  and the lane bed fades to its phase-scaled gain so the market crowd is
     *  quieter at dusk and much quieter at night. */
    setPhase(phase) {
      if (phase === currentPhase) return;
      currentPhase = phase;
      // Fade the bed even when the audio graph has not started yet, so a phase
      // change before start() is still reflected by the tracked phase on the
      // next start()/bedGain() call. When the bed node exists, fade it now.
      if (ctx && bed && started) fade(bed.gain, bedGain(), 0.8);
      if (ctx && fountainBed && started) fade(fountainBed.gain, fountainBedGain(), 0.8);
      if (ctx && rainBed && started) fade(rainBed.gain, rainGain(), 0.8);
      if (!ctx || !drone) return;
      const tone = phaseTone(phase);
      setTimeout(() => {
        if (!ctx || !drone) return;
        try {
          drone.oscA.frequency.setTargetAtTime(noteFrequency(tone.root), ctx.currentTime, 0.4);
          drone.oscB.frequency.setTargetAtTime(noteFrequency(tone.root + 12), ctx.currentTime, 0.4);
          drone.oscA.detune.setTargetAtTime(tone.detune, ctx.currentTime, 0.4);
          drone.oscB.detune.setTargetAtTime(-tone.detune, ctx.currentTime, 0.4);
          fade(drone.gain, enabled ? tone.gain : 0, 0.9);
        } catch { /* context closed mid-fade */ }
      }, 0);
    },

    /**
     * Follows the player's location: the market bed plays only in the lane.
     * Kept for callers that only know the area name; when setListenerPosition
     * has been used the bed is driven by position instead, so this still tracks
     * the area (which other code reads) without overriding the distance falloff.
     */
    setArea(area) {
      currentArea = area || currentArea;
      if (!ctx || !bed || !started) return currentArea;
      fade(bed.gain, bedGain(), 1.0);
      if (fountainBed) fade(fountainBed.gain, fountainBedGain(), 1.0);
      // The lane's roof covers the rain too, so an area change moves this bed.
      if (rainBed) fade(rainBed.gain, rainGain(), 1.0);
      return currentArea;
    },

    /**
     * Where the player is in world x/z. Drives the crowd bed by distance: full
     * inside the lane, fading to silence MURMUR_MAX_HEAR_DISTANCE away, instead
     * of a hard on/off at the boundary. Safe before start() -- the position is
     * remembered and applied when the bed is built -- and with a non-finite
     * coordinate, which leaves the last known position in force.
     */
    setListenerPosition(x, z) { return applyListener(x, z); },

    /**
     * Reports the clock second the weather is being drawn at. The gain rides
     * the same rainIntensityAt pulse as the streaks and splashes, so a setRain
     * on the per-frame path would schedule a fresh fade every frame; main.js
     * calls this only when the reported second has moved, and the short 0.4 s
     * fade bridges the step so the bed breathes rather than zippers. A junk
     * second keeps the last good clock. Returns the gain the bed fades to, so
     * a caller can read the answer without an AudioContext.
     */
    setRain(seconds) {
      if (typeof seconds === 'number' && Number.isFinite(seconds)) {
        rainClock = seconds;
        // A rain bed faded even before start() keeps the tracked clock; the
        // node is built at start() from the same rainGain().
        if (ctx && rainBed && started) fade(rainBed.gain, rainGain(), 0.4);
      }
      return rainGain();
    },

    /** The rain bed gain for the current state (no AudioContext needed). */
    rainBedGain() { return rainGain(); },

    /** Round 248: the ground's wetness (0..1) the next steps shift by. */
    setStepWetness(wet) {
      const next = Number(wet);
      stepWetness = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
      return stepWetness;
    },

    /* Optional alias some callers use; identical to setListenerPosition. */
    setPosition(x, z) { return applyListener(x, z); },

    /** The stored listener position, or null if nothing has reported one yet. */
    get listener() { return listener ? { ...listener } : null; },

    /**
     * One footstep: a filtered noise thud. Same safety contract as play() --
     * silent when off, unstarted, or when the platform cannot make noise.
     * `speed`/`walkSpeed` set the loudness; `variant` (0/1) still normalises the
     * left/right alternation for callers that track it; `surface` picks the
     * filter colour so stone, wood and grass read as different ground.
     * `stride` is the walker's stride length in metres: 0, missing or non-finite
     * means "unknown, use the reference walk". With no stride the pace still
     * comes from speed over walkSpeed alone, so every variety scale is the
     * identity only at a pace of exactly 1: a walker slower than their own
     * reference speed steps a little quieter and darker, a faster one a little
     * louder and brighter. The surface colour, gain floor and envelope are
     * otherwise unchanged. When a real stride is given, step-variety derives
     * the step's timbre from the pace (speed over walkSpeed, scaled by the
     * reference stride over this one): a sprint gets a brighter cut-off and a
     * nudge up in gain, a plod a darker one. The one intentional audible change
     * to old callers is that the ±FOOTSTEP.cutoffJitter alternation is gone from
     * the filter, replaced by the pace-derived cutoffScale.
     * `gainScale` attenuates the whole step (default 1): NPC callers pass
     * npcStepGainScale(distance) so a far walker is faint and one across the
     * plaza is silent. Values above 1 clamp to 1, so no caller can raise a step
     * above the ceiling; a broken value falls back to 1.
     * `pan` places the step in the stereo field, negative left, positive right
     * (the StereoPannerNode convention). Default 0, centred, which is right for
     * the player's own feet -- the listener never hears their own steps off to
     * one side. NPC callers pass stepPan(...).pan so a villager on the player's
     * left is heard on the left. A broken or non-finite value is centred rather
     * than throwing. The pan is a plain constant per step, not an automatable
     * curve: a footstep is ~0.16 s, shorter than a head turn, so interpolating
     * across it would only smear the transient.
     */
    step({ speed = 0, walkSpeed = 1, variant = 0, surface, gainScale = 1, stride = 0, pan = 0, wetness } = {}) {
      if (!enabled || !ctx || !master || !started) return false;
      if (typeof ctx.createBufferSource !== 'function') return false;
      const buffer = getNoiseBuffer();
      if (!buffer) return false;
      // A surface whose numbers are broken (only reachable if the table is ever
      // edited badly) falls back to the default stone rather than silencing the
      // step or handing NaN to a filter node.
      let over = footstepSurface(surface);
      if (!Number.isFinite(over.cutoff) || !Number.isFinite(over.q) || !Number.isFinite(over.gain)) {
        over = footstepSurface();
      }
      // Round 248: the shower makes stone read brighter, a touch louder and a
      // little less resonant. The wetness is the caller's (main.js reports the
      // ground's; the default is the last clock second's surfaceWetness), and
      // wetstep.js clamps it and passes a junk value through as dry.
      const stepWet = wetness === undefined ? stepWetness : wetness;
      const wetShift = wetFootstep(over, stepWet);
      if (Number.isFinite(wetShift.cutoff) && Number.isFinite(wetShift.q) && Number.isFinite(wetShift.gain)) {
        over = { cutoff: wetShift.cutoff, q: wetShift.q, gain: wetShift.gain };
      }
      // The pace/stride timbre, from the pure module. stride is the walker's
      // metres per step; 0/missing/non-finite means "unknown" and the module
      // falls back to the reference walk. With no stride the pace still comes
      // from speed over walkSpeed alone, so the scales are the identity only at
      // pace exactly 1 (see the header above for what that does to loudness).
      const v = stepVariety({ speed, walkSpeed, strideLength: stride, variant });
      const scale = Number.isFinite(Number(gainScale)) ? Math.max(0, Math.min(1, Number(gainScale))) : 1;
      const gainValue = clampGain(footstepGain(speed, walkSpeed) * over.gain * v.gainScale * scale, MAX_CUE_GAIN);
      if (gainValue <= 0) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      // The pace-derived cutoffScale replaces the old hand-set alternation: a
      // sprint reads brighter than a plod. If the surface's cutoff is somehow
      // non-finite after the fallback above, take it whole rather than hand NaN
      // to the filter node.
      const cutoff = over.cutoff * v.cutoffScale;
      filter.frequency.value = Number.isFinite(cutoff) ? cutoff : over.cutoff;
      filter.Q.value = over.q;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainValue, now + FOOTSTEP.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + FOOTSTEP.attack + FOOTSTEP.length + FOOTSTEP.release);
      // The pan is clamped here rather than trusted from the caller: a NaN would
      // silently mute the node on some implementations, and a value outside
      // -1..1 means nothing. A context without a stereo panner (older Safari, and
      // every unit-test fake) is a real possibility, so the graph falls back to
      // the centred path instead of dropping the step.
      const panRaw = Number(pan);
      const panValue = Number.isFinite(panRaw) ? Math.max(-1, Math.min(1, panRaw)) : 0;
      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner) panner.pan.value = panValue;
      // Without a panner the step is centred whether or not a pan was asked for,
      // so the log records the centred value rather than the request.
      const appliedPan = panner ? panValue : 0;
      source.connect(filter);
      filter.connect(gain);
      if (panner) {
        gain.connect(panner);
        panner.connect(master);
      } else {
        gain.connect(master);
      }
      // Start at a random offset so consecutive steps never reuse the same
      // slice of noise; the buffer is a full second, the step is ~0.16 s.
      const offset = Math.random() * Math.max(0, (buffer.duration || 1) - 0.3);
      source.start(now, offset);
      source.stop(now + FOOTSTEP.attack + FOOTSTEP.length + FOOTSTEP.release + 0.02);
      // Recorded only here, on a step that was really scheduled. The entry is a
      // frozen copy so a reader cannot mutate the log, and the ring drops the
      // oldest past the cap while `count` keeps rising.
      stepCount += 1;
      stepEntries.push(Object.freeze({
        at: finiteOrNull(now),
        speed: finiteOrNull(Number(speed)),
        walkSpeed: finiteOrNull(Number(walkSpeed)),
        // The stride actually applied: a junk value is recorded as 0 (unknown),
        // matching what the maths used, so the evidence shows what was heard
        // rather than the raw input a caller happened to pass.
        stride: v.source === 'stride' ? finiteOrNull(Number(stride)) : 0,
        variant: v.variant,
        pace: finiteOrNull(v.pace),
        strideScale: finiteOrNull(v.strideScale),
        cutoffScale: finiteOrNull(v.cutoffScale),
        gainScale: finiteOrNull(v.gainScale),
        cutoff: finiteOrNull(filter.frequency.value),
        gain: finiteOrNull(gainValue),
        // The pan actually applied, after the clamp: evidence reads what was
        // heard, so a junk input is recorded as the centred 0 it became.
        pan: appliedPan,
        panned: panner !== null,
        surface: typeof surface === 'string' ? surface : null,
        wetness: wetShift.wet
      }));
      if (stepEntries.length > STEP_LOG_CAP) stepEntries.shift();
      return true;
    },

    /**
     * What the last scheduled steps actually chose, for the browser checks: the
     * count of every step ever scheduled plus the most recent entries (cap 32).
     * Reads the recorded copies, so nothing the caller does can disturb them.
     */
    stepLog() {
      return { count: stepCount, entries: stepEntries.slice() };
    },

    /**
     * What the last scheduled cues actually were, for the browser checks: the
     * count of every cue ever requested plus the most recent entries (cap 64).
     */
    cueLog() {
      return { count: cueCount, entries: cueEntries.slice() };
    },

    /** Empties the visible cue entries; the count keeps rising. */
    clearCueLog() {
      cueEntries.length = 0;
    },

    /** Empties the visible step entries; the count keeps rising. */
    clearStepLog() {
      stepEntries.length = 0;
    },

    /**
     * Round 253: one eave drip tick. A short high sine through a fast attack
     * and exponential decay, panned when the context has a stereo panner.
     * `gain` is the caller's (eavedripsound.js already folded distance, wall,
     * phase and intensity in) and is clamped to the cue ceiling; a non-finite
     * or non-positive gain is silence and returns false, as do muted, unstarted
     * or pannerless contexts without a master. `pitch` is clamped to DRIP's
     * range. Only the scheduled path records in the drip log.
     */
    drip({ gain = 0, pan = 0, pitch = 0 } = {}) {
      if (!enabled || !ctx || !master || !started) return false;
      const level = clampGain(Number(gain), MAX_CUE_GAIN);
      if (level <= 0) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      const rawPitch = Number(pitch);
      if (!Number.isFinite(rawPitch) || rawPitch <= 0) return false;
      const hz = Math.max(DRIP.minHz, Math.min(DRIP.maxHz, rawPitch));
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(level, now + DRIP.attack);
      env.gain.exponentialRampToValueAtTime(0.0001, now + DRIP.attack + DRIP.length + DRIP.release);
      osc.connect(env);
      const panRaw = Number(pan);
      const panValue = Number.isFinite(panRaw) ? Math.max(-1, Math.min(1, panRaw)) : 0;
      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = panValue;
        env.connect(panner);
        panner.connect(master);
      } else {
        env.connect(master);
      }
      osc.start(now);
      osc.stop(now + DRIP.attack + DRIP.length + DRIP.release + 0.02);
      dripCount += 1;
      dripEntries.push(Object.freeze({
        at: finiteOrNull(now),
        gain: level,
        pan: panner ? panValue : 0,
        pitch: hz
      }));
      if (dripEntries.length > DRIP_LOG_CAP) dripEntries.shift();
      return true;
    },

    /** The eave drip ticks actually scheduled: count plus the latest entries. */
    dripLog() {
      return { count: dripCount, entries: dripEntries.slice() };
    },

    /** Empties the visible drip entries; the count keeps rising. */
    clearDripLog() {
      dripEntries.length = 0;
    },

    /** The soundscape's stored volume (0..1); debug read. */
    volume() { return volume; },

    /**
     * A cue at a caller-chosen gain, for the ambient exchange's quiet marker.
     * The whole soundscape stays quiet on purpose; the ambience is even quieter,
     * so it scales the envelope rather than borrowing the table's louder
     * default. Total: a missing cue, muted, or unstarted context is silent.
     */
    playScaled(name, gain) {
      const cue = CUES[name];
      if (!cue || !enabled || !ctx || !master || !started) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      const level = clampGain(Number(gain), MAX_CUE_GAIN);
      if (level <= 0) return false;
      const tone = phaseTone(currentPhase);
      const midi = pentatonicNote(tone.root + 24, cue.degree);
      const freq = noteFrequency(midi);
      const env = envelope(level);
      const now = ctx.currentTime;
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(env.peak, now + env.attack);
      gainNode.gain.linearRampToValueAtTime(env.peak * 0.6, now + env.attack + env.hold);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + env.attack + env.hold + cue.length + env.release);
      gainNode.connect(master);
      for (const [multiple, partialLevel] of cue.partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq * multiple;
        const partialGain = ctx.createGain();
        partialGain.gain.value = partialLevel;
        osc.connect(partialGain);
        partialGain.connect(gainNode);
        osc.start(now);
        osc.stop(now + cueDuration(cue) + 0.05);
      }
      return true;
    },

    play(name) {
      const cue = CUES[name];
      // `started` is part of this contract, not just a convenience flag: after
      // stop() the drone is gone but the context and master still exist, so
      // without this check a cue would keep scheduling notes onto an output the
      // caller believes is shut down.
      if (!cue || !enabled || !ctx || !master || !started) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      // Record the requested cue here: this is the real play path, the one
      // every cue('name') caller uses.
      cueCount += 1;
      if (cueEntries.length >= CUE_LOG_CAP) cueEntries.shift();
      cueEntries.push({ name });
      const tone = phaseTone(currentPhase);
      const midi = pentatonicNote(tone.root + 24, cue.degree);
      const freq = noteFrequency(midi);
      const env = envelope(cueGain(cue));
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(env.peak, now + env.attack);
      gain.gain.linearRampToValueAtTime(env.peak * 0.6, now + env.attack + env.hold);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + env.attack + env.hold + cue.length + env.release);
      gain.connect(master);
      const oscs = [];
      for (const [multiple, level] of cue.partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq * multiple;
        const partialGain = ctx.createGain();
        partialGain.gain.value = level;
        osc.connect(partialGain);
        partialGain.connect(gain);
        osc.start(now);
        osc.stop(now + cueDuration(cue) + 0.05);
        oscs.push(osc);
      }
      return true;
    }
  };
}
