// The wetness module decides how rain wets the stone ground and how it then
// dries, without a GPU. These tests hold it to its contract: the authored
// constants, the frozen junk fallbacks, the bounded analytic wetness, the
// finish invariants, and the quality gate.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WETNESS_LOOKBACK_SECONDS, WETNESS_SAMPLES, WETNESS_DRY_TAU,
  WETNESS_GAIN, WETNESS_MIN_ROUGHNESS, WETNESS_ROUGHNESS_DROP,
  WETNESS_TINT_DROP, WETNESS_THRESHOLD,
  PUDDLE_WET_OPACITY, PUDDLE_DRY_OPACITY, PUDDLE_WET_SCALE, PUDDLE_DRY_SCALE,
  surfaceWetness, wetFloorFinish, wetnessEnabled,
  puddleOpacity, puddleSizeFactor, puddleRainActive
} from '../src/wetness.js';

test('the authored constants are the ones the world relies on', () => {
  assert.equal(WETNESS_LOOKBACK_SECONDS, 24);
  assert.equal(WETNESS_SAMPLES, 16);
  assert.equal(WETNESS_DRY_TAU, 6);
  assert.equal(WETNESS_GAIN, 2.2);
  assert.equal(WETNESS_MIN_ROUGHNESS, 0.16);
  assert.equal(WETNESS_ROUGHNESS_DROP, 0.45);
  assert.equal(WETNESS_TINT_DROP, 0.14);
  assert.equal(WETNESS_THRESHOLD, 0.02);
  assert.equal(PUDDLE_WET_OPACITY, 0.85);
  assert.equal(PUDDLE_DRY_OPACITY, 0);
  assert.equal(PUDDLE_WET_SCALE, 1);
  assert.equal(PUDDLE_DRY_SCALE, 0.55);
});

test('the bands are ordered and stay inside their stated limits', () => {
  assert.ok(WETNESS_LOOKBACK_SECONDS > 0);
  assert.ok(WETNESS_SAMPLES > 0);
  assert.ok(WETNESS_DRY_TAU > 0);
  assert.ok(WETNESS_GAIN > 0);
  assert.ok(WETNESS_MIN_ROUGHNESS >= 0 && WETNESS_MIN_ROUGHNESS < 1);
  assert.ok(WETNESS_ROUGHNESS_DROP > 0 && WETNESS_ROUGHNESS_DROP < 1);
  assert.ok(WETNESS_TINT_DROP > 0 && WETNESS_TINT_DROP < 1);
  assert.ok(WETNESS_THRESHOLD >= 0 && WETNESS_THRESHOLD < 1);
});

test('surfaceWetness is bounded and junk-safe', () => {
  for (let t = -400; t <= 400; t += 0.5) {
    const v = surfaceWetness(t);
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0 && v <= 1);
  }
  assert.equal(surfaceWetness(NaN), 0);
  assert.equal(surfaceWetness(Infinity), 0);
  assert.equal(surfaceWetness(-Infinity), 0);
  assert.equal(surfaceWetness('x'), 0);
  assert.equal(surfaceWetness(null), 0);
  assert.equal(surfaceWetness(undefined), 0);
  assert.equal(surfaceWetness({}), 0);
  assert.equal(surfaceWetness([]), 0);
});

test('surfaceWetness is deterministic', () => {
  for (const t of [0, 8, 15, 22, 30, 60, 120, 1000000]) {
    assert.equal(surfaceWetness(t), surfaceWetness(t));
  }
});

test('surfaceWetness tracks the rain pulse and dries afterwards', () => {
  // Rain peaks around t=15 (rainIntensityAt(15) === 0.25), so wetness should
  // be higher there than on a dry crossing.
  const wetPeak = surfaceWetness(15);
  const dryCross = surfaceWetness(60);
  assert.ok(wetPeak > dryCross, `peak ${wetPeak} not above dry ${dryCross}`);
  assert.ok(wetPeak >= 0);
  // After the rain stops the ground dries: a later clock should not be wetter
  // than the peak.
  assert.ok(surfaceWetness(30) <= wetPeak + 1e-9);
});

test('surfaceWetness handles huge finite seconds without NaN', () => {
  const v = surfaceWetness(1e12);
  assert.ok(Number.isFinite(v));
  assert.ok(v >= 0 && v <= 1);
});

test('wetFloorFinish returns the right shape and invariants', () => {
  const f = wetFloorFinish(15, 0.72);
  assert.equal(typeof f, 'object');
  assert.ok(f !== null);
  assert.ok(Number.isFinite(f.wetness));
  assert.ok(Number.isFinite(f.roughness));
  assert.ok(Number.isFinite(f.tint));
  assert.ok(f.wetness >= 0 && f.wetness <= 1);
  assert.ok(f.roughness >= WETNESS_MIN_ROUGHNESS && f.roughness <= 1);
  assert.ok(f.tint >= 1 - WETNESS_TINT_DROP && f.tint <= 1);
  assert.equal(f.wetness, surfaceWetness(15));
});

test('wetFloorFinish guards junk base roughness', () => {
  for (const junk of [NaN, Infinity, -Infinity, 'x', null, undefined, {}, []]) {
    const f = wetFloorFinish(15, junk);
    assert.ok(Number.isFinite(f.roughness));
    assert.ok(f.roughness >= WETNESS_MIN_ROUGHNESS && f.roughness <= 1);
  }
  // non-finite base reads as 0.8
  const f = wetFloorFinish(0, NaN);
  assert.ok(Number.isFinite(f.roughness));
});

test('wetFloorFinish is junk-safe in seconds', () => {
  const f = wetFloorFinish(NaN, 0.9);
  assert.deepEqual(f, { wetness: 0, roughness: 0.9 * (1 - 0) , tint: 1 });
  // roughness clamped
  assert.ok(f.roughness >= WETNESS_MIN_ROUGHNESS && f.roughness <= 1);
});

test('wetFloorFinish roughness drops as wetness rises', () => {
  const dry = wetFloorFinish(60, 0.9);
  const wet = wetFloorFinish(15, 0.9);
  assert.ok(wet.roughness <= dry.roughness + 1e-9,
    `wet ${wet.roughness} not <= dry ${dry.roughness}`);
});

test('wetnessEnabled is always true', () => {
  for (const tier of ['full', 'low', null, undefined, 42, '']) {
    assert.equal(wetnessEnabled(tier), true);
  }
});

test('wetFloorFinish tint range', () => {
  for (let t = 0; t <= 180; t += 5) {
    const f = wetFloorFinish(t, 0.8);
    assert.ok(f.tint >= 1 - WETNESS_TINT_DROP - 1e-9);
    assert.ok(f.tint <= 1 + 1e-9);
  }
});
test('puddleOpacity is bounded and junk-safe', () => {
  for (let w = -2; w <= 2; w += 0.1) {
    const v = puddleOpacity(w);
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0 && v <= 0.85 + 1e-9);
  }
  assert.equal(puddleOpacity(NaN), 0);
  assert.equal(puddleOpacity(Infinity), 0);
  assert.equal(puddleOpacity('x'), 0);
  assert.equal(puddleOpacity(null), 0);
  assert.equal(puddleOpacity(undefined), 0);
  assert.equal(puddleOpacity({}), 0);
  assert.equal(puddleOpacity([]), 0);
});

test('puddleOpacity rises with wetness', () => {
  const dry = puddleOpacity(0);
  const wet = puddleOpacity(1);
  assert.ok(wet > dry);
  assert.equal(dry, 0);
  assert.ok(Math.abs(wet - 0.85) < 1e-9);
});

test('puddleSizeFactor is bounded and junk-safe', () => {
  for (let w = -2; w <= 2; w += 0.1) {
    const v = puddleSizeFactor(w);
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0.55 - 1e-9 && v <= 1 + 1e-9);
  }
  assert.equal(puddleSizeFactor(NaN), 0.55);
  assert.equal(puddleSizeFactor(Infinity), 0.55);
  assert.equal(puddleSizeFactor('x'), 0.55);
});

test('puddleSizeFactor rises with wetness', () => {
  assert.ok(puddleSizeFactor(1) > puddleSizeFactor(0));
});

test('puddleRainActive gates on tier and wetness', () => {
  assert.equal(puddleRainActive(0.35, 'full'), true);
  assert.equal(puddleRainActive(0.35, 'low'), false);
  assert.equal(puddleRainActive(0, 'full'), false);
  assert.equal(puddleRainActive(NaN, 'full'), false);
  assert.equal(puddleRainActive(0.35, null), true);
  assert.equal(puddleRainActive(0.35, undefined), true);
});
