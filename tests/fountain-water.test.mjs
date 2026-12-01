import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUNTAIN_X, FOUNTAIN_Z,
  FOUNTAIN_FULL_DISTANCE, FOUNTAIN_MAX_HEAR_DISTANCE, FOUNTAIN_MAX_GAIN,
  FOUNTAIN_PHASE_GAIN,
  fountainWaterPhaseGain, fountainDistance, fountainWaterGainScale, fountainWaterGain
} from '../src/fountain-water.js';

test('constants sane and finite', () => {
  assert.ok(Number.isFinite(FOUNTAIN_X));
  assert.ok(Number.isFinite(FOUNTAIN_Z));
  assert.ok(Number.isFinite(FOUNTAIN_FULL_DISTANCE));
  assert.ok(Number.isFinite(FOUNTAIN_MAX_HEAR_DISTANCE));
  assert.ok(Number.isFinite(FOUNTAIN_MAX_GAIN));
  assert.ok(FOUNTAIN_FULL_DISTANCE >= 0);
  assert.ok(FOUNTAIN_MAX_HEAR_DISTANCE > FOUNTAIN_FULL_DISTANCE);
  assert.ok(FOUNTAIN_MAX_GAIN > 0 && FOUNTAIN_MAX_GAIN <= 0.08);
});

test('phase gain table values', () => {
  assert.equal(FOUNTAIN_PHASE_GAIN.day, 1);
  assert.equal(FOUNTAIN_PHASE_GAIN.dusk, 0.85);
  assert.equal(FOUNTAIN_PHASE_GAIN.night, 0.7);
});

test('fountainWaterPhaseGain total', () => {
  assert.equal(fountainWaterPhaseGain('day'), 1);
  assert.equal(fountainWaterPhaseGain('dusk'), 0.85);
  assert.equal(fountainWaterPhaseGain('night'), 0.7);
  for (const bad of [null, undefined, NaN, Infinity, 42, [], {}, '', 'fog']) {
    assert.equal(fountainWaterPhaseGain(bad), 1, `bad ${bad}`);
  }
  assert.ok(Number.isFinite(fountainWaterPhaseGain('day')));
});

test('fountainDistance', () => {
  assert.equal(fountainDistance(0, 0), 0);
  assert.ok(Math.abs(fountainDistance(3, 4) - 5) < 1e-9);
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    assert.ok(Number.isFinite(fountainDistance(bad, 0)));
    assert.ok(Number.isFinite(fountainDistance(0, bad)));
  }
});

test('gain scale bounds', () => {
  assert.equal(fountainWaterGainScale(0), 1);
  assert.equal(fountainWaterGainScale(FOUNTAIN_FULL_DISTANCE), 1);
  assert.equal(fountainWaterGainScale(FOUNTAIN_MAX_HEAR_DISTANCE), 0);
  assert.equal(fountainWaterGainScale(FOUNTAIN_MAX_HEAR_DISTANCE + 5), 0);
  // linear mid
  const mid = (FOUNTAIN_FULL_DISTANCE + FOUNTAIN_MAX_HEAR_DISTANCE) / 2;
  const expected = 1 - (mid - FOUNTAIN_FULL_DISTANCE) / (FOUNTAIN_MAX_HEAR_DISTANCE - FOUNTAIN_FULL_DISTANCE);
  assert.ok(Math.abs(fountainWaterGainScale(mid) - expected) < 1e-9);
});

test('gain scale total on bad input', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    const g = fountainWaterGainScale(bad);
    assert.ok(Number.isFinite(g) && g >= 0 && g <= 1);
  }
});

test('fountainWaterGain muted returns 0', () => {
  assert.equal(fountainWaterGain(0, 0, { muted: true }), 0);
  assert.equal(fountainWaterGain(0, 0, { muted: true, phase: 'day' }), 0);
});

test('fountainWaterGain at origin day', () => {
  const g = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'day' });
  assert.ok(g > 0);
  assert.ok(g <= FOUNTAIN_MAX_GAIN);
  assert.ok(Math.abs(g - FOUNTAIN_MAX_GAIN) < 1e-9);
});

test('fountainWaterGain beyond max distance is 0', () => {
  assert.equal(fountainWaterGain(100, 100, { muted: false, volume: 1, phase: 'day' }), 0);
});

test('fountainWaterGain phase scaling', () => {
  const day = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'day' });
  const dusk = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'dusk' });
  const night = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'night' });
  assert.ok(day > dusk && dusk > night);
  assert.ok(Math.abs(dusk - day * 0.85) < 1e-9);
  assert.ok(Math.abs(night - day * 0.7) < 1e-9);
});

test('fountainWaterGain volume scaling', () => {
  const full = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'day' });
  const half = fountainWaterGain(0, 0, { muted: false, volume: 0.5, phase: 'day' });
  assert.ok(Math.abs(half - full * 0.5) < 1e-9);
});

test('fountainWaterGain clamps volume', () => {
  const g = fountainWaterGain(0, 0, { muted: false, volume: 5, phase: 'day' });
  assert.ok(g <= FOUNTAIN_MAX_GAIN);
  const g2 = fountainWaterGain(0, 0, { muted: false, volume: -1, phase: 'day' });
  assert.equal(g2, 0);
});

test('fountainWaterGain maxGain option', () => {
  const g = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: 'day', maxGain: 0.01 });
  assert.ok(Math.abs(g - 0.01) < 1e-9);
});

test('fountainWaterGain total on bad input', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    const g = fountainWaterGain(bad, 0, { muted: false, volume: 1, phase: 'day' });
    assert.ok(Number.isFinite(g) && g >= 0);
    const g2 = fountainWaterGain(0, bad, { muted: false, volume: 1, phase: 'day' });
    assert.ok(Number.isFinite(g2) && g2 >= 0);
  }
  // null opts
  assert.ok(Number.isFinite(fountainWaterGain(0, 0, null)));
  assert.ok(Number.isFinite(fountainWaterGain(0, 0, undefined)));
  // non-object opts
  assert.ok(Number.isFinite(fountainWaterGain(0, 0, 42)));
});

test('fountainWaterGain never NaN/Infinity for any phase string', () => {
  for (const p of ['', 'night', null, 5]) {
    const g = fountainWaterGain(0, 0, { muted: false, volume: 1, phase: p });
    assert.ok(Number.isFinite(g));
  }
});

test('monotonic non-increasing with distance', () => {
  let prev = FOUNTAIN_MAX_GAIN + 1;
  for (let d = 0; d <= FOUNTAIN_MAX_HEAR_DISTANCE + 1; d += 0.5) {
    const g = fountainWaterGain(d, 0, { muted: false, volume: 1, phase: 'day' });
    assert.ok(g <= prev + 1e-9, `gain went up at ${d}`);
    assert.ok(g >= 0);
    prev = g;
  }
});
