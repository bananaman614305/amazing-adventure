// Round 256: the lane canopy keeps the ground under it damp, not soaked. These
// tests hold src/raincover.js to its contract: the covered box derives from the
// same canopy constants the geometry uses, the covered wetness is the open-sky
// wetness scaled by the rain bed's covered factor, junk coordinates read as
// open ground, and every export is total and deterministic.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RAIN_COVER_FACTOR, rainCoverBox, rainCoveredPoint, coverFactorAt,
  groundWetness, coveredFloorWetness
} from '../src/raincover.js';
import { LANE } from '../src/areas.js';
import { LANE_EAVE_OVERHANG, LANE_CEILING_Z_MIN, LANE_CEILING_Z_MAX } from '../src/laneceiling.js';
import { RAIN_BED_COVERED_FACTOR } from '../src/rainbed.js';
import { surfaceWetness, floorFinishForWetness, wetFloorFinish } from '../src/wetness.js';

test('the covered factor is the rain bed covered factor', () => {
  assert.equal(RAIN_COVER_FACTOR, RAIN_BED_COVERED_FACTOR);
  assert.equal(RAIN_COVER_FACTOR, 0.35);
});

test('the covered box is the canopy footprint: lane x plus eave overhang, ceiling z span', () => {
  const box = rainCoverBox();
  assert.equal(box.minX, LANE.minX - LANE_EAVE_OVERHANG);
  assert.equal(box.maxX, LANE.maxX + LANE_EAVE_OVERHANG);
  assert.equal(box.minZ, Math.min(LANE_CEILING_Z_MIN, LANE_CEILING_Z_MAX));
  assert.equal(box.maxZ, Math.max(LANE_CEILING_Z_MIN, LANE_CEILING_Z_MAX));
  assert.ok(box.minX < box.maxX && box.minZ < box.maxZ);
  // The gate approach (z > maxZ) and the far dark end (z < minZ) are outside.
  assert.ok(box.maxZ < LANE.maxZ);
  assert.ok(box.minZ > LANE.minZ);
});

test('rainCoveredPoint is true inside the box and on its edges, false outside', () => {
  const box = rainCoverBox();
  assert.equal(rainCoveredPoint(10, -21), true);
  assert.equal(rainCoveredPoint(box.minX, box.minZ), true);
  assert.equal(rainCoveredPoint(box.maxX, box.maxZ), true);
  // the covered lane's mid-walk, the walls, the plaza, the gate approach, the far end
  assert.equal(rainCoveredPoint(10, -18.4), true);
  assert.equal(rainCoveredPoint(10, -24.4), true);
  assert.equal(rainCoveredPoint(10, -18.0), false);
  assert.equal(rainCoveredPoint(10, -25.0), false);
  assert.equal(rainCoveredPoint(0, 0), false);
  assert.equal(rainCoveredPoint(-10, -21), false);
  assert.equal(rainCoveredPoint(20, -21), false);
});

test('junk coordinates read as open ground', () => {
  for (const [x, z] of [[NaN, -21], [10, Infinity], [null, -21], ['10', '-21'], [undefined, undefined], [{}, []]]) {
    assert.equal(rainCoveredPoint(x, z), false, `point ${String(x)},${String(z)}`);
    assert.equal(coverFactorAt(x, z), 1);
  }
});

test('coverFactorAt is the covered factor under the canopy and 1 in the open', () => {
  assert.equal(coverFactorAt(10, -21), RAIN_COVER_FACTOR);
  assert.equal(coverFactorAt(10, -18.0), 1);
  assert.equal(coverFactorAt(10, -25.0), 1);
  assert.equal(coverFactorAt(0, 0), 1);
});

test('groundWetness scales the open-sky wetness by the cover factor at the point', () => {
  for (const t of [0, 8, 15, 45, 75, 114, 135, 180 + 75]) {
    const open = surfaceWetness(t);
    const covered = groundWetness(t, 10, -21);
    assert.ok(Number.isFinite(covered));
    assert.ok(covered >= 0 && covered <= 1);
    assert.ok(Math.abs(covered - open * RAIN_COVER_FACTOR) < 1e-12, `t=${t}`);
    assert.ok(Math.abs(groundWetness(t, 10, -17.9) - open) < 1e-12);
    assert.ok(Math.abs(groundWetness(t, 0, 0) - open) < 1e-12);
  }
});

test('the covered ground is wetter in a shower than dry, but always drier than the open ground', () => {
  assert.ok(groundWetness(75, 10, -21) > groundWetness(114, 10, -21));
  assert.ok(groundWetness(75, 10, -21) < groundWetness(75, 0, 0));
  assert.equal(groundWetness(0, 10, -21), 0);
});

test('groundWetness is junk-safe', () => {
  for (const t of [NaN, Infinity, -Infinity, null, '75', {}, undefined]) {
    assert.equal(groundWetness(t, 10, -21), 0);
  }
  assert.ok(Number.isFinite(groundWetness(75, NaN, NaN)));
  assert.equal(groundWetness(75, NaN, NaN), surfaceWetness(75));
});

test('coveredFloorWetness is the lane-floor rule: open-sky wetness times the covered factor', () => {
  for (const t of [0, 15, 75, 135, 180 + 75]) {
    assert.ok(Math.abs(coveredFloorWetness(t) - surfaceWetness(t) * RAIN_COVER_FACTOR) < 1e-12);
  }
  assert.equal(coveredFloorWetness(NaN), 0);
  assert.equal(coveredFloorWetness('75'), 0);
});

test('floorFinishForWetness shares one recipe with wetFloorFinish', () => {
  for (const t of [0, 15, 75, 135]) {
    const viaClock = wetFloorFinish(t, 0.93);
    const viaWetness = floorFinishForWetness(surfaceWetness(t), 0.93);
    assert.deepEqual(viaWetness, viaClock);
  }
  // The covered deck at the dusk shower peak is matte; the open lane is glossier.
  const covered = floorFinishForWetness(coveredFloorWetness(75), 0.93);
  const open = wetFloorFinish(75, 0.93);
  assert.ok(covered.roughness > open.roughness);
  assert.ok(covered.tint > open.tint);
  assert.equal(covered.wetness, coveredFloorWetness(75));
});

test('floorFinishForWetness guards junk wetness and roughness', () => {
  for (const w of [NaN, Infinity, -Infinity, null, 'wet', {}, undefined]) {
    const f = floorFinishForWetness(w, 0.93);
    assert.equal(f.wetness, 0);
    assert.equal(f.roughness, 0.93);
    assert.equal(f.tint, 1);
  }
  for (const b of [NaN, Infinity, null, 'x', undefined]) {
    const f = floorFinishForWetness(0.5, b);
    assert.ok(Number.isFinite(f.roughness) && f.roughness >= 0.16 && f.roughness <= 1);
    assert.ok(Number.isFinite(f.tint));
  }
  assert.equal(floorFinishForWetness(9, 0.93).wetness, 1);
  assert.equal(floorFinishForWetness(-1, 0.93).wetness, 0);
});

test('the rain cover exports are deterministic', () => {
  for (let i = 0; i < 3; i += 1) {
    assert.deepEqual(rainCoverBox(), rainCoverBox());
    assert.equal(groundWetness(75, 10, -21), groundWetness(75, 10, -21));
    assert.equal(coveredFloorWetness(75), coveredFloorWetness(75));
  }
});
