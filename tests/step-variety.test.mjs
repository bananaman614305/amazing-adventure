// Footstep variety: timbre derived from pace and stride. Pure logic only: no
// Three.js, no DOM, no clock, no randomness.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP_PACE_FLOOR, STEP_PACE_CEIL,
  STRIDE_SCALE_MIN, STRIDE_SCALE_MAX,
  STEP_CUTOFF_MIN_SCALE, STEP_CUTOFF_MAX_SCALE,
  STEP_GAIN_MIN_SCALE, STEP_GAIN_MAX_SCALE,
  STEP_RATE_MIN_SCALE, STEP_RATE_MAX_SCALE,
  STEP_REFERENCE,
  stepPace, stepVariety
} from '../src/step-variety.js';

// The midpoint of a range is what a reference walk must land on; every midpoint
// assertion below is written against these, not against remembered numbers.
const mid = (min, max) => min + 0.5 * (max - min);

test('the constants match the documented contract', () => {
  assert.equal(STEP_PACE_FLOOR, 0.7);
  assert.equal(STEP_PACE_CEIL, 1.3);
  assert.equal(STRIDE_SCALE_MIN, 0.9);
  assert.equal(STRIDE_SCALE_MAX, 1.12);
  assert.equal(STEP_CUTOFF_MIN_SCALE, 0.85);
  assert.equal(STEP_CUTOFF_MAX_SCALE, 1.25);
  assert.equal(STEP_GAIN_MIN_SCALE, 0.92);
  assert.equal(STEP_GAIN_MAX_SCALE, 1.08);
  assert.equal(STEP_RATE_MIN_SCALE, 0.9);
  assert.equal(STEP_RATE_MAX_SCALE, 1.1);
});

test('STEP_REFERENCE is the one frozen place walk speed and stride are read', () => {
  assert.equal(STEP_REFERENCE.walkSpeed, 4.2);
  assert.equal(STEP_REFERENCE.stride, 1.35);
  assert.equal(Object.isFrozen(STEP_REFERENCE), true);
});

test('stepPace is exactly 1 at the reference speed with no stride given', () => {
  const r = stepPace(STEP_REFERENCE.walkSpeed);
  assert.equal(r.pace, 1);
  assert.equal(r.source, 'speed');
});

test('stepPace reports the stride source when a usable stride is applied', () => {
  // At the reference speed AND the reference stride the two ratios cancel, so the
  // pace is still 1 but the source tells a debug hook the stride was really used.
  const r = stepPace(STEP_REFERENCE.walkSpeed, STEP_REFERENCE.walkSpeed, STEP_REFERENCE.stride);
  assert.equal(r.pace, 1);
  assert.equal(r.source, 'stride');
});

test('a longer stride gives a lower pace at the same speed', () => {
  const speed = STEP_REFERENCE.walkSpeed;
  const short = stepPace(speed, speed, 1.0);
  const long = stepPace(speed, speed, 2.0);
  assert.equal(short.source, 'stride');
  assert.equal(long.source, 'stride');
  assert.ok(long.pace < short.pace, 'longer stride means fewer steps per second');
  // The ratio is exactly the inverse ratio of the strides.
  assert.ok(Math.abs(long.pace / short.pace - 0.5) < 1e-12);
});

test('stepPace never clamps, so a run is visible as 1.67', () => {
  const r = stepPace(STEP_REFERENCE.walkSpeed * 1.67, STEP_REFERENCE.walkSpeed);
  assert.ok(Math.abs(r.pace - 1.67) < 1e-12);
  assert.ok(r.pace > STEP_PACE_CEIL, 'raw pace is deliberately above the ceil');
});

test('stepPace falls back to the reference walk speed for a bad walkSpeed', () => {
  for (const bad of [undefined, null, NaN, Infinity, -Infinity, 0, -1, 'nonsense']) {
    const r = stepPace(STEP_REFERENCE.walkSpeed, bad);
    assert.equal(r.pace, 1, `walkSpeed ${String(bad)} falls back to the reference`);
    assert.equal(r.source, 'speed');
  }
});

test('stepPace treats a bad speed as the reference walk speed', () => {
  for (const bad of [undefined, null, NaN, Infinity, -Infinity, 0, -1, 'nonsense']) {
    const r = stepPace(bad, STEP_REFERENCE.walkSpeed);
    assert.equal(r.pace, 1, `speed ${String(bad)} is treated as the reference walk`);
    assert.ok(Number.isFinite(r.pace));
    assert.equal(r.source, 'speed');
  }
});

test('stepPace ignores a junk stride rather than erroring', () => {
  for (const bad of [undefined, null, NaN, Infinity, -Infinity, 0, -1, 'nonsense', {}]) {
    const r = stepPace(STEP_REFERENCE.walkSpeed, STEP_REFERENCE.walkSpeed, bad);
    assert.equal(r.source, 'speed', `stride ${String(bad)} is ignored`);
    assert.equal(r.pace, 1);
    assert.ok(Number.isFinite(r.pace));
  }
});

test('a supplied stride still multiplies the fallback speed ratio', () => {
  // The documented formula is (speed / walkSpeed) * (reference stride / stride),
  // so a missing speed resolves to the walk speed and the stride ratio still
  // applies on top of it. Source honestly reports 'stride'.
  const r = stepPace(undefined, STEP_REFERENCE.walkSpeed, 2.7);
  assert.equal(r.source, 'stride');
  assert.ok(Math.abs(r.pace - STEP_REFERENCE.stride / 2.7) < 1e-12);
  assert.ok(Number.isFinite(r.pace));
});

test('stepPace is total on every junk argument at once', () => {
  for (const bad of [undefined, null, NaN, Infinity, -Infinity, 0, -1, 'x']) {
    const r = stepPace(bad, bad, bad);
    assert.equal(typeof r.pace, 'number');
    assert.ok(Number.isFinite(r.pace));
    assert.ok(r.source === 'speed' || r.source === 'stride');
  }
  assert.doesNotThrow(() => stepPace());
});

test('a plod at half walk speed clamps to t = 0 and the exact MIN scales', () => {
  const v = stepVariety({ speed: STEP_REFERENCE.walkSpeed * 0.5 });
  assert.equal(v.pace, 0.5, 'the honest pace is still reported');
  assert.equal(v.strideScale, STRIDE_SCALE_MIN);
  assert.equal(v.cutoffScale, STEP_CUTOFF_MIN_SCALE);
  assert.equal(v.gainScale, STEP_GAIN_MIN_SCALE);
  assert.equal(v.rateScale, STEP_RATE_MIN_SCALE);
});

test('a sprint at one and a half walk speed clamps to t = 1 and the exact MAX scales', () => {
  const v = stepVariety({ speed: STEP_REFERENCE.walkSpeed * 1.5 });
  assert.equal(v.pace, 1.5);
  assert.equal(v.strideScale, STRIDE_SCALE_MAX);
  assert.equal(v.cutoffScale, STEP_CUTOFF_MAX_SCALE);
  assert.equal(v.gainScale, STEP_GAIN_MAX_SCALE);
  assert.equal(v.rateScale, STEP_RATE_MAX_SCALE);
});

test('the reference walk is the exact midpoint of every scale range', () => {
  // No stride argument: the reference stride is implicit, so source stays
  // 'speed' and the pace is exactly 1.
  const v = stepVariety({
    speed: STEP_REFERENCE.walkSpeed,
    walkSpeed: STEP_REFERENCE.walkSpeed
  });
  assert.equal(v.pace, 1);
  assert.equal(v.source, 'speed');
  assert.equal(v.strideScale, mid(STRIDE_SCALE_MIN, STRIDE_SCALE_MAX));
  assert.equal(v.cutoffScale, mid(STEP_CUTOFF_MIN_SCALE, STEP_CUTOFF_MAX_SCALE));
  assert.equal(v.gainScale, mid(STEP_GAIN_MIN_SCALE, STEP_GAIN_MAX_SCALE));
  assert.equal(v.rateScale, mid(STEP_RATE_MIN_SCALE, STEP_RATE_MAX_SCALE));
});

test('passing the reference stride explicitly keeps the pace at 1 but flips the source', () => {
  // The stride ratios cancel, so the midpoint is unchanged; the source honestly
  // reports that a stride was actually supplied and used.
  const v = stepVariety({
    speed: STEP_REFERENCE.walkSpeed,
    walkSpeed: STEP_REFERENCE.walkSpeed,
    strideLength: STEP_REFERENCE.stride
  });
  assert.equal(v.pace, 1);
  assert.equal(v.source, 'stride');
  assert.equal(v.strideScale, mid(STRIDE_SCALE_MIN, STRIDE_SCALE_MAX));
  assert.equal(v.cutoffScale, mid(STEP_CUTOFF_MIN_SCALE, STEP_CUTOFF_MAX_SCALE));
  assert.equal(v.gainScale, mid(STEP_GAIN_MIN_SCALE, STEP_GAIN_MAX_SCALE));
  assert.equal(v.rateScale, mid(STEP_RATE_MIN_SCALE, STEP_RATE_MAX_SCALE));
});

test('a pace exactly on the floor or the ceil lands on the endpoint scales', () => {
  const low = stepVariety({ speed: STEP_REFERENCE.walkSpeed * STEP_PACE_FLOOR });
  assert.equal(low.strideScale, STRIDE_SCALE_MIN);
  assert.equal(low.cutoffScale, STEP_CUTOFF_MIN_SCALE);
  const high = stepVariety({ speed: STEP_REFERENCE.walkSpeed * STEP_PACE_CEIL });
  assert.equal(high.strideScale, STRIDE_SCALE_MAX);
  assert.equal(high.cutoffScale, STEP_CUTOFF_MAX_SCALE);
});

test('cutoffScale rises monotonically with speed across the whole range', () => {
  let prev = -Infinity;
  for (let ratio = 0.2; ratio <= 2.0; ratio += 0.05) {
    const v = stepVariety({ speed: STEP_REFERENCE.walkSpeed * ratio });
    assert.ok(v.cutoffScale >= prev - 1e-12, `cutoff went down at ${ratio.toFixed(2)}x`);
    assert.ok(v.cutoffScale >= STEP_CUTOFF_MIN_SCALE && v.cutoffScale <= STEP_CUTOFF_MAX_SCALE);
    prev = v.cutoffScale;
  }
});

test('variant is normalised to exactly 0 or 1', () => {
  assert.equal(stepVariety({ variant: 1 }).variant, 1);
  assert.equal(stepVariety({ variant: 0 }).variant, 0);
  for (const bad of [NaN, Infinity, 2, -1, '1', null, undefined, {}]) {
    assert.equal(stepVariety({ variant: bad }).variant, 0, `variant ${String(bad)} becomes 0`);
  }
  assert.equal(stepVariety().variant, 0);
});

test('every returned number is finite for junk input', () => {
  const cases = [
    undefined,
    {},
    { speed: NaN },
    { speed: Infinity, walkSpeed: -Infinity, strideLength: NaN },
    { speed: 'x', walkSpeed: 'y', strideLength: 'z' },
    { speed: null, walkSpeed: null, strideLength: null },
    { speed: -5, walkSpeed: 0, strideLength: -2 }
  ];
  for (const args of cases) {
    const v = stepVariety(args);
    for (const key of ['pace', 'strideScale', 'cutoffScale', 'gainScale', 'rateScale']) {
      assert.ok(Number.isFinite(v[key]), `${key} must be finite for ${JSON.stringify(args)}`);
    }
    assert.doesNotThrow(() => stepVariety(args));
  }
});

test('stepVariety is frozen so a caller cannot mutate a step in place', () => {
  const v = stepVariety({ speed: STEP_REFERENCE.walkSpeed });
  assert.equal(Object.isFrozen(v), true);
  assert.throws(() => { 'use strict'; v.pace = 99; }, TypeError);
});

test('two identical calls deep-equal each other because there is no hidden state', () => {
  const args = { speed: 6.1, walkSpeed: 4.0, strideLength: 1.5, variant: 1 };
  const a = stepVariety(args);
  const b = stepVariety(args);
  assert.deepEqual(a, b);
  assert.deepEqual(stepVariety(), stepVariety());
  // A second call must not be perturbed by the first one having run.
  stepVariety({ speed: 1 });
  assert.deepEqual(stepVariety(args), a);
});

test('a no-stride call at an unequal speed/walkSpeed pair is not the identity', () => {
  // This test exists to pin the non-identity: gainScale is a real linear ramp, so
  // a caller who passes no stride still gets every scale moved whenever pace is not
  // exactly 1. Do not "fix" gainScale back to 1 here; that would silently flatten
  // the loudness variety the module was written to add.
  const slow = stepVariety({ speed: 2, walkSpeed: 4 });
  assert.equal(slow.pace, 0.5);
  assert.equal(slow.source, 'speed');
  assert.equal(slow.gainScale, STEP_GAIN_MIN_SCALE, 'pace below the floor pins gain to the MIN');
  assert.equal(slow.strideScale, STRIDE_SCALE_MIN);
  assert.equal(slow.cutoffScale, STEP_CUTOFF_MIN_SCALE);
  assert.equal(slow.rateScale, STEP_RATE_MIN_SCALE);

  const fast = stepVariety({ speed: 7, walkSpeed: 4.2 });
  assert.ok(fast.pace > 1, 'the honest pace is above 1');
  assert.equal(fast.gainScale, STEP_GAIN_MAX_SCALE, 'pace above the ceil pins gain to the MAX');
  assert.equal(fast.strideScale, STRIDE_SCALE_MAX);
  assert.equal(fast.cutoffScale, STEP_CUTOFF_MAX_SCALE);
  assert.equal(fast.rateScale, STEP_RATE_MAX_SCALE);
});

test('a non-object first argument is treated exactly like the missing argument', () => {
  // Defect guard: the `= {}` default only covers `undefined`, so an explicit null,
  // or any other non-object junk, must not throw and must return the same step as
  // a bare call. Arrays and functions are destructurable but are still not a
  // caller's options object, so they fall into the same bucket.
  const empty = stepVariety();
  for (const junk of [null, 7, 'x', [], true, false, () => {}, Symbol('s')]) {
    assert.doesNotThrow(() => stepVariety(junk), `${String(junk)} must not throw`);
    assert.deepEqual(stepVariety(junk), empty, `${String(junk)} equals a bare call`);
  }
});
// --- rateScale contract: metadata only, consumed by nothing -------------------
test('rateScale stays within its documented range for every pace, including extremes', () => {
  const cases = [
    { speed: 1e6, walkSpeed: 4.2 },
    { speed: 1e-6, walkSpeed: 4.2 },
    { speed: 0, walkSpeed: 4.2 },
    { speed: 4.2, walkSpeed: 4.2, strideLength: 1.35 },
    { speed: 7, walkSpeed: 4.2, strideLength: 2.5 },
    { speed: 2, walkSpeed: 4.2, strideLength: 0.5 }
  ];
  for (const c of cases) {
    const v = stepVariety(c);
    assert.ok(v.rateScale >= STEP_RATE_MIN_SCALE,
      `rateScale ${v.rateScale} below floor for ${JSON.stringify(c)}`);
    assert.ok(v.rateScale <= STEP_RATE_MAX_SCALE,
      `rateScale ${v.rateScale} above ceiling for ${JSON.stringify(c)}`);
    assert.ok(Number.isFinite(v.rateScale), `rateScale must be finite for ${JSON.stringify(c)}`);
  }
  // The reference walk lands exactly on 1.
  const ref = stepVariety({ speed: STEP_REFERENCE.walkSpeed, walkSpeed: STEP_REFERENCE.walkSpeed, strideLength: STEP_REFERENCE.stride });
  assert.equal(ref.rateScale, 1, 'rateScale is exactly 1 at the reference walk');
  assert.equal(ref.pace, 1);
});

test('rateScale is metadata: no hidden cadence state, result is frozen', () => {
  // Calling the pure function twice with the same args is byte-identical: there
  // is no accumulator the caller could be secretly reading timing from.
  const args = { speed: 5.5, walkSpeed: 4.0, strideLength: 1.7, variant: 1 };
  const a = stepVariety(args);
  const b = stepVariety(args);
  assert.deepEqual(a, b, 'identical inputs give identical steps (no hidden state)');
  assert.equal(Object.isFrozen(a), true, 'the result is frozen');
  assert.equal(Object.isFrozen(b), true, 'the result is frozen');
  // A caller cannot mutate rateScale after the fact.
  assert.throws(() => { 'use strict'; a.rateScale = 99; }, TypeError);
});

test('rateScale is metadata: the contract says no consumer may derive timing from it', () => {
  // rateScale only ever encodes pace: monotone non-decreasing in speed at a
  // fixed stride, and monotone non-increasing in stride at a fixed speed. If
  // someone redefines it to mean something else, this fails loudly.
  // Fixed stride, increasing speed -> non-decreasing rateScale.
  const speeds = [2, 4.2, 6, 8];
  let prev = -Infinity;
  for (const s of speeds) {
    const v = stepVariety({ speed: s, walkSpeed: 4.2, strideLength: 1.35 });
    assert.ok(v.rateScale >= prev - 1e-12, `rateScale must not decrease as speed rises (got ${v.rateScale} after ${prev})`);
    prev = v.rateScale;
  }
  // Fixed speed, increasing stride -> non-increasing rateScale.
  const strides = [0.8, 1.35, 1.8, 2.5];
  prev = Infinity;
  for (const st of strides) {
    const v = stepVariety({ speed: 4.2, walkSpeed: 4.2, strideLength: st });
    assert.ok(v.rateScale <= prev + 1e-12, `rateScale must not increase as stride rises (got ${v.rateScale} after ${prev})`);
    prev = v.rateScale;
  }
});
