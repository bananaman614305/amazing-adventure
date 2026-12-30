// The canopy's eave drip ticks: the pure sound module's contract. The ticks are
// sparse, seeded and quiet, they sound only while the drip field has intensity,
// they fall with distance and behind the north wall, and the tick window is
// bounded so a clock jump cannot burst stale plinks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIP_SOUND_SEED, DRIP_SOUND_VOICES, DRIP_SOUND_MAX_VOICES, DRIP_SOUND_MIN_PERIOD,
  DRIP_SOUND_MAX_PERIOD, DRIP_SOUND_MIN_HZ, DRIP_SOUND_MAX_HZ, DRIP_SOUND_MAX_GAIN,
  DRIP_SOUND_FULL_DISTANCE, DRIP_SOUND_MAX_HEAR_DISTANCE, DRIP_SOUND_MAX_WINDOW,
  DRIP_SOUND_MAX_EVENTS, DRIP_SOUND_PHASE_GAIN,
  eaveDripVoices, eaveDripPhaseGain, eaveDripGain, eaveDripPan, eaveDripEvents
} from '../src/eavedripsound.js';
import { dropsEaveXs, dropsIntensity, DROPS_MIN_INTENSITY } from '../src/lanecanopydrops.js';
import { murmurOcclusion } from '../src/occlusion.js';
import { MAX_CUE_GAIN } from '../src/audio.js';

// A rain pulse at clock 8 and a dry spell at clock 114 (see weather.js).
const RAIN = 8;
const DUSK_RAIN = 78;
const DRY = 114;

test('the drip sound constants keep the ticks quiet and narrow', () => {
  assert.ok(DRIP_SOUND_MAX_GAIN > 0 && DRIP_SOUND_MAX_GAIN <= MAX_CUE_GAIN,
    'a single tick stays within the cue ceiling');
  assert.ok(DRIP_SOUND_MIN_HZ < DRIP_SOUND_MAX_HZ);
  assert.ok(DRIP_SOUND_MIN_PERIOD > 0 && DRIP_SOUND_MIN_PERIOD < DRIP_SOUND_MAX_PERIOD);
  assert.ok(DRIP_SOUND_FULL_DISTANCE > 0 && DRIP_SOUND_FULL_DISTANCE < DRIP_SOUND_MAX_HEAR_DISTANCE);
  assert.ok(DRIP_SOUND_MAX_WINDOW > 0 && DRIP_SOUND_MAX_WINDOW <= 1);
  assert.ok(DRIP_SOUND_MAX_EVENTS >= 1 && DRIP_SOUND_MAX_EVENTS <= 8);
  assert.ok(DRIP_SOUND_VOICES > 0 && DRIP_SOUND_VOICES <= DRIP_SOUND_MAX_VOICES);
  for (const phase of ['day', 'dusk', 'night']) {
    assert.ok(DRIP_SOUND_PHASE_GAIN[phase] > 0 && DRIP_SOUND_PHASE_GAIN[phase] <= 1);
  }
});

test('the voice table is seeded, well-formed and hangs on the eaves', () => {
  const voices = eaveDripVoices();
  assert.equal(voices.length, DRIP_SOUND_VOICES);
  const eaveXs = dropsEaveXs();
  for (const v of voices) {
    assert.equal(Object.isFrozen(v), true, 'each voice is frozen');
    for (const key of ['x', 'z', 'period', 'phase', 'pitch']) {
      assert.ok(Number.isFinite(v[key]), `${key} is finite`);
    }
    const band = Math.min(Math.abs(v.x - eaveXs[0]), Math.abs(v.x - eaveXs[1]));
    assert.ok(band <= 0.28 + 1e-9, `voice x ${v.x} is on an eave line`);
    assert.ok(v.z >= -24.4 - 1e-9 && v.z <= -18.4 + 1e-9, `voice z ${v.z} is in the span`);
    assert.ok(v.period >= DRIP_SOUND_MIN_PERIOD && v.period <= DRIP_SOUND_MAX_PERIOD);
    assert.ok(v.phase >= 0 && v.phase < v.period);
    assert.ok(v.pitch >= DRIP_SOUND_MIN_HZ && v.pitch <= DRIP_SOUND_MAX_HZ);
  }
  // Both eave lines are represented.
  assert.ok(voices.some((v) => Math.abs(v.x - eaveXs[0]) < Math.abs(v.x - eaveXs[1])));
  assert.ok(voices.some((v) => Math.abs(v.x - eaveXs[1]) < Math.abs(v.x - eaveXs[0])));
  // Determinism: identical calls give bit-identical voices.
  assert.equal(JSON.stringify(eaveDripVoices()), JSON.stringify(voices));
  // A different seed gives a different table.
  assert.notEqual(JSON.stringify(eaveDripVoices({ seed: DRIP_SOUND_SEED + 1 })), JSON.stringify(voices));
});

test('the voice count is clamped and junk input is total', () => {
  assert.equal(eaveDripVoices({ count: 0 }).length, 0);
  assert.equal(eaveDripVoices({ count: -5 }).length, 0);
  assert.equal(eaveDripVoices({ count: 3.9 }).length, 3, 'floored');
  assert.equal(eaveDripVoices({ count: 999 }).length, DRIP_SOUND_MAX_VOICES, 'capped');
  assert.equal(eaveDripVoices({ count: NaN }).length, DRIP_SOUND_VOICES);
  assert.equal(eaveDripVoices({ count: Infinity }).length, DRIP_SOUND_VOICES);
  assert.equal(eaveDripVoices({ count: '12' }).length, DRIP_SOUND_VOICES);
  assert.equal(eaveDripVoices({ seed: NaN }).length, DRIP_SOUND_VOICES);
  assert.equal(JSON.stringify(eaveDripVoices({ seed: NaN })), JSON.stringify(eaveDripVoices()));
  assert.equal(eaveDripVoices(null).length, DRIP_SOUND_VOICES);
  const hostile = { get count() { throw new Error('boom'); } };
  assert.equal(eaveDripVoices(hostile).length, DRIP_SOUND_VOICES);
});

test('an unknown phase falls back to day', () => {
  assert.equal(eaveDripPhaseGain('dusk'), 1);
  assert.equal(eaveDripPhaseGain('nonsense'), DRIP_SOUND_PHASE_GAIN.day);
  assert.equal(eaveDripPhaseGain(undefined), DRIP_SOUND_PHASE_GAIN.day);
  assert.equal(eaveDripPhaseGain({}), DRIP_SOUND_PHASE_GAIN.day);
});

test('a tick is silent when dry, muted or out of earshot', () => {
  const voice = { x: 10, z: -20 };
  const near = { x: 10, z: -20.5 };
  assert.ok(eaveDripGain(voice, near, { seconds: RAIN }) > 0, 'raining gives a tick');
  assert.equal(eaveDripGain(voice, near, { seconds: DRY }), 0, 'a dry clock is silent');
  assert.equal(eaveDripGain(voice, near, { seconds: DRY, phase: 'dusk', volume: 1 }), 0);
  assert.equal(eaveDripGain(voice, near, { seconds: RAIN, muted: true }), 0);
  assert.ok(eaveDripGain(voice, near, { seconds: RAIN, muted: 'yes' }) > 0,
    'muted counts only when literally true');
  assert.equal(eaveDripGain(voice, near, { seconds: RAIN, volume: 0 }), 0);
  assert.equal(eaveDripGain(voice, near, { seconds: RAIN, volume: NaN }), 0, 'junk volume is silence');
  assert.equal(eaveDripGain(voice, near, { seconds: NaN }), 0);
  // Right at the hear edge and beyond.
  assert.equal(eaveDripGain(voice, { x: 10, z: -20 + DRIP_SOUND_MAX_HEAR_DISTANCE }, { seconds: RAIN }), 0);
  assert.equal(eaveDripGain(voice, { x: 10, z: -20 + DRIP_SOUND_MAX_HEAR_DISTANCE + 5 }, { seconds: RAIN }), 0);
  // The gain never exceeds the ceiling.
  const g = eaveDripGain(voice, near, { seconds: DUSK_RAIN, phase: 'dusk', volume: 1 });
  assert.ok(g > 0 && g <= DRIP_SOUND_MAX_GAIN);
});

test('the tick falls with distance and is muffled behind the north wall', () => {
  const voice = { x: 5.7, z: -20 };
  const near = { x: 5.7, z: -20 };
  const mid = { x: 5.7, z: -20 + (DRIP_SOUND_FULL_DISTANCE + DRIP_SOUND_MAX_HEAR_DISTANCE) / 2 };
  const opts = { seconds: RAIN };
  const gNear = eaveDripGain(voice, near, opts);
  const gMid = eaveDripGain(voice, mid, opts);
  assert.ok(gNear > 0 && gMid > 0);
  assert.ok(gMid < gNear, 'the mid-distance tick is quieter');
  // Within the full distance the gain is flat.
  assert.equal(eaveDripGain(voice, { x: 5.7, z: -20 + DRIP_SOUND_FULL_DISTANCE / 2 }, opts), gNear);
  // Plaza side, behind the wall (not at the gate opening) and within earshot.
  const behind = { x: 3, z: -15 };
  const occ = murmurOcclusion(behind.x, behind.z);
  assert.ok(occ < 1, 'the spot really is behind the wall');
  const gBehind = eaveDripGain(voice, behind, opts);
  const distanceBehind = Math.hypot(voice.x - behind.x, voice.z - behind.z);
  assert.ok(distanceBehind < DRIP_SOUND_MAX_HEAR_DISTANCE);
  const unoccluded = gNear * (DRIP_SOUND_MAX_HEAR_DISTANCE - distanceBehind)
    / (DRIP_SOUND_MAX_HEAR_DISTANCE - DRIP_SOUND_FULL_DISTANCE);
  assert.ok(Math.abs(gBehind - unoccluded * occ) < 1e-12, 'the wall factor is exactly murmurOcclusion');
  // The lane side is not occluded.
  assert.equal(murmurOcclusion(near.x, near.z), 1);
});

test('phase and volume scale the tick', () => {
  const voice = { x: 10, z: -20 };
  const near = { x: 10, z: -20 };
  const day = eaveDripGain(voice, near, { seconds: RAIN, phase: 'day' });
  const dusk = eaveDripGain(voice, near, { seconds: RAIN, phase: 'dusk' });
  const night = eaveDripGain(voice, near, { seconds: RAIN, phase: 'night' });
  assert.ok(dusk > night && night > day, 'dusk loudest, night then day');
  const half = eaveDripGain(voice, near, { seconds: RAIN, phase: 'dusk', volume: 0.5 });
  assert.ok(Math.abs(half - dusk / 2) < 1e-12);
  const unknown = eaveDripGain(voice, near, { seconds: RAIN, phase: 'golden hour' });
  assert.ok(Math.abs(unknown - day) < 1e-12, 'unknown phase reads as day');
});

test('junk voice and listener give silence, never a throw or NaN', () => {
  const good = { x: 10, z: -20 };
  for (const bad of [null, undefined, 7, 'x', [], { x: NaN, z: -20 }, { x: 10, z: Infinity }, {}]) {
    assert.equal(eaveDripGain(bad, good, { seconds: RAIN }), 0);
    assert.equal(eaveDripGain(good, bad, { seconds: RAIN }), 0);
  }
  assert.equal(eaveDripGain(good, good, null), 0, 'no seconds means dry');
  const hostile = { get seconds() { throw new Error('boom'); } };
  assert.equal(eaveDripGain(good, good, hostile), 0);
});

test('the pan is finite, inside [-1, 1], and centred on the voice', () => {
  const voice = { x: 12, z: -20 };
  assert.equal(eaveDripPan(voice, { x: 12, z: -20 }, 0), 0, 'on top of the voice is centred');
  const right = eaveDripPan(voice, { x: 10, z: -20 }, 0); // facing -Z, voice to the +x side
  assert.ok(right > 0 && right <= 1, `right side pans right: ${right}`);
  const left = eaveDripPan({ x: 8, z: -20 }, { x: 10, z: -20 }, 0);
  assert.ok(left < 0 && left >= -1, `left side pans left: ${left}`);
  for (const junk of [null, {}, { x: NaN, z: 0 }, { x: 1, z: 1 }]) {
    const pan = eaveDripPan(junk, { x: 10, z: -20 }, NaN);
    assert.ok(Number.isFinite(pan) && pan >= -1 && pan <= 1);
  }
});

test('events sit in the half-open window (from, to], strictly after from', () => {
  const voices = [{ x: 10, z: -20, period: 2, phase: 0.5, pitch: 1200 }];
  const listener = { x: 10, z: -20 };
  const opts = { voices, listener, seconds: RAIN, yaw: 0 };
  const ev = eaveDripEvents({ ...opts, from: 2.4, to: 2.6 });
  assert.equal(ev.length, 1);
  assert.equal(ev[0].at, 2.5);
  assert.equal(ev[0].voice, 0);
  assert.equal(ev[0].x, 10);
  assert.equal(ev[0].z, -20);
  assert.equal(ev[0].pitch, 1200);
  assert.ok(ev[0].gain > 0 && ev[0].gain <= DRIP_SOUND_MAX_GAIN);
  assert.ok(Number.isFinite(ev[0].pan));
  assert.equal(Object.isFrozen(ev[0]), true);
  // Starting exactly on a tick does not repeat it; the next one is out of the window.
  assert.deepEqual(eaveDripEvents({ ...opts, from: 2.5, to: 2.6 }), []);
  // Ending exactly on a tick includes it.
  const edge = eaveDripEvents({ ...opts, from: 2.4999, to: 2.5 });
  assert.equal(edge.length, 1);
  assert.equal(edge[0].at, 2.5);
});

test('events reject junk, reversed and over-long windows', () => {
  const voices = [{ x: 10, z: -20, period: 0.01, phase: 0, pitch: 1200 }];
  const listener = { x: 10, z: -20 };
  const base = { voices, listener, seconds: RAIN, yaw: 0 };
  assert.deepEqual(eaveDripEvents({ ...base, from: 1, to: 1 }), []);
  assert.deepEqual(eaveDripEvents({ ...base, from: 2, to: 1 }), []);
  assert.deepEqual(eaveDripEvents({ ...base, from: NaN, to: 1 }), []);
  assert.deepEqual(eaveDripEvents({ ...base, from: 1, to: Infinity }), []);
  assert.deepEqual(eaveDripEvents({ ...base, from: '1', to: 2 }), []);
  assert.deepEqual(eaveDripEvents({ ...base, from: 1, to: 1 + DRIP_SOUND_MAX_WINDOW + 0.001 }), []);
  // Exactly the max window is allowed, and one tick per voice.
  const ok = eaveDripEvents({ ...base, from: 1, to: 1 + DRIP_SOUND_MAX_WINDOW });
  assert.equal(ok.length, 1);
  assert.deepEqual(eaveDripEvents(null), []);
  assert.deepEqual(eaveDripEvents({ from: 1, to: 1.1, voices: 'junk', listener }), []);
  const hostile = { get from() { throw new Error('boom'); } };
  assert.deepEqual(eaveDripEvents(hostile), []);
});

test('a single window is capped, sorted oldest first, and drops silent ticks', () => {
  const voices = [];
  for (let i = 0; i < 10; i += 1) {
    voices.push({ x: 10, z: -20, period: 1, phase: 0.2 * i, pitch: 900 + i * 50 });
  }
  const listener = { x: 10, z: -20 };
  const ev = eaveDripEvents({ voices, listener, seconds: RAIN, from: 1.01, to: 1.45, yaw: 0 });
  assert.equal(ev.length, DRIP_SOUND_MAX_EVENTS, 'capped at the max events');
  for (let i = 1; i < ev.length; i += 1) {
    assert.ok(ev[i].at >= ev[i - 1].at, 'sorted by time');
  }
  // Two voices ticking at the same second sort by voice index.
  const same = eaveDripEvents({
    voices: [
      { x: 10, z: -20, period: 1, phase: 0.5, pitch: 1000 },
      { x: 10, z: -20, period: 1, phase: 0.5, pitch: 1100 }
    ],
    listener, seconds: RAIN, from: 2.4, to: 2.6, yaw: 0
  });
  assert.equal(same.length, 2);
  assert.deepEqual(same.map((e) => e.voice), [0, 1]);
  // Dry clock: the intensity drops every tick.
  assert.deepEqual(eaveDripEvents({ voices, listener, seconds: DRY, from: 1.01, to: 1.45, yaw: 0 }), []);
  // Seconds defaults to `to`: a raining `to` gives ticks, a dry one does not.
  assert.ok(eaveDripEvents({ voices, listener, from: 7.51, to: 8, yaw: 0 }).length > 0);
  assert.deepEqual(eaveDripEvents({ voices, listener, from: 113.9, to: 114, yaw: 0 }), []);
  // Pitch is clamped; junk entries are skipped.
  const clamped = eaveDripEvents({
    voices: [null, { x: 10, z: -20, period: 1, phase: 0.5, pitch: 99999 },
      { x: 10, z: -20, period: 0, phase: 0.5, pitch: 1000 }, { x: 10, z: -20, period: 1, phase: NaN, pitch: 1000 }],
    listener, seconds: RAIN, from: 2.4, to: 2.6, yaw: 0
  });
  assert.equal(clamped.length, 1);
  assert.equal(clamped[0].pitch, DRIP_SOUND_MAX_HZ);
  assert.equal(clamped[0].voice, 1);
});

test('the default voices produce sparse ticks, deterministically', () => {
  const voices = eaveDripVoices();
  assert.equal(JSON.stringify(eaveDripVoices()), JSON.stringify(voices));
  const listener = { x: 10, z: -20 };
  // Walk windows across a wet half minute and count ticks: sparse but nonzero.
  let ticks = 0;
  for (let from = 8; from < 38 - 0.5; from += 0.5) {
    const ev = eaveDripEvents({ from, to: from + 0.5, seconds: 8, listener, yaw: 0 });
    // Note: `seconds` pinned to a raining clock so the walk measures cadence.
    assert.ok(ev.length <= DRIP_SOUND_MAX_EVENTS);
    ticks += ev.length;
  }
  assert.ok(ticks > 0, 'a raining canopy ticks');
  // Twelve voices with periods 1.6-4.2 s average well under 12 ticks a second;
  // 60 windows of half a second should not be a buzz.
  const perSecond = ticks / 30;
  assert.ok(perSecond < 6, `sparse: ${perSecond.toFixed(2)} ticks/s`);
  // The default voices (no `voices` option) answer the same way as the table.
  const a = eaveDripEvents({ from: 8, to: 8.5, listener, yaw: 0 });
  const b = eaveDripEvents({ from: 8, to: 8.5, voices, listener, yaw: 0 });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  // Every event is finite.
  for (const e of a) {
    for (const k of ['at', 'x', 'z', 'gain', 'pan', 'pitch']) assert.ok(Number.isFinite(e[k]));
  }
  // A dry residue reads below the threshold: dropsIntensity just under 0.05 is silence.
  const residue = eaveDripGain(voices[0], listener, { seconds: 170, phase: 'dusk' });
  if (!(dropsIntensity(170) >= DROPS_MIN_INTENSITY)) assert.equal(residue, 0);
});
