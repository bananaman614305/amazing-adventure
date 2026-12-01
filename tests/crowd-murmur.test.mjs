// Crowd murmur: distance-attenuated market lane ambience. Pure, deterministic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MURMUR_FULL_DISTANCE,
  MURMUR_MAX_HEAR_DISTANCE,
  MURMUR_MAX_GAIN,
  DEFAULT_LANE_RECT,
  MURMUR_PHASE_GAIN,
  distanceToRect,
  murmurGainScale,
  murmurPhaseGain,
  crowdMurmurGain
} from '../src/crowd-murmur.js';

const LANE = { minX: 6, maxX: 14, minZ: -26, maxZ: -17.5 };

test('murmur constants are sane and finite', () => {
  assert.ok(Number.isFinite(MURMUR_FULL_DISTANCE));
  assert.ok(Number.isFinite(MURMUR_MAX_HEAR_DISTANCE));
  assert.ok(Number.isFinite(MURMUR_MAX_GAIN));
  assert.ok(MURMUR_FULL_DISTANCE >= 0);
  assert.ok(MURMUR_MAX_HEAR_DISTANCE > MURMUR_FULL_DISTANCE);
  assert.ok(MURMUR_MAX_GAIN > 0 && MURMUR_MAX_GAIN <= 0.08);
});

test('DEFAULT_LANE_RECT matches the lane bounds shape', () => {
  assert.deepEqual({ ...DEFAULT_LANE_RECT }, LANE);
});

test('distanceToRect is 0 inside and on the boundary', () => {
  assert.equal(distanceToRect(10, -22, LANE), 0);
  assert.equal(distanceToRect(6, -20, LANE), 0);
  assert.equal(distanceToRect(14, -17.5, LANE), 0);
  assert.equal(distanceToRect(10, -26, LANE), 0);
});

test('distanceToRect measures Euclidean distance outside', () => {
  // Directly south of lane: lane maxZ is -17.5, point at z -15.5 => 2m
  assert.ok(Math.abs(distanceToRect(10, -15.5, LANE) - 2) < 1e-9);
  // Directly north: 3m past minZ
  assert.ok(Math.abs(distanceToRect(10, -29, LANE) - 3) < 1e-9);
  // Corner: (4, -15.5) is 2m west of minX and 2m south of maxZ => sqrt(8)
  assert.ok(Math.abs(distanceToRect(4, -15.5, LANE) - Math.sqrt(8)) < 1e-9);
});

test('distanceToRect is total on bad input', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    assert.equal(typeof distanceToRect(bad, 0, LANE), 'number');
    assert.equal(typeof distanceToRect(0, bad, LANE), 'number');
  }
  // null/empty rect are malformed -> 0 (no-throw, no-silence surprise)
  assert.equal(distanceToRect(0, 0, null), 0);
  // undefined uses the default parameter (DEFAULT_LANE_RECT), so distance is
  // from (0,0) to the default lane - a well-defined number, not 0.
  assert.ok(Number.isFinite(distanceToRect(0, 0, undefined)));
  assert.equal(distanceToRect(0, 0, {}), 0);
});

test('murmurGainScale is 1 inside/full-distance and 0 beyond max', () => {
  assert.equal(murmurGainScale(0), 1);
  assert.equal(murmurGainScale(MURMUR_FULL_DISTANCE), 1);
  assert.equal(murmurGainScale(MURMUR_MAX_HEAR_DISTANCE), 0);
  assert.equal(murmurGainScale(MURMUR_MAX_HEAR_DISTANCE + 5), 0);
});

test('murmurGainScale falls linearly between full and max', () => {
  const mid = (MURMUR_FULL_DISTANCE + MURMUR_MAX_HEAR_DISTANCE) / 2;
  assert.ok(Math.abs(murmurGainScale(mid) - 0.5) < 1e-9);
});

test('murmurGainScale is monotonically non-increasing', () => {
  let prev = 1;
  for (let d = 0; d <= MURMUR_MAX_HEAR_DISTANCE + 1; d += 0.25) {
    const g = murmurGainScale(d);
    assert.ok(g <= prev + 1e-9, `gain went up at ${d}`);
    assert.ok(g >= 0 && g <= 1);
    prev = g;
  }
});

test('murmurGainScale treats bad distance as full gain', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'nope']) {
    assert.equal(murmurGainScale(bad), 1);
  }
  assert.equal(murmurGainScale(-1), 1);
});

test('crowdMurmurGain is full inside lane and silent far away', () => {
  const inside = crowdMurmurGain(10, -22, { lane: LANE });
  assert.ok(inside > 0);
  assert.ok(inside <= MURMUR_MAX_GAIN);
  const far = crowdMurmurGain(10, 20, { lane: LANE });
  assert.equal(far, 0);
});

test('crowdMurmurGain fades with distance outside the lane', () => {
  const near = crowdMurmurGain(10, -16, { lane: LANE }); // 1.5m south of lane
  const far = crowdMurmurGain(10, -10, { lane: LANE }); // 7.5m south
  assert.ok(near > 0, 'near should be audible');
  assert.ok(far >= 0, 'far should be non-negative');
  assert.ok(near > far, 'closer should be louder');
});

test('crowdMurmurGain respects muted and volume', () => {
  assert.equal(crowdMurmurGain(10, -22, { muted: true, lane: LANE }), 0);
  assert.equal(crowdMurmurGain(10, -22, { volume: 0, lane: LANE }), 0);
  const half = crowdMurmurGain(10, -22, { volume: 0.5, lane: LANE });
  const full = crowdMurmurGain(10, -22, { volume: 1, lane: LANE });
  assert.ok(half > 0 && half < full);
  assert.ok(Math.abs(half - full * 0.5) < 1e-9);
});

test('crowdMurmurGain clamps volume and maxGain safely', () => {
  assert.equal(crowdMurmurGain(10, -22, { volume: -1, lane: LANE }), 0);
  assert.ok(crowdMurmurGain(10, -22, { volume: 99, lane: LANE }) <= MURMUR_MAX_GAIN);
  assert.ok(crowdMurmurGain(10, -22, { volume: 1, lane: LANE, maxGain: 0.01 }) <= 0.01);
  assert.equal(crowdMurmurGain(10, -22, { volume: NaN, lane: LANE }), 0);
});

test('crowdMurmurGain is total on bad inputs', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    assert.equal(typeof crowdMurmurGain(bad, 0, { lane: LANE }), 'number');
    assert.equal(typeof crowdMurmurGain(0, bad, { lane: LANE }), 'number');
  }
  assert.equal(typeof crowdMurmurGain(10, -22, null), 'number');
  assert.equal(typeof crowdMurmurGain(10, -22, { lane: null }), 'number');
});
test('MURMUR_PHASE_GAIN is frozen with expected values', () => {
  assert.deepEqual({ ...MURMUR_PHASE_GAIN }, { day: 1, dusk: 0.7, night: 0.35 });
  assert.equal(Object.isFrozen(MURMUR_PHASE_GAIN), true);
});

test('murmurPhaseGain is total and defaults unknown to 1', () => {
  for (const v of [null, undefined, NaN, 0, '', 'dawn', [], {}, 'DAY', 'night ']) {
    assert.equal(murmurPhaseGain(v), 1, `expected 1 for ${String(v)}`);
  }
  assert.equal(murmurPhaseGain('day'), 1);
  assert.equal(murmurPhaseGain('dusk'), 0.7);
  assert.equal(murmurPhaseGain('night'), 0.35);
});

test('crowdMurmurGain applies phase before the maxGain clamp', () => {
  assert.ok(Math.abs(crowdMurmurGain(10, -22, { volume: 1, lane: LANE, phase: 'night' }) - 0.0105) < 1e-12);
  assert.ok(Math.abs(crowdMurmurGain(10, -22, { volume: 1, lane: LANE, phase: 'dusk' }) - 0.021) < 1e-12);
  assert.ok(Math.abs(crowdMurmurGain(10, -22, { volume: 1, lane: LANE, phase: 'day' }) - MURMUR_MAX_GAIN) < 1e-12);
  // clamp wins when maxGain is below the phase-scaled raw
  assert.ok(crowdMurmurGain(10, -22, { volume: 1, lane: LANE, phase: 'night', maxGain: 0.005 }) <= 0.005);
});

test('crowdMurmurGain phase is total on bad phase values', () => {
  for (const bad of [null, NaN, [], {}, 'bogus', '']) {
    assert.equal(
      crowdMurmurGain(10, -22, { volume: 1, lane: LANE, phase: bad }),
      crowdMurmurGain(10, -22, { volume: 1, lane: LANE }),
      `bad phase ${String(bad)} should behave like day`
    );
  }
});

test('crowdMurmurGain default phase keeps existing callers identical', () => {
  assert.ok(Math.abs(crowdMurmurGain(10, -22, { lane: LANE }) - MURMUR_MAX_GAIN) < 1e-12);
  assert.equal(crowdMurmurGain(10, -22, { muted: true, lane: LANE }), 0);
});
