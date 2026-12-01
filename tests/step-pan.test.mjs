// Stereo pan tests: where a footstep sits between the listener's ears. Pure
// logic only: no Three.js, no DOM, no clock, no AudioContext.
import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP_PAN_WIDTH, STEP_PAN_NEAR, stepPan } from '../src/step-pan.js';

// All of the ramp maths below is a division of doubles, so the exact endpoints
// are tight but not guaranteed bit-identical; a hair of tolerance keeps the
// tests about the contract rather than about floating-point rounding.
const almost = (a, b, eps = 1e-12) => Math.abs(a - b) <= eps;

const origin = { x: 0, z: 0 };

test('the exported constants fix the pan width and the near-field boundary', () => {
  // Both constants are load-bearing: the width is the edge of the field and the
  // near distance is where the fade finishes. Assert their documented values and
  // their behaviour, so a silent retune of either is caught here.
  assert.equal(STEP_PAN_WIDTH, 1);
  assert.equal(STEP_PAN_NEAR, 0.9);

  // At the near boundary the sound is old enough to have a bearing, so the full
  // lateral weight (a hard-right source) applies at exactly STEP_PAN_WIDTH.
  const atEdge = stepPan(origin, { x: STEP_PAN_NEAR, z: 0 }, 0);
  assert.ok(almost(atEdge.pan, STEP_PAN_WIDTH),
    `a source at the near edge should pan at the full width, got ${atEdge.pan}`);

  // Half way into the near field the fade is exactly half done.
  const halfIn = stepPan(origin, { x: STEP_PAN_NEAR / 2, z: 0 }, 0);
  assert.ok(almost(halfIn.pan, STEP_PAN_WIDTH / 2),
    `a source half way into the near field should pan at half width, got ${halfIn.pan}`);
});

test("a source to the listener's right at yaw zero pans right", () => {
  // Yaw 0 faces -Z and the right-hand vector is +X, so a source at +X is on the
  // listener's right and must read positive, matching the StereoPanner sign.
  const r = stepPan(origin, { x: 2, z: 0 }, 0);
  assert.ok(r.side > 0, 'the source is to the right');
  assert.ok(r.pan > 0, 'a right-hand source pans right');
  assert.equal(r.pan, STEP_PAN_WIDTH, 'and it is far enough out to pan hard');
});

test('a source dead ahead or behind at yaw zero stays centred', () => {
  // Both -Z and +Z have zero projection onto the right vector; a forward sound
  // must not be pulled to one side by its distance alone.
  const ahead = stepPan(origin, { x: 0, z: -2 }, 0);
  assert.equal(ahead.distance, 2);
  assert.ok(almost(ahead.pan, 0), `dead ahead must be centred, got ${ahead.pan}`);

  const behind = stepPan(origin, { x: 0, z: 2 }, 0);
  assert.equal(behind.distance, 2);
  assert.ok(almost(behind.pan, 0), `dead behind must be centred, got ${behind.pan}`);
});

test('side is the signed rightward metres and lateral is side over distance', () => {
  // A (3,4) source is 5 metres out and 3 metres to the right at yaw 0: the raw
  // projection is side = 3, the bearing sine is 3/5.
  const r = stepPan(origin, { x: 3, z: 4 }, 0);
  assert.equal(r.side, 3);
  assert.equal(r.distance, 5);
  assert.equal(r.lateral, r.side / r.distance);
  assert.ok(almost(r.lateral, 0.6));
});

test('at or beyond the near field the pan equals the full lateral weight', () => {
  // Past STEP_PAN_NEAR the near-field fade is saturated, so the reported pan is
  // undistorted by distance and depends only on the bearing.
  const diagonal = stepPan(origin, { x: 3, z: 4 }, 0);
  assert.ok(diagonal.distance > STEP_PAN_NEAR);
  assert.equal(diagonal.pan, diagonal.lateral,
    'beyond the near field pan is exactly the lateral sine');

  const hardRight = stepPan(origin, { x: 8, z: 0 }, 0);
  assert.equal(hardRight.pan, STEP_PAN_WIDTH);
});

test('inside the near field the pan fades linearly toward centre', () => {
  // The fade is a straight line in distance, not an arbitrary curve: quarter and
  // three-quarter points must land on the same fraction of the pan width.
  const quarter = stepPan(origin, { x: STEP_PAN_NEAR * 0.25, z: 0 }, 0);
  assert.ok(almost(quarter.pan, STEP_PAN_WIDTH * 0.25),
    `a quarter of the way in should pan at a quarter width, got ${quarter.pan}`);
  const threeQuarters = stepPan(origin, { x: STEP_PAN_NEAR * 0.75, z: 0 }, 0);
  assert.ok(almost(threeQuarters.pan, STEP_PAN_WIDTH * 0.75),
    `three quarters of the way in should pan at three quarter width, got ${threeQuarters.pan}`);
});

test('a source sitting on the listener has no bearing and pans exactly centre', () => {
  // At zero distance the angle is undefined, so the module deliberately reports
  // a zero lateral and a zero pan rather than a wild value from the tiny offset.
  for (const spot of [origin, { x: 5, z: 5 }]) {
    const r = stepPan(spot, spot, 0);
    assert.equal(r.distance, 0);
    assert.equal(r.side, 0);
    assert.equal(r.lateral, 0);
    assert.equal(r.pan, 0);
  }
});

test('a yaw of pi turns a right-hand source into a left-hand one', () => {
  // Turning the listener around by half a turn swaps left and right, so the same
  // +X source must flip to the other ear with the same magnitude.
  const forward = stepPan(origin, { x: 2, z: 0 }, 0);
  const turned = stepPan(origin, { x: 2, z: 0 }, Math.PI);
  assert.ok(forward.pan > 0, 'facing -Z the source is on the right');
  assert.ok(turned.pan < 0, `facing +Z the same source is on the left, got ${turned.pan}`);
  assert.ok(almost(turned.pan, -forward.pan), 'the flip is a clean sign change');
});

test('left and right sources mirror each other in sign and magnitude', () => {
  const right = stepPan(origin, { x: 2, z: 0 }, 0);
  const left = stepPan(origin, { x: -2, z: 0 }, 0);
  assert.ok(right.pan > 0 && left.pan < 0);
  assert.ok(almost(right.pan, -left.pan), `mirrored pan expected, got ${right.pan} / ${left.pan}`);
  assert.ok(almost(right.side, -left.side), 'side is odd in the x offset too');
});

test('a junk yaw falls back to facing -Z', () => {
  const base = stepPan(origin, { x: 2, z: 0 }, 0);
  for (const bad of [NaN, Infinity, -Infinity, 'x', undefined, null, {}]) {
    const r = stepPan(origin, { x: 2, z: 0 }, bad);
    assert.ok(almost(r.pan, base.pan), `yaw ${String(bad)} must be treated as 0`);
    assert.ok(Number.isFinite(r.pan));
  }
});

test('a missing listener or source defaults to the origin', () => {
  // Both arguments absent gives the zero vector: no distance, no pan.
  for (const r of [stepPan(), stepPan({}, undefined), stepPan(undefined, {})]) {
    assert.equal(r.pan, 0);
    assert.equal(r.side, 0);
    assert.equal(r.distance, 0);
    assert.equal(r.lateral, 0);
  }
  // A missing listener on its own is still the origin, so the source keeps its
  // real offset and bearing.
  const loneSource = stepPan(undefined, { x: 2, z: 0 }, 0);
  assert.equal(loneSource.distance, 2);
  assert.equal(loneSource.side, 2);
});

test('a non-finite source coordinate falls back to the listener position', () => {
  // NaN on a source axis is treated as "same as the listener" on that axis, so
  // only the usable axis contributes to the distance.
  assert.equal(stepPan(origin, { x: NaN, z: NaN }, 0).distance, 0);

  const offset = stepPan({ x: 5, z: 5 }, { x: NaN, z: 3 }, 0);
  assert.equal(offset.distance, 2, 'x falls back to 5, z stays 3, so |5-3| = 2');
});

test('junk and extreme inputs never throw and stay finite and in range', () => {
  // Totality is the promise: no shape of listener, source or yaw may escape as a
  // NaN, Infinity or exception. The same assertion covers the clamp, because a
  // finite pan outside [-width, width] would break the audio node downstream.
  const junk = [undefined, null, 7, 'x', [], true, { x: NaN, z: Infinity }, { x: 'a', z: null }];
  const yaws = [undefined, null, NaN, Infinity, -Infinity, 'x'];

  for (const bad of junk) {
    for (const yaw of yaws) {
      assert.doesNotThrow(() => stepPan(bad, bad, yaw));
      const r = stepPan(bad, bad, yaw);
      for (const key of ['pan', 'side', 'distance', 'lateral']) {
        assert.ok(Number.isFinite(r[key]), `${key} must be finite for ${String(bad)} / ${String(yaw)}`);
      }
      assert.ok(r.pan >= -STEP_PAN_WIDTH && r.pan <= STEP_PAN_WIDTH,
        `pan ${r.pan} must stay inside the field`);
      assert.ok(r.distance >= 0, 'distance can never be negative');
    }
  }

  for (const spot of [{ x: 1e308, z: 0 }, { x: -1e308, z: 0 }, { x: 1e308, z: 1e308 }]) {
    const r = stepPan(origin, spot, 0);
    assert.ok(Number.isFinite(r.pan), `extreme ${JSON.stringify(spot)} must yield a finite pan`);
    assert.ok(r.pan >= -STEP_PAN_WIDTH && r.pan <= STEP_PAN_WIDTH,
      `extreme ${JSON.stringify(spot)} must stay inside the field, got ${r.pan}`);
  }
});

test('the result is frozen and identical calls deep-equal', () => {
  const args = [{ x: 1, z: 2 }, { x: 4, z: 6 }, 0.7];
  const a = stepPan(...args);
  const b = stepPan(...args);
  assert.deepEqual(a, b, 'there is no hidden state to perturb a second call');
  assert.equal(Object.isFrozen(a), true, 'a caller cannot mutate a pan in place');
  assert.throws(() => { 'use strict'; a.pan = 99; }, TypeError);
});
